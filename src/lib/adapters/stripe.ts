import Stripe from "stripe";

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY);
}

function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured.");
  return new Stripe(key);
}

export async function createPaymentIntent(input: { amountCents: number; orderId: string; receiptEmail?: string }) {
  if (!stripeConfigured()) {
    return { mode: "stub" as const, clientSecret: null, paymentIntentId: `stub_${input.orderId}` };
  }
  const intent = await stripe().paymentIntents.create({
    amount: input.amountCents,
    currency: "usd",
    automatic_payment_methods: { enabled: true },
    receipt_email: input.receiptEmail,
    metadata: { orderId: input.orderId },
  });
  return { mode: "stripe" as const, clientSecret: intent.client_secret, paymentIntentId: intent.id };
}

export async function paymentSucceeded(paymentIntentId: string): Promise<boolean> {
  if (paymentIntentId.startsWith("stub_")) return true;
  const intent = await stripe().paymentIntents.retrieve(paymentIntentId);
  return intent.status === "succeeded";
}

export async function refundPayment(paymentIntentId: string): Promise<{ mode: "stripe" | "stub"; id: string }> {
  if (!paymentIntentId || paymentIntentId.startsWith("stub_") || !stripeConfigured()) {
    return { mode: "stub", id: `stub_re_${paymentIntentId}` };
  }
  const refund = await stripe().refunds.create({ payment_intent: paymentIntentId });
  return { mode: "stripe", id: refund.id };
}
