export type Sku =
  | "blanket"
  | "framed-print"
  | "candle"
  | "mug"
  | "ornament"
  | "song"
  | "lyric-print";

export type Host = "web" | "chatgpt";

export type Variant = {
  id: string;
  label: string;
  detail: string;
  printfulVariantId: number | null;
};

export type Product = {
  sku: Sku;
  rank: number;
  name: string;
  printfulProductId: number | null;
  retailCents: number;
  digital: boolean;
  chatgpt: boolean;
  variants: Variant[];
  art: "blanket" | "frame" | "candle" | "mug" | "ornament" | "song" | "lyric";
};

export const EXPRESS_CENTS = 1499;
export const STANDARD_SHIPPING_CENTS = 0;

export const PRODUCTS: Product[] = [
  {
    sku: "blanket",
    rank: 1,
    name: "Photo sherpa blanket",
    printfulProductId: 711,
    retailCents: 7900,
    digital: false,
    chatgpt: true,
    art: "blanket",
    variants: [
      { id: "tan-50x60", label: "Tan", detail: "50×60 in", printfulVariantId: 17482 },
    ],
  },
  {
    sku: "framed-print",
    rank: 2,
    name: "Framed message print",
    printfulProductId: 2,
    retailCents: 6900,
    digital: false,
    chatgpt: true,
    art: "frame",
    variants: [
      { id: "black", label: "Black", detail: "12×16 in", printfulVariantId: 1350 },
      { id: "red-oak", label: "Red oak", detail: "12×16 in", printfulVariantId: 15025 },
      { id: "white", label: "White", detail: "12×16 in", printfulVariantId: 10751 },
    ],
  },
  {
    sku: "candle",
    rank: 3,
    name: "Scented soy candle",
    printfulProductId: 1424,
    retailCents: 3600,
    digital: false,
    chatgpt: true,
    art: "candle",
    variants: [
      { id: "christmas-warmth", label: "Christmas warmth", detail: "9 oz", printfulVariantId: 44143 },
      { id: "cinnamon", label: "Cinnamon vanilla", detail: "9 oz", printfulVariantId: 44144 },
      { id: "sage", label: "Sage and lavender", detail: "9 oz", printfulVariantId: 44147 },
      { id: "unscented", label: "Unscented", detail: "9 oz", printfulVariantId: 44146 },
    ],
  },
  {
    sku: "mug",
    rank: 4,
    name: "Ceramic mug",
    printfulProductId: 403,
    retailCents: 2800,
    digital: false,
    chatgpt: true,
    art: "mug",
    variants: [
      { id: "black", label: "Black", detail: "11 oz", printfulVariantId: 11051 },
      { id: "pink", label: "Pink", detail: "11 oz", printfulVariantId: 12578 },
      { id: "blue", label: "Dark blue", detail: "11 oz", printfulVariantId: 17362 },
      { id: "red", label: "Red", detail: "11 oz", printfulVariantId: 11049 },
    ],
  },
  {
    sku: "ornament",
    rank: 5,
    name: "Metal ornament",
    printfulProductId: 901,
    retailCents: 2200,
    digital: false,
    chatgpt: true,
    art: "ornament",
    variants: [
      { id: "round", label: "Round", detail: "3.5 in", printfulVariantId: 23136 },
      { id: "oval", label: "Oval", detail: "3.5 in", printfulVariantId: 23135 },
      { id: "tree", label: "Tree", detail: "3.5 in", printfulVariantId: 23137 },
      { id: "bell", label: "Bell", detail: "3.5 in", printfulVariantId: 23138 },
    ],
  },
  {
    sku: "song",
    rank: 6,
    name: "Custom song",
    printfulProductId: null,
    retailCents: 2900,
    digital: true,
    chatgpt: false,
    art: "song",
    variants: [{ id: "song", label: "Original song", detail: "About 3 minutes", printfulVariantId: null }],
  },
  {
    sku: "lyric-print",
    rank: 7,
    name: "Lyric print",
    printfulProductId: 1,
    retailCents: 2500,
    digital: false,
    chatgpt: false,
    art: "lyric",
    variants: [{ id: "a4", label: "A4 matte", detail: "Unframed", printfulVariantId: 48505 }],
  },
];

export function productBySku(sku: string): Product | undefined {
  return PRODUCTS.find((product) => product.sku === sku);
}

export function variantById(product: Product, variantId: string): Variant | undefined {
  return product.variants.find((variant) => variant.id === variantId) ?? product.variants[0];
}

export type Lettering = "script" | "serif" | "block";

export type Personalization = {
  headline: string;
  body: string;
  lettering: Lettering;
  cardMessage: string;
  cardTone: "warm" | "funny" | "short" | "custom";
  fromName: string;
  lyricAddon: boolean;
};

export function emptyPersonalization(): Personalization {
  return {
    headline: "",
    body: "",
    lettering: "script",
    cardMessage: "",
    cardTone: "warm",
    fromName: "",
    lyricAddon: false,
  };
}

export type LimitCheck = { ok: true } | { ok: false; reason: string; fixes: string[] };

export function headlineLimit(lettering: Lettering, sku: Sku): number {
  if (sku === "framed-print" && lettering === "script") return 28;
  if (sku === "framed-print" && lettering === "block") return 32;
  if (sku === "framed-print") return 40;
  if (sku === "blanket" || sku === "mug") return 60;
  if (sku === "candle") return 24;
  if (sku === "ornament") return 18;
  return 80;
}

export function checkPersonalization(sku: Sku, personalization: Personalization): LimitCheck {
  const headline = personalization.headline.trim();
  const limit = headlineLimit(personalization.lettering, sku);
  if (sku === "song") {
    const words = personalization.body.trim().split(/\s+/).filter(Boolean).length;
    if (words > 250) {
      return { ok: false, reason: "Lyrics are over 250 words.", fixes: ["Shorten the lyrics"] };
    }
    return { ok: true };
  }
  if (!headline) {
    return { ok: false, reason: "Add the line that will be printed.", fixes: ["Write a headline"] };
  }
  if (headline.length > limit) {
    const fixes = ["Split onto 2 lines"];
    if (personalization.lettering === "script") fixes.push("Switch to Serif");
    return {
      ok: false,
      reason: `"${headline}" is too long for one line in ${personalization.lettering} on this print. ${headline.length} / ${limit}.`,
      fixes,
    };
  }
  if (sku === "framed-print" && personalization.body.trim().length > 400) {
    return { ok: false, reason: "The body is over 400 characters.", fixes: ["Shorten the body"] };
  }
  if (sku === "candle" && personalization.body.trim().length > 24) {
    return { ok: false, reason: "Candle labels are 2 lines of 24 characters.", fixes: ["Shorten the second line"] };
  }
  if (sku === "ornament" && personalization.body.trim().length > 18) {
    return { ok: false, reason: "The back of the ornament is 2 lines of 18 characters.", fixes: ["Shorten the back"] };
  }
  return { ok: true };
}
