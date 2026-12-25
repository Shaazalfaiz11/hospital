"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCart } from "./cart-store";
import { useStoreBase } from "./store-path";

interface Props {
  slug: string;
  name: string;
  subtitle: string | null;
  logo: string | null;
  phone: string | null;
  whatsapp: string | null;
}

function CrossIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" />
    </svg>
  );
}

export function StoreNav(p: Props) {
  const path = usePathname();
  const base = useStoreBase(p.slug);
  const homeHref = base || "/";
  const { items } = useCart(p.slug);
  const [open, setOpen] = useState(false);

  const isHome = path === "/" || path === `/site/${p.slug}`;
  const isLicence = path.endsWith("/licence");

  const openRxModal = () => {
    window.dispatchEvent(new CustomEvent("ms-open-rx-modal"));
    setOpen(false);
  };

  const navLinkCls = (active: boolean) =>
    `whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm transition ${
      active
        ? "store-brand-text bg-white font-semibold shadow-sm"
        : "font-medium text-slate-600 hover:bg-white/70 hover:text-slate-900"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 shadow-[0_1px_12px_rgba(15,23,42,0.05)] backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4 sm:h-[72px]">
          {/* Left: Brand Logo */}
          <Link href={homeHref} className="group flex min-w-0 shrink-0 items-center gap-2.5 sm:gap-3" onClick={() => setOpen(false)}>
            {p.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.logo}
                alt={p.name}
                className="h-9 w-9 rounded-xl border border-slate-200 bg-white object-contain p-0.5 shadow-sm sm:h-10 sm:w-10"
              />
            ) : (
              <div className="store-brand-bg flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm transition sm:h-10 sm:w-10">
                <CrossIcon className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
            )}
            <div className="min-w-0 leading-tight">
              <div className="truncate text-base font-bold text-slate-900 sm:text-lg">{p.name}</div>
              <div className="store-brand-text truncate text-[10px] font-medium tracking-wide uppercase sm:text-[11px]">
                {p.subtitle || "Licensed Medical Store"}
              </div>
            </div>
          </Link>

          {/* Center: Clean Single-Line Pill Navigation */}
          <nav
            aria-label="Primary Navigation"
            className="hidden items-center gap-1 rounded-full border border-slate-200/70 bg-slate-100/80 p-1 md:flex"
          >
            <Link href={isHome ? "#home" : homeHref} className={navLinkCls(isHome)}>
              Home
            </Link>
            <Link href={isHome ? "#license-details" : `${base}/licence`} className={navLinkCls(isLicence)}>
              License Details
            </Link>
            <Link href={isHome ? "#pharmacists" : `${base}/#pharmacists`} className={navLinkCls(false)}>
              Pharmacists
            </Link>
            <Link href={isHome ? "#medicines" : `${base}/#medicines`} className={navLinkCls(false)}>
              Medicines
            </Link>
            <Link href="#contact" className={navLinkCls(false)}>
              Contact
            </Link>
          </nav>

          {/* Right: Compact Upload Rx + Cart + Mobile Toggle */}
          <div className="flex shrink-0 items-center gap-2">
            {items.length > 0 ? (
              <Link
                href={`${base}/cart`}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-[#067a3e] transition hover:bg-emerald-100 sm:text-sm"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M16 10a4 4 0 0 1-8 0" />
                </svg>
                Cart ({items.length})
              </Link>
            ) : null}

            <button
              type="button"
              onClick={openRxModal}
              className="store-brand-bg hidden items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] sm:inline-flex"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-1m-4-8-4-4m0 0L8 8m4-4v12" />
              </svg>
              Upload Rx
            </button>

            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-label="Toggle Menu"
              aria-expanded={open}
              className="rounded-xl border border-slate-200/80 p-2 text-slate-700 transition hover:bg-slate-100 md:hidden"
            >
              {open ? (
                <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Dropdown Navigation */}
      {open ? (
        <div className="space-y-1 border-t border-slate-100 bg-white px-4 pt-2 pb-4 shadow-lg md:hidden">
          <Link href={homeHref} onClick={() => setOpen(false)} className="store-brand-soft-bg store-brand-text block rounded-xl px-3 py-2.5 text-sm font-semibold">
            Home
          </Link>
          <Link href={isHome ? "#license-details" : `${base}/licence`} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
            License Details
          </Link>
          <Link href={isHome ? "#pharmacists" : `${base}/#pharmacists`} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Pharmacists
          </Link>
          <Link href={isHome ? "#medicines" : `${base}/#medicines`} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Medicines
          </Link>
          <Link href="#contact" onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Contact
          </Link>
          <button
            type="button"
            onClick={openRxModal}
            className="store-brand-bg mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
          >
            Upload Rx / Request Callback
          </button>
        </div>
      ) : null}
    </header>
  );
}
