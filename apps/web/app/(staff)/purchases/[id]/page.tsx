import { notFound } from "next/navigation";
import { formatExpiry } from "@medstore/calc";
import { one, sql, withTenant } from "@medstore/db";
import { Card, PageHeader } from "@/components/ui";
import { dateIN, dateTimeIN, inr } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Purchase bill" };

export default async function PurchaseDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff("purchases.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        p: { supplier_bill_no: string; bill_date: string; supplier: string; taxable: string; gst: string; net: string; source: string; created_at: string; created_by_name: string | null; scan_id: string | null } | null;
        items: { name: string; batch_no: string; expiry_date: string; mrp_per_pack: string; rate_per_pack: string; qty_packs: number; free_packs: number; discount_pct: string; gst_rate: string; total: string; unit_cost: string; units: number }[];
        files: { id: string }[];
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'p', (
              SELECT json_build_object(
                'supplier_bill_no', p.supplier_bill_no, 'bill_date', p.bill_date::text, 'supplier', sup.name,
                'taxable', p.taxable::text, 'gst', p.gst::text, 'net', p.net::text, 'source', p.source,
                'created_at', p.created_at, 'created_by_name', u.name, 'scan_id', p.scan_id
              )
              FROM purchases p JOIN suppliers sup ON sup.id = p.supplier_id LEFT JOIN users u ON u.id = p.created_by
              WHERE p.tenant_id = ${ctx.tenantId} AND p.id = ${id}
            ),
            'items', coalesce((
              SELECT json_agg(json_build_object(
                'name', m.name, 'batch_no', pi.batch_no, 'expiry_date', pi.expiry_date::text, 'mrp_per_pack', pi.mrp_per_pack::text,
                'rate_per_pack', pi.rate_per_pack::text, 'qty_packs', pi.qty_packs, 'free_packs', pi.free_packs,
                'discount_pct', pi.discount_pct::text, 'gst_rate', pi.gst_rate::text, 'total', pi.total::text,
                'unit_cost', pi.unit_cost::text, 'units', pi.units
              ) ORDER BY pi.id)
              FROM purchase_items pi JOIN medicines m ON m.id = pi.medicine_id WHERE pi.purchase_id = ${id}
            ), '[]'::json),
            'files', coalesce((
              SELECT json_agg(json_build_object('id', fid))
              FROM purchases p JOIN bill_scans bs ON bs.id = p.scan_id, unnest(bs.file_ids) AS fid
              WHERE p.tenant_id = ${ctx.tenantId} AND p.id = ${id} AND p.scan_id IS NOT NULL
            ), '[]'::json)
          ) AS payload`,
    );
    if (!r?.payload.p) return null;
    return { ...r.payload, p: r.payload.p };
  });
  if (!data) notFound();
  const { p, items, files } = data;
  return (
    <>
      <PageHeader
        title={`Bill ${p.supplier_bill_no} · ${p.supplier}`}
        sub={`${dateIN(p.bill_date)} · entered ${dateTimeIN(p.created_at)} by ${p.created_by_name ?? "—"}`}
        actions={files.map((f, i) => (
          <a key={f.id} className="btn" href={`/api/files/${f.id}`} target="_blank" rel="noreferrer">
            Original page {i + 1}
          </a>
        ))}
      />
      <Card>
        <table className="tbl">
          <thead>
            <tr>
              <th>Medicine</th>
              <th>Batch</th>
              <th>Expiry</th>
              <th className="num">MRP</th>
              <th className="num">Rate</th>
              <th className="num">Qty + free</th>
              <th className="num">Disc</th>
              <th className="num">GST</th>
              <th className="num">Cost/unit</th>
              <th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i, n) => (
              <tr key={n}>
                <td>{i.name}</td>
                <td className="font-mono text-xs">{i.batch_no}</td>
                <td>{formatExpiry(i.expiry_date)}</td>
                <td className="num">{inr(i.mrp_per_pack)}</td>
                <td className="num">{inr(i.rate_per_pack)}</td>
                <td className="num">
                  {i.qty_packs}
                  {i.free_packs ? ` + ${i.free_packs}` : ""}
                </td>
                <td className="num">{Number(i.discount_pct) ? `${Number(i.discount_pct)}%` : "—"}</td>
                <td className="num">{Number(i.gst_rate)}%</td>
                <td className="num text-slate-500">{Number(i.unit_cost).toFixed(2)}</td>
                <td className="num font-medium">{inr(i.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex justify-end gap-6 border-t border-slate-100 px-4 py-3 text-sm">
          <span>Taxable {inr(p.taxable)}</span>
          <span>GST {inr(p.gst)}</span>
          <span className="font-semibold">Net {inr(p.net)}</span>
        </div>
      </Card>
    </>
  );
}
