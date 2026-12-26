"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatINR, formatQty } from "@medstore/calc";
import { getJson, toast } from "@/lib/client";
import { useCart, type CartItem } from "./cart-store";
import { GoogleReviewWidget } from "./GoogleReviewWidget";
import { useStoreBase } from "./store-path";
import type { StoreItem } from "./ui";

interface LicenceInfo {
  form_type: string;
  number: string;
  valid_to: string | null;
  branch: string;
  validLabel: string;
  expired: boolean;
}

interface PharmacistInfo {
  id: string;
  full_name: string;
  reg_no: string;
  council_state: string | null;
  branch: string;
  photoUrl: string | null;
}

interface CategoryInfo {
  name: string;
  count: number;
  color: string;
}

interface Props {
  slug: string;
  storeName: string;
  tagline: string | null;
  logo: string | null;
  phone: string | null;
  whatsapp: string | null;
  reviewUrl: string | null;
  gstin: string | null;
  branchName: string;
  branchAddress: string | null;
  lastUpdated: string;
  licences: LicenceInfo[];
  pharmacists: PharmacistInfo[];
  categories: CategoryInfo[];
  initialItems: StoreItem[];
}

function CrossIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" />
    </svg>
  );
}

function StockBadge({ a }: { a: StoreItem["availability"] }) {
  if (a === "IN_STOCK") {
    return <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">In Stock</span>;
  }
  if (a === "FEW_LEFT") {
    return <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">Low Stock</span>;
  }
  return <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">Out of Stock</span>;
}

