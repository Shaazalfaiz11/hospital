import { notFound } from "next/navigation";
import { formatExpiry } from "@medstore/calc";
import { DEFAULT_CATEGORIES } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { dateTimeIN, inr, shortQty } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";
import { MedicineForm, type MedicineValues } from "../MedicineForm";

export const metadata = { title: "Medicine" };

const MOVE_LABEL: Record<string, string> = {
  OPENING: "Opening stock",
  PURCHASE: "Purchase",
  SALE: "Sale",
  SALE_CANCEL: "Bill cancelled",
  SALE_RETURN: "Customer return",
  ADJUST: "Correction",
  DAMAGE: "Damaged",
  EXPIRE: "Expired",
  SUPPLIER_RETURN: "Returned to distributor",
};

export default async function MedicinePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff("stock.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        m: (MedicineValues & { id: string }) | null;
        batches: { id: string; batch_no: string; expiry_date: string; mrp_per_pack: string; unit_cost: string; qty_sellable: number | null; qty_blocked: number | null }[];
        moves: { created_at: string; type: string; bucket: string; qty_delta: number; balance_after: number; batch_no: string; reason: string | null; user_name: string | null }[];
        cats: { name: string }[];
      };
    }>(
      tx,
      sql`WITH saved AS (
            SELECT name, lower(name) AS key FROM medicine_categories WHERE tenant_id = ${ctx.tenantId}
          ), used AS (
            SELECT lower(trim(category)) AS key, min(trim(category)) AS name
            FROM medicines
            WHERE tenant_id = ${ctx.tenantId} AND is_active AND category IS NOT NULL AND trim(category) <> ''
            GROUP BY lower(trim(category))
          )
          SELECT json_build_object(
            'm', (SELECT to_json(m) FROM medicines m WHERE m.tenant_id = ${ctx.tenantId} AND m.id = ${id}),
            'batches', coalesce((
              SELECT json_agg(t ORDER BY t.expiry_date DESC) FROM (
                SELECT b.id, b.batch_no, b.expiry_date::text AS expiry_date, b.mrp_per_pack::text AS mrp_per_pack, b.unit_cost::text AS unit_cost, s.qty_sellable, s.qty_blocked
                FROM batches b LEFT JOIN stock s ON s.batch_id = b.id AND s.branch_id = ${ctx.branchId}
                WHERE b.medicine_id = ${id} ORDER BY b.expiry_date DESC LIMIT 50
              ) t
            ), '[]'::json),
            'moves', coalesce((
              SELECT json_agg(mv ORDER BY mv.created_at DESC) FROM (
                SELECT mv.created_at, mv.type, mv.bucket, mv.qty_delta, mv.balance_after, b.batch_no, mv.reason, u.name AS user_name
                FROM stock_moves mv JOIN batches b ON b.id = mv.batch_id LEFT JOIN users u ON u.id = mv.user_id
                WHERE mv.medicine_id = ${id} AND mv.branch_id = ${ctx.branchId} ORDER BY mv.created_at DESC LIMIT 100
              ) mv
            ), '[]'::json),
            'cats', coalesce((
              SELECT json_agg(json_build_object('name', coalesce(s.name, u.name)) ORDER BY lower(coalesce(s.name, u.name)))
              FROM saved s FULL OUTER JOIN used u ON u.key = s.key
            ), '[]'::json)
          ) AS payload`,
    );
    if (!r?.payload.m) return null;
    return { ...r.payload, m: r.payload.m };
  });
  if (!data) notFound();
  const { m, batches, moves, cats } = data;
  const categoryNames = [...new Set([...cats.map((c) => c.name), ...DEFAULT_CATEGORIES.map((c) => c.name)])].sort((a, b) =>
    a.localeCompare(b),
  );
  const showCost = can(ctx.role, "stock.cost");
  return (
    <>
      <PageHeader title={m.name} sub={[m.generic, m.strength, m.manufacturer].filter(Boolean).join(" · ")} />
      {can(ctx.role, "medicines.edit") ? (
        <Card title="Details" className="mb-5">
          <div className="p-4">
            <MedicineForm initial={m} categories={categoryNames} />
          </div>
        </Card>
      ) : null}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Batches">
          {batches.length === 0 ? (
            <Empty>No batches yet. Stock arrives through purchase bills.</Empty>
          ) : (
            <table className="tbl">
              <thead>
                <tr>
                  <th>Batch</th>
                  <th>Expiry</th>
                  <th className="num">MRP</th>
                  {showCost ? <th className="num">Cost/unit</th> : null}
                  <th className="num">Stock</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="font-mono text-xs">{b.batch_no}</td>
                    <td>{formatExpiry(b.expiry_date)}</td>
                    <td className="num">{inr(b.mrp_per_pack)}</td>
                    {showCost ? <td className="num">{Number(b.unit_cost).toFixed(2)}</td> : null}
                    <td className="num">
                      {shortQty(b.qty_sellable ?? 0, m.units_per_pack)}
                      {b.qty_blocked ? <div className="text-xs text-slate-500">+{b.qty_blocked} blocked</div> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="Stock history (last 100 changes)">
          {moves.length === 0 ? (
            <Empty>No stock changes yet.</Empty>
          ) : (
            <table className="tbl">
              <tbody>
                {moves.map((mv, i) => (
                  <tr key={i}>
                    <td className="text-xs whitespace-nowrap text-slate-500">{dateTimeIN(mv.created_at)}</td>
                    <td>
                      {MOVE_LABEL[mv.type] ?? mv.type} {mv.bucket === "BLOCKED" ? <Badge>blocked</Badge> : null}
                      <div className="text-xs text-slate-500">
                        {mv.batch_no}
                        {mv.user_name ? ` · ${mv.user_name}` : ""}
                        {mv.reason ? ` · ${mv.reason}` : ""}
                      </div>
                    </td>
                    <td className={`num font-medium ${mv.qty_delta < 0 ? "text-red-700" : "text-emerald-700"}`}>
                      {mv.qty_delta > 0 ? "+" : ""}
                      {mv.qty_delta}
                    </td>
                    <td className="num text-slate-500">{mv.balance_after}</td>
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
