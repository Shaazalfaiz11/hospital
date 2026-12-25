/**
 * Demo pharmacy for local development: `pnpm db:seed`.
 * Logins (password demo1234): owner 9999999999 (PIN 1234), pharmacist 9888888888 (PIN 2222), staff 9777777777.
 */
import { addDays, formatExpiry } from "@medstore/calc";
import { one, pool, s, sql, withSystem, withTenant } from "@medstore/db";
import { today, uuidv7, type Ctx } from "./common";
import { hashSecret } from "./crypto";
import { finalizePurchase } from "./purchases";
import { finalizeSale } from "./sales";

const SLUG = "shivamedicals";

const MEDICINES: [name: string, generic: string, strength: string, mfr: string, schedule: "NONE" | "H" | "H1", upp: number, gst: number, mrp: number, rate: number, cat: string][] = [
  ["Dolo 650 Tablet", "Paracetamol", "650 mg", "Micro Labs", "NONE", 15, 12, 30.91, 21.5, "Pain & Fever"],
  ["Crocin Advance Tablet", "Paracetamol", "500 mg", "GSK", "NONE", 15, 12, 20.43, 14.2, "Pain & Fever"],
  ["Calpol 500 Tablet", "Paracetamol", "500 mg", "GSK", "NONE", 15, 12, 15.48, 10.8, "Pain & Fever"],
  ["Combiflam Tablet", "Ibuprofen + Paracetamol", "400/325 mg", "Sanofi", "NONE", 20, 12, 44.9, 31.4, "Pain & Fever"],
  ["Pan 40 Tablet", "Pantoprazole", "40 mg", "Alkem", "H", 15, 12, 155.0, 92.0, "Gastro"],
  ["Pantocid DSR Capsule", "Pantoprazole + Domperidone", "40/30 mg", "Sun Pharma", "H", 15, 12, 225.5, 140.0, "Gastro"],
  ["Rantac 150 Tablet", "Ranitidine", "150 mg", "J B Chemicals", "NONE", 30, 12, 40.6, 27.0, "Gastro"],
  ["Digene Gel Mint", "Antacid", "200 ml", "Abbott", "NONE", 1, 12, 158.0, 112.0, "Gastro"],
  ["ORS Electral Powder", "Oral rehydration salts", "21.8 g", "FDC", "NONE", 1, 5, 22.0, 15.5, "Gastro"],
  ["Azithral 500 Tablet", "Azithromycin", "500 mg", "Alembic", "H", 5, 12, 119.5, 74.0, "Antibiotic"],
  ["Augmentin 625 Duo Tablet", "Amoxicillin + Clavulanic acid", "500/125 mg", "GSK", "H", 10, 12, 223.6, 150.0, "Antibiotic"],
  ["Taxim-O 200 Tablet", "Cefixime", "200 mg", "Alkem", "H", 10, 12, 109.0, 68.0, "Antibiotic"],
  ["Cetirizine 10 Tablet", "Cetirizine", "10 mg", "Cipla", "NONE", 10, 12, 18.5, 9.0, "Allergy"],
  ["Allegra 120 Tablet", "Fexofenadine", "120 mg", "Sanofi", "NONE", 10, 12, 230.0, 160.0, "Allergy"],
  ["Montair LC Tablet", "Montelukast + Levocetirizine", "10/5 mg", "Cipla", "H", 10, 12, 218.0, 140.0, "Allergy"],
  ["Glycomet 500 SR Tablet", "Metformin", "500 mg", "USV", "H", 20, 12, 32.9, 21.0, "Diabetes"],
  ["Janumet 50/500 Tablet", "Sitagliptin + Metformin", "50/500 mg", "MSD", "H", 15, 12, 498.0, 340.0, "Diabetes"],
  ["Telma 40 Tablet", "Telmisartan", "40 mg", "Glenmark", "H", 15, 12, 216.0, 140.0, "Heart & BP"],
  ["Amlong 5 Tablet", "Amlodipine", "5 mg", "Micro Labs", "H", 15, 12, 45.0, 28.0, "Heart & BP"],
  ["Ecosprin 75 Tablet", "Aspirin", "75 mg", "USV", "NONE", 14, 12, 5.08, 3.1, "Heart & BP"],
  ["Atorva 10 Tablet", "Atorvastatin", "10 mg", "Zydus", "H", 15, 12, 98.5, 60.0, "Heart & BP"],
  ["Shelcal 500 Tablet", "Calcium + Vitamin D3", "500 mg", "Torrent", "NONE", 15, 12, 120.0, 78.0, "Vitamins"],
  ["Becosules Capsule", "Vitamin B complex", "—", "Pfizer", "NONE", 20, 12, 49.0, 33.0, "Vitamins"],
  ["Limcee 500 Tablet", "Vitamin C", "500 mg", "Abbott", "NONE", 15, 12, 25.0, 16.5, "Vitamins"],
  ["Benadryl Cough Syrup", "Diphenhydramine", "150 ml", "J&J", "NONE", 1, 12, 136.0, 95.0, "Cough & Cold"],
  ["Ascoril LS Syrup", "Levosalbutamol + Ambroxol", "100 ml", "Glenmark", "H", 1, 12, 118.0, 78.0, "Cough & Cold"],
  ["Volini Gel", "Diclofenac", "30 g", "Sun Pharma", "NONE", 1, 12, 125.0, 88.0, "Pain & Fever"],
  ["Betadine Ointment", "Povidone-iodine", "20 g", "Win-Medicare", "NONE", 1, 12, 137.0, 95.0, "First aid"],
  ["Alprax 0.25 Tablet", "Alprazolam", "0.25 mg", "Torrent", "H1", 15, 12, 39.8, 24.0, "Neuro"],
  ["Zifi 200 Tablet", "Cefixime", "200 mg", "FDC", "H1", 10, 12, 105.0, 66.0, "Antibiotic"],
];

