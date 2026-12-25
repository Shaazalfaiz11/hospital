import { rows, sql, withTenant } from "@medstore/db";
import { Card, Empty, PageHeader } from "@/components/ui";
import { dateIN, inr } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { SupplierForm } from "./SupplierForm";

export const metadata = { title: "Distributors" };

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<{ add?: string; edit?: string }> }) {
  const ctx = await requireStaff("suppliers.manage");
  const sp = await searchParams;
  const list = await withTenant(ctx.tenantId, (tx) =>
    rows<{ id: string; name: string; gstin: string | null; whatsapp: string | null; phone: string | null; address: string | null; dl_no: string | null; balance: string; last_bill: string | null; bills: number }>(
      tx,
      sql`SELECT s.id, s.name, s.gstin, s.whatsapp, s.phone, s.address, s.dl_no, s.balance,
                 (SELECT max(bill_date) FROM purchases p WHERE p.supplier_id = s.id) AS last_bill,
                 (SELECT count(*)::int FROM purchases p WHERE p.supplier_id = s.id) AS bills
          FROM suppliers s WHERE s.tenant_id = ${ctx.tenantId} ORDER BY s.name`,
    ),
  );
  const editing = sp.edit ? list.find((s) => s.id === sp.edit) : null;
  return (
    <>
      <PageHeader title="Distributors" sub="Balance = amount you owe them (purchases minus returns/debit notes)." />
      <Card title={editing ? `Edit ${editing.name}` : "Add distributor"} className="mb-5">
        <div className="p-4">
          <SupplierForm key={editing?.id ?? "new"} initial={editing ?? undefined} />
        </div>
      </Card>
      <Card>
        {list.length === 0 ? (
          <Empty>No distributors yet.</Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Name</th>
                <th>GSTIN</th>
                <th>WhatsApp</th>
                <th>Bills</th>
                <th className="num">Balance</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="font-medium">{s.name}</div>
                    {s.address ? <div className="text-xs text-slate-500">{s.address}</div> : null}
                  </td>
                  <td className="font-mono text-xs">{s.gstin ?? "—"}</td>
                  <td>{s.whatsapp ?? s.phone ?? "—"}</td>
                  <td>
                    {s.bills}
                    {s.last_bill ? <div className="text-xs text-slate-500">last {dateIN(s.last_bill)}</div> : null}
                  </td>
                  <td className="num">{inr(s.balance)}</td>
                  <td className="text-right">
                    <a className="btn btn-ghost btn-sm" href={`/suppliers?edit=${s.id}`}>
                      Edit
                    </a>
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
