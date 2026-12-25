import { listCategories } from "@medstore/core";
import { withTenant } from "@medstore/db";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";
import { CategoriesClient } from "./CategoriesClient";

export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const ctx = await requireStaff("stock.view");
  const categories = await withTenant(ctx.tenantId, (tx) => listCategories(tx, ctx.tenantId));
  return <CategoriesClient initial={categories} canEdit={can(ctx.role, "medicines.edit")} />;
}
