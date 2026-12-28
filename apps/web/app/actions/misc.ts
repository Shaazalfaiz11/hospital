"use server";
import { z } from "zod";
import { ExpenseInput, PrescriptionInput, StaffInput } from "@medstore/contracts";
import { AppError, addStaff, audit, setPin, setStaffActive, updateTenantSlug, uuidv7 } from "@medstore/core";
import { s, sql } from "@medstore/db";
import { staffAction } from "@/lib/actions";
import { invalidateStoreCache } from "@/lib/customer";

const Id = z.string().uuid();
const opt = (max: number) => z.string().max(max).optional().nullable().transform((v) => (v ? v : null));

// ---------------------------------------------------------------- prescriptions
export async function createPrescriptionAction(raw: unknown) {
  return staffAction("prescriptions.upload", async (ctx, tx) => {
    const input = PrescriptionInput.parse(raw);
    const id = uuidv7();
    await tx.insert(s.prescriptions).values({
      id,
      tenantId: ctx.tenantId,
      branchId: ctx.branchId,
      patientName: input.patientName,
      patientMobile: input.patientMobile || null,
      doctorId: input.doctorId ?? null,
      doctorName: input.doctorName || null,
      doctorAddress: input.doctorAddress || null,
      rxDate: input.rxDate || null,
      notes: input.notes || null,
      source: "COUNTER",
      status: "PENDING",
      createdBy: ctx.userId,
    });
    if (input.fileIds.length) {
      await tx.insert(s.prescriptionPages).values(input.fileIds.map((fileId, i) => ({ tenantId: ctx.tenantId, prescriptionId: id, fileId, pageNo: i + 1 })));
    }
    await audit(tx, ctx, "prescription.create", "prescription", id);
    return { id };
  });
}

// ---------------------------------------------------------------- expenses
export async function addExpenseAction(raw: unknown) {
  return staffAction("expenses.manage", async (ctx, tx) => {
    const e = ExpenseInput.parse(raw);
    await tx.insert(s.expenses).values({ tenantId: ctx.tenantId, branchId: ctx.branchId, expenseDate: e.expenseDate, category: e.category, amount: e.amount, mode: e.mode, note: e.note || null, createdBy: ctx.userId });
    return { ok: true };
  });
}

export async function deleteExpenseAction(id: string) {
  return staffAction("expenses.manage", async (ctx, tx) => {
    await tx.execute(sql`DELETE FROM expenses WHERE tenant_id = ${ctx.tenantId} AND id = ${Id.parse(id)}`);
    await audit(tx, ctx, "expense.delete", "expense", id);
    return { ok: true };
  });
}

// ---------------------------------------------------------------- settings
const PharmacyInput = z.object({
  name: z.string().min(2).max(120),
  gstin: opt(15),
  gstScheme: z.enum(["REGULAR", "COMPOSITION"]),
  roundOff: z.boolean(),
  staffMaxDiscountPct: z.coerce.number().min(0).max(100),
  managerMaxDiscountPct: z.coerce.number().min(0).max(100),
  nearExpiryDays: z.coerce.number().int().min(7).max(365),
  largeAdjustUnits: z.coerce.number().int().min(1).max(100000),
  billFooter: opt(300),
});

export async function savePharmacyAction(raw: unknown) {
  return staffAction("settings.manage", async (ctx, tx) => {
    const p = PharmacyInput.parse(raw);
    await tx.execute(sql`UPDATE tenants SET name = ${p.name}, gstin = ${p.gstin?.toUpperCase() ?? null}, gst_scheme = ${p.gstScheme} WHERE id = ${ctx.tenantId}`);
    await tx.execute(
      sql`UPDATE settings SET round_off = ${p.roundOff}, staff_max_discount_pct = ${p.staffMaxDiscountPct}, manager_max_discount_pct = ${p.managerMaxDiscountPct},
            near_expiry_days = ${p.nearExpiryDays}, large_adjust_units = ${p.largeAdjustUnits}, bill_footer = ${p.billFooter}
          WHERE tenant_id = ${ctx.tenantId}`,
    );
    await audit(tx, ctx, "settings.update", "tenant", ctx.tenantId, null, p);
    return { ok: true };
  });
}

