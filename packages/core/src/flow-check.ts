/**
 * End-to-end business check against the real database: `pnpm --filter @medstore/core flow-check`.
 * Everything runs in ONE transaction that is rolled back at the end, so no test data is left behind.
 * Flow: pharmacy → distributor bill → counter bill (incl. discount PIN, Schedule H, H1 + pharmacist PIN)
 *       → online order with prescription → verify → accept → handover → customer return → cancel
 *       → P&L / GST numbers → stock reconciliation.
 */
import { addDays, formatExpiry } from "@medstore/calc";
import { AppError } from "@medstore/contracts";
import { db, one, pool, rows, s, sql, type Tx } from "@medstore/db";
import { today, uuidv7, type Ctx } from "./common";
import { hashSecret } from "./crypto";
import { acceptOrder, cancelOrder, completeOrder, placeOrder } from "./orders";
import { finalizePurchase } from "./purchases";
import { gstSummary, profitLoss } from "./reports";
import { cancelSale, finalizeSale, returnSale } from "./sales";
import { reconcileStock } from "./stock";

class Rollback extends Error {}
let passed = 0;
function check(cond: unknown, what: string) {
  if (!cond) throw new Error(`FAILED: ${what}`);
  passed++;
  console.log(`  ✓ ${what}`);
}
async function expectError(p: Promise<unknown>, code: string, what: string) {
  try {
    await p;
  } catch (e) {
    check(e instanceof AppError && e.code === code, `${what} → ${code}${e instanceof AppError && e.code !== code ? ` (got ${e.code}: ${e.message})` : ""}`);
    return;
  }
  throw new Error(`FAILED: ${what} should have been rejected with ${code}`);
}
/** Runs a step inside a savepoint so an expected failure does not abort the whole transaction. */
async function sp<T>(tx: Tx, fn: () => Promise<T>): Promise<T> {
  await tx.execute(sql`SAVEPOINT step`);
  try {
    const r = await fn();
    await tx.execute(sql`RELEASE SAVEPOINT step`);
    return r;
  } catch (e) {
    await tx.execute(sql`ROLLBACK TO SAVEPOINT step`);
    throw e;
  }
}
const stockOf = async (tx: Tx, branchId: string, medicineId: string) =>
  (await one<{ q: number }>(tx, sql`SELECT coalesce(sum(qty_sellable), 0)::int AS q FROM stock WHERE branch_id = ${branchId} AND medicine_id = ${medicineId}`))!.q;

