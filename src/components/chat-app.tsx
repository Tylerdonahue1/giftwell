"use client";

import { experimental_MCPAppRenderer as MCPAppRenderer, useChat, type MCPAppBridgeHandlers, type MCPAppMetadata, type MCPAppResource } from "@ai-sdk/react";
import { DefaultChatTransport, isToolUIPart, type UIMessage } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PaymentTray } from "@/components/payment-tray";
import { giftwellHeaders } from "@/lib/browser-state";

type PaymentState = {
  orderId: string;
  clientSecret: string;
  totalLabel: string;
};

export function ChatApp({ host }: { host: "web" | "chatgpt" }) {
  const [sessionId, setSessionId] = useState("");
  const [draft, setDraft] = useState("");
  const [menu, setMenu] = useState(false);
  const [fullscreenId, setFullscreenId] = useState<string | null>(null);
  const [payment, setPayment] = useState<PaymentState | null>(null);
  const [heights, setHeights] = useState<Record<string, number>>({});

  useEffect(() => {
    const key = "giftwell-session";
    const existing = window.localStorage.getItem(key);
    const next = existing || crypto.randomUUID();
    window.localStorage.setItem(key, next);
    setSessionId(next);
  }, []);

  const transport = useMemo(() => {
    if (!sessionId) return null;
    return new DefaultChatTransport({
      api: "/api/chat",
      headers: () => giftwellHeaders(sessionId, host),
    });
  }, [sessionId, host]);

  if (!transport) return <main className="phone" />;
  return <ChatSession transport={transport} host={host} sessionId={sessionId} draft={draft} setDraft={setDraft} menu={menu} setMenu={setMenu} fullscreenId={fullscreenId} setFullscreenId={setFullscreenId} payment={payment} setPayment={setPayment} heights={heights} setHeights={setHeights} />;
}

function GiftWidget({ uri, load, render }: { uri?: string; load: (app: MCPAppMetadata) => Promise<MCPAppResource>; render: (resource: MCPAppResource) => ReactNode }) {
  const [resource, setResource] = useState<MCPAppResource | null>(null);
  const [failed, setFailed] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!uri) return;
    let cancelled = false;
    setFailed("");
    setResource(null);
    load({ resourceUri: uri, mimeType: "text/html;profile=mcp-app" })
      .then((value) => { if (!cancelled) setResource(value); })
      .catch((error: unknown) => { if (!cancelled) setFailed(error instanceof Error ? error.message : "Couldn't load the gift card."); });
    return () => { cancelled = true; };
  }, [uri, load, attempt]);
  if (!uri) return null;
  if (failed) {
    return (
      <div className="error-card" role="alert">
        <strong>Couldn't load the gift card</strong>
        <p>{failed}</p>
        <button type="button" onClick={() => setAttempt((current) => current + 1)}>Try again</button>
      </div>
    );
  }
  if (!resource) return <div className="assistant">Finding something that can arrive in time…</div>;
  return <>{render(resource)}</>;
}

