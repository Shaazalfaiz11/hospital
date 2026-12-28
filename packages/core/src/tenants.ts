import { D, expiryToDate, m2, m4 } from "@medstore/calc";
import type { z } from "zod";
import { SlugSchema, type CategoryInput, type MedicineInput, type OpeningStockRow, type SignupInput, type StaffInput, type SupplierInput } from "@medstore/contracts";
import { one, rows, s, sql, withSystem, type Executor, type Tx } from "@medstore/db";
import { AppError, assert, audit, today, uuidv7, type Ctx } from "./common";
import { BUILT_IN_MEDICINES_240 } from "./catalog-240";
import { hashSecret } from "./crypto";
import { isSubscriptionActive, subscriptionGateEnabled } from "./razorpay";
import { moveStock } from "./stock";

/** Checks whether a pharmacy website slug is valid and unused. */
export async function checkSlugAvailability(raw: string, excludeTenantId?: string | null): Promise<{ slug: string; available: boolean; reason?: string }> {
  const parsed = SlugSchema.safeParse(raw);
  if (!parsed.success) {
    return { slug: raw.trim().toLowerCase(), available: false, reason: parsed.error.issues[0]?.message ?? "Invalid website name" };
  }
  const slug = parsed.data;
  const taken = await withSystem((tx) =>
    excludeTenantId
      ? one<{ id: string }>(tx, sql`SELECT id FROM tenants WHERE slug = ${slug} AND id <> ${excludeTenantId}`)
      : one<{ id: string }>(tx, sql`SELECT id FROM tenants WHERE slug = ${slug}`),
  );
  if (taken) return { slug, available: false, reason: "That website name is already taken." };
  return { slug, available: true };
}

/** Updates a pharmacy's personal website slug after checking uniqueness and reserved names. */
export async function updateTenantSlug(tx: Tx, ctx: Ctx, raw: string) {
  const slug = SlugSchema.parse(raw);
  const current = await one<{ slug: string }>(tx, sql`SELECT slug FROM tenants WHERE id = ${ctx.tenantId}`);
  assert(current, "NOT_FOUND", "Pharmacy not found", 404);
  if (current.slug === slug) return { slug };
  const taken = await withSystem((stx) => one<{ id: string }>(stx, sql`SELECT id FROM tenants WHERE slug = ${slug} AND id <> ${ctx.tenantId}`));
  assert(!taken, "CONFLICT", "That website name is taken. Try another.", 409);
  await tx.execute(sql`UPDATE tenants SET slug = ${slug} WHERE id = ${ctx.tenantId}`);
  await audit(tx, ctx, "website.slug_update", "tenant", ctx.tenantId, { slug: current.slug }, { slug });
  return { slug };
}

/** Self-serve signup: pharmacy, main branch, settings, owner user and membership. */
export async function createPharmacy(input: z.infer<typeof SignupInput>) {
  const passwordHash = await hashSecret(input.password);
  const pinHash = await hashSecret(input.ownerPin);
  return withSystem(async (tx) => {
    const taken = await one(tx, sql`SELECT 1 FROM tenants WHERE slug = ${input.slug}`);
    assert(!taken, "CONFLICT", "That website name is taken. Try another.", 409);
    const existingUser = await one<{ id: string }>(tx, sql`SELECT id FROM users WHERE mobile = ${input.mobile}`);
    assert(!existingUser, "CONFLICT", "This mobile number already has an account. Log in instead.", 409);
    const tenantId = uuidv7();
    const userId = uuidv7();
    await tx.insert(s.tenants).values({ id: tenantId, name: input.pharmacyName, slug: input.slug, stateCode: input.stateCode });
    await tx.insert(s.branches).values({
      tenantId,
      code: "MAIN",
      name: input.pharmacyName,
      address: input.address || null,
      pincode: input.pincode || null,
      phone: input.mobile,
      licenceName: input.pharmacyName,
      licenceHolder: input.ownerName,
      isDefault: true,
    });
    await tx.insert(s.settings).values({ tenantId });
    await tx.insert(s.siteSettings).values({ tenantId, phone: input.mobile, whatsapp: input.mobile });
    await tx.insert(s.users).values({ id: userId, name: input.ownerName, mobile: input.mobile, email: input.email || null, passwordHash });
    await tx.insert(s.memberships).values({ userId, tenantId, role: "OWNER", pinHash });
    return { tenantId, userId };
  });
}

