import { EXPRESS_CENTS, PRODUCTS, productBySku, type Host, type Sku } from "@/lib/catalog";
import { cardCopy, deliveredLabel, priceLabel, signalsFrom, suggestionIntro } from "@/lib/copy";
import { arrivalCopy, offerForProduct, type Region } from "@/lib/deadlines";
import { aboutDeliveredCents } from "@/lib/pricing";
import type { Profile } from "@/lib/profiles";

export type GiftCard = {
  sku: Sku;
  badge: string | null;
  title: string;
  subtitle: string;
  priceLabel: string;
  deliveredLabel: string;
  arrivalLabel: string;
  reason: string;
  cta: string;
  mirror: string;
  purchasable: boolean;
  handoff: boolean;
  art: string;
  expressOnly: boolean;
  expressCents: number;
};

export type Suggestion = {
  intro: string;
  cards: GiftCard[];
  physicalCount: number;
  ledWithSong: boolean;
};

function score(sku: Sku, profile: Profile): number {
  const signals = signalsFrom(profile);
  let value = 0;
  if (sku === "framed-print" && signals.flowers) value += 8;
  if (sku === "framed-print") value += 3;
  if (sku === "candle" && signals.garden) value += 6;
  if (sku === "blanket" && signals.walks) value += 6;
  if (sku === "song" && signals.songworthy) value += 5;
  if (sku === "mug") value += 2;
  if (sku === "ornament") value += 2;
  if (sku === "blanket" && signals.flowers) value += 1;
  return value;
}

function withinBudget(retailCents: number, digital: boolean, budgetCents: number | null): boolean {
  if (budgetCents == null) return true;
  if (digital) return retailCents <= budgetCents;
  return aboutDeliveredCents(retailCents) <= budgetCents;
}

export function suggestGifts(profile: Profile, host: Host, now: Date, region: Region = "contiguous"): Suggestion {
  const deadline = profile.deadline;
  if (!deadline) {
    return { intro: "I still need the day it has to arrive.", cards: [], physicalCount: 0, ledWithSong: false };
  }

  const ranked = PRODUCTS.filter((product) => product.sku !== "lyric-print")
    .map((product) => ({ product, offer: offerForProduct(product, now, deadline, region), score: score(product.sku, profile) }))
    .filter((entry) => entry.offer.available)
    .filter((entry) => withinBudget(entry.product.retailCents, entry.product.digital, profile.budgetCents))
    .sort((a, b) => b.score - a.score || a.product.rank - b.product.rank);

  const physical = ranked.filter((entry) => !entry.product.digital);
  const song = ranked.find((entry) => entry.product.sku === "song");
  const ledWithSong = physical.length === 0 && Boolean(song);

  const chosen = ledWithSong ? [song!, ...physical].filter(Boolean).slice(0, 3) : ranked.slice(0, 3);

  const cards: GiftCard[] = chosen.flatMap((entry) => {
    if (!entry) return [];
    const copy = cardCopy(entry.product.sku, profile, entry.product);
    const hiddenFromChatgpt = host === "chatgpt" && !entry.product.chatgpt;
    const offer = entry.offer;
    if (!offer.available || !offer.arrival) return [];
    const arrivalLabel =
      entry.product.digital && !hiddenFromChatgpt
        ? `Ready by ${arrivalCopy(offer.arrival, offer.daysEarly ?? 0, profile.deadlineLabel).replace("Arrives ", "")}`
        : offer.expressOnly
          ? `${arrivalCopy(offer.arrival, offer.daysEarly ?? 0, profile.deadlineLabel).replace("Arrives", "Arrives by")} with Express, +$${EXPRESS_CENTS / 100}`
          : arrivalCopy(offer.arrival, offer.daysEarly ?? 0, profile.deadlineLabel);
    return [
      {
        sku: entry.product.sku,
        badge: cardsBadge(entry.product.sku, ledWithSong, chosen[0]?.product.sku),
        title: copy.title,
        subtitle: copy.subtitle,
        priceLabel: priceLabel(entry.product.retailCents),
        deliveredLabel: deliveredLabel(entry.product.retailCents, entry.product.digital),
        arrivalLabel: entry.product.digital ? readyCopy(offer.arrival, offer.daysEarly ?? 0, profile.deadlineLabel) : arrivalLabel,
        reason: copy.reason,
        cta: hiddenFromChatgpt ? "Finish on giftwell.com" : copy.cta,
        mirror: hiddenFromChatgpt ? "Finish the song on giftwell.com" : copy.cta.replace("Choose this", "Choose the"),
        purchasable: !hiddenFromChatgpt,
        handoff: hiddenFromChatgpt,
        art: copy.art,
        expressOnly: offer.expressOnly,
        expressCents: offer.expressOnly ? EXPRESS_CENTS : 0,
      },
    ];
  });

  // Badge the first purchasable card.
  const firstBuyable = cards.find((card) => card.purchasable);
  if (firstBuyable) firstBuyable.badge = "Best match";

  return {
    intro: ledWithSong
      ? `Nothing physical arrives a day before ${profile.deadlineLabel}. The song does, the same day, and it is the one to start with.`
      : suggestionIntro(profile, cards.length, profile.budgetLabel),
    cards,
    physicalCount: cards.filter((card) => card.sku !== "song" && card.purchasable).length,
    ledWithSong,
  };
}

function cardsBadge(sku: Sku, ledWithSong: boolean, firstSku: Sku | undefined): string | null {
  if (ledWithSong && sku === "song") return "Best match";
  if (sku === firstSku) return "Best match";
  return null;
}

function readyCopy(arrival: string, daysEarly: number, deadlineLabel: string): string {
  const [, month, day] = arrival.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const label = `${months[Number(month) - 1]} ${Number(day)}`;
  if (daysEarly <= 0) return `Ready ${label}`;
  return `Ready by ${label}, ${daysEarly} day${daysEarly === 1 ? "" : "s"} before ${deadlineLabel}`;
}

export function purchasableSkus(host: Host): Sku[] {
  return PRODUCTS.filter((product) => host === "web" || product.chatgpt).map((product) => product.sku);
}

export function assertHostCanSell(sku: string, host: Host): void {
  const product = productBySku(sku);
  if (!product) throw new Error(`Unknown product ${sku}`);
  if (host === "chatgpt" && !product.chatgpt) {
    throw new Error("Songs and lyric prints are bought on giftwell.com, not in ChatGPT.");
  }
}
