import pg from "pg";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

export * as s from "./schema";
export { schema };
export { sql, eq, and, or, not, inArray, desc, asc, gte, lte, lt, gt, ne, isNull, isNotNull, ilike } from "drizzle-orm";

// Business dates stay as 'YYYY-MM-DD' strings; bigint counts become numbers.
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(20, (v) => Number(v));

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set (copy .env.example to .env)");
  return new pg.Pool({
    connectionString,
    max: Number(process.env.DB_POOL_MAX ?? 20),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    application_name: process.env.APP_NAME ?? "medstore",
  });
}

const g = globalThis as unknown as { __medstorePool?: pg.Pool; __medstoreDb?: ReturnType<typeof drizzle<typeof schema>> };

function getPool(): pg.Pool {
  if (!g.__medstorePool) g.__medstorePool = createPool();
  return g.__medstorePool;
}

function getDb() {
  if (!g.__medstoreDb) g.__medstoreDb = drizzle(getPool(), { schema });
  return g.__medstoreDb;
}

/**
 * Lazy Proxies around pg.Pool and Drizzle db so importing @medstore/db during
 * `next build` (when DATABASE_URL may not be injected yet) never throws at module load time.
 */
export const pool: pg.Pool = new Proxy({} as pg.Pool, {
  get(_target, prop) {
    const p = getPool();
    const val = Reflect.get(p, prop, p);
    return typeof val === "function" ? val.bind(p) : val;
  },
  set(_target, prop, value) {
    return Reflect.set(getPool(), prop, value);
  },
});

export const db: ReturnType<typeof drizzle<typeof schema>> = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(_target, prop) {
    const d = getDb();
    const val = Reflect.get(d, prop, d);
    return typeof val === "function" ? val.bind(d) : val;
  },
});

export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type Executor = DB | Tx;

/**
 * Runs fn in a transaction scoped to one pharmacy. Row-Level Security reads
 * app.tenant_id, which set_config(..., true) makes transaction-local, so it is
 * safe on Neon's transaction-mode pooler. Tenant ID must come from the session
 * or subdomain, never from a request body.
 */
export async function withTenant<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
    return fn(tx);
  });
}

/** Cross-tenant work (scheduled jobs, auth lookups). Explicit so it is easy to audit. */
export async function withSystem<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.bypass_rls', 'on', true)`);
    return fn(tx);
  });
}

/** Rows from a raw SQL query. */
export async function rows<T = Record<string, unknown>>(ex: Executor, query: ReturnType<typeof sql>): Promise<T[]> {
  const r = await ex.execute(query);
  return (r as unknown as { rows: T[] }).rows;
}

export async function one<T = Record<string, unknown>>(ex: Executor, query: ReturnType<typeof sql>): Promise<T | undefined> {
  return (await rows<T>(ex, query))[0];
}

/**
 * Publishes an app event. Inside a transaction, Postgres delivers NOTIFY only
 * on commit, so listeners never see events for rolled-back work.
 */
export async function notify(ex: Executor, event: { tenantId: string; branchId: string | null; type: string; id: string | null; data?: unknown }) {
  await ex.execute(sql`select pg_notify('app_events', ${JSON.stringify(event)})`);
}
