/**
 * Enriches the existing demo pharmacy ("shivamedicals") with realistic data across
 * every section: Categories, Medicines, Batches (including expiring/expired/low stock),
 * Purchases, Sales + H1 Register, Online Orders, Prescriptions, Expenses, and
 * Distributor Orders. Safe to re-run (idempotent checks).
 */
import { addDays, formatExpiry } from "@medstore/calc";
import { one, pool, rows, s, sql, withSystem, withTenant } from "@medstore/db";
import { today, uuidv7, type Ctx } from "./common";
import { finalizePurchase } from "./purchases";
import { finalizeSale } from "./sales";
import { moveStock } from "./stock";
import { seedDefaultCategories } from "./tenants";

const SLUG = "shivamedicals";

const CATEGORY_NORMALIZE: Record<string, string> = {
  "Pain & Fever": "Analgesics",
  Gastro: "Gastrointestinal",
  Antibiotic: "Antibiotics",
  Allergy: "Antihistamines",
  "Heart & BP": "Cardiovascular",
  "Cough & Cold": "Respiratory",
  "First aid": "Dermatology",
  Neuro: "Analgesics",
};

const EXTRA_MEDICINES: [
  name: string,
  generic: string,
  strength: string,
  mfr: string,
  schedule: "NONE" | "H" | "H1",
  upp: number,
  packLabel: string,
  gst: number,
  mrp: number,
  rate: number,
  cat: string,
][] = [
  ["Clavam 625 Tablet", "Amoxicillin + Clavulanic acid", "500/125 mg", "Alkem", "H", 10, "strip", 12, 201.5, 134.0, "Antibiotics"],
  ["Cetzine Syrup", "Cetirizine", "60 ml", "GSK", "NONE", 1, "bottle", 12, 42.0, 28.0, "Pediatric"],
  ["Calpol 250 Suspension", "Paracetamol", "60 ml", "GSK", "NONE", 1, "bottle", 12, 44.5, 30.0, "Pediatric"],
  ["Zincovit Drops", "Multivitamin", "15 ml", "Apex", "NONE", 1, "bottle", 12, 72.0, 48.0, "Pediatric"],
  ["Candid Cream", "Clotrimazole", "30 g", "Glenmark", "NONE", 1, "tube", 12, 138.0, 92.0, "Dermatology"],
  ["Soframycin Cream", "Framycetin", "30 g", "Encube", "NONE", 1, "tube", 12, 58.0, 39.0, "Dermatology"],
  ["Asthalin Inhaler", "Salbutamol", "100 mcg", "Cipla", "H", 1, "pack", 12, 168.0, 118.0, "Respiratory"],
  ["Foracort 200 Inhaler", "Budesonide + Formoterol", "200 mcg", "Cipla", "H", 1, "pack", 12, 425.0, 295.0, "Respiratory"],
  ["Neurobion Forte Tablet", "Vitamin B Complex", "—", "P&G", "NONE", 30, "strip", 12, 42.3, 28.5, "Vitamins"],
  ["Uprise-D3 60K Capsule", "Cholecalciferol", "60000 IU", "Alkem", "NONE", 4, "strip", 12, 135.0, 88.0, "Vitamins"],
  ["Glycomet-GP 1 Tablet", "Glimepiride + Metformin", "1/500 mg", "USV", "H", 15, "strip", 12, 128.0, 84.0, "Diabetes"],
  ["Ecosprin AV 75 Capsule", "Aspirin + Atorvastatin", "75/10 mg", "USV", "H", 15, "strip", 12, 62.0, 39.0, "Cardiovascular"],
];

