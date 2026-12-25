import { D, calcPurchaseLine, expiryToDate, financialYear, m2, m4, normaliseItemName, round2, sum, weightedAvgCost } from "@medstore/calc";
import type { PurchaseInput } from "@medstore/contracts";
import { notify, one, rows, s, sql, type Tx } from "@medstore/db";
import { AppError, assert, audit, today, uuidv7, type Ctx } from "./common";
import { moveStock } from "./stock";

/**
 * Creates a FINAL purchase: batches, stock, stock moves and supplier balance in
 * one transaction. Typed and scanned purchases both come through here.
 */
export async function finalizePurchase(tx: Tx, ctx: Ctx, input: PurchaseInput) {
  const fy = financialYear(input.billDate);
  const dup = await one(
    tx,
    sql`SELECT id FROM purchases WHERE tenant_id = ${ctx.tenantId} AND supplier_id = ${input.supplierId}
        AND lower(supplier_bill_no) = lower(${input.supplierBillNo}) AND fy = ${fy} AND status <> 'VOID'`,
  );
  assert(!dup, "DUPLICATE_BILL", `Bill ${input.supplierBillNo} from this distributor is already entered`, 409);
  const supplier = await one(tx, sql`SELECT id FROM suppliers WHERE tenant_id = ${ctx.tenantId} AND id = ${input.supplierId} FOR UPDATE`);
  assert(supplier, "NOT_FOUND", "Distributor not found", 404);

  const date = today();
  const purchaseId = uuidv7();
  const medIds = [...new Set(input.lines.map((l) => l.medicineId))];
  const meds = new Map(
    (await rows<{ id: string; units_per_pack: number; name: string }>(tx, sql`SELECT id, units_per_pack, name FROM medicines WHERE tenant_id = ${ctx.tenantId} AND id IN ${medIds}`)).map(
      (m) => [m.id, m],
    ),
  );

  const items: (typeof s.purchaseItems.$inferInsert)[] = [];
  const totals: { taxable: string; gst: string; total: string }[] = [];
  for (const [i, line] of input.lines.entries()) {
    const med = meds.get(line.medicineId);
    if (!med) throw new AppError("NOT_FOUND", `Line ${i + 1}: medicine not found`, 404);
    const expiryDate = expiryToDate(line.expiry);
    assert(expiryDate, "VALIDATION", `Line ${i + 1} (${med.name}): expiry "${line.expiry}" is not MM/YY`, 400);
    assert(expiryDate >= date, "EXPIRED_BATCH", `Line ${i + 1} (${med.name}): batch ${line.batchNo} is already expired`, 400);
    if (line.qtyPacks + line.freePacks === 0) continue;

    const c = calcPurchaseLine({
      qtyPacks: line.qtyPacks,
      freePacks: line.freePacks,
      ratePerPack: line.ratePerPack,
      discountPct: line.discountPct,
      gstRate: line.gstRate,
      unitsPerPack: med.units_per_pack,
    });

    // Batch: reuse if this medicine already has it; weighted-average the cost.
    const batchNo = line.batchNo.trim().toUpperCase();
    const existing = await one<{ id: string; unit_cost: string; held: number }>(
      tx,
      sql`SELECT b.id, b.unit_cost, coalesce((SELECT sum(qty_sellable + qty_blocked) FROM stock WHERE batch_id = b.id), 0)::int AS held
          FROM batches b WHERE b.tenant_id = ${ctx.tenantId} AND b.medicine_id = ${line.medicineId} AND upper(b.batch_no) = ${batchNo}
          FOR UPDATE`,
    );
    let batchId: string;
    let batchExpiry = expiryDate;
    if (existing) {
      batchId = existing.id;
      const cost = weightedAvgCost(existing.held, existing.unit_cost, c.units, c.unitCost);
      const r = await one<{ expiry_date: string }>(
        tx,
        sql`UPDATE batches SET unit_cost = ${m4(cost)}, mrp_per_pack = ${m2(line.mrpPerPack)} WHERE id = ${batchId} RETURNING expiry_date`,
      );
      batchExpiry = r!.expiry_date;
    } else {
      batchId = uuidv7();
      await tx.insert(s.batches).values({
        id: batchId,
        tenantId: ctx.tenantId,
        medicineId: line.medicineId,
        batchNo,
        expiryDate,
        mrpPerPack: m2(line.mrpPerPack),
        unitCost: m4(c.unitCost),
      });
    }

    await moveStock(tx, {
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      batchId,
      medicineId: line.medicineId,
      expiryDate: batchExpiry,
      type: "PURCHASE",
      bucket: "SELLABLE",
      delta: c.units,
      unitCost: m4(c.unitCost),
      refType: "purchase",
      refId: purchaseId,
      userId: ctx.userId,
    });

    items.push({
      tenantId: ctx.tenantId,
      purchaseId,
      medicineId: line.medicineId,
      batchId,
      batchNo,
      expiryDate: batchExpiry,
      mrpPerPack: m2(line.mrpPerPack),
      ratePerPack: m4(line.ratePerPack),
      qtyPacks: line.qtyPacks,
      freePacks: line.freePacks,
      discountPct: String(line.discountPct),
      gstRate: m2(line.gstRate),
      taxable: m2(c.taxable),
      gst: m2(c.gst),
      total: m2(c.total),
      units: c.units,
      unitCost: m4(c.unitCost),
      supplierItemName: line.supplierItemName ?? null,
    });
    totals.push({ taxable: m2(c.taxable), gst: m2(c.gst), total: m2(c.total) });

    // Matching memory for bill scanning: distributor's item name -> our medicine.
    if (line.supplierItemName) {
      await tx.execute(
        sql`INSERT INTO supplier_item_map (id, tenant_id, supplier_id, supplier_item_name, medicine_id, units_per_pack_hint)
            VALUES (${uuidv7()}, ${ctx.tenantId}, ${input.supplierId}, ${normaliseItemName(line.supplierItemName)}, ${line.medicineId}, ${med.units_per_pack})
            ON CONFLICT (tenant_id, supplier_id, supplier_item_name) DO UPDATE SET medicine_id = excluded.medicine_id`,
      );
    }
  }
  assert(items.length > 0, "VALIDATION", "Add at least one line with a quantity", 400);

  const taxable = sum(totals.map((t) => t.taxable));
  const gst = sum(totals.map((t) => t.gst));
  const net = round2(sum(totals.map((t) => t.total)));

  await tx.insert(s.purchases).values({
    id: purchaseId,
    tenantId: ctx.tenantId,
    branchId: ctx.branchId,
    supplierId: input.supplierId,
    supplierBillNo: input.supplierBillNo.trim(),
    billDate: input.billDate,
    fy,
    status: "FINAL",
    source: input.source,
    scanId: input.scanId ?? null,
    distributorOrderId: input.distributorOrderId ?? null,
    taxable: m2(taxable),
    gst: m2(gst),
    net: m2(net),
    createdBy: ctx.userId,
  });
  await tx.insert(s.purchaseItems).values(items);
  await tx.execute(sql`UPDATE suppliers SET balance = balance + ${m2(net)} WHERE id = ${input.supplierId}`);

  // Close the pending WhatsApp order for this distributor, recording what arrived.
  const order = await one<{ id: string }>(
    tx,
    input.distributorOrderId
      ? sql`SELECT id FROM distributor_orders WHERE tenant_id = ${ctx.tenantId} AND id = ${input.distributorOrderId}`
      : sql`SELECT id FROM distributor_orders WHERE tenant_id = ${ctx.tenantId} AND branch_id = ${ctx.branchId}
              AND supplier_id = ${input.supplierId} AND status = 'SENT' ORDER BY sent_at DESC LIMIT 1`,
  );
  if (order) {
    await tx.execute(
      sql`UPDATE distributor_order_items doi SET received_packs = coalesce((
            SELECT sum(pi.qty_packs + pi.free_packs) FROM purchase_items pi
            WHERE pi.purchase_id = ${purchaseId} AND pi.medicine_id = doi.medicine_id), 0)
          WHERE doi.order_id = ${order.id}`,
    );
    await tx.execute(sql`UPDATE distributor_orders SET status = 'RECEIVED', received_purchase_id = ${purchaseId} WHERE id = ${order.id}`);
    await tx.execute(sql`UPDATE purchases SET distributor_order_id = ${order.id} WHERE id = ${purchaseId}`);
  }

  await audit(tx, ctx, "purchase.finalize", "purchase", purchaseId, null, { billNo: input.supplierBillNo, net: m2(net), source: input.source });
  await notify(tx, { tenantId: ctx.tenantId, branchId: ctx.branchId, type: "stock.changed", id: null, data: { medicineIds: medIds } });
  return { purchaseId, net: m2(net), distributorOrderId: order?.id ?? null };
}

export { D };
