import { approveInOps, listAllOrders, markShipped, submitToSupplier } from "@/lib/flow";
import { appOrigin, contextFromHeaders } from "@/lib/context";
import { runOnInstance, withSession, withSessionCookie } from "@/lib/orders";
import { openSlice, readSessionCookie } from "@/lib/session-seal";
import type { Order } from "@/lib/orders/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function allowed(request: Request): boolean {
  const secret = process.env.OPS_SECRET;
  if (!secret) return true;
  return request.headers.get("x-ops-secret") === secret;
}

function mergeOrders(stored: Order[], extra: Order[]): Order[] {
  const byId = new Map(stored.map((order) => [order.id, order]));
  for (const order of extra) {
    const current = byId.get(order.id);
    if (!current || order.updatedAt >= current.updatedAt) byId.set(order.id, order);
  }
  return [...byId.values()];
}

export async function GET(request: Request) {
  if (!allowed(request)) return Response.json({ error: "Ops secret required." }, { status: 401 });
  const stored = await runOnInstance(() => listAllOrders());
  const cookieOrders = openSlice(readSessionCookie(request)).orders;
  return Response.json({ orders: mergeOrders(stored, cookieOrders) });
}

export async function POST(request: Request) {
  if (!allowed(request)) return Response.json({ error: "Ops secret required." }, { status: 401 });
  const body = (await request.json()) as { action?: string; orderId?: string; name?: string };
  if (!body.orderId) return Response.json({ error: "Missing order." }, { status: 400 });
  const context = contextFromHeaders(request.headers, appOrigin(request));
  const orderId = body.orderId;
  const { result, seal } = await withSession(context.sessionId, readSessionCookie(request), async () => {
    if (body.action === "approve") return { order: await approveInOps(orderId, body.name || "Giftwell") };
    if (body.action === "submit") return { order: await submitToSupplier(orderId, appOrigin(request)) };
    if (body.action === "ship") return { order: await markShipped(orderId, false) };
    if (body.action === "delay") return { order: await markShipped(orderId, true) };
    return null;
  });
  if (!result) return Response.json({ error: "Unknown action." }, { status: 400 });
  return withSessionCookie(Response.json(result), seal);
}
