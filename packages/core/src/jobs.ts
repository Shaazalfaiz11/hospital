import { PgBoss } from "pg-boss";

export const QUEUES = {
  scanBill: "scan-bill",
  sendSms: "send-sms",
  imageProcess: "image-process",
  expirySweep: "expiry-sweep",
  dailyStockRecord: "daily-stock-record",
  lowStockDigest: "low-stock-digest",
  autoCancelOrders: "auto-cancel-orders",
  reconcileStock: "reconcile-stock",
} as const;

export const QUEUE_OPTIONS: Record<string, { retryLimit: number; retryDelay: number; retryBackoff?: boolean; expireInSeconds?: number }> = {
  [QUEUES.scanBill]: { retryLimit: 3, retryDelay: 20, retryBackoff: true, expireInSeconds: 300 },
  [QUEUES.sendSms]: { retryLimit: 3, retryDelay: 10, retryBackoff: true },
  [QUEUES.imageProcess]: { retryLimit: 2, retryDelay: 10 },
};

/** pg-boss needs session features, so it uses the direct (non-pooled) connection. */
export function createBoss(opts: { worker: boolean }) {
  return new PgBoss({
    connectionString: process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL!,
    application_name: opts.worker ? "medstore-worker" : "medstore-web",
    max: opts.worker ? 6 : 2,
    supervise: opts.worker,
    schedule: opts.worker,
    migrate: true,
  });
}

export async function ensureQueues(boss: PgBoss) {
  const existing = new Set((await boss.getQueues()).map((q) => q.name));
  for (const name of Object.values(QUEUES)) {
    if (!existing.has(name)) await boss.createQueue(name, QUEUE_OPTIONS[name] ?? { retryLimit: 1, retryDelay: 30 });
  }
}

const g = globalThis as unknown as { __medstoreBoss?: Promise<PgBoss> };

/** Send-only client for the web app (no supervision or cron). */
export function senderBoss(): Promise<PgBoss> {
  if (!g.__medstoreBoss) {
    g.__medstoreBoss = (async () => {
      const boss = createBoss({ worker: false });
      boss.on("error", (e) => console.error("[pg-boss]", e));
      await boss.start();
      await ensureQueues(boss);
      return boss;
    })().catch((e) => {
      g.__medstoreBoss = undefined;
      throw e;
    });
  }
  return g.__medstoreBoss;
}

export async function enqueue(name: string, data: object, options?: { singletonKey?: string; startAfter?: number }) {
  const boss = await senderBoss();
  return boss.send(name, data, options ?? {});
}