function ChatSession(props: {
  transport: DefaultChatTransport<UIMessage>;
  host: "web" | "chatgpt";
  sessionId: string;
  draft: string;
  setDraft: (value: string) => void;
  menu: boolean;
  setMenu: (value: boolean) => void;
  fullscreenId: string | null;
  setFullscreenId: (value: string | null) => void;
  payment: PaymentState | null;
  setPayment: (value: PaymentState | null) => void;
  heights: Record<string, number>;
  setHeights: (value: Record<string, number> | ((current: Record<string, number>) => Record<string, number>)) => void;
}) {
  const sessionRef = useRef(props.sessionId);
  const hostRef = useRef(props.host);
  sessionRef.current = props.sessionId;
  hostRef.current = props.host;
  const { messages, sendMessage, status, error, regenerate, clearError } = useChat({ transport: props.transport });
  const [threadError, setThreadError] = useState("");
  const loadResource = useCallback(async (app: MCPAppMetadata): Promise<MCPAppResource> => {
    const response = await fetch("/api/mcp-app-host/read-resource", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...giftwellHeaders(sessionRef.current, hostRef.current) },
      body: JSON.stringify({ uri: app.resourceUri }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || "Couldn't load the gift card.");
    }
    return response.json();
  }, []);
  const handlers = useMemo<MCPAppBridgeHandlers>(() => ({
    allowedTools: [
      "save_recipient_profile", "get_order_status", "set_variant", "update_personalization", "render_preview",
      "request_photoreal_sample", "get_sample_status", "approve_proof", "validate_address", "quote_order",
      "create_checkout_session", "complete_checkout", "cancel_order",
    ],
    callTool: async (params) => {
      const response = await fetch("/api/mcp-app-host/call-tool", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...giftwellHeaders(sessionRef.current, hostRef.current) },
        body: JSON.stringify(params),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = result.error || "Giftwell couldn't finish that.";
        setThreadError(message);
        throw new Error(message);
      }
      setThreadError("");
      const secret = result?.structuredContent?.payment?.clientSecret;
      if (params.name === "create_checkout_session" && secret) {
        const lines = result.structuredContent.lines ?? [];
        props.setPayment({
          orderId: result.structuredContent.orderId,
          clientSecret: secret,
          totalLabel: lines.at(-1)?.amount ?? "",
        });
      }
      return result;
    },
    openLink: ({ url }) => {
      window.open(url, "_blank", "noopener,noreferrer");
      return {};
    },
    sendMessage: async (params) => {
      const content = (params as { content?: Array<{ type?: string; text?: string }> })?.content;
      const text = content?.find((part) => part.type === "text")?.text ?? "";
      if (text) await sendMessage({ text });
      return {};
    },
    requestDisplayMode: ({ mode }) => ({ mode: mode === "fullscreen" ? "fullscreen" : "inline" }),
  }), [props, sendMessage]);

  async function startNewChat() {
    await fetch("/api/session", { method: "DELETE" });
    window.localStorage.removeItem("giftwell-session");
    const next = `${window.location.pathname}${window.location.search}`;
    window.location.assign(next);
  }

  const suggestions = [...messages].reverse().find((message) => message.role === "assistant");
  const choicePart = suggestions?.parts.find((part) => part.type === "data-suggestions");
  const choices = choicePart && "data" in choicePart ? (choicePart.data as { choices?: string[] }).choices ?? [] : [];
  const showChoices = messages.at(-1)?.role === "assistant" && status === "ready";
  const visibleError = threadError || error?.message || "";

  return (
    <main className="phone">
      <header className="top">
        <button className="icon-btn" aria-label="Menu" onClick={() => props.setMenu(!props.menu)}>☰</button>
        <h1>{props.host === "chatgpt" ? "ChatGPT" : "Giftwell"}</h1>
        <button className="icon-btn" aria-label="New chat" onClick={() => void startNewChat()}>✎</button>
      </header>
      {props.menu ? (
        <div className="menu">
          <a href="/?host=web">This chat</a>
          <a href="/?host=chatgpt">ChatGPT rules</a>
          <a href="/ops">Ops console</a>
          <a href="/states">Error states</a>
        </div>
      ) : null}
      <div className="thread">
        {messages.length === 0 ? (
          <div className="choices">
            <button className="chip" onClick={() => sendMessage({ text: "A gift for my mom, Linda" })}>A gift for my mom, Linda</button>
          </div>
        ) : null}
        {messages.map((message) => (
          <div key={message.id} className="stack">
            {message.parts.map((part, index) => {
              if (part.type === "text" && part.text) {
                return <div key={index} className={message.role === "user" ? "user" : "assistant"}>{part.text}</div>;
              }
              if (isToolUIPart(part)) {
                const fullscreen = props.fullscreenId === part.toolCallId;
                const height = props.heights[part.toolCallId] ?? 420;
                const resourceUri = "toolMetadata" in part && part.toolMetadata && typeof part.toolMetadata === "object" && "app" in part.toolMetadata
                  ? (part.toolMetadata.app as { resourceUri?: string }).resourceUri
                  : undefined;
                return (
                  <GiftWidget
                    key={part.toolCallId}
                    uri={resourceUri}
                    load={loadResource}
                    render={(resource) => (
                      <MCPAppRenderer
                        part={part}
                        resource={resource}
                        hostInfo={{ name: "Giftwell", version: "0.1.0" }}
                        hostContext={{ displayMode: fullscreen ? "fullscreen" : "inline", availableDisplayModes: ["inline", "fullscreen"] }}
                        sandbox={{
                          url: "/mcp-app-sandbox",
                          title: "Giftwell",
                          className: fullscreen ? "widget fullscreen" : "widget",
                          style: fullscreen
                            ? { height: "100dvh", width: "min(100%, 480px)", border: 0 }
                            : { height, width: "100%", border: 0 },
                          outerSandbox: "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox",
                          innerSandbox: "allow-scripts allow-forms allow-popups allow-same-origin",
                        }}
                        handlers={{
                          ...handlers,
                          requestDisplayMode: ({ mode }) => {
                            props.setFullscreenId(mode === "fullscreen" ? part.toolCallId : null);
                            return { mode: mode === "fullscreen" ? "fullscreen" : "inline" };
                          },
                          onSizeChange: ({ height: next }) => {
                            if (!next) return;
                            props.setHeights((current) => ({ ...current, [part.toolCallId]: Math.min(next + 8, 1600) }));
                          },
                        }}
                        fallback={<div className="assistant">Finding something that can arrive in time…</div>}
                      />
                    )}
                  />
                );
              }
              return null;
            })}
          </div>
        ))}
        {visibleError ? (
          <div className="error-card" role="alert">
            <strong>Something went wrong</strong>
            <p>{visibleError}</p>
            <button type="button" onClick={() => { setThreadError(""); clearError(); void regenerate(); }}>Try again</button>
          </div>
        ) : null}
        {showChoices ? (
          <div className="choices">
            {choices.map((choice) => (
              <button key={choice} className="chip" onClick={() => sendMessage({ text: choice })}>{choice}</button>
            ))}
          </div>
        ) : null}
      </div>
      <form className="composer" onSubmit={(event) => { event.preventDefault(); if (!props.draft.trim()) return; sendMessage({ text: props.draft.trim() }); props.setDraft(""); }}>
        <button type="button" className="plus" aria-label="Add">+</button>
        <input aria-label="Message" placeholder="Ask anything" value={props.draft} onChange={(event) => props.setDraft(event.target.value)} />
        <button type="button" className="mic" aria-label="Voice">🎤</button>
      </form>
      {props.payment ? (
        <PaymentTray
          state={props.payment}
          sessionId={props.sessionId}
          host={props.host}
          onClose={() => props.setPayment(null)}
          onPaid={(label) => { props.setPayment(null); props.setFullscreenId(null); void sendMessage({ text: `Paid ${label}.` }); }}
        />
      ) : null}
    </main>
  );
}
