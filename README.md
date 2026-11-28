# Giftwell

Giftwell is an in-chat gift concierge. Someone talks about the person they are shopping for. The chat shows a few gifts that can actually arrive in time, helps write the note, shows a proof, takes payment, and only then asks a person to approve it for the printer.

Week 1 is the flagship web chat: Next.js on Vercel, the Vercel AI SDK as the MCP Apps host, and one MCP server whose tools point at `ui://` widgets. Printful goods and a custom song are in the catalog. The walkthrough gift is the framed message print. There is no jewelry.

## Run it

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) at a phone width (390px). No API keys are required. Payments, Printful, ElevenLabs, Resend, and the model all have stub fallbacks. Orders are stored in `.data/giftwell.json` until you set Supabase.

```bash
npm run build
npm start
```

Connect the repo to Vercel and it deploys as a Next.js app. `vercel.json` registers an hourly cron at `/api/cron/fulfillment`.

## Three-minute demo

Use a 390px-wide window. The dates below are computed, so the arrival day depends on when you run it. The copy pattern is always “Arrives Mon, Dec 8, 12 days before her birthday.”

1. Tap **A gift for my mom, Linda**.
2. Answer: “Every summer she took us hiking on Mount Tam and made us stop to name every wildflower.”
3. Answer: “Her garden, morning walks, and a little gold. Nothing flashy.”
4. Answer: “By Dec 20, her birthday.”
5. Tap **Under $80**.
6. On the carousel, choose **Framed wildflower print**. The blanket is over $80 once tax is included, so it is not offered. The song is the third card in this chat.
7. Keep **Black** and tap **Personalize this print**.
8. Keep the warm note. The print line is “Stop and name the flowers.” Tap **Preview this gift**. Nothing is charged.
9. Tap **Approve design**. The checkout sheet opens.
10. The Linda story prefills Linda Donahue, 1847 Cedar St, Berkeley, CA 94709. Leave standard shipping and text. Tap **Pay**.
11. With no Stripe key this is a demo payment. The confirmation names the order and the exact cancel time.
12. Open `/ops`, approve the order, then **Submit to supplier**. With no Printful key the supplier id starts with `stub-pf-`.
13. Back in the chat, ask to track the gift, then open **Preview the reveal page**. The message is on the page immediately. The picture is not behind the animation.

Add `?host=chatgpt` to hide song checkout. The song card stays visible with **Finish on giftwell.com**.

`/states` shows the declined, late-address, engraving, delay, and network cards.

## Environment variables

Every variable is optional. With none of them set, the demo still runs.

| Variable | Required? | What it turns on |
| --- | --- | --- |
| `AI_GATEWAY_API_KEY` | Optional | A model drives the chat through the Vercel AI Gateway (`AI_MODEL`, default `openai/gpt-5.4`). |
| `OPENAI_API_KEY` | Optional | Used when the gateway key is absent. `AI_MODEL` is then an OpenAI model id (default `gpt-4.1`). |
| `AI_MODEL` | Optional | Overrides the model id. |
| `SUPABASE_URL` | Optional locally, needed for durable orders on Vercel | Postgres orders and profiles. Apply `supabase/migrations/001_giftwell.sql` first. |
| `SUPABASE_SERVICE_ROLE_KEY` | With Supabase | Server-only key. The browser never sees it. RLS is on and there are no anon policies. |
| `STRIPE_SECRET_KEY` | Optional | Test-mode PaymentIntents. Without it, Pay records a demo payment and charges nothing. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | With Stripe | Payment Element, including Apple Pay and Link when the browser and the Stripe account allow them. |
| `STRIPE_WEBHOOK_SECRET` | Optional | Reserved for a webhook listener. Checkout completion is confirmed when the Payment Element reports success. |
| `PRINTFUL_API_KEY` | Optional | Real Printful order submit and a mockup request. Without it, submit returns `stub-pf-…` and the proof is the Satori image. |
| `ELEVENLABS_API_KEY` | Optional | ElevenLabs music generation. Without it, the reveal page plays an 8-second demo tone. |
| `ELEVENLABS_MUSIC_URL` | Optional | Defaults to `https://api.elevenlabs.io/v1/music`. |
| `RESEND_API_KEY` | Optional | Sends the order email. Without it, the email is stored on the order and shown in `/ops`. |
| `RESEND_FROM` | Optional | From address. Defaults to `Giftwell <gifts@giftwell.com>`. |
| `OPS_SECRET` | Optional | When set, `/api/ops` requires header `x-ops-secret`. When unset, the console is open for the demo. |
| `CRON_SECRET` | Optional | Vercel Cron sends `Authorization: Bearer …`. Required in production if you set it. |
| `NEXT_PUBLIC_APP_URL` | Optional | Public origin for reveal links. On Vercel, `VERCEL_URL` is not required for same-host links. |
| `GIFTWELL_SECRET` | Optional for the demo | HMAC for the session cookie and the reveal link. Set a long random value before a public launch. Unset uses a built-in demo secret. |
| `GIFTWELL_DATA_PATH` | Optional | Override the JSON file used when Supabase is unset. |

Copy `.env.example` to `.env.local`.

## What works with stubs, and what needs a key

