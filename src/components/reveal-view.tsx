"use client";

import { useEffect, useState } from "react";
import { orderFromBrowser } from "@/lib/browser-state";
import { formatWeekdayMonthDay } from "@/lib/dates";
import type { Profile } from "@/lib/profiles";
import type { Order } from "@/lib/orders/types";

export function RevealView({ token }: { token: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const found = orderFromBrowser(token);
    setOrder(found.order);
    setProfile(found.profile);
    setMissing(!found.order);
  }, [token]);

  if (missing) {
    return (
      <main style={{ maxWidth: 420, margin: "0 auto", padding: 24 }}>
        <h1>This gift link is not on this browser yet.</h1>
        <p>Open it from the same chat that placed the order. A Supabase project makes the link work on any device.</p>
      </main>
    );
  }
  if (!order) return null;
  const giver = order.personalization.fromName || profile?.giverName || "Someone";
  const recipient = profile?.recipientName || "you";
  const arrival = order.arrivalDate ? formatWeekdayMonthDay(order.arrivalDate) : "";
  const proof = `/api/preview/${order.id}?headline=${encodeURIComponent(order.personalization.headline)}&body=${encodeURIComponent(order.personalization.body || order.personalization.cardMessage)}&lettering=${order.lettering}&frame=${order.variantId}`;
  return (
    <main style={{ maxWidth: 420, margin: "0 auto", background: "white", minHeight: "100dvh" }}>
      <header style={{ background: "#7d1e32", color: "white", padding: "48px 24px 32px" }}>
        <div style={{ letterSpacing: "0.14em", fontSize: 13 }}>A GIFT FROM {giver.toUpperCase()}</div>
        <h1 style={{ fontFamily: "Instrument Serif, Georgia, serif", fontWeight: 400, fontSize: 56, lineHeight: 0.95, margin: "12px 0 0" }}>
          Happy birthday, {recipient}.
        </h1>
      </header>
      <section style={{ padding: 24 }}>
        <blockquote style={{ fontFamily: "Instrument Serif, Georgia, serif", fontSize: 28, lineHeight: 1.25, margin: "8px 0" }}>
          “{order.personalization.cardMessage}”
        </blockquote>
        <div>Love, {giver}</div>
        <div style={{ marginTop: 24, border: "1px solid #eee", borderRadius: 16, padding: 16 }}>
          <div style={{ background: "#f3eee6", borderRadius: 12, minHeight: 140, display: "grid", placeItems: "center" }}>
            <span style={{ background: "white", borderRadius: 999, padding: "8px 12px" }}>Something for your walks</span>
          </div>
          {order.sku === "song" ? (
            <audio controls src={`/api/song/${order.id}`} style={{ width: "100%", marginTop: 12 }} />
          ) : (
            <img alt="The gift" src={proof} style={{ width: "100%", marginTop: 12, borderRadius: 12 }} />
          )}
          <p style={{ textAlign: "center" }}>It arrives {arrival}. The message is yours either way. Peek now or wait for the box.</p>
        </div>
        <p style={{ textAlign: "center" }}><a href={`mailto:?subject=Thank you`}>Send {giver} a thank-you</a></p>
        <p style={{ textAlign: "center", color: "#777" }}>Private link from Giftwell · No account needed</p>
      </section>
    </main>
  );
}