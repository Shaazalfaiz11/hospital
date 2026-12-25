"use server";
import { redirect } from "next/navigation";
import { AppError, LoginInput, SignupInput } from "@medstore/contracts";
import { createPharmacy, hashSecret, verifySecret } from "@medstore/core";
import { one, sql, withSystem } from "@medstore/db";
import { publicAction } from "@/lib/actions";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createSession, destroySession, getStaff } from "@/lib/session";

let dummyHash: Promise<string> | null = null;

export async function login(raw: unknown) {
  return publicAction(async () => {
    const input = LoginInput.parse(raw);
    const ip = await clientIp();
    rateLimit(`login:ip:${ip}`, 20, 10);
    rateLimit(`login:id:${input.login.toLowerCase()}`, 8, 4);
    const isMobile = /^\d{10}$/.test(input.login.replace(/\D/g, "").slice(-10)) && !input.login.includes("@");
    const loginId = isMobile ? input.login.replace(/\D/g, "").slice(-10) : input.login.toLowerCase();
    const user = await withSystem((tx) =>
      one<{ id: string; password_hash: string }>(
        tx,
        isMobile ? sql`SELECT id, password_hash FROM users WHERE mobile = ${loginId}` : sql`SELECT id, password_hash FROM users WHERE lower(email) = ${loginId}`,
      ),
    );
    // Same work whether or not the user exists, so timing does not reveal accounts.
    dummyHash ??= hashSecret("not-a-real-password");
    const ok = await verifySecret(input.password, user?.password_hash ?? (await dummyHash));
    if (!user || !ok) throw new AppError("UNAUTHENTICATED", "Mobile number or password is wrong", 401);
    const m = await withSystem((tx) =>
      one<{ tenant_id: string }>(
        tx,
        sql`SELECT m.tenant_id FROM memberships m JOIN tenants t ON t.id = m.tenant_id
            WHERE m.user_id = ${user.id} AND m.is_active AND t.status = 'ACTIVE' ORDER BY m.created_at LIMIT 1`,
      ),
    );
    await createSession(user.id, m?.tenant_id ?? null);
    return { ok: true };
  });
}

export async function signup(raw: unknown) {
  return publicAction(async () => {
    const input = SignupInput.parse(raw);
    rateLimit(`signup:${await clientIp()}`, 5, 1);
    const { userId, tenantId } = await createPharmacy(input);
    await createSession(userId, tenantId);
    return { ok: true };
  });
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

/** Switches the active branch or pharmacy for this session. */
export async function switchContext(target: { branchId?: string; tenantId?: string }) {
  return publicAction(async () => {
    const staff = await getStaff();
    if (!staff) throw new AppError("UNAUTHENTICATED", "Please log in again", 401);
    if (target.tenantId) {
      if (!staff.pharmacies.some((p) => p.tenantId === target.tenantId)) throw new AppError("FORBIDDEN", "No access to that pharmacy", 403);
      await withSystem((tx) => tx.execute(sql`UPDATE sessions SET active_tenant_id = ${target.tenantId}, active_branch_id = NULL WHERE id = ${staff.sessionId}`));
    } else if (target.branchId) {
      if (!staff.branches.some((b) => b.id === target.branchId)) throw new AppError("FORBIDDEN", "No access to that branch", 403);
      await withSystem((tx) => tx.execute(sql`UPDATE sessions SET active_branch_id = ${target.branchId} WHERE id = ${staff.sessionId}`));
    }
    return { ok: true };
  });
}
