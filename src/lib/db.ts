import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Database client.
 *
 * - On Cloudflare Workers (production), a database connection can't be shared between requests, so each
 *   request gets its own client, connected through the Hyperdrive binding `HYPERDRIVE` (or `DATABASE_URL`
 *   if no binding is set). The client is kept for the rest of that request only.
 * - Everywhere else (local `next dev`, seeds, scripts, tests), one shared client, as before.
 *
 * `prisma` keeps the shape it always had, so callers don't change.
 */

const isWorker = typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function nodeClient(): PrismaClient {
  if (!globalForPrisma.prisma) globalForPrisma.prisma = new PrismaClient();
  return globalForPrisma.prisma;
}

type WorkerEnv = { HYPERDRIVE?: { connectionString: string }; DATABASE_URL?: string };

// One client per request, keyed on the request's ExecutionContext (a new object for every request).
const perRequest = new WeakMap<object, PrismaClient>();

function newWorkerClient(env: WorkerEnv | undefined): PrismaClient {
  const connectionString =
    env?.HYPERDRIVE?.connectionString ?? env?.DATABASE_URL ?? process.env.DATABASE_URL ?? "";
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, maxUses: 1 }) });
}

function workerClient(): PrismaClient {
  let context: { env: unknown; ctx: unknown } | undefined;
  try {
    context = getCloudflareContext();
  } catch {
    context = undefined;
  }
  const env = context?.env as WorkerEnv | undefined;
  const key = context?.ctx;
  // Outside a request (rare: module start-up), use a client that isn't kept.
  if (!key || typeof key !== "object") return newWorkerClient(env);
  let client = perRequest.get(key);
  if (!client) {
    client = newWorkerClient(env);
    perRequest.set(key, client);
  }
  return client;
}

function current(): PrismaClient {
  return isWorker ? workerClient() : nodeClient();
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = current();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
