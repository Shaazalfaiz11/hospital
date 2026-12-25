/**
 * Worker check: builds a distributor Excel bill, uploads it like the app does, queues a scan,
 * and waits for the running worker to read and match it. Leaves the scan in the demo pharmacy
 * as "ready for review" so it can be opened at /purchases/scan.
 * Run: pnpm --filter @medstore/core scan-check   (the worker must be running)
 */
import * as XLSX from "xlsx";
import type { ScanReview } from "@medstore/contracts";
import { one, pool, sql, withSystem } from "@medstore/db";
import { uuidv7 } from "./common";
import { enqueue, QUEUES, senderBoss } from "./jobs";
import { fileKey, storage } from "./storage";

async function main() {
  const t = await withSystem((tx) =>
    one<{ tenant_id: string; branch_id: string; supplier_id: string; supplier: string }>(
      tx,
      sql`SELECT t.id AS tenant_id, b.id AS branch_id, s.id AS supplier_id, s.name AS supplier
          FROM tenants t JOIN branches b ON b.tenant_id = t.id AND b.is_default JOIN suppliers s ON s.tenant_id = t.id
          WHERE t.slug = 'shivamedicals' ORDER BY s.name LIMIT 1`,
    ),
  );
  if (!t) throw new Error("Demo pharmacy not found: run the seed first");

  // How distributor software usually exports a bill: header block, then an item table.
  const sheet = XLSX.utils.aoa_to_sheet([
    [t.supplier],
    ["GSTIN: 09AAACA1234B1Z2", "", "", "DL No: UP-LKO-20B-1234"],
    ["Invoice No:", "XL-DEMO-101", "", "Date:", "12/12/2026"],
    [],
    ["S.No", "Product Name", "Pack", "Batch", "Exp", "Qty", "Free", "MRP", "Rate", "Disc%", "GST%", "Amount"],
    [1, "DOLO 650 TAB", "15'S", "DL6120", "08/28", 10, 1, 30.91, 22.5, 0, 12, 225],
    [2, "PANTOCID DSR CAP", "15'S", "PD3310", "11/27", 5, 0, 225.5, 160, 2, 12, 784],
    [3, "AZITHRAL 500 TAB", "3'S", "AZ9001", "05/28", 6, 0, 119.5, 85, 0, 12, 510],
    [4, "PAN D CAP", "15'S", "PN2231", "01/28", 4, 0, 199, 140, 0, 12, 560],
    [5, "BRAND NEW SYRUP 100ML", "1", "BN0001", "09/27", 3, 0, 95, 60, 0, 12, 180],
    [],
    ["", "", "", "", "", "", "", "", "", "", "Total", 2259],
    ["", "", "", "", "", "", "", "", "", "", "GST", 271.08],
    ["", "", "", "", "", "", "", "", "", "", "Net Amount", 2530.08],
  ]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Invoice");
  const buf = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;

  const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const fileId = uuidv7();
  const key = fileKey(t.tenant_id, "bill", fileId, mime);
  await storage.put(key, buf, mime);
  const scanId = uuidv7();
  await withSystem(async (tx) => {
    await tx.execute(sql`INSERT INTO files (id, tenant_id, storage_key, purpose, mime, size, uploaded) VALUES (${fileId}, ${t.tenant_id}, ${key}, 'bill', ${mime}, ${buf.length}, true)`);
    await tx.execute(
      sql`INSERT INTO bill_scans (id, tenant_id, branch_id, file_ids, source_type, supplier_id) VALUES (${scanId}, ${t.tenant_id}, ${t.branch_id}, ${sql.raw(`ARRAY['${fileId}']::uuid[]`)}, 'EXCEL', ${t.supplier_id})`,
    );
  });
  await enqueue(QUEUES.scanBill, { scanId }, { singletonKey: scanId });
  console.log(`Queued scan ${scanId} (${buf.length} bytes, supplier ${t.supplier}). Waiting for the worker…`);

  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const r = await withSystem((tx) => one<{ status: string; error: string | null; review: unknown }>(tx, sql`SELECT status, error, review FROM bill_scans WHERE id = ${scanId}`));
    if (r && (r.status === "NEEDS_REVIEW" || r.status === "FAILED")) {
      console.log(`Status: ${r.status} after ~${i + 1}s${r.error ? ` — ${r.error}` : ""}`);
      const rv = r.review as ScanReview | null;
      if (rv) {
        console.log(`Bill ${rv.billNo || "?"} dated ${rv.billDate ?? "?"} from ${rv.supplierName || "?"}: computed ₹${rv.computedNet}, printed ₹${rv.printedTotals.net}, totals match: ${rv.totalsMatch}`);
        if (rv.headerFlags.length) console.log("  header flags:", rv.headerFlags.join("; "));
        for (const l of rv.lines) {
          const match = l.medicineName ? `${l.medicineName} (${l.matchedBy})` : `no match${l.suggestions.length ? `, suggests ${l.suggestions[0].name} ${l.suggestions[0].score.toFixed(2)}` : ""}`;
          console.log(`  ${l.itemName.padEnd(22)} ${l.batchNo.padEnd(7)} ${l.expiry.padEnd(6)} ${String(l.qty).padStart(3)}+${l.freeQty}  → ${match}${l.flags.length ? `  [${l.flags.join("; ")}]` : ""}`);
        }
      }
      return;
    }
  }
  throw new Error("Worker did not finish within 60s — is it running?");
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await (await senderBoss()).stop({ graceful: false }).catch(() => {});
    await pool.end();
  });
