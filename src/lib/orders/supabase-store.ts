import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Profile } from "@/lib/profiles";
import { rememberGuards, type OrderStore } from "@/lib/orders/store";
import type { Order, OrderStatus } from "@/lib/orders/types";

type OrderRow = {
  id: string;
  payload: Order;
};

function client(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured.");
  return createClient(url, key, { auth: { persistSession: false } });
}

function orderColumns(order: Order) {
  return {
    id: order.id,
    public_number: order.publicNumber,
    session_id: order.sessionId,
    profile_id: order.profileId,
    host: order.host,
    status: order.status,
    sku: order.sku,
    is_digital: order.isDigital,
    item_cents: order.itemCents + order.addonCents,
    shipping_cents: order.shippingCents,
    tax_cents: order.taxCents,
    total_cents: order.totalCents,
    proof_approved_at: order.proofApprovedAt,
    address_validated_at: order.addressValidatedAt,
    paid_at: order.paidAt,
    human_approved_at: order.humanApprovedAt,
    submitted_at: order.submittedAt,
    cancel_deadline: order.cancelDeadline,
    reveal_token: order.revealToken,
    payload: order,
    updated_at: order.updatedAt,
  };
}

export function createSupabaseStore(): OrderStore {
  const raw: OrderStore = {
    async getProfile(sessionId) {
      const { data, error } = await client().from("recipient_profiles").select("payload").eq("session_id", sessionId).maybeSingle();
      if (error) throw new Error(error.message);
      return (data?.payload as Profile | undefined) ?? null;
    },
    async getProfileById(id) {
      const { data, error } = await client().from("recipient_profiles").select("payload").eq("id", id).maybeSingle();
      if (error) throw new Error(error.message);
      return (data?.payload as Profile | undefined) ?? null;
    },
    async saveProfile(profile) {
      const { error } = await client().from("recipient_profiles").upsert({
        id: profile.id,
        session_id: profile.sessionId,
        saved: profile.saved,
        payload: profile,
        updated_at: profile.updatedAt,
      });
      if (error) throw new Error(error.message);
      return profile;
    },
    async getOrder(id) {
      const { data, error } = await client().from("orders").select("payload").eq("id", id).maybeSingle();
      if (error) throw new Error(error.message);
      return (data?.payload as Order | undefined) ?? null;
    },
    async getOrderByNumber(publicNumber) {
      const { data, error } = await client().from("orders").select("payload").eq("public_number", publicNumber).maybeSingle();
      if (error) throw new Error(error.message);
      return (data?.payload as Order | undefined) ?? null;
    },
    async getOrderByReveal(token) {
      const { data, error } = await client().from("orders").select("payload").eq("reveal_token", token).maybeSingle();
      if (error) throw new Error(error.message);
      return (data?.payload as Order | undefined) ?? null;
    },
    async latestOrder(sessionId) {
      const { data, error } = await client()
        .from("orders")
        .select("payload")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw new Error(error.message);
      const row = (data?.[0] as OrderRow | undefined) ?? null;
      return row?.payload ?? null;
    },
    async listOrders(filter?: { status?: OrderStatus }) {
      let query = client().from("orders").select("payload").order("created_at", { ascending: true });
      if (filter?.status) query = query.eq("status", filter.status);
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => (row as OrderRow).payload);
    },
    async saveOrder(order) {
      const { error } = await client().from("orders").upsert(orderColumns(order));
      if (error) throw new Error(error.message);
      return order;
    },
  };
  return rememberGuards(raw);
}
