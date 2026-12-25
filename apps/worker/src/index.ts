import { QUEUES, QUEUE_OPTIONS, createBoss, ensureQueues } from "@medstore/core/jobs";
import type { SmsJob } from "@medstore/core/sms";
import { pool } from "@medstore/db";
import { scanBill } from "./jobs/scan-bill";
import { sendSmsJob } from "./jobs/send-sms";
import { imageProcess } from "./jobs/image-process";
import { expirySweepJob } from "./jobs/expiry-sweep";
import { dailyStockRecord } from "./jobs/daily-stock-record";
import { lowStockDigest } from "./jobs/low-stock-digest";
import { autoCancelOrdersJob } from "./jobs/auto-cancel-orders";
import { reconcileStockJob } from "./jobs/reconcile-stock";

const TZ = { tz: "Asia/Kolkata" };

async function main() {
  const boss = createBoss({ worker: true });
  boss.on("error", (e) => console.error("[worker] pg-boss error", e));
  await boss.start();
  await ensureQueues(boss);

  const scanAttempts = (QUEUE_OPTIONS[QUEUES.scanBill]?.retryLimit ?? 0) + 1;
  await boss.work<{ scanId: string }>(QUEUES.scanBill, { batchSize: 1, localConcurrency: 5 }, async (jobs) => {
    for (const job of jobs) await scanBill(job.data.scanId, job.retryCount + 1, scanAttempts);
  });
  await boss.work<SmsJob>(QUEUES.sendSms, async (jobs) => {
    for (const job of jobs) await sendSmsJob(job.data);
  });
  await boss.work<{ fileId: string; tenantId: string }>(QUEUES.imageProcess, async (jobs) => {
    for (const job of jobs) await imageProcess(job.data);
  });
  await boss.work(QUEUES.expirySweep, async () => expirySweepJob());
  await boss.work(QUEUES.dailyStockRecord, async () => dailyStockRecord());
  await boss.work(QUEUES.lowStockDigest, async () => lowStockDigest(boss));
  await boss.work(QUEUES.autoCancelOrders, async () => autoCancelOrdersJob(boss));
  await boss.work(QUEUES.reconcileStock, async () => reconcileStockJob());

  // Schedules (IST). pg-boss stores them in Postgres, so only one worker fires each.
  await boss.schedule(QUEUES.expirySweep, "15 0 * * *", null, TZ);
  await boss.schedule(QUEUES.reconcileStock, "0 3 * * *", null, TZ);
  await boss.schedule(QUEUES.dailyStockRecord, "0 6 * * *", null, TZ);
  await boss.schedule(QUEUES.lowStockDigest, "0 7 * * *", null, TZ);
  await boss.schedule(QUEUES.autoCancelOrders, "*/10 * * * *", null, TZ);

  console.log("[worker] ready: scan-bill, send-sms, image-process + scheduled jobs (IST)");

  const shutdown = async () => {
    console.log("[worker] shutting down");
    await boss.stop({ graceful: true, timeout: 20_000 });
    await pool.end();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((e) => {
  console.error("[worker] failed to start", e);
  process.exit(1);
});
