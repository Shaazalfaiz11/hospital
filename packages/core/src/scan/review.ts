import { D, addDays, calcPurchaseLine, expiryToDate, financialYear, m2, normaliseItemName, parseBillDate, sum } from "@medstore/calc";
import type { ExtractedBill, ReviewLine, ScanReview } from "@medstore/contracts";
import { one, rows, sql, type Tx } from "@medstore/db";
import { today } from "../common";

function packUnits(pack: string | null): number | null {
  if (!pack) return null;
  const m = /(\d+)\s*[x×*]\s*(\d+)/i.exec(pack) ?? /(\d+)\s*'?\s*s\b/i.exec(pack) ?? /^(\d+)$/.exec(pack.trim());
  if (!m) return null;
  return m.length > 2 && m[2] ? Number(m[2]) : Number(m[1]);
}

/**
 * Matches read lines to the pharmacy's medicines (memory → barcode → fuzzy name)
 * and flags anything that needs a human look. Numbers from the AI are only
 * suggestions: line and bill totals are recomputed here.
 */
export async function buildReview(tx: Tx, tenantId: string, bill: ExtractedBill, supplierHint: string | null): Promise<ScanReview> {
  const date = today();
  const headerFlags: string[] = [];

  // Distributor: GSTIN first, then the chosen distributor, then name similarity.
  const gstin = bill.supplier.gstin?.replace(/\s/g, "").toUpperCase() || null;
  let supplier =
    (gstin ? await one<{ id: string; name: string }>(tx, sql`SELECT id, name FROM suppliers WHERE tenant_id = ${tenantId} AND upper(gstin) = ${gstin}`) : undefined) ??
    (supplierHint ? await one<{ id: string; name: string }>(tx, sql`SELECT id, name FROM suppliers WHERE tenant_id = ${tenantId} AND id = ${supplierHint}`) : undefined);
  if (!supplier && bill.supplier.name) {
    supplier = await one<{ id: string; name: string }>(
      tx,
      sql`SELECT id, name FROM suppliers WHERE tenant_id = ${tenantId} AND similarity(lower(name), lower(${bill.supplier.name})) > 0.45
          ORDER BY similarity(lower(name), lower(${bill.supplier.name})) DESC LIMIT 1`,
    );
  }
  if (!supplier) headerFlags.push("Distributor not found — pick or create it");

  const billDate = parseBillDate(bill.billDate);
  if (!billDate) headerFlags.push("Bill date unreadable");
  if (!bill.billNo) headerFlags.push("Bill number unreadable");

  let duplicate = false;
  if (supplier && bill.billNo && billDate) {
    duplicate = Boolean(
      await one(
        tx,
        sql`SELECT id FROM purchases WHERE tenant_id = ${tenantId} AND supplier_id = ${supplier.id} AND lower(supplier_bill_no) = lower(${bill.billNo})
            AND fy = ${financialYear(billDate)} AND status <> 'VOID'`,
      ),
    );
    if (duplicate) headerFlags.push("This bill number from this distributor is already entered");
  }

  const lines: ReviewLine[] = [];
  for (const [idx, l] of bill.lines.entries()) {
    const flags: string[] = [];
    const key = normaliseItemName(l.itemName);
    let medicine: { id: string; name: string; units_per_pack: number } | undefined;
    let matchedBy: ReviewLine["matchedBy"] = null;
    let suggestions: ReviewLine["suggestions"] = [];

    if (supplier) {
      medicine = await one(
        tx,
        sql`SELECT m.id, m.name, m.units_per_pack FROM supplier_item_map sim JOIN medicines m ON m.id = sim.medicine_id
            WHERE sim.tenant_id = ${tenantId} AND sim.supplier_id = ${supplier.id} AND sim.supplier_item_name = ${key}`,
      );
      if (medicine) matchedBy = "MEMORY";
    }
    if (!medicine && /^\d{8,14}$/.test(l.itemName.trim())) {
      medicine = await one(
        tx,
        sql`SELECT m.id, m.name, m.units_per_pack FROM medicine_barcodes mb JOIN medicines m ON m.id = mb.medicine_id
            WHERE mb.tenant_id = ${tenantId} AND mb.barcode = ${l.itemName.trim()}`,
      );
      if (medicine) matchedBy = "BARCODE";
    }
    if (!medicine) {
      const probe = key.toLowerCase().replace(/\b(tab|tabs|tablet|tablets|cap|caps|capsule|syp|syrup|inj|s)\b/g, " ").replace(/\s+/g, " ").trim();
      const found = await rows<{ id: string; name: string; units_per_pack: number; score: number }>(
        tx,
        // Average of whole-name similarity and best-word-run similarity: "dolo 650" → Dolo 650 Tablet ≈ 0.78,
        // while a different drug with a shared prefix ("pan d" → Pan 40) stays below 0.5.
        sql`SELECT id, name, units_per_pack, ((similarity(lower(name), ${probe}) + word_similarity(${probe}, search_text)) / 2)::float AS score FROM medicines
            WHERE tenant_id = ${tenantId} AND is_active AND (${probe} <% search_text OR search_text LIKE ${probe.split(" ")[0] + "%"})
            ORDER BY score DESC LIMIT 5`,
      );
      suggestions = found.map((f) => ({ id: f.id, name: f.name, score: Number(Number(f.score).toFixed(2)) }));
      if (found[0] && found[0].score >= 0.5) {
        medicine = found[0];
        matchedBy = "FUZZY";
        if (found[0].score < 0.8) flags.push("Matched by name — check it is the right medicine");
      }
    }
    if (!medicine) flags.push("Medicine not matched — pick it once and it will be remembered");

    const expiryDate = expiryToDate(l.expiry);
    if (!expiryDate) flags.push("Expiry unreadable");
    else if (expiryDate < date) flags.push("Already expired");
    else if (expiryDate <= addDays(date, 30)) flags.push("Expires within 30 days");
    if (!l.batchNo) flags.push("Batch number missing");
    if (l.confidence < 0.9) flags.push("Unclear print — check this line");
    if (l.mrp > 0 && l.rate > 0 && l.mrp < l.rate) flags.push("MRP lower than rate — likely misread");
    if (l.mrp <= 0) flags.push("MRP missing");

    const upp = medicine?.units_per_pack ?? 1;
    const hinted = packUnits(l.pack);
    if (medicine && hinted && hinted !== upp) flags.push(`Pack size ${l.pack} differs from medicine (${upp} per pack)`);
    if (medicine) {
      const usual = await one<{ avg: string | null }>(
        tx,
        sql`SELECT avg(qty_packs) AS avg FROM purchase_items WHERE tenant_id = ${tenantId} AND medicine_id = ${medicine.id}`,
      );
      if (usual?.avg && l.qty > 5 * Number(usual.avg)) flags.push(`Quantity far above usual (${Math.round(Number(usual.avg))} packs)`);
    }

    const c = calcPurchaseLine({ qtyPacks: l.qty, freePacks: l.freeQty, ratePerPack: l.rate, discountPct: l.discountPct, gstRate: l.gstPct, unitsPerPack: upp });
    lines.push({
      idx,
      itemName: l.itemName,
      pack: l.pack,
      batchNo: l.batchNo,
      expiry: l.expiry,
      expiryDate,
      mrp: String(l.mrp),
      rate: String(l.rate),
      qty: l.qty,
      freeQty: l.freeQty,
      discountPct: l.discountPct,
      gstPct: l.gstPct,
      hsn: l.hsn,
      confidence: l.confidence,
      medicineId: medicine?.id ?? null,
      medicineName: medicine?.name ?? null,
      matchedBy,
      suggestions,
      computedTotal: m2(c.total),
      flags,
    });
  }

  const computedNet = sum(lines.map((l) => l.computedTotal));
  const printed = bill.totals.net;
  const totalsMatch = printed <= 0 || computedNet.minus(D(printed)).abs().lte(1);
  if (!totalsMatch) headerFlags.push(`Lines add up to ₹${computedNet.toFixed(2)} but the bill says ₹${printed.toFixed(2)}`);

  return {
    supplierId: supplier?.id ?? null,
    supplierName: supplier?.name ?? bill.supplier.name,
    supplierGstin: gstin,
    billNo: bill.billNo,
    billDate,
    printedTotals: bill.totals,
    computedNet: computedNet.toFixed(2),
    totalsMatch,
    duplicate,
    lines,
    headerFlags,
  };
}
