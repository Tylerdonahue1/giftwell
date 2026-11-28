"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { AddressFields, GiftData } from "@/components/native/types";

const ART: Record<string, string> = {
  frame: "/products/frame.jpg",
  candle: "/products/candle.jpg",
  blanket: "/products/blanket.jpg",
  mug: "/products/mug.jpg",
  ornament: "/products/ornament.jpg",
};

type Call = (name: string, args: Record<string, unknown>) => Promise<GiftData | null>;

export function GiftSurface({ initial, call, send }: { initial: GiftData; call: Call; send: (text: string) => Promise<void> }) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(name: string, args: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const next = await call(name, args);
      if (next && (next.view || next.cards || next.orderId)) setData(next);
      return next;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Giftwell couldn't finish that.";
      setError(message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  const view = data.view;
  return (
    <div className="space-y-3">
      {view === "carousel" ? <Carousel data={data} busy={busy} send={send} /> : null}
      {view === "options" ? <Options data={data} busy={busy} run={run} send={send} /> : null}
      {view === "personalize" || view === "studio" ? <Personalize data={data} busy={busy} run={run} send={send} /> : null}
      {view === "preview" ? <Proof data={data} busy={busy} run={run} send={send} onEdit={() => setData({ ...data, view: "personalize" })} /> : null}
      {view === "checkout" || view === "address" ? <Checkout data={data} busy={busy} run={run} send={send} /> : null}
      {view === "confirmation" || view === "tracker" || view === "cancelled" ? <Tracker data={data} send={send} /> : null}
      {error ? <p className="rounded-2xl bg-[#fff8f8] px-4 py-3 text-sm text-[#7d1e32]" role="alert">{error}</p> : null}
    </div>
  );
}

function Carousel({ data, busy, send }: { data: GiftData; busy: boolean; send: (text: string) => Promise<void> }) {
  const cards = data.cards ?? [];
  return (
    <div>
      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
        {cards.map((card) => (
          <article key={card.sku} className="w-[84%] shrink-0 snap-start overflow-hidden rounded-2xl border border-[#e7e2dc] bg-white">
            <div className="relative aspect-[4/3] bg-[#f3eee6]">
              {card.badge ? <span className="absolute top-3 left-3 rounded-full bg-white px-3 py-1 text-[13px]">{card.badge}</span> : null}
              {card.art && ART[card.art] ? (
                <img src={ART[card.art]} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-[13px] text-[#6d6d6d]">A song, delivered by link</div>
              )}
            </div>
            <div className="space-y-2 p-4">
              <h2 className="text-[22px] leading-tight tracking-tight">{card.title}</h2>
              <p className="text-[13px] text-[#6d6d6d]">{card.subtitle}</p>
              <p className="text-base"><strong>{card.priceLabel}</strong> · {card.deliveredLabel}</p>
              <p className="text-base text-[#1f7a45]">{card.arrivalLabel}</p>
              <p className="text-base">{card.reason}</p>
              <Button className="w-full" disabled={busy} onClick={() => void send(card.handoff ? "Finish the song on giftwell.com" : card.mirror || card.cta || "Choose this")}>{card.cta}</Button>
              {card.handoff ? <p className="text-[13px] text-[#6d6d6d]">Songs are bought on giftwell.com, not in ChatGPT.</p> : null}
            </div>
          </article>
        ))}
      </div>
      <p className="mt-2 text-[13px] text-[#6d6d6d]">{cards.length} ideas. Swipe sideways.</p>
    </div>
  );
}

function Options({ data, busy, run, send }: { data: GiftData; busy: boolean; run: Call; send: (text: string) => Promise<void> }) {
  return (
    <section className="space-y-3 rounded-2xl border border-[#e7e2dc] bg-white p-4">
      <h2 className="text-[22px] leading-tight tracking-tight">{data.title}</h2>
      <p className="text-[13px] text-[#6d6d6d]">{data.subtitle}</p>
      <p className="text-[13px] text-[#6d6d6d]">{data.groupLabel}</p>
      <div className="grid grid-cols-3 gap-2">
        {(data.variants ?? []).map((variant) => (
          <button
            key={variant.id}
            type="button"
            disabled={busy}
            onClick={() => void run("set_variant", { orderId: data.orderId, variantId: variant.id })}
            className={`min-h-24 rounded-2xl border px-2 py-3 text-left ${variant.selected ? "border-[#7d1e32]" : "border-[#e7e2dc]"}`}
          >
            <span className="block text-base font-medium">{variant.label}</span>
            <span className="block text-[13px] text-[#6d6d6d]">{variant.detail}</span>
            <span className="mt-1 block text-base">{variant.price}</span>
          </button>
        ))}
      </div>
      <p className="text-base text-[#1f7a45]">{data.arrivalLabel}</p>
      <p className="text-[13px] text-[#6d6d6d]">{data.shippingLabel}</p>
      <Button className="w-full" disabled={busy} onClick={() => void send(data.cta || "Personalize this print")}>{data.cta}</Button>
    </section>
  );
}

function Personalize({ data, busy, run, send }: { data: GiftData; busy: boolean; run: Call; send: (text: string) => Promise<void> }) {
  const message = data.personalization ?? {};
  const [headline, setHeadline] = useState(message.headline ?? "");
  const [card, setCard] = useState(message.cardMessage ?? "");
  const [fromName, setFromName] = useState(message.fromName ?? "");
  const [lettering, setLettering] = useState(message.lettering ?? "script");
  const limit = data.headlineLimit ?? 40;

  async function preview() {
    await run("update_personalization", { orderId: data.orderId, headline, cardMessage: card, fromName, lettering });
    const next = await run("render_preview", { orderId: data.orderId });
    if (next?.view === "preview" || next?.previewUrl) {
      await send("Show me the preview.");
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-[#e7e2dc] bg-white p-4">
      <p className="text-[13px] text-[#6d6d6d]">{data.note}</p>
      <div className="space-y-2">
        {(data.drafts ?? []).map((draft) => (
          <button
            key={draft.tone}
            type="button"
            disabled={busy}
            onClick={() => { setCard(draft.text); void run("update_personalization", { orderId: data.orderId, cardTone: draft.tone, cardMessage: draft.text }); }}
            className={`w-full rounded-2xl border px-3 py-3 text-left ${message.cardTone === draft.tone ? "border-[#7d1e32]" : "border-[#e7e2dc]"}`}
          >
            <span className="block text-base font-medium">{draft.label}</span>
            <span className="mt-1 block text-base">{draft.text}</span>
          </button>
        ))}
      </div>
      <label className="block space-y-2 text-[13px] text-[#6d6d6d]">
        Line on the print
        <Input value={headline} maxLength={80} onChange={(event) => setHeadline(event.target.value)} />
      </label>
      <p className="text-[13px] text-[#6d6d6d]">{headline.length} / {limit}</p>
      <label className="block space-y-2 text-[13px] text-[#6d6d6d]">
        Card in the box
        <Textarea value={card} onChange={(event) => setCard(event.target.value)} />
      </label>
      <label className="block space-y-2 text-[13px] text-[#6d6d6d]">
        Your name
        <Input value={fromName} onChange={(event) => setFromName(event.target.value)} />
      </label>
      <div className="grid grid-cols-3 gap-2">
        {["script", "serif", "block"].map((face) => (
          <button key={face} type="button" onClick={() => setLettering(face)} className={`h-16 rounded-2xl border capitalize ${lettering === face ? "border-[#7d1e32]" : "border-[#e7e2dc]"}`}>{face}</button>
        ))}
      </div>
      <div className="flex items-center justify-between text-base">
        <span>{data.variantLabel}</span>
        <span>{data.totalLabel}</span>
      </div>
      <p className="text-base text-[#1f7a45]">{data.arrivalLabel}</p>
      <Button className="w-full" disabled={busy} onClick={() => void preview()}>Preview this gift</Button>
    </section>
  );
}

function Proof({ data, busy, run, send, onEdit }: { data: GiftData; busy: boolean; run: Call; send: (text: string) => Promise<void>; onEdit: () => void }) {
  const message = data.personalization ?? {};
  async function approve() {
    const next = await run("approve_proof", { orderId: data.orderId });
    if (next) await send(`Approved. Send it to ${data.recipientName || "them"}.`);
  }
  return (
    <section className="space-y-3 rounded-2xl border border-[#e7e2dc] bg-white p-4">
      <img src={data.previewUrl} alt="Proof of the framed print" className="w-full rounded-xl bg-[#f3eee6]" />
      <p className="text-[13px] text-[#6d6d6d]">This is what will be printed</p>
      <p className="font-serif text-[28px] leading-tight italic">{message.headline}</p>
      <p className="text-base">Card: “{message.cardMessage}”</p>
      <div className="flex items-start justify-between gap-3">
        <strong>{data.totalLabel}</strong>
        <span className="text-[#1f7a45]">{data.arrivalLabel}</span>
      </div>
      <p className="text-base">{data.nothingCharged}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" disabled={busy} onClick={onEdit}>Edit</Button>
        <Button disabled={busy} onClick={() => void approve()}>Approve design</Button>
      </div>
    </section>
  );
}

function Checkout({ data, busy, run, send }: { data: GiftData; busy: boolean; run: Call; send: (text: string) => Promise<void> }) {
  const starting = data.address ?? {};
  const [address, setAddress] = useState<AddressFields>({
    name: starting.name ?? "",
    line1: starting.line1 ?? "",
    city: starting.city ?? "",
    state: starting.state ?? "",
    postalCode: starting.postalCode ?? "",
    phone: starting.phone ?? "",
  });
  const [method, setMethod] = useState(data.shippingMethod || "standard");
  const [channel, setChannel] = useState(data.revealChannel || "text");
  const [contact, setContact] = useState(data.revealContact ?? "");
  const total = data.lines?.at(-1)?.amount ?? "";

  function set(field: keyof AddressFields, value: string) {
    setAddress((current) => ({ ...current, [field]: value }));
  }

  async function pay() {
    const checked = await run("validate_address", { orderId: data.orderId, ...address });
    if (!checked || checked.addressError) return;
    await run("quote_order", { orderId: data.orderId, method: data.sku === "song" ? "digital" : method });
    const session = await run("create_checkout_session", { orderId: data.orderId, channel, contact });
    if (!session) return;
    if (session.payment?.mode === "stub") {
      await run("complete_checkout", { orderId: data.orderId, paymentIntentId: session.payment.paymentIntentId });
      await send(`Paid ${session.lines?.at(-1)?.amount || total}.`);
      return;
    }
    if (session.payment?.clientSecret) {
      await send("Continue to pay.");
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-[#e7e2dc] bg-white p-4">
      <h2 className="text-[22px] leading-tight">Checkout</h2>
      <p className="text-base"><strong>{data.productName}</strong></p>
      <p className="text-[13px] text-[#6d6d6d]">{data.variantLabel} · “{data.personalization?.headline}”</p>
      {data.addressError?.reason ? <p className="text-sm text-[#7d1e32]">{data.addressError.reason}</p> : null}
      <p className="text-[13px] text-[#6d6d6d]">Ship to</p>
      <Input aria-label="Name" value={address.name} onChange={(event) => set("name", event.target.value)} />
      <Input aria-label="Street" value={address.line1} onChange={(event) => set("line1", event.target.value)} />
      <div className="grid grid-cols-3 gap-2">
        <Input aria-label="City" value={address.city} onChange={(event) => set("city", event.target.value)} />
        <Input aria-label="State" value={address.state} onChange={(event) => set("state", event.target.value)} />
        <Input aria-label="ZIP" value={address.postalCode} onChange={(event) => set("postalCode", event.target.value)} />
      </div>
      <Input aria-label="Phone" value={address.phone} onChange={(event) => set("phone", event.target.value)} />
      <div className="grid gap-2">
        <button type="button" onClick={() => setMethod("standard")} className={`min-h-16 rounded-2xl border px-3 text-left ${method === "standard" ? "border-[#7d1e32]" : "border-[#e7e2dc]"}`}>
          <span className="block text-base">Standard · free</span>
          <span className="text-[#1f7a45]">{data.arrivalLabel}</span>
        </button>
        <button type="button" onClick={() => setMethod("express")} className={`h-12 rounded-2xl border px-3 text-left ${method === "express" ? "border-[#7d1e32]" : "border-[#e7e2dc]"}`}>Express · +$14.99</button>
      </div>
      <p className="text-[13px] text-[#6d6d6d]">How {data.recipientName || "they"} gets the reveal page</p>
      <div className="grid grid-cols-3 gap-2">
        {([["email", "Email"], ["text", "Text"], ["share", "I'll share"]] as const).map(([item, label]) => (
          <button key={item} type="button" onClick={() => setChannel(item)} className={`h-12 rounded-2xl border ${channel === item ? "border-[#7d1e32]" : "border-[#e7e2dc]"}`}>{label}</button>
        ))}
      </div>
      <Input aria-label="Email or phone" value={contact} onChange={(event) => setContact(event.target.value)} />
      <p className="text-[13px] text-[#6d6d6d]">Reveal {data.revealWhen} at 8:00 AM PT</p>
      {(data.lines ?? []).map((line) => (
        <div key={line.label} className={`flex justify-between text-base ${line.label === "Total" ? "text-lg font-medium" : ""}`}>
          <span>{line.label}</span><span>{line.amount}</span>
        </div>
      ))}
      <p className="text-[13px] text-[#6d6d6d]">{data.cancelCopy}</p>
      <Button variant="black" className="w-full" disabled={busy} onClick={() => void pay()}>{data.stripe ? "Continue to pay" : `Pay ${total}`}</Button>
      {data.stripe ? null : <p className="text-[13px] text-[#6d6d6d]">Demo checkout. No card is charged.</p>}
    </section>
  );
}

function Tracker({ data, send }: { data: GiftData; send: (text: string) => Promise<void> }) {
  if (data.view === "cancelled") {
    return <section className="rounded-2xl border border-[#e7e2dc] bg-white p-4"><h2 className="text-[22px]">Order {data.publicNumber}</h2><p>{data.status}</p></section>;
  }
  return (
    <section className="space-y-3 rounded-2xl border border-[#e7e2dc] bg-white p-4">
      <h2 className="text-[22px] leading-tight">{data.view === "confirmation" ? "Order confirmed" : `Gift for ${data.recipientName || "them"}`}</h2>
      <p className="text-base">{data.publicNumber}{data.arrivalLabel ? ` · ${data.arrivalLabel}` : ""}{data.city ? ` in ${data.city}` : ""}</p>
      {data.view === "confirmation" ? (
        <ol className="list-decimal space-y-2 pl-5 text-base">
          {(data.steps ?? []).map((step) => <li key={step}>{step}</li>)}
        </ol>
      ) : (
        <ol className="space-y-2">
          {(data.timeline ?? []).map((step) => (
            <li key={step.label} className="flex min-h-11 items-center gap-3 text-base">
              <span className={`size-3 rounded-full ${step.state === "upcoming" ? "border border-[#ccc]" : "bg-[#7d1e32]"}`} />
              {step.label}
            </li>
          ))}
        </ol>
      )}
      {data.cancelCopy ? <p className="text-[13px] text-[#6d6d6d]">{data.cancelCopy}</p> : null}
      {data.revealUrl ? <a className="flex h-12 items-center justify-center rounded-full bg-[#7d1e32] text-white" href={data.revealUrl}>Preview the reveal page</a> : null}
      {data.savePrompt ? (
        <div className="space-y-2">
          <p>{data.savePrompt}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => void send("Save the story.")}>Save the story</Button>
            <Button variant="outline" onClick={() => void send("Not now.")}>Not now</Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
