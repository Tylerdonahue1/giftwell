import { describe, expect, it } from "vitest";
import { blankProfile } from "@/lib/profiles";
import { getStore, runOnInstance, withSession } from "@/lib/orders";
import { readReveal, sealSlice, signReveal } from "@/lib/session-seal";
import { sampleOrder } from "@/lib/orders/sample";
import { connectInProcess } from "@/mcp/in-process";
import { readLocalResource } from "@/mcp/resources";

describe("session cookie", () => {
  it("keeps one session out of another and round-trips through the seal", async () => {
    const profile = blankProfile("snap-session", "web");
    profile.recipientName = "Linda";
    const order = sampleOrder({
      sessionId: "snap-session",
      profileId: profile.id,
      status: "draft",
      revealToken: `reveal-${crypto.randomUUID()}`,
    });
    const first = await withSession("snap-session", null, async () => {
      await getStore().saveProfile(profile);
      await getStore().saveOrder(order);
      return getStore().getOrder(order.id);
    });
    expect(first.result?.publicNumber).toBe(order.publicNumber);
    expect(first.seal).toBeTruthy();
    expect(first.seal!.length).toBeLessThan(3800);

    const other = await withSession("someone-else", null, async () => getStore().getOrder(order.id));
    expect(other.result).toBeNull();

    const second = await withSession("snap-session", first.seal, async () => getStore().getOrder(order.id));
    expect(second.result?.id).toBe(order.id);

    const persisted = await runOnInstance(async () => getStore().getOrder(order.id));
    expect(persisted?.id).toBe(order.id);
    expect(sealSlice({ profiles: [profile], orders: [order] })).not.toContain(profile.recipientName);
  });

  it("signs a reveal link that any server can open", () => {
    const token = signReveal({
      orderId: "order-1",
      publicNumber: "GW-1",
      giver: "Tyler",
      recipient: "Linda",
      message: "Name the flowers.",
      headline: "Stop and name the flowers",
      body: "Name the flowers.",
      lettering: "script",
      frame: "black",
      sku: "framed-print",
      arrival: "Dec 11",
    });
    expect(token).not.toContain("Linda");
    const card = readReveal(token);
    expect(card?.recipient).toBe("Linda");
    expect(readReveal(`${token}tampered`)).toBeNull();
  });

  it("reads widget html in-process and lists tools without calling itself", async () => {
    const resource = readLocalResource("ui://giftwell/carousel");
    expect(resource.html).toContain("carousel");
    const connected = await connectInProcess();
    try {
      const tools = await connected.client.listTools();
      expect(tools.tools.some((tool) => tool.name === "suggest_gifts")).toBe(true);
    } finally {
      await connected.close();
    }
  });
});
