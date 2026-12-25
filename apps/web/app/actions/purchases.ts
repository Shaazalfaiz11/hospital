"use server";
import { z } from "zod";
import { DistributorOrderInput, PurchaseInput, SupplierInput } from "@medstore/contracts";
import { AppError, QUEUES, audit, createDistributorOrder, enqueue, finalizePurchase, markOrderSent, saveSupplier, uuidv7 } from "@medstore/core";
import { one, sql } from "@medstore/db";
import { staffAction } from "@/lib/actions";

export async function savePurchaseAction(raw: unknown) {
  return staffAction("purchases.manage", async (ctx, tx) => {
    const input = PurchaseInput.parse(raw);
    if (input.scanId) {
      const scan = await one<{ status: string; source_type: string; extracted: { layout?: Record<string, string> | null } | null }>(
        tx,
        sql`SELECT status, source_type, extracted FROM bill_scans WHERE tenant_id = ${ctx.tenantId} AND id = ${input.scanId} FOR UPDATE`,
      );
      if (!scan) throw new AppError("NOT_FOUND", "Scan not found", 404);
      if (scan.status === "CONFIRMED") throw new AppError("INVALID_STATE", "This bill was already confirmed", 409);
      const r = await finalizePurchase(tx, ctx, input);
      await tx.execute(sql`UPDATE bill_scans SET status = 'CONFIRMED', purchase_id = ${r.purchaseId}, supplier_id = ${input.supplierId}, updated_at = now() WHERE id = ${input.scanId}`);
      // Remember this distributor's Excel column layout for next time.
      if (scan.source_type === "EXCEL" && scan.extracted?.layout) {
        await tx.execute(sql`UPDATE suppliers SET excel_layout = ${JSON.stringify(scan.extracted.layout)}::jsonb WHERE id = ${input.supplierId}`);
      }
      return r;
    }
    return finalizePurchase(tx, ctx, input);
  });
}

export async function saveSupplierAction(raw: unknown, id?: string | null) {
  return staffAction("suppliers.manage", async (ctx, tx) => ({ id: await saveSupplier(tx, ctx, SupplierInput.parse(raw), id ? z.string().uuid().parse(id) : null) }));
}

const ScanInput = z.object({
  fileIds: z.array(z.string().uuid()).min(1).max(6),
  supplierId: z.string().uuid().optional().nullable(),
  hintBillNo: z.string().max(40).optional().nullable(),
  hintBillDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal("")),
});

/** Creates a scan for uploaded bill pages and queues the reader. */
export async function createScanAction(raw: unknown) {
  const res = await staffAction("purchases.manage", async (ctx, tx) => {
    const input = ScanInput.parse(raw);
    const files = await tx.execute(sql`SELECT id, mime FROM files WHERE tenant_id = ${ctx.tenantId} AND id IN ${input.fileIds} AND uploaded AND purpose = 'bill'`);
    const list = (files as unknown as { rows: { id: string; mime: string }[] }).rows;
    if (list.length !== input.fileIds.length) throw new AppError("VALIDATION", "Some files did not finish uploading", 400);
    const excel = list.some((f) => /csv|excel|spreadsheet/.test(f.mime));
    if (excel && list.length > 1) throw new AppError("VALIDATION", "Upload one Excel/CSV file at a time", 400);
    if (excel && !input.supplierId) throw new AppError("VALIDATION", "Choose the distributor for Excel/CSV bills", 400);
    const sourceType = excel ? "EXCEL" : list.some((f) => f.mime === "application/pdf") ? "PDF" : "IMAGE";
    const id = uuidv7();
    await tx.execute(
      sql`INSERT INTO bill_scans (id, tenant_id, branch_id, file_ids, source_type, supplier_id, hint_bill_no, hint_bill_date, created_by)
          VALUES (${id}, ${ctx.tenantId}, ${ctx.branchId}, ${sql.raw(`ARRAY[${input.fileIds.map((f) => `'${f}'`).join(",")}]::uuid[]`)}, ${sourceType},
                  ${input.supplierId ?? null}, ${input.hintBillNo || null}, ${input.hintBillDate || null}, ${ctx.userId})`,
    );
    await audit(tx, ctx, "scan.create", "bill_scan", id, null, { files: input.fileIds.length, sourceType });
    return { id };
  });
  if (res.ok) {
    try {
      await enqueue(QUEUES.scanBill, { scanId: res.data.id }, { singletonKey: res.data.id });
    } catch (e) {
      console.error("[scan] enqueue failed", e);
      return { ok: false as const, error: { code: "INTERNAL", message: "Saved, but the reader could not be started. Press Retry on the scan." } };
    }
  }
  return res;
}

export async function retryScanAction(scanId: string) {
  const res = await staffAction("purchases.manage", async (ctx, tx) => {
    const r = await one(
      tx,
      sql`UPDATE bill_scans SET status = 'QUEUED', error = NULL, updated_at = now() WHERE tenant_id = ${ctx.tenantId} AND id = ${z.string().uuid().parse(scanId)} AND status IN ('FAILED', 'QUEUED') RETURNING id`,
    );
    if (!r) throw new AppError("INVALID_STATE", "This scan cannot be retried", 409);
    return { id: scanId };
  });
  if (res.ok) await enqueue(QUEUES.scanBill, { scanId }, { singletonKey: `${scanId}:${Date.now()}` }).catch((e) => console.error("[scan] enqueue failed", e));
  return res;
}

export async function discardScanAction(scanId: string) {
  return staffAction("purchases.manage", async (ctx, tx) => {
    await tx.execute(sql`DELETE FROM bill_scans WHERE tenant_id = ${ctx.tenantId} AND id = ${z.string().uuid().parse(scanId)} AND status <> 'CONFIRMED'`);
    await audit(tx, ctx, "scan.discard", "bill_scan", scanId);
    return { ok: true };
  });
}

export async function createDistributorOrderAction(raw: unknown) {
  return staffAction("distributor_orders.manage", (ctx, tx) => createDistributorOrder(tx, ctx, DistributorOrderInput.parse(raw)));
}

export async function sendDistributorOrderAction(orderId: string) {
  return staffAction("distributor_orders.manage", (ctx, tx) => markOrderSent(tx, ctx, z.string().uuid().parse(orderId)));
}

export async function cancelDistributorOrderAction(orderId: string) {
  return staffAction("distributor_orders.manage", async (ctx, tx) => {
    await tx.execute(sql`UPDATE distributor_orders SET status = 'CANCELLED' WHERE tenant_id = ${ctx.tenantId} AND id = ${z.string().uuid().parse(orderId)} AND status IN ('DRAFT', 'SENT')`);
    await audit(tx, ctx, "distributor_order.cancel", "distributor_order", orderId);
    return { ok: true };
  });
}
