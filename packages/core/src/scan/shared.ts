import sharp from "sharp";

export type BillPage = { kind: "image"; data: Buffer } | { kind: "pdf"; data: Buffer };

export class NonRetryableScanError extends Error {}

export const BILL_INSTRUCTIONS = `You read Indian pharmaceutical distributor GST invoices for a pharmacy's stock entry.
Extract the header and every product line exactly as printed. The pharmacist reviews your output before stock is added, so never guess: when a field is unreadable return an empty string (or 0 for numbers) and lower that line's confidence.

Field rules:
- billDate as DD/MM/YYYY. expiry as MM/YY.
- rate is the purchase rate per pack before GST (often labelled Rate or PTR). mrp is the MRP per pack.
- qty and freeQty are in packs (strips, bottles, tubes) as billed; freeQty is the free/scheme quantity, 0 if none.
- discountPct is the line's trade/cash discount percent, 0 if none. gstPct is the total GST percent (CGST + SGST, or IGST).
- pack is the pack size text as printed, such as "10's" or "1x15", or null.
- confidence is 0 to 1 for the whole line: 1 only when every field is clearly legible.
- totals: taxable value, total GST and net amount payable as printed on the bill.
- supplier: the distributor (seller) name and GSTIN, not the pharmacy (buyer).
Skip non-product rows such as subtotals, scheme summaries and notes.`;

/** Resize to ~2000 px on the long edge, auto-rotate, strip EXIF (sharp drops metadata by default). */
export async function prepareImage(buf: Buffer): Promise<Buffer> {
  return sharp(buf).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
}

/** Rounds counts and clamps confidence before strict validation. */
export function tidyExtraction<T extends { lines: { qty: number; freeQty?: number; confidence: number }[] }>(raw: T): T {
  return {
    ...raw,
    lines: raw.lines.map((l) => ({
      ...l,
      qty: Math.round(l.qty),
      freeQty: Math.round(l.freeQty ?? 0),
      confidence: Math.min(1, Math.max(0, l.confidence)),
    })),
  };
}
