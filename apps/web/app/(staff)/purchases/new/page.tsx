import Link from "next/link";
import { today, uuidv7 } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { PageHeader } from "@/components/ui";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";
import { PurchaseEditor, type EditorLine } from "../PurchaseEditor";

export const metadata = { title: "Type a purchase bill" };

export default async function NewPurchase({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const ctx = await requireStaff("purchases.manage");
  const orderId = (await searchParams).order;
  const validOrderId = orderId && /^[0-9a-f-]{36}$/.test(orderId) ? orderId : null;
  const data = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        suppliers: { id: string; name: string }[];
        supplier_id: string | null;
        items: { medicine_id: string; name: string; units_per_pack: number; qty_packs: number; gst_rate: string; hsn: string | null; mrp: string | null; rate: string | null }[];
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'suppliers', coalesce((SELECT json_agg(sup ORDER BY sup.name) FROM (SELECT id, name FROM suppliers WHERE tenant_id = ${ctx.tenantId}) sup), '[]'::json),
            'supplier_id', ${validOrderId ? sql`(SELECT supplier_id FROM distributor_orders WHERE tenant_id = ${ctx.tenantId} AND id = ${validOrderId})` : sql`NULL::uuid`},
            'items', ${validOrderId
              ? sql`coalesce((
                  SELECT json_agg(it ORDER BY it.name) FROM (
                    SELECT i.medicine_id, m.name, m.units_per_pack, i.qty_packs, m.gst_rate::text AS gst_rate, m.hsn,
                           (SELECT pi.mrp_per_pack::text FROM purchase_items pi WHERE pi.medicine_id = m.id ORDER BY pi.id DESC LIMIT 1) AS mrp,
                           (SELECT pi.rate_per_pack::text FROM purchase_items pi WHERE pi.medicine_id = m.id ORDER BY pi.id DESC LIMIT 1) AS rate
                    FROM distributor_order_items i
                    JOIN distributor_orders o ON o.id = i.order_id AND o.tenant_id = ${ctx.tenantId}
                    JOIN medicines m ON m.id = i.medicine_id
                    WHERE i.order_id = ${validOrderId}
                  ) it
                ), '[]'::json)`
              : sql`'[]'::json`}
          ) AS payload`,
    );
    const p = r!.payload;
    const lines: EditorLine[] = p.supplier_id
      ? p.items.map((i) => ({
          key: uuidv7(), medicineId: i.medicine_id, medicineName: i.name, unitsPerPack: i.units_per_pack, supplierItemName: null, batchNo: "", expiry: "",
          mrpPerPack: i.mrp ?? "", ratePerPack: i.rate ?? "", qtyPacks: i.qty_packs, freePacks: 0, discountPct: 0, gstRate: String(Number(i.gst_rate)), hsn: i.hsn,
        }))
      : [];
    return { suppliers: p.suppliers, supplierId: p.supplier_id, lines };
  });
  return (
    <>
      <PageHeader
        title="Type a purchase bill"
        sub="Rates are per pack before GST, as printed on the distributor bill."
        actions={
          <Link href="/suppliers?add=1" className="btn">
            Add distributor
          </Link>
        }
      />
      <PurchaseEditor
        suppliers={data.suppliers}
        initial={{ supplierId: data.supplierId, supplierBillNo: "", billDate: today(), printedNet: null, lines: data.lines }}
        source="MANUAL"
        distributorOrderId={orderId ?? null}
        showMargin={can(ctx.role, "stock.cost")}
      />
    </>
  );
}
