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

interface StoreBundleData {
  store: Store;
  logo: string | null;
  licences: { form_type: string; number: string; valid_to: string | null; branch: string }[];
  pharmacists: { id: string; full_name: string; reg_no: string; council_state: string | null; branch: string; photoUrl: string | null }[];
}

// Bounded in-memory TTL cache (max 500 stores ≈ <500 KB RAM) to keep 200+ storefronts fast and slash Neon RTTs.
const STORE_TTL_MS = 20_000;
const STORE_MAX = 500;
const storeCache = new Map<string, { exp: number; data: StoreBundleData }>();

function cacheGet(key: string): StoreBundleData | null {
  const hit = storeCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.exp) {
    storeCache.delete(key);
    return null;
  }
  return hit.data;
}

function cacheSet(key: string, data: StoreBundleData) {
  if (storeCache.size >= STORE_MAX) {
    const oldest = storeCache.keys().next().value;
    if (oldest) storeCache.delete(oldest);
  }
  storeCache.set(key, { exp: Date.now() + STORE_TTL_MS, data });
}

export function invalidateStoreCache(slug: string) {
  for (const k of storeCache.keys()) {
    if (k === slug || k.startsWith(`${slug}:`)) storeCache.delete(k);
  }
}

export function invalidateStoreCacheByTenantId(tenantId: string) {
  for (const [k, v] of storeCache.entries()) {
    if (v.data.store.tenantId === tenantId) storeCache.delete(k);
  }
}

async function fetchStoreBundle(slug: string, wantedBranch?: string): Promise<StoreBundleData> {
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) notFound();
  const key = `${slug}:${wantedBranch ?? ""}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  const t = await withSystem((tx) =>
    one<{ id: string; name: string; gstin: string | null; subscription_status: string; subscription_valid_until: string | null }>(
      tx,
      sql`SELECT id, name, gstin, subscription_status, subscription_valid_until FROM tenants WHERE slug = ${slug} AND status = 'ACTIVE'`,
    ),
  );
  if (!t) notFound();
  const subscriptionActive = !subscriptionGateEnabled() || isSubscriptionActive(t.subscription_status, t.subscription_valid_until);

  const bundle = await withTenant(t.id, async (tx) => {
    const r = await one<{
      payload: {
        branches: (Store["branch"] & { is_default: boolean })[];
        site: Store["site"] | null;
        settings: { online_orders_enabled: boolean; delivery_pincodes: string[]; few_left_packs: number } | null;
        logo_key: string | null;
        licences: { form_type: string; number: string; valid_to: string | null; branch: string; branch_id: string }[];
        pharmacists: { id: string; full_name: string; reg_no: string; council_state: string | null; branch: string; branch_id: string; photo_key: string | null }[];
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'branches', coalesce((SELECT json_agg(b ORDER BY b.is_default DESC, b.name) FROM (SELECT id, code, name, address, pincode, phone, is_default FROM branches WHERE tenant_id = ${t.id}) b), '[]'::json),
            'site', (SELECT json_build_object('tagline', tagline, 'about', about, 'hours', hours, 'phone', phone, 'whatsapp', whatsapp, 'map_url', map_url, 'google_review_url', google_review_url, 'primary_color', primary_color, 'logo_file_id', logo_file_id) FROM site_settings WHERE tenant_id = ${t.id}),
            'settings', (SELECT json_build_object('online_orders_enabled', online_orders_enabled, 'delivery_pincodes', delivery_pincodes, 'few_left_packs', few_left_packs) FROM settings WHERE tenant_id = ${t.id}),
            'logo_key', (SELECT f.storage_key FROM site_settings ss JOIN files f ON f.id = ss.logo_file_id AND f.tenant_id = ss.tenant_id AND f.uploaded WHERE ss.tenant_id = ${t.id}),
            'licences', coalesce((
              SELECT json_agg(l ORDER BY l.form_type) FROM (
                SELECT l.form_type, l.number, l.valid_to::text AS valid_to, b.name AS branch, l.branch_id
                FROM licences l JOIN branches b ON b.id = l.branch_id
                WHERE l.tenant_id = ${t.id}
              ) l
            ), '[]'::json),
            'pharmacists', coalesce((
              SELECT json_agg(p ORDER BY p.full_name) FROM (
                SELECT p.id, p.full_name, p.reg_no, p.council_state, b.name AS branch, p.branch_id, f.storage_key AS photo_key
                FROM pharmacists p
                JOIN branches b ON b.id = p.branch_id
                LEFT JOIN files f ON f.id = p.photo_file_id AND f.tenant_id = p.tenant_id AND f.uploaded
                WHERE p.tenant_id = ${t.id} AND p.is_appointed
              ) p
            ), '[]'::json)
          ) AS payload`,
    );
    return r!.payload;
  });

  const branch = bundle.branches.find((b) => b.code === wantedBranch) ?? bundle.branches[0];
  const site = bundle.site ?? { tagline: null, about: null, hours: null, phone: null, whatsapp: null, map_url: null, google_review_url: null, primary_color: "#0f766e", logo_file_id: null };

  const store: Store = {
    tenantId: t.id,
    slug,
    name: t.name,
    gstin: t.gstin,
    subscriptionActive,
    branch: { id: branch.id, code: branch.code, name: branch.name, address: branch.address, pincode: branch.pincode, phone: branch.phone },
    branches: bundle.branches.map(({ id, code, name }) => ({ id, code, name })),
    site,
    settings: { onlineOrdersEnabled: bundle.settings?.online_orders_enabled ?? false, deliveryPincodes: bundle.settings?.delivery_pincodes ?? [], fewLeftPacks: bundle.settings?.few_left_packs ?? 3 },
  };

  const sortedLicences = [...bundle.licences]
    .sort((a, b) => Number(b.branch_id === branch.id) - Number(a.branch_id === branch.id) || a.form_type.localeCompare(b.form_type))
    .map(({ form_type, number, valid_to, branch: bName }) => ({ form_type, number, valid_to, branch: bName }));

  const sortedPharmacistsRaw = [...bundle.pharmacists]
    .sort((a, b) => Number(b.branch_id === branch.id) - Number(a.branch_id === branch.id) || a.full_name.localeCompare(b.full_name));

  const [logo, pharmacists] = await Promise.all([
    bundle.logo_key ? storage.presignGet(bundle.logo_key, "private", 86400) : Promise.resolve(null),
    Promise.all(
      sortedPharmacistsRaw.map(async (ph) => ({
        id: ph.id,
        full_name: ph.full_name,
        reg_no: ph.reg_no,
        council_state: ph.council_state,
        branch: ph.branch,
        photoUrl: ph.photo_key ? await storage.presignGet(ph.photo_key, "private", 86400) : null,
      })),
    ),
  ]);

  const data: StoreBundleData = { store, logo, licences: sortedLicences, pharmacists };
  cacheSet(key, data);
  return data;
}

/** Shared per-request bundle for StoreLayout + StoreHome + LicencePage + API routes (20s bounded cache). */
export const getStoreBundle = cache(async (slug: string): Promise<StoreBundleData> => {
  const wanted = (await cookies()).get(BRANCH_COOKIE)?.value;
  return fetchStoreBundle(slug, wanted);
});

/** The pharmacy behind a storefront subdomain, sharing the cached store bundle. */
export const getStore = cache(async (slug: string): Promise<Store> => {
  return (await getStoreBundle(slug)).store;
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
