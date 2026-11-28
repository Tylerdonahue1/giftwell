import { randomBytes, randomInt } from "node:crypto";
import type { Address } from "@/lib/address";
import { normalizeAddress } from "@/lib/address";
import { composeSong } from "@/lib/adapters/elevenlabs";
import { requestPrintfulMockup, submitPrintfulOrder } from "@/lib/adapters/printful";
import { sendEmail } from "@/lib/adapters/resend";
import { createPaymentIntent, paymentSucceeded, refundPayment, stripeConfigured } from "@/lib/adapters/stripe";
import {
  checkPersonalization,
  emptyPersonalization,
  productBySku,
  variantById,
  type Host,
  type Lettering,
  type Personalization,
  type Sku,
} from "@/lib/catalog";
import { isLindaStory, draftMessages as writeDrafts } from "@/lib/copy";
import type { ToolContext } from "@/lib/context";
import { formatMonthDay, formatWeekdayMonthDay, morningOf, productionStart, pacificTime } from "@/lib/dates";
import { arrivalCopy, offerForProduct, regionForState } from "@/lib/deadlines";
import { assertHostCanSell, suggestGifts } from "@/lib/gifts";
import { formatDollars } from "@/lib/money";
import { getStore } from "@/lib/orders";
import { signReveal } from "@/lib/session-seal";
import { assertCanOpenCheckout, assertCanSubmitSupplier } from "@/lib/orders/machine";
import type { Order } from "@/lib/orders/types";
import { GuardrailError } from "@/lib/orders/types";
import { blankProfile, profileReady, pronoun, type Profile } from "@/lib/profiles";
import { quoteOrder } from "@/lib/pricing";

const SAMPLE_ADDRESS: Address = {
  name: "Linda Donahue",
  line1: "1847 Cedar St",
  line2: "",
  city: "Berkeley",
  state: "CA",
  postalCode: "94709",
  phone: "(510) 555-0147",
  country: "US",
};

export async function loadProfile(ctx: ToolContext): Promise<Profile> {
  const store = getStore();
  const existing = await store.getProfile(ctx.sessionId);
  if (existing) return existing;
  const profile = blankProfile(ctx.sessionId, ctx.host);
  return store.saveProfile(profile);
}

export async function saveProfile(ctx: ToolContext, patch: Partial<Profile> & { saved?: boolean }): Promise<Profile> {
  const store = getStore();
  const current = await loadProfile(ctx);
  const next: Profile = {
    ...current,
    ...patch,
    id: current.id,
    sessionId: ctx.sessionId,
    host: ctx.host,
    updatedAt: new Date().toISOString(),
  };
  return store.saveProfile(next);
}

export async function giftsForSession(ctx: ToolContext) {
  const profile = await loadProfile(ctx);
  if (!profileReady(profile) || !profile.deadline) {
    throw new GuardrailError("Finish the story questions before suggesting gifts.");
  }
  const suggestion = suggestGifts(profile, ctx.host, ctx.now);
  return { profile, ...suggestion };
}

