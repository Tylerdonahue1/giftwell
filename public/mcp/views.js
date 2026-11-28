import { App } from "./app.js";

const root = () => document.getElementById("root");

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

function art(kind) {
  if (kind === "song") {
    return `<svg width="180" height="64" viewBox="0 0 180 64" fill="none"><g stroke="#3a3a3a" stroke-width="3" stroke-linecap="round">${[8, 18, 28, 40, 52, 64, 76, 88, 100, 112, 124, 136, 148, 160, 170].map((x, i) => `<line x1="${x}" y1="${32 - (i % 5) * 6}" x2="${x}" y2="${32 + (i % 5) * 6}"/>`).join("")}</g></svg>`;
  }
  if (kind === "candle") {
    return `<svg width="90" height="120" viewBox="0 0 90 120"><rect x="28" y="36" width="34" height="70" rx="8" fill="#f4e1b5" stroke="#c9a36a"/><rect x="40" y="18" width="10" height="18" fill="#7d1e32"/><circle cx="45" cy="16" r="6" fill="#e7a23a"/></svg>`;
  }
  if (kind === "blanket") {
    return `<svg width="140" height="100" viewBox="0 0 140 100"><rect x="10" y="16" width="120" height="72" rx="10" fill="#efe6da" stroke="#d9cfc2"/><path d="M10 40h120M10 64h120M50 16v72M90 16v72" stroke="#e4d8c8"/></svg>`;
  }
  return `<svg width="120" height="120" viewBox="0 0 120 120"><rect x="18" y="14" width="84" height="96" rx="4" fill="#1c1c1c"/><rect x="26" y="22" width="68" height="80" fill="#f7f1e8"/><path d="M60 58c8-14 22-8 18 4-6 16-18 22-18 22s-12-6-18-22c-4-12 10-18 18-4z" fill="none" stroke="#7d1e32" stroke-width="2"/></svg>`;
}

export function mount(view) {
  const app = new App({ name: `Giftwell ${view}`, version: "1.0.0" });
  let data = { view };
  let locked = false;
  const draw = () => {
    root().innerHTML = render(data, locked);
    bind(app, data, () => {
      locked = true;
      draw();
    }, (next) => {
      data = next;
      draw();
    });
  };
  app.ontoolresult = (result) => {
    data = result?.structuredContent || result || data;
    if (data?.error) data.view = data.view || "network";
    draw();
  };
  app.connect().then(draw).catch((error) => {
    root().innerHTML = network(error.message);
  });
}

function render(data, locked) {
  if (!data || data.view === "network" || data.error && !data.cards) return network(data.error);
  if (data.view === "carousel") return carousel(data, locked);
  if (data.view === "options") return options(data);
  if (data.view === "personalize" || data.view === "studio") return personalize(data);
  if (data.view === "preview") return preview(data);
  if (data.view === "checkout" || data.view === "address") return checkout(data);
  if (data.view === "confirmation" || data.view === "tracker" || data.view === "cancelled") return status(data);
  return `<p class="muted">Finding something that can arrive in time…</p>`;
}

function carousel(data, locked) {
  const cards = data.cards || [];
  return `<div class="${locked ? "lock" : ""}">
    <div class="rail" id="rail">${cards.map((card, index) => `<article class="card" data-index="${index}">
      <div class="hero">${card.badge ? `<span class="badge">${esc(card.badge)}</span>` : ""}${art(card.art)}</div>
      <div class="pad">
        <h2>${esc(card.title)}</h2>
        <div class="muted">${esc(card.subtitle)}</div>
        <div class="price"><strong>${esc(card.priceLabel)}</strong> · ${esc(card.deliveredLabel)}</div>
        <div class="green">${esc(card.arrivalLabel)}</div>
        <div>${esc(card.reason)}</div>
        <button class="primary" data-action="choose" data-sku="${esc(card.sku)}" data-mirror="${esc(card.mirror)}" data-handoff="${card.handoff ? "1" : ""}" ${locked ? "disabled" : ""}>${esc(card.cta)}</button>
        ${card.handoff ? `<p class="muted">Songs are bought on giftwell.com, not in ChatGPT.</p>` : ""}
      </div>
    </article>`).join("")}</div>
    <div class="nav"><div class="dots" id="pager">${cards.map((_, index) => `<span class="dot ${index === 0 ? "on" : ""}"></span>`).join("")} <span id="pager-label">${cards.length ? `1 of ${cards.length}` : ""}</span></div>
    <div><button class="icon" data-action="prev" aria-label="Previous">‹</button> <button class="icon" data-action="next" aria-label="Next">›</button></div></div>
  </div>`;
}

