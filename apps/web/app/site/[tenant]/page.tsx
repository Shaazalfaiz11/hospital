import { mrpPerUnit } from "@medstore/calc";
import { DEFAULT_CATEGORIES, MAX_ONLINE_PACKS, today, type Availability, type PublicItem } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { getStoreBundle } from "@/lib/customer";
import { dateIN } from "@/lib/format";
import { PortalClient } from "./PortalClient";

export default async function StoreHome({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const { store, logo, licences: rawLicences, pharmacists } = await getStoreBundle(tenant);
  const date = today();

  const { items, categories } = await withTenant(store.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        items: {
          id: string; name: string; generic: string | null; strength: string | null; manufacturer: string | null;
          category: string | null; schedule: "NONE" | "H" | "H1" | "X"; units_per_pack: number; pack_label: string;
          loose_allowed: boolean; in_built: boolean; qty: number | null; mrp_per_pack: string | null;
        }[];
        cats: { id: string | null; name: string; color: string | null; count: number }[];
      };
    }>(
      tx,
      sql`WITH st AS (
            SELECT s.medicine_id, sum(s.qty_sellable)::int AS qty
            FROM stock s
            WHERE s.tenant_id = ${store.tenantId} AND s.branch_id = ${store.branch.id} AND s.qty_sellable > 0 AND s.expiry_date >= ${date}
            GROUP BY s.medicine_id
          ), fefo AS (
            SELECT DISTINCT ON (s.medicine_id) s.medicine_id, b.mrp_per_pack::text AS mrp_per_pack
            FROM stock s JOIN batches b ON b.id = s.batch_id
            WHERE s.tenant_id = ${store.tenantId} AND s.branch_id = ${store.branch.id} AND s.qty_sellable > 0 AND s.expiry_date >= ${date}
            ORDER BY s.medicine_id, b.expiry_date, b.created_at
          ), saved AS (
            SELECT id, name, color, lower(name) AS key FROM medicine_categories WHERE tenant_id = ${store.tenantId}
          ), used AS (
            SELECT lower(trim(category)) AS key, min(trim(category)) AS name, count(*)::int AS n
            FROM medicines
            WHERE tenant_id = ${store.tenantId} AND is_active AND show_on_website = true AND category IS NOT NULL AND trim(category) <> ''
            GROUP BY lower(trim(category))
          )
          SELECT json_build_object(
            'items', coalesce((
              SELECT json_agg(t ORDER BY lower(t.name)) FROM (
                SELECT m.id, m.name, m.generic, m.strength, m.manufacturer, m.category, m.schedule, m.units_per_pack, m.pack_label, m.loose_allowed, m.in_built,
                       st.qty, fefo.mrp_per_pack
                FROM medicines m
                LEFT JOIN st ON st.medicine_id = m.id
                LEFT JOIN fefo ON fefo.medicine_id = m.id
                WHERE m.tenant_id = ${store.tenantId} AND m.is_active AND m.show_on_website = true AND (st.qty > 0 OR m.in_built = true)
                ORDER BY lower(m.name) LIMIT 300
              ) t
            ), '[]'::json),
            'cats', coalesce((
              SELECT json_agg(json_build_object(
                'id', s.id, 'name', coalesce(s.name, u.name), 'color', s.color, 'count', coalesce(u.n, 0)::int
              ) ORDER BY lower(coalesce(s.name, u.name)))
              FROM saved s FULL OUTER JOIN used u ON u.key = s.key
            ), '[]'::json)
          ) AS payload`,
    );
    const p = r!.payload;
    const mappedItems: PublicItem[] = p.items.map((row) => {
      const qty = row.qty ?? 0;
      const availability: Availability =
        qty > 0
          ? qty <= store.settings.fewLeftPacks * row.units_per_pack
            ? "FEW_LEFT"
            : "IN_STOCK"
          : row.in_built
            ? "IN_STOCK"
            : "OUT_OF_STOCK";
      return {
        id: row.id,
        name: row.name,
        generic: row.generic,
        strength: row.strength,
        manufacturer: row.manufacturer,
        category: row.category,
        schedule: row.schedule,
        unitsPerPack: row.units_per_pack,
        packLabel: row.pack_label,
        looseAllowed: row.loose_allowed,
        mrpPerPack: row.mrp_per_pack,
        mrpPerUnit: row.mrp_per_pack ? mrpPerUnit(row.mrp_per_pack, row.units_per_pack).toFixed(2) : null,
        availability,
        orderable: row.schedule !== "H1" && row.schedule !== "X" && qty > 0,
        needsRx: row.schedule === "H",
        maxUnits: Math.min(qty, MAX_ONLINE_PACKS * row.units_per_pack),
      };
    });
    const mappedCats = p.cats.map((c) => {
      const preset = !c.id ? DEFAULT_CATEGORIES.find((d) => d.name.toLowerCase() === c.name.toLowerCase()) : null;
      return { name: c.name, count: c.count, color: c.color ?? preset?.color ?? "blue" };
    });
    return { items: mappedItems, categories: mappedCats };
  });

  const todayIso = new Date().toISOString().slice(0, 10);
  const licences = rawLicences.map((l) => ({
    ...l,
    validLabel: l.valid_to ? dateIN(l.valid_to) : "Active",
    expired: l.valid_to ? l.valid_to < todayIso : false,
  }));

  const lastUpdated = new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date());

  return (
    <PortalClient
      slug={tenant}
      storeName={store.name}
      tagline={store.site.tagline}
      logo={logo}
      phone={store.site.phone}
      whatsapp={store.site.whatsapp}
      reviewUrl={store.site.google_review_url || store.site.map_url}
      gstin={store.gstin}
      branchName={store.branch.name}
      branchAddress={store.branch.address}
      lastUpdated={lastUpdated}
      licences={licences}
      pharmacists={pharmacists}
      categories={categories.map((c) => ({ name: c.name, count: c.count, color: c.color }))}
      initialItems={items.map((i) => ({ ...i, maxUnits: i.orderable ? i.maxUnits : 0 }))}
    />
  );
}