export async function chooseGift(ctx: ToolContext, sku: Sku): Promise<Order> {
  assertHostCanSell(sku, ctx.host);
  const profile = await loadProfile(ctx);
  if (!profile.deadline) throw new GuardrailError("Set a deadline before choosing a gift.");
  const product = productBySku(sku);
  if (!product) throw new GuardrailError("That gift is not in this week's catalog.");
  const offer = offerForProduct(product, ctx.now, profile.deadline, "contiguous");
  if (!offer.available) throw new GuardrailError(offer.reason);
  const store = getStore();
  const existing = await store.latestOrder(ctx.sessionId);
  const reusable = existing && ["draft", "personalized", "proof_approved"].includes(existing.status) ? existing : null;
  const variant = product.variants[0];
  const drafts = writeDrafts(profile);
  const personalization: Personalization = {
    ...(reusable?.personalization ?? emptyPersonalization()),
    headline: drafts.headline.slice(0, 40),
    cardMessage: drafts.drafts[0].text,
    cardTone: "warm",
    fromName: profile.giverName || (isLindaStory(profile) ? "Tyler" : ""),
    lyricAddon: false,
  };
  const order = baseOrder(ctx, profile, reusable?.id);
  order.sku = sku;
  order.variantId = variant.id;
  order.variantLabel = `${variant.label}${variant.detail ? `, ${variant.detail}` : ""}`;
  order.isDigital = product.digital;
  order.shippingMethod = offer.method === "express" ? "express" : product.digital ? "digital" : "standard";
  order.personalization = personalization;
  order.lettering = personalization.lettering;
  order.itemCents = product.retailCents;
  order.arrivalDate = offer.arrival;
  order.arrivalLabel = offer.arrival && offer.daysEarly != null ? arrivalCopy(offer.arrival, offer.daysEarly, profile.deadlineLabel) : "";
  order.status = reusable ? reusable.status === "draft" ? "draft" : "personalized" : "draft";
  if (!reusable) return store.saveOrder(order);
  return store.saveOrder({ ...reusable, ...order, id: reusable.id, publicNumber: reusable.publicNumber, revealToken: reusable.revealToken, createdAt: reusable.createdAt, status: "personalized" });
}

export async function setVariant(ctx: ToolContext, orderId: string, variantId: string): Promise<Order> {
  const order = await requireOrder(ctx, orderId);
  const product = productBySku(order.sku)!;
  const variant = variantById(product, variantId);
  if (!variant) throw new GuardrailError("That option is not on this gift.");
  order.variantId = variant.id;
  order.variantLabel = `${variant.label}, ${variant.detail}`;
  order.proofApprovedAt = null;
  if (!["draft", "personalized", "proof_approved", "quoted", "checkout_open"].includes(order.status)) {
    throw new GuardrailError("This order can no longer be edited.");
  }
  if (order.status !== "draft" && order.status !== "personalized") order.status = "personalized";
  return getStore().saveOrder(order);
}

export async function updatePersonalization(ctx: ToolContext, orderId: string, patch: Partial<Personalization>): Promise<Order> {
  const order = await requireOrder(ctx, orderId);
  order.personalization = { ...order.personalization, ...patch, lyricAddon: patch.lyricAddon ?? order.personalization.lyricAddon };
  order.lettering = order.personalization.lettering;
  order.proofApprovedAt = null;
  if (order.status === "draft" || order.status === "proof_approved" || order.status === "quoted" || order.status === "checkout_open") {
    order.status = "personalized";
  }
  if (!["draft", "personalized", "proof_approved", "quoted", "checkout_open"].includes(order.status)) {
    throw new GuardrailError("This order can no longer be edited.");
  }
  if (order.personalization.fromName) {
    const profile = await loadProfile(ctx);
    profile.giverName = order.personalization.fromName;
    await getStore().saveProfile(profile);
  }
  return getStore().saveOrder(order);
}

export async function approveProof(ctx: ToolContext, orderId: string): Promise<Order> {
  const order = await requireOrder(ctx, orderId);
  const check = checkPersonalization(order.sku, order.personalization);
  if (!check.ok) {
    order.flags = { ...order.flags, engravingRejected: true };
    await getStore().saveOrder(order);
    throw new GuardrailError(check.reason);
  }
  order.flags = { ...order.flags, engravingRejected: false };
  order.proofApprovedAt = new Date().toISOString();
  order.previewPath = `/api/preview/${order.id}`;
  if (order.status === "draft") order.status = "personalized";
  if (order.status === "personalized") order.status = "proof_approved";
  const saved = await getStore().saveOrder(order);
  void requestPrintfulMockup(saved).then(async (task) => {
    if (!task) return;
    saved.sampleMode = "printful";
    saved.samplePath = saved.previewPath;
    await getStore().saveOrder(saved);
  });
  if (!saved.samplePath) {
    saved.sampleMode = "satori";
    saved.samplePath = saved.previewPath;
    return getStore().saveOrder(saved);
  }
  return saved;
}

