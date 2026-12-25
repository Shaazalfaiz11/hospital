"use client";
import { addExpenseAction, deleteExpenseAction } from "@/app/actions/misc";
import { useRun } from "@/lib/client";

const CATEGORIES = ["Rent", "Salary", "Electricity", "Internet & phone", "Transport", "Packaging", "Repairs", "Licence & fees", "Bank charges", "Other"];

export function ExpenseForm({ today }: { today: string }) {
  const { run, pending } = useRun();
  return (
    <form
      className="grid gap-3 md:grid-cols-6"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        void run(() => addExpenseAction(Object.fromEntries(new FormData(form))), { success: "Expense added", onOk: () => form.reset() });
      }}
    >
      <input type="date" name="expenseDate" defaultValue={today} className="input" required aria-label="Date" />
      <select name="category" className="input" required aria-label="Category">
        {CATEGORIES.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      <input name="amount" inputMode="decimal" className="input" placeholder="Amount ₹" required />
      <select name="mode" className="input" aria-label="Paid by">
        <option value="CASH">Cash</option>
        <option value="UPI">UPI</option>
        <option value="CARD">Card</option>
      </select>
      <input name="note" className="input" placeholder="Note" />
      <button className="btn btn-primary" disabled={pending}>
        Add
      </button>
    </form>
  );
}

export function DeleteExpense({ id }: { id: string }) {
  const { run, pending } = useRun();
  return (
    <button className="btn btn-ghost btn-sm text-slate-400 hover:text-red-600" disabled={pending} onClick={() => confirm("Delete this expense?") && void run(() => deleteExpenseAction(id))}>
      Delete
    </button>
  );
}
