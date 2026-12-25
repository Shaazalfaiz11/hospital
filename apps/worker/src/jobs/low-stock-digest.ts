import type { PgBoss } from "pg-boss";
import { istDate } from "@medstore/calc";
import { QUEUES } from "@medstore/core/jobs";
import { rows, sql, withSystem } from "@medstore/db";

/** 07:00 IST: one SMS per pharmacy owner when medicines are at or below minimum stock. */
export async function lowStockDigest(boss: PgBoss) {
  const date = istDate();
  const list = await withSystem((tx) =>
    rows<{ tenant_id: string; name: string; owner_mobile: string | null; low: number }>(
      tx,
      sql`SELECT t.id AS tenant_id, t.name, u.mobile AS owner_mobile, count(*)::int AS low
          FROM medicines m JOIN tenants t ON t.id = m.tenant_id
          JOIN branches br ON br.tenant_id = t.id
          JOIN memberships ms ON ms.tenant_id = t.id AND ms.role = 'OWNER'
          JOIN users u ON u.id = ms.user_id
          LEFT JOIN LATERAL (SELECT sum(s.qty_sellable) AS qty FROM stock s WHERE s.medicine_id = m.id AND s.branch_id = br.id AND s.expiry_date >= ${date}) st ON true
          WHERE m.is_active AND m.min_stock > 0 AND coalesce(st.qty, 0) <= m.min_stock AND t.status = 'ACTIVE'
          GROUP BY t.id, t.name, u.mobile`,
    ),
  );
  for (const t of list) {
    if (!t.owner_mobile) continue;
    await boss.send(QUEUES.sendSms, {
      mobile: t.owner_mobile,
      kind: "STATUS",
      text: `${t.name}: ${t.low} medicines are at or below minimum stock. Open the dashboard to send orders to distributors.`,
    });
  }
  console.log(`[low-stock-digest] ${list.length} pharmacies notified`);
}
