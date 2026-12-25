import Decimal from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };
export type Num = Decimal.Value;

export const D = (v: Num | null | undefined): Decimal => new Decimal(v ?? 0);
export const round2 = (v: Num): Decimal => D(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
export const round4 = (v: Num): Decimal => D(v).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
/** Money string for Postgres numeric(14,2). */
export const m2 = (v: Num): string => round2(v).toFixed(2);
/** Unit price/cost string for numeric(14,4). */
export const m4 = (v: Num): string => round4(v).toFixed(4);
export const sum = (vals: Num[]): Decimal => vals.reduce<Decimal>((a, b) => a.plus(D(b)), D(0));

export function formatINR(v: Num): string {
  const n = round2(v).toNumber();
  return "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ---------------------------------------------------------------------------
// GST: MRP is GST-inclusive.
//   taxable = round2(net × 100 / (100 + rate)), gst = net − taxable,
//   cgst = round2(gst / 2), sgst = gst − cgst
// ---------------------------------------------------------------------------
export interface GstSplit {
  net: Decimal;
  taxable: Decimal;
  gst: Decimal;
  cgst: Decimal;
  sgst: Decimal;
}

export function splitInclusiveGst(net: Num, rate: Num): GstSplit {
  const n = round2(net);
  const taxable = round2(n.times(100).dividedBy(D(100).plus(D(rate))));
  const gst = n.minus(taxable);
  const cgst = round2(gst.dividedBy(2));
  const sgst = gst.minus(cgst);
  return { net: n, taxable, gst, cgst, sgst };
}

/** For purchases: rate is GST-exclusive. */
export function addExclusiveGst(taxable: Num, rate: Num) {
  const t = round2(taxable);
  const gst = round2(t.times(D(rate)).dividedBy(100));
  return { taxable: t, gst, total: t.plus(gst) };
}

// ---------------------------------------------------------------------------
// Quantities are stored in base units (tablets). "2+4" = 2 strips + 4 tablets.
// ---------------------------------------------------------------------------
export function parseQty(input: string, unitsPerPack: number): number | null {
  const s = input.trim();
  if (!s) return null;
  const m = /^(\d+)\s*(?:\+\s*(\d+))?$/.exec(s);
  if (m) {
    const packs = Number(m[1]);
    const loose = m[2] ? Number(m[2]) : 0;
    return packs * unitsPerPack + loose;
  }
  // "4t" / "4 tab" = loose tablets only
  const loose = /^(\d+)\s*(?:t|tab|tabs|u)$/i.exec(s);
  if (loose) return Number(loose[1]);
  return null;
}

export function formatQty(units: number, unitsPerPack: number, packWord = "strip"): string {
  if (unitsPerPack <= 1) return `${units}`;
  const packs = Math.floor(Math.abs(units) / unitsPerPack);
  const loose = Math.abs(units) % unitsPerPack;
  const sign = units < 0 ? "-" : "";
  const parts: string[] = [];
  if (packs) parts.push(`${packs} ${packWord}${packs === 1 ? "" : "s"}`);
  if (loose) parts.push(`${loose} tab${loose === 1 ? "" : "s"}`);
  return sign + (parts.join(" + ") || "0");
}

export function shortQty(units: number, unitsPerPack: number): string {
  if (unitsPerPack <= 1) return `${units}`;
  const packs = Math.floor(units / unitsPerPack);
  const loose = units % unitsPerPack;
  return loose ? `${packs}+${loose}` : `${packs}`;
}

// ---------------------------------------------------------------------------
// Sale line maths (same code in the browser and on the server)
// ---------------------------------------------------------------------------
export interface SaleLineInput {
  qty: number; // base units
  mrpPerPack: Num;
  unitsPerPack: number;
  discountPct: Num;
  gstRate: Num;
  /** Optional explicit unit price (≤ MRP per unit). Defaults to MRP per unit. */
  unitPrice?: Num | null;
}

export interface SaleLineResult {
  mrpPerUnit: Decimal;
  unitPrice: Decimal;
  gross: Decimal; // qty × unit price, before discount
  discount: Decimal;
  net: Decimal;
  taxable: Decimal;
  gst: Decimal;
  cgst: Decimal;
  sgst: Decimal;
}

export function mrpPerUnit(mrpPerPack: Num, unitsPerPack: number): Decimal {
  return round4(D(mrpPerPack).dividedBy(Math.max(1, unitsPerPack)));
}

export function calcSaleLine(i: SaleLineInput): SaleLineResult {
  const mpu = mrpPerUnit(i.mrpPerPack, i.unitsPerPack);
  const unitPrice = i.unitPrice != null ? round4(i.unitPrice) : mpu;
  const gross = round2(unitPrice.times(i.qty));
  const discount = round2(gross.times(D(i.discountPct)).dividedBy(100));
  const net = gross.minus(discount);
  const g = splitInclusiveGst(net, i.gstRate);
  return { mrpPerUnit: mpu, unitPrice, gross, discount, net, taxable: g.taxable, gst: g.gst, cgst: g.cgst, sgst: g.sgst };
}

export interface BillTotals {
  gross: Decimal;
  discount: Decimal;
  taxable: Decimal;
  gst: Decimal;
  cgst: Decimal;
  sgst: Decimal;
  subtotal: Decimal; // sum of line nets
  roundOff: Decimal;
  net: Decimal; // amount payable
}

export function calcBillTotals(lines: SaleLineResult[], roundToRupee: boolean): BillTotals {
  const gross = sum(lines.map((l) => l.gross));
  const discount = sum(lines.map((l) => l.discount));
  const taxable = sum(lines.map((l) => l.taxable));
  const gst = sum(lines.map((l) => l.gst));
  const cgst = sum(lines.map((l) => l.cgst));
  const sgst = sum(lines.map((l) => l.sgst));
  const subtotal = sum(lines.map((l) => l.net));
  const net = roundToRupee ? subtotal.toDecimalPlaces(0, Decimal.ROUND_HALF_UP) : subtotal;
  return { gross, discount, taxable, gst, cgst, sgst, subtotal, roundOff: net.minus(subtotal), net };
}

// ---------------------------------------------------------------------------
// Purchase line maths. Rate is per pack, GST-exclusive.
// ---------------------------------------------------------------------------
export interface PurchaseLineInput {
  qtyPacks: number;
  freePacks: number;
  ratePerPack: Num;
  discountPct: Num;
  gstRate: Num;
  unitsPerPack: number;
}

export function calcPurchaseLine(i: PurchaseLineInput) {
  const gross = round2(D(i.ratePerPack).times(i.qtyPacks));
  const discount = round2(gross.times(D(i.discountPct)).dividedBy(100));
  const { taxable, gst, total } = addExclusiveGst(gross.minus(discount), i.gstRate);
  const units = (i.qtyPacks + i.freePacks) * Math.max(1, i.unitsPerPack);
  // Real cost per unit: taxable value spread over paid + free units, so free goods lower cost.
  const unitCost = units > 0 ? round4(taxable.dividedBy(units)) : D(0);
  return { gross, discount, taxable, gst, total, units, unitCost };
}

/** Weighted average cost when new units of the same batch arrive. */
export function weightedAvgCost(oldQty: number, oldCost: Num, newQty: number, newCost: Num): Decimal {
  const total = oldQty + newQty;
  if (total <= 0) return round4(newCost);
  return round4(D(oldCost).times(Math.max(0, oldQty)).plus(D(newCost).times(newQty)).dividedBy(total));
}

export function marginPct(mrpPerPack: Num, ratePerPack: Num, gstRate: Num): Decimal {
  const mrpEx = D(mrpPerPack).times(100).dividedBy(D(100).plus(D(gstRate)));
  if (mrpEx.isZero()) return D(0);
  return round2(mrpEx.minus(D(ratePerPack)).dividedBy(mrpEx).times(100));
}

// ---------------------------------------------------------------------------
// FEFO allocation preview (server does the real allocation under row locks)
// ---------------------------------------------------------------------------
export interface FefoBatch {
  batchId: string;
  expiryDate: string; // YYYY-MM-DD
  qty: number;
}

export function allocateFefo(batches: FefoBatch[], qty: number, today: string) {
  const sorted = [...batches]
    .filter((b) => b.expiryDate >= today && b.qty > 0)
    .sort((a, b) => (a.expiryDate < b.expiryDate ? -1 : a.expiryDate > b.expiryDate ? 1 : 0));
  const picks: { batchId: string; qty: number }[] = [];
  let left = qty;
  for (const b of sorted) {
    if (left <= 0) break;
    const take = Math.min(left, b.qty);
    picks.push({ batchId: b.batchId, qty: take });
    left -= take;
  }
  return { picks, short: left };
}

// ---------------------------------------------------------------------------
// Distributor order suggestion: max(min_stock × 2 − stock, 1 pack), in packs
// ---------------------------------------------------------------------------
export function suggestOrderPacks(minStockUnits: number, stockUnits: number, unitsPerPack: number): number {
  const upp = Math.max(1, unitsPerPack);
  const units = Math.max(minStockUnits * 2 - stockUnits, upp);
  return Math.ceil(units / upp);
}

// ---------------------------------------------------------------------------
// Dates (business dates are IST)
// ---------------------------------------------------------------------------
export function istDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Indian financial year label for a YYYY-MM-DD date, e.g. "2026-27". */
export function financialYear(date: string): string {
  const [y, mo] = date.split("-").map(Number);
  const start = mo >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** "MM/YY" or "MM/YYYY" expiry → last day of that month (YYYY-MM-DD). */
export function expiryToDate(input: string): string | null {
  const s = input.trim();
  let m = /^(\d{1,2})\s*[/\-.]\s*(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const month = Number(m[1]);
    let year = Number(m[2]);
    if (year < 100) year += 2000;
    if (month < 1 || month > 12) return null;
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return s;
  return null;
}

export function formatExpiry(date: string): string {
  const [y, mo] = date.split("-");
  return `${mo}/${y.slice(2)}`;
}

/** "DD/MM/YYYY" or "YYYY-MM-DD" → YYYY-MM-DD */
export function parseBillDate(input: string): string | null {
  const s = input.trim();
  let m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/.exec(s);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    const mo = Number(m[2]);
    const d = Number(m[1]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? s : null;
}

export function normaliseItemName(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}
