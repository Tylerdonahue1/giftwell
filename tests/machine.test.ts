import { describe, expect, it } from "vitest";
import { assertTransition, canTransition } from "@/lib/orders/machine";
import { OrderTransitionError } from "@/lib/orders/types";

describe("order state machine", () => {
  it("walks the happy path one legal step at a time", () => {
    const path = [
      "draft",
      "personalized",
      "proof_approved",
      "quoted",
      "checkout_open",
      "paid",
      "awaiting_approval",
      "approved",
      "submitted",
      "in_fulfillment",
      "shipped",
      "delivered",
    ] as const;
    for (let index = 1; index < path.length; index += 1) {
      expect(canTransition(path[index - 1], path[index])).toBe(true);
    }
  });

  it("rejects skipping from draft to paid or submitted", () => {
    expect(canTransition("draft", "paid")).toBe(false);
    expect(canTransition("draft", "submitted")).toBe(false);
    expect(canTransition("proof_approved", "paid")).toBe(false);
    expect(() => assertTransition("personalized", "submitted")).toThrow(OrderTransitionError);
  });

  it("allows cancellation before submission and not after", () => {
    expect(canTransition("awaiting_approval", "cancelled")).toBe(true);
    expect(canTransition("approved", "cancelled")).toBe(true);
    expect(canTransition("submitted", "cancelled")).toBe(false);
    expect(canTransition("shipped", "cancelled")).toBe(false);
    expect(canTransition("delivered", "refunded")).toBe(false);
  });

  it("lets a digital order finish from fulfillment without a shipment", () => {
    expect(canTransition("in_fulfillment", "delivered")).toBe(true);
  });
});