function options(data) {
  return `<div class="card"><div class="pad stack">
    <h2>${esc(data.title)}</h2>
    <div class="muted">${esc(data.subtitle)}</div>
    <div>${esc(data.groupLabel)}</div>
    <div class="choices">${(data.variants || []).map((variant) => `<button class="choice ${variant.selected ? "on" : ""}" data-action="variant" data-id="${esc(variant.id)}">
      <strong>${esc(variant.label)}</strong><span class="muted">${esc(variant.detail)}</span><div>${esc(variant.price)}</div>
    </button>`).join("")}</div>
    <div class="green">${esc(data.arrivalLabel)}</div>
    <div class="muted">${esc(data.shippingLabel)}</div>
    <button class="primary" data-action="personalize">${esc(data.cta)}</button>
  </div></div>`;
}

function personalize(data) {
  const message = data.personalization || {};
  const count = (message.headline || "").length;
  return `<div class="stack">
    <div class="muted">${esc(data.note)}</div>
    ${(data.drafts || []).map((draft) => `<button class="draft ${message.cardTone === draft.tone ? "on" : ""}" data-action="tone" data-tone="${esc(draft.tone)}" data-text="${esc(draft.text)}">
      <strong>${esc(draft.label)}</strong><div>${esc(draft.text)}</div>
    </button>`).join("")}
    <label>Line on the print</label>
    <input class="field" id="headline" value="${esc(message.headline)}" maxlength="80" />
    <div class="muted">${count} / ${data.headlineLimit || 40}</div>
    <label>Card in the box</label>
    <textarea id="card">${esc(message.cardMessage)}</textarea>
    <label>Your name</label>
    <input class="field" id="fromName" value="${esc(message.fromName)}" />
    <div>Lettering</div>
    <div class="choices">${["script", "serif", "block"].map((face) => `<button class="choice ${message.lettering === face ? "on" : ""}" data-action="face" data-face="${face}"><strong>${face}</strong></button>`).join("")}</div>
    <div class="row"><span>${esc(data.variantLabel)}</span><span>${esc(data.totalLabel)}</span></div>
    <div class="green">${esc(data.arrivalLabel)}</div>
    <button class="primary" data-action="preview">Preview this gift</button>
  </div>`;
}

function preview(data) {
  const message = data.personalization || {};
  return `<div class="card"><div class="pad stack">
    <div class="row"><h2>${esc(data.recipientName || "The")} print</h2><span class="muted">${esc(data.variantLabel)}</span></div>
    <img class="preview-img" alt="Proof of the print" src="${esc(data.previewUrl)}" />
    <div class="muted">This is what will be printed</div>
    <div class="serif">${esc(message.headline)}</div>
    <div class="muted">Card: “${esc(message.cardMessage)}”</div>
    <div class="row"><strong>${esc(data.totalLabel)}</strong><span class="green">${esc(data.arrivalLabel)}</span></div>
    <div>${esc(data.nothingCharged)}</div>
    <div class="choices"><button class="ghost" data-action="edit">Edit</button><button class="primary" data-action="approve">Approve design</button></div>
  </div></div>`;
}

