"use server";
import { z } from "zod";
import { QUEUES, acceptOrder, advanceOrder, audit, cancelOrder, completeOrder, editOrderItem, enqueue, rejectOrder, statusMessage } from "@medstore/core";
import { one, sql, type Tx } from "@medstore/db";
import { staffAction } from "@/lib/actions";

const Id = z.string().uuid();

/** Looks up who to tell, inside the transaction; the SMS is queued after commit. */
async function recipient(tx: Tx, tenantId: string, orderId: string) {
  return one<{ mobile: string; tenant: string; order_no: string }>(
    tx,
    sql`SELECT c.mobile, t.name AS tenant, o.order_no FROM online_orders o JOIN customers c ON c.id = o.customer_id JOIN tenants t ON t.id = o.tenant_id
        WHERE o.tenant_id = ${tenantId} AND o.id = ${orderId}`,
  );
}

async function tell(r: { mobile: string; tenant: string; order_no: string } | undefined, status: string) {
  if (!r) return;
  await enqueue(QUEUES.sendSms, { mobile: r.mobile, kind: "STATUS", text: statusMessage(r.tenant, r.order_no, status) }).catch((e) =>
    console.error("[orders] SMS enqueue failed", e),
  );
}

export async function acceptOrderAction(orderId: string) {
  const res = await staffAction("orders.manage", async (ctx, tx) => {
    const sale = await acceptOrder(tx, ctx, Id.parse(orderId));
    return { ...sale, to: await recipient(tx, ctx.tenantId, orderId) };
  });
  if (res.ok) await tell(res.data.to, "ACCEPTED");
  return res;
}

export async function rejectOrderAction(orderId: string, reason: string) {
  const res = await staffAction("orders.manage", async (ctx, tx) => {
    await rejectOrder(tx, ctx, Id.parse(orderId), z.string().min(3).max(200).parse(reason));
    return { to: await recipient(tx, ctx.tenantId, orderId) };
  });
  if (res.ok) await tell(res.data.to, "REJECTED");
  return res;
}

export async function editOrderItemAction(orderId: string, medicineId: string, qty: number) {
  return staffAction("orders.manage", async (ctx, tx) => {
    await editOrderItem(tx, ctx, Id.parse(orderId), Id.parse(medicineId), z.number().int().min(0).parse(qty));
    return { ok: true };
  });
}

export async function advanceOrderAction(orderId: string, to: "READY" | "OUT_FOR_DELIVERY") {
  const res = await staffAction("orders.manage", async (ctx, tx) => {
    await advanceOrder(tx, ctx, Id.parse(orderId), z.enum(["READY", "OUT_FOR_DELIVERY"]).parse(to));
    return { to: await recipient(tx, ctx.tenantId, orderId) };
  });
  if (res.ok) await tell(res.data.to, to);
  return res;
}

export async function completeOrderAction(orderId: string, otp: string, mode: "CASH" | "UPI" | "CARD") {
  return staffAction("orders.manage", async (ctx, tx) => {
    await completeOrder(tx, ctx, Id.parse(orderId), z.string().regex(/^\d{4}$/, "Enter the 4-digit OTP").parse(otp), z.enum(["CASH", "UPI", "CARD"]).parse(mode));
    return { ok: true };
  });
}

export async function cancelOrderAction(orderId: string, reason: string) {
  const res = await staffAction("orders.manage", async (ctx, tx) => {
    await cancelOrder(tx, ctx, Id.parse(orderId), z.string().min(3).max(200).parse(reason), "STORE");
    return { to: await recipient(tx, ctx.tenantId, orderId) };
  });
  if (res.ok) await tell(res.data.to, "CANCELLED");
  return res;
}

/** Pharmacist decision on a prescription (counter or website). */
export async function reviewPrescription(prescriptionId: string, decision: "VERIFIED" | "REJECTED", doctor?: { name?: string; address?: string }) {
  return staffAction("prescriptions.verify", async (ctx, tx) => {
    const id = Id.parse(prescriptionId);
    await tx.execute(
      sql`UPDATE prescriptions SET status = ${z.enum(["VERIFIED", "REJECTED"]).parse(decision)}, verified_by = ${ctx.userId}, verified_at = now(),
            doctor_name = coalesce(${doctor?.name || null}, doctor_name), doctor_address = coalesce(${doctor?.address || null}, doctor_address)
          WHERE tenant_id = ${ctx.tenantId} AND id = ${id}`,
    );
    await audit(tx, ctx, `prescription.${decision.toLowerCase()}`, "prescription", id);
    return { ok: true };
  });
}
