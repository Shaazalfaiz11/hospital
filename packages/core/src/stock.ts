import { D, m2, m4, round2 } from "@medstore/calc";
import type { z } from "zod";
import type { StockAdjustInput, StockDamageInput, SupplierReturnInput } from "@medstore/contracts";
import { notify, one, rows, s, sql, type Tx } from "@medstore/db";
import { AppError, assert, audit, formattedDocNo, getSettings, today, uuidv7, verifyPin, type Ctx } from "./common";

type MoveType = (typeof s.moveTypeEnum.enumValues)[number];
type Bucket = "SELLABLE" | "BLOCKED";

export interface MoveArgs {
  tenantId: string;
  branchId: string;
  batchId: string;
  medicineId: string;
  expiryDate: string;
  type: MoveType;
  bucket: Bucket;
  delta: number;
  unitCost: string;
  refType?: string | null;
  refId?: string | null;
  reason?: string | null;
  userId?: string | null;
}

/**
 * The only way stock changes. Updates the stock row (never below zero — the
 * WHERE clause and a CHECK constraint both guard it) and appends a stock_moves row.
 */
export async function moveStock(tx: Tx, a: MoveArgs): Promise<number> {
  if (a.delta === 0) return 0;
  const col = sql.raw(a.bucket === "BLOCKED" ? "qty_blocked" : "qty_sellable");
  let balance: number;
  if (a.delta > 0) {
    const sellable = a.bucket === "SELLABLE" ? a.delta : 0;
    const blocked = a.bucket === "BLOCKED" ? a.delta : 0;
    const r = await one<{ bal: number }>(
      tx,
      sql`INSERT INTO stock (id, tenant_id, branch_id, batch_id, medicine_id, expiry_date, qty_sellable, qty_blocked)
          VALUES (${uuidv7()}, ${a.tenantId}, ${a.branchId}, ${a.batchId}, ${a.medicineId}, ${a.expiryDate}, ${sellable}, ${blocked})
          ON CONFLICT (branch_id, batch_id) DO UPDATE SET ${col} = stock.${col} + ${a.delta}, updated_at = now()
          RETURNING ${col} AS bal`,
    );
    balance = r!.bal;
  } else {
    const r = await one<{ bal: number }>(
      tx,
      sql`UPDATE stock SET ${col} = ${col} + ${a.delta}, updated_at = now()
          WHERE tenant_id = ${a.tenantId} AND branch_id = ${a.branchId} AND batch_id = ${a.batchId} AND ${col} + ${a.delta} >= 0
          RETURNING ${col} AS bal`,
    );
    if (!r) throw new AppError("INSUFFICIENT_STOCK", "Not enough stock in this batch", 409, { batchId: a.batchId });
    balance = r.bal;
  }
  await tx.insert(s.stockMoves).values({
    tenantId: a.tenantId,
    branchId: a.branchId,
    batchId: a.batchId,
    medicineId: a.medicineId,
    type: a.type,
    bucket: a.bucket,
    qtyDelta: a.delta,
    balanceAfter: balance,
    unitCost: a.unitCost,
    refType: a.refType ?? null,
    refId: a.refId ?? null,
    reason: a.reason ?? null,
    userId: a.userId ?? null,
  });
  return balance;
}

async function lockedBatch(tx: Tx, ctx: Ctx, batchId: string) {
  const b = await one<{
    batch_id: string;
    medicine_id: string;
    expiry_date: string;
    unit_cost: string;
    qty_sellable: number;
    qty_blocked: number;
    batch_no: string;
    name: string;
  }>(
    tx,
    sql`SELECT b.id AS batch_id, b.medicine_id, b.expiry_date, b.unit_cost, b.batch_no, m.name,
               coalesce(st.qty_sellable, 0) AS qty_sellable, coalesce(st.qty_blocked, 0) AS qty_blocked
        FROM batches b JOIN medicines m ON m.id = b.medicine_id
        LEFT JOIN stock st ON st.batch_id = b.id AND st.branch_id = ${ctx.branchId}
        WHERE b.tenant_id = ${ctx.tenantId} AND b.id = ${batchId}
        FOR UPDATE OF b`,
  );
  if (!b) throw new AppError("NOT_FOUND", "Batch not found", 404);
  return b;
}

