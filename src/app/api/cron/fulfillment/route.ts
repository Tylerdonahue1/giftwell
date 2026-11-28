import { listAllOrders } from "@/lib/flow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!secret && process.env.VERCEL_ENV === "production") {
    return Response.json({ error: "Set CRON_SECRET in production." }, { status: 401 });
  }
  const orders = await listAllOrders();
  const waiting = orders.filter((order) => order.status === "awaiting_approval" || order.status === "in_fulfillment");
  return Response.json({ checked: orders.length, waiting: waiting.length });
}
