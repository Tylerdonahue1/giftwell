import { GuardrailError, OrderTransitionError, type Order, type OrderStatus } from "@/lib/orders/types";

const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ["personalized", "cancelled"],
  personalized: ["personalized", "proof_approved", "cancelled"],
  proof_approved: ["personalized", "quoted", "cancelled"],
  quoted: ["quoted", "checkout_open", "personalized", "cancelled"],
  checkout_open: ["quoted", "paid", "cancelled"],
  paid: ["awaiting_approval", "cancelled", "refunded"],
  awaiting_approval: ["approved", "cancelled", "refunded"],
  approved: ["submitted", "cancelled", "refunded"],
  submitted: ["in_fulfillment", "refunded"],
  in_fulfillment: ["shipped", "delivered", "refunded"],
  shipped: ["delivered", "refunded"],
  delivered: [],
  cancelled: [],
  refunded: [],
};

const CHECKOUT_STATUSES: OrderStatus[] = ["checkout_open", "paid", "awaiting_approval", "approved", "submitted", "in_fulfillment", "shipped", "delivered"];
const SUPPLIER_STATUSES: OrderStatus[] = ["submitted", "in_fulfillment", "shipped", "delivered"];

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) throw new OrderTransitionError(from, to);
}

export function assertOrderGuards(before: Order | null, next: Order): void {
  if (before) assertTransition(before.status, next.status);

  const enteredCheckout = CHECKOUT_STATUSES.includes(next.status) && next.status !== "cancelled";
  if (enteredCheckout && !next.proofApprovedAt) {
    throw new GuardrailError("Checkout requires an approved proof.");
  }

  const enteredSupplier = SUPPLIER_STATUSES.includes(next.status);
  if (enteredSupplier && !next.paidAt) {
    throw new GuardrailError("A physical or digital order cannot be submitted before payment.");
  }
  if (enteredSupplier && !next.humanApprovedAt) {
    throw new GuardrailError("Supplier submission waits for a person in the ops console.");
  }
  if (enteredSupplier && !next.isDigital && !next.addressValidatedAt) {
    throw new GuardrailError("A physical shipment needs a validated address.");
  }
  if ((next.status === "shipped" || (next.status === "in_fulfillment" && !next.isDigital)) && !next.addressValidatedAt && !next.isDigital) {
    throw new GuardrailError("A physical shipment needs a validated address.");
  }
}

export function assertCanOpenCheckout(order: Order): void {
  if (!order.proofApprovedAt) throw new GuardrailError("Checkout requires an approved proof.");
  if (!order.isDigital && !order.addressValidatedAt) {
    throw new GuardrailError("A physical shipment needs a validated address.");
  }
  assertTransition(order.status, "checkout_open");
}

export function assertCanSubmitSupplier(order: Order): void {
  if (!order.paidAt) throw new GuardrailError("Supplier submission requires payment.");
  if (!order.humanApprovedAt) throw new GuardrailError("Supplier submission waits for a person in the ops console.");
  if (!order.isDigital && !order.addressValidatedAt) {
    throw new GuardrailError("A physical shipment needs a validated address.");
  }
  assertTransition(order.status, "submitted");
}

export { TRANSITIONS };