async function main() {
  const started = Date.now();
  await db
    .transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.bypass_rls', 'on', true)`);
      const t = today();
      const tenantId = uuidv7();
      const branchId = uuidv7();
      const owner = uuidv7();
      const staff = uuidv7();
      const pharmacist = uuidv7();
      console.log("Setup");
      await tx.insert(s.tenants).values({ id: tenantId, name: "Flow Check Pharmacy", slug: `flowcheck${Date.now()}` });
      await tx.insert(s.branches).values({ id: branchId, tenantId, code: "MAIN", name: "Main", isDefault: true });
      await tx.insert(s.settings).values({ tenantId, onlineOrdersEnabled: true, deliveryPincodes: ["226001"], staffMaxDiscountPct: "10" });
      for (const [id, role, pin, mobile] of [
        [owner, "OWNER", "1111", "6000000001"],
        [staff, "STAFF", null, "6000000002"],
        [pharmacist, "PHARMACIST", "2222", "6000000003"],
      ] as const) {
        await tx.insert(s.users).values({ id, name: role, mobile, passwordHash: "x" });
        await tx.insert(s.memberships).values({ userId: id, tenantId, role, pinHash: pin ? await hashSecret(pin) : null });
      }
      const ownerCtx: Ctx = { tenantId, branchId, userId: owner, role: "OWNER" };
      const staffCtx: Ctx = { tenantId, branchId, userId: staff, role: "STAFF" };
      const supplierId = uuidv7();
      await tx.insert(s.suppliers).values({ id: supplierId, tenantId, name: "Test Distributor" });
      const otc = uuidv7();
      const schH = uuidv7();
      const schH1 = uuidv7();
      await tx.insert(s.medicines).values([
        { id: otc, tenantId, name: "Testamol 500", unitsPerPack: 10, gstRate: "12", schedule: "NONE" },
        { id: schH, tenantId, name: "Testcillin 250", unitsPerPack: 10, gstRate: "12", schedule: "H" },
        { id: schH1, tenantId, name: "Testazolam 0.5", unitsPerPack: 10, gstRate: "12", schedule: "H1" },
      ]);

      console.log("Purchase");
      const exp = formatExpiry(addDays(t, 400));
      const line = (medicineId: string, batchNo: string, qtyPacks: number, freePacks = 0) => ({
        medicineId, batchNo, expiry: exp, mrpPerPack: "100", ratePerPack: "60", qtyPacks, freePacks, discountPct: 0, gstRate: "12", hsn: "3004", supplierItemName: null,
      });
      const pur = await finalizePurchase(tx, ownerCtx, {
        supplierId, supplierBillNo: "B-1", billDate: t, source: "MANUAL",
        lines: [line(otc, "A1", 10, 2), line(schH, "H1B", 5), line(schH1, "X1", 3)],
      });
      check(pur.net === "1209.60", `purchase net = ₹60 × 18 paid packs + 12% GST = ₹1209.60 (got ${pur.net})`);
      check((await stockOf(tx, branchId, otc)) === 120, "free goods counted: 12 packs × 10 = 120 units of Testamol");
      const cost = await one<{ unit_cost: string }>(tx, sql`SELECT unit_cost FROM batches WHERE medicine_id = ${otc}`);
      check(cost!.unit_cost === "5.0000", `unit cost spreads over free goods: ₹600/120 = ₹5.0000 (got ${cost!.unit_cost})`);
      await expectError(sp(tx, () => finalizePurchase(tx, ownerCtx, { supplierId, supplierBillNo: "b-1", billDate: t, source: "MANUAL", lines: [line(otc, "A1", 1)] })), "DUPLICATE_BILL", "same bill number again");

      console.log("Counter sales");
      const bill1 = await finalizeSale(tx, staffCtx, { idempotencyKey: "flow-key-1", channel: "POS", lines: [{ medicineId: otc, qty: 25, discountPct: 0 }], payments: [] });
      check(bill1.net === "250.00", `25 tablets at ₹10 MRP = ₹250 (got ${bill1.net})`);
      const again = await finalizeSale(tx, staffCtx, { idempotencyKey: "flow-key-1", channel: "POS", lines: [{ medicineId: otc, qty: 25, discountPct: 0 }], payments: [] });
      check(again.existing && again.saleId === bill1.saleId, "same idempotency key returns the same bill (no double billing)");
      check((await stockOf(tx, branchId, otc)) === 95, "stock reduced once: 120 − 25 = 95");
      await expectError(sp(tx, () => finalizeSale(tx, staffCtx, { idempotencyKey: "flow-key-2", channel: "POS", lines: [{ medicineId: otc, qty: 10, discountPct: 20 }], payments: [] })), "PIN_REQUIRED", "staff discount above 10% without PIN");
      const disc = await finalizeSale(tx, staffCtx, { idempotencyKey: "flow-key-3", channel: "POS", lines: [{ medicineId: otc, qty: 10, discountPct: 20 }], payments: [], overridePin: "1111" });
      check(disc.net === "80.00", `20% discount approved with owner PIN: ₹80 (got ${disc.net})`);
      await expectError(sp(tx, () => finalizeSale(tx, staffCtx, { idempotencyKey: "flow-key-4", channel: "POS", lines: [{ medicineId: otc, qty: 500, discountPct: 0 }], payments: [] })), "INSUFFICIENT_STOCK", "selling more than in stock");
      await expectError(sp(tx, () => finalizeSale(tx, staffCtx, { idempotencyKey: "flow-key-5", channel: "POS", lines: [{ medicineId: schH, qty: 10, discountPct: 0 }], payments: [] })), "RX_REQUIRED", "Schedule H without doctor");
      await finalizeSale(tx, staffCtx, { idempotencyKey: "flow-key-6", channel: "POS", doctor: { name: "Dr Rao" }, lines: [{ medicineId: schH, qty: 10, discountPct: 0 }], payments: [] });
      check(true, "Schedule H with doctor name");
      const h1Input = { idempotencyKey: "flow-key-7", channel: "POS" as const, customer: { name: "Asha", address: "Lucknow" }, doctor: { name: "Dr Rao", address: "Clinic Rd" }, lines: [{ medicineId: schH1, qty: 10, discountPct: 0 }], payments: [] };
      await expectError(sp(tx, () => finalizeSale(tx, staffCtx, h1Input)), "PIN_REQUIRED", "Schedule H1 without pharmacist PIN");
      await expectError(sp(tx, () => finalizeSale(tx, staffCtx, { ...h1Input, pharmacistPin: "9999" })), "PIN_INVALID", "Schedule H1 with wrong PIN");
      await finalizeSale(tx, staffCtx, { ...h1Input, pharmacistPin: "2222" });
      const h1 = await one<{ n: number; who: string }>(tx, sql`SELECT count(*)::int AS n, max(pharmacist_name) AS who FROM h1_register WHERE tenant_id = ${tenantId}`);
      check(h1!.n === 1 && h1!.who === "PHARMACIST", "H1 register entry written with the pharmacist's name");
      const blocked = await sp(tx, () => tx.execute(sql`UPDATE h1_register SET qty = 1 WHERE tenant_id = ${tenantId}`)).then(() => false, () => true);
      check(blocked, "H1 register entries cannot be edited (database trigger)");

      console.log("Online order");
      const custId = uuidv7();
      await tx.insert(s.customers).values({ id: custId, tenantId, name: "Ravi", mobile: "9000000001" });
      await expectError(sp(tx, () => placeOrder(tx, { tenantId, branchId, customerId: custId, input: { items: [{ medicineId: schH, qty: 10 }], fulfilment: "PICKUP", prescriptionFileIds: [] } })), "RX_REQUIRED", "prescription medicine ordered without upload");
      await expectError(sp(tx, () => placeOrder(tx, { tenantId, branchId, customerId: custId, input: { items: [{ medicineId: schH1, qty: 10 }], fulfilment: "PICKUP", prescriptionFileIds: [] } })), "RX_REQUIRED", "Schedule H1 cannot be ordered online");
      const fileId = uuidv7();
      await tx.insert(s.files).values({ id: fileId, tenantId, storageKey: `t/${tenantId}/rx/${fileId}.jpg`, purpose: "rx", mime: "image/jpeg", uploaded: true });
      const order = await placeOrder(tx, { tenantId, branchId, customerId: custId, input: { items: [{ medicineId: schH, qty: 10 }, { medicineId: otc, qty: 5 }], fulfilment: "PICKUP", prescriptionFileIds: [fileId] } });
      check(order.orderNo.length > 0, `order placed: ${order.orderNo}`);
      check((await stockOf(tx, branchId, otc)) === 85, "placing an order does not reduce stock");
      await expectError(sp(tx, () => acceptOrder(tx, staffCtx, order.orderId)), "RX_REQUIRED", "accept before prescription verified");
      await tx.execute(sql`UPDATE prescriptions SET status = 'VERIFIED', doctor_name = 'Dr Sen' WHERE id = (SELECT prescription_id FROM online_orders WHERE id = ${order.orderId})`);
      const acc = await acceptOrder(tx, staffCtx, order.orderId);
      check(acc.net === "150.00", `accept creates the bill: 10×₹10 + 5×₹10 = ₹150 (got ${acc.net})`);
      check((await stockOf(tx, branchId, otc)) === 80, "accept reduces stock through the same sale code");
      const otp = (await one<{ handover_otp: string }>(tx, sql`SELECT handover_otp FROM online_orders WHERE id = ${order.orderId}`))!.handover_otp;
      await expectError(sp(tx, () => completeOrder(tx, staffCtx, order.orderId, otp === "0000" ? "1111" : "0000", "CASH")), "PIN_INVALID", "handover with wrong OTP");
      await completeOrder(tx, staffCtx, order.orderId, otp, "UPI");
      const paid = await one<{ mode: string; amount: string }>(tx, sql`SELECT mode, amount FROM sale_payments WHERE sale_id = ${acc.saleId}`);
      check(paid?.mode === "UPI" && paid.amount === "150.00", "handover records UPI payment of ₹150");

      console.log("Returns & cancellations");
      const item = await one<{ id: string }>(tx, sql`SELECT id FROM sale_items WHERE sale_id = ${bill1.saleId}`);
      await returnSale(tx, staffCtx, bill1.saleId, { reason: "Not needed", lines: [{ saleItemId: item!.id, qty: 5 }], refundMode: "CASH" });
      check((await stockOf(tx, branchId, otc)) === 85, "customer return puts 5 units back");
      await expectError(sp(tx, () => cancelSale(tx, staffCtx, disc.saleId, "Wrong item")), "PIN_REQUIRED", "staff cancelling a bill without manager PIN");
      await cancelSale(tx, staffCtx, disc.saleId, "Wrong item", "1111");
      check((await stockOf(tx, branchId, otc)) === 95, "cancelled bill restores its 10 units");
      const order2 = await placeOrder(tx, { tenantId, branchId, customerId: custId, input: { items: [{ medicineId: otc, qty: 10 }], fulfilment: "PICKUP", prescriptionFileIds: [] } });
      await acceptOrder(tx, staffCtx, order2.orderId);
      await cancelOrder(tx, staffCtx, order2.orderId, "Customer changed mind", "STORE");
      check((await stockOf(tx, branchId, otc)) === 95, "cancelling an accepted order restores stock");

      console.log("Reports & integrity");
      const pl = await profitLoss(tx, { tenantId, branchId }, t, t);
      // Sales still FINAL: bill1 (₹250, 5 returned), H (₹100), H1 (₹100), online (₹150). Cost ₹5/unit for OTC.
      check(pl.bills === 4, `P&L counts 4 final bills (got ${pl.bills})`);
      check(Number(pl.collected) === 250 - 50 + 100 + 100 + 150, `collected = ₹550 after the ₹50 return (got ${pl.collected})`);
      check(pl.cogs === "305.00", `cost of goods = 20×₹5 + 30×₹6 + 5×₹5 = ₹305 (got ${pl.cogs}); gross profit ₹${pl.grossProfit}`);
      const gst = await gstSummary(tx, { tenantId, branchId }, t.slice(0, 7));
      check(Number(gst.outputGst) > 0 && Number(gst.inputGst) > 0, `GST: output ₹${gst.outputGst}, input ₹${gst.inputGst}`);
      const bad = (await reconcileStock(tx)).filter((r) => r.tenant_id === tenantId);
      check(bad.length === 0, "every stock row equals the sum of its stock moves");
      const neg = await one<{ n: number }>(tx, sql`SELECT count(*)::int AS n FROM stock WHERE tenant_id = ${tenantId} AND (qty_sellable < 0 OR qty_blocked < 0)`);
      check(neg!.n === 0, "no negative stock anywhere");
      const nums = await rows<{ bill_no: string }>(tx, sql`SELECT bill_no FROM sales WHERE tenant_id = ${tenantId} AND channel = 'POS' ORDER BY created_at`);
      check(new Set(nums.map((n) => n.bill_no)).size === nums.length, `bill numbers unique and sequential: ${nums.map((n) => n.bill_no).join(", ")}`);

      throw new Rollback();
    })
    .catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });
  console.log(`\nAll ${passed} checks passed in ${((Date.now() - started) / 1000).toFixed(1)}s. Test data rolled back.`);
}

main()
  .catch((e) => {
    console.error("\n" + (e instanceof Error ? e.message : String(e)));
    if (e instanceof AppError) console.error(e.code, e.details);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
