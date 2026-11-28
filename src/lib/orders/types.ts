import type { Host, Lettering, Personalization, Sku } from "@/lib/catalog";
import type { Address } from "@/lib/address";

export const ORDER_STATUSES = [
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
  "cancelled",
  "refunded",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type TimelineEvent = {
  id: string;
  label: string;
  at: string | null;
  state: "done" | "current" | "upcoming";
  note?: string;
};

export type EmailRecord = {
  id: string;
  to: string;
  subject: string;
  html: string;
  mode: "resend" | "stub";
  at: string;
};

export type Order = {
  id: string;
  publicNumber: string;
  sessionId: string;
  profileId: string | null;
  host: Host;
  status: OrderStatus;
  sku: Sku;
  variantId: string;
  variantLabel: string;
  personalization: Personalization;
  lettering: Lettering;
  isDigital: boolean;
  shippingMethod: "standard" | "express" | "digital";
  itemCents: number;
  addonCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  address: Address | null;
  addressValidatedAt: string | null;
  proofApprovedAt: string | null;
  previewPath: string | null;
  samplePath: string | null;
  sampleMode: "printful" | "satori" | null;
  quotedAt: string | null;
  checkoutOpenedAt: string | null;
  paidAt: string | null;
  paymentIntentId: string | null;
  paymentMode: "stripe" | "stub" | null;
  humanApprovedAt: string | null;
  humanApprovedBy: string | null;
  submittedAt: string | null;
  supplier: "printful" | "elevenlabs" | "stub" | null;
  supplierOrderId: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  cancelDeadline: string | null;
  arrivalDate: string | null;
  arrivalLabel: string;
  revealToken: string;
  revealChannel: "email" | "text" | "share";
  revealContact: string;
  revealSendAt: string | null;
  songUrl: string | null;
  lyrics: string;
  timelineNote: string;
  emails: EmailRecord[];
  flags: {
    paymentDeclined?: boolean;
    shippingDelay?: boolean;
    engravingRejected?: boolean;
  };
  createdAt: string;
  updatedAt: string;
};

export class GuardrailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GuardrailError";
  }
}

export class OrderTransitionError extends Error {
  constructor(from: OrderStatus, to: OrderStatus) {
    super(`Illegal order transition ${from} → ${to}`);
    this.name = "OrderTransitionError";
  }
}