export function PortalClient(p: Props) {
  const base = useStoreBase(p.slug);
  const cart = useCart(p.slug);
  const [searchInput, setSearchInput] = useState("");
  const [searchMatches, setSearchMatches] = useState<StoreItem[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [searching, setSearching] = useState(false);
  const [selectedCat, setSelectedCat] = useState("All");
  const [showAllInGrid, setShowAllInGrid] = useState(false);
  const [licenseModal, setLicenseModal] = useState(false);
  const [rxModal, setRxModal] = useState(false);
  const [rxName, setRxName] = useState("");
  const [rxMobile, setRxMobile] = useState("");
  const [rxNote, setRxNote] = useState("");
  const searchWrapRef = useRef<HTMLDivElement>(null);

  const primaryLicence = p.licences[0] ?? null;
  const phoneClean = p.phone?.replace(/\s+/g, "") ?? null;
  const waNum = p.whatsapp ? p.whatsapp.replace(/\D/g, "").slice(-10) : null;

  // Listen to navbar Upload Rx trigger
  useEffect(() => {
    const onOpen = () => setRxModal(true);
    window.addEventListener("ms-open-rx-modal", onOpen);
    return () => window.removeEventListener("ms-open-rx-modal", onOpen);
  }, []);

  // Close search dropdown on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  // Instant live stock search dropdown querying /api/stock
  useEffect(() => {
    const term = searchInput.trim();
    if (!term) {
      setSearchMatches([]);
      setShowResults(false);
      return;
    }
    const ac = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await getJson<{ items: StoreItem[] }>(`${base}/api/stock?q=${encodeURIComponent(term)}`, { signal: ac.signal });
        if (!ac.signal.aborted) {
          setSearchMatches(res.items);
          setShowResults(true);
        }
      } catch {
        // Fallback filter against loaded items
        if (!ac.signal.aborted) {
          const low = term.toLowerCase();
          setSearchMatches(
            p.initialItems.filter(
              (m) =>
                m.name.toLowerCase().includes(low) ||
                (m.generic ?? "").toLowerCase().includes(low) ||
                (m.category ?? "").toLowerCase().includes(low),
            ),
          );
          setShowResults(true);
        }
      } finally {
        if (!ac.signal.aborted) setSearching(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [searchInput, p.initialItems]);

  const popularChips = useMemo(() => {
    const picks = p.initialItems.slice(0, 4).map((m) => m.name.split(/\s+/).slice(0, 2).join(" "));
    return [...new Set(picks)];
  }, [p.initialItems]);

  // Categories that actually have items (plus saved order)
  const activeCategories = useMemo(() => {
    const seen = new Map<string, number>();
    for (const m of p.initialItems) {
      const cat = m.category?.trim() || "Other";
      seen.set(cat, (seen.get(cat) ?? 0) + 1);
    }
    return [...seen.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [p.initialItems]);

  const gridItems = useMemo(() => {
    const filtered =
      selectedCat === "All"
        ? p.initialItems
        : p.initialItems.filter((m) => (m.category?.trim() || "Other").toLowerCase() === selectedCat.toLowerCase());
    return showAllInGrid || selectedCat !== "All" ? filtered : filtered.slice(0, 12);
  }, [p.initialItems, selectedCat, showAllInGrid]);

  const totalInCategory = useMemo(
    () =>
      selectedCat === "All"
        ? p.initialItems.length
        : p.initialItems.filter((m) => (m.category?.trim() || "Other").toLowerCase() === selectedCat.toLowerCase()).length,
    [p.initialItems, selectedCat],
  );

  const copyText = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(msg);
    } catch {
      toast("Could not copy automatically", "error");
    }
  };

  const addItem = (item: StoreItem) => {
    if (!item.orderable) return;
    const toCart: Omit<CartItem, "qty"> = {
      id: item.id,
      name: item.name,
      unitsPerPack: item.unitsPerPack,
      packLabel: item.packLabel,
      looseAllowed: item.looseAllowed,
      mrpPerUnit: item.mrpPerUnit,
      needsRx: item.needsRx,
    };
    cart.add(toCart, Math.min(item.unitsPerPack, item.maxUnits) || 1);
    toast(`${item.name} added to cart`);
  };

  const handleRxSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (waNum) {
      const msg = `Hello ${p.storeName}, Prescription / Callback Request:\n\nName: ${rxName}\nMobile: ${rxMobile}\nMedicines / Note: ${rxNote}`;
      window.open(`https://wa.me/91${waNum}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
      toast("Opening WhatsApp with your request!");
    } else {
      toast("Request noted! Please call the pharmacy counter for immediate help.");
    }
    setRxModal(false);
    setRxName("");
    setRxMobile("");
    setRxNote("");
  };

  return (
    <>
      {/* 3. HERO SECTION */}
      <section id="home" className="store-hero-gradient relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-white/5 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-emerald-300/10 blur-3xl" />

        <div className="relative z-10 mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left Column: Headline, Search Bar & Action Buttons */}
            <div className="text-white lg:col-span-7">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-50">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                Official License &amp; Pharmacist Portal
              </div>

              <h1 className="text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
                Pharmacy License &amp; Registered Pharmacist Information
              </h1>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-emerald-50/90 sm:text-lg">
                {p.tagline
                  ? `${p.tagline}. Access official pharmacy license details and information about registered pharmacists appointed at our licensed premises.`
                  : "Access official pharmacy license details and information about registered pharmacists appointed at our licensed premises."}
              </p>

              {/* Interactive Medicine Stock Checker */}
              <div ref={searchWrapRef} className="relative mt-8 max-w-xl">
                <label htmlFor="medicineSearchInput" className="mb-2 block text-sm font-semibold text-emerald-50">
                  Check if your medicine is in stock
                </label>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (searchInput.trim()) setShowResults(true);
                  }}
                  className="flex items-center gap-2 rounded-full bg-white p-1.5 shadow-xl transition focus-within:ring-4 focus-within:ring-amber-400/40"
                >
                  <div className="pl-3.5 text-slate-400">
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
                    </svg>
                  </div>
                  <input
                    id="medicineSearchInput"
                    type="text"
                    autoComplete="off"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    onFocus={() => {
                      if (searchInput.trim() && searchMatches.length > 0) setShowResults(true);
                    }}
                    placeholder="Type a medicine name, e.g., Dolo 650, Azithromycin..."
                    className="w-full bg-transparent py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none sm:text-base"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-900 shadow-md transition hover:bg-amber-400 active:scale-[0.98] sm:px-6"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
                    </svg>
                    Search
                  </button>
                </form>

                {/* Instant Search Results Dropdown */}
                {showResults ? (
                  <div className="thin-scroll absolute right-0 left-0 z-30 mt-3 max-h-80 overflow-y-auto rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl">
                    {searching ? (
                      <div className="p-5 text-center text-sm text-slate-500">Checking live stock…</div>
                    ) : searchMatches.length === 0 ? (
                      <div className="p-5 text-center">
                        <p className="text-sm font-semibold text-slate-800">No exact match found for &ldquo;{searchInput.trim()}&rdquo;</p>
                        <p className="mt-1 text-xs text-slate-500">Call our pharmacist to check special order availability.</p>
                        {p.phone ? (
                          <a href={`tel:${phoneClean}`} className="mt-3 inline-flex items-center gap-1.5 rounded-full store-brand-bg px-4 py-2 text-xs font-bold text-white">
                            Call {p.phone}
                          </a>
                        ) : null}
                      </div>
                    ) : (
                      searchMatches.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 last:border-b-0 hover:bg-slate-50"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link href={`/m/${item.id}`} className="text-sm font-bold text-slate-900 hover:store-brand-text">
                                {item.name}
                              </Link>
                              <StockBadge a={item.availability} />
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {item.unitsPerPack > 1 ? `${item.packLabel} of ${item.unitsPerPack}` : item.packLabel}
                              {item.mrpPerPack ? <> • <span className="font-semibold text-slate-700">{formatINR(item.mrpPerPack)}</span></> : null}
                              {item.needsRx ? <> • <span className="font-semibold text-indigo-600">Rx Required</span></> : null}
                            </p>
                          </div>
                          {item.orderable ? (
                            <button
                              type="button"
                              onClick={() => addItem(item)}
                              className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-900 transition hover:bg-amber-400"
                            >
                              + Add
                            </button>
                          ) : p.phone ? (
                            <a href={`tel:${phoneClean}`} className="shrink-0 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200">
                              Call Store
                            </a>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>
                ) : null}

                {/* Quick search chips */}
                {popularChips.length > 0 ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-emerald-100/90">
                    <span>Popular:</span>
                    {popularChips.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setSearchInput(term)}
                        className="rounded-full bg-white/15 px-2.5 py-1 transition hover:bg-white/25"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Two Hero Action Buttons */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  href="#license-details"
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  <svg className="h-4 w-4 text-emerald-200" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                  View License Details
                </a>
                <a
                  href="#pharmacists"
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  <svg className="h-4 w-4 text-emerald-200" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 0 0-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 0 1 5.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 0 1 9.288 0M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" />
                  </svg>
                  View Pharmacist Details
                </a>
              </div>

              {/* Trust Timestamp */}
              <p className="mt-6 flex items-center gap-1.5 text-xs text-emerald-100/80">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
                Information last updated on <strong className="text-white">{p.lastUpdated}</strong>
              </p>
            </div>

            {/* Right Column: Floating White License Summary Card */}
            <div className="flex justify-center lg:col-span-5">
              <div className="store-card-shadow w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 ring-1 ring-emerald-900/5 sm:p-7">
                <div className="flex items-center gap-3.5 border-b border-slate-100 pb-5">
                  {p.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.logo}
                      alt={p.storeName}
                      fetchPriority="high"
                      decoding="async"
                      className="h-12 w-12 rounded-2xl border border-slate-200 bg-white object-contain p-1 shadow-sm"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl store-brand-bg text-white shadow-sm">
                      <CrossIcon className="h-7 w-7" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="truncate text-xl font-bold text-slate-900">{p.storeName}</h2>
                    <span className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 0 1 0 1.414l-8 8a1 1 0 0 1-1.414 0l-4-4a1 1 0 0 1 1.414-1.414L8 12.586l7.293-7.293a1 1 0 0 1 1.414 0z" clipRule="evenodd" />
                      </svg>
                      Verified Active
                    </span>
                  </div>
                </div>

                <div className="mt-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 store-brand-text">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">License No.</p>
                      <p className="font-mono text-sm font-bold tracking-wide text-slate-900">
                        {primaryLicence?.number ?? "Updated at store"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 store-brand-text">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Validity</p>
                      <p className="text-sm font-bold text-slate-900">
                        {primaryLicence ? `Valid until ${primaryLicence.validLabel}` : "Active"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 store-brand-text">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 1 1 0 5.292M15 21H3v-1a6 6 0 0 1 12 0v1zm0 0h6v-1a6 6 0 0 0-9-5.197M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Registered pharmacists on duty</p>
                      <p className="text-sm font-bold text-slate-900">
                        {p.pharmacists.length} Registered Pharmacist{p.pharmacists.length === 1 ? "" : "s"} on duty
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={!primaryLicence}
                    onClick={() => primaryLicence && void copyText(primaryLicence.number, "License number copied!")}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-50"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2m-6 12h8a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2z" />
                    </svg>
                    Copy License
                  </button>
                  <button
                    type="button"
                    onClick={() => setLicenseModal(true)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl store-brand-bg px-3 py-2.5 text-xs font-semibold text-white transition hover:opacity-90"
                  >
                    Verify Details
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. DECORATIVE CAPSULE DIVIDER */}
      <div className="capsule-divider border-y border-slate-200/80" aria-hidden="true" />

      {/* 5. PHARMACY LICENSE DETAILS SECTION */}
      <section id="license-details" className="scroll-mt-20 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="text-xs font-bold tracking-wider store-brand-text uppercase">Official Compliance</span>
            <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Pharmacy License Details</h2>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              Official drug license information displayed in compliance with pharmacy regulations for our licensed retail premises.
            </p>
          </div>

          <div className="mt-8 overflow-hidden rounded-3xl border border-slate-200 bg-slate-50/70 shadow-sm">
            {/* Header Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-emerald-50/90 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl store-brand-bg text-white shadow-sm">
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Primary Pharmacy License</h3>
                  <p className="text-xs text-slate-600">
                    {p.licences.length ? p.licences.map((l) => `Form ${l.form_type}`).join(" & ") : "Retail Drug License"} — Retail Drug License
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold text-white shadow-sm ${
                  primaryLicence?.expired ? "bg-rose-600" : "bg-emerald-600"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-emerald-200" />
                {primaryLicence?.expired ? "Renewal Due" : "Valid"}
              </span>
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-2 sm:p-8 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Drug License Number</p>
                <p className="mt-1 font-mono text-base font-bold text-slate-900">{primaryLicence?.number ?? "—"}</p>
                {primaryLicence ? (
                  <button
                    type="button"
                    onClick={() => void copyText(primaryLicence.number, "Drug License No. copied!")}
                    className="mt-2 text-xs font-semibold store-brand-text hover:underline"
                  >
                    Copy number
                  </button>
                ) : null}
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Issued By</p>
                <p className="mt-1 text-base font-bold text-slate-900">State Licensing Authority</p>
                <p className="mt-1 text-xs text-slate-500">Food Safety &amp; Drug Admin</p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">Valid Until</p>
                <p className="mt-1 text-base font-bold text-slate-900">{primaryLicence?.validLabel ?? "Active"}</p>
                <p className="mt-1 text-xs font-medium text-emerald-700">
                  {primaryLicence?.expired ? "Renewal pending" : "Active license term"}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <p className="text-xs font-medium text-slate-500">GSTIN Registration</p>
                <p className="mt-1 font-mono text-base font-bold text-slate-900">{p.gstin ?? "—"}</p>
                <p className="mt-1 text-xs text-slate-500">{p.gstin ? "Registered Taxpayer" : "Store record"}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 px-6 pb-6 sm:px-8">
              <p className="text-xs text-slate-500">
                Original printed drug license certificates are prominently displayed inside our pharmacy premises for customer inspection.
              </p>
              <button
                type="button"
                onClick={() => setLicenseModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:store-brand-bg"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                View Verification Details
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 6. REGISTERED PHARMACISTS SECTION */}
      <section id="pharmacists" className="scroll-mt-20 border-t border-slate-200/70 bg-slate-50 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="store-hero-gradient mb-10 flex flex-col justify-between gap-4 rounded-3xl p-6 text-white shadow-lg sm:p-8 md:flex-row md:items-center">
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-200 uppercase">Home / Registered Pharmacists</p>
              <h2 className="mt-1 text-2xl font-bold sm:text-3xl">Registered Pharmacists Appointed at Our Pharmacy</h2>
              <p className="mt-1.5 text-sm text-emerald-50/90 sm:text-base">
                Only pharmacists whose appointment is currently active are listed on this page.
              </p>
            </div>
            <div className="inline-flex shrink-0 items-center gap-2 rounded-2xl border border-white/25 bg-white/15 px-4 py-2 text-sm font-semibold">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
              {p.pharmacists.length} Active on Duty
            </div>
          </div>

          {p.pharmacists.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Registered pharmacist details will appear here once added in Settings &amp; staff.
            </div>
          ) : (
            <div className="thin-scroll flex snap-x snap-mandatory gap-6 overflow-x-auto pb-2 md:grid md:grid-cols-2 md:overflow-visible">
              {p.pharmacists.map((ph, idx) => {
                const initials = ph.full_name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((s) => s[0]?.toUpperCase() ?? "")
                  .join("");
                return (
                  <article
                    key={ph.id}
                    className="flex min-w-[300px] snap-start flex-col items-start gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md sm:flex-row sm:items-stretch sm:p-6"
                  >
                    {ph.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={ph.photoUrl}
                        alt={ph.full_name}
                        loading="lazy"
                        decoding="async"
                        className="h-44 w-32 shrink-0 rounded-2xl border border-slate-200 bg-slate-50 object-cover shadow-sm sm:h-48 sm:w-36"
                      />
                    ) : (
                      <div
                        className={`relative flex h-44 w-32 shrink-0 flex-col items-center justify-center overflow-hidden rounded-2xl text-white shadow-md sm:h-48 sm:w-36 ${
                          idx % 2 === 0
                            ? "bg-gradient-to-br from-emerald-600 to-teal-800"
                            : "bg-gradient-to-br from-slate-700 to-emerald-800"
                        }`}
                      >
                        <span className="text-4xl font-extrabold tracking-tight">{initials || "RX"}</span>
                        <span className="mt-1.5 text-[10px] tracking-widest text-emerald-100 uppercase">Registered</span>
                        <div className="absolute right-2 bottom-2 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-400" />
                      </div>
                    )}

                    <div className="flex w-full flex-1 flex-col justify-between">
                      <div>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="text-xl font-bold text-slate-900">{ph.full_name}</h3>
                            <p className="text-sm font-semibold store-brand-text">Registered Pharmacist</p>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Currently Appointed
                          </span>
                        </div>

                        <div className="mt-4 space-y-2 text-sm text-slate-600">
                          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                            <span className="text-slate-500">Registration Authority</span>
                            <span className="text-right font-semibold text-slate-800">
                              {ph.council_state ? `${ph.council_state} Pharmacy Council` : "State Pharmacy Council"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                            <span className="text-slate-500">Reg. No.</span>
                            <span className="font-mono font-semibold text-slate-800">{ph.reg_no}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Premises</span>
                            <span className="text-right font-semibold text-slate-800">{ph.branch}</span>
                          </div>
                        </div>
                      </div>

                      <p className="mt-3 text-[11px] font-medium text-slate-400">
                        Verified on {p.lastUpdated}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 7. MEDICINES & HEALTHCARE CATEGORIES SECTION */}
      <section id="medicines" className="scroll-mt-20 border-t border-slate-200/70 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <span className="text-xs font-bold tracking-wider store-brand-text uppercase">Quick Availability</span>
              <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Popular Medicines &amp; OTC Essentials</h2>
              <p className="mt-1 text-sm text-slate-600 sm:text-base">
                Browse medicines by category and check live store availability.
              </p>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCat("All");
                  setShowAllInGrid(false);
                }}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                  selectedCat === "All"
                    ? "store-brand-bg text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                All ({p.initialItems.length})
              </button>
              {activeCategories.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setSelectedCat(c.name)}
                  className={`rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                    selectedCat === c.name
                      ? "store-brand-bg text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {c.name} ({c.count})
                </button>
              ))}
            </div>
          </div>

          {/* Medicine Cards Grid */}
          {gridItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-12 text-center text-sm text-slate-500">
              No medicines in this category yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {gridItems.map((item) => {
                const inCart = cart.items.find((ci) => ci.id === item.id);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-slate-50 p-5 transition hover:border-[var(--brand)]/40 hover:bg-white hover:shadow-md"
                  >
                    <div>
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <span className="truncate text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                          {item.category || "Medicine"}
                        </span>
                        <StockBadge a={item.availability} />
                      </div>
                      <Link href={`/m/${item.id}`} className="block text-base leading-snug font-bold text-slate-900 hover:store-brand-text">
                        {item.name}
                      </Link>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.unitsPerPack > 1 ? `${item.packLabel} of ${item.unitsPerPack}` : item.packLabel}
                      </p>
                      {item.needsRx ? (
                        <span className="mt-2 inline-block rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                          Rx Required
                        </span>
                      ) : item.schedule === "H1" || item.schedule === "X" ? (
                        <span className="mt-2 inline-block rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          Sch {item.schedule} · Store Only
                        </span>
                      ) : (
                        <span className="mt-2 inline-block rounded-md bg-slate-200/70 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          OTC
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-3">
                      <span className="text-lg font-bold text-slate-900 tabular-nums">
                        {item.mrpPerPack ? formatINR(item.mrpPerPack) : "—"}
                      </span>
                      {inCart ? (
                        <div className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 p-0.5">
                          <button
                            type="button"
                            onClick={() => cart.setQty(item.id, inCart.qty - item.unitsPerPack)}
                            className="h-7 w-7 rounded-md bg-white text-xs font-bold text-slate-800 shadow-xs hover:bg-slate-100"
                          >
                            −
                          </button>
                          <span className="px-1.5 text-xs font-bold store-brand-text">
                            {formatQty(inCart.qty, item.unitsPerPack, item.packLabel)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              inCart.qty + item.unitsPerPack > item.maxUnits
                                ? toast("No more stock available", "error")
                                : cart.setQty(item.id, inCart.qty + item.unitsPerPack)
                            }
                            className="h-7 w-7 rounded-md store-brand-bg text-xs font-bold text-white shadow-xs"
                          >
                            +
                          </button>
                        </div>
                      ) : item.orderable ? (
                        <button
                          type="button"
                          onClick={() => addItem(item)}
                          className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold store-brand-text transition hover:store-brand-bg hover:text-white"
                        >
                          + Add
                        </button>
                      ) : p.phone ? (
                        <a
                          href={`tel:${phoneClean}`}
                          className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold store-brand-text transition hover:bg-emerald-100"
                        >
                          Call to Reserve
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {selectedCat === "All" && totalInCategory > 12 ? (
            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => setShowAllInGrid((v) => !v)}
                className="rounded-full border border-slate-300 bg-white px-6 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:border-[var(--brand)] hover:store-brand-text"
              >
                {showAllInGrid ? "Show fewer medicines" : `Show all ${totalInCategory} medicines`}
              </button>
            </div>
          ) : null}
        </div>
      </section>

      {/* 8. STORE SERVICES & WHY TRUST US */}
      <section className="border-t border-slate-200/70 bg-slate-50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <span className="text-xs font-bold tracking-wider store-brand-text uppercase">Why Choose Us</span>
            <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Safe, Transparent &amp; Patient-First Care</h2>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 store-brand-text">
                <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" />
                </svg>
              </div>
              <h3 className="text-base font-bold text-slate-900">100% Genuine Medicines</h3>
              <p className="mt-1.5 text-sm text-slate-600">Sourced directly from authorized distributors with proper batch &amp; expiry checks.</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 store-brand-text">
                <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 14a7 7 0 0 0-7 7h14a7 7 0 0 0-7-7z" />
                </svg>
              </div>
              <h3 className="text-base font-bold text-slate-900">Verified Pharmacists</h3>
              <p className="mt-1.5 text-sm text-slate-600">Every prescription is dispensed under the supervision of registered pharmacists.</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 store-brand-text">
                <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h3 className="text-base font-bold text-slate-900">Fast Local Delivery</h3>
              <p className="mt-1.5 text-sm text-slate-600">Quick store pickup &amp; home delivery available within nearby neighborhoods.</p>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5.586a1 1 0 0 1 .707.293l5.414 5.414a1 1 0 0 1 .293.707V19a2 2 0 0 1-2 2z" />
                  </svg>
                </div>
                <h3 className="text-base font-bold text-slate-900">Prescription Support</h3>
                <p className="mt-1.5 text-sm text-slate-600">Share your doctor&apos;s prescription note for a quick callback and packing.</p>
              </div>
              <button
                type="button"
                onClick={() => setRxModal(true)}
                className="mt-4 w-full rounded-xl bg-emerald-50 py-2 text-xs font-bold store-brand-text transition hover:bg-emerald-100"
              >
                Request Callback →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* LICENSE VERIFICATION MODAL */}
      {licenseModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="fixed inset-0" onClick={() => setLicenseModal(false)} />
          <div className="relative z-10 w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7">
            <button
              type="button"
              aria-label="Close modal"
              onClick={() => setLicenseModal(false)}
              className="absolute top-4 right-4 rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>

            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 store-brand-text">
                <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900">License Verification</h3>
                <p className="text-xs font-semibold text-emerald-700">
                  Status: {primaryLicence?.expired ? "Renewal Due" : "Valid & Active"}
                </p>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Firm Name</span>
                <span className="font-bold text-slate-900">{p.storeName}</span>
              </div>
              {p.licences.map((l, i) => (
                <div key={i} className="flex justify-between gap-2">
                  <span className="text-slate-500">Form {l.form_type}</span>
                  <span className="font-mono font-bold text-slate-900">{l.number}</span>
                </div>
              ))}
              {primaryLicence ? (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Valid Until</span>
                  <span className="font-semibold text-slate-800">{primaryLicence.validLabel}</span>
                </div>
              ) : null}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Issuing Authority</span>
                <span className="text-right font-semibold text-slate-800">State Licensing Authority</span>
              </div>
              {p.gstin ? (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">GSTIN</span>
                  <span className="font-mono font-semibold text-slate-800">{p.gstin}</span>
                </div>
              ) : null}
            </div>

            <div className="mt-6 flex items-center gap-3">
              {primaryLicence ? (
                <button
                  type="button"
                  onClick={() => void copyText(primaryLicence.number, "License number copied to clipboard!")}
                  className="flex-1 rounded-xl store-brand-bg py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
                >
                  Copy License Number
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setLicenseModal(false)}
                className="rounded-xl bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* GOOGLE REVIEW SLIDE & POPUP */}
      {p.reviewUrl ? (
        <GoogleReviewWidget slug={p.slug} storeName={p.storeName} reviewUrl={p.reviewUrl} />
      ) : null}

      {/* PRESCRIPTION CALLBACK MODAL */}
      {rxModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="fixed inset-0" onClick={() => setRxModal(false)} />
          <div className="relative z-10 w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7">
            <button
              type="button"
              aria-label="Close modal"
              onClick={() => setRxModal(false)}
              className="absolute top-4 right-4 rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>

            <h3 className="text-xl font-bold text-slate-900">Prescription Callback Request</h3>
            <p className="mt-1 text-sm text-slate-500">
              Share your phone number and medicine list. Our registered pharmacist will reply on WhatsApp or call you shortly.
            </p>

            <form onSubmit={handleRxSubmit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Your Name</label>
                <input
                  type="text"
                  required
                  value={rxName}
                  onChange={(e) => setRxName(e.target.value)}
                  placeholder="e.g., Rahul Sharma"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[var(--brand)] focus:ring-2 focus:ring-[#067a3e]/30 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={rxMobile}
                  onChange={(e) => setRxMobile(e.target.value)}
                  placeholder="e.g., 9876543210"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[var(--brand)] focus:ring-2 focus:ring-[#067a3e]/30 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Medicines / Prescription Note</label>
                <textarea
                  rows={3}
                  required
                  value={rxNote}
                  onChange={(e) => setRxNote(e.target.value)}
                  placeholder="List medicine names or mention if you will attach the prescription photo on WhatsApp..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[var(--brand)] focus:ring-2 focus:ring-[#067a3e]/30 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl store-brand-bg py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-90"
              >
                {waNum ? "Send on WhatsApp" : "Submit Request"}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