/** Adds a staff member, or gives an existing user (same mobile) access to this pharmacy. */
export async function addStaff(tx: Tx, ctx: Ctx, input: z.infer<typeof StaffInput>) {
  let user = await one<{ id: string }>(tx, sql`SELECT id FROM users WHERE mobile = ${input.mobile}`);
  if (!user) {
    assert(input.password, "VALIDATION", "Set a password for the new user (8+ characters)", 400);
    const id = uuidv7();
    await tx.insert(s.users).values({ id, name: input.name, mobile: input.mobile, passwordHash: await hashSecret(input.password) });
    user = { id };
  }
  const pinHash = input.pin ? await hashSecret(input.pin) : null;
  await tx.execute(
    sql`INSERT INTO memberships (id, user_id, tenant_id, role, pin_hash, max_discount_pct)
        VALUES (${uuidv7()}, ${user.id}, ${ctx.tenantId}, ${input.role}, ${pinHash}, ${input.maxDiscountPct ?? null})
        ON CONFLICT (user_id, tenant_id) DO UPDATE SET role = excluded.role, is_active = true,
          pin_hash = coalesce(excluded.pin_hash, memberships.pin_hash), max_discount_pct = excluded.max_discount_pct`,
  );
  await audit(tx, ctx, "staff.save", "user", user.id, null, { role: input.role });
  return user.id;
}

export async function setStaffActive(tx: Tx, ctx: Ctx, userId: string, active: boolean) {
  assert(userId !== ctx.userId, "INVALID_STATE", "You cannot deactivate yourself", 409);
  await tx.execute(sql`UPDATE memberships SET is_active = ${active} WHERE tenant_id = ${ctx.tenantId} AND user_id = ${userId}`);
  if (!active) await tx.execute(sql`DELETE FROM sessions WHERE user_id = ${userId} AND active_tenant_id = ${ctx.tenantId}`);
  await audit(tx, ctx, active ? "staff.activate" : "staff.deactivate", "user", userId);
}

export async function setPin(tx: Tx, ctx: Ctx, userId: string, pin: string) {
  assert(/^\d{4,6}$/.test(pin), "VALIDATION", "PIN must be 4 to 6 digits", 400);
  await tx.execute(sql`UPDATE memberships SET pin_hash = ${await hashSecret(pin)} WHERE tenant_id = ${ctx.tenantId} AND user_id = ${userId}`);
  await audit(tx, ctx, "staff.pin", "user", userId);
}

export async function saveMedicine(tx: Tx, ctx: Ctx, input: MedicineInput, id?: string | null) {
  const values = {
    name: input.name.trim(),
    generic: input.generic || null,
    strength: input.strength || null,
    manufacturer: input.manufacturer || null,
    category: input.category || null,
    hsn: input.hsn || null,
    gstRate: m2(input.gstRate),
    schedule: input.schedule,
    unitsPerPack: input.unitsPerPack,
    packLabel: input.packLabel,
    looseAllowed: input.looseAllowed,
    minStock: input.minStock,
  };
  let medicineId = id ?? null;
  if (medicineId) {
    const r = await one(tx, sql`SELECT id FROM medicines WHERE tenant_id = ${ctx.tenantId} AND id = ${medicineId}`);
    assert(r, "NOT_FOUND", "Medicine not found", 404);
    await tx.update(s.medicines).set(values).where(sql`id = ${medicineId}`);
  } else {
    if (subscriptionGateEnabled()) {
      const tenant = await one<{ subscription_status: string; subscription_valid_until: string | Date | null }>(
        tx,
        sql`SELECT subscription_status, subscription_valid_until FROM tenants WHERE id = ${ctx.tenantId}`,
      );
      assert(
        tenant && isSubscriptionActive(tenant.subscription_status, tenant.subscription_valid_until),
        "PAYMENT_REQUIRED",
        "Your subscription is not active. Complete payment in Billing & Plan to add new medicines.",
        402,
      );
    }
    const dup = await one(tx, sql`SELECT id FROM medicines WHERE tenant_id = ${ctx.tenantId} AND lower(name) = lower(${values.name}) AND is_active`);
    assert(!dup, "CONFLICT", `${values.name} already exists`, 409);
    medicineId = uuidv7();
    await tx.insert(s.medicines).values({ id: medicineId, tenantId: ctx.tenantId, ...values });
  }
  if (input.barcode) {
    await tx.execute(
      sql`INSERT INTO medicine_barcodes (id, tenant_id, medicine_id, barcode) VALUES (${uuidv7()}, ${ctx.tenantId}, ${medicineId}, ${input.barcode})
          ON CONFLICT DO NOTHING`,
    );
  }
  await audit(tx, ctx, id ? "medicine.update" : "medicine.create", "medicine", medicineId);
  return medicineId;
}

