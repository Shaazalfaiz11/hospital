import Link from "next/link";
import { addDays } from "@medstore/calc";
import { reportsBundle, today } from "@medstore/core";
import { withTenant } from "@medstore/db";
import { Card, Empty, PageHeader, Stat } from "@/components/ui";
import { dateIN, inr } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Profit & loss" };

const PRESETS: [string, (t: string) => [string, string]][] = [
  ["Today", (t) => [t, t]],
  ["Last 7 days", (t) => [addDays(t, -6), t]],
  ["This month", (t) => [t.slice(0, 8) + "01", t]],
  ["Last 30 days", (t) => [addDays(t, -29), t]],
  ["This FY", (t) => [`${Number(t.slice(5, 7)) >= 4 ? t.slice(0, 4) : Number(t.slice(0, 4)) - 1}-04-01`, t]],
];

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; all?: string }> }) {
  const ctx = await requireStaff("reports.profit");
  const sp = await searchParams;
  const t = today();
  const ok = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const from = ok(sp.from) ?? t.slice(0, 8) + "01";
  const to = ok(sp.to) ?? t;
  const scope = { tenantId: ctx.tenantId, branchId: sp.all && ctx.branches.length > 1 ? null : ctx.branchId };
  const d = await withTenant(ctx.tenantId, (tx) => reportsBundle(tx, scope, from, to, 25));
  const maxDay = Math.max(1, ...d.days.map((x) => Number(x.sales)));
  return (
    <>
      <PageHeader
        title="Profit & loss"
        sub={`${dateIN(from)} – ${dateIN(to)} · ${scope.branchId ? ctx.branchName : "All branches"}. Cost is the purchase cost saved at the moment of each sale.`}
      />
      <div className="mb-4 flex flex-wrap items-end gap-2">
        {PRESETS.map(([label, f]) => {
          const [a, b] = f(t);
          return (
            <Link key={label} href={`/reports?from=${a}&to=${b}${sp.all ? "&all=1" : ""}`} className={`btn btn-sm ${a === from && b === to ? "btn-primary" : ""}`}>
              {label}
            </Link>
          );
        })}
        <form className="ml-auto flex items-end gap-2">
          <input type="date" name="from" defaultValue={from} className="input" aria-label="From" />
          <input type="date" name="to" defaultValue={to} className="input" aria-label="To" />
          {ctx.branches.length > 1 ? (
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" name="all" value="1" defaultChecked={Boolean(sp.all)} /> all branches
            </label>
          ) : null}
          <button className="btn">Show</button>
        </form>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Sales (excl. GST)" value={inr(d.pl.salesExGst)} sub={`${d.pl.bills} bills · collected ${inr(d.pl.collected)}`} />
        <Stat label="Cost of medicines sold" value={inr(d.pl.cogs)} />
        <Stat label="Gross profit" value={inr(d.pl.grossProfit)} sub={`${d.pl.grossMarginPct}% margin`} />
        <Stat label="Net profit" value={inr(d.pl.netProfit)} sub={`after expenses ${inr(d.pl.expenses)} and write-offs ${inr(d.pl.writeOff)}`} tone={Number(d.pl.netProfit) < 0 ? "bad" : undefined} />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card title="Day by day">
          {d.days.length === 0 ? (
            <Empty>No sales in this period.</Empty>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Day</th>
                  <th className="w-1/3" />
                  <th className="num">Sales</th>
                  <th className="num">Profit</th>
                </tr>
              </thead>
              <tbody>
                {d.days.map((x) => (
                  <tr key={x.day}>
                    <td className="whitespace-nowrap">{dateIN(x.day)}</td>
                    <td>
                      <div className="h-2 rounded bg-brand-600" style={{ width: `${(Number(x.sales) / maxDay) * 100}%` }} aria-hidden />
                    </td>
                    <td className="num">{inr(x.sales)}</td>
                    <td className="num">{inr(x.profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="Most profitable medicines">
          {d.meds.length === 0 ? (
            <Empty>No sales in this period.</Empty>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th className="num">Units</th>
                  <th className="num">Sales</th>
                  <th className="num">Profit</th>
                </tr>
              </thead>
              <tbody>
                {d.meds.map((m) => (
                  <tr key={m.medicine_id}>
                    <td>{m.name}</td>
                    <td className="num">{m.qty}</td>
                    <td className="num">{inr(m.sales)}</td>
                    <td className={`num ${Number(m.profit) < 0 ? "text-red-700" : ""}`}>{inr(m.profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title={`Bills sold below cost (${d.below.length})`} className="lg:col-span-2">
          {d.below.length === 0 ? (
            <Empty>None — every bill made money.</Empty>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Bill</th>
                  <th>Date</th>
                  <th className="num">Sales</th>
                  <th className="num">Cost</th>
                  <th className="num">Loss</th>
                </tr>
              </thead>
              <tbody>
                {d.below.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <Link className="link" href={`/sales/${b.id}`}>
                        {b.bill_no}
                      </Link>
                    </td>
                    <td>{dateIN(b.bill_date)}</td>
                    <td className="num">{inr(b.taxable)}</td>
                    <td className="num">{inr(b.cogs)}</td>
                    <td className="num text-red-700">{inr(b.loss)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
}