export async function validateOrderAddress(ctx: ToolContext, orderId: string, input: Partial<Address>) {
  const order = await requireOrder(ctx, orderId);
  const result = normalizeAddress(input);
  if (!result.ok) return { order, result };
  const profile = await loadProfile(ctx);
  const region = regionForState(result.address.state);
  const product = productBySku(order.sku)!;
  const offer = product.digital ? null : offerForProduct(product, ctx.now, profile.deadline ?? "2026-12-31", region);
  if (offer && ((offer.available && offer.expressOnly) || !offer.available)) {
    return {
      order,
      result: {
        ok: false as const,
        reason: offer.available
          ? `Standard won't reach ${result.address.city}, ${result.address.state} by ${profile.deadlineLabel}.`
          : `Nothing physical reaches ${result.address.city} by ${profile.deadlineLabel}.`,
        poBox: false,
        late: true,
        express: offer.available ? offer : null,
        address: result.address,
      },
    };
  }
  order.address = result.address;
  order.addressValidatedAt = new Date().toISOString();
  const saved = await getStore().saveOrder(order);
  return { order: saved, result: { ...result, late: false } };
}

export async function quote(ctx: ToolContext, orderId: string, method: "standard" | "express" | "digital") {
  const order = await requireOrder(ctx, orderId);
  const product = productBySku(order.sku)!;
  const profile = await loadProfile(ctx);
  const shippingMethod = product.digital && !order.personalization.lyricAddon ? "digital" : method === "digital" ? "standard" : method;
  if (!product.digital && !order.addressValidatedAt) {
    throw new GuardrailError("A physical shipment needs a validated address.");
  }
  if (!product.digital && profile.deadline) {
    const offer = offerForProduct(product, ctx.now, profile.deadline, regionForState(order.address?.state));
    if (shippingMethod === "standard" && offer.available && offer.expressOnly) {
      throw new GuardrailError("Standard shipping misses the deadline. Express is the one that arrives in time.");
    }
    if (!offer.available) throw new GuardrailError("This gift cannot arrive in time at that address.");
  }
  const priced = quoteOrder({
    sku: order.sku,
    shippingMethod,
    state: order.address?.state,
    lyricAddon: order.personalization.lyricAddon,
  });
  order.shippingMethod = priced.shippingMethod;
  order.itemCents = priced.itemCents;
  order.addonCents = priced.addonCents;
  order.shippingCents = priced.shippingCents;
  order.taxCents = priced.taxCents;
  order.totalCents = priced.totalCents;
  order.quotedAt = new Date().toISOString();
  if (order.status === "proof_approved") order.status = "quoted";
  if (order.status === "quoted") {
    /* refresh quote in place */
  }
  const saved = await getStore().saveOrder(order);
  return { order: saved, quote: priced };
}

export async function openCheckout(ctx: ToolContext, orderId: string, reveal: { channel: "email" | "text" | "share"; contact: string }) {
  let order = await requireOrder(ctx, orderId);
  if (!order.quotedAt) {
    const quoted = await quote(ctx, orderId, order.shippingMethod === "digital" ? "digital" : order.shippingMethod);
    order = quoted.order;
  }
  assertCanOpenCheckout(order);
  order.revealChannel = reveal.channel;
  order.revealContact = reveal.contact;
  const profile = await loadProfile(ctx);
  if (profile.deadline) order.revealSendAt = morningOf(profile.deadline, 8).toISOString();
  order.checkoutOpenedAt = new Date().toISOString();
  if (order.status === "quoted" || order.status === "proof_approved") order.status = "checkout_open";
  const payment = await createPaymentIntent({
    amountCents: order.totalCents,
    orderId: order.id,
    receiptEmail: reveal.channel === "email" ? reveal.contact : undefined,
  });
  order.paymentIntentId = payment.paymentIntentId;
  order.paymentMode = payment.mode;
  const saved = await getStore().saveOrder(order);
  return { order: saved, payment, stripe: stripeConfigured() };
}

