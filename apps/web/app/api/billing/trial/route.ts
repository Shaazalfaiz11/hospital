import { startFreeTrial } from "@medstore/core";
import { staffRoute } from "@/lib/api";
import { invalidateStoreCache } from "@/lib/customer";

export const POST = staffRoute("settings.manage", async ({ ctx, tx }) => {
  const result = await tx((dbtx) => startFreeTrial(dbtx, ctx));
  invalidateStoreCache(ctx.tenantSlug);
  return { ok: true, ...result };
});
