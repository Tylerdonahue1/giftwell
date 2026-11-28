import { emptyPersonalization, type Lettering } from "@/lib/catalog";
import { contextFromHeaders } from "@/lib/context";
import { getStore, withSession } from "@/lib/orders";
import { openSlice, readSessionCookie } from "@/lib/session-seal";
import { sampleOrder } from "@/lib/orders/sample";
import { renderProofPng } from "@/lib/preview";
import type { Order } from "@/lib/orders/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const sealed = readSessionCookie(request);
  const slice = openSlice(sealed);
  const owner = slice.orders.find((order) => order.id === id)?.sessionId
    ?? slice.profiles[0]?.sessionId
    ?? contextFromHeaders(request.headers, new URL(request.url).origin).sessionId;
  const { result } = await withSession(owner, sealed, async () => {
    const stored = await getStore().getOrder(id);
    return stored ?? orderFromQuery(id, new URL(request.url).searchParams);
  });
  if (!result) return new Response("Proof not found", { status: 404 });
  const png = await renderProofPng(result);
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}

function orderFromQuery(id: string, params: URLSearchParams): Order | null {
  const headline = params.get("headline");
  if (!headline) return null;
  const lettering = (params.get("lettering") ?? "script") as Lettering;
  const personalization = emptyPersonalization();
  personalization.headline = headline;
  personalization.body = params.get("body") ?? "";
  personalization.lettering = lettering;
  return sampleOrder({
    id,
    personalization,
    lettering,
    variantId: params.get("frame") ?? "black",
    sku: "framed-print",
  });
}
