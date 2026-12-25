import Link from "next/link";
import { addDays } from "@medstore/calc";
import { today } from "@medstore/core";
import { rows, sql, withTenant } from "@medstore/db";
import { Card, Empty, PageHeader } from "@/components/ui";
import { dateIN } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { PrintButton } from "./PrintButton";

export const metadata = { title: "Schedule H1 register" };

/** Read-only register, written automatically by every H1/X sale. Rows can never be edited or deleted. */
export default async function H1Page({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const ctx = await requireStaff("h1.view");
  const sp = await searchParams;
  const ok = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const to = ok(sp.to) ?? today();
  const from = ok(sp.from) ?? addDays(to, -30);
  const list = await withTenant(ctx.tenantId, (tx) =>
    rows<{ serial: number; entry_date: string; patient_name: string; patient_address: string | null; doctor_name: string; doctor_address: string | null; medicine_name: string; batch_no: string; qty: number; pharmacist_name: string; bill_no: string; sale_id: string }>(
      tx,
      sql`SELECT serial, entry_date, patient_name, patient_address, doctor_name, doctor_address, medicine_name, batch_no, qty, pharmacist_name, bill_no, sale_id
          FROM h1_register WHERE tenant_id = ${ctx.tenantId} AND branch_id = ${ctx.branchId} AND entry_date BETWEEN ${from} AND ${to}
          ORDER BY serial`,
    ),
  );
  return (
    <>
      <PageHeader title="Schedule H1 register" sub="Filled automatically from every H1 sale. Entries cannot be edited or deleted." actions={<PrintButton />} />
      <form className="no-print mb-4 flex items-end gap-2">
        <label>
          <span className="label">From</span>
          <input type="date" name="from" defaultValue={from} className="input" />
        </label>
        <label>
          <span className="label">To</span>
          <input type="date" name="to" defaultValue={to} className="input" />
        </label>
        <button className="btn">Show</button>
      </form>
      <h2 className="mb-2 hidden text-lg font-semibold print:block">
        {ctx.tenantName} — Schedule H1 register, {dateIN(from)} to {dateIN(to)}
      </h2>
      <Card>
        {list.length === 0 ? (
          <Empty>No Schedule H1 sales in this period.</Empty>
        ) : (
          <table className="tbl text-xs">
            <thead>
              <tr>
                <th>S.No</th>
                <th>Date</th>
                <th>Patient name &amp; address</th>
                <th>Doctor name &amp; address</th>
                <th>Medicine</th>
                <th>Batch</th>
                <th className="num">Qty</th>
                <th>Pharmacist</th>
                <th>Bill</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.serial}>
                  <td>{r.serial}</td>
                  <td className="whitespace-nowrap">{dateIN(r.entry_date)}</td>
                  <td>
                    {r.patient_name}
                    {r.patient_address ? <div className="text-slate-500">{r.patient_address}</div> : null}
                  </td>
                  <td>
                    {r.doctor_name}
                    {r.doctor_address ? <div className="text-slate-500">{r.doctor_address}</div> : null}
                  </td>
                  <td>{r.medicine_name}</td>
                  <td className="font-mono">{r.batch_no}</td>
                  <td className="num">{r.qty}</td>
                  <td>{r.pharmacist_name}</td>
                  <td>
                    <Link href={`/sales/${r.sale_id}`} className="link">
                      {r.bill_no}
                    </Link>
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
