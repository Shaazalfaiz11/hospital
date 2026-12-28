import Link from "next/link";
import { BUILT_IN_MEDICINES_240, DEFAULT_CATEGORIES, today } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { IconSearch, IconTag } from "@/components/icons";
import { Badge, Card, Empty, PageHeader, ScheduleBadge } from "@/components/ui";
import { shortQty } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";
import { AddMedicineTrigger } from "./AddMedicineTrigger";
import { CatalogActions } from "./CatalogActions";
import { WebsiteToggle } from "./WebsiteToggle";

export const metadata = { title: "Medicines" };

const PAGE_SIZE = 50;

export default async function MedicinesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; add?: string; inactive?: string; category?: string; view?: string; page?: string }>;
}) {
  const ctx = await requireStaff("stock.view");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const cat = (sp.category ?? "").trim();
  const view = (sp.view ?? "").trim();
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const offset = (page - 1) * PAGE_SIZE;
  const date = today();

  const viewFilter =
    view === "builtin"
      ? sql`AND m.in_built = true`
      : view === "present"
        ? sql`AND m.show_on_website = true`
        : view === "hidden"
          ? sql`AND m.show_on_website = false`
          : sql``;

  const whereClause = sql`m.tenant_id = ${ctx.tenantId} ${sp.inactive ? sql`` : sql`AND m.is_active`}
    ${q ? sql`AND (m.search_text LIKE ${"%" + q + "%"} OR ${q} <% m.search_text)` : sql``}
    ${cat ? sql`AND lower(trim(coalesce(m.category, ''))) = lower(${cat})` : sql``}
    ${viewFilter}`;

  const { list, totalMatched, cats, builtInCount, presentCount } = await withTenant(ctx.tenantId, async (tx) => {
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
          in_built: boolean;
          show_on_website: boolean;
          is_active: boolean;
          stock: number;
          batches: number;
        }[];
        totalMatched: number;
        cats: { id: string | null; name: string; count: number }[];
        builtInCount: number;
        presentCount: number;
      };
    }>(
      tx,
      sql`WITH st AS (
            SELECT s.medicine_id, sum(s.qty_sellable)::int AS qty, count(*)::int AS n
            FROM stock s
            WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} AND s.qty_sellable > 0 AND s.expiry_date >= ${date}
            GROUP BY s.medicine_id
          ), saved AS (
            SELECT id, name, lower(name) AS key FROM medicine_categories WHERE tenant_id = ${ctx.tenantId}
          ), used AS (
            SELECT lower(trim(category)) AS key, min(trim(category)) AS name, count(*)::int AS n
            FROM medicines
            WHERE tenant_id = ${ctx.tenantId} AND is_active AND category IS NOT NULL AND trim(category) <> ''
            GROUP BY lower(trim(category))
          )
          SELECT json_build_object(
            'builtInCount', (SELECT count(*)::int FROM medicines WHERE tenant_id = ${ctx.tenantId} AND in_built = true AND is_active = true),
            'presentCount', (SELECT count(*)::int FROM medicines WHERE tenant_id = ${ctx.tenantId} AND show_on_website = true AND is_active = true),
            'totalMatched', (SELECT count(*)::int FROM medicines m WHERE ${whereClause}),
            'list', coalesce((
              SELECT json_agg(t ORDER BY lower(t.name)) FROM (
                SELECT m.id, m.name, m.generic, m.strength, m.manufacturer, m.category, m.schedule, m.units_per_pack,
                       m.gst_rate::text AS gst_rate, m.min_stock, m.in_built, m.show_on_website, m.is_active,
                       coalesce(st.qty, 0)::int AS stock, coalesce(st.n, 0)::int AS batches
                FROM medicines m
                LEFT JOIN st ON st.medicine_id = m.id
                WHERE ${whereClause}
                ORDER BY lower(m.name)
                LIMIT ${PAGE_SIZE} OFFSET ${offset}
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

  const totalPages = Math.max(1, Math.ceil(totalMatched / PAGE_SIZE));
  const categoryNames = [...new Set([...cats.map((c) => c.name), ...DEFAULT_CATEGORIES.map((c) => c.name)])].sort((a, b) =>
    a.localeCompare(b),
  );
  const canEdit = can(ctx.role, "medicines.edit");

  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (cat) params.set("category", cat);
    if (view) params.set("view", view);
    if (sp.inactive) params.set("inactive", "1");
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `/medicines?${qs}` : "/medicines";
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Medicines"
        sub={
          cat
            ? `Showing ${list.length} of ${totalMatched} medicines in ${cat}`
            : `Manage your pharmacy catalogue (${totalMatched} medicine${totalMatched === 1 ? "" : "s"})`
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

      {/* Built-in 240 Medicines Loader + Bulk Toggle */}
      <CatalogActions
        builtInCount={builtInCount}
        targetTotal={BUILT_IN_MEDICINES_240.length}
        presentCount={presentCount}
        category={cat}
        canEdit={canEdit}
      />

      {/* Toolbar Card */}
      <div className="card p-4">
        <form className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-60 flex-1">
            <IconSearch className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input name="q" defaultValue={q} className="input h-10 pl-10" placeholder="Search by name, salt or company…" />
          </div>
          <select name="category" defaultValue={cat} className="input h-10 w-48" aria-label="Filter by category">
            <option value="">All categories</option>
            {cats.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>
          <select name="view" defaultValue={view} className="input h-10 w-44" aria-label="Filter by customer site visibility">
            <option value="">All medicines</option>
            <option value="builtin">Built-in 240 only</option>
            <option value="present">Present on site (Yes)</option>
            <option value="hidden">Hidden from site (No)</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <input type="checkbox" name="inactive" value="1" defaultChecked={Boolean(sp.inactive)} className="h-4 w-4 rounded accent-[#c9f15a]" />
            Include inactive
          </label>
          <button className="btn">Filter</button>
          {cat || q || view ? (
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
            href={q ? `/medicines?q=${encodeURIComponent(q)}${view ? `&view=${encodeURIComponent(view)}` : ""}` : view ? `/medicines?view=${encodeURIComponent(view)}` : "/medicines"}
            className={`badge transition ${!cat ? "border-accent bg-accent text-[#003032] font-semibold" : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"}`}
          >
            All
          </Link>
          {cats.slice(0, 12).map((c) => {
            const active = cat.toLowerCase() === c.name.toLowerCase();
            return (
              <Link
                key={c.name}
                href={`/medicines?category=${encodeURIComponent(c.name)}${q ? `&q=${encodeURIComponent(q)}` : ""}${view ? `&view=${encodeURIComponent(view)}` : ""}`}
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
              ? `No medicines in "${cat}" yet. Click Load 240 Built-in Medicines or Add Medicine.`
              : "No medicines yet. Click Load 240 Built-in Medicines above, Add Medicine, or import opening stock."}
          </Empty>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Category</th>
                    <th>Company</th>
                    <th>Present on Site</th>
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
                      <td>
                        <WebsiteToggle
                          id={m.id}
                          initialVisible={m.show_on_website}
                          inBuilt={m.in_built}
                          canEdit={canEdit}
                        />
                      </td>
                      <td className="tabular-nums">{m.units_per_pack}</td>
                      <td className="num">{Number(m.gst_rate)}%</td>
                      <td className={`num font-semibold ${m.min_stock && m.stock <= m.min_stock ? "text-warning" : ""}`}>
                        {m.stock ? shortQty(m.stock, m.units_per_pack) : <Badge tone={m.show_on_website && m.in_built ? "green" : "red"}>{m.show_on_website && m.in_built ? "Listed" : "0"}</Badge>}
                        {m.batches > 1 ? <div className="text-xs font-normal text-muted-foreground">{m.batches} batches</div> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                <span>
                  Showing <b>{offset + 1}</b>–<b>{offset + list.length}</b> of <b>{totalMatched}</b> medicines (Page {page} of {totalPages})
                </span>
                <div className="flex items-center gap-2">
                  {page > 1 ? (
                    <Link href={pageHref(page - 1)} className="btn btn-sm">
                      ← Previous
                    </Link>
                  ) : (
                    <span className="btn btn-sm pointer-events-none opacity-40">← Previous</span>
                  )}
                  {page < totalPages ? (
                    <Link href={pageHref(page + 1)} className="btn btn-sm">
                      Next →
                    </Link>
                  ) : (
                    <span className="btn btn-sm pointer-events-none opacity-40">Next →</span>
                  )}
                </div>
              </div>
            ) : null}
          </>
        )}
      </Card>
    </div>
  );
}
