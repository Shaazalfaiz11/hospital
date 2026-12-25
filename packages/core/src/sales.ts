import { D, calcBillTotals, calcSaleLine, m2, m4, mrpPerUnit, round2, splitInclusiveGst, sum, type SaleLineResult } from "@medstore/calc";
import type { SaleInput } from "@medstore/contracts";
import type { z } from "zod";
import type { ReturnSaleInput } from "@medstore/contracts";
import { notify, one, rows, s, sql, type Tx } from "@medstore/db";
import { AppError, assert, audit, formattedDocNo, getSettings, nextDocNo, today, uuidv7, verifyPin, type Ctx } from "./common";
import { moveStock } from "./stock";

interface MedRow {
  id: string;
  name: string;
  strength: string | null;
  schedule: "NONE" | "H" | "H1" | "X";
  units_per_pack: number;
  loose_allowed: boolean;
  gst_rate: string;
}

interface LockedStock {
  id: string;
  batch_id: string;
  qty_sellable: number;
  expiry_date: string;
  mrp_per_pack: string;
  unit_cost: string;
  batch_no: string;
}

interface Pick {
  med: MedRow;
  stock: LockedStock;
  qty: number;
  discountPct: number;
  calc: SaleLineResult;
}

export interface FinalizeResult {
  saleId: string;
  billNo: string;
  net: string;
  existing: boolean;
}

async function upsertCustomer(tx: Tx, tenantId: string, c: SaleInput["customer"]) {
  if (!c) return null;
  if (c.id) return c.id;
  const mobile = c.mobile?.replace(/\D/g, "").slice(-10);
  if (!mobile || mobile.length !== 10) return null;
  const r = await one<{ id: string }>(
    tx,
    sql`INSERT INTO customers (id, tenant_id, name, mobile, address) VALUES (${uuidv7()}, ${tenantId}, ${c.name ?? null}, ${mobile}, ${c.address ?? null})
        ON CONFLICT (tenant_id, mobile) DO UPDATE SET name = coalesce(excluded.name, customers.name), address = coalesce(excluded.address, customers.address)
        RETURNING id`,
  );
  return r!.id;
}

async function rememberDoctor(tx: Tx, tenantId: string, d: SaleInput["doctor"]) {
  if (!d?.name || d.id) return;
  const existing = await one(tx, sql`SELECT id FROM doctors WHERE tenant_id = ${tenantId} AND lower(name) = lower(${d.name}) AND coalesce(lower(address), '') = coalesce(lower(${d.address ?? null}), '')`);
  if (!existing) await tx.insert(s.doctors).values({ tenantId, name: d.name, address: d.address ?? null, regNo: d.regNo ?? null });
}

/**
 * Saves a bill in one transaction: stock reduction, payments, H1 entries and the
 * bill number either all commit or none do. Counter and online orders both use it.
 */
