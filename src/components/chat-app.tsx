"use client";

import { experimental_MCPAppRenderer as MCPAppRenderer, useChat, type MCPAppBridgeHandlers, type MCPAppMetadata } from "@ai-sdk/react";
import { DefaultChatTransport, isToolUIPart, type UIMessage } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PaymentTray } from "@/components/payment-tray";
import { giftwellHeaders, rememberGiftwellResponse } from "@/lib/browser-state";

type PaymentState = {
  orderId: string;
  clientSecret: string;
  totalLabel: string;
};

export function ChatApp({ host }: { host: "web" | "chatgpt" }) {
  const [sessionId, setSessionId] = useState("");
  const [draft, setDraft] = useState("");
  const [menu, setMenu] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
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
      fetch: async (input, init) => {
        const response = await fetch(input, init);
        rememberGiftwellResponse(response);
        return response;
      },
    });
  }, [sessionId, host]);

  if (!transport) return <main className="phone" />;
  return <ChatSession transport={transport} host={host} sessionId={sessionId} draft={draft} setDraft={setDraft} menu={menu} setMenu={setMenu} fullscreen={fullscreen} setFullscreen={setFullscreen} payment={payment} setPayment={setPayment} heights={heights} setHeights={setHeights} />;
}

function ChatSession(props: {
  transport: DefaultChatTransport<UIMessage>;
  host: "web" | "chatgpt";
  sessionId: string;
  draft: string;
  setDraft: (value: string) => void;
  menu: boolean;
  setMenu: (value: boolean) => void;
  fullscreen: boolean;
  setFullscreen: (value: boolean) => void;
  payment: PaymentState | null;
  setPayment: (value: PaymentState | null) => void;
  heights: Record<string, number>;
  setHeights: (value: Record<string, number> | ((current: Record<string, number>) => Record<string, number>)) => void;
}) {
  const sessionRef = useRef(props.sessionId);
  const hostRef = useRef(props.host);
  sessionRef.current = props.sessionId;
  hostRef.current = props.host;
  const { messages, sendMessage, status } = useChat({ transport: props.transport });
  const loadResource = useCallback(async (app: MCPAppMetadata) => {
    const response = await fetch("/api/mcp-app-host/read-resource", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-giftwell-session": sessionRef.current,
        "x-giftwell-host": hostRef.current,
      },
      body: JSON.stringify({ uri: app.resourceUri }),
    });
    if (!response.ok) throw new Error("Couldn't load the gift card.");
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
      rememberGiftwellResponse(response);
      const result = await response.json();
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
    requestDisplayMode: ({ mode }) => {
      props.setFullscreen(mode === "fullscreen");
      return { mode: mode === "fullscreen" ? "fullscreen" : "inline" };
    },
  }), [props, sendMessage]);

  const suggestions = [...messages].reverse().find((message) => message.role === "assistant");
  const choicePart = suggestions?.parts.find((part) => part.type === "data-suggestions");
  const choices = choicePart && "data" in choicePart ? (choicePart.data as { choices?: string[] }).choices ?? [] : [];
  const showChoices = messages.at(-1)?.role === "assistant" && status === "ready";

  return (
    <main className="phone">
      <header className="top">
        <button className="icon-btn" aria-label="Menu" onClick={() => props.setMenu(!props.menu)}>☰</button>
        <h1>{props.host === "chatgpt" ? "ChatGPT" : "Giftwell"}</h1>
        <button className="icon-btn" aria-label="New chat" onClick={() => window.location.reload()}>✎</button>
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
                const height = props.heights[part.toolCallId] ?? 420;
                return (
                  <MCPAppRenderer
                    key={part.toolCallId}
                    part={part}
                    loadResource={loadResource}
                    hostInfo={{ name: "Giftwell", version: "0.1.0" }}
                    hostContext={{ displayMode: props.fullscreen ? "fullscreen" : "inline", availableDisplayModes: ["inline", "fullscreen"] }}
                    sandbox={{
                      url: "/mcp-app-sandbox",
                      title: "Giftwell",
                      className: props.fullscreen ? "widget fullscreen" : "widget",
                      style: { height: props.fullscreen ? "100dvh" : height, width: "100%", border: 0 },
                      innerSandbox: "allow-scripts allow-forms allow-popups allow-same-origin",
                    }}
                    handlers={{
                      ...handlers,
                      onSizeChange: ({ height: next }) => {
                        if (!next) return;
                        props.setHeights((current) => ({ ...current, [part.toolCallId]: Math.min(next + 8, 1600) }));
                      },
                    }}
                    fallback={<div className="assistant">Finding something that can arrive in time…</div>}
                  />
                );
              }
              return null;
            })}
          </div>
        ))}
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
          onPaid={(label) => { props.setPayment(null); props.setFullscreen(false); void sendMessage({ text: `Paid ${label}.` }); }}
        />
      ) : null}
    </main>
  );
}
