import { getSettings } from "@medstore/core";
import { withTenant } from "@medstore/db";
import { requireStaff } from "@/lib/session";
import { Pos } from "./Pos";

export const metadata = { title: "New bill" };

export default async function PosPage() {
  const ctx = await requireStaff("sales.create");
  const settings = await withTenant(ctx.tenantId, (tx) => getSettings(tx, ctx.tenantId));
  const maxDiscount =
    ctx.role === "OWNER" ? 100 : ctx.role === "MANAGER" ? Number(settings.managerMaxDiscountPct) : Number(ctx.maxDiscountPct ?? settings.staffMaxDiscountPct);
  return <Pos roundOff={settings.roundOff} maxDiscount={maxDiscount} canCredit />;
}
