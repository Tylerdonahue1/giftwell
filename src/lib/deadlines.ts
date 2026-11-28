import type { Product, Sku } from "@/lib/catalog";
import { productBySku } from "@/lib/catalog";
import {
  EXPRESS_CUTOFF,
  SONG_CUTOFF,
  STANDARD_CUTOFF,
  addBusinessDays,
  calendarDaysBetween,
  formatMonthDay,
  nextBusinessDay,
  pacificYmd,
} from "@/lib/dates";

export type Region = "contiguous" | "remote";
export type Method = "standard" | "express" | "digital";

const FULFILLMENT_BUSINESS_DAYS = 5;
const TRANSIT: Record<Region, { standard: number; express: number }> = {
  contiguous: { standard: 4, express: 3 },
  remote: { standard: 8, express: 5 },
};

/**
 * Worst case: submit the next business day, then 5 fulfillment business days,
 * then the slow transit. Weekends and December 25 are skipped.
 */
export function worstCaseArrival(now: Date, method: "standard" | "express", region: Region): string {
  const submitted = nextBusinessDay(pacificYmd(now));
  const fulfilled = addBusinessDays(submitted, FULFILLMENT_BUSINESS_DAYS);
  return addBusinessDays(fulfilled, TRANSIT[region][method]);
}

export function arrivesInTime(arrival: string, deadline: string): boolean {
  return calendarDaysBetween(arrival, deadline) >= 1;
}

export function daysBefore(arrival: string, deadline: string): number {
  return calendarDaysBetween(arrival, deadline);
}

export type Offer =
  | {
      available: true;
      method: "standard" | "express" | "digital";
      arrival: string | null;
      daysEarly: number | null;
      expressOnly: boolean;
    }
  | { available: false; method: null; arrival: null; daysEarly: null; expressOnly: false; reason: string };

export function offerForProduct(product: Product, now: Date, deadline: string, region: Region): Offer {
  if (product.digital || product.sku === "song") {
    if (now.getTime() > SONG_CUTOFF.getTime()) {
      return { available: false, method: null, arrival: null, daysEarly: null, expressOnly: false, reason: "The song cutoff has passed." };
    }
    const arrival = pacificYmd(now);
    if (!arrivesInTime(arrival, deadline) && calendarDaysBetween(arrival, deadline) < 0) {
      return { available: false, method: null, arrival: null, daysEarly: null, expressOnly: false, reason: "The deadline is already past." };
    }
    const early = Math.max(0, daysBefore(arrival, deadline));
    return { available: true, method: "digital", arrival, daysEarly: early, expressOnly: false };
  }

  const standardOpen = now.getTime() <= STANDARD_CUTOFF.getTime();
  const expressOpen = now.getTime() <= EXPRESS_CUTOFF.getTime();
  const standardArrival = worstCaseArrival(now, "standard", region);
  const expressArrival = worstCaseArrival(now, "express", region);
  const standardOk = standardOpen && arrivesInTime(standardArrival, deadline);
  const expressOk = expressOpen && arrivesInTime(expressArrival, deadline);

  if (standardOk) {
    return {
      available: true,
      method: "standard",
      arrival: standardArrival,
      daysEarly: daysBefore(standardArrival, deadline),
      expressOnly: false,
    };
  }
  if (expressOk) {
    return {
      available: true,
      method: "express",
      arrival: expressArrival,
      daysEarly: daysBefore(expressArrival, deadline),
      expressOnly: true,
    };
  }
  return {
    available: false,
    method: null,
    arrival: null,
    daysEarly: null,
    expressOnly: false,
    reason: "It cannot arrive at least a day before the deadline.",
  };
}

export function arrivalCopy(arrival: string, daysEarly: number, deadlineLabel: string): string {
  const when = formatMonthDay(arrival);
  if (daysEarly === 1) return `Arrives ${when}, 1 day before ${deadlineLabel}`;
  return `Arrives ${when}, ${daysEarly} days before ${deadlineLabel}`;
}

export function regionForState(state: string | null | undefined): Region {
  const code = (state ?? "").trim().toUpperCase();
  if (code === "AK" || code === "HI") return "remote";
  return "contiguous";
}

export function physicalSkus(): Sku[] {
  return ["blanket", "framed-print", "candle", "mug", "ornament", "lyric-print"];
}

export function productOffer(sku: string, now: Date, deadline: string, region: Region): Offer | null {
  const product = productBySku(sku);
  if (!product) return null;
  return offerForProduct(product, now, deadline, region);
}