| Step | No keys | Needs a real key |
| --- | --- | --- |
| Story questions and opt-in save | Scripted concierge | `AI_GATEWAY_API_KEY` or `OPENAI_API_KEY` if you want a model to ask the questions |
| Gift carousel, deadline filter, ChatGPT song handoff | Yes | — |
| Options, drafted messages, character limits | Yes | — |
| Instant proof | Satori + Sharp | `PRINTFUL_API_KEY` also requests a Printful mockup task |
| Address check | Format, ZIP, no PO boxes, AK/HI slower transit | Not a USPS live check |
| Item + shipping + estimated tax | State rate table. California is 9.25% | Stripe Tax is not wired |
| Pay | Demo payment, nothing charged | Stripe test keys. Apple Pay also needs a verified domain in Stripe |
| Order row and state machine | Signed `gw` cookie for this chat only, also written to `.data` or `/tmp` on that instance | Supabase for durable orders shared across instances and reviewers |
| `/ops` then supplier submit | Stub Printful id, or stub song | `PRINTFUL_API_KEY` or `ELEVENLABS_API_KEY` |
| Email | Recorded on the order | `RESEND_API_KEY` |
| Reveal page | Yes, including the demo tone | A real song file when ElevenLabs succeeds |

## Architecture

- `src/app/api/mcp/route.ts` is the MCP Streamable HTTP server.
- Model-visible tools: `save_recipient_profile`, `suggest_gifts`, `get_product_options`, `draft_messages`, `get_order_status`.
- Widget-only tools: `set_variant`, `update_personalization`, `render_preview`, `request_photoreal_sample`, `get_sample_status`, `approve_proof`, `validate_address`, `quote_order`, `create_checkout_session`, `complete_checkout`, `cancel_order`.
- `submitToSupplier` is not an MCP tool. `/ops` calls it only after `paid_at` and `human_approved_at`, and a physical order also needs `address_validated_at`. Checkout itself requires `proof_approved_at`.
- The same checks live in `src/lib/orders/machine.ts` and in the Postgres trigger.
- The web chat draws cards in the page. HTML `ui://` widgets remain for an external host, including `?host=chatgpt`, and are still served in-process.
- Own-chat checkout is inline. `?host=chatgpt` sends a new customer through `/pay/[orderId]` instead.

## Catalog

Locked from `week1-catalog.csv`. Standard shipping is already inside the retail price, so the receipt shows it as Free. Express is +$14.99.

| SKU | Retail | Notes |
| --- | --- | --- |
| Photo sherpa blanket | $79 | Over an $80 delivered budget once tax is estimated |
| Framed message print | $69 | Walkthrough gift. Frames: black, red oak, white |
| Soy candle | $36 | |
| Ceramic mug | $28 | |
| Metal ornament | $22 | USA blank. The ceramic ornament is not offered |
| Custom song | $29 | Own chat only |
| Lyric print add-on | $25 | Off unless the giver turns it on. Same physical cutoff |

Customer cutoffs, Pacific time: standard physical Dec 10, 12:00; express Dec 14, 23:59; song Dec 24, 18:00. A physical gift is shown only when the worst case (submit the next business day, plus 5 fulfillment business days, plus the slow transit, skipping weekends and December 25) is at least one calendar day before the deadline. If only express makes it, the card says so and shows +$14.99. If nothing physical makes it, the song leads.

## Tests

```bash
npm test
```

Covers the state machine, checkout-without-proof, supplier submit without payment or approval or a validated address, the one-day arrival rule, express-only offers, the song handoff in the ChatGPT host, character limits, and `item + shipping + tax = total`.

## Decisions that differ from the brief

- The prototype’s necklace is gone. The framed print is the example, and the intro line talks about wildflowers and morning walks rather than a gold pendant.
- Standard shipping is Free on the receipt. The prototype’s $4.95 belonged to the necklace example. Express is the locked $14.99. Tax is an estimate by state, not Stripe Tax, and the total is still item + shipping + tax before Pay.
- Arrival dates are computed. They will not match the prototype’s frozen “Dec 16.”
- Without an AI key, a scripted concierge asks the questions and calls the same tools. The widgets do not depend on a model.
- Without Supabase, the giver's profile and orders travel in a signed `gw` cookie scoped to that chat. The same instance also keeps a copy in `/tmp` for `/ops`. A new instance does not see another chat's orders. The reveal link is a signed token, so it opens on any device without the cookie. Set `GIFTWELL_SECRET` and Supabase before a public launch.
- Preview deployments are behind Vercel Authentication until someone changes it. `vercel.json` cannot turn that off. In the Vercel project: Settings → Deployment Protection → Vercel Authentication → Standard Protection (production only), so preview URLs are public and production stays protected. Do not turn off protection for production.
- `create_checkout_session` and `complete_checkout` stay widget-only. When Stripe is configured, the Payment Element is rendered by the host sheet, because Stripe.js does not run reliably inside the opaque MCP sandbox. The stub Pay button stays inside the checkout widget.
- The sandbox proxy is on the same origin as the app. The MCP Apps spec prefers a separate origin. That is the right follow-up before untrusted HTML is in the mix. These widgets are first-party.
- ChatGPT is a `?host=chatgpt` mode of this chat, not the live ChatGPT Apps runtime. It filters the catalog and uses the external hop. Swapping that hop for `requestCheckout` later is a branch in the checkout widget.
- Address copy says “Address checked,” not “verified by USPS.”
- The Linda story prefills the prototype’s Berkeley address and the name Tyler so the three-minute script matches the screens. Other recipients get empty fields.
- Human approval is always required before `submitToSupplier`, not only in December.
- Extra widget-only tools `set_variant`, `update_personalization`, and `cancel_order` cover in-card edits and cancellation. They are hidden from the model.
