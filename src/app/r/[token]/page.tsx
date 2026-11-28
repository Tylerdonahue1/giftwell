import { formatWeekdayMonthDay } from "@/lib/dates";
import { getStore } from "@/lib/orders";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function RevealPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await getStore().getOrderByReveal(token);
  if (!order) notFound();
  const profile = order.profileId ? await getStore().getProfileById(order.profileId) : null;
  const giver = order.personalization.fromName || profile?.giverName || "Someone";
  const recipient = profile?.recipientName || "you";
  const arrival = order.arrivalDate ? formatWeekdayMonthDay(order.arrivalDate) : "";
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
          {order.songUrl || order.sku === "song" ? (
            <audio controls src={`/api/song/${order.id}`} style={{ width: "100%", marginTop: 12 }} />
          ) : (
            <img alt="The gift" src={`/api/preview/${order.id}`} style={{ width: "100%", marginTop: 12, borderRadius: 12 }} />
          )}
          <p style={{ textAlign: "center" }}>It arrives {arrival}. The message is yours either way. Peek now or wait for the box.</p>
        </div>
        <p style={{ textAlign: "center" }}><a href={`mailto:?subject=Thank you`}>Send {giver} a thank-you</a></p>
        <p style={{ textAlign: "center", color: "#777" }}>Private link from Giftwell · No account needed</p>
      </section>
    </main>
  );
}
