import type { Host } from "@/lib/catalog";

export type ToolContext = {
  sessionId: string;
  host: Host;
  now: Date;
  origin: string;
};

export function contextFromHeaders(headers: Headers, origin: string): ToolContext {
  const hostHeader = headers.get("x-giftwell-host");
  return {
    sessionId: headers.get("x-giftwell-session") || "anon",
    host: hostHeader === "chatgpt" ? "chatgpt" : "web",
    now: new Date(),
    origin,
  };
}

export function appOrigin(request: Request): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const url = new URL(request.url);
  return url.origin;
}