function checkout(data) {
  if (data.addressError?.late) return late(data);
  if (data.engravingRejected) return rejected(data);
  if (data.paymentDeclined) return declined(data);
  const address = data.address || {};
  const lines = data.lines || [];
  return `<div class="sheet stack">
    <div class="row"><strong>Checkout</strong><button class="texty" data-action="close" style="width:auto">Cancel</button></div>
    <div class="card"><div class="pad"><strong>${esc(data.productName)}</strong><div class="muted">${esc(data.variantLabel)} · “${esc(data.personalization?.headline || "")}”</div></div></div>
    <div>Ship to</div>
    <input class="field" id="name" placeholder="Name" value="${esc(address.name)}" />
    <input class="field" id="line1" placeholder="Street" value="${esc(address.line1)}" />
    <div class="choices">
      <input class="field" id="city" placeholder="City" value="${esc(address.city)}" />
      <input class="field" id="state" placeholder="ST" value="${esc(address.state)}" />
      <input class="field" id="zip" placeholder="ZIP" value="${esc(address.postalCode)}" />
    </div>
    <input class="field" id="phone" placeholder="Phone" value="${esc(address.phone)}" />
    ${data.addressChecked ? `<div class="green">Address checked</div>` : ""}
    <div>Delivery</div>
    <button class="draft ${data.personalization ? "" : ""}" data-action="ship" data-method="standard">Standard · free<div class="green">${esc(data.arrivalLabel)}</div></button>
    <button class="draft" data-action="ship" data-method="express">Express · +$14.99</button>
    <div>How ${esc(data.recipientName || "they")} gets the reveal page</div>
    <div class="choices">
      <button class="choice ${data.revealChannel === "email" ? "on" : ""}" data-action="channel" data-channel="email">Email</button>
      <button class="choice ${data.revealChannel === "text" ? "on" : ""}" data-action="channel" data-channel="text">Text</button>
      <button class="choice ${data.revealChannel === "share" ? "on" : ""}" data-action="channel" data-channel="share">I'll share</button>
    </div>
    <input class="field" id="contact" placeholder="Email or phone" value="${esc(data.revealContact)}" />
    <div class="muted">Reveal ${esc(data.revealWhen)} at 8:00 AM PT</div>
    <div class="card"><div class="pad"><div class="muted">Card in the box</div><div>“${esc(data.personalization?.cardMessage || "")}” No prices inside.</div></div></div>
    ${lines.map((line) => `<div class="line ${line.label === "Total" ? "total" : ""}"><span>${esc(line.label)}</span><span>${esc(line.amount)}</span></div>`).join("")}
    <div class="muted">${esc(data.cancelCopy)}</div>
    <button class="black" data-action="pay">${data.stripe ? "Continue to pay" : `Pay ${esc(lines.at(-1)?.amount || "")}`}</button>
    <button class="texty" data-action="pay">Pay with card instead</button>
    ${data.stripe ? "" : `<p class="muted">Demo checkout. No Stripe key, so nothing is charged.</p>`}
  </div>`;
}

function status(data) {
  if (data.view === "cancelled") return `<div class="card"><div class="pad"><h2>Order ${esc(data.publicNumber)}</h2><p>${esc(data.status)}</p></div></div>`;
  if (data.shippingDelay) return delay(data);
  if (data.view === "confirmation") {
    return `<div class="card"><div class="pad stack">
      <h2>Order confirmed</h2>
      <div>${esc(data.publicNumber)} · ${esc(data.arrivalLabel)}${data.city ? ` in ${esc(data.city)}` : ""}</div>
      <ol>${(data.steps || []).map((step) => `<li>${esc(step)}</li>`).join("")}</ol>
      <div>${esc(data.cancelCopy)}</div>
      ${data.canCancel ? `<button class="ghost" data-action="cancel">Cancel order</button>` : ""}
      <p>${esc(data.savePrompt)}</p>
      <div class="choices"><button class="ghost" data-action="save">Save ${esc(data.recipientName)}'s story</button><button class="ghost" data-action="dismiss">Not now</button></div>
      <p class="muted">You can see or delete it anytime in Settings.</p>
    </div></div>`;
  }
  return `<div class="card"><div class="pad stack">
    <strong>Gift for ${esc(data.recipientName)}</strong>
    <div class="muted">${esc(data.publicNumber)}</div>
    <div class="track">${(data.timeline || []).map((step) => `<div class="step"><span class="mark ${step.state === "done" ? "done" : step.state === "current" ? "now" : ""}"></span><span>${esc(step.label)}</span><span class="muted">${esc(step.when)}</span></div>`).join("")}</div>
    ${data.trackingNumber ? `<div>USPS ${esc(data.trackingNumber)}</div><a href="${esc(data.trackingUrl)}">Track on USPS</a>` : ""}
    <a class="primary" style="display:flex;align-items:center;justify-content:center;text-decoration:none" href="${esc(data.revealUrl)}" target="_blank">Preview the reveal page</a>
  </div></div>`;
}