/** Counting corrections. Large corrections need the owner's PIN. */
export async function adjustStock(tx: Tx, ctx: Ctx, input: z.infer<typeof StockAdjustInput>) {
  const settings = await getSettings(tx, ctx.tenantId);
  const b = await lockedBatch(tx, ctx, input.batchId);
  let approvedBy = ctx.userId;
  if (Math.abs(input.qtyDelta) > settings.largeAdjustUnits && ctx.role !== "OWNER") {
    const owner = await verifyPin(tx, ctx.tenantId, input.overridePin, ["OWNER"]);
    assert(owner, input.overridePin ? "PIN_INVALID" : "PIN_REQUIRED", "Large corrections need the owner's PIN", 403);
    approvedBy = owner.userId;
  }
  const bal = await moveStock(tx, {
    tenantId: ctx.tenantId,
    branchId: ctx.branchId,
    batchId: b.batch_id,
    medicineId: b.medicine_id,
    expiryDate: b.expiry_date,
    type: "ADJUST",
    bucket: input.bucket,
    delta: input.qtyDelta,
    unitCost: b.unit_cost,
    reason: input.reason,
    userId: ctx.userId,
  });
  await audit(tx, ctx, "stock.adjust", "batch", b.batch_id, null, { delta: input.qtyDelta, reason: input.reason, approvedBy });
  await notify(tx, { tenantId: ctx.tenantId, branchId: ctx.branchId, type: "stock.changed", id: b.medicine_id });
  return { balance: bal };
}

/** Broken or leaking items: moved from sellable to blocked so they cannot be sold. */
export async function markDamaged(tx: Tx, ctx: Ctx, input: z.infer<typeof StockDamageInput>) {
  const b = await lockedBatch(tx, ctx, input.batchId);
  const base = { tenantId: ctx.tenantId, branchId: ctx.branchId, batchId: b.batch_id, medicineId: b.medicine_id, expiryDate: b.expiry_date, unitCost: b.unit_cost, reason: input.reason, userId: ctx.userId };
  await moveStock(tx, { ...base, type: "DAMAGE", bucket: "SELLABLE", delta: -input.qty });
  await moveStock(tx, { ...base, type: "DAMAGE", bucket: "BLOCKED", delta: input.qty });
  await audit(tx, ctx, "stock.damage", "batch", b.batch_id, null, { qty: input.qty, reason: input.reason });
  await notify(tx, { tenantId: ctx.tenantId, branchId: ctx.branchId, type: "stock.changed", id: b.medicine_id });
}

/** Return expired/damaged stock to the distributor: debit note + lower balance. */
export async function returnToSupplier(tx: Tx, ctx: Ctx, input: z.infer<typeof SupplierReturnInput>) {
  const b = await lockedBatch(tx, ctx, input.batchId);
  const doc = await formattedDocNo(tx, ctx, "DN");
  const noteId = uuidv7();
  await moveStock(tx, {
    tenantId: ctx.tenantId,
    branchId: ctx.branchId,
    batchId: b.batch_id,
    medicineId: b.medicine_id,
    expiryDate: b.expiry_date,
    type: "SUPPLIER_RETURN",
    bucket: input.fromBucket,
    delta: -input.qty,
    unitCost: b.unit_cost,
    refType: "debit_note",
    refId: noteId,
    reason: input.reason,
    userId: ctx.userId,
  });
  await tx.insert(s.debitNotes).values({
    id: noteId,
    tenantId: ctx.tenantId,
    branchId: ctx.branchId,
    supplierId: input.supplierId,
    noteNo: doc.text,
    noteDate: today(),
    batchId: b.batch_id,
    qty: input.qty,
    amount: m2(input.amount),
    reason: input.reason,
    createdBy: ctx.userId,
  });
  await tx.execute(sql`UPDATE suppliers SET balance = balance - ${m2(input.amount)} WHERE id = ${input.supplierId} AND tenant_id = ${ctx.tenantId}`);
  await audit(tx, ctx, "stock.supplier_return", "debit_note", noteId, null, { ...input });
  await notify(tx, { tenantId: ctx.tenantId, branchId: ctx.branchId, type: "stock.changed", id: b.medicine_id });
  return { noteNo: doc.text };
}

