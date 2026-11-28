import { createFileStore, rememberResponseState, runWithRequestState } from "@/lib/orders/file-store";
import { createSupabaseStore } from "@/lib/orders/supabase-store";
import type { OrderStore } from "@/lib/orders/store";

export { rememberResponseState, runWithRequestState };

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