async function main() {
  const tenant = await withSystem((tx) => one<{ id: string }>(tx, sql`SELECT id FROM tenants WHERE slug = ${SLUG}`));
  if (!tenant) throw new Error(`Demo pharmacy "${SLUG}" not found. Run pnpm db:seed first.`);
  const tenantId = tenant.id;

  const branch = await withSystem((tx) =>
    one<{ id: string }>(tx, sql`SELECT id FROM branches WHERE tenant_id = ${tenantId} ORDER BY is_default DESC LIMIT 1`),
  );
  const owner = await withSystem((tx) =>
    one<{ user_id: string }>(tx, sql`SELECT user_id FROM memberships WHERE tenant_id = ${tenantId} AND role = 'OWNER' LIMIT 1`),
  );
  if (!branch || !owner) throw new Error("Branch or owner membership missing.");

  const ctx: Ctx = { tenantId, branchId: branch.id, userId: owner.user_id, role: "OWNER" };
  const t = today();

  await withTenant(tenantId, async (tx) => {
    // 1. Seed 10 standard categories & normalize old category names
    const catRes = await seedDefaultCategories(tx, ctx);
    for (const [oldName, newName] of Object.entries(CATEGORY_NORMALIZE)) {
      await tx.execute(sql`UPDATE medicines SET category = ${newName} WHERE tenant_id = ${tenantId} AND category = ${oldName}`);
    }
    console.log(`Categories: +${catRes.added} added, existing medicine categories normalized`);

    // 2. Suppliers
    const sups = await rows<{ id: string; name: string }>(tx, sql`SELECT id, name FROM suppliers WHERE tenant_id = ${tenantId} ORDER BY name`);
    const supId = sups[0].id;

    // 3. Extra medicines + opening purchase bill (idempotent by name)
    const addedMeds: { id: string; m: (typeof EXTRA_MEDICINES)[number] }[] = [];
    for (const [i, m] of EXTRA_MEDICINES.entries()) {
      const exists = await one<{ id: string }>(tx, sql`SELECT id FROM medicines WHERE tenant_id = ${tenantId} AND lower(name) = lower(${m[0]})`);
      if (exists) continue;
      const id = uuidv7();
      await tx.insert(s.medicines).values({
        id,
        tenantId,
        name: m[0],
        generic: m[1],
        strength: m[2],
        manufacturer: m[3],
        schedule: m[4],
        unitsPerPack: m[5],
        packLabel: m[6],
        looseAllowed: m[5] > 1,
        gstRate: String(m[7]),
        hsn: "3004",
        category: m[10],
        minStock: m[5] * 6,
      });
      await tx.insert(s.medicineBarcodes).values({
        tenantId,
        medicineId: id,
        barcode: `890${String(2000000000 + i * 6131).slice(0, 10)}`,
      });
      addedMeds.push({ id, m });
    }

    if (addedMeds.length > 0) {
      await finalizePurchase(tx, ctx, {
        supplierId: supId,
        supplierBillNo: `INV-DEMO-3101`,
        billDate: addDays(t, -2),
        source: "MANUAL",
        lines: addedMeds.map(({ id, m }, i) => ({
          medicineId: id,
          batchNo: `DM${3100 + i}`,
          expiry: i === 2 ? formatExpiry(addDays(t, 20)) : i === 5 ? formatExpiry(addDays(t, 55)) : formatExpiry(addDays(t, 365 + i * 18)),
          mrpPerPack: String(m[8]),
          ratePerPack: String(m[9]),
          qtyPacks: i % 4 === 1 ? 2 : 12 + i,
          freePacks: i % 3 === 0 ? 1 : 0,
          discountPct: 0,
          gstRate: String(m[7]),
          supplierItemName: m[0].toUpperCase(),
        })),
      });
      console.log(`Added ${addedMeds.length} extra medicines with stock purchase bill INV-DEMO-3101`);
    }

    // 4. Add one expired batch alert if none exists (via safe OPENING move so reconcileStock stays clean!)
    const expiredCheck = await one<{ n: number }>(
      tx,
      sql`SELECT count(*)::int AS n FROM stock WHERE tenant_id = ${tenantId} AND branch_id = ${branch.id} AND qty_sellable > 0 AND expiry_date < ${t}`,
    );
    if ((expiredCheck?.n ?? 0) === 0) {
      const sample = await one<{ id: string; units_per_pack: number }>(
        tx,
        sql`SELECT id, units_per_pack FROM medicines WHERE tenant_id = ${tenantId} AND name = 'Limcee 500 Tablet' LIMIT 1`,
      );
      if (sample) {
        const expDate = addDays(t, -15);
        const batchId = uuidv7();
        await tx.insert(s.batches).values({
          id: batchId,
          tenantId,
          medicineId: sample.id,
          batchNo: "EXP-2409",
          expiryDate: expDate,
          mrpPerPack: "25.00",
          unitCost: "1.1000",
        });
        await moveStock(tx, {
          tenantId,
          branchId: branch.id,
          batchId,
          medicineId: sample.id,
          expiryDate: expDate,
          type: "OPENING",
          bucket: "SELLABLE",
          delta: sample.units_per_pack * 2,
          unitCost: "1.1000",
          refType: "seed_demo",
          reason: "Demo expired batch for alert preview",
          userId: owner.user_id,
        });
        console.log("Added 1 expired batch alert (Limcee 500 Tablet · EXP-2409)");
      }
    }

    // 5. Extra counter sales + 1 Schedule H1 sale (so /h1 register is populated)
    const existingH1 = await one<{ n: number }>(tx, sql`SELECT count(*)::int AS n FROM h1_register WHERE tenant_id = ${tenantId}`);
    const medByName = async (name: string) =>
      one<{ id: string; units_per_pack: number }>(tx, sql`SELECT id, units_per_pack FROM medicines WHERE tenant_id = ${tenantId} AND name = ${name} LIMIT 1`);

    if ((existingH1?.n ?? 0) === 0) {
      const alprax = await medByName("Alprax 0.25 Tablet");
      const dolo = await medByName("Dolo 650 Tablet");
      if (alprax && dolo) {
        await finalizeSale(tx, ctx, {
          idempotencyKey: "seed-demo-h1-sale-001",
          channel: "POS",
          customer: { name: "Rajesh Sharma", mobile: "9899001122", address: "B-14 Gomti Nagar, Lucknow" },
          doctor: { name: "Dr. Anjali Tiwari", address: "Vivek Khand, Gomti Nagar, Lucknow", regNo: "MCI-44821" },
          lines: [
            { medicineId: alprax.id, qty: alprax.units_per_pack, discountPct: 0 },
            { medicineId: dolo.id, qty: dolo.units_per_pack, discountPct: 5 },
          ],
          payments: [],
          pharmacistPin: "2222",
        });
        console.log("Added 1 Schedule H1 sale (populates /h1 register)");
      }
    }

    const demoSales = [
      { key: "seed-demo-sale-002", cust: { name: "Priya Gupta", mobile: "9810223344" }, doctor: undefined, items: [["Shelcal 500 Tablet", 1], ["Becosules Capsule", 2]] },
      { key: "seed-demo-sale-003", cust: { name: "Vikram Patel", mobile: "9820334455" }, doctor: { name: "Dr. M. K. Agarwal", address: "Hazratganj Clinic, Lucknow" }, items: [["Telma 40 Tablet", 1], ["Ecosprin 75 Tablet", 1]] },
      { key: "seed-demo-sale-004", cust: { name: "Walk-in Customer", mobile: "" }, doctor: undefined, items: [["Volini Gel", 1], ["ORS Electral Powder", 3]] },
    ];
    for (const ds of demoSales) {
      const done = await one(tx, sql`SELECT id FROM sales WHERE tenant_id = ${tenantId} AND idempotency_key = ${ds.key}`);
      if (done) continue;
      const lines: { medicineId: string; qty: number; discountPct: number }[] = [];
      for (const [mName, packs] of ds.items) {
        const m = await medByName(mName as string);
        if (m) lines.push({ medicineId: m.id, qty: m.units_per_pack * (packs as number), discountPct: 0 });
      }
      if (lines.length) {
        await finalizeSale(tx, ctx, {
          idempotencyKey: ds.key,
          channel: "POS",
          customer: ds.cust,
          doctor: ds.doctor,
          lines,
          payments: [],
        });
      }
    }

    // 6. Demo Customers & Online Orders (NEW, ACCEPTED) + Prescriptions
    const demoOrderCheck = await one<{ id: string }>(tx, sql`SELECT id FROM online_orders WHERE tenant_id = ${tenantId} AND order_no = 'ORD-2026-001'`);
    if (!demoOrderCheck) {
      const upsertCust = async (name: string, mobile: string, address: string) => {
        const found = await one<{ id: string }>(tx, sql`SELECT id FROM customers WHERE tenant_id = ${tenantId} AND mobile = ${mobile}`);
        if (found) return found.id;
        const id = uuidv7();
        await tx.insert(s.customers).values({ id, tenantId, name, mobile, address });
        return id;
      };
      const c1 = await upsertCust("Neha Kapoor", "9871112233", "18 Sapru Marg, Hazratganj, Lucknow");
      const c2 = await upsertCust("Amit Verma", "9872223344", "42 Indira Nagar, Lucknow");
      const c3 = await upsertCust("Sunita Devi", "9873334455", "7 Kaiserbagh, Lucknow");

      const m1 = await medByName("Dolo 650 Tablet");
      const m2 = await medByName("Pan 40 Tablet");
      const m3 = await medByName("Glycomet 500 SR Tablet");
      const m4 = await medByName("Calpol 250 Suspension");
      const m5 = await medByName("Candid Cream");

      const orders = [
        { no: "ORD-2026-001", customerId: c1, status: "NEW" as const, fulfilment: "DELIVERY" as const, address: "18 Sapru Marg, Hazratganj", pincode: "226001", patient: "Neha Kapoor", needsRx: true, total: "185.91", items: [[m1, 1], [m2, 1]] },
        { no: "ORD-2026-002", customerId: c2, status: "NEW" as const, fulfilment: "PICKUP" as const, address: null, pincode: null, patient: "Amit Verma", needsRx: false, total: "182.50", items: [[m4, 1], [m5, 1]] },
        { no: "ORD-2026-003", customerId: c3, status: "ACCEPTED" as const, fulfilment: "DELIVERY" as const, address: "7 Kaiserbagh, Lucknow", pincode: "226001", patient: "Sunita Devi", needsRx: true, total: "65.80", items: [[m3, 2]] },
      ];

      for (const o of orders) {
        const oid = uuidv7();
        let rxId: string | null = null;
        if (o.needsRx) {
          rxId = uuidv7();
          await tx.insert(s.prescriptions).values({
            id: rxId,
            tenantId,
            branchId: branch.id,
            customerId: o.customerId,
            patientName: o.patient,
            doctorName: "Dr. R. K. Srivastava",
            doctorAddress: "Civil Hospital Road, Lucknow",
            rxDate: t,
            source: "WEBSITE",
            status: o.status === "ACCEPTED" ? "VERIFIED" : "PENDING",
            notes: "Online order prescription demo",
            createdBy: owner.user_id,
          });
        }
        await tx.insert(s.onlineOrders).values({
          id: oid,
          tenantId,
          branchId: branch.id,
          orderNo: o.no,
          customerId: o.customerId,
          status: o.status,
          fulfilment: o.fulfilment,
          address: o.address,
          pincode: o.pincode,
          patientName: o.patient,
          prescriptionId: rxId,
          needsRx: o.needsRx,
          estimatedTotal: o.total,
          handoverOtp: "4821",
        });
        for (const [med, packs] of o.items) {
          if (!med) continue;
          await tx.insert(s.orderItems).values({
            tenantId,
            orderId: oid,
            medicineId: (med as { id: string }).id,
            qty: (med as { units_per_pack: number }).units_per_pack * (packs as number),
            mrpPerUnit: "5.00",
          });
        }
      }
      console.log("Added 3 online orders (2 NEW, 1 ACCEPTED) + 2 prescriptions");
    }

    // 7. Extra Expenses (for P&L reports)
    const expCheck = await one<{ n: number }>(tx, sql`SELECT count(*)::int AS n FROM expenses WHERE tenant_id = ${tenantId}`);
    if ((expCheck?.n ?? 0) <= 2) {
      await tx.insert(s.expenses).values([
        { tenantId, branchId: branch.id, expenseDate: t, category: "Electricity bill", amount: "450.00", mode: "UPI", note: "Monthly meter reading" },
        { tenantId, branchId: branch.id, expenseDate: addDays(t, -1), category: "Carry bags & labels", amount: "380.00", mode: "CASH", note: "Paper bags + thermal rolls" },
        { tenantId, branchId: branch.id, expenseDate: addDays(t, -3), category: "Store cleaning", amount: "300.00", mode: "CASH" },
      ]);
      console.log("Added 3 extra expenses");
    }

    // 8. Sample Distributor Order (DRAFT)
    const distCheck = await one<{ n: number }>(tx, sql`SELECT count(*)::int AS n FROM distributor_orders WHERE tenant_id = ${tenantId}`);
    if ((distCheck?.n ?? 0) === 0) {
      const doId = uuidv7();
      await tx.insert(s.distributorOrders).values({
        id: doId,
        tenantId,
        branchId: branch.id,
        supplierId: supId,
        orderNo: "DO-2026-001",
        status: "DRAFT",
        shareToken: "demo-po-" + uuidv7().slice(0, 8),
        createdBy: owner.user_id,
      });
      const lowMeds = await rows<{ id: string }>(tx, sql`SELECT id FROM medicines WHERE tenant_id = ${tenantId} LIMIT 4`);
      for (const [i, m] of lowMeds.entries()) {
        await tx.insert(s.distributorOrderItems).values({
          tenantId,
          orderId: doId,
          medicineId: m.id,
          qtyPacks: 10 + i * 5,
        });
      }
      console.log("Added 1 draft distributor purchase order (DO-2026-001)");
    }
  });

  console.log("\nDone! Full demo data seeded for Shiva Medicals.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