function network(message) {
  return `<div class="warn stack"><strong>Couldn't reach Giftwell</strong><div>${esc(message || "Check your connection. Your picks are saved.")}</div><button class="ghost" data-action="retry">Retry</button></div>`;
}

function declined() {
  return `<div class="warn stack"><strong>Apple Pay didn't go through</strong><div>Your card wasn't charged. Everything you entered is saved.</div><div class="choices"><button class="primary" data-action="pay">Try again</button><button class="ghost" data-action="pay">Use a card</button></div></div>`;
}

function late(data) {
  const error = data.addressError || {};
  return `<div class="warn stack"><strong>${esc(error.reason)}</strong>
    ${error.express ? `<button class="ghost" data-action="ship" data-method="express">Express, arrives ${esc(error.express.arrival || "")} · +$14.99</button>` : ""}
    <button class="ghost" data-action="keep">Keep standard</button>
  </div>`;
}

function rejected(data) {
  return `<div class="warn stack"><strong>Our engraver flagged the line</strong><div>${esc(data.error || "It is too long for one line in script.")}</div>
    <button class="ghost" data-action="split">Split onto 2 lines</button>
    <button class="ghost" data-action="serif">Switch to Serif</button>
    <button class="ghost" data-action="person">Talk to a person</button>
  </div>`;
}

function delay(data) {
  return `<div class="warn stack"><strong>USPS delay</strong><div>That is a day after the deadline. Sorry.</div>
    <div class="muted">${esc(data.publicNumber)}</div>
    <button class="primary" data-action="reship">Reship free by express</button>
    <button class="ghost" data-action="refund">Refund my order</button>
  </div>`;
}

