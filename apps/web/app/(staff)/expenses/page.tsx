import { today } from "@medstore/core";
import { rows, sql, withTenant } from "@medstore/db";
import { Card, Empty, PageHeader } from "@/components/ui";
import { dateIN, inr } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { DeleteExpense, ExpenseForm } from "./ExpenseForm";

export const metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const ctx = await requireStaff("expenses.manage");
  const sp = await searchParams;
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today().slice(0, 7);
  const list = await withTenant(ctx.tenantId, (tx) =>
    rows<{ id: string; expense_date: string; category: string; amount: string; mode: string; note: string | null }>(
      tx,
      sql`SELECT id, expense_date, category, amount, mode, note FROM expenses
          WHERE tenant_id = ${ctx.tenantId} AND branch_id = ${ctx.branchId} AND to_char(expense_date, 'YYYY-MM') = ${month} ORDER BY expense_date DESC, created_at DESC`,
    ),
  );
  const total = list.reduce((acc, e) => acc + Number(e.amount), 0);
  return (
    <>
      <PageHeader title="Expenses" sub={`Rent, salary, electricity and other costs. They reduce net profit. Total this month: ${inr(total)}`} />
      <Card title="Add expense" className="mb-5">
        <div className="p-4">
          <ExpenseForm today={today()} />
        </div>
      </Card>
      <form className="mb-4 flex items-end gap-2">
        <input type="month" name="month" defaultValue={month} className="input w-48" aria-label="Month" />
        <button className="btn">Show</button>
      </form>
      <Card>
        {list.length === 0 ? (
          <Empty>No expenses this month.</Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Note</th>
                <th>Paid by</th>
                <th className="num">Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id}>
                  <td>{dateIN(e.expense_date)}</td>
                  <td>{e.category}</td>
                  <td className="text-slate-600">{e.note}</td>
                  <td>{e.mode}</td>
                  <td className="num">{inr(e.amount)}</td>
                  <td className="text-right">
                    <DeleteExpense id={e.id} />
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