/** Nightly: moves expired quantity from sellable to blocked. Sales are already blocked by the date check. */
export async function expirySweep(tx: Tx, onDate = today()) {
  const expired = await rows<{ id: string; tenant_id: string; branch_id: string; batch_id: string; medicine_id: string; expiry_date: string; qty_sellable: number; unit_cost: string }>(
    tx,
    sql`SELECT s.id, s.tenant_id, s.branch_id, s.batch_id, s.medicine_id, s.expiry_date, s.qty_sellable, b.unit_cost
        FROM stock s JOIN batches b ON b.id = s.batch_id
        WHERE s.expiry_date < ${onDate} AND s.qty_sellable > 0
        FOR UPDATE OF s`,
  );
  const touched = new Set<string>();
  for (const r of expired) {
    const base = { tenantId: r.tenant_id, branchId: r.branch_id, batchId: r.batch_id, medicineId: r.medicine_id, expiryDate: r.expiry_date, unitCost: r.unit_cost, reason: "Expired" };
    await moveStock(tx, { ...base, type: "EXPIRE", bucket: "SELLABLE", delta: -r.qty_sellable });
    await moveStock(tx, { ...base, type: "EXPIRE", bucket: "BLOCKED", delta: r.qty_sellable });
    touched.add(`${r.tenant_id}|${r.branch_id}`);
  }
  for (const k of touched) {
    const [tenantId, branchId] = k.split("|");
    await notify(tx, { tenantId, branchId, type: "stock.changed", id: null });
  }
  return { batches: expired.length };
}

/** Stock balances must equal the sum of stock_moves. Returns mismatches. */
export async function reconcileStock(tx: Tx) {
  return rows<{ tenant_id: string; branch_id: string; batch_id: string; qty_sellable: number; moves_sellable: number; qty_blocked: number; moves_blocked: number }>(
    tx,
    sql`SELECT s.tenant_id, s.branch_id, s.batch_id, s.qty_sellable, s.qty_blocked,
               coalesce(m.sellable, 0)::int AS moves_sellable, coalesce(m.blocked, 0)::int AS moves_blocked
        FROM stock s
        LEFT JOIN (
          SELECT branch_id, batch_id,
                 sum(qty_delta) FILTER (WHERE bucket = 'SELLABLE') AS sellable,
                 sum(qty_delta) FILTER (WHERE bucket = 'BLOCKED') AS blocked
          FROM stock_moves GROUP BY branch_id, batch_id
        ) m ON m.branch_id = s.branch_id AND m.batch_id = s.batch_id
        WHERE s.qty_sellable <> coalesce(m.sellable, 0) OR s.qty_blocked <> coalesce(m.blocked, 0)`,
  );
}

export async function stockValue(tx: Tx, ctx: { tenantId: string; branchId: string }) {
  const r = await one<{ value: string; units: number }>(
    tx,
    sql`SELECT coalesce(sum(s.qty_sellable * b.unit_cost), 0) AS value, coalesce(sum(s.qty_sellable), 0)::int AS units
        FROM stock s JOIN batches b ON b.id = s.batch_id
        WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} AND s.expiry_date >= ${today()}`,
  );
  return { value: round2(D(r?.value)).toFixed(2), units: r?.units ?? 0 };
}

export { m4 };