export async function completeCheckout(ctx: ToolContext, orderId: string, paymentIntentId: string) {
  const order = await requireOrder(ctx, orderId);
  if (!order.proofApprovedAt) throw new GuardrailError("Checkout requires an approved proof.");
  const succeeded = await paymentSucceeded(paymentIntentId || order.paymentIntentId || "");
  if (!succeeded) {
    order.flags = { ...order.flags, paymentDeclined: true };
    await getStore().saveOrder(order);
    throw new GuardrailError("The payment didn't go through. Nothing was charged.");
  }
  if (order.paidAt) return order;
  order.flags = { ...order.flags, paymentDeclined: false };
  order.paidAt = new Date().toISOString();
  order.paymentIntentId = paymentIntentId || order.paymentIntentId;
  order.cancelDeadline = productionStart(new Date(order.paidAt)).toISOString();
  order.status = "paid";
  const paid = await getStore().saveOrder(order);
  paid.status = "awaiting_approval";
  const waiting = await getStore().saveOrder(paid);
  await notifyPaid(waiting, await loadProfile(ctx), ctx.origin);
  return waiting;
}

export async function cancelGift(ctx: ToolContext, orderId: string) {
  const order = await requireOrder(ctx, orderId);
  if (order.cancelDeadline && Date.now() > new Date(order.cancelDeadline).getTime() && order.paidAt) {
    throw new GuardrailError("Cancellation closed when printing started.");
  }
  if (order.paidAt && order.paymentIntentId) await refundPayment(order.paymentIntentId);
  order.status = order.paidAt ? "refunded" : "cancelled";
  return getStore().saveOrder(order);
}

export async function orderForSession(ctx: ToolContext, orderId?: string): Promise<Order | null> {
  const store = getStore();
  if (orderId) return store.getOrder(orderId);
  return store.latestOrder(ctx.sessionId);
}

export async function approveInOps(orderId: string, name: string) {
  const store = getStore();
  const order = await store.getOrder(orderId);
  if (!order) throw new GuardrailError("Order not found.");
  if (order.status !== "awaiting_approval") throw new GuardrailError("That order is not waiting for a person.");
  order.humanApprovedAt = new Date().toISOString();
  order.humanApprovedBy = name || "Giftwell";
  order.status = "approved";
  return store.saveOrder(order);
}

export async function submitToSupplier(orderId: string, origin: string) {
  const store = getStore();
  const order = await store.getOrder(orderId);
  if (!order) throw new GuardrailError("Order not found.");
  assertCanSubmitSupplier(order);
  if (order.isDigital) {
    const profile = order.profileId ? await store.getProfileById(order.profileId) : null;
    const prompt = `A warm three-minute song for ${profile?.recipientName ?? "someone"}. Story: ${profile?.memory ?? ""}. Loves: ${profile?.loves ?? ""}.`;
    try {
      const song = await composeSong(prompt);
      order.supplier = song.mode === "elevenlabs" ? "elevenlabs" : "stub";
      order.lyrics = order.personalization.body || order.personalization.cardMessage;
      order.songUrl = `/api/song/${order.id}`;
      order.supplierOrderId = `${order.supplier}-${order.publicNumber}`;
    } catch (error) {
      throw new GuardrailError(error instanceof Error ? error.message : "Song generation failed.");
    }
  } else {
    const submitted = await submitPrintfulOrder(order, `${origin}/api/preview/${order.id}`);
    order.supplier = submitted.mode === "printful" ? "printful" : "stub";
    order.supplierOrderId = submitted.supplierOrderId;
  }
  order.submittedAt = new Date().toISOString();
  order.status = "submitted";
  const submitted = await store.saveOrder(order);
  submitted.status = "in_fulfillment";
  return store.saveOrder(submitted);
}

export async function markShipped(orderId: string, delayed = false) {
  const store = getStore();
  const order = await store.getOrder(orderId);
  if (!order) throw new GuardrailError("Order not found.");
  if (order.isDigital) {
    order.status = "delivered";
    return store.saveOrder(order);
  }
  order.trackingNumber = "9400 1118 9922 3456 7810";
  order.trackingUrl = "https://tools.usps.com/go/TrackConfirmAction";
  order.flags = { ...order.flags, shippingDelay: delayed };
  if (order.status === "in_fulfillment") order.status = "shipped";
  return store.saveOrder(order);
}

