import { approveInOps, listAllOrders, markShipped, submitToSupplier } from "@/lib/flow";
import { appOrigin } from "@/lib/context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function allowed(request: Request): boolean {
  const secret = process.env.OPS_SECRET;
  if (!secret) return true;
  return request.headers.get("x-ops-secret") === secret;
}

export async function GET(request: Request) {
  if (!allowed(request)) return Response.json({ error: "Ops secret required." }, { status: 401 });
  const orders = await listAllOrders();
  return Response.json({ orders });
}

export async function POST(request: Request) {
  if (!allowed(request)) return Response.json({ error: "Ops secret required." }, { status: 401 });
  const body = (await request.json()) as { action?: string; orderId?: string; name?: string };
  if (!body.orderId) return Response.json({ error: "Missing order." }, { status: 400 });
  if (body.action === "approve") return Response.json({ order: await approveInOps(body.orderId, body.name || "Giftwell") });
  if (body.action === "submit") return Response.json({ order: await submitToSupplier(body.orderId, appOrigin(request)) });
  if (body.action === "ship") return Response.json({ order: await markShipped(body.orderId, false) });
  if (body.action === "delay") return Response.json({ order: await markShipped(body.orderId, true) });
  return Response.json({ error: "Unknown action." }, { status: 400 });
}