export const DEFAULT_CATEGORIES: { name: string; description: string; color: CategoryInput["color"] }[] = [
  { name: "Antibiotics", description: "Medicines used to treat bacterial infections", color: "blue" },
  { name: "Analgesics", description: "Pain relief and anti-inflammatory medicines", color: "rose" },
  { name: "Cardiovascular", description: "Heart and blood pressure medications", color: "pink" },
  { name: "Diabetes", description: "Blood sugar management medications", color: "amber" },
  { name: "Respiratory", description: "Asthma, cough and respiratory treatments", color: "cyan" },
  { name: "Antihistamines", description: "Allergy and anti-histamine medicines", color: "violet" },
  { name: "Gastrointestinal", description: "Acidity, digestion and stomach care", color: "emerald" },
  { name: "Vitamins", description: "Vitamins, minerals and health supplements", color: "orange" },
  { name: "Dermatology", description: "Skin care, creams and topical treatments", color: "lime" },
  { name: "Pediatric", description: "Syrups, drops and medicines for children", color: "slate" },
];

export interface CategorySummary {
  id: string | null;
  name: string;
  description: string | null;
  color: string;
  count: number;
}

/** Lists saved categories merged with any category strings already used on medicines (single SQL round-trip). */
export async function listCategories(ex: Executor, tenantId: string): Promise<CategorySummary[]> {
  const merged = await rows<{ id: string | null; name: string; description: string | null; color: string | null; count: number }>(
    ex,
    sql`WITH saved AS (
          SELECT id, name, description, color, lower(name) AS key
          FROM medicine_categories WHERE tenant_id = ${tenantId}
        ), used AS (
          SELECT lower(trim(category)) AS key, min(trim(category)) AS name, count(*)::int AS n
          FROM medicines
          WHERE tenant_id = ${tenantId} AND is_active AND category IS NOT NULL AND trim(category) <> ''
          GROUP BY lower(trim(category))
        )
        SELECT s.id, coalesce(s.name, u.name) AS name, s.description, s.color, coalesce(u.n, 0)::int AS count
        FROM saved s FULL OUTER JOIN used u ON u.key = s.key
        ORDER BY lower(coalesce(s.name, u.name))`,
  );
  return merged.map((c) => {
    if (c.id) return { id: c.id, name: c.name, description: c.description, color: c.color ?? "blue", count: c.count };
    const preset = DEFAULT_CATEGORIES.find((d) => d.name.toLowerCase() === c.name.toLowerCase());
    return { id: null, name: c.name, description: preset?.description ?? null, color: preset?.color ?? "blue", count: c.count };
  });
}

export async function saveCategory(tx: Tx, ctx: Ctx, input: CategoryInput, id?: string | null) {
  const name = input.name.trim();
  const description = input.description?.trim() || null;
  if (id) {
    const existing = await one<{ id: string; name: string }>(
      tx,
      sql`SELECT id, name FROM medicine_categories WHERE tenant_id = ${ctx.tenantId} AND id = ${id}`,
    );
    assert(existing, "NOT_FOUND", "Category not found", 404);
    const dup = await one<{ id: string }>(
      tx,
      sql`SELECT id FROM medicine_categories WHERE tenant_id = ${ctx.tenantId} AND lower(name) = lower(${name}) AND id <> ${id}`,
    );
    assert(!dup, "CONFLICT", `Category "${name}" already exists`, 409);
    await tx.execute(
      sql`UPDATE medicine_categories SET name = ${name}, description = ${description}, color = ${input.color} WHERE tenant_id = ${ctx.tenantId} AND id = ${id}`,
    );
    if (existing.name.toLowerCase() !== name.toLowerCase() || existing.name !== name) {
      await tx.execute(
        sql`UPDATE medicines SET category = ${name} WHERE tenant_id = ${ctx.tenantId} AND lower(trim(coalesce(category, ''))) = lower(${existing.name})`,
      );
    }
    await audit(tx, ctx, "category.update", "category", id, { name: existing.name }, { name });
    return id;
  }
  const dup = await one<{ id: string }>(
    tx,
    sql`SELECT id FROM medicine_categories WHERE tenant_id = ${ctx.tenantId} AND lower(name) = lower(${name})`,
  );
  assert(!dup, "CONFLICT", `Category "${name}" already exists`, 409);
  const newId = uuidv7();
  await tx.insert(s.medicineCategories).values({ id: newId, tenantId: ctx.tenantId, name, description, color: input.color });
  await audit(tx, ctx, "category.create", "category", newId, null, { name });
  return newId;
}

