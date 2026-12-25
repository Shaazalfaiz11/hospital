import { reconcileStock } from "@medstore/core/stock";
import { withSystem } from "@medstore/db";

/** 03:00 IST: stock balances must equal the sum of stock_moves. Any mismatch is a bug worth paging on. */
export async function reconcileStockJob() {
  const mismatches = await withSystem((tx) => reconcileStock(tx));
  if (mismatches.length) {
    console.error(`[reconcile-stock] ALERT ${mismatches.length} stock rows do not match their moves`, mismatches.slice(0, 20));
  } else {
    console.log("[reconcile-stock] all stock balances match their moves");
  }
}
