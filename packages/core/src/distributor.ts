import { formatQty, suggestOrderPacks } from "@medstore/calc";
import type { z } from "zod";
import type { DistributorOrderInput } from "@medstore/contracts";
import { one, rows, s, sql, type Tx } from "@medstore/db";
import { assert, audit, formattedDocNo, today, type Ctx } from "./common";
import { siteUrl } from "./config";
import { randomToken } from "./crypto";

export interface Suggestion {
  medicineId: string;
  name: string;
  manufacturer: string | null;
  unitsPerPack: number;
  packLabel: string;
  stockUnits: number;
  minStock: number;
  suggestedPacks: number;
  supplierId: string | null;
  supplierName: string | null;
}

/** Medicines at or below minimum stock, grouped by the distributor they were last bought from. */
export async function orderSuggestions(tx: Tx, ctx: { tenantId: string; branchId: string }) {
  const list = await rows<{
    id: string;
    name: string;
    manufacturer: string | null;
    units_per_pack: number;
    pack_label: string;
    min_stock: number;
    stock_units: number;
    supplier_id: string | null;
    supplier_name: string | null;
  }>(
    tx,
    sql`SELECT m.id, m.name, m.manufacturer, m.units_per_pack, m.pack_label, m.min_stock,
               coalesce(st.qty, 0)::int AS stock_units, last.supplier_id, sup.name AS supplier_name
        FROM medicines m
        LEFT JOIN LATERAL (
          SELECT sum(s.qty_sellable) AS qty FROM stock s
          WHERE s.medicine_id = m.id AND s.branch_id = ${ctx.branchId} AND s.expiry_date >= ${today()}
        ) st ON true
        LEFT JOIN LATERAL (
          SELECT p.supplier_id FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id
          WHERE pi.medicine_id = m.id AND p.status = 'FINAL' ORDER BY p.bill_date DESC, p.created_at DESC LIMIT 1
        ) last ON true
        LEFT JOIN suppliers sup ON sup.id = last.supplier_id
        WHERE m.tenant_id = ${ctx.tenantId} AND m.is_active AND m.min_stock > 0 AND coalesce(st.qty, 0) <= m.min_stock
        ORDER BY sup.name NULLS LAST, m.name`,
  );
  return list.map<Suggestion>((r) => ({
    medicineId: r.id,
    name: r.name,
    manufacturer: r.manufacturer,
    unitsPerPack: r.units_per_pack,
    packLabel: r.pack_label,
    stockUnits: r.stock_units,
    minStock: r.min_stock,
    suggestedPacks: suggestOrderPacks(r.min_stock, r.stock_units, r.units_per_pack),
    supplierId: r.supplier_id,
    supplierName: r.supplier_name,
  }));
}

export async function createDistributorOrder(tx: Tx, ctx: Ctx, input: z.infer<typeof DistributorOrderInput>) {
  const doc = await formattedDocNo(tx, ctx, "DO");
  const [order] = await tx
    .insert(s.distributorOrders)
    .values({
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      supplierId: input.supplierId,
      orderNo: doc.text,
      status: "DRAFT",
      shareToken: randomToken(9),
      createdBy: ctx.userId,
    })
    .returning();
  await tx.insert(s.distributorOrderItems).values(
    input.items.map((i) => ({ tenantId: ctx.tenantId, orderId: order.id, medicineId: i.medicineId, qtyPacks: i.qtyPacks })),
  );
  return order;
}

export async function loadOrderForSharing(tx: Tx, tenantId: string, orderId: string) {
  const order = await one<{
    id: string;
    order_no: string;
    share_token: string;
    status: string;
    created_at: string;
    sent_at: string | null;
    supplier_name: string;
    whatsapp: string | null;
    tenant_name: string;
    slug: string;
    branch_name: string;
    branch_address: string | null;
    licence_no: string | null;
  }>(
    tx,
    sql`SELECT o.id, o.order_no, o.share_token, o.status, o.created_at, o.sent_at, sup.name AS supplier_name, sup.whatsapp,
               t.name AS tenant_name, t.slug, br.name AS branch_name, br.address AS branch_address,
               (SELECT string_agg(l.number, ', ') FROM licences l WHERE l.branch_id = o.branch_id) AS licence_no
        FROM distributor_orders o
        JOIN suppliers sup ON sup.id = o.supplier_id
        JOIN tenants t ON t.id = o.tenant_id
        JOIN branches br ON br.id = o.branch_id
        WHERE o.tenant_id = ${tenantId} AND o.id = ${orderId}`,
  );
  assert(order, "NOT_FOUND", "Order not found", 404);
  const items = await rows<{ name: string; strength: string | null; manufacturer: string | null; qty_packs: number; pack_label: string; units_per_pack: number; received_packs: number | null }>(
    tx,
    sql`SELECT m.name, m.strength, m.manufacturer, i.qty_packs, m.pack_label, m.units_per_pack, i.received_packs
        FROM distributor_order_items i JOIN medicines m ON m.id = i.medicine_id
        WHERE i.order_id = ${orderId} ORDER BY m.name`,
  );
  return { order, items };
}

export function buildOrderText(o: Awaited<ReturnType<typeof loadOrderForSharing>>) {
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata" }).format(new Date());
  const lines = o.items.map(
    (it, i) => `${i + 1}. ${it.name}${it.manufacturer ? ` (${it.manufacturer})` : ""} — ${it.qty_packs} ${it.pack_label}${it.qty_packs === 1 ? "" : "s"}`,
  );
  return [
    `Order from ${o.order.tenant_name}${o.order.licence_no ? ` (DL No: ${o.order.licence_no})` : ""} — ${date}`,
    ...lines,
    `Total items: ${o.items.length}`,
    `Order PDF: ${siteUrl(o.order.slug, `/o/${o.order.share_token}`)}`,
    "Please confirm availability and rates.",
  ].join("\n");
}

export async function markOrderSent(tx: Tx, ctx: Ctx, orderId: string) {
  const shared = await loadOrderForSharing(tx, ctx.tenantId, orderId);
  assert(shared.order.status === "DRAFT" || shared.order.status === "SENT", "INVALID_STATE", "Order is already closed", 409);
  await tx.execute(sql`UPDATE distributor_orders SET status = 'SENT', sent_at = coalesce(sent_at, now()) WHERE id = ${orderId}`);
  await audit(tx, ctx, "distributor_order.send", "distributor_order", orderId);
  const text = buildOrderText(shared);
  const phone = (shared.order.whatsapp ?? "").replace(/\D/g, "").slice(-10);
  const url = `https://wa.me/${phone ? "91" + phone : ""}?text=${encodeURIComponent(text)}`;
  return { text, url };
}

export { formatQty };
