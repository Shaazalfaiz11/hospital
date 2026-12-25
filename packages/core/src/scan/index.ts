import { notify, one, rows, sql, withSystem, withTenant } from "@medstore/db";
import { storage } from "../storage";
import { extractFromSpreadsheet } from "./excel";
import { isRetryable, readBillWithAI } from "./reader";
import type { BillPage } from "./shared";
import { buildReview } from "./review";

export { buildReview, extractFromSpreadsheet, readBillWithAI, isRetryable };
export { aiReaderConfigured, llmProvider } from "./reader";

/**
 * Worker job: read the uploaded bill, match lines, run checks, and leave it in
 * NEEDS_REVIEW. Throws (so pg-boss retries) only for temporary failures.
 */
export async function runBillScan(scanId: string, attempt: number, maxAttempts: number) {
  const scan = await withSystem((tx) =>
    one<{ id: string; tenant_id: string; branch_id: string; file_ids: string[]; source_type: string; supplier_id: string | null; hint_bill_no: string | null; hint_bill_date: string | null; status: string }>(
      tx,
      sql`UPDATE bill_scans SET status = 'READING', attempts = attempts + 1, updated_at = now()
          WHERE id = ${scanId} AND status IN ('QUEUED', 'READING') RETURNING *`,
    ),
  );
  if (!scan) return; // confirmed or deleted meanwhile

  try {
    const files = await withTenant(scan.tenant_id, (tx) =>
      rows<{ id: string; storage_key: string; mime: string }>(tx, sql`SELECT id, storage_key, mime FROM files WHERE id IN ${scan.file_ids}`),
    );
    const ordered = scan.file_ids.map((id) => files.find((f) => f.id === id)!).filter(Boolean);
    let extracted;
    let layout: Record<string, string> | null = null;
    if (scan.source_type === "EXCEL") {
      const supplier = scan.supplier_id
        ? await withTenant(scan.tenant_id, (tx) => one<{ name: string; excel_layout: Record<string, string> | null }>(tx, sql`SELECT name, excel_layout FROM suppliers WHERE id = ${scan.supplier_id}`))
        : null;
      const r = extractFromSpreadsheet(await storage.get(ordered[0].storage_key), {
        billNo: scan.hint_bill_no,
        billDate: scan.hint_bill_date ? scan.hint_bill_date.split("-").reverse().join("/") : null,
        supplierName: supplier?.name ?? null,
        savedLayout: supplier?.excel_layout ?? null,
      });
      extracted = r.bill;
      layout = r.layout;
    } else {
      const pages: BillPage[] = [];
      for (const f of ordered) {
        const data = await storage.get(f.storage_key);
        pages.push(f.mime === "application/pdf" ? { kind: "pdf", data } : { kind: "image", data });
      }
      extracted = await readBillWithAI(pages);
      if (scan.hint_bill_no && !extracted.billNo) extracted.billNo = scan.hint_bill_no;
    }

    await withTenant(scan.tenant_id, async (tx) => {
      const review = await buildReview(tx, scan.tenant_id, extracted, scan.supplier_id);
      await tx.execute(
        sql`UPDATE bill_scans SET status = 'NEEDS_REVIEW', extracted = ${JSON.stringify({ ...extracted, layout })}::jsonb,
            review = ${JSON.stringify(review)}::jsonb, error = NULL, updated_at = now() WHERE id = ${scanId}`,
      );
      await notify(tx, { tenantId: scan.tenant_id, branchId: scan.branch_id, type: "scan.ready", id: scanId, data: { lines: review.lines.length } });
    });
  } catch (e) {
    const retry = isRetryable(e) && attempt < maxAttempts;
    const message = e instanceof Error ? e.message : String(e);
    await withSystem((tx) =>
      tx.execute(sql`UPDATE bill_scans SET status = ${retry ? "QUEUED" : "FAILED"}, error = ${message}, updated_at = now() WHERE id = ${scanId}`),
    );
    if (!retry) {
      await withSystem((tx) => notify(tx, { tenantId: scan.tenant_id, branchId: scan.branch_id, type: "scan.ready", id: scanId, data: { failed: true } }));
      return;
    }
    throw e;
  }
}