const BranchInput = z.object({
  code: z.string().min(2).max(10).regex(/^[A-Z0-9]+$/, "Use capital letters and numbers"),
  name: z.string().min(2).max(120),
  address: opt(300),
  pincode: z.string().regex(/^\d{6}$/).optional().nullable().or(z.literal("")).transform((v) => v || null),
  phone: opt(15),
  licenceName: opt(120),
  licenceHolder: opt(120),
});

export async function saveBranchAction(raw: unknown, id?: string | null) {
  return staffAction("settings.manage", async (ctx, tx) => {
    const b = BranchInput.parse(raw);
    if (id) {
      await tx.update(s.branches).set(b).where(sql`tenant_id = ${ctx.tenantId} AND id = ${Id.parse(id)}`);
    } else {
      await tx.insert(s.branches).values({ tenantId: ctx.tenantId, ...b });
    }
    await audit(tx, ctx, id ? "branch.update" : "branch.create", "branch", id ?? null, null, b);
    return { ok: true };
  });
}

export async function addLicenceAction(raw: unknown) {
  return staffAction("settings.manage", async (ctx, tx) => {
    const l = z
      .object({ branchId: Id, formType: z.string().min(2).max(10), number: z.string().min(2).max(60), validTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")), fileId: Id.optional().nullable() })
      .parse(raw);
    await tx.insert(s.licences).values({ tenantId: ctx.tenantId, branchId: l.branchId, formType: l.formType, number: l.number, validTo: l.validTo || null, fileId: l.fileId ?? null });
    invalidateStoreCache(ctx.tenantSlug);
    return { ok: true };
  });
}

export async function deleteLicenceAction(id: string) {
  return staffAction("settings.manage", async (ctx, tx) => {
    await tx.execute(sql`DELETE FROM licences WHERE tenant_id = ${ctx.tenantId} AND id = ${Id.parse(id)}`);
    invalidateStoreCache(ctx.tenantSlug);
    return { ok: true };
  });
}

export async function addPharmacistAction(raw: unknown) {
  return staffAction("settings.manage", async (ctx, tx) => {
    const p = z.object({ branchId: Id, fullName: z.string().min(2).max(80), regNo: z.string().min(2).max(40), councilState: opt(40), photoFileId: Id.optional().nullable() }).parse(raw);
    await tx.insert(s.pharmacists).values({ tenantId: ctx.tenantId, branchId: p.branchId, fullName: p.fullName, regNo: p.regNo, councilState: p.councilState, photoFileId: p.photoFileId ?? null });
    invalidateStoreCache(ctx.tenantSlug);
    return { ok: true };
  });
}

export async function removePharmacistAction(id: string) {
  return staffAction("settings.manage", async (ctx, tx) => {
    await tx.execute(sql`UPDATE pharmacists SET is_appointed = false WHERE tenant_id = ${ctx.tenantId} AND id = ${Id.parse(id)}`);
    invalidateStoreCache(ctx.tenantSlug);
    return { ok: true };
  });
}

export async function updatePharmacistPhotoAction(id: string, photoFileId: string | null) {
  return staffAction("settings.manage", async (ctx, tx) => {
    await tx.execute(
      sql`UPDATE pharmacists SET photo_file_id = ${photoFileId ? Id.parse(photoFileId) : null}
          WHERE tenant_id = ${ctx.tenantId} AND id = ${Id.parse(id)}`,
    );
    await audit(tx, ctx, "pharmacist.photo", "pharmacist", id);
    invalidateStoreCache(ctx.tenantSlug);
    return { ok: true };
  });
}

export async function addStaffAction(raw: unknown) {
  return staffAction("users.manage", async (ctx, tx) => ({ id: await addStaff(tx, ctx, StaffInput.parse(raw)) }));
}

export async function setStaffActiveAction(userId: string, active: boolean) {
  return staffAction("users.manage", async (ctx, tx) => {
    await setStaffActive(tx, ctx, Id.parse(userId), active);
    return { ok: true };
  });
}

export async function setPinAction(userId: string, pin: string) {
  return staffAction(null, async (ctx, tx) => {
    // Anyone may change their own PIN; only the owner may set others'.
    if (userId !== ctx.userId && ctx.role !== "OWNER") throw new AppError("FORBIDDEN", "Only the owner can set another person's PIN", 403);
    await setPin(tx, ctx, Id.parse(userId), pin);
    return { ok: true };
  });
}

// ---------------------------------------------------------------- website & online orders
const SiteInput = z.object({
  tagline: opt(120),
  about: opt(1000),
  hours: opt(200),
  phone: opt(15),
  whatsapp: opt(15),
  mapUrl: z.string().url().max(500).optional().nullable().or(z.literal("")).transform((v) => v || null),
  googleReviewUrl: z.string().url().max(500).optional().nullable().or(z.literal("")).transform((v) => v || null),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  logoFileId: Id.optional().nullable(),
  removeLogo: z.boolean().optional(),
  onlineOrdersEnabled: z.boolean(),
  deliveryPincodes: z.string().max(500).transform((v) => [...new Set(v.split(/[\s,]+/).filter((x) => /^\d{6}$/.test(x)))]),
  autoCancelMinutes: z.coerce.number().int().min(15).max(1440),
  fewLeftPacks: z.coerce.number().int().min(0).max(100),
});

export async function saveWebsiteAction(raw: unknown) {
  return staffAction("website.manage", async (ctx, tx) => {
    const w = SiteInput.parse(raw);
    const nextLogo = w.removeLogo ? null : w.logoFileId ?? undefined;
    if (nextLogo === null) {
      await tx.execute(
        sql`UPDATE site_settings SET tagline = ${w.tagline}, about = ${w.about}, hours = ${w.hours}, phone = ${w.phone}, whatsapp = ${w.whatsapp},
              map_url = ${w.mapUrl}, google_review_url = ${w.googleReviewUrl}, primary_color = ${w.primaryColor}, logo_file_id = NULL
            WHERE tenant_id = ${ctx.tenantId}`,
      );
    } else {
      await tx.execute(
        sql`UPDATE site_settings SET tagline = ${w.tagline}, about = ${w.about}, hours = ${w.hours}, phone = ${w.phone}, whatsapp = ${w.whatsapp},
              map_url = ${w.mapUrl}, google_review_url = ${w.googleReviewUrl}, primary_color = ${w.primaryColor}, logo_file_id = coalesce(${nextLogo ?? null}::uuid, logo_file_id)
            WHERE tenant_id = ${ctx.tenantId}`,
      );
    }
    const pincodesCsv = w.deliveryPincodes.join(",");
    await tx.execute(
      sql`UPDATE settings SET online_orders_enabled = ${w.onlineOrdersEnabled},
            delivery_pincodes = CASE WHEN ${pincodesCsv} = '' THEN ARRAY[]::text[] ELSE string_to_array(${pincodesCsv}, ',') END,
            auto_cancel_minutes = ${w.autoCancelMinutes}, few_left_packs = ${w.fewLeftPacks}
          WHERE tenant_id = ${ctx.tenantId}`,
    );
    await audit(tx, ctx, "website.update", "tenant", ctx.tenantId);
    invalidateStoreCache(ctx.tenantSlug);
    return { ok: true };
  });
}

export async function updateSlugAction(rawSlug: string) {
  return staffAction("website.manage", async (ctx, tx) => {
    const res = await updateTenantSlug(tx, ctx, rawSlug);
    invalidateStoreCache(ctx.tenantSlug);
    invalidateStoreCache(res.slug);
    return res;
  });
}
