import type { Address } from "@/lib/address";
import type { Lettering, Personalization, Sku } from "@/lib/catalog";
import type { ToolContext } from "@/lib/context";
import {
  approveProof,
  cancelGift,
  completeCheckout,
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
import { getStore } from "@/lib/orders";
import { APP_VISIBLE_TOOLS } from "@/mcp/server";

type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: unknown;
  isError?: boolean;
};

function textResult(text: string, data: unknown): ToolResult {
  return { content: [{ type: "text", text }], structuredContent: data };
}

function errorResult(error: unknown): ToolResult {
  const message = error instanceof Error ? error.message : "Giftwell couldn't finish that.";
  return { isError: true, content: [{ type: "text", text: message }], structuredContent: { view: "network", error: message } };
}

export async function executeAppTool(context: ToolContext, name: string, args: Record<string, unknown>): Promise<ToolResult> {
  if (!APP_VISIBLE_TOOLS.has(name)) return errorResult(new Error("Tool is not app-visible"));
  try {
    return await run(context, name, args);
  } catch (error) {
    return errorResult(error);
  }
}

async function run(context: ToolContext, name: string, args: Record<string, unknown>): Promise<ToolResult> {
  if (name === "save_recipient_profile") {
    const profile = await saveProfile(context, args as Parameters<typeof saveProfile>[1]);
    return textResult(`${profile.recipientName || "The recipient"} is ${profile.saved ? "saved" : "noted"} for this chat.`, { profile });
  }
  if (name === "get_order_status") {
    const order = await orderForSession(context, args.orderId as string | undefined);
    if (!order) throw new Error("There is no order in this chat yet.");
    const profile = await loadProfile(context);
    return textResult(`${order.publicNumber} is ${order.status.replaceAll("_", " ")}.`, statusView(order, profile, context.origin));
  }
  if (name === "set_variant") {
    const order = await setVariant(context, String(args.orderId), String(args.variantId));
    return textResult(order.variantLabel, optionsView(order, await loadProfile(context)));
  }
  if (name === "update_personalization") {
    const patch: Partial<Personalization> = {
      headline: args.headline as string | undefined,
      body: args.body as string | undefined,
      lettering: args.lettering as Lettering | undefined,
      cardMessage: args.cardMessage as string | undefined,
      cardTone: args.cardTone as Personalization["cardTone"] | undefined,
      fromName: args.fromName as string | undefined,
      lyricAddon: args.lyricAddon as boolean | undefined,
    };
    const order = await updatePersonalization(context, String(args.orderId), stripUndefined(patch));
    return textResult("Saved as you type.", studioView(order, await loadProfile(context), "personalize"));
  }
  if (name === "render_preview") {
    const order = await orderForSession(context, String(args.orderId));
    if (!order) throw new Error("Choose a gift first.");
    return textResult("Nothing is charged yet.", studioView(order, await loadProfile(context), "preview"));
  }
  if (name === "request_photoreal_sample") {
    const order = await orderForSession(context, String(args.orderId));
    if (!order) throw new Error("Choose a gift first.");
    order.sampleMode = process.env.PRINTFUL_API_KEY ? "printful" : "satori";
    order.samplePath = `/api/preview/${order.id}`;
    await getStore().saveOrder(order);
    return textResult(`Sample via ${order.sampleMode}.`, { orderId: order.id, mode: order.sampleMode, url: order.samplePath });
  }
  if (name === "get_sample_status") {
    const order = await orderForSession(context, String(args.orderId));
    if (!order) throw new Error("No order.");
    return textResult(order.sampleMode ?? "waiting", { mode: order.sampleMode, url: order.samplePath, ready: Boolean(order.samplePath) });
  }
  if (name === "approve_proof") {
    const order = await approveProof(context, String(args.orderId));
    return textResult("Proof approved. Nothing is charged yet.", studioView(order, await loadProfile(context), "checkout"));
  }
  if (name === "validate_address") {
    const { order, result } = await validateOrderAddress(context, String(args.orderId), args as Partial<Address>);
    const profile = await loadProfile(context);
    if (!result.ok) return textResult(result.reason, { ...studioView(order, profile, "address"), addressError: result });
    return textResult(result.note, { ...studioView(order, profile, "checkout"), addressNote: result.note });
  }
  if (name === "quote_order") {
    const { order } = await quote(context, String(args.orderId), args.method as "standard" | "express" | "digital");
    return textResult(`${order.totalCents} cents.`, studioView(order, await loadProfile(context), "checkout"));
  }
  if (name === "create_checkout_session") {
    const { order, payment } = await openCheckout(context, String(args.orderId), {
      channel: args.channel as "email" | "text" | "share",
      contact: String(args.contact ?? ""),
    });
    return textResult("Nothing is charged until you pay.", { ...studioView(order, await loadProfile(context), "checkout"), payment });
  }
  if (name === "complete_checkout") {
    const order = await completeCheckout(context, String(args.orderId), String(args.paymentIntentId ?? ""));
    return textResult(`Paid ${order.publicNumber}.`, statusView(order, await loadProfile(context), context.origin));
  }
  if (name === "cancel_order") {
    const order = await cancelGift(context, String(args.orderId));
    return textResult(`${order.publicNumber} is ${order.status}.`, { view: "cancelled", publicNumber: order.publicNumber, status: order.status });
  }
  throw new Error("Tool is not app-visible");
}

function stripUndefined<T extends Record<string, unknown>>(value: T): T {
  const next = { ...value };
  for (const key of Object.keys(next)) if (next[key] === undefined) delete next[key];
  return next;
}
