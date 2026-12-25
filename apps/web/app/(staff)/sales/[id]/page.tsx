import Link from "next/link";
import { notFound } from "next/navigation";
import { formatExpiry } from "@medstore/calc";
import { today } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { Badge, Card, PageHeader } from "@/components/ui";
import { dateIN, dateTimeIN, inr } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";
import { SaleActions } from "./SaleActions";

export const metadata = { title: "Bill" };

export default async function SaleDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff("sales.create");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        sale: {
          id: string; bill_no: string; bill_date: string; created_at: string; status: string; channel: string; customer_name: string | null; customer_mobile: string | null;
          doctor_name: string | null; doctor_address: string | null; gross: string; discount: string; net: string; cogs: string; cancel_reason: string | null; cancelled_at: string | null;
          created_by_name: string | null; prescription_id: string | null; online_order_id: string | null;
        } | null;
        items: { id: string; name: string; units_per_pack: number; batch_no: string; expiry_date: string; qty: number; returned_qty: number; mrp_per_unit: string; discount_pct: string; net_amount: string; unit_cost: string }[];
        payments: { mode: string; amount: string }[];
        returns: { id: string; return_no: string; return_date: string; reason: string; net: string; refund_mode: string }[];
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'sale', (
              SELECT json_build_object(
                'id', s.id, 'bill_no', s.bill_no, 'bill_date', s.bill_date::text, 'created_at', s.created_at, 'status', s.status, 'channel', s.channel,
                'customer_name', s.customer_name, 'customer_mobile', s.customer_mobile, 'doctor_name', s.doctor_name, 'doctor_address', s.doctor_address,
                'gross', s.gross::text, 'discount', s.discount::text, 'net', s.net::text, 'cogs', s.cogs::text,
                'cancel_reason', s.cancel_reason, 'cancelled_at', s.cancelled_at, 'created_by_name', u.name,
                'prescription_id', s.prescription_id, 'online_order_id', s.online_order_id
              )
              FROM sales s LEFT JOIN users u ON u.id = s.created_by WHERE s.tenant_id = ${ctx.tenantId} AND s.id = ${id}
            ),
            'items', coalesce((
              SELECT json_agg(json_build_object(
                'id', si.id, 'name', m.name, 'units_per_pack', m.units_per_pack, 'batch_no', b.batch_no, 'expiry_date', b.expiry_date::text,
                'qty', si.qty, 'returned_qty', si.returned_qty, 'mrp_per_unit', si.mrp_per_unit::text,
                'discount_pct', si.discount_pct::text, 'net_amount', si.net_amount::text, 'unit_cost', si.unit_cost::text
              ) ORDER BY si.id)
              FROM sale_items si JOIN medicines m ON m.id = si.medicine_id JOIN batches b ON b.id = si.batch_id WHERE si.sale_id = ${id}
            ), '[]'::json),
            'payments', coalesce((SELECT json_agg(json_build_object('mode', mode, 'amount', amount::text)) FROM sale_payments WHERE sale_id = ${id}), '[]'::json),
            'returns', coalesce((
              SELECT json_agg(json_build_object('id', id, 'return_no', return_no, 'return_date', return_date::text, 'reason', reason, 'net', net::text, 'refund_mode', refund_mode) ORDER BY created_at)
              FROM sale_returns WHERE sale_id = ${id}
            ), '[]'::json)
          ) AS payload`,
    );
    if (!r?.payload.sale) return null;
    return { ...r.payload, sale: r.payload.sale };
  });
  if (!data) notFound();
  const { sale, items, payments, returns } = data;
  const showCost = can(ctx.role, "reports.profit");
  return (
    <>
      <PageHeader
        title={`Bill ${sale.bill_no}`}
        sub={
          <>
            {dateTimeIN(sale.created_at)} · {sale.created_by_name ?? "—"} {sale.channel === "ONLINE" ? <Badge tone="purple">Online order</Badge> : null}{" "}
            {sale.status === "CANCELLED" ? <Badge tone="red">Cancelled</Badge> : null}
          </>
        }
        actions={
          <>
            <Link className="btn" href={`/print/bill/${sale.id}`} target="_blank">
              Print 80mm
            </Link>
            <Link className="btn" href={`/print/bill/${sale.id}?size=a5`} target="_blank">
              Print A5
            </Link>
          </>
        }
      />
      {sale.status === "CANCELLED" ? (
        <p className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800">
          Cancelled {dateTimeIN(sale.cancelled_at)} — {sale.cancel_reason}
        </p>
      ) : null}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2" title="Items">
          <table className="tbl">
            <thead>
              <tr>
                <th>Medicine</th>
                <th>Batch</th>
                <th className="num">Qty</th>
                <th className="num">MRP/unit</th>
                <th className="num">Disc</th>
                <th className="num">Amount</th>
                {showCost ? <th className="num">Cost</th> : null}
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td>{i.name}</td>
                  <td className="text-xs">
                    {i.batch_no}
                    <div className="text-slate-500">exp {formatExpiry(i.expiry_date)}</div>
                  </td>
                  <td className="num">
                    {i.qty}
                    {i.returned_qty ? <div className="text-xs text-amber-700">{i.returned_qty} returned</div> : null}
                  </td>
                  <td className="num">{Number(i.mrp_per_unit).toFixed(2)}</td>
                  <td className="num">{Number(i.discount_pct) ? `${Number(i.discount_pct)}%` : "—"}</td>
                  <td className="num">{inr(i.net_amount)}</td>
                  {showCost ? <td className="num text-slate-500">{inr(Number(i.unit_cost) * i.qty)}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex justify-end gap-6 border-t border-slate-100 px-4 py-3 text-sm">
            <span>MRP {inr(sale.gross)}</span>
            {Number(sale.discount) ? <span className="text-emerald-700">Discount {inr(sale.discount)}</span> : null}
            <span className="font-semibold">Net {inr(sale.net)}</span>
            {showCost ? <span className="text-slate-500">Cost {inr(sale.cogs)}</span> : null}
          </div>
        </Card>
        <div className="space-y-5">
          <Card title="Details">
            <dl className="space-y-2 p-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Customer</dt>
                <dd>
                  {sale.customer_name ?? "Walk-in"} {sale.customer_mobile ? `· ${sale.customer_mobile}` : ""}
                </dd>
              </div>
              {sale.doctor_name ? (
                <div>
                  <dt className="text-xs text-slate-500">Doctor</dt>
                  <dd>
                    {sale.doctor_name}
                    {sale.doctor_address ? `, ${sale.doctor_address}` : ""}
                  </dd>
                </div>
              ) : null}
              <div>
                <dt className="text-xs text-slate-500">Payment</dt>
                <dd>{payments.length ? payments.map((p) => `${p.mode} ${inr(p.amount)}`).join(", ") : "Pending"}</dd>
              </div>
            </dl>
          </Card>
          {returns.length ? (
            <Card title="Returns">
              <ul className="divide-y divide-slate-100 text-sm">
                {returns.map((r) => (
                  <li key={r.id} className="px-4 py-2">
                    <div className="flex justify-between">
                      <span className="font-medium">{r.return_no}</span>
                      <span>{inr(r.net)}</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {dateIN(r.return_date)} · {r.refund_mode} · {r.reason}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          {sale.status === "FINAL" ? (
            <SaleActions
              saleId={sale.id}
              canCancel={sale.bill_date === today() && !returns.length && !sale.online_order_id}
              needsPin={!can(ctx.role, "sales.cancel")}
              items={items.filter((i) => i.qty > i.returned_qty).map((i) => ({ id: i.id, name: i.name, left: i.qty - i.returned_qty }))}
            />
          ) : null}
        </div>
      </div>
    </>
  );
}
