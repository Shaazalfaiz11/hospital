import Link from "next/link";
import { addDays } from "@medstore/calc";
import { today } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { Badge, Card, Empty, PageHeader, ScheduleBadge, Stat } from "@/components/ui";
import { formatExpiry, inr, shortQty } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";
import { BatchActions } from "./BatchActions";

export const metadata = { title: "Stock & expiry" };

type View = "all" | "expiry" | "expired" | "blocked" | "low";
const VIEWS: [View, string][] = [
  ["all", "All stock"],
  ["expiry", "Expiring in 90 days"],
  ["expired", "Expired"],
  ["blocked", "Blocked / damaged"],
  ["low", "Below minimum"],
];

export default async function StockPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const ctx = await requireStaff("stock.view");
  const sp = await searchParams;
  const view = (VIEWS.find(([v]) => v === sp.view)?.[0] ?? "all") as View;
  const q = (sp.q ?? "").trim().toLowerCase();
  const date = today();
  const showCost = can(ctx.role, "stock.cost");
  const data = await withTenant(ctx.tenantId, async (tx) => {
    const where = {
      all: sql`AND (s.qty_sellable + s.qty_blocked) > 0`,
      expiry: sql`AND s.qty_sellable > 0 AND s.expiry_date >= ${date} AND s.expiry_date <= ${addDays(date, 90)}`,
      expired: sql`AND (s.qty_sellable + s.qty_blocked) > 0 AND s.expiry_date < ${date}`,
      blocked: sql`AND s.qty_blocked > 0`,
      low: sql`AND m.min_stock > 0 AND (SELECT coalesce(sum(x.qty_sellable), 0) FROM stock x WHERE x.medicine_id = m.id AND x.branch_id = ${ctx.branchId} AND x.expiry_date >= ${date}) <= m.min_stock`,
    }[view];
    const order = view === "all" || view === "low" ? sql`t.name, t.expiry_date` : sql`t.expiry_date, t.name`;
    const r = await one<{
      payload: {
        list: {
          batch_id: string; medicine_id: string; name: string; schedule: string; units_per_pack: number; pack_label: string; batch_no: string; expiry_date: string;
          mrp_per_pack: string; unit_cost: string; qty_sellable: number; qty_blocked: number; supplier_id: string | null; supplier: string | null;
        }[];
        suppliers: { id: string; name: string }[];
        value: { value: string; units: number } | null;
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'list', coalesce((
              SELECT json_agg(t ORDER BY ${order}) FROM (
                SELECT s.batch_id, m.id AS medicine_id, m.name, m.schedule, m.units_per_pack, m.pack_label, b.batch_no,
                       s.expiry_date::text AS expiry_date, b.mrp_per_pack::text AS mrp_per_pack, b.unit_cost::text AS unit_cost,
                       s.qty_sellable, s.qty_blocked, sup.id AS supplier_id, sup.name AS supplier
                FROM stock s JOIN medicines m ON m.id = s.medicine_id JOIN batches b ON b.id = s.batch_id
                LEFT JOIN LATERAL (SELECT p.supplier_id FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id WHERE pi.batch_id = b.id ORDER BY p.created_at DESC LIMIT 1) lp ON true
                LEFT JOIN suppliers sup ON sup.id = lp.supplier_id
                WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} ${where}
                  ${q ? sql`AND (m.search_text LIKE ${"%" + q + "%"} OR lower(b.batch_no) LIKE ${q + "%"})` : sql``}
                ORDER BY ${view === "all" || view === "low" ? sql`m.name, s.expiry_date` : sql`s.expiry_date, m.name`} LIMIT 500
              ) t
            ), '[]'::json),
            'suppliers', coalesce((SELECT json_agg(sup ORDER BY sup.name) FROM (SELECT id, name FROM suppliers WHERE tenant_id = ${ctx.tenantId}) sup), '[]'::json),
            'value', ${showCost
              ? sql`(SELECT json_build_object(
                  'value', coalesce(sum(s.qty_sellable * b.unit_cost), 0)::numeric(14,2)::text,
                  'units', coalesce(sum(s.qty_sellable), 0)::int
                ) FROM stock s JOIN batches b ON b.id = s.batch_id
                WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} AND s.qty_sellable > 0 AND s.expiry_date >= ${date})`
              : sql`NULL::json`}
          ) AS payload`,
    );
    return r!.payload;
  });
  return (
    <>
      <PageHeader
        title="Stock & expiry"
        sub="Stock changes only through bills, purchases, returns and the corrections below — every change is logged."
        actions={
          can(ctx.role, "stock.adjust") ? (
            <Link href="/medicines/opening" className="btn">
              Import opening stock
            </Link>
          ) : null
        }
      />
      {data.value ? (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Sellable stock at cost" value={inr(data.value.value)} sub="Unexpired, this branch" />
          <Stat label="Units on shelf" value={data.value.units.toLocaleString("en-IN")} />
        </div>
      ) : null}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap rounded-md border border-slate-300 bg-white p-0.5 text-sm">
          {VIEWS.map(([v, label]) => (
            <Link key={v} href={`/stock?view=${v}${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`rounded px-3 py-1 ${view === v ? "bg-brand-700 text-white" : ""}`}>
              {label}
            </Link>
          ))}
        </div>
        <form className="ml-auto flex gap-2">
          <input type="hidden" name="view" value={view} />
          <input name="q" defaultValue={q} className="input w-56" placeholder="Medicine or batch" />
          <button className="btn">Search</button>
        </form>
      </div>
      <Card>
        {data.list.length === 0 ? (
          <Empty>Nothing here.</Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Medicine</th>
                <th>Batch</th>
                <th>Expiry</th>
                <th className="num">Sellable</th>
                <th className="num">Blocked</th>
                <th className="num">MRP</th>
                {showCost ? <th className="num">Cost value</th> : null}
                <th />
              </tr>
            </thead>
            <tbody>
              {data.list.map((r) => {
                const expired = r.expiry_date < date;
                const soon = !expired && r.expiry_date <= addDays(date, 30);
                return (
                  <tr key={r.batch_id}>
                    <td>
                      <Link href={`/medicines/${r.medicine_id}`} className="font-medium hover:underline">
                        {r.name}
                      </Link>{" "}
                      <ScheduleBadge schedule={r.schedule} />
                      {r.supplier ? <div className="text-xs text-slate-500">{r.supplier}</div> : null}
                    </td>
                    <td className="font-mono text-xs">{r.batch_no}</td>
                    <td>{expired ? <Badge tone="red">{formatExpiry(r.expiry_date)}</Badge> : soon ? <Badge tone="amber">{formatExpiry(r.expiry_date)}</Badge> : formatExpiry(r.expiry_date)}</td>
                    <td className="num">{shortQty(r.qty_sellable, r.units_per_pack)}</td>
                    <td className="num text-slate-500">{r.qty_blocked ? shortQty(r.qty_blocked, r.units_per_pack) : "—"}</td>
                    <td className="num">{inr(r.mrp_per_pack)}</td>
                    {showCost ? <td className="num text-slate-500">{inr(Number(r.unit_cost) * (r.qty_sellable + r.qty_blocked))}</td> : null}
                    <td className="text-right">
                      <BatchActions
                        batch={{ id: r.batch_id, name: r.name, batchNo: r.batch_no, sellable: r.qty_sellable, blocked: r.qty_blocked, unitCost: r.unit_cost, supplierId: r.supplier_id }}
                        suppliers={data.suppliers}
                        canAdjust={can(ctx.role, "stock.adjust")}
                        canReturn={can(ctx.role, "purchases.manage")}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