export async function listAwaiting() {
  return getStore().listOrders({ status: "awaiting_approval" });
}

export async function listAllOrders() {
  return getStore().listOrders();
}

function baseOrder(ctx: ToolContext, profile: Profile, id?: string): Order {
  const now = new Date().toISOString();
  const product = productBySku("framed-print")!;
  return {
    id: id ?? crypto.randomUUID(),
    publicNumber: `GW-${randomInt(10000, 99999)}`,
    sessionId: ctx.sessionId,
    profileId: profile.id,
    host: ctx.host,
    status: "draft",
    sku: "framed-print",
    variantId: product.variants[0].id,
    variantLabel: product.variants[0].label,
    personalization: emptyPersonalization(),
    lettering: "script",
    isDigital: false,
    shippingMethod: "standard",
    itemCents: product.retailCents,
    addonCents: 0,
    shippingCents: 0,
    taxCents: 0,
    totalCents: product.retailCents,
    address: null,
    addressValidatedAt: null,
    proofApprovedAt: null,
    previewPath: null,
    samplePath: null,
    sampleMode: null,
    quotedAt: null,
    checkoutOpenedAt: null,
    paidAt: null,
    paymentIntentId: null,
    paymentMode: null,
    humanApprovedAt: null,
    humanApprovedBy: null,
    submittedAt: null,
    supplier: null,
    supplierOrderId: null,
    trackingNumber: null,
    trackingUrl: null,
    cancelDeadline: null,
    arrivalDate: null,
    arrivalLabel: "",
    revealToken: randomBytes(18).toString("hex"),
    revealChannel: "text",
    revealContact: "",
    revealSendAt: null,
    songUrl: null,
    lyrics: "",
    timelineNote: "",
    emails: [],
    flags: {},
    createdAt: now,
    updatedAt: now,
  };
}

async function requireOrder(ctx: ToolContext, orderId: string): Promise<Order> {
  const order = await getStore().getOrder(orderId);
  if (!order || order.sessionId !== ctx.sessionId) throw new GuardrailError("That order is not in this chat.");
  return { ...order };
}

async function notifyPaid(order: Order, profile: Profile, origin: string) {
  const to = order.revealChannel === "email" ? order.revealContact : "";
  const subject = `Giftwell order ${order.publicNumber}`;
  const html = `<p>Order ${order.publicNumber} is paid. A person checks it before it is made.</p><p><a href="${origin}/r/${order.revealToken}">Reveal page</a></p>`;
  const sent = await sendEmail({ to: to || "not-an-email", subject, html });
  order.emails = [...order.emails, { id: crypto.randomUUID(), to: to || "giver", subject, html, mode: sent.mode, at: new Date().toISOString() }];
  await getStore().saveOrder(order);
  void profile;
}

export function suggestedAddress(profile: Profile): Address | null {
  if (!isLindaStory(profile)) return null;
  return { ...SAMPLE_ADDRESS, name: profile.recipientName ? `${profile.recipientName} Donahue` : SAMPLE_ADDRESS.name };
}

export function cancelCopy(order: Order): string {
  if (!order.cancelDeadline) return "Nothing is charged yet.";
  const date = new Date(order.cancelDeadline);
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    minute: "2-digit",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
  const verb = order.sku === "song" ? "the song is made" : "printing starts";
  return `Free cancellation until ${formatted.replace(",", "")} PT, when ${verb}.`;
}

