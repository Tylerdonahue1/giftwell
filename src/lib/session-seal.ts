import { createHmac, timingSafeEqual } from "node:crypto";
import { deflateSync, inflateSync } from "node:zlib";
import type { Profile } from "@/lib/profiles";
import type { Order } from "@/lib/orders/types";

export type SessionSlice = { profiles: Profile[]; orders: Order[] };

const COOKIE = "gw";

function secret(): string {
  return process.env.GIFTWELL_SECRET || "giftwell-week1-demo";
}

function sign(body: string): string {
  return createHmac("sha256", secret()).update(body).digest("base64url");
}

function signed(body: string): string {
  return `${body}.${sign(body)}`;
}

function verified(token: string): string | null {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  const expected = sign(body);
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  return body;
}

function pack(value: unknown): string {
  const json = Buffer.from(JSON.stringify(value));
  return signed(deflateSync(json).toString("base64url"));
}

function unpack<T>(token: string | null | undefined): T | null {
  if (!token) return null;
  const body = verified(token);
  if (!body) return null;
  try {
    return JSON.parse(inflateSync(Buffer.from(body, "base64url")).toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function emptySlice(): SessionSlice {
  return { profiles: [], orders: [] };
}

function slim(slice: SessionSlice): SessionSlice {
  return {
    profiles: slice.profiles,
    orders: slice.orders.map((order) => ({
      ...order,
      lyrics: order.lyrics.slice(0, 400),
      emails: order.emails.map((email) => ({ ...email, html: "" })),
    })),
  };
}

export function sealSlice(slice: SessionSlice): string {
  return pack(slim(slice));
}

export function openSlice(token: string | null | undefined): SessionSlice {
  const parsed = unpack<SessionSlice>(token);
  if (!parsed || !Array.isArray(parsed.profiles) || !Array.isArray(parsed.orders)) return emptySlice();
  return parsed;
}

export function readSessionCookie(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function sessionCookieHeader(seal: string): string {
  const secure = process.env.VERCEL ? "; Secure" : "";
  return `${COOKIE}=${seal}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secure}`;
}

export function clearSessionCookieHeader(): string {
  const secure = process.env.VERCEL ? "; Secure" : "";
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export type RevealCard = {
  orderId: string;
  publicNumber: string;
  giver: string;
  recipient: string;
  message: string;
  headline: string;
  body: string;
  lettering: string;
  frame: string;
  sku: string;
  arrival: string;
};

export function signReveal(card: RevealCard): string {
  return pack(card);
}

export function readReveal(token: string): RevealCard | null {
  const card = unpack<RevealCard>(token);
  if (!card?.orderId || !card.publicNumber) return null;
  return card;
}
