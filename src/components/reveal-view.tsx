import { formatWeekdayMonthDay } from "@/lib/dates";
import type { RevealCard } from "@/lib/session-seal";

export function RevealView({ card }: { card: RevealCard }) {
  const giver = card.giver || "Someone";
  const recipient = card.recipient || "you";
  const arrival = card.arrival.includes("Arrives") ? card.arrival.replace(/^Arrives /, "") : card.arrival;
  const proof = `/api/preview/${card.orderId}?headline=${encodeURIComponent(card.headline)}&body=${encodeURIComponent(card.body || card.message)}&lettering=${card.lettering}&frame=${card.frame}`;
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
          “{card.message}”
        </blockquote>
        <div>Love, {giver}</div>
        <div style={{ marginTop: 24, border: "1px solid #eee", borderRadius: 16, padding: 16 }}>
          {card.sku === "song" ? (
            <audio controls src={`/api/song/${card.orderId}`} style={{ width: "100%", marginTop: 12 }} />
          ) : (
            <img alt="The gift" src={proof} style={{ width: "100%", borderRadius: 12 }} />
          )}
          <p style={{ textAlign: "center" }}>It arrives {arrival || formatWeekdayMonthDay(new Date().toISOString().slice(0, 10))}. The message is yours either way.</p>
        </div>
        <p style={{ textAlign: "center" }}><a href={`mailto:?subject=${encodeURIComponent("Thank you")}`}>Send {giver} a thank-you</a></p>
        <p style={{ textAlign: "center", color: "#777" }}>Private link from Giftwell · No account needed</p>
      </section>
    </main>
  );
}

export function RevealMissing() {
  return (
    <main style={{ maxWidth: 420, margin: "0 auto", padding: 24 }}>
      <h1>This gift link is not valid.</h1>
      <p>Ask the person who sent it for a fresh link.</p>
    </main>
  );
}
