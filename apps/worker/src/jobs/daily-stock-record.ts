import { formatExpiry, istDate, shortQty } from "@medstore/calc";
import { storage, uuidv7 } from "@medstore/core";
import { rows, s, sql, withSystem, withTenant } from "@medstore/db";

const csvCell = (v: unknown) => {
  const t = String(v ?? "");
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

/**
 * 06:00 IST: saves a dated stock list per branch as inspection proof for the
 * UP weekly stock-update rule. The website shows "Stock updated on …".
 */
export async function dailyStockRecord(onDate = istDate()) {
  const branches = await withSystem((tx) => rows<{ id: string; tenant_id: string; code: string }>(tx, sql`SELECT id, tenant_id, code FROM branches`));
  let made = 0;
  for (const b of branches) {
    await withTenant(b.tenant_id, async (tx) => {
      const exists = await rows(tx, sql`SELECT 1 FROM stock_records WHERE branch_id = ${b.id} AND record_date = ${onDate}`);
      if (exists.length) return;
      const list = await rows<{ name: string; strength: string | null; manufacturer: string | null; batch_no: string; expiry_date: string; qty: number; units_per_pack: number; mrp_per_pack: string }>(
        tx,
        sql`SELECT m.name, m.strength, m.manufacturer, b.batch_no, b.expiry_date, s.qty_sellable AS qty, m.units_per_pack, b.mrp_per_pack
            FROM stock s JOIN batches b ON b.id = s.batch_id JOIN medicines m ON m.id = s.medicine_id
            WHERE s.branch_id = ${b.id} AND s.qty_sellable > 0 AND s.expiry_date >= ${onDate}
            ORDER BY m.name, b.expiry_date`,
      );
      const header = ["Medicine", "Strength", "Manufacturer", "Batch", "Expiry", "Qty (packs+units)", "Units", "MRP per pack"];
      const body = list.map((r) =>
        [r.name, r.strength, r.manufacturer, r.batch_no, formatExpiry(r.expiry_date), shortQty(r.qty, r.units_per_pack), r.qty, r.mrp_per_pack].map(csvCell).join(","),
      );
      const csv = [`Stock list for branch ${b.code} on ${onDate}`, header.join(","), ...body].join("\n");
      const fileId = uuidv7();
      const key = `t/${b.tenant_id}/stock-records/${b.code}-${onDate}.csv`;
      await storage.put(key, Buffer.from(csv, "utf8"), "text/csv");
      await tx.insert(s.files).values({ id: fileId, tenantId: b.tenant_id, storageKey: key, purpose: "stock_record", mime: "text/csv", size: csv.length, uploaded: true });
      await tx.insert(s.stockRecords).values({ tenantId: b.tenant_id, branchId: b.id, recordDate: onDate, itemCount: list.length, fileId });
      made++;
    });
  }
  console.log(`[daily-stock-record] ${made} branch records saved for ${onDate}`);
}