export function studioView(order: Order, profile: Profile, view: string) {
  const drafts = writeDrafts(profile);
  const product = productBySku(order.sku)!;
  const limit = order.lettering === "script" && order.sku === "framed-print" ? 28 : order.sku === "framed-print" ? 40 : 60;
  const address = order.address ?? suggestedAddress(profile);
  const quotePreview = quoteOrder({
    sku: order.sku,
    shippingMethod: order.shippingMethod,
    state: address?.state ?? null,
    lyricAddon: order.personalization.lyricAddon,
  });
  return {
    view,
    orderId: order.id,
    sku: order.sku,
    productName: product.name,
    variantLabel: order.variantLabel,
    variants: product.variants.map((variant) => ({
      id: variant.id,
      label: variant.label,
      detail: variant.detail,
      price: formatDollars(product.retailCents),
      selected: variant.id === order.variantId,
    })),
    drafts: drafts.drafts,
    note: drafts.note,
    personalization: order.personalization,
    headlineLimit: limit,
    bodyLimit: order.sku === "framed-print" ? 400 : 60,
    previewUrl: proofUrl(order),
    nothingCharged: "Nothing is charged yet.",
    arrivalLabel: order.arrivalLabel,
    shippingMethod: order.shippingMethod,
    totalLabel: `${formatDollars(order.quotedAt ? order.totalCents : quotePreview.totalCents)} total`,
    address,
    addressChecked: Boolean(order.addressValidatedAt),
    lines: linesFor(order.quotedAt ? order : { ...order, ...amounts(quotePreview) }),
    revealChannel: order.revealChannel,
    revealContact: order.revealContact || (order.revealChannel === "text" ? "(510) 555-0147" : ""),
    revealWhen: order.revealSendAt ? formatWeekdayMonthDay(order.revealSendAt.slice(0, 10)) : profile.deadline ? formatWeekdayMonthDay(profile.deadline) : "",
    stripe: stripeConfigured(),
    host: order.host as Host,
    engravingRejected: Boolean(order.flags.engravingRejected),
    paymentDeclined: Boolean(order.flags.paymentDeclined),
    proofApproved: Boolean(order.proofApprovedAt),
    cancelCopy: order.paidAt ? cancelCopy(order) : "Nothing is charged yet.",
    publicNumber: order.publicNumber,
    recipientName: profile.recipientName,
    deadlineLabel: profile.deadlineLabel,
  };
}

function proofUrl(order: Order): string {
  const params = new URLSearchParams({
    headline: order.personalization.headline,
    body: order.personalization.body || order.personalization.cardMessage,
    lettering: order.lettering,
    frame: order.variantId,
  });
  return `/api/preview/${order.id}?${params.toString()}`;
}

function amounts(quote: { itemCents: number; addonCents: number; shippingCents: number; taxCents: number; totalCents: number }) {
  return quote;
}

export function linesFor(order: Pick<Order, "sku" | "itemCents" | "addonCents" | "shippingCents" | "taxCents" | "totalCents" | "shippingMethod">) {
  const name = productBySku(order.sku)?.name ?? "Gift";
  return [
    { label: name, amount: formatDollars(order.itemCents) },
    ...(order.addonCents ? [{ label: "Lyric print", amount: formatDollars(order.addonCents) }] : []),
    {
      label: order.shippingMethod === "express" ? "Express shipping" : order.shippingMethod === "digital" ? "Shipping" : "Standard shipping",
      amount: order.shippingCents === 0 ? "Free" : formatDollars(order.shippingCents),
    },
    { label: "Estimated tax", amount: formatDollars(order.taxCents) },
    { label: "Total", amount: formatDollars(order.totalCents) },
  ];
}

