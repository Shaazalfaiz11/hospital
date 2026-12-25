import { suggestOrderPacks } from "@medstore/calc";
import { today } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { Badge, Card, Empty, PageHeader, statusTone } from "@/components/ui";
import { dateTimeIN } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { OrderBuilder, OrderRowActions } from "./OrderBuilder";

export const metadata = { title: "Order from distributor" };

export default async function DistributorPage() {
  const ctx = await requireStaff("distributor_orders.manage");
  const date = today();
  const data = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        suggestions: {
          id: string; name: string; manufacturer: string | null; units_per_pack: number; pack_label: string;
          min_stock: number; stock_units: number; supplier_id: string | null; supplier_name: string | null;
        }[];
        suppliers: { id: string; name: string; whatsapp: string | null }[];
        orders: { id: string; order_no: string; status: string; created_at: string; sent_at: string | null; supplier: string; items: number; share_token: string }[];
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'suggestions', coalesce((
              SELECT json_agg(sg ORDER BY sg.supplier_name NULLS LAST, sg.name) FROM (
                SELECT m.id, m.name, m.manufacturer, m.units_per_pack, m.pack_label, m.min_stock,
                       coalesce(st.qty, 0)::int AS stock_units, last.supplier_id, sup.name AS supplier_name
                FROM medicines m
                LEFT JOIN LATERAL (
                  SELECT sum(s.qty_sellable) AS qty FROM stock s
                  WHERE s.medicine_id = m.id AND s.branch_id = ${ctx.branchId} AND s.expiry_date >= ${date}
                ) st ON true
                LEFT JOIN LATERAL (
                  SELECT p.supplier_id FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id
                  WHERE pi.medicine_id = m.id AND p.status = 'FINAL' ORDER BY p.bill_date DESC, p.created_at DESC LIMIT 1
                ) last ON true
                LEFT JOIN suppliers sup ON sup.id = last.supplier_id
                WHERE m.tenant_id = ${ctx.tenantId} AND m.is_active AND m.min_stock > 0 AND coalesce(st.qty, 0) <= m.min_stock
              ) sg
            ), '[]'::json),
            'suppliers', coalesce((SELECT json_agg(sup ORDER BY sup.name) FROM (SELECT id, name, whatsapp FROM suppliers WHERE tenant_id = ${ctx.tenantId}) sup), '[]'::json),
            'orders', coalesce((
              SELECT json_agg(o ORDER BY o.created_at DESC) FROM (
                SELECT o.id, o.order_no, o.status, o.created_at, o.sent_at, sup.name AS supplier, o.share_token,
                       (SELECT count(*)::int FROM distributor_order_items i WHERE i.order_id = o.id) AS items
                FROM distributor_orders o JOIN suppliers sup ON sup.id = o.supplier_id
                WHERE o.tenant_id = ${ctx.tenantId} AND o.branch_id = ${ctx.branchId} AND (o.status IN ('DRAFT', 'SENT') OR o.created_at > now() - interval '30 days')
                ORDER BY o.created_at DESC LIMIT 100
              ) o
            ), '[]'::json)
          ) AS payload`,
    );
    const p = r!.payload;
    const suggestions = p.suggestions.map((s) => ({
      medicineId: s.id,
      name: s.name,
      manufacturer: s.manufacturer,
      unitsPerPack: s.units_per_pack,
      packLabel: s.pack_label,
      stockUnits: s.stock_units,
      minStock: s.min_stock,
      suggestedPacks: suggestOrderPacks(s.min_stock, s.stock_units, s.units_per_pack),
      supplierId: s.supplier_id,
      supplierName: s.supplier_name,
    }));
    return { suggestions, suppliers: p.suppliers, orders: p.orders };
  });
  return (
    <>
      <PageHeader title="Order from distributor" sub="Items below minimum stock, grouped by the distributor you last bought from. Send the list on WhatsApp in one tap." />
      <OrderBuilder suggestions={data.suggestions} suppliers={data.suppliers} />
      <Card title="Orders" className="mt-5">
        {data.orders.length === 0 ? (
          <Empty>No orders yet.</Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Order</th>
                <th>Distributor</th>
                <th>Items</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.orders.map((o) => (
                <tr key={o.id}>
                  <td>
                    <div className="font-medium">{o.order_no}</div>
                    <div className="text-xs text-slate-500">{dateTimeIN(o.created_at)}</div>
                  </td>
                  <td>{o.supplier}</td>
                  <td>{o.items}</td>
                  <td>
                    <Badge tone={statusTone(o.status)}>{o.status === "SENT" ? "Sent — awaiting bill" : o.status.charAt(0) + o.status.slice(1).toLowerCase()}</Badge>
                  </td>
                  <td className="text-right">
                    <OrderRowActions id={o.id} status={o.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