function bind(app, data, lock, setData) {
  const node = root();
  const rail = document.getElementById("rail");
  if (rail) {
    rail.addEventListener("scroll", () => {
      const card = rail.firstElementChild;
      const width = card ? card.getBoundingClientRect().width + 10 : rail.clientWidth;
      const index = Math.min(rail.children.length, Math.max(1, Math.round(rail.scrollLeft / width) + 1));
      const label = document.getElementById("pager-label");
      if (label) label.textContent = `${index} of ${rail.children.length}`;
      document.querySelectorAll("#pager .dot").forEach((dot, dotIndex) => {
        dot.classList.toggle("on", dotIndex === index - 1);
      });
    }, { passive: true });
  }
  node.onclick = async (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    try {
      if (action === "choose") {
        if (button.dataset.handoff === "1") {
          await app.openLink({ url: `${location.origin}/?host=web` });
          return;
        }
        lock();
        await app.sendMessage({ role: "user", content: [{ type: "text", text: button.dataset.mirror || button.textContent }] });
        return;
      }
      if (action === "next" || action === "prev") {
        const rail = document.getElementById("rail");
        if (rail) rail.scrollBy({ left: action === "next" ? rail.clientWidth * 0.9 : -rail.clientWidth * 0.9, behavior: "smooth" });
        return;
      }
      if (action === "variant") {
        const next = await call(app, "set_variant", { orderId: data.orderId, variantId: button.dataset.id });
        setData(next);
        return;
      }
      if (action === "personalize") {
        await app.sendMessage({ role: "user", content: [{ type: "text", text: button.textContent.trim() }] });
        return;
      }
      if (action === "tone") {
        const next = await call(app, "update_personalization", { orderId: data.orderId, cardTone: button.dataset.tone, cardMessage: button.dataset.text });
        setData({ ...next, view: "personalize" });
        return;
      }
      if (action === "face") {
        const next = await call(app, "update_personalization", fields(data, { lettering: button.dataset.face }));
        setData({ ...next, view: "personalize" });
        return;
      }
      if (action === "preview") {
        const saved = await call(app, "update_personalization", fields(data, {}));
        const next = await call(app, "render_preview", { orderId: data.orderId });
        setData(next.view ? next : { ...saved, view: "preview" });
        await app.sendMessage({ role: "user", content: [{ type: "text", text: "Show me the preview." }] });
        return;
      }
      if (action === "edit") {
        setData({ ...data, view: "personalize" });
        return;
      }
      if (action === "approve") {
        const next = await call(app, "approve_proof", { orderId: data.orderId });
        setData(next);
        if (!next.error) {
          await app.requestDisplayMode({ mode: "fullscreen" });
          await app.sendMessage({ role: "user", content: [{ type: "text", text: `Approved. Send it to ${data.recipientName || "them"}.` }] });
        }
        return;
      }
      if (action === "pay") {
        if (data.sku !== "song") {
          const address = readAddress();
          const checked = await call(app, "validate_address", { orderId: data.orderId, ...address });
          if (checked.addressError) {
            setData(checked);
            return;
          }
        }
        const method = data.shippingMethod || "standard";
        const quoted = await call(app, "quote_order", { orderId: data.orderId, method: data.sku === "song" ? "digital" : method });
        const channel = data.revealChannel || "text";
        const contact = document.getElementById("contact")?.value || "";
        const session = await call(app, "create_checkout_session", { orderId: data.orderId, channel, contact });
        setData(session);
        if (data.host === "chatgpt") {
          const origin = document.referrer ? new URL(document.referrer).origin : "";
          await app.openLink({ url: `${origin}/pay/${data.orderId}` });
          return;
        }
        if (session.payment?.mode === "stub") {
          await call(app, "complete_checkout", { orderId: data.orderId, paymentIntentId: session.payment.paymentIntentId });
          await app.requestDisplayMode({ mode: "inline" });
          await app.sendMessage({ role: "user", content: [{ type: "text", text: `Paid ${session.lines?.at(-1)?.amount || ""}.` }] });
        }
        return;
      }
      if (action === "ship") {
        setData({ ...data, shippingMethod: button.dataset.method, addressError: null });
        return;
      }
      if (action === "channel") {
        setData({ ...data, revealChannel: button.dataset.channel });
        return;
      }
      if (action === "cancel" || action === "refund") {
        const next = await call(app, "cancel_order", { orderId: data.orderId });
        setData(next);
        await app.sendMessage({ role: "user", content: [{ type: "text", text: "Cancel the order." }] });
        return;
      }
      if (action === "save") {
        await call(app, "save_recipient_profile", { saved: true });
        await app.sendMessage({ role: "user", content: [{ type: "text", text: "Save the story." }] });
        return;
      }
      if (action === "dismiss") {
        await app.sendMessage({ role: "user", content: [{ type: "text", text: "Not now." }] });
        return;
      }
      if (action === "split" || action === "serif") {
        const headline = data.personalization?.headline || "";
        const patch = action === "serif"
          ? { lettering: "serif" }
          : { headline: headline.slice(0, 28).trim(), body: headline.slice(28).trim() };
        const next = await call(app, "update_personalization", { orderId: data.orderId, ...patch });
        setData({ ...next, view: "personalize", engravingRejected: false });
        return;
      }
      if (action === "person") {
        await app.sendMessage({ role: "user", content: [{ type: "text", text: "Can a person check this line?" }] });
        return;
      }
      if (action === "close") {
        await app.requestDisplayMode({ mode: "inline" });
        return;
      }
      if (action === "retry") {
        drawRetry();
      }
    } catch (error) {
      setData({ view: "network", error: error.message });
    }
  };

  function drawRetry() {
    node.innerHTML = render(data, locked);
  }
}

async function call(app, name, args) {
  const result = await app.callServerTool({ name, arguments: args });
  if (result?.isError) {
    const message = result.content?.[0]?.text || "Giftwell couldn't finish that.";
    return { ...(result.structuredContent || {}), view: result.structuredContent?.view || "network", error: message };
  }
  return result.structuredContent || result;
}

function fields(data, extra) {
  return {
    orderId: data.orderId,
    headline: document.getElementById("headline")?.value,
    cardMessage: document.getElementById("card")?.value,
    fromName: document.getElementById("fromName")?.value,
    lettering: data.personalization?.lettering,
    ...extra,
  };
}

function readAddress() {
  return {
    name: document.getElementById("name")?.value || "",
    line1: document.getElementById("line1")?.value || "",
    city: document.getElementById("city")?.value || "",
    state: document.getElementById("state")?.value || "",
    postalCode: document.getElementById("zip")?.value || "",
    phone: document.getElementById("phone")?.value || "",
  };
}
