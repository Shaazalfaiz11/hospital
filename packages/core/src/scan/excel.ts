import * as XLSX from "xlsx";
import type { ExtractedBill } from "@medstore/contracts";

type Field = "itemName" | "pack" | "batchNo" | "expiry" | "mrp" | "rate" | "qty" | "freeQty" | "discountPct" | "gstPct" | "cgstPct" | "sgstPct" | "hsn";

const SYNONYMS: Record<Field, string[]> = {
  itemName: ["itemname", "item", "product", "productname", "description", "particulars", "itemdescription", "name", "medicine"],
  pack: ["pack", "packing", "packsize", "pck", "unit"],
  batchNo: ["batch", "batchno", "batchnumber", "bno", "batchn"],
  expiry: ["exp", "expiry", "expdate", "expirydate", "expdt"],
  mrp: ["mrp", "mrprs"],
  rate: ["rate", "ptr", "purrate", "purchaserate", "price", "netrate", "billrate"],
  qty: ["qty", "quantity", "billedqty", "billqty", "sqty", "salqty"],
  freeQty: ["free", "freeqty", "fqty", "sch", "scheme", "bonus", "schqty"],
  discountPct: ["disc", "discpct", "discount", "cd", "cdpct", "dis", "dispct", "disc%"],
  gstPct: ["gst", "gstpct", "tax", "taxpct", "igst", "igstpct", "gstrate"],
  cgstPct: ["cgst", "cgstpct"],
  sgstPct: ["sgst", "sgstpct"],
  hsn: ["hsn", "hsncode", "hsnsac"],
};

const norm = (s: unknown) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/%/g, "pct")
    .replace(/[^a-z0-9]/g, "");

function detectLayout(header: unknown[]): Partial<Record<Field, number>> {
  const layout: Partial<Record<Field, number>> = {};
  header.forEach((cell, idx) => {
    const h = norm(cell);
    if (!h) return;
    for (const [field, names] of Object.entries(SYNONYMS) as [Field, string[]][]) {
      if (layout[field] !== undefined) continue;
      if (names.includes(h) || names.some((n) => n.length > 3 && h.startsWith(n))) {
        layout[field] = idx;
        break;
      }
    }
  });
  return layout;
}

