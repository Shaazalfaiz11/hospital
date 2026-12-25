import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  D,
  allocateFefo,
  calcBillTotals,
  calcPurchaseLine,
  calcSaleLine,
  expiryToDate,
  financialYear,
  formatQty,
  parseQty,
  splitInclusiveGst,
  suggestOrderPacks,
} from "./index";

describe("GST (MRP inclusive)", () => {
  it("splits 112 at 12% into 100 + 12", () => {
    const g = splitInclusiveGst(112, 12);
    expect(g.taxable.toFixed(2)).toBe("100.00");
    expect(g.gst.toFixed(2)).toBe("12.00");
    expect(g.cgst.toFixed(2)).toBe("6.00");
    expect(g.sgst.toFixed(2)).toBe("6.00");
  });

  it("always adds back up exactly (property)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000_000 }),
        fc.constantFrom(0, 5, 12, 18, 28),
        (paise, rate) => {
          const net = D(paise).dividedBy(100);
          const g = splitInclusiveGst(net, rate);
          expect(g.taxable.plus(g.gst).equals(g.net)).toBe(true);
          expect(g.cgst.plus(g.sgst).equals(g.gst)).toBe(true);
          expect(g.gst.gte(0)).toBe(true);
        },
      ),
    );
  });
});

describe("strips and tablets", () => {
  it("parses 2+4 with 10 per strip as 24 tablets", () => {
    expect(parseQty("2+4", 10)).toBe(24);
    expect(parseQty("3", 15)).toBe(45);
    expect(parseQty("4t", 10)).toBe(4);
    expect(parseQty("abc", 10)).toBeNull();
  });
  it("formats 34 tablets as 3 strips + 4 tabs", () => {
    expect(formatQty(34, 10)).toBe("3 strips + 4 tabs");
    expect(formatQty(10, 10)).toBe("1 strip");
  });
  it("round-trips (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5000 }), fc.integer({ min: 1, max: 30 }), (units, upp) => {
        const packs = Math.floor(units / upp);
        const loose = units % upp;
        expect(parseQty(`${packs}+${loose}`, upp)).toBe(units);
      }),
    );
  });
});

describe("sale line", () => {
  it("prices Dolo 650 strip of 15 at MRP 30.91 with 10% discount", () => {
    const l = calcSaleLine({ qty: 15, mrpPerPack: "30.91", unitsPerPack: 15, discountPct: 10, gstRate: 12 });
    expect(l.gross.toFixed(2)).toBe("30.91");
    expect(l.discount.toFixed(2)).toBe("3.09");
    expect(l.net.toFixed(2)).toBe("27.82");
    expect(l.taxable.plus(l.gst).toFixed(2)).toBe("27.82");
  });
  it("rounds the bill to the rupee when asked", () => {
    const l = calcSaleLine({ qty: 1, mrpPerPack: "10.45", unitsPerPack: 1, discountPct: 0, gstRate: 12 });
    const t = calcBillTotals([l], true);
    expect(t.net.toFixed(2)).toBe("10.00");
    expect(t.roundOff.toFixed(2)).toBe("-0.45");
  });
});

describe("purchase line", () => {
  it("free goods lower the real unit cost", () => {
    const paid = calcPurchaseLine({ qtyPacks: 10, freePacks: 0, ratePerPack: 20, discountPct: 0, gstRate: 12, unitsPerPack: 10 });
    const withFree = calcPurchaseLine({ qtyPacks: 10, freePacks: 2, ratePerPack: 20, discountPct: 0, gstRate: 12, unitsPerPack: 10 });
    expect(paid.unitCost.toFixed(4)).toBe("2.0000");
    expect(withFree.unitCost.lt(paid.unitCost)).toBe(true);
    expect(withFree.total.toFixed(2)).toBe("224.00");
  });
});

describe("FEFO", () => {
  it("takes earliest expiry first and skips expired", () => {
    const r = allocateFefo(
      [
        { batchId: "late", expiryDate: "2027-06-30", qty: 50 },
        { batchId: "expired", expiryDate: "2026-01-31", qty: 50 },
        { batchId: "early", expiryDate: "2027-01-31", qty: 20 },
      ],
      30,
      "2026-12-18",
    );
    expect(r.picks).toEqual([
      { batchId: "early", qty: 20 },
      { batchId: "late", qty: 10 },
    ]);
    expect(r.short).toBe(0);
  });
});

describe("dates", () => {
  it("expiry MM/YY is the last day of the month", () => {
    expect(expiryToDate("02/28")).toBe("2028-02-29");
    expect(expiryToDate("11/2027")).toBe("2027-11-30");
  });
  it("financial year runs April to March", () => {
    expect(financialYear("2026-12-18")).toBe("2026-27");
    expect(financialYear("2027-03-31")).toBe("2026-27");
    expect(financialYear("2027-04-01")).toBe("2027-28");
  });
});

describe("order suggestion", () => {
  it("is max(min×2 − stock, 1 pack) in packs", () => {
    expect(suggestOrderPacks(100, 30, 10)).toBe(17);
    expect(suggestOrderPacks(10, 25, 10)).toBe(1);
  });
});