async function main() {
  const existing = await withSystem((tx) => one(tx, sql`SELECT id FROM tenants WHERE slug = ${SLUG}`));
  if (existing) {
    console.log(`Demo pharmacy "${SLUG}" already exists — nothing to do.`);
    return;
  }

  const tenantId = uuidv7();
  const branchId = uuidv7();
  const password = await hashSecret("demo1234");
  const users = [
    { id: uuidv7(), name: "Shiva Prasad", mobile: "9999999999", email: "owner@example.com", role: "OWNER" as const, pin: "1234" },
    { id: uuidv7(), name: "Ravi Kumar", mobile: "9888888888", email: null, role: "PHARMACIST" as const, pin: "2222" },
    { id: uuidv7(), name: "Anita", mobile: "9777777777", email: null, role: "STAFF" as const, pin: null },
  ];

  await withSystem(async (tx) => {
    await tx.insert(s.tenants).values({ id: tenantId, name: "Shiva Medicals", slug: SLUG, gstin: "09ABCDE1234F1Z5", stateCode: "09" });
    await tx.insert(s.branches).values({
      id: branchId,
      tenantId,
      code: "MAIN",
      name: "Shiva Medicals, Hazratganj",
      address: "12 Ashok Marg, Hazratganj, Lucknow, Uttar Pradesh",
      pincode: "226001",
      phone: "9999999999",
      licenceName: "Shiva Medicals",
      licenceHolder: "Shiva Prasad",
      isDefault: true,
    });
    await tx.insert(s.settings).values({ tenantId, onlineOrdersEnabled: true, deliveryPincodes: ["226001", "226010", "226016"] });
    await tx.insert(s.siteSettings).values({
      tenantId,
      tagline: "Your neighbourhood pharmacy since 1998",
      about: "Genuine medicines, a registered pharmacist on duty, and home delivery in Hazratganj.",
      hours: "Mon–Sat 8:00 am – 10:30 pm · Sun 9:00 am – 2:00 pm",
      phone: "9999999999",
      whatsapp: "9999999999",
    });
    await tx.insert(s.licences).values([
      { tenantId, branchId, formType: "20B", number: "UP-LKO-20B-104522", validTo: "2030-03-31" },
      { tenantId, branchId, formType: "21B", number: "UP-LKO-21B-104523", validTo: "2030-03-31" },
    ]);
    await tx.insert(s.pharmacists).values({ tenantId, branchId, fullName: "Ravi Kumar", regNo: "UPPC/2011/45678", councilState: "Uttar Pradesh" });
    for (const u of users) {
      await tx.insert(s.users).values({ id: u.id, name: u.name, mobile: u.mobile, email: u.email, passwordHash: password });
      await tx.insert(s.memberships).values({ userId: u.id, tenantId, role: u.role, pinHash: u.pin ? await hashSecret(u.pin) : null });
    }
  });

  const ctx: Ctx = { tenantId, branchId, userId: users[0].id, role: "OWNER" };
  await withTenant(tenantId, async (tx) => {
    const suppliers = [
      { id: uuidv7(), name: "Lucknow Pharma Distributors", gstin: "09AAACL1234M1Z2", whatsapp: "9811111111", dlNo: "UP-LKO-W-2201" },
      { id: uuidv7(), name: "Awadh Medical Agencies", gstin: "09AABFA5678K1Z9", whatsapp: "9822222222", dlNo: "UP-LKO-W-3307" },
      { id: uuidv7(), name: "City Drug House", gstin: "09AADCC9012P1Z4", whatsapp: "9833333333", dlNo: "UP-LKO-W-4410" },
    ];
    await tx.insert(s.suppliers).values(suppliers.map((x) => ({ ...x, tenantId, address: "Aminabad, Lucknow" })));

    const medIds: string[] = [];
    for (const [i, m] of MEDICINES.entries()) {
      const id = uuidv7();
      medIds.push(id);
      await tx.insert(s.medicines).values({
        id,
        tenantId,
        name: m[0],
        generic: m[1],
        strength: m[2],
        manufacturer: m[3],
        schedule: m[4],
        unitsPerPack: m[5],
        packLabel: m[5] === 1 ? "pack" : "strip",
        looseAllowed: m[5] > 1,
        gstRate: String(m[6]),
        hsn: "3004",
        category: m[9],
        minStock: m[5] * (i % 3 === 0 ? 10 : 5),
      });
      await tx.insert(s.medicineBarcodes).values({ tenantId, medicineId: id, barcode: `890${String(1000000000 + i * 7919).slice(0, 10)}` });
    }

    // Three distributor bills give the store its opening stock.
    const t = today();
    const exp = (days: number) => formatExpiry(addDays(t, days));
    for (const [si, sup] of suppliers.entries()) {
      const lines = MEDICINES.map((m, i) => ({ m, i })).filter(({ i }) => i % 3 === si);
      await finalizePurchase(tx, ctx, {
        supplierId: sup.id,
        supplierBillNo: `INV-${2400 + si}`,
        billDate: addDays(t, -10 + si),
        source: "MANUAL",
        lines: lines.map(({ m, i }) => ({
          medicineId: medIds[i],
          batchNo: `${m[3].slice(0, 2).toUpperCase()}${24100 + i}`,
          // A few batches expire soon so the expiry alerts have something to show.
          expiry: i % 10 === 4 ? exp(25) : i % 10 === 7 ? exp(70) : exp(400 + i * 10),
          mrpPerPack: String(m[7]),
          ratePerPack: String(m[8]),
          qtyPacks: i % 5 === 2 ? 2 : 10 + (i % 4) * 5, // some start low
          freePacks: i % 4 === 0 ? 1 : 0,
          discountPct: 0,
          gstRate: String(m[6]),
          supplierItemName: `${m[0].toUpperCase().replace(" TABLET", " TAB")} ${m[5]}S`,
        })),
      });
    }

    // A couple of counter bills for today's dashboard.
    await finalizeSale(tx, ctx, {
      idempotencyKey: `seed-${uuidv7()}`,
      channel: "POS",
      customer: { name: "Meena Verma", mobile: "9876543210" },
      lines: [
        { medicineId: medIds[0], qty: 15, discountPct: 0 },
        { medicineId: medIds[12], qty: 10, discountPct: 5 },
      ],
      payments: [],
    });
    await finalizeSale(tx, ctx, {
      idempotencyKey: `seed-${uuidv7()}`,
      channel: "POS",
      customer: { name: "Arun Singh", mobile: "9876500000" },
      doctor: { name: "Dr. S. K. Mishra", address: "Nirala Nagar, Lucknow" },
      lines: [
        { medicineId: medIds[4], qty: 15, discountPct: 10 },
        { medicineId: medIds[21], qty: 30, discountPct: 0 },
      ],
      payments: [],
    });
    await tx.insert(s.expenses).values([
      { tenantId, branchId, expenseDate: t, category: "Tea & snacks", amount: "120.00", mode: "CASH" },
      { tenantId, branchId, expenseDate: t, category: "Delivery fuel", amount: "200.00", mode: "UPI" },
    ]);
  });

  console.log(`Seeded "${SLUG}". Staff app: http://app.localhost:3100  ·  Website: http://${SLUG}.localhost:3100`);
  console.log("Logins (password demo1234): owner 9999999999 (PIN 1234), pharmacist 9888888888 (PIN 2222), staff 9777777777");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