export async function finalizeSale(tx: Tx, ctx: Ctx, input: SaleInput): Promise<FinalizeResult> {
  // 1. Idempotency: same key returns the same bill (double-click / network retry).
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${ctx.tenantId + ":" + input.idempotencyKey}, 0))`);
  const existing = await one<{ id: string; bill_no: string; net: string }>(
    tx,
    sql`SELECT id, bill_no, net FROM sales WHERE tenant_id = ${ctx.tenantId} AND idempotency_key = ${input.idempotencyKey}`,
  );
  if (existing) return { saleId: existing.id, billNo: existing.bill_no, net: existing.net, existing: true };

  const settings = await getSettings(tx, ctx.tenantId);
  const date = today();
  const medIds = [...new Set(input.lines.map((l) => l.medicineId))];
  const meds = new Map(
    (
      await rows<MedRow>(
        tx,
        sql`SELECT id, name, strength, schedule, units_per_pack, loose_allowed, gst_rate FROM medicines
            WHERE tenant_id = ${ctx.tenantId} AND id IN ${medIds}`,
      )
    ).map((m) => [m.id, m]),
  );

  // Discount limits: staff limit from membership/settings, manager PIN above it.
  const maxDiscount =
    ctx.role === "OWNER" ? 100 : ctx.role === "MANAGER" ? Number(settings.managerMaxDiscountPct) : Number(ctx.maxDiscountPct ?? settings.staffMaxDiscountPct);
  const overDiscount = input.lines.some((l) => l.discountPct > maxDiscount);
  if (overDiscount) {
    const approver = await verifyPin(tx, ctx.tenantId, input.overridePin, ["OWNER", "MANAGER"]);
    assert(approver, input.overridePin ? "PIN_INVALID" : "PIN_REQUIRED", `Discount above ${maxDiscount}% needs a manager PIN`, 403, { maxDiscount });
    await audit(tx, ctx, "sale.discount_override", null, null, null, { approvedBy: approver.userId, maxDiscount });
  }

  // Prescription rules.
  const scheduled = input.lines.map((l) => meds.get(l.medicineId)).filter((m) => m && m.schedule !== "NONE") as MedRow[];
  const needsH1 = scheduled.some((m) => m.schedule === "H1" || m.schedule === "X");
  let pharmacist: { userId: string; name: string } | null = null;
  if (needsH1) {
    assert(input.channel === "POS", "RX_REQUIRED", "Schedule H1/X medicines are sold only at the counter", 400);
    assert(
      input.customer?.name && input.doctor?.name && input.doctor?.address,
      "H1_DETAILS_REQUIRED",
      "Schedule H1 needs patient name, doctor name and doctor address",
      400,
    );
    pharmacist = await verifyPin(tx, ctx.tenantId, input.pharmacistPin, ["PHARMACIST", "OWNER"]);
    assert(pharmacist, input.pharmacistPin ? "PIN_INVALID" : "PIN_REQUIRED", "A pharmacist must confirm Schedule H1 sales with their PIN", 403);
  } else if (scheduled.length > 0) {
    assert(
      input.prescriptionId || input.doctor?.name,
      "RX_REQUIRED",
      "Schedule H medicines need the prescription recorded (doctor name or uploaded prescription)",
      400,
    );
  }

  // 2–4. Lock candidate batches in FEFO order and allocate.
  const picks: Pick[] = [];
  const taken = new Map<string, number>(); // stock row id -> qty already allocated in this bill
  for (const line of input.lines) {
    const med = meds.get(line.medicineId);
    if (!med) throw new AppError("NOT_FOUND", "Medicine not found", 404, { medicineId: line.medicineId });
    if (!med.loose_allowed && line.qty % med.units_per_pack !== 0) {
      throw new AppError("VALIDATION", `${med.name} is sold only in full ${med.units_per_pack}-unit packs`, 400);
    }
    const stockRows = await rows<LockedStock>(
      tx,
      sql`SELECT s.id, s.batch_id, s.qty_sellable, b.expiry_date, b.mrp_per_pack, b.unit_cost, b.batch_no
          FROM stock s JOIN batches b ON b.id = s.batch_id
          WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId}
            AND s.medicine_id = ${line.medicineId} AND s.qty_sellable > 0
            AND b.expiry_date >= ${date}
            ${line.batchId ? sql`AND s.batch_id = ${line.batchId}` : sql``}
          ORDER BY b.expiry_date, b.created_at, b.id
          FOR UPDATE OF s`,
    );
    let left = line.qty;
    for (const st of stockRows) {
      if (left <= 0) break;
      const avail = st.qty_sellable - (taken.get(st.id) ?? 0);
      if (avail <= 0) continue;
      const qty = Math.min(left, avail);
      taken.set(st.id, (taken.get(st.id) ?? 0) + qty);
      left -= qty;
      const mpu = mrpPerUnit(st.mrp_per_pack, med.units_per_pack);
      if (line.unitPrice != null && D(line.unitPrice).gt(mpu)) {
        throw new AppError("PRICE_ABOVE_MRP", `${med.name}: price cannot be above MRP (₹${mpu.toFixed(2)} per unit)`, 400);
      }
      const calc = calcSaleLine({
        qty,
        mrpPerPack: st.mrp_per_pack,
        unitsPerPack: med.units_per_pack,
        discountPct: line.discountPct,
        gstRate: med.gst_rate,
        unitPrice: line.unitPrice ?? null,
      });
      picks.push({ med, stock: st, qty, discountPct: line.discountPct, calc });
    }
    if (left > 0) {
      const available = line.qty - left;
      throw new AppError("INSUFFICIENT_STOCK", `${med.name}: only ${available} units available${line.batchId ? " in this batch" : ""}`, 409, {
        medicineId: med.id,
        name: med.name,
        requested: line.qty,
        available,
      });
    }
  }

  const totals = calcBillTotals(
    picks.map((p) => p.calc),
    settings.roundOff,
  );

  // Payments must add up to the bill (online orders are paid at pickup/delivery).
  let payments = input.payments;
  if (input.channel === "POS") {
    if (payments.length === 0) payments = [{ mode: "CASH", amount: totals.net.toFixed(2) }];
    const paid = sum(payments.map((p) => p.amount));
    assert(paid.equals(totals.net), "VALIDATION", `Payments (₹${paid.toFixed(2)}) must equal the bill total (₹${totals.net.toFixed(2)})`, 400);
  } else {
    payments = [];
  }

  const customerId = await upsertCustomer(tx, ctx.tenantId, input.customer);
  const credit = sum(payments.filter((p) => p.mode === "CREDIT").map((p) => p.amount));
  if (credit.gt(0)) {
    assert(customerId, "VALIDATION", "Credit (khata) sales need the customer's mobile number", 400);
    await tx.execute(sql`UPDATE customers SET credit_balance = credit_balance + ${m2(credit)} WHERE id = ${customerId}`);
  }
  await rememberDoctor(tx, ctx.tenantId, input.doctor);

  // 8. Bill number (row-locked sequence, never reused).
  const doc = await formattedDocNo(tx, ctx, "BILL", date);
  const saleId = uuidv7();
  const cogs = round2(sum(picks.map((p) => D(p.stock.unit_cost).times(p.qty))));

  await tx.insert(s.sales).values({
    id: saleId,
    tenantId: ctx.tenantId,
    branchId: ctx.branchId,
    billNo: doc.text,
    billDate: date,
    fy: doc.fy,
    channel: input.channel,
    customerId,
    customerName: input.customer?.name ?? null,
    customerMobile: input.customer?.mobile ?? null,
    doctorName: input.doctor?.name ?? null,
    doctorAddress: input.doctor?.address ?? null,
    prescriptionId: input.prescriptionId ?? null,
    onlineOrderId: input.onlineOrderId ?? null,
    gross: m2(totals.gross),
    discount: m2(totals.discount),
    taxable: m2(totals.taxable),
    gst: m2(totals.gst),
    cgst: m2(totals.cgst),
    sgst: m2(totals.sgst),
    roundOff: m2(totals.roundOff),
    net: m2(totals.net),
    cogs: m2(cogs),
    idempotencyKey: input.idempotencyKey,
    createdBy: ctx.userId,
  });

  // 5–6, 9. Reduce stock, append moves, insert items with the unit-cost snapshot.
  for (const p of picks) {
    const itemId = uuidv7();
    await tx.insert(s.saleItems).values({
      id: itemId,
      tenantId: ctx.tenantId,
      saleId,
      medicineId: p.med.id,
      batchId: p.stock.batch_id,
      qty: p.qty,
      mrpPerUnit: m4(p.calc.mrpPerUnit),
      unitPrice: m4(p.calc.unitPrice),
      discountPct: String(p.discountPct),
      grossAmount: m2(p.calc.gross),
      discountAmount: m2(p.calc.discount),
      taxableAmount: m2(p.calc.taxable),
      gstRate: p.med.gst_rate,
      gstAmount: m2(p.calc.gst),
      netAmount: m2(p.calc.net),
      unitCost: m4(p.stock.unit_cost),
    });
    await moveStock(tx, {
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      batchId: p.stock.batch_id,
      medicineId: p.med.id,
      expiryDate: p.stock.expiry_date,
      type: "SALE",
      bucket: "SELLABLE",
      delta: -p.qty,
      unitCost: p.stock.unit_cost,
      refType: "sale",
      refId: saleId,
      userId: ctx.userId,
    });
    // 7. H1 register entry in the same transaction (append-only table).
    if ((p.med.schedule === "H1" || p.med.schedule === "X") && pharmacist) {
      const serial = await nextDocNo(tx, ctx.tenantId, ctx.branchId, "H1", "ALL");
      await tx.insert(s.h1Register).values({
        tenantId: ctx.tenantId,
        branchId: ctx.branchId,
        serial,
        entryDate: date,
        patientName: input.customer!.name!,
        patientAddress: input.customer?.address ?? null,
        doctorName: input.doctor!.name!,
        doctorAddress: input.doctor!.address!,
        medicineId: p.med.id,
        medicineName: [p.med.name, p.med.strength].filter(Boolean).join(" "),
        batchNo: p.stock.batch_no,
        qty: p.qty,
        pharmacistUserId: pharmacist.userId,
        pharmacistName: pharmacist.name,
        saleId,
        saleItemId: itemId,
        billNo: doc.text,
      });
    }
  }

  for (const pay of payments) {
    await tx.insert(s.salePayments).values({ tenantId: ctx.tenantId, saleId, mode: pay.mode, amount: m2(pay.amount) });
  }

  // 10. Delivered to listeners only if this transaction commits.
  await notify(tx, { tenantId: ctx.tenantId, branchId: ctx.branchId, type: "stock.changed", id: null, data: { medicineIds: medIds } });
  await notify(tx, { tenantId: ctx.tenantId, branchId: ctx.branchId, type: "sale.created", id: saleId });

  return { saleId, billNo: doc.text, net: m2(totals.net), existing: false };
}

/** Same-day cancellation: stock goes back to the same batches. Bill numbers are never reused. */
export async function cancelSale(tx: Tx, ctx: Ctx, saleId: string, reason: string, overridePin?: string | null) {
  const sale = await one<{ id: string; status: string; bill_date: string; branch_id: string; customer_id: string | null; bill_no: string }>(
    tx,
    sql`SELECT id, status, bill_date, branch_id, customer_id, bill_no FROM sales WHERE tenant_id = ${ctx.tenantId} AND id = ${saleId} FOR UPDATE`,
  );
  assert(sale, "NOT_FOUND", "Bill not found", 404);
  assert(sale.status === "FINAL", "INVALID_STATE", "Bill is already cancelled", 409);
  assert(sale.bill_date === today(), "INVALID_STATE", "Only today's bills can be cancelled. Use a return instead.", 409);
  let approvedBy = ctx.userId;
  if (ctx.role !== "OWNER" && ctx.role !== "MANAGER") {
    const approver = await verifyPin(tx, ctx.tenantId, overridePin, ["OWNER", "MANAGER"]);
    assert(approver, overridePin ? "PIN_INVALID" : "PIN_REQUIRED", "Cancelling a bill needs a manager PIN", 403);
    approvedBy = approver.userId;
  }
  const items = await rows<{ id: string; batch_id: string; medicine_id: string; qty: number; returned_qty: number; unit_cost: string; expiry_date: string }>(
    tx,
    sql`SELECT si.id, si.batch_id, si.medicine_id, si.qty, si.returned_qty, si.unit_cost, b.expiry_date
        FROM sale_items si JOIN batches b ON b.id = si.batch_id WHERE si.sale_id = ${saleId}`,
  );
  assert(items.every((i) => i.returned_qty === 0), "INVALID_STATE", "This bill has returns; use a return for the rest", 409);
  for (const it of items) {
    await moveStock(tx, {
      tenantId: ctx.tenantId,
      branchId: sale.branch_id,
      batchId: it.batch_id,
      medicineId: it.medicine_id,
      expiryDate: it.expiry_date,
      type: "SALE_CANCEL",
      bucket: "SELLABLE",
      delta: it.qty,
      unitCost: it.unit_cost,
      refType: "sale",
      refId: saleId,
      reason,
      userId: ctx.userId,
    });
  }
  const credit = await one<{ amt: string }>(tx, sql`SELECT coalesce(sum(amount), 0) AS amt FROM sale_payments WHERE sale_id = ${saleId} AND mode = 'CREDIT'`);
  if (sale.customer_id && D(credit?.amt).gt(0)) {
    await tx.execute(sql`UPDATE customers SET credit_balance = credit_balance - ${credit!.amt} WHERE id = ${sale.customer_id}`);
  }
  await tx.execute(
    sql`UPDATE sales SET status = 'CANCELLED', cancelled_at = now(), cancel_reason = ${reason}, cancelled_by = ${ctx.userId} WHERE id = ${saleId}`,
  );
  await audit(tx, ctx, "sale.cancel", "sale", saleId, { status: "FINAL" }, { status: "CANCELLED", reason, approvedBy });
  await notify(tx, { tenantId: ctx.tenantId, branchId: sale.branch_id, type: "stock.changed", id: null });
  return { billNo: sale.bill_no };
}

/** Partial or full return. Value is pro-rata of the line; expired returns go to blocked stock. */
export async function returnSale(tx: Tx, ctx: Ctx, saleId: string, input: z.infer<typeof ReturnSaleInput>) {
  const sale = await one<{ id: string; status: string; branch_id: string; customer_id: string | null }>(
    tx,
    sql`SELECT id, status, branch_id, customer_id FROM sales WHERE tenant_id = ${ctx.tenantId} AND id = ${saleId} FOR UPDATE`,
  );
  assert(sale, "NOT_FOUND", "Bill not found", 404);
  assert(sale.status === "FINAL", "INVALID_STATE", "Cancelled bills cannot be returned", 409);
  const date = today();
  const doc = await formattedDocNo(tx, { tenantId: ctx.tenantId, branchId: sale.branch_id }, "RET", date);
  const returnId = uuidv7();
  let taxable = D(0);
  let gst = D(0);
  let net = D(0);
  let cogs = D(0);
  const itemRows: (typeof s.saleReturnItems.$inferInsert)[] = [];
  for (const l of input.lines) {
    const it = await one<{ id: string; batch_id: string; medicine_id: string; qty: number; returned_qty: number; net_amount: string; gst_rate: string; unit_cost: string; expiry_date: string }>(
      tx,
      sql`SELECT si.id, si.batch_id, si.medicine_id, si.qty, si.returned_qty, si.net_amount, si.gst_rate, si.unit_cost, b.expiry_date
          FROM sale_items si JOIN batches b ON b.id = si.batch_id
          WHERE si.id = ${l.saleItemId} AND si.sale_id = ${saleId} FOR UPDATE OF si`,
    );
    assert(it, "NOT_FOUND", "Bill line not found", 404);
    assert(l.qty <= it.qty - it.returned_qty, "VALIDATION", `Only ${it.qty - it.returned_qty} units left to return on this line`, 400);
    const lineNet = round2(D(it.net_amount).times(l.qty).dividedBy(it.qty));
    const g = splitInclusiveGst(lineNet, it.gst_rate);
    taxable = taxable.plus(g.taxable);
    gst = gst.plus(g.gst);
    net = net.plus(lineNet);
    cogs = cogs.plus(D(it.unit_cost).times(l.qty));
    await tx.execute(sql`UPDATE sale_items SET returned_qty = returned_qty + ${l.qty} WHERE id = ${it.id}`);
    await moveStock(tx, {
      tenantId: ctx.tenantId,
      branchId: sale.branch_id,
      batchId: it.batch_id,
      medicineId: it.medicine_id,
      expiryDate: it.expiry_date,
      type: "SALE_RETURN",
      bucket: it.expiry_date >= date ? "SELLABLE" : "BLOCKED",
      delta: l.qty,
      unitCost: it.unit_cost,
      refType: "sale_return",
      refId: returnId,
      reason: input.reason,
      userId: ctx.userId,
    });
    itemRows.push({
      tenantId: ctx.tenantId,
      returnId,
      saleItemId: it.id,
      batchId: it.batch_id,
      qty: l.qty,
      taxableAmount: m2(g.taxable),
      gstRate: it.gst_rate,
      gstAmount: m2(g.gst),
      netAmount: m2(lineNet),
      unitCost: it.unit_cost,
    });
  }
  await tx.insert(s.saleReturns).values({
    id: returnId,
    tenantId: ctx.tenantId,
    branchId: sale.branch_id,
    saleId,
    returnNo: doc.text,
    returnDate: date,
    reason: input.reason,
    refundMode: input.refundMode,
    taxable: m2(taxable),
    gst: m2(gst),
    net: m2(net),
    cogs: m2(cogs),
    createdBy: ctx.userId,
  });
  await tx.insert(s.saleReturnItems).values(itemRows);
  if (input.refundMode === "CREDIT" && sale.customer_id) {
    await tx.execute(sql`UPDATE customers SET credit_balance = credit_balance - ${m2(net)} WHERE id = ${sale.customer_id}`);
  }
  await audit(tx, ctx, "sale.return", "sale", saleId, null, { returnNo: doc.text, net: m2(net), reason: input.reason });
  await notify(tx, { tenantId: ctx.tenantId, branchId: sale.branch_id, type: "stock.changed", id: null });
  return { returnId, returnNo: doc.text, net: m2(net) };
}
