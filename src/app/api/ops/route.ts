import { approveInOps, listAllOrders, markShipped, submitToSupplier } from "@/lib/flow";
import { appOrigin } from "@/lib/context";
import { runWithRequestState } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function allowed(request: Request): boolean {
  const secret = process.env.OPS_SECRET;
  if (!secret) return true;
  return request.headers.get("x-ops-secret") === secret;
}

export async function GET(request: Request) {
  if (!allowed(request)) return Response.json({ error: "Ops secret required." }, { status: 401 });
  const { result, snapshot } = await runWithRequestState(request.headers.get("x-giftwell-state"), () => listAllOrders());
  return Response.json({ orders: result }, { headers: { "x-giftwell-state": snapshot } });
}

export async function POST(request: Request) {
  if (!allowed(request)) return Response.json({ error: "Ops secret required." }, { status: 401 });
  const body = (await request.json()) as { action?: string; orderId?: string; name?: string };
  if (!body.orderId) return Response.json({ error: "Missing order." }, { status: 400 });
  const orderId = body.orderId;
  const { result, snapshot } = await runWithRequestState(request.headers.get("x-giftwell-state"), async () => {
    if (body.action === "approve") return { order: await approveInOps(orderId, body.name || "Giftwell") };
    if (body.action === "submit") return { order: await submitToSupplier(orderId, appOrigin(request)) };
    if (body.action === "ship") return { order: await markShipped(orderId, false) };
    if (body.action === "delay") return { order: await markShipped(orderId, true) };
    return null;
  });
  if (!result) return Response.json({ error: "Unknown action." }, { status: 400 });
  return Response.json(result, { headers: { "x-giftwell-state": snapshot } });
}
