import Link from "next/link";
import { notFound } from "next/navigation";
import type { ScanReview } from "@medstore/contracts";
import { today } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { PageHeader } from "@/components/ui";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";
import { PurchaseEditor, type EditorLine } from "../../PurchaseEditor";

export const metadata = { title: "Check scanned bill" };

function packHint(pack: string | null) {
  if (!pack) return null;
  const m = /(\d+)\s*[x×*]\s*(\d+)/i.exec(pack) ?? /(\d+)\s*'?\s*s\b/i.exec(pack) ?? /^(\d+)$/.exec(pack.trim());
  return m ? Number(m[2] ?? m[1]) : null;
}

export default async function ScanReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff("purchases.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        scan: { status: string; source_type: string; review: ScanReview | null; file_ids: string[]; purchase_id: string | null } | null;
        suppliers: { id: string; name: string }[];
        meds: { id: string; units_per_pack: number }[];
      };
    }>(
      tx,
      sql`WITH sc AS (
            SELECT status, source_type, review, file_ids, purchase_id
            FROM bill_scans WHERE tenant_id = ${ctx.tenantId} AND id = ${id}
          )
          SELECT json_build_object(
            'scan', (SELECT json_build_object('status', status, 'source_type', source_type, 'review', review, 'file_ids', file_ids, 'purchase_id', purchase_id) FROM sc),
            'suppliers', coalesce((SELECT json_agg(sup ORDER BY sup.name) FROM (SELECT id, name FROM suppliers WHERE tenant_id = ${ctx.tenantId}) sup), '[]'::json),
            'meds', coalesce((
              SELECT json_agg(json_build_object('id', m.id, 'units_per_pack', m.units_per_pack))
              FROM medicines m
              WHERE m.tenant_id = ${ctx.tenantId} AND m.id IN (
                SELECT (ln->>'medicineId')::uuid
                FROM sc, jsonb_array_elements(coalesce(sc.review->'lines', '[]'::jsonb)) ln
                WHERE ln->>'medicineId' ~ '^[0-9a-f-]{36}$'
              )
            ), '[]'::json)
          ) AS payload`,
    );
    const p = r?.payload;
    if (!p?.scan) return null;
    return { scan: p.scan, suppliers: p.suppliers, upp: new Map(p.meds.map((m) => [m.id, m.units_per_pack])) };
  });
  if (!data) notFound();
  const { scan, suppliers, upp } = data;
  if (scan.status === "CONFIRMED" && scan.purchase_id) {
    return (
      <p className="text-sm">
        Already saved.{" "}
        <Link className="link" href={`/purchases/${scan.purchase_id}`}>
          Open the purchase
        </Link>
      </p>
    );
  }
  if (scan.status !== "NEEDS_REVIEW" || !scan.review) {
    return (
      <p className="text-sm">
        This bill is not ready yet (status: {scan.status}).{" "}
        <Link className="link" href="/purchases/scan">
          Back to scans
        </Link>
      </p>
    );
  }
  const r = scan.review;
  const lines: EditorLine[] = r.lines.map((l) => ({
    key: `${id}-${l.idx}`,
    medicineId: l.medicineId,
    medicineName: l.medicineName,
    unitsPerPack: (l.medicineId && upp.get(l.medicineId)) || packHint(l.pack) || 1,
    supplierItemName: l.itemName,
    batchNo: l.batchNo,
    expiry: l.expiry,
    mrpPerPack: l.mrp,
    ratePerPack: l.rate,
    qtyPacks: l.qty,
    freePacks: l.freeQty,
    discountPct: l.discountPct,
    gstRate: String(l.gstPct),
    hsn: l.hsn,
    flags: l.flags,
    suggestions: l.suggestions,
    packHint: packHint(l.pack),
  }));
  const headerFlags = [
    ...r.headerFlags,
    ...(r.duplicate ? ["This bill number from this distributor is already entered"] : []),
    ...(!r.totalsMatch ? [`Line totals (₹${r.computedNet}) do not match the bill's printed net (₹${r.printedTotals.net}) — check quantities and rates`] : []),
    ...(!r.supplierId ? [`Distributor “${r.supplierName}” not found — choose it below or add it first`] : []),
  ];
  return (
    <>
      <PageHeader
        title="Check the scanned bill"
        sub="Yellow lines need a look. Fix anything wrong, then save. Your choices are remembered for this distributor."
        actions={
          <>
            {scan.file_ids.map((f, i) => (
              <a key={f} className="btn" href={`/api/files/${f}`} target="_blank" rel="noreferrer">
                View page {i + 1}
              </a>
            ))}
            <Link href="/suppliers?add=1" className="btn">
              Add distributor
            </Link>
          </>
        }
      />
      <PurchaseEditor
        suppliers={suppliers}
        initial={{ supplierId: r.supplierId, supplierBillNo: r.billNo, billDate: r.billDate ?? today(), printedNet: String(r.printedTotals.net || ""), lines }}
        source={scan.source_type === "EXCEL" ? "EXCEL" : scan.source_type === "PDF" ? "SCAN_PDF" : "SCAN_IMAGE"}
        scanId={id}
        headerFlags={headerFlags}
        showMargin={can(ctx.role, "stock.cost")}
      />
    </>
  );
}
