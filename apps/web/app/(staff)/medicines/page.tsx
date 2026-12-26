import Link from "next/link";
import { DEFAULT_CATEGORIES, today } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { IconSearch, IconTag } from "@/components/icons";
import { Badge, Card, Empty, PageHeader, ScheduleBadge } from "@/components/ui";
import { shortQty } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";
import { AddMedicineTrigger } from "./AddMedicineTrigger";

export const metadata = { title: "Medicines" };

export default async function MedicinesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; add?: string; inactive?: string; category?: string }>;
}) {
  const ctx = await requireStaff("stock.view");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const cat = (sp.category ?? "").trim();
  const date = today();

  const { list, cats } = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        list: {
          id: string;
          name: string;
          generic: string | null;
          strength: string | null;
          manufacturer: string | null;
          category: string | null;
          schedule: string;
          units_per_pack: number;
          gst_rate: string;
          min_stock: number;
          is_active: boolean;
          stock: number;
          batches: number;
        }[];
        cats: { id: string | null; name: string; count: number }[];
      };
    }>(
      tx,
      sql`WITH saved AS (
            SELECT id, name, lower(name) AS key FROM medicine_categories WHERE tenant_id = ${ctx.tenantId}
          ), used AS (
            SELECT lower(trim(category)) AS key, min(trim(category)) AS name, count(*)::int AS n
            FROM medicines
            WHERE tenant_id = ${ctx.tenantId} AND is_active AND category IS NOT NULL AND trim(category) <> ''
            GROUP BY lower(trim(category))
          )
          SELECT json_build_object(
            'list', coalesce((
              SELECT json_agg(t ORDER BY t.name) FROM (
                SELECT m.id, m.name, m.generic, m.strength, m.manufacturer, m.category, m.schedule, m.units_per_pack,
                       m.gst_rate::text AS gst_rate, m.min_stock, m.is_active,
                       coalesce(st.qty, 0)::int AS stock, coalesce(st.n, 0)::int AS batches
                FROM medicines m
                LEFT JOIN LATERAL (SELECT sum(s.qty_sellable) AS qty, count(*) FILTER (WHERE s.qty_sellable > 0) AS n FROM stock s
                                   WHERE s.medicine_id = m.id AND s.branch_id = ${ctx.branchId} AND s.expiry_date >= ${date}) st ON true
                WHERE m.tenant_id = ${ctx.tenantId} ${sp.inactive ? sql`` : sql`AND m.is_active`}
                  ${q ? sql`AND (m.search_text LIKE ${"%" + q + "%"} OR ${q} <% m.search_text)` : sql``}
                  ${cat ? sql`AND lower(trim(coalesce(m.category, ''))) = lower(${cat})` : sql``}
                ORDER BY m.name LIMIT 500
              ) t
            ), '[]'::json),
            'cats', coalesce((
              SELECT json_agg(json_build_object('id', s.id, 'name', coalesce(s.name, u.name), 'count', coalesce(u.n, 0)::int) ORDER BY lower(coalesce(s.name, u.name)))
              FROM saved s FULL OUTER JOIN used u ON u.key = s.key
            ), '[]'::json)
          ) AS payload`,
    );
    return r!.payload;
  });

  // Merge saved categories with default suggestions so Add Medicine always offers helpful categories right away
  const categoryNames = [...new Set([...cats.map((c) => c.name), ...DEFAULT_CATEGORIES.map((c) => c.name)])].sort((a, b) =>
    a.localeCompare(b),
  );
  const canEdit = can(ctx.role, "medicines.edit");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Medicines"
        sub={
          cat
            ? `Showing ${list.length} medicine${list.length === 1 ? "" : "s"} in ${cat}`
            : `Manage your pharmacy catalogue (${list.length}${list.length === 500 ? "+" : ""} medicines)`
        }
        actions={
          <>
            <Link href="/medicines/categories" className="btn">
              <IconTag className="h-4 w-4" />
              Categories
            </Link>
            {canEdit && can(ctx.role, "stock.adjust") ? (
              <Link href="/medicines/opening" className="btn">
                Import stock
              </Link>
            ) : null}
            {canEdit ? <AddMedicineTrigger categories={categoryNames} defaultOpen={Boolean(sp.add)} disabled={!ctx.subscriptionActive} /> : null}
          </>
        }
      />

      {/* Toolbar Card matching PharmaLy */}
      <div className="card p-4">
        <form className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-60 flex-1">
            <IconSearch className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input name="q" defaultValue={q} className="input h-10 pl-10" placeholder="Search by name, salt or company…" />
          </div>
          <select name="category" defaultValue={cat} className="input h-10 w-52" aria-label="Filter by category">
            <option value="">All categories</option>
            {cats.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <input type="checkbox" name="inactive" value="1" defaultChecked={Boolean(sp.inactive)} className="h-4 w-4 rounded accent-[#c9f15a]" />
            Include inactive
          </label>
          <button className="btn">Filter</button>
          {cat || q ? (
            <Link href="/medicines" className="btn btn-ghost btn-sm">
              Clear
            </Link>
          ) : null}
        </form>
      </div>

      {/* Category quick chips */}
      {cats.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={q ? `/medicines?q=${encodeURIComponent(q)}` : "/medicines"}
            className={`badge transition ${!cat ? "border-accent bg-accent text-[#003032] font-semibold" : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"}`}
          >
            All
          </Link>
          {cats.slice(0, 12).map((c) => {
            const active = cat.toLowerCase() === c.name.toLowerCase();
            return (
              <Link
                key={c.name}
                href={`/medicines?category=${encodeURIComponent(c.name)}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                className={`badge transition ${active ? "border-accent bg-accent text-[#003032] font-semibold" : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"}`}
              >
                {c.name} <span className="ml-1 opacity-70">{c.count}</span>
              </Link>
            );
          })}
        </div>
      ) : null}

      <Card>
        {list.length === 0 ? (
          <Empty>
            {cat
              ? `No medicines in "${cat}" yet. Click Add Medicine to create one.`
              : "No medicines yet. Click Add Medicine, import opening stock, or they get created as you enter purchase bills."}
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Category</th>
                  <th>Company</th>
                  <th>Pack</th>
                  <th className="num">GST</th>
                  <th className="num">Stock</th>
                </tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id} className={m.is_active ? "" : "opacity-60"}>
                    <td>
                      <Link href={`/medicines/${m.id}`} className="link font-semibold">
                        {m.name}
                      </Link>{" "}
                      <ScheduleBadge schedule={m.schedule} /> {m.is_active ? null : <Badge>Inactive</Badge>}
                      {m.generic || m.strength ? (
                        <div className="text-xs text-muted-foreground">{[m.generic, m.strength].filter(Boolean).join(" · ")}</div>
                      ) : null}
                    </td>
                    <td>
                      {m.category ? (
                        <Link href={`/medicines?category=${encodeURIComponent(m.category)}`}>
                          <Badge tone="slate">{m.category}</Badge>
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="text-muted-foreground">{m.manufacturer ?? "—"}</td>
                    <td className="tabular-nums">{m.units_per_pack}</td>
                    <td className="num">{Number(m.gst_rate)}%</td>
                    <td className={`num font-semibold ${m.min_stock && m.stock <= m.min_stock ? "text-warning" : ""}`}>
                      {m.stock ? shortQty(m.stock, m.units_per_pack) : <Badge tone="red">0</Badge>}
                      {m.batches > 1 ? <div className="text-xs font-normal text-muted-foreground">{m.batches} batches</div> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