export function statusView(order: Order, profile: Profile, origin: string) {
  const justPaid = order.status === "awaiting_approval" || order.status === "paid";
  return {
    view: order.status === "shipped" || order.status === "in_fulfillment" || order.status === "delivered" || order.status === "approved" || order.status === "submitted" ? "tracker" : justPaid ? "confirmation" : "tracker",
    orderId: order.id,
    publicNumber: order.publicNumber,
    recipientName: profile.recipientName,
    arrivalLabel: order.arrivalDate ? `Arrives ${formatWeekdayMonthDay(order.arrivalDate)}` : order.arrivalLabel,
    city: order.address?.city ?? "",
    steps: [
      "Tonight a person on our team checks the print.",
      "You get a photo of the finished piece before it ships.",
      `${profile.recipientName} gets the reveal link ${order.revealChannel === "text" ? "by text" : order.revealChannel === "email" ? "by email" : "when you share it"}${order.revealSendAt ? ` ${formatWeekdayMonthDay(order.revealSendAt.slice(0, 10))} at 8:00 AM PT` : ""}.`,
    ],
    cancelCopy: cancelCopy(order),
    canCancel: ["paid", "awaiting_approval", "approved", "quoted", "checkout_open", "proof_approved", "personalized", "draft"].includes(order.status),
    timeline: timeline(order),
    trackingNumber: order.trackingNumber,
    trackingUrl: order.trackingUrl,
    revealUrl: `${origin}/r/${signReveal({
      orderId: order.id,
      publicNumber: order.publicNumber,
      giver: order.personalization.fromName || profile.giverName || "Someone",
      recipient: profile.recipientName || "you",
      message: order.personalization.cardMessage,
      headline: order.personalization.headline,
      body: order.personalization.body || order.personalization.cardMessage,
      lettering: order.lettering,
      frame: order.variantId,
      sku: order.sku,
      arrival: order.arrivalDate ? formatWeekdayMonthDay(order.arrivalDate) : order.arrivalLabel,
    })}`,
    photoUrl: order.samplePath,
    shippingDelay: Boolean(order.flags.shippingDelay),
    savePrompt: `Want me to save ${profile.recipientName}'s story, so next time we can start from what you told me today?`,
    saved: profile.saved,
    possessive: pronoun(profile, "possessive"),
  };
}

function timeline(order: Order) {
  const rank = ["draft", "personalized", "proof_approved", "quoted", "checkout_open", "paid", "awaiting_approval", "approved", "submitted", "in_fulfillment", "shipped", "delivered"];
  const at = rank.indexOf(order.status);
  const rows = [
    { label: "Ordered", min: rank.indexOf("paid"), date: order.paidAt },
    { label: "Checked and printed", min: rank.indexOf("approved"), date: order.humanApprovedAt },
    { label: "Photo of the finished piece", min: rank.indexOf("in_fulfillment"), date: order.samplePath ? order.submittedAt : null },
    { label: "Ready, holding to ship", min: rank.indexOf("in_fulfillment"), date: order.submittedAt },
    { label: "Shipped", min: rank.indexOf("shipped"), date: order.status === "shipped" || order.status === "delivered" ? order.updatedAt : null },
    { label: "Delivered", min: rank.indexOf("delivered"), date: order.status === "delivered" ? order.updatedAt : null },
  ];
  return rows.map((row) => ({
    label: row.label,
    state: at > row.min ? "done" : at === row.min ? "current" : "upcoming",
    when: row.date ? formatMonthDay(row.date.slice(0, 10)) : "",
  }));
}

export function optionsView(order: Order, profile: Profile) {
  const product = productBySku(order.sku)!;
  return {
    view: "options",
    orderId: order.id,
    title: order.sku === "framed-print" && isLindaStory(profile) ? "Framed wildflower print" : product.name,
    subtitle: product.digital ? "Delivered by link" : `${product.variants[0]?.detail ?? ""}. ${profile.deadlineLabel}`,
    groupLabel: order.sku === "framed-print" ? "Frame" : order.sku === "candle" ? "Scent" : order.sku === "mug" ? "Color" : "Style",
    variants: product.variants.map((variant) => ({
      id: variant.id,
      label: variant.label,
      detail: variant.detail,
      price: formatDollars(product.retailCents),
      selected: variant.id === order.variantId,
    })),
    summary: order.variantLabel,
    arrivalLabel: order.arrivalLabel,
    shippingLabel: order.shippingMethod === "express" ? "Express +$14.99" : "Free standard shipping",
    cta: order.sku === "song" ? "Write this song" : `Personalize this ${order.sku === "framed-print" ? "print" : "gift"}`,
    totalLabel: formatDollars(order.itemCents),
  };
}

export function checkoutReturn(order: Order, profile: Profile) {
  return studioView(order, profile, "checkout");
}

export { pacificTime };
