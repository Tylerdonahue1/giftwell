import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { AsyncLocalStorage } from "node:async_hooks";
import { z } from "zod";
import type { Address } from "@/lib/address";
import type { Lettering, Personalization, Sku } from "@/lib/catalog";
import type { ToolContext } from "@/lib/context";
import { getStore } from "@/lib/orders";
import {
  approveProof,
  cancelGift,
  chooseGift,
  completeCheckout,
  giftsForSession,
  loadProfile,
  openCheckout,
  optionsView,
  orderForSession,
  quote,
  saveProfile,
  setVariant,
  statusView,
  studioView,
  updatePersonalization,
  validateOrderAddress,
} from "@/lib/flow";
import { CHECKOUT_URI, CAROUSEL_URI, OPTIONS_URI, STUDIO_URI, TRACKER_URI, widgetHtml } from "@/mcp/html";

export const requestContext = new AsyncLocalStorage<ToolContext>();

export const APP_VISIBLE_TOOLS = new Set([
  "save_recipient_profile",
  "get_order_status",
  "set_variant",
  "update_personalization",
  "render_preview",
  "request_photoreal_sample",
  "get_sample_status",
  "approve_proof",
  "validate_address",
  "quote_order",
  "create_checkout_session",
  "complete_checkout",
  "cancel_order",
]);

function register(server: McpServer, name: string, config: any, callback: (args: any) => Promise<unknown>) {
  registerAppTool(server, name, config, callback as never);
}

function ctx(): ToolContext {
  const value = requestContext.getStore();
  if (!value) throw new Error("Missing Giftwell session.");
  return value;
}

function textResult(text: string, data: unknown) {
  return {
    content: [{ type: "text" as const, text }],
    structuredContent: data,
  };
}

function errorResult(error: unknown) {
  const message = error instanceof Error ? error.message : "Giftwell couldn't finish that.";
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
    structuredContent: { view: "network", error: message },
  };
}

async function run<T>(work: () => Promise<T>) {
  try {
    return await work();
  } catch (error) {
    return errorResult(error);
  }
}