export async function deleteCategory(tx: Tx, ctx: Ctx, id: string) {
  const existing = await one<{ id: string; name: string }>(
    tx,
    sql`SELECT id, name FROM medicine_categories WHERE tenant_id = ${ctx.tenantId} AND id = ${id}`,
  );
  assert(existing, "NOT_FOUND", "Category not found", 404);
  await tx.execute(sql`UPDATE medicines SET category = NULL WHERE tenant_id = ${ctx.tenantId} AND lower(trim(coalesce(category, ''))) = lower(${existing.name})`);
  await tx.execute(sql`DELETE FROM medicine_categories WHERE tenant_id = ${ctx.tenantId} AND id = ${id}`);
  await audit(tx, ctx, "category.delete", "category", id, { name: existing.name });
}

export async function seedDefaultCategories(tx: Tx, ctx: Ctx) {
  let added = 0;
  for (const c of DEFAULT_CATEGORIES) {
    const dup = await one<{ id: string }>(
      tx,
      sql`SELECT id FROM medicine_categories WHERE tenant_id = ${ctx.tenantId} AND lower(name) = lower(${c.name})`,
    );
    if (!dup) {
      await tx.insert(s.medicineCategories).values({ tenantId: ctx.tenantId, name: c.name, description: c.description, color: c.color });
      added++;
    }
  }
  await audit(tx, ctx, "category.seed_defaults", "category", null, null, { added });
  return { added };
}

/**
 * Loads the curated 240 Indian medicines catalog for this pharmacy (idempotent).
 * Items start with in_built = true and show_on_website = false so the owner
 * explicitly toggles Present (Yes) / Not Present (No) for customer site display.
 */
export async function loadBuiltInMedicines(tx: Tx, ctx: Ctx) {
  await seedDefaultCategories(tx, ctx);
  const existing = await rows<{ key: string }>(
    tx,
    sql`SELECT lower(name) AS key FROM medicines WHERE tenant_id = ${ctx.tenantId}`,
  );
  const existingSet = new Set(existing.map((r) => r.key));
  const toInsert = BUILT_IN_MEDICINES_240.filter((m) => !existingSet.has(m.name.toLowerCase()));

  if (toInsert.length > 0) {
    const CHUNK = 60;
    for (let i = 0; i < toInsert.length; i += CHUNK) {
      const slice = toInsert.slice(i, i + CHUNK);
      await tx.insert(s.medicines).values(
        slice.map((m) => ({
          id: uuidv7(),
          tenantId: ctx.tenantId,
          name: m.name,
          generic: m.generic,
          strength: m.strength,
          manufacturer: m.manufacturer,
          category: m.category,
          hsn: m.hsn,
          gstRate: m.gstRate,
          schedule: m.schedule,
          unitsPerPack: m.unitsPerPack,
          packLabel: m.packLabel,
          looseAllowed: m.looseAllowed,
          minStock: 0,
          inBuilt: true,
          showOnWebsite: false,
          isActive: true,
        })),
      );
    }
    await audit(tx, ctx, "medicine.load_builtin", "tenant", ctx.tenantId, null, { added: toInsert.length });
  }
  return { added: toInsert.length, total: BUILT_IN_MEDICINES_240.length };
}

/** Toggles whether a single medicine is shown on the customer website (Present / Not Present). */
export async function setMedicineWebsiteVisible(tx: Tx, ctx: Ctx, medicineId: string, showOnWebsite: boolean) {
  const updated = await one<{ id: string }>(
    tx,
    sql`UPDATE medicines SET show_on_website = ${showOnWebsite}
        WHERE tenant_id = ${ctx.tenantId} AND id = ${medicineId}
        RETURNING id`,
  );
  assert(updated, "NOT_FOUND", "Medicine not found", 404);
  await audit(tx, ctx, showOnWebsite ? "medicine.website_show" : "medicine.website_hide", "medicine", medicineId);
  return { ok: true, showOnWebsite };
}

