import type { Order } from "@/lib/orders/types";

export type SupplierResult = {
  mode: "printful" | "stub";
  supplierOrderId: string;
  note: string;
};

export function printfulConfigured(): boolean {
  return Boolean(process.env.PRINTFUL_API_KEY);
}

export async function submitPrintfulOrder(order: Order, previewUrl: string): Promise<SupplierResult> {
  const key = process.env.PRINTFUL_API_KEY;
  if (!key) {
    return {
      mode: "stub",
      supplierOrderId: `stub-pf-${order.publicNumber}`,
      note: "Printful stub. Nothing was sent to a printer.",
    };
  }
  if (!order.address) throw new Error("Printful needs a validated address.");
  const variantId = printfulVariant(order);
  const response = await fetch("https://api.printful.com/orders", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      recipient: {
        name: order.address.name,
        address1: order.address.line1,
        address2: order.address.line2,
        city: order.address.city,
        state_code: order.address.state,
        country_code: "US",
        zip: order.address.postalCode,
        phone: order.address.phone,
      },
      items: [
        {
          variant_id: variantId,
          quantity: 1,
          files: [{ url: previewUrl, type: "default" }],
        },
      ],
    }),
  });
  const body = (await response.json()) as { result?: { id?: number }; error?: { message?: string } };
  if (!response.ok) {
    throw new Error(body.error?.message ?? `Printful returned ${response.status}`);
  }
  return {
    mode: "printful",
    supplierOrderId: String(body.result?.id ?? order.publicNumber),
    note: "Submitted to Printful.",
  };
}

export async function requestPrintfulMockup(order: Order): Promise<string | null> {
  const key = process.env.PRINTFUL_API_KEY;
  if (!key) return null;
  const productId = printfulProduct(order.sku);
  if (!productId) return null;
  const response = await fetch(`https://api.printful.com/mockup-generator/create-task/${productId}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      variant_ids: [printfulVariant(order)],
      format: "jpg",
    }),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { result?: { task_key?: string } };
  return body.result?.task_key ?? null;
}

function printfulProduct(sku: string): number | null {
  const ids: Record<string, number> = {
    blanket: 711,
    "framed-print": 2,
    candle: 1424,
    mug: 403,
    ornament: 901,
    "lyric-print": 1,
  };
  return ids[sku] ?? null;
}

function printfulVariant(order: Order): number {
  const variants: Record<string, number> = {
    "tan-50x60": 17482,
    black: order.sku === "mug" ? 11051 : 1350,
    "red-oak": 15025,
    white: 10751,
    "christmas-warmth": 44143,
    cinnamon: 44144,
    sage: 44147,
    unscented: 44146,
    pink: 12578,
    blue: 17362,
    red: 11049,
    round: 23136,
    oval: 23135,
    tree: 23137,
    bell: 23138,
    a4: 48505,
  };
  return variants[order.variantId] ?? 1350;
}
