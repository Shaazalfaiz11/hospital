import Link from "next/link";
import { aiReaderConfigured, llmProvider } from "@medstore/core/scan/config";
import { one, sql, withTenant } from "@medstore/db";
import { Badge, Card, Empty, PageHeader, statusTone } from "@/components/ui";
import { dateTimeIN } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { ScanRowActions, ScanUpload } from "./ScanUpload";

export const metadata = { title: "Scan a bill" };

const LABEL: Record<string, string> = { QUEUED: "Waiting", READING: "Reading…", NEEDS_REVIEW: "Ready to check", CONFIRMED: "Saved", FAILED: "Could not read" };

export default async function ScanPage() {
  const ctx = await requireStaff("purchases.manage");
  const data = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        scans: { id: string; status: string; source_type: string; created_at: string; supplier: string | null; error: string | null; pages: number; lines: number | null; bill_no: string | null; purchase_id: string | null }[];
        suppliers: { id: string; name: string }[];
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'scans', coalesce((
              SELECT json_agg(t ORDER BY t.created_at DESC) FROM (
                SELECT b.id, b.status, b.source_type, b.created_at, coalesce(sup.name, b.review->>'supplierName') AS supplier, b.error,
                       cardinality(b.file_ids) AS pages, jsonb_array_length(b.review->'lines') AS lines,
                       coalesce(b.review->>'billNo', b.hint_bill_no) AS bill_no, b.purchase_id
                FROM bill_scans b LEFT JOIN suppliers sup ON sup.id = b.supplier_id
                WHERE b.tenant_id = ${ctx.tenantId} AND b.branch_id = ${ctx.branchId} AND (b.status <> 'CONFIRMED' OR b.created_at > now() - interval '7 days')
                ORDER BY b.created_at DESC LIMIT 100
              ) t
            ), '[]'::json),
            'suppliers', coalesce((SELECT json_agg(sup ORDER BY sup.name) FROM (SELECT id, name FROM suppliers WHERE tenant_id = ${ctx.tenantId}) sup), '[]'::json)
          ) AS payload`,
    );
    return r!.payload;
  });
  const aiReady = aiReaderConfigured();
  return (
    <>
      <PageHeader title="Scan a distributor bill" sub="Take a photo, upload the PDF, or the distributor's Excel. You check every line before stock is added." />
      {!aiReady ? (
        <p className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          Photo and PDF reading needs an AI key: set <code>GEMINI_API_KEY</code> in <code>.env</code> (provider: {llmProvider()}) and restart the worker. Excel/CSV bills work without it.
        </p>
      ) : null}
      <ScanUpload suppliers={data.suppliers} />
      <Card title="Recent scans" className="mt-5">
        {data.scans.length === 0 ? (
          <Empty>No scans yet.</Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Uploaded</th>
                <th>Distributor</th>
                <th>Bill</th>
                <th>Type</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.scans.map((s) => (
                <tr key={s.id}>
                  <td>{dateTimeIN(s.created_at)}</td>
                  <td>{s.supplier ?? "—"}</td>
                  <td>
                    {s.bill_no ?? "—"}
                    {s.lines != null ? <div className="text-xs text-slate-500">{s.lines} lines</div> : null}
                  </td>
                  <td className="text-xs">
                    {s.source_type} · {s.pages} file{s.pages === 1 ? "" : "s"}
                  </td>
                  <td>
                    <Badge tone={statusTone(s.status)}>{LABEL[s.status] ?? s.status}</Badge>
                    {s.status === "FAILED" && s.error ? <div className="mt-1 max-w-xs text-xs text-red-700">{s.error.slice(0, 160)}</div> : null}
                  </td>
                  <td className="text-right">
                    {s.status === "NEEDS_REVIEW" ? (
                      <Link href={`/purchases/scan/${s.id}`} className="btn btn-primary btn-sm">
                        Check & save
                      </Link>
                    ) : s.status === "CONFIRMED" && s.purchase_id ? (
                      <Link href={`/purchases/${s.purchase_id}`} className="btn btn-sm">
                        Open
                      </Link>
                    ) : null}
                    <ScanRowActions id={s.id} status={s.status} />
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
