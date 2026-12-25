import { D, m2, m4, round2, sum } from "@medstore/calc";
import type { z } from "zod";
import type { PlaceOrderInput } from "@medstore/contracts";
import { notify, one, rows, s, sql, type Tx } from "@medstore/db";
import { AppError, assert, audit, formattedDocNo, getSettings, today, uuidv7, type Ctx } from "./common";
import { otpCode } from "./crypto";
import { cancelSale, finalizeSale, returnSale } from "./sales";
import { publicStock } from "./storefront";

export type OrderStatus = (typeof s.orderStatusEnum.enumValues)[number];

/** Customer places an order from the storefront. Stock is checked, not reserved. */
export async function placeOrder(
  tx: Tx,
  p: { tenantId: string; branchId: string; customerId: string; input: z.infer<typeof PlaceOrderInput> },
) {
  const settings = await getSettings(tx, p.tenantId);
  assert(settings.onlineOrdersEnabled, "INVALID_STATE", "This pharmacy is not taking online orders right now", 409);
  const { input } = p;
  if (input.fulfilment === "DELIVERY") {
    assert(input.address && input.pincode, "VALIDATION", "Address and PIN code are needed for delivery", 400);
    assert(settings.deliveryPincodes.includes(input.pincode!), "VALIDATION", `Sorry, we do not deliver to ${input.pincode}. Choose store pickup.`, 400);
  }
  const ids = [...new Set(input.items.map((i) => i.medicineId))];
  const live = new Map((await publicStock(tx, { tenantId: p.tenantId, branchId: p.branchId, ids, fewLeftPacks: settings.fewLeftPacks, limit: 100 })).map((i) => [i.id, i]));
  let needsRx = false;
  const lines: { medicineId: string; qty: number; mrpPerUnit: string }[] = [];
  for (const it of input.items) {
    const m = live.get(it.medicineId);
    assert(m, "NOT_FOUND", "A medicine in your cart is no longer available", 404);
    assert(m.schedule !== "H1" && m.schedule !== "X", "RX_REQUIRED", `${m.name} can only be bought at the store`, 400);
    assert(m.orderable && it.qty <= m.maxUnits, "INSUFFICIENT_STOCK", `${m.name}: only ${m.maxUnits} available`, 409, { medicineId: m.id, available: m.maxUnits });
    if (!m.looseAllowed) assert(it.qty % m.unitsPerPack === 0, "VALIDATION", `${m.name} is sold in full ${m.packLabel}s only`, 400);
    if (m.needsRx) needsRx = true;
    lines.push({ medicineId: m.id, qty: it.qty, mrpPerUnit: m.mrpPerUnit ?? "0" });
  }
  assert(!needsRx || input.prescriptionFileIds.length > 0, "RX_REQUIRED", "Please upload the prescription for prescription medicines", 400);

  let prescriptionId: string | null = null;
  const customer = await one<{ name: string | null; mobile: string }>(tx, sql`SELECT name, mobile FROM customers WHERE id = ${p.customerId}`);
  if (input.prescriptionFileIds.length) {
    prescriptionId = uuidv7();
    await tx.insert(s.prescriptions).values({
      id: prescriptionId,
      tenantId: p.tenantId,
      branchId: p.branchId,
      customerId: p.customerId,
      patientName: input.patientName || customer?.name || "Customer",
      patientMobile: customer?.mobile ?? null,
      source: "WEBSITE",
      status: "PENDING",
    });
    await tx.insert(s.prescriptionPages).values(
      input.prescriptionFileIds.map((fileId, i) => ({ tenantId: p.tenantId, prescriptionId: prescriptionId!, fileId, pageNo: i + 1 })),
    );
  }

  const doc = await formattedDocNo(tx, { tenantId: p.tenantId, branchId: p.branchId }, "ORD");
  const orderId = uuidv7();
  const estimate = round2(sum(lines.map((l) => D(l.mrpPerUnit).times(l.qty))));
  await tx.insert(s.onlineOrders).values({
    id: orderId,
    tenantId: p.tenantId,
    branchId: p.branchId,
    orderNo: doc.text.replace(/\//g, "-"),
    customerId: p.customerId,
    fulfilment: input.fulfilment,
    address: input.address ?? null,
    pincode: input.pincode ?? null,
    patientName: input.patientName ?? null,
    notes: input.notes ?? null,
    prescriptionId,
    needsRx,
    handoverOtp: otpCode(4),
    estimatedTotal: m2(estimate),
  });
  await tx.insert(s.orderItems).values(lines.map((l) => ({ tenantId: p.tenantId, orderId, medicineId: l.medicineId, qty: l.qty, mrpPerUnit: m4(l.mrpPerUnit) })));
  await notify(tx, { tenantId: p.tenantId, branchId: p.branchId, type: "order.new", id: orderId, data: { orderNo: doc.text, total: m2(estimate) } });
  return { orderId, orderNo: doc.text.replace(/\//g, "-") };
}

async function lockOrder(tx: Tx, tenantId: string, orderId: string) {
  const o = await one<{
    id: string;
    branch_id: string;
    status: OrderStatus;
    needs_rx: boolean;
    prescription_id: string | null;
    customer_id: string;
    sale_id: string | null;
    handover_otp: string | null;
    order_no: string;
    patient_name: string | null;
    address: string | null;
  }>(tx, sql`SELECT * FROM online_orders WHERE tenant_id = ${tenantId} AND id = ${orderId} FOR UPDATE`);
  assert(o, "NOT_FOUND", "Order not found", 404);
  return o;
}

async function setStatus(tx: Tx, tenantId: string, o: { id: string; branch_id: string }, status: OrderStatus, extra = sql``) {
  await tx.execute(sql`UPDATE online_orders SET status = ${status}, updated_at = now() ${extra} WHERE id = ${o.id}`);
  await notify(tx, { tenantId, branchId: o.branch_id, type: "order.updated", id: o.id, data: { status } });
}

/**
 * Accept = automatic bill. Calls the same finalizeSale() as the counter, so there
 * is one code path that reduces stock. Fails cleanly if anything sold out meanwhile.
 */
export async function acceptOrder(tx: Tx, ctx: Ctx, orderId: string) {
  const o = await lockOrder(tx, ctx.tenantId, orderId);
  assert(o.status === "NEW", "INVALID_STATE", `Order is already ${o.status.toLowerCase()}`, 409);
  assert(o.branch_id === ctx.branchId, "FORBIDDEN", "This order belongs to another branch", 403);
  if (o.needs_rx) {
    const rx = o.prescription_id ? await one<{ status: string }>(tx, sql`SELECT status FROM prescriptions WHERE id = ${o.prescription_id}`) : null;
    assert(rx?.status === "VERIFIED", "RX_REQUIRED", "A pharmacist must verify the prescription before accepting", 409);
  }
  const items = await rows<{ medicine_id: string; qty: number }>(tx, sql`SELECT medicine_id, qty FROM order_items WHERE order_id = ${orderId} AND qty > 0`);
  assert(items.length > 0, "VALIDATION", "Order has no items left", 400);
  const customer = await one<{ name: string | null; mobile: string; address: string | null }>(tx, sql`SELECT name, mobile, address FROM customers WHERE id = ${o.customer_id}`);
  const rx = o.prescription_id
    ? await one<{ doctor_name: string | null; doctor_address: string | null }>(tx, sql`SELECT doctor_name, doctor_address FROM prescriptions WHERE id = ${o.prescription_id}`)
    : null;
  const sale = await finalizeSale(tx, ctx, {
    idempotencyKey: `order:${orderId}`,
    channel: "ONLINE",
    customer: { id: o.customer_id, name: o.patient_name ?? customer?.name ?? null, mobile: customer?.mobile ?? null, address: o.address ?? customer?.address ?? null },
    doctor: rx?.doctor_name ? { name: rx.doctor_name, address: rx.doctor_address } : o.needs_rx ? { name: "As per uploaded prescription" } : undefined,
    prescriptionId: o.prescription_id,
    lines: items.map((i) => ({ medicineId: i.medicine_id, qty: i.qty, discountPct: 0 })),
    payments: [],
    onlineOrderId: orderId,
  });
  await setStatus(tx, ctx.tenantId, o, "ACCEPTED", sql`, sale_id = ${sale.saleId}, accepted_at = now()`);
  await audit(tx, ctx, "order.accept", "online_order", orderId, null, { billNo: sale.billNo });
  return { ...sale, mobile: customer?.mobile ?? null, orderNo: o.order_no };
}

export async function rejectOrder(tx: Tx, ctx: Ctx, orderId: string, reason: string) {
  const o = await lockOrder(tx, ctx.tenantId, orderId);
  assert(o.status === "NEW", "INVALID_STATE", "Only new orders can be rejected; cancel accepted orders instead", 409);
  await setStatus(tx, ctx.tenantId, o, "REJECTED", sql`, reject_reason = ${reason}`);
  await audit(tx, ctx, "order.reject", "online_order", orderId, null, { reason });
  return { orderNo: o.order_no };
}

/** Before accepting, staff can reduce or remove lines that sold out at the counter. */
export async function editOrderItem(tx: Tx, ctx: Ctx, orderId: string, medicineId: string, qty: number) {
  const o = await lockOrder(tx, ctx.tenantId, orderId);
  assert(o.status === "NEW", "INVALID_STATE", "Only new orders can be edited", 409);
  const before = await one<{ qty: number }>(tx, sql`SELECT qty FROM order_items WHERE order_id = ${orderId} AND medicine_id = ${medicineId}`);
  assert(before, "NOT_FOUND", "Item not in order", 404);
  assert(qty >= 0 && qty <= before.qty, "VALIDATION", "You can only reduce quantities", 400);
  await tx.execute(sql`UPDATE order_items SET qty = ${qty} WHERE order_id = ${orderId} AND medicine_id = ${medicineId}`);
  await tx.execute(
    sql`UPDATE online_orders SET estimated_total = (SELECT coalesce(sum(qty * mrp_per_unit), 0) FROM order_items WHERE order_id = ${orderId}),
        notes = concat_ws(E'\n', notes, ${`Store changed quantity of an item from ${before.qty} to ${qty}.`}), updated_at = now() WHERE id = ${orderId}`,
  );
  await audit(tx, ctx, "order.edit", "online_order", orderId, { medicineId, qty: before.qty }, { medicineId, qty });
  await notify(tx, { tenantId: ctx.tenantId, branchId: o.branch_id, type: "order.updated", id: orderId });
}

export async function advanceOrder(tx: Tx, ctx: Ctx, orderId: string, to: "READY" | "OUT_FOR_DELIVERY") {
  const o = await lockOrder(tx, ctx.tenantId, orderId);
  const allowed: Record<string, OrderStatus[]> = { READY: ["ACCEPTED"], OUT_FOR_DELIVERY: ["ACCEPTED", "READY"] };
  assert(allowed[to].includes(o.status), "INVALID_STATE", `Cannot move a ${o.status.toLowerCase()} order to ${to.toLowerCase()}`, 409);
  await setStatus(tx, ctx.tenantId, o, to, to === "READY" ? sql`, ready_at = now()` : sql``);
  return { orderNo: o.order_no };
}

/** Handover with the customer's 4-digit OTP; payment is recorded against the bill. */
export async function completeOrder(tx: Tx, ctx: Ctx, orderId: string, otp: string, mode: "CASH" | "UPI" | "CARD") {
  const o = await lockOrder(tx, ctx.tenantId, orderId);
  assert(["ACCEPTED", "READY", "OUT_FOR_DELIVERY"].includes(o.status), "INVALID_STATE", "Order is not ready for handover", 409);
  assert(o.handover_otp && otp === o.handover_otp, "PIN_INVALID", "Wrong handover OTP", 403);
  const sale = await one<{ net: string }>(tx, sql`SELECT net FROM sales WHERE id = ${o.sale_id}`);
  await tx.insert(s.salePayments).values({ tenantId: ctx.tenantId, saleId: o.sale_id!, mode, amount: sale!.net });
  await setStatus(tx, ctx.tenantId, o, "COMPLETED", sql`, completed_at = now(), payment_mode = ${mode}`);
  return { orderNo: o.order_no };
}

/** Cancel after accept: same-day cancels the bill; later, a return is created. Stock goes back to the same batches. */
export async function cancelOrder(tx: Tx, ctx: Ctx, orderId: string, reason: string, by: "STORE" | "CUSTOMER" | "SYSTEM") {
  const o = await lockOrder(tx, ctx.tenantId, orderId);
  assert(!["COMPLETED", "REJECTED", "CANCELLED"].includes(o.status), "INVALID_STATE", `Order is already ${o.status.toLowerCase()}`, 409);
  if (by === "CUSTOMER") assert(o.status === "NEW", "INVALID_STATE", "The store has already accepted this order. Please call the store.", 409);
  if (o.sale_id) {
    const sale = await one<{ bill_date: string; status: string }>(tx, sql`SELECT bill_date, status FROM sales WHERE id = ${o.sale_id}`);
    const sysCtx: Ctx = { ...ctx, branchId: o.branch_id, role: "OWNER" };
    if (sale?.status === "FINAL") {
      if (sale.bill_date === today()) {
        await cancelSale(tx, sysCtx, o.sale_id, `Online order cancelled: ${reason}`);
      } else {
        const items = await rows<{ id: string; qty: number; returned_qty: number }>(tx, sql`SELECT id, qty, returned_qty FROM sale_items WHERE sale_id = ${o.sale_id}`);
        const lines = items.filter((i) => i.qty > i.returned_qty).map((i) => ({ saleItemId: i.id, qty: i.qty - i.returned_qty }));
        if (lines.length) await returnSale(tx, sysCtx, o.sale_id, { reason: `Online order cancelled: ${reason}`, lines, refundMode: "CASH" });
      }
    }
  }
  await setStatus(tx, ctx.tenantId, o, "CANCELLED", sql`, reject_reason = ${reason}`);
  await audit(tx, ctx, "order.cancel", "online_order", orderId, { status: o.status }, { by, reason });
  return { orderNo: o.order_no };
}

/** Worker: cancel orders nobody accepted in time; release accepted orders never collected. */
export async function autoCancelOrders(tx: Tx) {
  const stale = await rows<{ id: string; tenant_id: string; branch_id: string; status: OrderStatus; mobile: string; order_no: string }>(
    tx,
    sql`SELECT o.id, o.tenant_id, o.branch_id, o.status, c.mobile, o.order_no
        FROM online_orders o JOIN settings st ON st.tenant_id = o.tenant_id JOIN customers c ON c.id = o.customer_id
        WHERE (o.status = 'NEW' AND o.created_at < now() - make_interval(mins => st.auto_cancel_minutes))
           OR (o.status IN ('ACCEPTED', 'READY') AND o.accepted_at < now() - make_interval(hours => st.uncollected_release_hours))`,
  );
  const done: { mobile: string; orderNo: string; status: OrderStatus }[] = [];
  for (const o of stale) {
    const owner = await one<{ user_id: string }>(tx, sql`SELECT user_id FROM memberships WHERE tenant_id = ${o.tenant_id} AND role = 'OWNER' LIMIT 1`);
    const ctx: Ctx = { tenantId: o.tenant_id, branchId: o.branch_id, userId: owner!.user_id, role: "OWNER" };
    try {
      await tx.execute(sql`SAVEPOINT auto_cancel`);
      await cancelOrder(tx, ctx, o.id, o.status === "NEW" ? "Not accepted in time" : "Not collected in time", "SYSTEM");
      await tx.execute(sql`RELEASE SAVEPOINT auto_cancel`);
      done.push({ mobile: o.mobile, orderNo: o.order_no, status: o.status });
    } catch (e) {
      await tx.execute(sql`ROLLBACK TO SAVEPOINT auto_cancel`);
      console.error("[auto-cancel] order", o.id, e);
    }
  }
  return done;
}

export function statusMessage(pharmacy: string, orderNo: string, status: string) {
  const words: Record<string, string> = {
    ACCEPTED: "has been accepted",
    READY: "is ready for pickup",
    OUT_FOR_DELIVERY: "is out for delivery",
    COMPLETED: "is completed. Thank you",
    REJECTED: "could not be accepted",
    CANCELLED: "has been cancelled",
  };
  return `${pharmacy}: your order ${orderNo} ${words[status] ?? status.toLowerCase()}.`;
}

export { AppError };
