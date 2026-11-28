import type { Profile } from "@/lib/profiles";
import type { Order } from "@/lib/orders/types";

export type Snapshot = { profiles: Profile[]; orders: Order[] };

export function encodeSnapshot(snapshot: Snapshot): string {
  const slim: Snapshot = {
    profiles: snapshot.profiles,
    orders: snapshot.orders.map((order) => ({
      ...order,
      emails: order.emails.map((email) => ({ ...email, html: "" })),
    })),
  };
  const json = JSON.stringify(slim);
  if (typeof window === "undefined") return Buffer.from(json, "utf8").toString("base64url");
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function decodeSnapshot(value: string | null | undefined): Snapshot | null {
  if (!value) return null;
  try {
    const json = typeof window === "undefined"
      ? Buffer.from(value, "base64url").toString("utf8")
      : new TextDecoder().decode(Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0)));
    const parsed = JSON.parse(json) as Snapshot;
    if (!Array.isArray(parsed.profiles) || !Array.isArray(parsed.orders)) return null;
    return parsed;
  } catch {
    return null;
  }
}
