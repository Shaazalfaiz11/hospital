"use client";
import { useEffect, useState } from "react";
import { CARD_TINTS, StoreSearch, type StoreItem } from "./ui";

interface HeroProps {
  slug: string;
  storeName: string;
  tagline: string | null;
  logo: string | null;
  phone: string | null;
  whatsapp: string | null;
  primaryLicenceNo: string | null;
  primaryValidUntil: string | null;
  pharmacistCount: number;
  lastUpdated: string;
  onlineOrdersEnabled: boolean;
  deliveryPincodes: string[];
  branchName: string;
  multipleBranches: boolean;
  categories: { name: string; color: string; count?: number }[];
  initialItems: StoreItem[];
}

function CrossIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5V3Z" />
    </svg>
  );
}

export function StorefrontHeroAndCatalog(p: HeroProps) {
  const [activeQuery, setActiveQuery] = useState("");
  const [selectedCat, setSelectedCat] = useState("ALL");

  // Listen to live searches dispatched from the Medilazar header search pill
  useEffect(() => {
    const onSearch = (e: Event) => {
      const term = String((e as CustomEvent).detail ?? "");
      setActiveQuery(term);
      if (term.trim()) setSelectedCat("ALL");
    };
    window.addEventListener("ms-store-search", onSearch);
    return () => window.removeEventListener("ms-store-search", onSearch);
  }, []);

  const pickCategory = (cat: string) => {
    setSelectedCat(cat);
    setActiveQuery("");
    document.getElementById("medicines")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const quickStrip = [
    { label: "Medicines", sub: `${p.initialItems.length}+ genuine items`, bg: "bg-[#24aeb1]", onClick: () => pickCategory("ALL") },
    { label: "Antibiotics", sub: "Rx infection care", bg: "bg-[#eb3b6a]", onClick: () => pickCategory("Antibiotics") },
    { label: "Vitamins", sub: "Daily immunity", bg: "bg-[#84be52]", onClick: () => pickCategory("Vitamins") },
    { label: "Diabetes", sub: "Sugar care range", bg: "bg-[#3b82f6]", onClick: () => pickCategory("Diabetes") },
    { label: "License Info", sub: `${p.pharmacistCount} pharmacist on duty`, bg: "bg-[#f59e0b]", onClick: () => document.getElementById("licenses")?.scrollIntoView({ behavior: "smooth" }) },
  ];

  const waUrl = p.whatsapp ? `https://wa.me/91${p.whatsapp.replace(/\D/g, "").slice(-10)}` : null;

  return (
    <>
      {/* 5-Column Medilazar Quick-Access Strip */}
      <div className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto grid max-w-[1290px] grid-cols-2 divide-slate-200 px-4 sm:grid-cols-3 lg:grid-cols-5 lg:divide-x">
          {quickStrip.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={q.onClick}
              className="flex items-center justify-center gap-3 px-4 py-4 text-left transition hover:bg-[#f4f6fa]"
            >
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white ${q.bg}`}>
                <CrossIcon className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-[#1d2a38]">{q.label}</span>
                <span className="block truncate text-xs text-[#7d879c]">{q.sub}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Container (1290px centered like Medilazar) */}
      <div className="mx-auto max-w-[1290px] space-y-7 px-4 pt-6">
        {/* Hero Banner (Chartreuse-lime Medilazar gradient + floating License Card) */}
        <section
          className="relative overflow-hidden rounded-lg px-6 py-10 text-white sm:px-10 lg:px-14 lg:py-14"
          style={{ background: "linear-gradient(120deg, #8bc622 0%, #6ab41f 60%, #4e9e1a 100%)" }}
        >
          <div className="pointer-events-none absolute -top-20 -left-20 h-72 w-72 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -right-16 -bottom-24 h-80 w-80 rounded-full bg-white/10" />

          <div className="relative grid items-center gap-8 lg:grid-cols-[0.85fr_1.15fr]">
            {/* Left: Floating White Verified Pharmacy Card */}
            <div className="relative mx-auto w-full max-w-[360px] rounded-2xl bg-white p-6 text-[#1d2a38] shadow-2xl">
              {/* Golden starburst trust badge */}
              <div className="absolute -top-4 -right-4 flex h-20 w-20 flex-col items-center justify-center rounded-full bg-[#ffb612] text-center text-[10px] leading-tight font-extrabold text-[#1d2a38] shadow-md uppercase">
                <span>100%</span>
                <span>Genuine</span>
              </div>

              <div className="flex items-center gap-3.5 border-b border-slate-100 pb-4">
                {p.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.logo} alt={p.storeName} className="h-14 w-14 rounded-xl border border-slate-200 object-contain p-1" />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#24aeb1] text-white shadow-sm">
                    <CrossIcon className="h-8 w-8" />
                  </div>
                )}
                <div className="min-w-0 pr-8">
                  <div className="truncate text-lg font-bold text-[#1d2a38]">{p.storeName}</div>
                  <div className="text-xs font-semibold text-[#24aeb1]">Licensed Retail Pharmacy</div>
                </div>
              </div>

              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7d879c]">License No.</span>
                  <span className="font-mono text-xs font-bold text-[#1d2a38]">{p.primaryLicenceNo ?? "At counter"}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7d879c]">Valid Until</span>
                  <span className="rounded-[4px] bg-[#84be52] px-2 py-0.5 text-xs font-bold text-white">
                    {p.primaryValidUntil ?? "Active"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7d879c]">Pharmacists</span>
                  <span className="font-bold text-[#1d2a38]">{p.pharmacistCount} on duty</span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-[#7d879c]">
                  <span>Updated {p.lastUpdated}</span>
                  <a href="#licenses" className="font-bold text-[#24aeb1] hover:underline">
                    Verify →
                  </a>
                </div>
              </div>
            </div>

            {/* Right: Bold Medilazar Headline + CTAs */}
            <div className="text-center lg:text-left">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1 text-xs font-bold tracking-wider uppercase">
                Trusted Neighbourhood Medical Store
              </div>
              <h1 className="text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl lg:text-[54px]">
                Genuine Medicines <br className="hidden sm:inline" />
                Delivered Fast
              </h1>
              <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-white/95 sm:text-base lg:mx-0">
                {p.tagline || "Browse medicines by category, verify our official drug license & registered pharmacists, and order directly on WhatsApp — no login needed."}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
                <a
                  href="#medicines"
                  className="inline-flex items-center gap-3 font-bold tracking-wide text-white uppercase transition hover:opacity-90"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#6ab41f] shadow-md">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="h-5 w-5">
                      <path d="M5 12h14M12 5l7 7-7 7" />
                    </svg>
                  </span>
                  <span className="text-sm">Shop Medicines</span>
                </a>
                {waUrl ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border-2 border-white/70 bg-white/10 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white hover:text-[#4e9e1a]"
                  >
                    Order on WhatsApp
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        {/* 3-Column Bento Promo Grid (Medilazar Signature!) */}
        <section className="grid gap-5 md:grid-cols-3">
          {/* Left tall promo */}
          <a
            href="#licenses"
            className="flex min-h-[220px] flex-col justify-between rounded-lg p-7 text-white transition hover:opacity-95"
            style={{ background: "linear-gradient(155deg, #2fb872 0%, #1d8a55 100%)" }}
          >
            <div>
              <div className="text-xs font-bold tracking-wider uppercase opacity-90">Official Verification</div>
              <div className="mt-2 text-3xl leading-tight font-bold">Licensed &amp; Verified</div>
              <div className="mt-1 text-sm opacity-90">Drug License Form 20B / 21B</div>
            </div>
            <div className="mt-6 flex items-center gap-2.5 text-xs font-bold uppercase">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#1d8a55]">→</span>
              View License
            </div>
          </a>

          {/* Center stacked pair */}
          <div className="grid gap-5">
            <a
              href="#pharmacists"
              className="flex flex-col justify-center rounded-lg p-6 text-white transition hover:opacity-95"
              style={{ background: "linear-gradient(120deg, #eb3b6a 0%, #d42d5a 100%)" }}
            >
              <div className="text-xs font-bold tracking-wider uppercase opacity-90">On Duty Care</div>
              <div className="mt-1 text-2xl font-bold">Registered Pharmacists</div>
              <div className="mt-2 text-xs font-bold uppercase opacity-95">{p.pharmacistCount} currently appointed →</div>
            </a>
            <a
              href={waUrl ?? "#contact"}
              target={waUrl ? "_blank" : undefined}
              rel={waUrl ? "noreferrer" : undefined}
              className="flex flex-col justify-center rounded-lg p-6 text-white transition hover:opacity-95"
              style={{ background: "linear-gradient(120deg, #ef5a29 0%, #d94318 100%)" }}
            >
              <div className="text-xs font-bold tracking-wider uppercase opacity-90">Zero Login Needed</div>
              <div className="mt-1 text-2xl font-bold">Instant WhatsApp Order</div>
              <div className="mt-2 text-xs font-bold uppercase opacity-95">Pickup or home delivery →</div>
            </a>
          </div>

          {/* Right tall promo */}
          <button
            type="button"
            onClick={() => pickCategory("Vitamins")}
            className="flex min-h-[220px] flex-col justify-between rounded-lg p-7 text-left text-white transition hover:opacity-95"
            style={{ background: "linear-gradient(155deg, #24aeb1 0%, #147f82 100%)" }}
          >
            <div>
              <div className="text-xs font-bold tracking-wider uppercase opacity-90">Everyday Wellness</div>
              <div className="mt-2 text-3xl leading-tight font-bold">Healthcare Products</div>
              <div className="mt-1 text-sm opacity-90">Vitamins, OTC &amp; personal care</div>
            </div>
            <div className="mt-6 flex items-center gap-2.5 text-xs font-bold uppercase">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#147f82]">→</span>
              Browse Range
            </div>
          </button>
        </section>

        {/* Popular Categories Shelf (Medilazar Horizontal Category Tiles) */}
        {p.categories.length > 0 ? (
          <section id="categories" className="scroll-mt-36 rounded-lg bg-white p-5 sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-[24px] font-semibold tracking-tight text-[#1d2a38] sm:text-[28px]">Popular Categories</h2>
              {selectedCat !== "ALL" ? (
                <button type="button" onClick={() => pickCategory("ALL")} className="text-xs font-bold text-[#24aeb1] uppercase hover:underline">
                  Show all
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7">
              {p.categories.slice(0, 7).map((cat) => {
                const tint = CARD_TINTS[cat.color] ?? CARD_TINTS.cyan;
                const active = selectedCat.toLowerCase() === cat.name.toLowerCase();
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => pickCategory(cat.name)}
                    className={`group flex flex-col items-center rounded-lg p-3 text-center transition hover:bg-[#f4f6fa] ${
                      active ? "ring-2 ring-[#24aeb1]" : ""
                    }`}
                  >
                    <div className={`flex aspect-square w-full max-w-[100px] items-center justify-center rounded-xl ${tint.bg} ${tint.fg} transition group-hover:scale-105`}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} className="h-9 w-9">
                        <path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z" />
                        <circle cx="7" cy="7" r="1.5" fill="currentColor" stroke="none" />
                      </svg>
                    </div>
                    <span className="mt-3 text-[14px] font-bold text-[#1d2a38] group-hover:text-[#24aeb1]">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* E-Commerce Category-Wise Medicine Shelves */}
        <div id="medicines" className="scroll-mt-36">
          <StoreSearch
            slug={p.slug}
            initial={p.initialItems}
            categories={p.categories}
            query={activeQuery}
            onQueryChange={setActiveQuery}
            selectedCategory={selectedCat}
            onSelectCategory={setSelectedCat}
          />
        </div>

        {/* 5-Column Medilazar Trust / Features Strip */}
        <section className="grid grid-cols-2 gap-5 py-4 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { title: "Fast Delivery", sub: "Quick pickup & local drop", bg: "bg-[#fff1e8] text-[#e1671b]" },
            { title: "Genuine Stock", sub: "100% authentic medicines", bg: "bg-[#e7f8f8] text-[#199b9e]" },
            { title: "Licensed Store", sub: "Verified Form 20B/21B", bg: "bg-[#f1edfc] text-[#7149d6]" },
            { title: "Pharmacist Care", sub: "Active registered expert", bg: "bg-[#fdeef1] text-[#dc3f66]" },
            { title: "No Login Needed", sub: "Order fast on WhatsApp", bg: "bg-[#eaf7ef] text-[#229a57]" },
          ].map((f) => (
            <div key={f.title} className="flex flex-col items-center text-center">
              <span className={`flex h-14 w-14 items-center justify-center rounded-full ${f.bg}`}>
                <CrossIcon className="h-6 w-6" />
              </span>
              <div className="mt-3 text-[15px] font-semibold text-[#1d2a38]">{f.title}</div>
              <div className="mt-0.5 text-[13px] text-[#7d879c]">{f.sub}</div>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
