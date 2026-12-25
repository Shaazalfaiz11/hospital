"use server";
import { z } from "zod";
import { AppError } from "@medstore/contracts";
import { sql, withSystem } from "@medstore/db";
import { publicAction } from "@/lib/actions";
import { getSessionUser } from "@/lib/session";

export async function setTenantStatus(id: string, status: "ACTIVE" | "SUSPENDED") {
  return publicAction(async () => {
    const u = await getSessionUser();
    const admins = (process.env.PLATFORM_ADMINS ?? "").split(",").map((x) => x.trim());
    if (!u?.mobile || !admins.includes(u.mobile)) throw new AppError("FORBIDDEN", "Platform admins only", 403);
    await withSystem(async (tx) => {
      await tx.execute(sql`UPDATE tenants SET status = ${z.enum(["ACTIVE", "SUSPENDED"]).parse(status)} WHERE id = ${z.string().uuid().parse(id)}`);
      await tx.execute(sql`INSERT INTO audit_log (id, tenant_id, user_id, action, entity, entity_id) VALUES (gen_random_uuid(), ${id}, ${u.id}, ${"tenant." + status.toLowerCase()}, 'tenant', ${id})`);
    });
    return { ok: true };
  });
}
