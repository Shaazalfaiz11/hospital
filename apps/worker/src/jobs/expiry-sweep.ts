import { expirySweep } from "@medstore/core/stock";
import { withSystem } from "@medstore/db";

export async function expirySweepJob() {
  const r = await withSystem((tx) => expirySweep(tx));
  console.log(`[expiry-sweep] moved ${r.batches} expired batch rows to blocked stock`);
}
