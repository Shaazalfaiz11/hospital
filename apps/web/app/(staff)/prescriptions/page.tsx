import { rows, sql, withTenant } from "@medstore/db";
import { Badge, Card, Empty, PageHeader, statusTone } from "@/components/ui";
import { dateIN, dateTimeIN } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";
import { RxForm, RxReview } from "./RxForm";

export const metadata = { title: "Prescriptions" };

export default async function PrescriptionsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireStaff("prescriptions.upload");
  const q = ((await searchParams).q ?? "").trim();
  const list = await withTenant(ctx.tenantId, (tx) =>
    rows<{ id: string; patient_name: string; patient_mobile: string | null; doctor_name: string | null; rx_date: string | null; status: string; source: string; created_at: string; files: string[]; verified_by: string | null }>(
      tx,
      sql`SELECT p.id, p.patient_name, p.patient_mobile, p.doctor_name, p.rx_date, p.status, p.source, p.created_at, u.name AS verified_by,
                 coalesce(array_agg(pp.file_id ORDER BY pp.page_no) FILTER (WHERE pp.file_id IS NOT NULL), '{}') AS files
          FROM prescriptions p LEFT JOIN prescription_pages pp ON pp.prescription_id = p.id LEFT JOIN users u ON u.id = p.verified_by
          WHERE p.tenant_id = ${ctx.tenantId} AND p.branch_id = ${ctx.branchId}
            ${q ? sql`AND (p.patient_name ILIKE ${"%" + q + "%"} OR p.patient_mobile LIKE ${"%" + q + "%"} OR p.doctor_name ILIKE ${"%" + q + "%"})` : sql``}
          GROUP BY p.id, u.name ORDER BY p.created_at DESC LIMIT 200`,
    ),
  );
  const canVerify = can(ctx.role, "prescriptions.verify");
  return (
    <>
      <PageHeader title="Prescriptions" sub="Photos of prescriptions kept with the patient and doctor details. Website orders arrive here for a pharmacist to verify." />
      <Card title="Add a prescription" className="mb-5">
        <div className="p-4">
          <RxForm />
        </div>
      </Card>
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={q} className="input w-72" placeholder="Patient, mobile or doctor" />
        <button className="btn">Search</button>
      </form>
      <Card>
        {list.length === 0 ? (
          <Empty>No prescriptions yet.</Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Pages</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="font-medium">{p.patient_name}</div>
                    <div className="text-xs text-slate-500">
                      {p.patient_mobile ?? ""} · {dateTimeIN(p.created_at)} · {p.source === "WEBSITE" ? "Website" : "Counter"}
                    </div>
                  </td>
                  <td>
                    {p.doctor_name ?? "—"}
                    {p.rx_date ? <div className="text-xs text-slate-500">Rx {dateIN(p.rx_date)}</div> : null}
                  </td>
                  <td className="space-x-1">
                    {p.files.map((f, i) => (
                      <a key={f} className="link text-sm" href={`/api/files/${f}`} target="_blank" rel="noreferrer">
                        Page {i + 1}
                      </a>
                    ))}
                  </td>
                  <td>
                    <Badge tone={statusTone(p.status)}>{p.status.charAt(0) + p.status.slice(1).toLowerCase()}</Badge>
                    {p.verified_by ? <div className="text-xs text-slate-500">by {p.verified_by}</div> : null}
                  </td>
                  <td className="text-right">{canVerify && p.status === "PENDING" ? <RxReview id={p.id} doctorName={p.doctor_name} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
