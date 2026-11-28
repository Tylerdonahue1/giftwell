import type { Profile } from "@/lib/profiles";
import { rememberGuards, type OrderStore } from "@/lib/orders/store";
import type { Order, OrderStatus } from "@/lib/orders/types";

export function createMemoryStore(): OrderStore {
  const profiles = new Map<string, Profile>();
  const orders = new Map<string, Order>();
  const raw: OrderStore = {
    async getProfile(sessionId) {
      return [...profiles.values()].find((profile) => profile.sessionId === sessionId) ?? null;
    },
    async getProfileById(id) {
      return profiles.get(id) ?? null;
    },
    async saveProfile(profile) {
      profiles.set(profile.id, profile);
      return profile;
    },
    async getOrder(id) {
      return orders.get(id) ?? null;
    },
    async getOrderByNumber(publicNumber) {
      return [...orders.values()].find((order) => order.publicNumber === publicNumber) ?? null;
    },
    async getOrderByReveal(token) {
      return [...orders.values()].find((order) => order.revealToken === token) ?? null;
    },
    async latestOrder(sessionId) {
      const list = [...orders.values()]
        .filter((order) => order.sessionId === sessionId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return list[0] ?? null;
    },
    async listOrders(filter) {
      return [...orders.values()]
        .filter((order) => (filter?.status ? order.status === filter.status : true))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    async saveOrder(order) {
      orders.set(order.id, order);
      return order;
    },
  };
  return rememberGuards(raw);
}

export type { OrderStatus };
