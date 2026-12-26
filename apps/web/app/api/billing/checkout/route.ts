import { createSubscriptionCheckout } from "@medstore/core";
import { one, sql } from "@medstore/db";
import { staffRoute } from "@/lib/api";

export const POST = staffRoute("settings.manage", async ({ ctx, tx }) => {
  return tx(async (dbtx) => {
    const info = await one<{ phone: string | null }>(
      dbtx,
      sql`SELECT phone FROM site_settings WHERE tenant_id = ${ctx.tenantId}`,
    );
    return createSubscriptionCheckout(dbtx, ctx, {
      tenantName: ctx.tenantName,
      ownerName: ctx.userName,
      contact: info?.phone ?? null,
    });
  });
});