const num = (v: unknown) => {
  if (typeof v === "number") return v;
  const n = Number(String(v ?? "").replace(/[,₹\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

function expiryText(v: unknown): string {
  if (typeof v === "number" && v > 20000) {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return `${String(d.m).padStart(2, "0")}/${String(d.y).slice(2)}`;
  }
  if (v instanceof Date) return `${String(v.getMonth() + 1).padStart(2, "0")}/${String(v.getFullYear()).slice(2)}`;
  const s = String(v ?? "").trim();
  const m = /^(\d{1,2})[/\-.](\d{2,4})$/.exec(s) ?? /^\d{1,2}[/\-.](\d{1,2})[/\-.](\d{2,4})$/.exec(s);
  if (m) {
    const parts = s.split(/[/\-.]/);
    const [mo, yr] = parts.length === 3 ? [parts[1], parts[2]] : [parts[0], parts[1]];
    return `${mo.padStart(2, "0")}/${yr.slice(-2)}`;
  }
  const mon = /^([a-z]{3})[\s\-/']*(\d{2,4})$/i.exec(s);
  if (mon) {
    const idx = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(mon[1].toLowerCase());
    if (idx >= 0) return `${String(idx + 1).padStart(2, "0")}/${mon[2].slice(-2)}`;
  }
  return s;
}

const pad2 = (s: string | number) => String(s).padStart(2, "0");
const NO_LABEL = /^(tax\s*)?(invoice|inv|bill)\s*(no|number|#)\.?/i;
const DATE_LABEL = /^((tax\s*)?(invoice|inv|bill)\s*)?(date|dt)\.?(?=[\s:.-]|$)/i;
const NET_LABEL = /^(net\s*(amount|amt|payable|total|value)?|grand\s*total|bill\s*amount|invoice\s*(amount|total|value)|total\s*(amount|payable))\b/i;
const GSTIN = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/;

/** "Invoice No: X" in one cell, or "Invoice No:" followed by the value in a later cell of the same row. */
function labelledValue(row: unknown[], re: RegExp): unknown {
  for (let i = 0; i < row.length; i++) {
    const cell = String(row[i] ?? "").trim();
    const m = re.exec(cell);
    if (!m) continue;
    const rest = cell.slice(m[0].length).replace(/^[\s:.#-]+/, "").trim();
    if (rest) return rest;
    for (let j = i + 1; j < row.length; j++) if (String(row[j] ?? "").trim() !== "") return row[j];
  }
  return undefined;
}

/** Bill date as DD/MM/YYYY (what the review screen and parseBillDate expect). */
function billDateText(v: unknown): string {
  if (typeof v === "number" && v > 20000) {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return `${pad2(d.d)}/${pad2(d.m)}/${d.y}`;
  }
  const s = String(v ?? "").trim();
  const m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/.exec(s);
  if (m) return `${pad2(m[1])}/${pad2(m[2])}/${m[3].length === 2 ? `20${m[3]}` : m[3]}`;
  const mon = /^(\d{1,2})[\s\-/]*([a-z]{3})[a-z]*[\s\-/,]*(\d{2,4})$/i.exec(s);
  if (mon) {
    const idx = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(mon[2].toLowerCase());
    if (idx >= 0) return `${pad2(mon[1])}/${pad2(idx + 1)}/${mon[3].length === 2 ? `20${mon[3]}` : mon[3]}`;
  }
  return s;
}

/**
 * Reads a distributor's Excel/CSV export. A saved column layout for the
 * distributor wins; otherwise the header row is detected from common names.
 * No AI is used for spreadsheets.
 */
export function extractFromSpreadsheet(
  buf: Buffer,
  hints: { billNo?: string | null; billDate?: string | null; supplierName?: string | null; savedLayout?: Record<string, string> | null },
): { bill: ExtractedBill; layout: Record<string, string> } {
  const wb = XLSX.read(buf, { type: "buffer", cellDates: false });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false, raw: true, defval: "" });

  let headerIdx = -1;
  let layout: Partial<Record<Field, number>> = {};
  for (let i = 0; i < Math.min(grid.length, 40); i++) {
    const row = grid[i];
    if (hints.savedLayout) {
      const names = Object.values(hints.savedLayout).map(norm);
      const rowNorm = row.map(norm);
      if (names.every((n) => rowNorm.includes(n))) {
        headerIdx = i;
        layout = Object.fromEntries(Object.entries(hints.savedLayout).map(([f, h]) => [f, rowNorm.indexOf(norm(h))])) as Partial<Record<Field, number>>;
        break;
      }
    }
    const l = detectLayout(row);
    if (l.itemName !== undefined && l.qty !== undefined && (l.batchNo !== undefined || l.mrp !== undefined) && Object.keys(l).length >= 4) {
      headerIdx = i;
      layout = l;
      break;
    }
  }
  if (headerIdx < 0) throw new Error("Could not find the header row (need at least item, qty and batch or MRP columns)");

  const header = grid[headerIdx];
  const get = (row: unknown[], f: Field) => (layout[f] !== undefined ? row[layout[f]!] : undefined);
  const lines: ExtractedBill["lines"] = [];
  for (const row of grid.slice(headerIdx + 1)) {
    const name = String(get(row, "itemName") ?? "").trim();
    const qty = Math.round(num(get(row, "qty")));
    if (!name || qty <= 0) continue;
    if (/^(total|grand total|sub total|net)/i.test(name)) continue;
    const gst = layout.gstPct !== undefined ? num(get(row, "gstPct")) : num(get(row, "cgstPct")) + num(get(row, "sgstPct"));
    lines.push({
      itemName: name,
      pack: layout.pack !== undefined ? String(get(row, "pack") ?? "") || null : null,
      batchNo: String(get(row, "batchNo") ?? "").trim(),
      expiry: expiryText(get(row, "expiry")),
      mrp: num(get(row, "mrp")),
      rate: num(get(row, "rate")),
      qty,
      freeQty: Math.round(num(get(row, "freeQty"))),
      discountPct: num(get(row, "discountPct")),
      gstPct: gst || 12,
      hsn: layout.hsn !== undefined ? String(get(row, "hsn") ?? "") || null : null,
      confidence: 1,
    });
  }
  // Header block above the item table: invoice number, date and the distributor's GSTIN.
  let sheetBillNo = "";
  let sheetBillDate = "";
  let gstin: string | null = null;
  for (const row of grid.slice(0, headerIdx)) {
    if (!sheetBillNo) {
      const v = labelledValue(row, NO_LABEL);
      if (v !== undefined) sheetBillNo = String(v).trim().slice(0, 40);
    }
    if (!sheetBillDate) {
      const v = labelledValue(row, DATE_LABEL);
      if (v !== undefined) sheetBillDate = billDateText(v);
    }
    if (!gstin) gstin = GSTIN.exec(row.map((c) => String(c ?? "")).join(" ").toUpperCase())?.[0] ?? null;
  }
  // Footer: the printed net amount ("Net Amount", "Grand Total", ...). A bare "Total" is ambiguous (often pre-GST), so it is ignored.
  let printedNet = 0;
  for (const row of grid.slice(headerIdx + 1)) {
    if (!row.some((c) => NET_LABEL.test(String(c ?? "").trim()))) continue;
    const nums = row.map((c) => (typeof c === "number" ? c : String(c ?? "").trim() && /^[₹\d,.\s]+$/.test(String(c)) ? num(c) : 0)).filter((n) => n > 0);
    if (nums.length) printedNet = nums[nums.length - 1];
  }

  const savedLayout = Object.fromEntries(Object.entries(layout).map(([f, idx]) => [f, String(header[idx as number] ?? "")]));
  return {
    bill: {
      supplier: { name: hints.supplierName ?? "", gstin },
      billNo: hints.billNo || sheetBillNo,
      billDate: hints.billDate || sheetBillDate,
      lines,
      totals: { taxable: 0, gst: 0, net: printedNet },
    },
    layout: savedLayout,
  };
}
