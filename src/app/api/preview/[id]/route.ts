import { getStore } from "@/lib/orders";
import { renderProofPng } from "@/lib/preview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const order = await getStore().getOrder(id);
  if (!order) return new Response("Proof not found", { status: 404 });
  const png = await renderProofPng(order);
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}
