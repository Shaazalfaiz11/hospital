import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Role } from "@medstore/contracts";
import { config, isSubscriptionActive, randomToken, sha256, subscriptionGateEnabled, type Ctx } from "@medstore/core";
import { one, sql, withSystem } from "@medstore/db";
import { can, type Permission } from "./permissions";

export const SESSION_COOKIE = "ms_session";
const SESSION_DAYS = 30;

export interface StaffCtx extends Ctx {
  sessionId: string;
  userName: string;
  tenantName: string;
  tenantSlug: string;
  branchCode: string;
  branchName: string;
  waitingOrders: number;
  subscriptionActive: boolean;
  subscriptionStatus: string;
  branches: { id: string; code: string; name: string }[];
  pharmacies: { tenantId: string; name: string }[];
}

export const getStaff = cache(async (): Promise<StaffCtx | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return withSystem(async (tx) => {
    // One SQL round-trip fetches session + memberships + branches + waiting order badge count.
    const row = await one<{
      id: string;
      user_id: string;
      active_tenant_id: string | null;
      active_branch_id: string | null;
      expires_at: Date;
      name: string;
      pharmacies: { tenant_id: string; name: string; role: Role; branch_ids: string[]; max_discount_pct: string | null; slug: string; subscription_status: string; subscription_valid_until: string | null }[];
      all_branches: { id: string; tenant_id: string; code: string; name: string; is_default: boolean }[];
      waiting_counts: { tenant_id: string; branch_id: string; n: number }[];
    }>(
      tx,
      sql`SELECT
            s.id, s.user_id, s.active_tenant_id, s.active_branch_id, s.expires_at, u.name,
            coalesce((
              SELECT json_agg(p ORDER BY p.name) FROM (
                SELECT m.tenant_id, t.name, m.role, m.branch_ids, m.max_discount_pct, t.slug, t.subscription_status, t.subscription_valid_until
                FROM memberships m JOIN tenants t ON t.id = m.tenant_id
                WHERE m.user_id = s.user_id AND m.is_active AND t.status = 'ACTIVE'
              ) p
            ), '[]'::json) AS pharmacies,
            coalesce((
              SELECT json_agg(b ORDER BY b.is_default DESC, b.name) FROM (
                SELECT b.id, b.tenant_id, b.code, b.name, b.is_default
                FROM branches b
                JOIN memberships m ON m.tenant_id = b.tenant_id
                WHERE m.user_id = s.user_id AND m.is_active
              ) b
            ), '[]'::json) AS all_branches,
            coalesce((
              SELECT json_agg(w) FROM (
                SELECT o.tenant_id, o.branch_id, count(*)::int AS n
                FROM online_orders o
                JOIN memberships m ON m.tenant_id = o.tenant_id
                WHERE m.user_id = s.user_id AND m.is_active AND o.status = 'NEW'
                GROUP BY o.tenant_id, o.branch_id
              ) w
            ), '[]'::json) AS waiting_counts
          FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ${sha256(token)} AND s.expires_at > now() AND s.created_at >= u.password_changed_at`,
    );
    if (!row || !row.pharmacies.length) return null;
    const m = row.pharmacies.find((p) => p.tenant_id === row.active_tenant_id) ?? row.pharmacies[0];
    const tenantBranches = row.all_branches.filter((b) => b.tenant_id === m.tenant_id);
    const branches = m.branch_ids.length ? tenantBranches.filter((b) => m.branch_ids.includes(b.id)) : tenantBranches;
    const branch = branches.find((b) => b.id === row.active_branch_id) ?? branches[0];
    if (!branch) return null;
    const waitingOrders = row.waiting_counts.find((w) => w.tenant_id === m.tenant_id && w.branch_id === branch.id)?.n ?? 0;

    // Sliding 30-day session: extend at most once a day.
    if (new Date(row.expires_at).getTime() - Date.now() < (SESSION_DAYS - 1) * 86400_000) {
      await tx.execute(sql`UPDATE sessions SET expires_at = now() + interval '30 days' WHERE id = ${row.id}`);
    }
    return {
      sessionId: row.id,
      userId: row.user_id,
      userName: row.name,
      tenantId: m.tenant_id,
      tenantName: m.name,
      tenantSlug: m.slug,
      role: m.role,
      maxDiscountPct: m.max_discount_pct,
      branchId: branch.id,
      branchCode: branch.code,
      branchName: branch.name,
      waitingOrders,
      subscriptionActive: !subscriptionGateEnabled() || isSubscriptionActive(m.subscription_status, m.subscription_valid_until),
      subscriptionStatus: m.subscription_status,
      branches: branches.map(({ id, code, name }) => ({ id, code, name })),
      pharmacies: row.pharmacies.map((p) => ({ tenantId: p.tenant_id, name: p.name })),
    };
  });
});

/** The signed-in user without any pharmacy context (platform admin console). */
export const getSessionUser = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return withSystem((tx) =>
    one<{ id: string; name: string; mobile: string | null }>(
      tx,
      sql`SELECT u.id, u.name, u.mobile FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ${sha256(token)} AND s.expires_at > now() AND s.created_at >= u.password_changed_at`,
    ),
  );
});

export async function requireAdmin() {
  const u = await getSessionUser();
  if (!u) redirect("/login");
  const admins = (process.env.PLATFORM_ADMINS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!u.mobile || !admins.includes(u.mobile)) redirect("/login?admin=denied");
  return u;
}

/** For pages: redirect to login when signed out, and away when the role lacks the permission. */
export async function requireStaff(perm?: Permission): Promise<StaffCtx> {
  const s = await getStaff();
  if (!s) redirect("/login");
  if (perm && !can(s.role, perm)) redirect("/?denied=1");
  return s;
}

export async function createSession(userId: string, tenantId: string | null) {
  const token = randomToken();
  const h = await headers();
  await withSystem((tx) =>
    tx.execute(
      sql`INSERT INTO sessions (id, user_id, token_hash, active_tenant_id, expires_at, user_agent)
          VALUES (gen_random_uuid(), ${userId}, ${sha256(token)}, ${tenantId}, now() + interval '30 days', ${h.get("user-agent")?.slice(0, 200) ?? null})`,
    ),
  );
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: config.isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await withSystem((tx) => tx.execute(sql`DELETE FROM sessions WHERE token_hash = ${sha256(token)}`));
  jar.delete(SESSION_COOKIE);
}
