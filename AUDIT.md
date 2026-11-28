# Giftwell preview audit

Tyler opened https://giftwell-idaz5rojh-tyler-donahues-projects.vercel.app on a phone and a Mac and said it did not work and the interface was bad. He did not say which step broke. This is an audit of that preview and of the production build (`next build && next start`) at 390×844 and 1280×800. No product code was changed.

The local Linda path does complete when the order store is empty: questions, carousel, options, personalizer, proof, stub pay, confirmation, tracker. What he hit on the preview dies before any of that UI matters.

The Paper file (https://app.paper.design/file/01M8AHEVE2QE1BZENVADYDKXJW) could not be opened in this run. Paper's tools were down and the file URL returned an empty page. Fidelity below is judged against the approved Week 1 prototype rules: one question at a time, a peeking carousel, large option cards, a personalizer, a proof, a checkout sheet, confirmation, tracker, and a reveal that feels like a gift.

Screenshots are in `audit/screenshots/`. Names are `phone-*` (390px) and `desktop-*` (1280px). The break shots have a caption bar.

## What he actually saw

Two different failures, depending on whether he was logged into Vercel.

**Logged out.** The URL 302s to Vercel SSO. A phone with no Vercel session gets a login wall. Giftwell never loads.

![Logged-out preview](audit/screenshots/phone-16-vercel-unauth.png)

**Logged in.** The concierge text can appear, because the scripted chat path runs in the request. The gift cards do not. The browser asks `POST /api/mcp-app-host/read-resource` to load each widget. That route opens a second HTTP client back to the deployment's own `/api/mcp`. Vercel Authentication answers 401 with `Protected deployment`. The widget iframe stays on the fallback sentence, or on "Couldn't load the gift card." There is no carousel, no Pay, no retry that would help.

Runtime log on deployment `dpl_7V1KxxrJ8vhcvvsTBSgkpMNqpWdU` (the `giftwell-idaz5rojh` URL, commit `8fcb01c`, region `iad1`):

`2026-11-28T03:46:34.965Z` `POST /api/mcp-app-host/read-resource` failed with `MCPClientError: HTTP 401` while posting to `https://giftwell-idaz5rojh-tyler-donahues-projects.vercel.app/api/mcp`. Body: protected deployment, `vercel_auth_enabled` true.

`call-tool` was already rewritten to run in-process. `read-resource` was not. Localhost works because nothing puts a login wall in front of `/api/mcp`.

## Functional breaks

### 1. Critical. The preview is a Vercel login for anyone who is not already signed in

Repro: open the deployment URL in a private window, or `curl -I` it. Response is 302 to `https://vercel.com/sso-api`, then the Vercel login.

Root cause: Deployment Protection / Vercel Authentication is on for preview deployments. This is project config, not a line in the app. The same wall is on the branch alias.

This alone explains "didn't work" on a phone.

### 2. Critical. After login, every gift widget fails to load

Repro: sign in, send the Linda chip through the budget question. The assistant says it found three ideas. The card area stays on "Finding something that can arrive in time…" (`src/components/chat-app.tsx:177`) or throws "Couldn't load the gift card." (`src/components/chat-app.tsx:78`). Console: the resource POST failed. No button in the card can be tapped because the card never mounts.

Root cause: `src/app/api/mcp-app-host/read-resource/route.ts:11-18`. `createMCPClient` fetches `${origin}/api/mcp`. The server-side fetch does not carry the user's Vercel cookie, so Authentication rejects it.

### 3. Critical. "Preview the reveal page" does nothing, and the link would be empty on Linda's phone anyway

Repro, local production build, after stub pay and "Track Linda's gift": tap Preview the reveal page. No tab opens. Open `/r/<token>` in a new tab or another browser. The page says the gift link is not on this browser yet.

![Reveal dead end](audit/screenshots/phone-11-reveal-newtab.png)

Root cause, two layers:

- The outer widget iframe sandbox is `allow-scripts allow-same-origin allow-forms`. Popups are not allowed. That string is the AI SDK default (`node_modules/@ai-sdk/react/dist/index.js:1219`, `sandbox.outerSandbox ?? "allow-scripts allow-same-origin allow-forms"`). `src/components/chat-app.tsx:163-168` sets `innerSandbox` and never sets `outerSandbox`. The link is `target="_blank"` in `public/mcp/views.js:193`. The click is swallowed.
- The reveal page only reads `sessionStorage` (`src/components/reveal-view.tsx:14-18`, `src/lib/browser-state.ts:5-7`). A new tab does not share that storage. There is no Supabase on this preview, so the server cannot look the token up. The copy on the page admits this. A texted link to Linda cannot work.

In this audit the generated href was `http://localhost:3000/...` while the page was on `127.0.0.1`, so following the href also dropped the snapshot. `src/lib/context.ts:20-23` uses `NEXT_PUBLIC_APP_URL` or `request.url`. Worth fixing, but it is not what blocks the Vercel preview. The sandbox and `sessionStorage` do.

### 4. High. The order snapshot is the whole server database, and the next turn dies with HTTP 431

Repro: run the app until `.data/giftwell.json` (or `/tmp/giftwell.json` on Vercel) holds more than one session. Send a second chat message. The user bubble appears. The assistant never replies. The network panel shows `431 Request Header Fields Too Large`. No error is rendered.

![Silent 431](audit/screenshots/debug-after-send.png)

Measured here: a store of about 18KB produced an `x-giftwell-state` response header of 25,086 bytes. Node's default header limit is 16KB. The browser accepts the response, stores it, and the following request is rejected.

Root cause: `src/lib/orders/file-store.ts:80-97`. `mergeDatabases` unions every profile and order already in memory with the incoming snapshot, then `encodeSnapshot` sends that entire database back. One clean session was 573 bytes. After two sessions on the same process the header was 7,156 bytes. It grows with everyone who hits that instance, not with the current chat.

On Vercel, `/tmp` is per instance. A cold instance loses any order the client did not send. A warm instance accumulates other people's orders into this header until chat starts returning 431. The UI treats that as silence.

### 5. High. New chat is not a new chat

Repro: finish an order, tap the pencil, type `hello`.

![New chat](audit/screenshots/phone-11b-newchat.png)

The reply is "You can pick a gift in the cards, change the words, or ask me to track an order." Intake does not restart.

Root cause: `src/components/chat-app.tsx:132` is `window.location.reload()`. The session id lives in `localStorage` and the snapshot lives in `sessionStorage`. Reload keeps both. `src/concierge/script.ts:71` then treats any later text as "intake already done."

### 6. High. Fullscreen checkout applies to every widget, and on a wide window it stretches across the monitor

Repro: approve the proof. At 390px the checkout covers the screen, which is close to a sheet. At 1280px the form runs edge to edge: city, state, and ZIP become three long fields. Measured iframe box: `{x:0, y:0, width:1280, height:800}`. Three iframes get that box at once (carousel, options, and checkout), because one boolean marks every widget fullscreen.

![Desktop checkout](audit/screenshots/desktop-08-checkout.png)

Root cause: `src/components/chat-app.tsx:166` puts `widget fullscreen` on whichever widget is rendering while `fullscreen` is true. `src/app/globals.css:66` sets `width: min(100%, 390px)`, but the renderer also sets an inline `width: 100%` (`chat-app.tsx:167`), and the inline style wins.

### 7. Medium. The concierge only understands a script, and it lies about Settings

Repro: at the first question, "for my mom" with no name is rejected and the question repeats (`src/concierge/script.ts:133-143`). Any sentence is accepted as the memory, including `hello???`, which advanced the script to "3 of 5" in this walk. After intake, text that is not "track", "choose", "personalize", or "paid" gets the generic line and stops (`script.ts:71`).

Confirmation and the save prompt say the story can be deleted in Settings (`src/concierge/script.ts:41`, `public/mcp/views.js:185`). There is no Settings route.

On the preview this is worse: the generic line tells the user to pick a card, and the card failed to load (break 2).

### 8. Medium. Dead controls, and several targets under 44px

- `+` and the mic have no click handlers (`src/components/chat-app.tsx:194-196`). Flex shrink draws them at 37×44 instead of 44×44 (`src/app/globals.css:50-64`). Measured at both widths.
- Carousel arrows are 36×36 (`public/mcp/giftwell.css:109-111`).
- Tracker rows are `min-height: 42px` (`public/mcp/giftwell.css:103`).
- `font-weight: 650` is invalid, so the title and the burgundy button do not get the semibold face (`src/app/globals.css:29` and `:91`).
- `/favicon.ico` 404s on every load. Harmless, noisy in the console.
- `/states` is a gallery. Its Try again, Express, Split, Reship, and Retry buttons have no handlers (`src/app/states/page.tsx:6-10`). Those states never appear when the real failures happen.

### 9. Medium. Both pay buttons do the same demo charge

Repro: in the checkout sheet, "Pay $75.38" and "Pay with card instead" are the same `data-action="pay"` (`public/mcp/views.js:167-168`). With no Stripe key, both call `complete_checkout` in stub mode (`views.js:322-325`). There is no card field. The line under the button says so, after the user has already been offered a card.

Local result when the store was clean: order confirmed, total $75.38 (item $69, shipping free, estimated tax $6.38), arrival Dec 11, tracker "awaiting approval." Ops on the same tab listed that order. That path is fine. The labeling is not.

### 10. Medium. Ops only works on the same browser tab and the same server instance

`/ops` merges `sessionStorage` into whatever the server rendered (`src/components/ops-console.tsx:13-20`). A new tab, or a cold Vercel instance with an empty `/tmp`, shows an empty queue even when the giver just paid. The screen itself is default browser type on the beige page background.

## What did not break

On a clean local production server the scripted path got through: who, memory, loves, deadline, budget, carousel, frame options, personalizer, Satori proof, address, quote, stub pay, confirmation with a cancel deadline, tracker. `?host=chatgpt` hid the song behind "Finish on giftwell.com" and showed the song card. No horizontal page overflow at 390px (`docW` stayed 390). Body text contrast clears WCAG AA for the pairs that were measured: `#1c1c1c` on white 17.0:1, white on `#7d1e32` 10.0:1, green `#1f7a45` 5.4:1, muted `#6d6d6d` 5.2:1. Contrast is not the problem.

## Design

Blunt version: this is a wireframe wearing a burgundy button. The carousel is the only screen that has a point of view. Everything else is default inputs, one font size, and a lot of empty white. It does not feel like a chat product, and it does not feel like the prototype.

### Top 10

1. **Desktop is a phone column, until checkout, when it becomes a full-bleed form.** At 1280px the app is a 390px white strip centered on `#efeae4` (`src/app/globals.css:11-19`). Checkout then ignores the strip and stretches (break 6). Fix: a desktop thread with a max width around 720px, cards that stay card-width, and a checkout sheet capped near 440px and centered. Do not use `width: 100%` on a fullscreen iframe.

   ![Desktop start](audit/screenshots/desktop-01-start.png)

2. **The widgets are iframes, so they cannot feel native in the thread.** Every card is a sandboxed document inside another sandboxed document, with its own scroll height, sitting under a fake chat header and above a composer. A strong chat-commerce UI draws the card in the thread. Fix: render carousel, options, personalizer, proof, and tracker as React in the web host. Keep the `ui://` HTML only for a real external host.

3. **Old steps never go away.** By the tracker, the thread is holding a 494px carousel, a 334px options card, a 955px personalizer, a 752px proof, and the confirmation. The first iframe was about 3,000px above the tracker. There is no auto-scroll in `chat-app.tsx`. Fix: one active card. Collapse everything before it to a single receipt line, and scroll that card into view.

4. **Questions have no hierarchy.** "2 of 5" is the same size as the question, then half the screen is blank (`phone-02-question.png`, `phone-03-budget.png`). The prototype's job here is one question, obvious progress, chips that look chosen. Fix: a thin progress rule, the question at about 28px, the step count as a 13px caption, and no empty half-screen.

5. **Checkout is a long form with two ways to pay and a demo disclaimer.** Fields are stock inputs. "Pay with card instead" is a second primary action. "Demo checkout. No Stripe key…" sits under the total. Fix: one sticky Pay button, address and delivery as grouped rows, and a single demo banner at the top when Stripe is absent. Delete the second button until a card form exists.

   ![Pay](audit/screenshots/phone-08b-pay.png)

6. **The product is a heart drawn in a box.** The carousel, the only screen with real structure (best-match pill, peeking next card, green arrival, burgundy CTA), is let down by placeholder art. The proof is a flat frame with type in it. The reveal, when it loads, is a burgundy header and that same frame. Fix: use the proof image as the card art, and design the reveal as the gift opening, not a system message.

   ![Carousel](audit/screenshots/phone-04-carousel.png)

7. **The chrome is fake.** Plus, mic, and the pencil look like ChatGPT and do not do ChatGPT's job. Plus and mic shrink below 44px and have no action. The pencil does not start over (break 5). "Ask anything" is a lie: the script accepts a narrow pattern. Fix: remove controls that do nothing. Make New chat clear `localStorage` session id and `sessionStorage` snapshot. Change the placeholder to something the bot can actually answer.

8. **ChatGPT mode is a title swap.** `?host=chatgpt` sets the header to "ChatGPT" (`chat-app.tsx:131`) and otherwise renders the same phone. The song handoff copy is the one honest piece. Fix: if this surface is meant to show the widget the way a host would, drop the fake app header and show the card. Do not imitate the ChatGPT chrome.

   ![ChatGPT host](audit/screenshots/phone-15-chatgpt.png)

9. **Loading and error states are not in the flow.** The live failure is one sentence, or silence (the 431). The designed cards (Apple Pay failed, shipping miss, engraver, USPS delay, offline) live on `/states`, and their buttons do nothing. Fix: when `read-resource` or chat fails, show the offline card in the thread with a retry that hits the in-process reader. Wire the other cards to the real quote and proof errors, or delete the gallery.

10. **Type, spacing, and components are one-off.** There is no type scale, no spacing scale, and no shared input, button, or sheet. Ops and the reveal miss are unstyled HTML on the page background. `font-weight: 650` never applies. Fix: tokens (burgundy `#7d1e32`, ink `#1c1c1c`, green `#1f7a45`, 8px spacing, type at 13 / 16 / 22 / 40) and one set of components. 44px minimum on every control, including the carousel arrows. This is the job of a small design system, not more rules in `giftwell.css`.

Copy tone is uneven in a way that matches the UI. The questions ("What's a memory with her that still makes you smile?") are good. "Pay with card instead", "Demo checkout", and "You can see or delete it anytime in Settings" are not. They sound like notes left in the build.

## Plan

Do not reskin this and call it done. Do not rebuild the backend. The order machine, catalog, deadlines, and tool handlers are not why the preview failed and not why the UI feels unfinished.

**First, a patch, so a phone can finish the demo.** Small and localized.

- Make `read-resource` in-process, the same way `call-tool` already is (`read-resource/route.ts:11-18`).
- Turn Deployment Protection off for this preview, or send Tyler a URL that does not 302 to Vercel login. Until that happens, the patch is invisible on a phone.
- Scope `x-giftwell-state` to the current session (`file-store.ts:80-97`). Stop merging every order on the instance into the header.
- Serve the reveal from the server store, and set `outerSandbox` to include `allow-popups` only if a new tab is still required. A same-tab reveal is the better fix.
- New chat clears the session id and the snapshot.

That patch does not make the interface good. It makes the demo reachable.

**Then rebuild the web front end.** Replace `chat-app.tsx`, `globals.css`, and the widget markup in `public/mcp/views.js` / `giftwell.css` for the web host. Keep the MCP tool server. shadcn/ui plus the tokens above is a sound component base (buttons, inputs, sheet, progress). It will not, by itself, remove the double iframe or the `sessionStorage` reveal. Those are structural. The web host should draw native cards. An HTML widget bundle should exist only for an external MCP host, and the web page should stop pretending to be that host.

A CSS patch on the current iframes can fix the 36px arrows, the invalid font weight, and the dead plus button. It cannot fix the thread full of old iframes, the stretched desktop checkout, or cards that do not feel like part of the conversation. That is why the rebuild is the design plan, and the patch is only the "it didn't work" plan.

Relative size: the patch is a handful of server and host files. The rebuild is the whole web UI (shell, five steps, checkout, reveal, ops) and leaves the order machine alone. Do the patch first, or the rebuild will also be invisible behind the Vercel login.
