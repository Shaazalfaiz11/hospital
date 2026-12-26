import "server-only";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { config, isSubscriptionActive, sha256, storage, subscriptionGateEnabled } from "@medstore/core";
import { one, sql, withSystem, withTenant } from "@medstore/db";

export const CUSTOMER_COOKIE = "ms_c";
export const BRANCH_COOKIE = "ms_b";

export interface Store {
  tenantId: string;
  slug: string;
  name: string;
  gstin: string | null;
  subscriptionActive: boolean;
  branch: { id: string; code: string; name: string; address: string | null; pincode: string | null; phone: string | null };
  branches: { id: string; code: string; name: string }[];
  site: { tagline: string | null; about: string | null; hours: string | null; phone: string | null; whatsapp: string | null; map_url: string | null; google_review_url: string | null; primary_color: string; logo_file_id: string | null };
  settings: { onlineOrdersEnabled: boolean; deliveryPincodes: string[]; fewLeftPacks: number };
}

/** The pharmacy behind a storefront subdomain, with the branch chosen by QR (cookie) or the default one. */
export const getStore = cache(async (slug: string): Promise<Store> => {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) notFound();
  const t = await withSystem((tx) =>
    one<{ id: string; name: string; gstin: string | null; subscription_status: string; subscription_valid_until: string | null }>(
      tx,
      sql`SELECT id, name, gstin, subscription_status, subscription_valid_until FROM tenants WHERE slug = ${slug} AND status = 'ACTIVE'`,
    ),
  );
  if (!t) notFound();
  const subscriptionActive = !subscriptionGateEnabled() || isSubscriptionActive(t.subscription_status, t.subscription_valid_until);
  const wanted = (await cookies()).get(BRANCH_COOKIE)?.value;
  return withTenant(t.id, async (tx) => {
    const r = await one<{
      payload: {
        branches: (Store["branch"] & { is_default: boolean })[];
        site: Store["site"] | null;
        settings: { online_orders_enabled: boolean; delivery_pincodes: string[]; few_left_packs: number } | null;
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'branches', coalesce((SELECT json_agg(b ORDER BY b.is_default DESC, b.name) FROM (SELECT id, code, name, address, pincode, phone, is_default FROM branches WHERE tenant_id = ${t.id}) b), '[]'::json),
            'site', (SELECT json_build_object('tagline', tagline, 'about', about, 'hours', hours, 'phone', phone, 'whatsapp', whatsapp, 'map_url', map_url, 'google_review_url', google_review_url, 'primary_color', primary_color, 'logo_file_id', logo_file_id) FROM site_settings WHERE tenant_id = ${t.id}),
            'settings', (SELECT json_build_object('online_orders_enabled', online_orders_enabled, 'delivery_pincodes', delivery_pincodes, 'few_left_packs', few_left_packs) FROM settings WHERE tenant_id = ${t.id})
          ) AS payload`,
    );
    const p = r!.payload;
    const branch = p.branches.find((b) => b.code === wanted) ?? p.branches[0];
    const site = p.site ?? { tagline: null, about: null, hours: null, phone: null, whatsapp: null, map_url: null, google_review_url: null, primary_color: "#0f766e", logo_file_id: null };
    return {
      tenantId: t.id,
      slug,
      name: t.name,
      gstin: t.gstin,
      subscriptionActive,
      branch: { id: branch.id, code: branch.code, name: branch.name, address: branch.address, pincode: branch.pincode, phone: branch.phone },
      branches: p.branches.map(({ id, code, name }) => ({ id, code, name })),
      site,
      settings: { onlineOrdersEnabled: p.settings?.online_orders_enabled ?? false, deliveryPincodes: p.settings?.delivery_pincodes ?? [], fewLeftPacks: p.settings?.few_left_packs ?? 3 },
    };
  });
});

/** The signed-in customer of this pharmacy (cookie is host-only, so per-store). */
export const getCustomer = cache(async (tenantId: string) => {
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  return withTenant(tenantId, (tx) =>
    one<{ id: string; name: string | null; mobile: string; address: string | null }>(
      tx,
      sql`SELECT c.id, c.name, c.mobile, c.address FROM customer_sessions cs JOIN customers c ON c.id = cs.customer_id
          WHERE cs.tenant_id = ${tenantId} AND cs.token_hash = ${sha256(token)} AND cs.expires_at > now()`,
    ),
  );
});

export const customerCookieOptions = { httpOnly: true, secure: config.isProd(), sameSite: "lax" as const, path: "/", maxAge: 90 * 86400 };

/**
 * Shared per-request bundle for StoreLayout + StoreHome + LicencePage so all share ONE
 * DB query and eliminate N+1 photo lookups.
 */
export const getStoreBundle = cache(async (slug: string) => {
  const store = await getStore(slug);
  const r = await withTenant(store.tenantId, (tx) =>
    one<{
      payload: {
        logo_key: string | null;
        licences: { form_type: string; number: string; valid_to: string | null; branch: string }[];
        pharmacists: { id: string; full_name: string; reg_no: string; council_state: string | null; branch: string; photo_key: string | null }[];
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'logo_key', ${store.site.logo_file_id ? sql`(SELECT storage_key FROM files WHERE tenant_id = ${store.tenantId} AND id = ${store.site.logo_file_id} AND uploaded)` : sql`NULL::text`},
            'licences', coalesce((
              SELECT json_agg(l ORDER BY (l.is_cur) DESC, l.form_type) FROM (
                SELECT l.form_type, l.number, l.valid_to::text AS valid_to, b.name AS branch, (l.branch_id = ${store.branch.id}) AS is_cur
                FROM licences l JOIN branches b ON b.id = l.branch_id
                WHERE l.tenant_id = ${store.tenantId}
              ) l
            ), '[]'::json),
            'pharmacists', coalesce((
              SELECT json_agg(p ORDER BY (p.is_cur) DESC, p.full_name) FROM (
                SELECT p.id, p.full_name, p.reg_no, p.council_state, b.name AS branch, f.storage_key AS photo_key, (p.branch_id = ${store.branch.id}) AS is_cur
                FROM pharmacists p
                JOIN branches b ON b.id = p.branch_id
                LEFT JOIN files f ON f.id = p.photo_file_id AND f.tenant_id = p.tenant_id AND f.uploaded
                WHERE p.tenant_id = ${store.tenantId} AND p.is_appointed
              ) p
            ), '[]'::json)
          ) AS payload`,
    ),
  );

  const data = r!.payload;
  const [logo, pharmacists] = await Promise.all([
    data.logo_key ? storage.presignGet(data.logo_key, "private", 86400) : Promise.resolve(null),
    Promise.all(
      data.pharmacists.map(async (ph) => ({
        id: ph.id,
        full_name: ph.full_name,
        reg_no: ph.reg_no,
        council_state: ph.council_state,
        branch: ph.branch,
        photoUrl: ph.photo_key ? await storage.presignGet(ph.photo_key, "private", 86400) : null,
      })),
    ),
  ]);
  return { store, logo, licences: data.licences, pharmacists };
});
