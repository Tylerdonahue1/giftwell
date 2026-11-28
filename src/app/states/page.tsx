export default function StatesPage() {
  return (
    <main className="phone" style={{ height: "auto", minHeight: "100dvh", padding: 16 }}>
      <h1 style={{ fontSize: 22 }}>Widget states</h1>
      <section className="stack">
        <article className="warn"><strong>Apple Pay didn't go through</strong><p>Your card wasn't charged. Everything you entered is saved, including the address and the engraving.</p><button className="burgundy">Try again</button></article>
        <article className="warn"><strong>Standard won't reach this address by Dec 20</strong><p>Shipping to Anchorage, AK takes longer. Standard arrives Tue, Dec 22.</p><button className="ghost">Express, arrives Fri, Dec 18 · $24.95 shipping</button></article>
        <article className="warn"><strong>Our engraver flagged the engraving</strong><p>“Stop and name the flowers” is too long for one line in script.</p><button className="ghost">Split onto 2 lines</button><button className="ghost">Switch to Serif</button></article>
        <article className="warn"><strong>USPS delay: now arriving Mon, Dec 21</strong><p>That is a day after her birthday.</p><button className="burgundy">Reship free by express, arrives Dec 18</button></article>
        <article className="warn"><strong>Couldn't reach Giftwell</strong><p>Check your connection. Your picks are saved.</p><button className="ghost">Retry</button></article>
      </section>
    </main>
  );
}
