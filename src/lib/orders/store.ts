import type { Profile } from "@/lib/profiles";
import { assertOrderGuards } from "@/lib/orders/machine";
import type { Order, OrderStatus } from "@/lib/orders/types";

export type OrderStore = {
  getProfile(sessionId: string): Promise<Profile | null>;
  getProfileById(id: string): Promise<Profile | null>;
  saveProfile(profile: Profile): Promise<Profile>;
  getOrder(id: string): Promise<Order | null>;
  getOrderByNumber(publicNumber: string): Promise<Order | null>;
  getOrderByReveal(token: string): Promise<Order | null>;
  latestOrder(sessionId: string): Promise<Order | null>;
  listOrders(filter?: { status?: OrderStatus }): Promise<Order[]>;
  saveOrder(order: Order): Promise<Order>;
};

export function rememberGuards(store: OrderStore): OrderStore {
  return {
    ...store,
    async saveOrder(order) {
      const existing = await store.getOrder(order.id);
      assertOrderGuards(existing, order);
      return store.saveOrder({ ...order, updatedAt: new Date().toISOString() });
    },
  };
}
