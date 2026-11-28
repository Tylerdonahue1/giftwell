import { describe, expect, it } from "vitest";
import { blankProfile } from "@/lib/profiles";
import { getStore, runWithRequestState } from "@/lib/orders";
import { decodeSnapshot, encodeSnapshot } from "@/lib/orders/snapshot";
import { sampleOrder } from "@/lib/orders/sample";

describe("serverless session snapshot", () => {
  it("round-trips an order through the header and a fresh request", async () => {
    const profile = blankProfile("snap-session", "web");
    profile.recipientName = "Linda";
    const order = sampleOrder({
    sessionId: "snap-session",
    profileId: profile.id,
    status: "draft",
    revealToken: `reveal-${crypto.randomUUID()}`,
  });
    const first = await runWithRequestState(null, async () => {
      await getStore().saveProfile(profile);
      await getStore().saveOrder(order);
      return getStore().getOrder(order.id);
    });
    expect(first.result?.publicNumber).toBe(order.publicNumber);
    const decoded = decodeSnapshot(first.snapshot);
    expect(decoded?.orders.some((item) => item.id === order.id)).toBe(true);

    const second = await runWithRequestState(first.snapshot, async () => getStore().getOrderByReveal(order.revealToken));
    expect(second.result?.id).toBe(order.id);
    expect(encodeSnapshot(decoded!).length).toBeGreaterThan(20);
  });
});