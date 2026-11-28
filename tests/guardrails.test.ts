import { describe, expect, it } from "vitest";
import { checkPersonalization, emptyPersonalization } from "@/lib/catalog";
import { pacificTime } from "@/lib/dates";
import { suggestGifts } from "@/lib/gifts";
import { quoteOrder } from "@/lib/pricing";
import { blankProfile } from "@/lib/profiles";
import { createMemoryStore } from "@/lib/orders/memory-store";
import { sampleOrder } from "@/lib/orders/sample";
import { GuardrailError } from "@/lib/orders/types";

function lindaProfile() {
  const profile = blankProfile("session", "web");
  profile.recipientName = "Linda";
  profile.relationship = "mom";
  profile.pronouns = "she";
  profile.memory = "Every summer she took us hiking on Mount Tam and made us stop to name every wildflower.";
  profile.loves = "Her garden, morning walks, and a little gold.";
  profile.deadline = "2026-12-20";
  profile.deadlineLabel = "her birthday";
  profile.budgetCents = 8000;
  profile.budgetLabel = "Under $80";
  profile.intakeStep = "done";
  return profile;
}

describe("catalog guardrails", () => {
  it("ranks from the story and keeps the framed print inside an $80 delivered budget", () => {
    const suggestion = suggestGifts(lindaProfile(), "web", pacificTime(2026, 11, 28, 12, 0));
    expect(suggestion.cards[0]?.sku).toBe("framed-print");
    expect(suggestion.cards[0]?.title).toBe("Framed wildflower print");
    expect(suggestion.cards.some((card) => card.sku === "blanket")).toBe(false);
    expect(suggestion.cards.some((card) => card.sku === "song")).toBe(true);
    expect(suggestion.ledWithSong).toBe(false);
  });

  it("leads with the song when nothing physical can arrive in time", () => {
    const suggestion = suggestGifts(lindaProfile(), "web", pacificTime(2026, 12, 16, 12, 0));
    expect(suggestion.ledWithSong).toBe(true);
    expect(suggestion.cards[0]?.sku).toBe("song");
    expect(suggestion.cards.every((card) => card.sku === "song" || !card.purchasable)).toBe(true);
  });

  it("shows express cost only when express is the method that makes the deadline", () => {
    const profile = lindaProfile();
    profile.deadline = "2026-12-22";
    const suggestion = suggestGifts(profile, "web", pacificTime(2026, 12, 8, 10, 0));
    const print = suggestion.cards.find((card) => card.sku === "framed-print");
    expect(print?.expressOnly).toBe(true);
    expect(print?.arrivalLabel).toContain("Express");
    expect(print?.arrivalLabel).toContain("14.99");
  });

  it("keeps the song visible in ChatGPT only as a handoff, not a purchase", () => {
    const suggestion = suggestGifts(lindaProfile(), "chatgpt", pacificTime(2026, 11, 28, 12, 0));
    const song = suggestion.cards.find((card) => card.sku === "song");
    expect(song?.purchasable).toBe(false);
    expect(song?.cta).toBe("Finish on giftwell.com");
    expect(suggestion.cards.filter((card) => card.sku !== "song").every((card) => card.purchasable)).toBe(true);
  });

  it("rejects a script line that does not fit the print", () => {
    const personalization = emptyPersonalization();
    personalization.headline = "Stop and name the flowers please";
    personalization.lettering = "script";
    const result = checkPersonalization("framed-print", personalization);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fixes).toContain("Switch to Serif");
  });

  it("makes the quote equal item plus shipping plus tax", () => {
    const quote = quoteOrder({ sku: "framed-print", shippingMethod: "standard", state: "CA" });
    expect(quote.itemCents + quote.shippingCents + quote.taxCents).toBe(quote.totalCents);
    expect(quote.shippingCents).toBe(0);
    expect(quote.taxCents).toBe(Math.round(6900 * 0.0925));
    const express = quoteOrder({ sku: "framed-print", shippingMethod: "express", state: "CA" });
    expect(express.shippingCents).toBe(1499);
    expect(express.itemCents + express.shippingCents + express.taxCents).toBe(express.totalCents);
  });
});

describe("order guardrails", () => {
  it("refuses checkout without an approved proof", async () => {
    const store = createMemoryStore();
    const order = sampleOrder({ status: "quoted", addressValidatedAt: new Date().toISOString() });
    await store.saveOrder(order);
    await expect(
      store.saveOrder({ ...order, status: "checkout_open" }),
    ).rejects.toBeInstanceOf(GuardrailError);
  });

  it("refuses supplier submission without payment, approval, and a validated address", async () => {
    const store = createMemoryStore();
    const paid = sampleOrder({
      status: "approved",
      proofApprovedAt: new Date().toISOString(),
      paidAt: new Date().toISOString(),
      humanApprovedAt: new Date().toISOString(),
    });
    await store.saveOrder({ ...paid, status: "draft" });
    await store.saveOrder({ ...paid, status: "personalized", proofApprovedAt: null, paidAt: null, humanApprovedAt: null });
    await store.saveOrder({
      ...paid,
      status: "proof_approved",
      paidAt: null,
      humanApprovedAt: null,
    });
    await store.saveOrder({ ...paid, status: "quoted", paidAt: null, humanApprovedAt: null });
    await store.saveOrder({ ...paid, status: "checkout_open", paidAt: null, humanApprovedAt: null });
    await store.saveOrder({ ...paid, status: "paid", humanApprovedAt: null });
    await store.saveOrder({ ...paid, status: "awaiting_approval", humanApprovedAt: null });
    await store.saveOrder(paid);

    await expect(store.saveOrder({ ...paid, status: "submitted", paidAt: null })).rejects.toBeInstanceOf(GuardrailError);
    await expect(store.saveOrder({ ...paid, status: "submitted", humanApprovedAt: null })).rejects.toBeInstanceOf(GuardrailError);
    await expect(store.saveOrder({ ...paid, status: "submitted" })).rejects.toBeInstanceOf(GuardrailError);
  });

  it("allows supplier submission after payment, human approval, and a validated address", async () => {
    const store = createMemoryStore();
    const now = new Date().toISOString();
    const order = sampleOrder({
      status: "approved",
      proofApprovedAt: now,
      paidAt: now,
      humanApprovedAt: now,
      addressValidatedAt: now,
    });
    await store.saveOrder({ ...order, status: "draft", proofApprovedAt: null, paidAt: null, humanApprovedAt: null, addressValidatedAt: null });
    await store.saveOrder({ ...order, status: "personalized", proofApprovedAt: null, paidAt: null, humanApprovedAt: null, addressValidatedAt: null });
    await store.saveOrder({ ...order, status: "proof_approved", paidAt: null, humanApprovedAt: null });
    await store.saveOrder({ ...order, status: "quoted", paidAt: null, humanApprovedAt: null });
    await store.saveOrder({ ...order, status: "checkout_open", paidAt: null, humanApprovedAt: null });
    await store.saveOrder({ ...order, status: "paid", humanApprovedAt: null });
    await store.saveOrder({ ...order, status: "awaiting_approval", humanApprovedAt: null });
    await store.saveOrder(order);
    const submitted = await store.saveOrder({ ...order, status: "submitted" });
    expect(submitted.status).toBe("submitted");
  });
});
