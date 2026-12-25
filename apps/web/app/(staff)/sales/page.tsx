import Link from "next/link";
import { today } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { dateIN, inr, timeIN } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Sales" };

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; q?: string }> }) {
  const ctx = await requireStaff("sales.create");
  const sp = await searchParams;
  const isDate = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const from = isDate(sp.from) ?? today();
  const to = isDate(sp.to) ?? from;
  const q = (sp.q ?? "").trim();
  const { list, sum } = await withTenant(ctx.tenantId, async (tx) => {
    const filter = q
      ? sql`AND (s.bill_no ILIKE ${"%" + q + "%"} OR s.customer_mobile LIKE ${"%" + q.replace(/\D/g, "") + "%"} OR s.customer_name ILIKE ${"%" + q + "%"})`
      : sql`AND s.bill_date BETWEEN ${from} AND ${to}`;
    const r = await one<{
      payload: {
        list: { id: string; bill_no: string; bill_date: string; created_at: string; customer_name: string | null; customer_mobile: string | null; net: string; status: string; channel: string; items: number; modes: string | null; returned: boolean }[];
        sum: { net: string; bills: number; returns: string };
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'list', coalesce((
              SELECT json_agg(t ORDER BY t.created_at DESC) FROM (
                SELECT s.id, s.bill_no, s.bill_date::text AS bill_date, s.created_at, s.customer_name, s.customer_mobile, s.net::text AS net, s.status, s.channel,
                       (SELECT count(*)::int FROM sale_items si WHERE si.sale_id = s.id) AS items,
                       (SELECT string_agg(DISTINCT p.mode::text, ', ') FROM sale_payments p WHERE p.sale_id = s.id) AS modes,
                       EXISTS (SELECT 1 FROM sale_returns r WHERE r.sale_id = s.id) AS returned
                FROM sales s WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} ${filter}
                ORDER BY s.created_at DESC LIMIT 300
              ) t
            ), '[]'::json),
            'sum', (
              SELECT json_build_object(
                'net', coalesce(sum(net) FILTER (WHERE status = 'FINAL'), 0)::text,
                'bills', count(*) FILTER (WHERE status = 'FINAL')::int,
                'returns', coalesce((SELECT sum(net) FROM sale_returns WHERE tenant_id = ${ctx.tenantId} AND branch_id = ${ctx.branchId} AND return_date BETWEEN ${from} AND ${to}), 0)::text
              )
              FROM sales WHERE tenant_id = ${ctx.tenantId} AND branch_id = ${ctx.branchId} AND bill_date BETWEEN ${from} AND ${to}
            )
          ) AS payload`,
    );
    return r!.payload;
  });
  return (
    <>
      <PageHeader
        title="Sales & returns"
        sub={q ? `Search: “${q}”` : `${dateIN(from)}${to !== from ? ` – ${dateIN(to)}` : ""} · ${sum?.bills ?? 0} bills · ${inr(sum?.net)}${Number(sum?.returns) ? ` · returns ${inr(sum?.returns)}` : ""}`}
        actions={
          <Link href="/pos" className="btn btn-primary">
            New bill
          </Link>
        }
      />
      <form className="mb-4 flex flex-wrap items-end gap-2">
        <label>
          <span className="label">From</span>
          <input type="date" name="from" defaultValue={from} className="input" />
        </label>
        <label>
          <span className="label">To</span>
          <input type="date" name="to" defaultValue={to} className="input" />
        </label>
        <label className="w-64">
          <span className="label">Bill no, mobile or name</span>
          <input name="q" defaultValue={q} className="input" placeholder="Search any date" />
        </label>
        <button className="btn">Show</button>
      </form>
      <Card>
        {list.length === 0 ? (
          <Empty>No bills found.</Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Bill</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Paid by</th>
                <th />
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className={s.status === "CANCELLED" ? "text-slate-400" : ""}>
                  <td>
                    <Link href={`/sales/${s.id}`} className="link font-medium">
                      {s.bill_no}
                    </Link>
                  </td>
                  <td>
                    {dateIN(s.bill_date)} <span className="text-xs text-slate-500">{timeIN(s.created_at)}</span>
                  </td>
                  <td>
                    {s.customer_name ?? "Walk-in"}
                    {s.customer_mobile ? <div className="text-xs text-slate-500">{s.customer_mobile}</div> : null}
                  </td>
                  <td>{s.items}</td>
                  <td>{s.modes ?? (s.channel === "ONLINE" ? "On handover" : "—")}</td>
                  <td className="space-x-1">
                    {s.channel === "ONLINE" ? <Badge tone="purple">Online</Badge> : null}
                    {s.status === "CANCELLED" ? <Badge tone="red">Cancelled</Badge> : null}
                    {s.returned ? <Badge tone="amber">Returned</Badge> : null}
                  </td>
                  <td className={`num font-medium ${s.status === "CANCELLED" ? "line-through" : ""}`}>{inr(s.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
