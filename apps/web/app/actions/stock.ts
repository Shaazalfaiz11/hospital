"use server";
import { z } from "zod";
import { CategoryInput, MedicineInput, OpeningStockRow, StockAdjustInput, StockDamageInput, SupplierReturnInput } from "@medstore/contracts";
import { adjustStock, audit, bulkSetBuiltInWebsite, deleteCategory, importOpeningStock, loadBuiltInMedicines, markDamaged, returnToSupplier, saveCategory, saveMedicine, seedDefaultCategories, setMedicineWebsiteVisible } from "@medstore/core";
import { sql } from "@medstore/db";
import { staffAction } from "@/lib/actions";

export async function adjustStockAction(raw: unknown) {
  return staffAction("stock.adjust", async (ctx, tx) => {
    await adjustStock(tx, ctx, StockAdjustInput.parse(raw));
    return { ok: true };
  });
}

export async function markDamagedAction(raw: unknown) {
  return staffAction("stock.view", async (ctx, tx) => {
    await markDamaged(tx, ctx, StockDamageInput.parse(raw));
    return { ok: true };
  });
}

export async function supplierReturnAction(raw: unknown) {
  return staffAction("purchases.manage", (ctx, tx) => returnToSupplier(tx, ctx, SupplierReturnInput.parse(raw)));
}

export async function saveMedicineAction(raw: unknown, id?: string | null) {
  return staffAction("medicines.edit", async (ctx, tx) => ({ id: await saveMedicine(tx, ctx, MedicineInput.parse(raw), id ? z.string().uuid().parse(id) : null) }));
}

export async function setMedicineActive(id: string, active: boolean) {
  return staffAction("medicines.edit", async (ctx, tx) => {
    await tx.execute(sql`UPDATE medicines SET is_active = ${active} WHERE tenant_id = ${ctx.tenantId} AND id = ${z.string().uuid().parse(id)}`);
    await audit(tx, ctx, active ? "medicine.activate" : "medicine.deactivate", "medicine", id);
    return { ok: true };
  });
}

export async function importOpeningAction(raw: unknown) {
  return staffAction("stock.adjust", (ctx, tx) => importOpeningStock(tx, ctx, z.array(OpeningStockRow).min(1).max(2000).parse(raw)));
}

export async function saveCategoryAction(raw: unknown, id?: string | null) {
  return staffAction("medicines.edit", async (ctx, tx) => ({
    id: await saveCategory(tx, ctx, CategoryInput.parse(raw), id ? z.string().uuid().parse(id) : null),
  }));
}

export async function deleteCategoryAction(id: string) {
  return staffAction("medicines.edit", async (ctx, tx) => {
    await deleteCategory(tx, ctx, z.string().uuid().parse(id));
    return { ok: true };
  });
}

export async function seedDefaultCategoriesAction() {
  return staffAction("medicines.edit", (ctx, tx) => seedDefaultCategories(tx, ctx));
}

export async function loadBuiltInMedicinesAction() {
  return staffAction("medicines.edit", (ctx, tx) => loadBuiltInMedicines(tx, ctx));
}

export async function toggleMedicineWebsiteAction(id: string, showOnWebsite: boolean) {
  return staffAction("medicines.edit", (ctx, tx) =>
    setMedicineWebsiteVisible(tx, ctx, z.string().uuid().parse(id), z.boolean().parse(showOnWebsite)),
  );
}

export async function bulkToggleBuiltInWebsiteAction(showOnWebsite: boolean, category?: string | null) {
  return staffAction("medicines.edit", (ctx, tx) =>
    bulkSetBuiltInWebsite(tx, ctx, z.boolean().parse(showOnWebsite), category ?? null),
  );
}
