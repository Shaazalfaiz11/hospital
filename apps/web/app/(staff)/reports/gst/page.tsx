import { gstSummary, today } from "@medstore/core";
import { withTenant } from "@medstore/db";
import { Card, Empty, PageHeader, Stat } from "@/components/ui";
import { inr } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { PrintButton } from "../../h1/PrintButton";

export const metadata = { title: "GST summary" };

export default async function GstPage({ searchParams }: { searchParams: Promise<{ month?: string; all?: string }> }) {
  const ctx = await requireStaff("reports.profit");
  const sp = await searchParams;
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today().slice(0, 7);
  const g = await withTenant(ctx.tenantId, (tx) => gstSummary(tx, { tenantId: ctx.tenantId, branchId: sp.all ? null : ctx.branchId }, month));
  return (
    <>
      <PageHeader title="GST summary" sub="Output tax on sales (less returns) and input tax on purchases, by rate. Share with your CA for GSTR-1 / GSTR-3B." actions={<PrintButton />} />
      <form className="no-print mb-4 flex items-end gap-2">
        <label>
          <span className="label">Month</span>
          <input type="month" name="month" defaultValue={month} className="input" />
        </label>
        {ctx.branches.length > 1 ? (
          <label className="flex items-center gap-1 text-sm">
            <input type="checkbox" name="all" value="1" defaultChecked={Boolean(sp.all)} /> all branches
          </label>
        ) : null}
        <button className="btn">Show</button>
      </form>
      <div className="mb-5 grid grid-cols-3 gap-3">
        <Stat label="Output GST (sales)" value={inr(g.outputGst)} />
        <Stat label="Input GST (purchases)" value={inr(g.inputGst)} />
        <Stat label="Net payable" value={inr(g.netPayable)} sub="before other credits/adjustments" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Sales (output)">
          {g.output.length === 0 ? (
            <Empty>No sales.</Empty>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Rate</th>
                  <th className="num">Taxable</th>
                  <th className="num">CGST</th>
                  <th className="num">SGST</th>
                </tr>
              </thead>
              <tbody>
                {g.output.map((r) => (
                  <tr key={r.rate}>
                    <td>{Number(r.rate)}%</td>
                    <td className="num">{inr(r.taxable)}</td>
                    <td className="num">{inr(r.cgst)}</td>
                    <td className="num">{inr(r.sgst)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="Purchases (input)">
          {g.input.length === 0 ? (
            <Empty>No purchases.</Empty>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Rate</th>
                  <th className="num">Taxable</th>
                  <th className="num">GST</th>
                </tr>
              </thead>
              <tbody>
                {g.input.map((r) => (
                  <tr key={r.rate}>
                    <td>{Number(r.rate)}%</td>
                    <td className="num">{inr(r.taxable)}</td>
                    <td className="num">{inr(r.gst)}</td>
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
