import { runBillScan } from "@medstore/core/scan/index";

export async function scanBill(scanId: string, attempt: number, maxAttempts: number) {
  const started = Date.now();
  await runBillScan(scanId, attempt, maxAttempts);
  console.log(`[scan-bill] ${scanId} attempt ${attempt} done in ${Date.now() - started} ms`);
}
