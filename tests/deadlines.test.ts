import { describe, expect, it } from "vitest";
import { pacificTime, pacificYmd } from "@/lib/dates";
import { arrivesInTime, offerForProduct, worstCaseArrival } from "@/lib/deadlines";
import { productBySku } from "@/lib/catalog";

describe("business-day arrival", () => {
  it("skips weekends and Christmas when counting fulfillment and transit", () => {
    const friday = pacificTime(2026, 12, 4, 10, 0);
    expect(pacificYmd(friday)).toBe("2026-12-04");
    expect(worstCaseArrival(friday, "standard", "contiguous")).toBe("2026-12-18");
    expect(worstCaseArrival(friday, "express", "contiguous")).toBe("2026-12-17");
  });

  it("requires the slowest arrival to be at least one calendar day before the deadline", () => {
    expect(arrivesInTime("2026-12-19", "2026-12-20")).toBe(true);
    expect(arrivesInTime("2026-12-20", "2026-12-20")).toBe(false);
  });

  it("offers express with its own arrival when standard misses and express makes it", () => {
    const now = pacificTime(2026, 12, 8, 10, 0);
    const offer = offerForProduct(productBySku("framed-print")!, now, "2026-12-22", "contiguous");
    expect(offer.available).toBe(true);
    if (!offer.available) return;
    expect(offer.expressOnly).toBe(true);
    expect(offer.method).toBe("express");
    expect(offer.arrival).toBe("2026-12-21");
  });

  it("hides physical goods after both cutoffs and still offers the song", () => {
    const now = pacificTime(2026, 12, 16, 12, 0);
    const print = offerForProduct(productBySku("framed-print")!, now, "2026-12-20", "contiguous");
    const song = offerForProduct(productBySku("song")!, now, "2026-12-20", "contiguous");
    expect(print.available).toBe(false);
    expect(song.available).toBe(true);
    if (!song.available) return;
    expect(song.method).toBe("digital");
  });

  it("treats Alaska as slower than the contiguous states", () => {
    const now = pacificTime(2026, 11, 28, 12, 0);
    const home = worstCaseArrival(now, "standard", "contiguous");
    const alaska = worstCaseArrival(now, "standard", "remote");
    expect(alaska > home).toBe(true);
  });
});