/** Bulk toggles Present (Yes) / Not Present (No) for built-in medicines (optionally scoped to one category). */
export async function bulkSetBuiltInWebsite(tx: Tx, ctx: Ctx, showOnWebsite: boolean, category?: string | null) {
  const catFilter = category?.trim() ? sql`AND lower(trim(coalesce(category, ''))) = lower(${category.trim()})` : sql``;
  const res = await tx.execute(
    sql`UPDATE medicines
        SET show_on_website = ${showOnWebsite}
        WHERE tenant_id = ${ctx.tenantId} AND in_built = true AND is_active = true ${catFilter}`,
  );
  const count = res.rowCount ?? 0;
  await audit(tx, ctx, "medicine.bulk_website_toggle", "tenant", ctx.tenantId, null, { showOnWebsite, category: category ?? null, count });
  return { ok: true, count };
}

export async function saveSupplier(tx: Tx, ctx: Ctx, input: z.infer<typeof SupplierInput>, id?: string | null) {
  const values = {
    name: input.name.trim(),
    gstin: input.gstin?.toUpperCase() || null,
    whatsapp: input.whatsapp?.replace(/\D/g, "").slice(-10) || null,
    phone: input.phone || null,
    address: input.address || null,
    dlNo: input.dlNo || null,
  };
  if (id) {
    await tx.update(s.suppliers).set(values).where(sql`tenant_id = ${ctx.tenantId} AND id = ${id}`);
    return id;
  }
  const newId = uuidv7();
  await tx.insert(s.suppliers).values({ id: newId, tenantId: ctx.tenantId, ...values });
  return newId;
}

/**
 * Opening stock for a new store: creates missing medicines (matched by name),
 * batches and OPENING stock moves. All rows or none.
 */
export async function importOpeningStock(tx: Tx, ctx: Ctx, input: z.infer<typeof OpeningStockRow>[]) {
  const date = today();
  let created = 0;
  let units = 0;
  for (const [i, r] of input.entries()) {
    const expiryDate = expiryToDate(r.expiry);
    if (!expiryDate) throw new AppError("VALIDATION", `Row ${i + 1} (${r.name}): expiry "${r.expiry}" should be MM/YY`, 400);
    if (expiryDate < date) throw new AppError("EXPIRED_BATCH", `Row ${i + 1} (${r.name}): batch ${r.batchNo} is expired`, 400);
    let med = await one<{ id: string; units_per_pack: number }>(
      tx,
      sql`SELECT id, units_per_pack FROM medicines WHERE tenant_id = ${ctx.tenantId} AND lower(name) = lower(${r.name.trim()}) AND is_active`,
    );
    if (!med) {
      const id = uuidv7();
      await tx.insert(s.medicines).values({
        id,
        tenantId: ctx.tenantId,
        name: r.name.trim(),
        manufacturer: r.manufacturer || null,
        gstRate: m2(r.gstRate),
        schedule: r.schedule,
        unitsPerPack: r.unitsPerPack,
      });
      med = { id, units_per_pack: r.unitsPerPack };
      created++;
    }
    const batchNo = r.batchNo.trim().toUpperCase();
    const unitCost = m4(D(r.costPerPack).dividedBy(med.units_per_pack));
    let batch = await one<{ id: string; expiry_date: string }>(
      tx,
      sql`SELECT id, expiry_date FROM batches WHERE tenant_id = ${ctx.tenantId} AND medicine_id = ${med.id} AND upper(batch_no) = ${batchNo}`,
    );
    if (!batch) {
      const id = uuidv7();
      await tx.insert(s.batches).values({ id, tenantId: ctx.tenantId, medicineId: med.id, batchNo, expiryDate, mrpPerPack: m2(r.mrpPerPack), unitCost });
      batch = { id, expiry_date: expiryDate };
    }
    await moveStock(tx, {
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      batchId: batch.id,
      medicineId: med.id,
      expiryDate: batch.expiry_date,
      type: "OPENING",
      bucket: "SELLABLE",
      delta: r.qtyUnits,
      unitCost,
      refType: "opening",
      reason: "Opening stock import",
      userId: ctx.userId,
    });
    units += r.qtyUnits;
  }
  await audit(tx, ctx, "stock.opening_import", "stock", null, null, { rows: input.length, created, units });
  return { rows: input.length, medicinesCreated: created, units };
}