export function createGiftwellServer(): McpServer {
  const server = new McpServer(
    { name: "giftwell", version: "0.1.0" },
    { instructions: "Giftwell helps someone buy one personal gift. Ask one story question at a time. Use tools for prices, dates, and checkout. Never invent a price or an arrival date." },
  );

  const resources: Array<[string, string, string]> = [
    ["Gift carousel", CAROUSEL_URI, "carousel"],
    ["Option picker", OPTIONS_URI, "options"],
    ["Personalizer", STUDIO_URI, "studio"],
    ["Checkout", CHECKOUT_URI, "checkout"],
    ["Order tracker", TRACKER_URI, "tracker"],
  ];
  for (const [name, uri, view] of resources) {
    registerAppResource(server, name, uri, {}, async () => ({
      contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: widgetHtml(view) }],
    }));
  }

  register(
    server,
    "save_recipient_profile",
    {
      title: "Save recipient profile",
      description: "Save what the giver said about the recipient. saved=true is the opt-in to reuse the story next time.",
      inputSchema: z.object({
        recipientName: z.string().optional(),
        relationship: z.string().optional(),
        pronouns: z.enum(["she", "he", "they"]).optional(),
        giverName: z.string().optional(),
        memory: z.string().optional(),
        loves: z.string().optional(),
        deadline: z.string().optional(),
        deadlineLabel: z.string().optional(),
        occasion: z.string().optional(),
        budgetCents: z.number().nullable().optional(),
        budgetLabel: z.string().optional(),
        saved: z.boolean().optional(),
        intakeStep: z.enum(["who", "memory", "loves", "when", "budget", "done"]).optional(),
      }),
      _meta: { ui: { resourceUri: STUDIO_URI, visibility: ["model", "app"] } },
    },
    async (input) =>
      run(async () => {
        const profile = await saveProfile(ctx(), input);
        return textResult(`${profile.recipientName || "The recipient"} is ${profile.saved ? "saved" : "noted"} for this chat.`, { profile });
      }),
  );

  register(
    server,
    "suggest_gifts",
    {
      title: "Suggest gifts",
      description: "Suggest up to three gifts that can arrive at least one day before the deadline, personalized from the saved story. No fixed hero gift.",
      inputSchema: z.object({}),
      _meta: { ui: { resourceUri: CAROUSEL_URI, visibility: ["model"] } },
    },
    async () =>
      run(async () => {
        const suggestion = await giftsForSession(ctx());
        return textResult(suggestion.intro, {
          view: "carousel",
          intro: suggestion.intro,
          cards: suggestion.cards,
          ledWithSong: suggestion.ledWithSong,
        });
      }),
  );

  register(
    server,
    "get_product_options",
    {
      title: "Get product options",
      description: "Start an order for one catalog SKU and show its options. SKUs: framed-print, blanket, candle, mug, ornament, song.",
      inputSchema: z.object({ sku: z.string() }),
      _meta: { ui: { resourceUri: OPTIONS_URI, visibility: ["model"] } },
    },
    async ({ sku }) =>
      run(async () => {
        const order = await chooseGift(ctx(), sku as Sku);
        const profile = await loadProfile(ctx());
        return textResult(`Options for ${order.variantLabel}.`, optionsView(order, profile));
      }),
  );

  register(
    server,
    "draft_messages",
    {
      title: "Draft messages",
      description: "Draft three card messages and a print line from the saved story, within the character limits.",
      inputSchema: z.object({ orderId: z.string().optional() }),
      _meta: { ui: { resourceUri: STUDIO_URI, visibility: ["model"] } },
    },
    async ({ orderId }) =>
      run(async () => {
        const context = ctx();
        const order = await orderForSession(context, orderId);
        if (!order) throw new Error("Choose a gift before drafting the message.");
        const profile = await loadProfile(context);
        return textResult("Three messages, written from the story.", studioView(order, profile, "personalize"));
      }),
  );

  register(
    server,
    "get_order_status",
    {
      title: "Get order status",
      description: "Show the confirmation or the tracker for the current order.",
      inputSchema: z.object({ orderId: z.string().optional() }),
      _meta: { ui: { resourceUri: TRACKER_URI, visibility: ["model", "app"] } },
    },
    async ({ orderId }) =>
      run(async () => {
        const context = ctx();
        const order = await orderForSession(context, orderId);
        if (!order) throw new Error("There is no order in this chat yet.");
        const profile = await loadProfile(context);
        const data = statusView(order, profile, context.origin);
        return textResult(`${order.publicNumber} is ${order.status.replaceAll("_", " ")}.`, data);
      }),
  );

  register(
    server,
    "set_variant",
    {
      title: "Set variant",
      description: "Widget-only. Change the selected frame, scent, or color.",
      inputSchema: z.object({ orderId: z.string(), variantId: z.string() }),
      _meta: { ui: { resourceUri: OPTIONS_URI, visibility: ["app"] } },
    },
    async ({ orderId, variantId }) =>
      run(async () => {
        const order = await setVariant(ctx(), orderId, variantId);
        const profile = await loadProfile(ctx());
        return textResult(order.variantLabel, optionsView(order, profile));
      }),
  );

  register(
    server,
    "update_personalization",
    {
      title: "Update personalization",
      description: "Widget-only. Save the message, lettering, and headline as the giver edits.",
      inputSchema: z.object({
        orderId: z.string(),
        headline: z.string().optional(),
        body: z.string().optional(),
        lettering: z.enum(["script", "serif", "block"]).optional(),
        cardMessage: z.string().optional(),
        cardTone: z.enum(["warm", "funny", "short", "custom"]).optional(),
        fromName: z.string().optional(),
        lyricAddon: z.boolean().optional(),
      }),
      _meta: { ui: { resourceUri: STUDIO_URI, visibility: ["app"] } },
    },
    async (input) =>
      run(async () => {
        const patch: Partial<Personalization> = {
          headline: input.headline,
          body: input.body,
          lettering: input.lettering as Lettering | undefined,
          cardMessage: input.cardMessage,
          cardTone: input.cardTone,
          fromName: input.fromName,
          lyricAddon: input.lyricAddon,
        };
        const order = await updatePersonalization(ctx(), input.orderId, stripUndefined(patch));
        const profile = await loadProfile(ctx());
        return textResult("Saved as you type.", studioView(order, profile, "personalize"));
      }),
  );

  register(
    server,
    "render_preview",
    {
      title: "Render preview",
      description: "Widget-only. Render the instant proof. Nothing is charged.",
      inputSchema: z.object({ orderId: z.string() }),
      _meta: { ui: { resourceUri: STUDIO_URI, visibility: ["app"] } },
    },
    async ({ orderId }) =>
      run(async () => {
        const order = await orderForSession(ctx(), orderId);
        if (!order) throw new Error("Choose a gift first.");
        const profile = await loadProfile(ctx());
        const data = studioView(order, profile, "preview");
        return textResult("Nothing is charged yet.", { ...data, previewUrl: `/api/preview/${order.id}?t=${Date.now()}` });
      }),
  );

  register(
    server,
    "request_photoreal_sample",
    {
      title: "Request photoreal sample",
      description: "Widget-only. Ask Printful for a mockup when a key exists. Otherwise the Satori proof is the sample.",
      inputSchema: z.object({ orderId: z.string() }),
      _meta: { ui: { resourceUri: STUDIO_URI, visibility: ["app"] } },
    },
    async ({ orderId }) =>
      run(async () => {
        const order = await orderForSession(ctx(), orderId);
        if (!order) throw new Error("Choose a gift first.");
        order.sampleMode = process.env.PRINTFUL_API_KEY ? "printful" : "satori";
        order.samplePath = `/api/preview/${order.id}`;
        await getStore().saveOrder(order);
        return textResult(`Sample via ${order.sampleMode}.`, { orderId: order.id, mode: order.sampleMode, url: order.samplePath });
      }),
  );

  register(
    server,
    "get_sample_status",
    {
      title: "Get sample status",
      description: "Widget-only. Read the latest proof or Printful mockup.",
      inputSchema: z.object({ orderId: z.string() }),
      _meta: { ui: { resourceUri: STUDIO_URI, visibility: ["app"] } },
    },
    async ({ orderId }) =>
      run(async () => {
        const order = await orderForSession(ctx(), orderId);
        if (!order) throw new Error("No order.");
        return textResult(order.sampleMode ?? "waiting", { mode: order.sampleMode, url: order.samplePath, ready: Boolean(order.samplePath) });
      }),
  );

  register(
    server,
    "approve_proof",
    {
      title: "Approve proof",
      description: "Widget-only. Record that the giver approved the proof. Required before checkout.",
      inputSchema: z.object({ orderId: z.string() }),
      _meta: { ui: { resourceUri: CHECKOUT_URI, visibility: ["app"] } },
    },
    async ({ orderId }) =>
      run(async () => {
        const order = await approveProof(ctx(), orderId);
        const profile = await loadProfile(ctx());
        return textResult("Proof approved. Nothing is charged yet.", studioView(order, profile, "checkout"));
      }),
  );

  register(
    server,
    "validate_address",
    {
      title: "Validate address",
      description: "Widget-only. Check a US shipping address. Physical checkout cannot continue without it.",
      inputSchema: z.object({
        orderId: z.string(),
        name: z.string(),
        line1: z.string(),
        line2: z.string().optional(),
        city: z.string(),
        state: z.string(),
        postalCode: z.string(),
        phone: z.string().optional(),
      }),
      _meta: { ui: { resourceUri: CHECKOUT_URI, visibility: ["app"] } },
    },
    async (input) =>
      run(async () => {
        const address: Partial<Address> = input;
        const { order, result } = await validateOrderAddress(ctx(), input.orderId, address);
        const profile = await loadProfile(ctx());
        if (!result.ok) {
          return textResult(result.reason, { ...studioView(order, profile, "address"), addressError: result });
        }
        return textResult(result.note, { ...studioView(order, profile, "checkout"), addressNote: result.note });
      }),
  );

  register(
    server,
    "quote_order",
    {
      title: "Quote order",
      description: "Widget-only. Price the order as item + shipping + tax.",
      inputSchema: z.object({ orderId: z.string(), method: z.enum(["standard", "express", "digital"]) }),
      _meta: { ui: { resourceUri: CHECKOUT_URI, visibility: ["app"] } },
    },
    async ({ orderId, method }) =>
      run(async () => {
        const { order } = await quote(ctx(), orderId, method);
        const profile = await loadProfile(ctx());
        return textResult(`${order.totalCents} cents.`, studioView(order, profile, "checkout"));
      }),
  );

  register(
    server,
    "create_checkout_session",
    {
      title: "Create checkout session",
      description: "Widget-only. Open checkout after the proof is approved. Returns a Stripe PaymentIntent in test mode, or a demo payment when Stripe is not configured.",
      inputSchema: z.object({
        orderId: z.string(),
        channel: z.enum(["email", "text", "share"]),
        contact: z.string().optional(),
      }),
      _meta: { ui: { resourceUri: CHECKOUT_URI, visibility: ["app"] } },
    },
    async ({ orderId, channel, contact }) =>
      run(async () => {
        const { order, payment } = await openCheckout(ctx(), orderId, { channel, contact: contact ?? "" });
        const profile = await loadProfile(ctx());
        return textResult("Nothing is charged until you pay.", {
          ...studioView(order, profile, "checkout"),
          payment,
        });
      }),
  );

  register(
    server,
    "complete_checkout",
    {
      title: "Complete checkout",
      description: "Widget-only. Mark the order paid after Stripe succeeds, or after the demo payment.",
      inputSchema: z.object({ orderId: z.string(), paymentIntentId: z.string().optional() }),
      _meta: { ui: { resourceUri: TRACKER_URI, visibility: ["app"] } },
    },
    async ({ orderId, paymentIntentId }) =>
      run(async () => {
        const context = ctx();
        const order = await completeCheckout(context, orderId, paymentIntentId ?? "");
        const profile = await loadProfile(context);
        return textResult(`Paid ${order.publicNumber}.`, statusView(order, profile, context.origin));
      }),
  );

  register(
    server,
    "cancel_order",
    {
      title: "Cancel order",
      description: "Widget-only. Cancel before printing starts.",
      inputSchema: z.object({ orderId: z.string() }),
      _meta: { ui: { resourceUri: TRACKER_URI, visibility: ["app"] } },
    },
    async ({ orderId }) =>
      run(async () => {
        const order = await cancelGift(ctx(), orderId);
        return textResult(`${order.publicNumber} is ${order.status}.`, { view: "cancelled", publicNumber: order.publicNumber, status: order.status });
      }),
  );

  return server;
}

function stripUndefined<T extends Record<string, unknown>>(value: T): T {
  const next = { ...value };
  for (const key of Object.keys(next)) {
    if (next[key] === undefined) delete next[key];
  }
  return next;
}
