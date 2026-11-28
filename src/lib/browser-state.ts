import { decodeSnapshot } from "@/lib/orders/snapshot";

const STATE_KEY = "giftwell-state";

export function readGiftwellState(): string {
  if (typeof sessionStorage === "undefined") return "";
  return sessionStorage.getItem(STATE_KEY) ?? "";
}

export function writeGiftwellState(value: string | null): void {
  if (!value || typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(STATE_KEY, value);
}

export function giftwellHeaders(sessionId: string, host: string): Record<string, string> {
  const state = readGiftwellState();
  return {
    "x-giftwell-session": sessionId,
    "x-giftwell-host": host,
    ...(state ? { "x-giftwell-state": state } : {}),
  };
}

export function rememberGiftwellResponse(response: Response): void {
  writeGiftwellState(response.headers.get("x-giftwell-state"));
}

export function orderFromBrowser(token: string) {
  const snapshot = decodeSnapshot(readGiftwellState());
  const order = snapshot?.orders.find((item) => item.revealToken === token) ?? null;
  const profile = snapshot?.profiles.find((item) => item.id === order?.profileId) ?? null;
  return { order, profile };
}