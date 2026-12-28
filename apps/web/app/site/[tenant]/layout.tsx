import type { Metadata } from "next";
import { getStore, getStoreBundle } from "@/lib/customer";
import { StoreNav } from "./StoreNav";
import "./storefront.css";

export async function generateMetadata({ params }: { params: Promise<{ tenant: string }> }): Promise<Metadata> {
  const store = await getStore((await params).tenant);
  return {
    title: { default: `${store.name} — Licensed Medical Store & Registered Pharmacists`, template: `%s · ${store.name}` },
    description: store.site.tagline ?? `${store.name} — official pharmacy license details, registered pharmacists & medicine availability`,
  };
}

function CrossIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" />
    </svg>
  );
}

export default async function StoreLayout({ children, params }: { children: React.ReactNode; params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const { store, logo, licences } = await getStoreBundle(tenant);

  if (!store.subscriptionActive) {
    return (
      <div className="storefront-light flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-800 antialiased" style={{ colorScheme: "light" }}>
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <CrossIcon className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">{store.name}</h1>
          <p className="mt-2 text-sm text-slate-600">
            This online pharmacy website is currently hidden until the store completes its <b>3-day free trial AutoPay setup</b> or monthly recurring subscription.
          </p>
          <p className="mt-4 text-xs text-slate-500">
            If you are the store owner, please log in and go to <b>Billing &amp; Plan</b> to complete AutoPay trial setup or renew your subscription.
          </p>
        </div>
      </div>
    );
  }

  const primaryLicence = licences[0] ?? null;

  const phoneClean = store.site.phone?.replace(/\s+/g, "") ?? null;
  const waNum = store.site.whatsapp ? store.site.whatsapp.replace(/\D/g, "").slice(-10) : null;

  const brand = /^#[0-9a-fA-F]{6}$/.test(store.site.primary_color ?? "") ? store.site.primary_color : "#067a3e";

  return (
    <div
      className="storefront-light flex min-h-screen flex-col overflow-x-hidden bg-slate-50 text-slate-800 antialiased"
      style={{
        ["--brand" as string]: brand,
        ["--brand-dark" as string]: `color-mix(in srgb, ${brand} 72%, #000000)`,
        ["--brand-light" as string]: `color-mix(in srgb, ${brand} 84%, #ffffff)`,
        ["--brand-soft" as string]: `color-mix(in srgb, ${brand} 10%, #ffffff)`,
        ["--brand-border" as string]: `color-mix(in srgb, ${brand} 28%, #ffffff)`,
        colorScheme: "light",
      }}
    >
      {/* 1. TOP UTILITY BAR */}
      <div className="store-brand-dark-bg border-b border-white/10 text-[11px] text-white/95 sm:text-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {store.site.phone ? (
              <a href={`tel:${phoneClean}`} className="inline-flex items-center gap-1.5 font-medium transition hover:text-amber-300">
                <svg className="h-3.5 w-3.5 text-amber-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 0 1 2-2h3.28a1 1 0 0 1 .948.684l1.498 4.493a1 1 0 0 1-.502 1.21l-2.257 1.13a11.042 11.042 0 0 0 5.516 5.516l1.13-2.257a1 1 0 0 1 1.21-.502l4.493 1.498a1 1 0 0 1 .684.949V19a2 2 0 0 1-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
                {store.site.phone}
              </a>
            ) : null}
            {store.site.hours ? (
              <span className="hidden items-center gap-1.5 text-emerald-100/85 sm:inline-flex">
                <svg className="h-3.5 w-3.5 text-emerald-300" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" />
                </svg>
                {store.site.hours}
              </span>
            ) : null}
            {store.branch.address ? (
              <span className="hidden max-w-xs items-center gap-1.5 truncate text-emerald-100/85 md:inline-flex">
                <svg className="h-3.5 w-3.5 shrink-0 text-emerald-300" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657 13.414 20.9a1.998 1.998 0 0 1-2.827 0l-4.244-4.243a8 8 0 1 1 11.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" />
                </svg>
                <span className="truncate">{store.branch.address}</span>
              </span>
            ) : null}
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-50">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Licensed Retail Pharmacy
          </div>
        </div>
      </div>

      {/* 2. STICKY NAVIGATION BAR */}
      <StoreNav
        slug={tenant}
        name={store.name}
        subtitle={store.branches.length > 1 ? store.branch.name : "Licensed Medical Store"}
        logo={logo}
        phone={store.site.phone}
        whatsapp={store.site.whatsapp}
      />

      <main className="flex-1">{children}</main>

      {/* 9. CONTACT & FOOTER */}
      <footer id="contact" className="bg-slate-900 text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-12 lg:gap-10">
            {/* Brand Info */}
            <div className="lg:col-span-4">
              <div className="flex items-center gap-3">
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo} alt={store.name} className="h-10 w-10 rounded-xl bg-white object-contain p-0.5" />
                ) : (
                  <div className="store-brand-bg flex h-10 w-10 items-center justify-center rounded-xl text-white">
                    <CrossIcon className="h-6 w-6" />
                  </div>
                )}
                <div>
                  <h3 className="text-xl font-bold text-white">{store.name}</h3>
                  <p className="text-xs text-emerald-400">Licensed Retail Pharmacy</p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-slate-400">
                {store.site.tagline ||
                  "Dedicated to providing authentic medicines, transparent licensing information, and qualified pharmacist guidance for your family's healthcare needs."}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                {store.site.phone ? (
                  <a
                    href={`tel:${phoneClean}`}
                    className="store-brand-bg inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white transition"
                  >
                    Call Now
                  </a>
                ) : null}
                {waNum ? (
                  <a
                    href={`https://wa.me/91${waNum}?text=${encodeURIComponent(`Hello ${store.name}, I want to check medicine availability.`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-600/20 px-4 py-2 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-600/30"
                  >
                    WhatsApp Chat
                  </a>
                ) : null}
              </div>
            </div>

            {/* Store Address & Hours */}
            <div className="space-y-3 text-sm lg:col-span-4">
              <h4 className="mb-2 text-base font-bold text-white">Store Location &amp; Hours</h4>
              <p className="text-slate-400">
                <strong className="text-slate-200">Address:</strong> {store.branch.address || store.branch.name}
                {store.branch.pincode ? ` – ${store.branch.pincode}` : ""}
              </p>
              {store.site.phone ? (
                <p className="text-slate-400">
                  <strong className="text-slate-200">Phone:</strong>{" "}
                  <a href={`tel:${phoneClean}`} className="text-emerald-400 hover:underline">
                    {store.site.phone}
                  </a>
                </p>
              ) : null}
              {store.site.hours ? (
                <p className="text-slate-400">
                  <strong className="text-slate-200">Store Timings:</strong> {store.site.hours}
                </p>
              ) : null}
              {primaryLicence ? (
                <p className="text-slate-400">
                  <strong className="text-slate-200">License No.:</strong>{" "}
                  <span className="font-mono text-slate-200">{primaryLicence.number}</span>
                </p>
              ) : null}
              {store.gstin ? (
                <p className="text-slate-400">
                  <strong className="text-slate-200">GSTIN:</strong>{" "}
                  <span className="font-mono text-slate-200">{store.gstin}</span>
                </p>
              ) : null}
            </div>

            {/* Store Map Card */}
            <div className="lg:col-span-4">
              <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-700 bg-slate-800 p-5">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold tracking-wider text-emerald-400 uppercase">Store Map</span>
                    {store.branch.pincode ? (
                      <span className="rounded-full bg-slate-700 px-2 py-0.5 text-[11px] text-slate-300">{store.branch.pincode}</span>
                    ) : null}
                  </div>
                  <div className="flex h-28 flex-col items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/70 p-3 text-center">
                    <svg className="mb-1 h-7 w-7 text-emerald-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657 13.414 20.9a1.998 1.998 0 0 1-2.827 0l-4.244-4.243a8 8 0 1 1 11.314 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" />
                    </svg>
                    <p className="text-xs font-medium text-slate-300">{store.branch.name}</p>
                    {store.site.map_url ? (
                      <a href={store.site.map_url} target="_blank" rel="noreferrer" className="mt-1 text-[11px] font-semibold text-emerald-400 hover:underline">
                        Open in Google Maps →
                      </a>
                    ) : null}
                  </div>
                </div>
                <p className="mt-3 text-[11px] leading-snug text-amber-300/90">
                  <strong>Emergency Disclaimer:</strong> For medical emergencies, please dial <strong>108</strong> or <strong>112</strong> immediately. Always consult a registered doctor before starting new medication.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-slate-800 pt-6 text-xs text-slate-500 sm:flex-row">
            <p>© {new Date().getFullYear()} {store.name}. All rights reserved.</p>
            <p>Displayed for patient transparency &amp; license verification.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
