import { AsyncLocalStorage } from "node:async_hooks";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Profile } from "@/lib/profiles";
import { openSlice, sealSlice, type SessionSlice } from "@/lib/session-seal";
import { rememberGuards, type OrderStore } from "@/lib/orders/store";
import type { Order, OrderStatus } from "@/lib/orders/types";

type Database = { profiles: Profile[]; orders: Order[] };

const empty: Database = { profiles: [], orders: [] };
let queue: Promise<unknown> = Promise.resolve();
let memory: Database = { profiles: [], orders: [] };
let loaded = false;
let diskFile: string | null = null;
const requestDatabase = new AsyncLocalStorage<Database>();

function candidateFiles(): string[] {
  const temporary = "/tmp/giftwell.json";
  if (process.env.GIFTWELL_DATA_PATH) return [process.env.GIFTWELL_DATA_PATH, temporary];
  if (process.env.VERCEL) return [temporary];
  return [path.join(process.cwd(), ".data", "giftwell.json"), temporary];
}

function normalize(parsed: Partial<Database> | null): Database {
  return { profiles: parsed?.profiles ?? [], orders: parsed?.orders ?? [] };
}

async function readFileIfPresent(file: string): Promise<Database | null> {
  try {
    const text = await readFile(/*turbopackIgnore: true*/ file, "utf8");
    return normalize(JSON.parse(text) as Database);
  } catch {
    return null;
  }
}

async function ensureLoaded(): Promise<void> {
  if (loaded) return;
  loaded = true;
  for (const file of candidateFiles()) {
    const found = await readFileIfPresent(file);
    if (found) {
      memory = found;
      diskFile = file;
      return;
    }
  }
}

async function persist(): Promise<void> {
  const files = diskFile ? [diskFile, ...candidateFiles().filter((file) => file !== diskFile)] : candidateFiles();
  for (const file of files) {
    try {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(/*turbopackIgnore: true*/ file, JSON.stringify(memory));
      diskFile = file;
      return;
    } catch {
      // The project directory is read-only on Vercel. /tmp is next, then memory alone.
    }
  }
  diskFile = null;
}

async function readDatabase(): Promise<Database> {
  const scoped = requestDatabase.getStore();
  if (scoped) return scoped;
  await ensureLoaded();
  return memory;
}

async function writeDatabase(): Promise<void> {
  const scoped = requestDatabase.getStore();
  if (scoped) memory = mergeNewer(memory, scoped);
  loaded = true;
  await persist();
}

function mergeNewer(base: Database, incoming: SessionSlice): Database {
  const profiles = new Map(base.profiles.map((item) => [item.id, item]));
  for (const item of incoming.profiles) {
    const current = profiles.get(item.id);
    if (!current || item.updatedAt >= current.updatedAt) profiles.set(item.id, item);
  }
  const orders = new Map(base.orders.map((item) => [item.id, item]));
  for (const item of incoming.orders) {
    const current = orders.get(item.id);
    if (!current || item.updatedAt >= current.updatedAt) orders.set(item.id, item);
  }
  return { profiles: [...profiles.values()], orders: [...orders.values()] };
}

function sliceFor(sessionId: string, source: Database): SessionSlice {
  return {
    profiles: source.profiles.filter((profile) => profile.sessionId === sessionId),
    orders: source.orders.filter((order) => order.sessionId === sessionId),
  };
}

export async function runOnInstance<T>(work: () => Promise<T>): Promise<T> {
  await ensureLoaded();
  return work();
}

export async function runWithSession<T>(sessionId: string, sealed: string | null, work: () => Promise<T>): Promise<{ result: T; seal: string }> {
  await ensureLoaded();
  const fromCookie = sliceFor(sessionId, openSlice(sealed));
  const database = mergeNewer(sliceFor(sessionId, memory), fromCookie);
  return requestDatabase.run(database, async () => {
    const result = await work();
    memory = mergeNewer(memory, database);
    loaded = true;
    await persist();
    let seal = sealSlice(database);
    if (seal.length > 3800) {
      seal = sealSlice({
        profiles: database.profiles,
        orders: database.orders.map((order) => ({ ...order, emails: [], lyrics: "" })),
      });
    }
    return { result, seal };
  });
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
        await writeDatabase();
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
        await writeDatabase();
        return order;
      });
    },
  };
  return rememberGuards(raw);
}

export { empty };
