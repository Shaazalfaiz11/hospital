import type { PgBoss } from "pg-boss";
import { QUEUES } from "@medstore/core/jobs";
import { autoCancelOrders } from "@medstore/core/orders";
import { withSystem } from "@medstore/db";

/** Every 10 min: cancel orders nobody accepted in time; release accepted orders never collected (stock returns). */
export async function autoCancelOrdersJob(boss: PgBoss) {
  const cancelled = await withSystem((tx) => autoCancelOrders(tx));
  for (const o of cancelled) {
    await boss.send(QUEUES.sendSms, {
      mobile: o.mobile,
      kind: "STATUS",
      text:
        o.status === "NEW"
          ? `Sorry, your order ${o.orderNo} could not be accepted in time and has been cancelled.`
          : `Your order ${o.orderNo} was not collected and has been cancelled.`,
    });
  }
  if (cancelled.length) console.log(`[auto-cancel-orders] cancelled ${cancelled.length}`);
}
