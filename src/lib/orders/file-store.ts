import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Profile } from "@/lib/profiles";
import { rememberGuards, type OrderStore } from "@/lib/orders/store";
import type { Order, OrderStatus } from "@/lib/orders/types";

type Database = { profiles: Profile[]; orders: Order[] };

const empty: Database = { profiles: [], orders: [] };
let queue: Promise<unknown> = Promise.resolve();

function dataFile(): string {
  if (process.env.GIFTWELL_DATA_PATH) return process.env.GIFTWELL_DATA_PATH;
  if (process.env.VERCEL) return "/tmp/giftwell.json";
  return path.join(process.cwd(), ".data", "giftwell.json");
}

async function readDatabase(): Promise<Database> {
  try {
    const text = await readFile(/*turbopackIgnore: true*/ dataFile(), "utf8");
    const parsed = JSON.parse(text) as Database;
    return { profiles: parsed.profiles ?? [], orders: parsed.orders ?? [] };
  } catch {
    return { profiles: [], orders: [] };
  }
}

async function writeDatabase(database: Database): Promise<void> {
  const file = dataFile();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(/*turbopackIgnore: true*/ file, JSON.stringify(database, null, 2));
}

function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function createFileStore(): OrderStore {
  const raw: OrderStore = {
    async getProfile(sessionId) {
      const database = await readDatabase();
      return database.profiles.find((profile) => profile.sessionId === sessionId) ?? null;
    },
    async getProfileById(id) {
      const database = await readDatabase();
      return database.profiles.find((profile) => profile.id === id) ?? null;
    },
    async saveProfile(profile) {
      return enqueue(async () => {
        const database = await readDatabase();
        const index = database.profiles.findIndex((item) => item.id === profile.id);
        if (index >= 0) database.profiles[index] = profile;
        else database.profiles.push(profile);
        await writeDatabase(database);
        return profile;
      });
    },
    async getOrder(id) {
      const database = await readDatabase();
      return database.orders.find((order) => order.id === id) ?? null;
    },
    async getOrderByNumber(publicNumber) {
      const database = await readDatabase();
      return database.orders.find((order) => order.publicNumber === publicNumber) ?? null;
    },
    async getOrderByReveal(token) {
      const database = await readDatabase();
      return database.orders.find((order) => order.revealToken === token) ?? null;
    },
    async latestOrder(sessionId) {
      const database = await readDatabase();
      return database.orders
        .filter((order) => order.sessionId === sessionId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
    },
    async listOrders(filter?: { status?: OrderStatus }) {
      const database = await readDatabase();
      return database.orders
        .filter((order) => (filter?.status ? order.status === filter.status : true))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    async saveOrder(order) {
      return enqueue(async () => {
        const database = await readDatabase();
        const index = database.orders.findIndex((item) => item.id === order.id);
        if (index >= 0) database.orders[index] = order;
        else database.orders.push(order);
        await writeDatabase(database);
        return order;
      });
    },
  };
  return rememberGuards(raw);
}

export { empty };
