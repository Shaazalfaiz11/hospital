import { today } from "@medstore/core";
import { rows, sql } from "@medstore/db";
import { staffRoute } from "@/lib/api";

export interface PosBatch {
  id: string;
  batch_no: string;
  expiry_date: string;
  mrp_per_pack: string;
  qty: number;
}
export interface PosItem {
  id: string;
  name: string;
  generic: string | null;
  strength: string | null;
  manufacturer: string | null;
  schedule: "NONE" | "H" | "H1" | "X";
  units_per_pack: number;
  pack_label: string;
  loose_allowed: boolean;
  gst_rate: string;
  stock: number;
  batches: PosBatch[];
}

/** Counter search: name prefix, generic/fuzzy match or exact barcode, with FEFO batches in stock. */
export const GET = staffRoute("sales.create", async ({ ctx, req, tx }) => {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 60);
  const ids = req.nextUrl.searchParams.get("ids");
  if (!q && !ids) return { items: [] };
  const date = today();
  const filter = ids
    ? sql`AND m.id IN ${ids.split(",").filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 50)}`
    : sql`AND (lower(m.name) LIKE ${q + "%"} OR m.search_text LIKE ${"%" + q + "%"} OR ${q} <% m.search_text
             OR m.id IN (SELECT medicine_id FROM medicine_barcodes WHERE tenant_id = ${ctx.tenantId} AND barcode = ${q}))`;
  const items = await tx((t) =>
    rows<PosItem>(
      t,
      sql`SELECT m.id, m.name, m.generic, m.strength, m.manufacturer, m.schedule, m.units_per_pack, m.pack_label, m.loose_allowed, m.gst_rate,
                 coalesce(b.stock, 0)::int AS stock, coalesce(b.batches, '[]'::json) AS batches
          FROM medicines m
          LEFT JOIN LATERAL (
            SELECT sum(s.qty_sellable) AS stock,
                   json_agg(json_build_object('id', bt.id, 'batch_no', bt.batch_no, 'expiry_date', bt.expiry_date, 'mrp_per_pack', bt.mrp_per_pack, 'qty', s.qty_sellable)
                            ORDER BY bt.expiry_date, bt.created_at) AS batches
            FROM stock s JOIN batches bt ON bt.id = s.batch_id
            WHERE s.medicine_id = m.id AND s.branch_id = ${ctx.branchId} AND s.qty_sellable > 0 AND bt.expiry_date >= ${date}
          ) b ON true
          WHERE m.tenant_id = ${ctx.tenantId} AND m.is_active ${filter}
          ORDER BY (coalesce(b.stock, 0) > 0) DESC, ${q ? sql`(lower(m.name) LIKE ${q + "%"}) DESC, word_similarity(${q}, m.search_text) DESC,` : sql``} m.name
          LIMIT 12`,
    ),
  );
  return { items };
});
