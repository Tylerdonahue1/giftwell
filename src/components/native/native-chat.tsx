"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, isToolUIPart, type UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { GiftSurface } from "@/components/native/gift-surface";
import { summaryFor, type GiftData } from "@/components/native/types";
import { Button } from "@/components/ui/button";
import { giftwellHeaders } from "@/lib/browser-state";

export function NativeChat() {
  const [sessionId, setSessionId] = useState("");
  const [draft, setDraft] = useState("");
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const key = "giftwell-session";
    const existing = window.localStorage.getItem(key);
    const next = existing || crypto.randomUUID();
    window.localStorage.setItem(key, next);
    setSessionId(next);
  }, []);

  const transport = useMemo(() => {
    if (!sessionId) return null;
    return new DefaultChatTransport({ api: "/api/chat", headers: () => giftwellHeaders(sessionId, "web") });
  }, [sessionId]);

  if (!transport || !sessionId) return <main className="min-h-dvh bg-[#f7f5f2]" />;
  return <Thread transport={transport} sessionId={sessionId} draft={draft} setDraft={setDraft} threadRef={threadRef} />;
}

function Thread(props: {
  transport: DefaultChatTransport<UIMessage>;
  sessionId: string;
  draft: string;
  setDraft: (value: string) => void;
  threadRef: RefObject<HTMLDivElement | null>;
}) {
  const { messages, sendMessage, status, error, regenerate, clearError } = useChat({ transport: props.transport });
  const tools = toolEntries(messages);
  const active = tools.at(-1);
  const earlier = tools.slice(0, -1);

  useEffect(() => {
    const node = props.threadRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, status, props.threadRef]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    await sendMessage({ text: trimmed });
  }

  async function call(name: string, args: Record<string, unknown>): Promise<GiftData> {
    const response = await fetch("/api/mcp-app-host/call-tool", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...giftwellHeaders(props.sessionId, "web") },
      body: JSON.stringify({ name, arguments: args }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Giftwell couldn't finish that.");
    return (body.structuredContent ?? {}) as GiftData;
  }

  async function startNewChat() {
    await fetch("/api/session", { method: "DELETE" });
    window.localStorage.removeItem("giftwell-session");
    window.location.assign("/");
  }

  const waiting = status === "submitted" || status === "streaming";
  const suggestions = [...messages].reverse().find((message) => message.role === "assistant");
  const choicePart = suggestions?.parts.find((part) => part.type === "data-suggestions");
  const choices = choicePart && "data" in choicePart ? (choicePart.data as { choices?: string[] }).choices ?? [] : [];
  const showChoices = messages.at(-1)?.role === "assistant" && status === "ready";

  return (
    <main className="mx-auto flex h-dvh w-full max-w-[720px] flex-col overflow-hidden bg-[#f7f5f2] text-[#1c1c1c]">
      <header className="flex h-14 items-center justify-between px-4">
        <p className="text-base font-medium tracking-tight">Giftwell</p>
        <Button variant="ghost" size="chip" onClick={() => void startNewChat()}>New chat</Button>
      </header>
      <div ref={props.threadRef} className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
        {messages.length === 0 ? (
          <div className="pt-8">
            <p className="text-[28px] leading-tight tracking-tight">Who is this gift for?</p>
            <Button className="mt-4" variant="outline" onClick={() => void send("A gift for my mom, Linda")}>A gift for my mom, Linda</Button>
          </div>
        ) : null}
        {messages.map((message) => (
          <div key={message.id} className="space-y-3">
            {message.parts.map((part, index) => {
              if (part.type === "text" && part.text) return <Speech key={index} role={message.role} text={part.text} />;
              return null;
            })}
          </div>
        ))}
        {earlier.map((entry) => (
          <p key={entry.id} className="rounded-full bg-white px-4 py-2 text-[13px] text-[#6d6d6d]">{summaryFor(entry.data)}</p>
        ))}
        {active ? <GiftSurface key={active.id} initial={active.data} call={call} send={send} /> : null}
        {waiting ? <p className="text-[13px] text-[#6d6d6d]">One moment…</p> : null}
        {error ? (
          <div className="space-y-2 rounded-2xl border border-[#f0d3d3] bg-[#fff8f8] p-4" role="alert">
            <p className="text-base font-medium">Something went wrong</p>
            <p className="text-base">{error.message}</p>
            <Button onClick={() => { clearError(); void regenerate(); }}>Try again</Button>
          </div>
        ) : null}
        {showChoices ? (
          <div className="flex flex-wrap gap-2">
            {choices.map((choice) => (
              <Button key={choice} variant="outline" size="chip" onClick={() => void send(choice)}>{choice}</Button>
            ))}
          </div>
        ) : null}
      </div>
      <form
        className="sticky bottom-0 bg-[#f7f5f2] px-4 pt-2 pb-4"
        onSubmit={(event) => { event.preventDefault(); const text = props.draft; props.setDraft(""); void send(text); }}
      >
        <label className="flex items-center gap-2 rounded-full bg-white px-4 ring-1 ring-[#e7e2dc]">
          <input
            aria-label="Message"
            placeholder="Tell me about them"
            className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#8a8a8a]"
            value={props.draft}
            onChange={(event) => props.setDraft(event.target.value)}
          />
          <Button type="submit" size="chip" disabled={!props.draft.trim() || waiting}>Send</Button>
        </label>
      </form>
    </main>
  );
}

function Speech({ role, text }: { role: string; text: string }) {
  if (role === "user") {
    return <p className="ml-auto max-w-[86%] rounded-2xl bg-white px-4 py-3 text-base leading-snug">{text}</p>;
  }
  const step = text.match(/^([\s\S]*?)\n(\d of 5)$/);
  if (step) {
    return (
      <div className="space-y-2">
        <p className="text-[13px] text-[#6d6d6d]">{step[2]}</p>
        <p className="text-[28px] leading-[1.2] tracking-tight">{step[1]}</p>
      </div>
    );
  }
  return <p className="text-[17px] leading-relaxed whitespace-pre-wrap">{text}</p>;
}

function toolEntries(messages: UIMessage[]) {
  const entries: Array<{ id: string; data: GiftData }> = [];
  for (const message of messages) {
    for (const part of message.parts) {
      if (!isToolUIPart(part) || part.state !== "output-available") continue;
      const output = part.output as { structuredContent?: GiftData };
      if (!output?.structuredContent) continue;
      entries.push({ id: part.toolCallId, data: output.structuredContent });
    }
  }
  return entries;
}
