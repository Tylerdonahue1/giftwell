import { EXPRESS_CENTS, STANDARD_SHIPPING_CENTS, type Sku, productBySku } from "@/lib/catalog";

const STATE_TAX: Record<string, number> = {
  CA: 0.0925,
  NY: 0.08875,
  TX: 0.0825,
  WA: 0.065,
  FL: 0.07,
  IL: 0.0625,
  OR: 0,
  MT: 0,
  NH: 0,
  DE: 0,
  AK: 0,
};

const DEFAULT_TAX = 0.08;

export type Quote = {
  sku: Sku;
  addonSku: Sku | null;
  itemCents: number;
  addonCents: number;
  shippingCents: number;
  shippingMethod: "standard" | "express" | "digital";
  taxCents: number;
  taxRate: number;
  totalCents: number;
  state: string | null;
};

export function taxRateForState(state: string | null | undefined): number {
  if (!state) return DEFAULT_TAX;
  const code = state.trim().toUpperCase();
  if (code in STATE_TAX) return STATE_TAX[code];
  return DEFAULT_TAX;
}

export function quoteOrder(input: {
  sku: Sku;
  shippingMethod: "standard" | "express" | "digital";
  state?: string | null;
  lyricAddon?: boolean;
}): Quote {
  const product = productBySku(input.sku);
  if (!product) throw new Error(`Unknown product ${input.sku}`);
  const addon = input.lyricAddon && input.sku === "song" ? productBySku("lyric-print") : undefined;
  const itemCents = product.retailCents;
  const addonCents = addon?.retailCents ?? 0;
  const shippingCents =
    input.shippingMethod === "express" ? EXPRESS_CENTS : input.shippingMethod === "digital" && !addon ? 0 : STANDARD_SHIPPING_CENTS;
  const expressOnPhysical = input.shippingMethod === "express" ? EXPRESS_CENTS : 0;
  const shipping = input.sku === "song" && !addon ? 0 : expressOnPhysical;
  const rate = taxRateForState(input.state);
  const taxable = itemCents + addonCents + shipping;
  const taxCents = Math.round(taxable * rate);
  return {
    sku: input.sku,
    addonSku: addon ? "lyric-print" : null,
    itemCents,
    addonCents,
    shippingCents: shipping,
    shippingMethod: input.shippingMethod,
    taxCents,
    taxRate: rate,
    totalCents: itemCents + addonCents + shipping + taxCents,
    state: input.state ?? null,
  };
}

export function aboutDeliveredCents(itemCents: number): number {
  return itemCents + Math.round(itemCents * DEFAULT_TAX);
}
