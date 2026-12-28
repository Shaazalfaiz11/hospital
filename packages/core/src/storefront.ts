import { mrpPerUnit } from "@medstore/calc";
import { one, rows, sql, type Executor } from "@medstore/db";
import { today } from "./common";

export type Availability = "IN_STOCK" | "FEW_LEFT" | "OUT_OF_STOCK";

export interface PublicItem {
  id: string;
  name: string;
  generic: string | null;
  strength: string | null;
  manufacturer: string | null;
  category: string | null;
  schedule: "NONE" | "H" | "H1" | "X";
  unitsPerPack: number;
  packLabel: string;
  looseAllowed: boolean;
  mrpPerPack: string | null;
  mrpPerUnit: string | null;
  availability: Availability;
  /** H1/X medicines are shown but can only be bought at the store. */
  orderable: boolean;
  needsRx: boolean;
  maxUnits: number;
}

/** Live availability from sellable, unexpired stock. Never shows expired or damaged stock. */
/** Largest quantity (in packs) one online order may take per medicine; also hides exact stock from visitors. */
export const MAX_ONLINE_PACKS = 10;

export async function publicStock(
  ex: Executor,
  p: { tenantId: string; branchId: string; q?: string; ids?: string[]; fewLeftPacks: number; limit?: number },
): Promise<PublicItem[]> {
  const q = (p.q ?? "").trim().toLowerCase();
  const date = today();
  const filter = p.ids?.length
    ? sql`AND m.id IN ${p.ids}`
    : q
      ? sql`AND (lower(m.name) LIKE ${q + "%"} OR m.search_text LIKE ${"%" + q + "%"} OR ${q} <% m.search_text)`
      : sql`AND (st.qty > 0 OR m.in_built = true)`;
  const order = q ? sql`ORDER BY (lower(m.name) LIKE ${q + "%"}) DESC, word_similarity(${q}, m.search_text) DESC, m.name` : sql`ORDER BY m.name`;
  const list = await rows<{
    id: string;
    name: string;
    generic: string | null;
    strength: string | null;
    manufacturer: string | null;
    category: string | null;
    schedule: "NONE" | "H" | "H1" | "X";
    units_per_pack: number;
    pack_label: string;
    loose_allowed: boolean;
    in_built: boolean;
    qty: number | null;
    mrp_per_pack: string | null;
  }>(
    ex,
    sql`WITH st AS (
          SELECT s.medicine_id, sum(s.qty_sellable)::int AS qty
          FROM stock s
          WHERE s.tenant_id = ${p.tenantId} AND s.branch_id = ${p.branchId} AND s.qty_sellable > 0 AND s.expiry_date >= ${date}
          GROUP BY s.medicine_id
        ), fefo AS (
          SELECT DISTINCT ON (s.medicine_id) s.medicine_id, b.mrp_per_pack
          FROM stock s JOIN batches b ON b.id = s.batch_id
          WHERE s.tenant_id = ${p.tenantId} AND s.branch_id = ${p.branchId} AND s.qty_sellable > 0 AND s.expiry_date >= ${date}
          ORDER BY s.medicine_id, b.expiry_date, b.created_at
        )
        SELECT m.id, m.name, m.generic, m.strength, m.manufacturer, m.category, m.schedule, m.units_per_pack, m.pack_label, m.loose_allowed, m.in_built,
               st.qty, fefo.mrp_per_pack
        FROM medicines m
        LEFT JOIN st ON st.medicine_id = m.id
        LEFT JOIN fefo ON fefo.medicine_id = m.id
        WHERE m.tenant_id = ${p.tenantId} AND m.is_active AND m.show_on_website = true ${filter}
        ${order}
        LIMIT ${p.limit ?? 40}`,
  );
  return list.map((r) => {
    const qty = r.qty ?? 0;
    const availability: Availability =
      qty > 0
        ? qty <= p.fewLeftPacks * r.units_per_pack
          ? "FEW_LEFT"
          : "IN_STOCK"
        : r.in_built
          ? "IN_STOCK"
          : "OUT_OF_STOCK";
    return {
      id: r.id,
      name: r.name,
      generic: r.generic,
      strength: r.strength,
      manufacturer: r.manufacturer,
      category: r.category,
      schedule: r.schedule,
      unitsPerPack: r.units_per_pack,
      packLabel: r.pack_label,
      looseAllowed: r.loose_allowed,
      mrpPerPack: r.mrp_per_pack,
      mrpPerUnit: r.mrp_per_pack ? mrpPerUnit(r.mrp_per_pack, r.units_per_pack).toFixed(2) : null,
      availability,
      orderable: r.schedule !== "H1" && r.schedule !== "X" && qty > 0,
      needsRx: r.schedule === "H",
      // Public pages never reveal the real stock depth: the most one order can take is capped.
      maxUnits: Math.min(qty, MAX_ONLINE_PACKS * r.units_per_pack),
    };
  });
}

export async function lastStockRecord(ex: Executor, branchId: string) {
  return one<{ record_date: string; recorded_at: string }>(
    ex,
    sql`SELECT record_date, recorded_at FROM stock_records WHERE branch_id = ${branchId} ORDER BY record_date DESC LIMIT 1`,
  );
}
