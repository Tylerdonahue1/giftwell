import { createFileStore, runOnInstance, runWithSession } from "@/lib/orders/file-store";
import { createSupabaseStore } from "@/lib/orders/supabase-store";
import { sessionCookieHeader, type SessionSlice } from "@/lib/session-seal";
import type { OrderStore } from "@/lib/orders/store";

export { runOnInstance };

export async function withSession<T>(sessionId: string, sealed: string | null, work: () => Promise<T>): Promise<{ result: T; seal: string | null }> {
  if (supabaseConfigured()) {
    const result = await work();
    return { result, seal: null };
  }
  return runWithSession(sessionId, sealed, work);
}

export function withSessionCookie(response: Response, seal: string | null): Response {
  if (!seal) return response;
  const headers = new Headers(response.headers);
  headers.append("Set-Cookie", sessionCookieHeader(seal));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export type { SessionSlice };

let singleton: OrderStore | null = null;

export function supabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getStore(): OrderStore {
  if (!singleton) {
    singleton = supabaseConfigured() ? createSupabaseStore() : createFileStore();
  }
  return singleton;
}

export function storeMode(): "supabase" | "file" {
  return supabaseConfigured() ? "supabase" : "file";
}
