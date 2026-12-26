import { config, siteUrl, storage } from "@medstore/core";
import { one, withTenant, sql } from "@medstore/db";
import { Card, PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/session";
import { QrShareCard } from "./QrShareCard";
import { WebsiteForm } from "./WebsiteForm";

export const metadata = { title: "Website & QR" };

export default async function WebsitePage() {
  const ctx = await requireStaff("website.manage");
  const raw = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        site: {
          tagline: string | null; about: string | null; hours: string | null; phone: string | null; whatsapp: string | null;
          map_url: string | null; google_review_url: string | null; primary_color: string; logo_file_id: string | null; logo_key: string | null;
        };
        settings: {
          online_orders_enabled: boolean; delivery_pincodes: string[]; auto_cancel_minutes: number; few_left_packs: number;
        };
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'site', (
              SELECT json_build_object(
                'tagline', ss.tagline, 'about', ss.about, 'hours', ss.hours, 'phone', ss.phone, 'whatsapp', ss.whatsapp,
                'map_url', ss.map_url, 'google_review_url', ss.google_review_url, 'primary_color', ss.primary_color, 'logo_file_id', ss.logo_file_id, 'logo_key', f.storage_key
              )
              FROM site_settings ss LEFT JOIN files f ON f.id = ss.logo_file_id AND f.tenant_id = ss.tenant_id AND f.uploaded
              WHERE ss.tenant_id = ${ctx.tenantId}
            ),
            'settings', (
              SELECT json_build_object(
                'online_orders_enabled', online_orders_enabled, 'delivery_pincodes', delivery_pincodes,
                'auto_cancel_minutes', auto_cancel_minutes, 'few_left_packs', few_left_packs
              )
              FROM settings WHERE tenant_id = ${ctx.tenantId}
            )
          ) AS payload`,
    );
    return r!.payload;
  });
  const logoUrl = raw.site.logo_key ? await storage.presignGet(raw.site.logo_key, "private", 3600) : null;
  const d = {
    site: raw.site,
    logoUrl,
    settings: {
      onlineOrdersEnabled: raw.settings.online_orders_enabled,
      deliveryPincodes: raw.settings.delivery_pincodes,
      autoCancelMinutes: raw.settings.auto_cancel_minutes,
      fewLeftPacks: raw.settings.few_left_packs,
    },
  };
  const url = siteUrl(ctx.tenantSlug, "/");
  return (
    <>
      <PageHeader
        title="Website & QR code"
        sub="Your pharmacy's own website, with live stock and online ordering."
        actions={
          <a href={url} target="_blank" rel="noreferrer" className="btn btn-primary">
            Open website ↗
          </a>
        }
      />
      {!ctx.subscriptionActive ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <span>
            <b>Website link is paused:</b> Customers scanning your QR code will see an unavailable notice until your Razorpay subscription is completed.
          </span>
          <a href="/billing" className="btn btn-primary btn-sm whitespace-nowrap">
            Pay &amp; Go Live
          </a>
        </div>
      ) : null}
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <Card title="Website details & online orders">
          <div className="p-4">
            <WebsiteForm
              initial={{
                tenantName: ctx.tenantName,
                tagline: d.site.tagline,
                about: d.site.about,
                hours: d.site.hours,
                phone: d.site.phone,
                whatsapp: d.site.whatsapp,
                mapUrl: d.site.map_url,
                googleReviewUrl: d.site.google_review_url,
                primaryColor: d.site.primary_color,
                hasLogo: Boolean(d.site.logo_file_id),
                logoUrl: d.logoUrl,
                onlineOrdersEnabled: d.settings.onlineOrdersEnabled,
                deliveryPincodes: d.settings.deliveryPincodes.join(", "),
                autoCancelMinutes: d.settings.autoCancelMinutes,
                fewLeftPacks: d.settings.fewLeftPacks,
              }}
            />
          </div>
        </Card>
        <Card title="QR code & personal website link">
          <QrShareCard
            tenantName={ctx.tenantName}
            slug={ctx.tenantSlug}
            siteRoot={config.siteRoot()}
            url={url}
            logoVersion={`${d.site.logo_file_id ?? "none"}-${d.site.primary_color.replace("#", "")}`}
            branches={ctx.branches.map((b) => ({
              id: b.id,
              code: b.code,
              name: b.name,
              url: siteUrl(ctx.tenantSlug, `/b/${b.code}`),
            }))}
          />
        </Card>
      </div>
    </>
  );
}
