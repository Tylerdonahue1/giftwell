"use client";

import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useState } from "react";

const publishable = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
const stripePromise = publishable ? loadStripe(publishable) : null;

export function PaymentTray(props: {
  state: { orderId: string; clientSecret: string; totalLabel: string };
  sessionId: string;
  host: string;
  onClose: () => void;
  onPaid: (label: string) => void;
}) {
  if (!stripePromise) return null;
  return (
    <div className="pay-sheet">
      <Elements stripe={stripePromise} options={{ clientSecret: props.state.clientSecret }}>
        <CheckoutForm {...props} />
      </Elements>
    </div>
  );
}

function CheckoutForm(props: {
  state: { orderId: string; clientSecret: string; totalLabel: string };
  sessionId: string;
  host: string;
  onClose: () => void;
  onPaid: (label: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function pay() {
    if (!stripe || !elements) return;
    setBusy(true);
    setError("");
    const result = await stripe.confirmPayment({ elements, redirect: "if_required" });
    if (result.error || result.paymentIntent?.status !== "succeeded") {
      setError(result.error?.message || "The payment didn't go through. Nothing was charged.");
      setBusy(false);
      return;
    }
    const response = await fetch("/api/mcp-app-host/call-tool", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-giftwell-session": props.sessionId, "x-giftwell-host": props.host },
      body: JSON.stringify({ name: "complete_checkout", arguments: { orderId: props.state.orderId, paymentIntentId: result.paymentIntent.id } }),
    });
    if (!response.ok) {
      setError("Giftwell couldn't record the payment.");
      setBusy(false);
      return;
    }
    props.onPaid(props.state.totalLabel);
  }

  return (
    <div className="stack">
      <strong>Pay {props.state.totalLabel}</strong>
      <PaymentElement />
      {error ? <div className="warn">{error} <button className="ghost" type="button" onClick={pay}>Try again</button></div> : null}
      <button className="burgundy" type="button" disabled={busy || !stripe} onClick={pay}>{busy ? "Paying…" : `Pay ${props.state.totalLabel}`}</button>
      <button className="texty" type="button" onClick={props.onClose}>Pay with card instead</button>
    </div>
  );
}
