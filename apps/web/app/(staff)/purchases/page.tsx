import Link from "next/link";
import { rows, sql, withTenant } from "@medstore/db";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { dateIN, inr } from "@/lib/format";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Purchases" };

const SOURCE: Record<string, string> = { MANUAL: "Typed", SCAN_IMAGE: "Photo scan", SCAN_PDF: "PDF scan", EXCEL: "Excel" };

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireStaff("purchases.manage");
  const q = ((await searchParams).q ?? "").trim();
  const list = await withTenant(ctx.tenantId, (tx) =>
    rows<{ id: string; supplier_bill_no: string; bill_date: string; supplier: string; net: string; source: string; items: number; status: string }>(
      tx,
      sql`SELECT p.id, p.supplier_bill_no, p.bill_date, sup.name AS supplier, p.net, p.source, p.status,
                 (SELECT count(*)::int FROM purchase_items pi WHERE pi.purchase_id = p.id) AS items
          FROM purchases p JOIN suppliers sup ON sup.id = p.supplier_id
          WHERE p.tenant_id = ${ctx.tenantId} AND p.branch_id = ${ctx.branchId}
            ${q ? sql`AND (p.supplier_bill_no ILIKE ${"%" + q + "%"} OR sup.name ILIKE ${"%" + q + "%"})` : sql``}
          ORDER BY p.bill_date DESC, p.created_at DESC LIMIT 200`,
    ),
  );
  return (
    <>
      <PageHeader
        title="Purchases"
        sub="Distributor bills. Saving a bill adds its stock."
        actions={
          <>
            <Link href="/purchases/scan" className="btn">
              Scan a bill
            </Link>
            <Link href="/purchases/new" className="btn btn-primary">
              Type a bill
            </Link>
          </>
        }
      />
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={q} className="input w-72" placeholder="Bill number or distributor" />
        <button className="btn">Search</button>
      </form>
      <Card>
        {list.length === 0 ? (
          <Empty>No purchase bills yet. Scan a photo of a distributor bill or type one in.</Empty>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Bill</th>
                <th>Date</th>
                <th>Distributor</th>
                <th>Items</th>
                <th>Entered by</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/purchases/${p.id}`} className="link font-medium">
                      {p.supplier_bill_no}
                    </Link>
                  </td>
                  <td>{dateIN(p.bill_date)}</td>
                  <td>{p.supplier}</td>
                  <td>{p.items}</td>
                  <td>
                    <Badge tone={p.source === "MANUAL" ? "slate" : "blue"}>{SOURCE[p.source] ?? p.source}</Badge>
                  </td>
                  <td className="num font-medium">{inr(p.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
