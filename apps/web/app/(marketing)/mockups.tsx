import { Counter } from "./motion";

export function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className={`shrink-0 ${className}`} aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.5 7.5a1 1 0 0 1-1.42-.006l-3.5-3.55a1 1 0 1 1 1.424-1.404l2.79 2.83 6.79-6.79a1 1 0 0 1 1.41.006Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function BrowserChrome({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-20px_rgba(15,23,42,0.18)]">
      <div className="flex items-center gap-3 border-b border-slate-200/80 bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400/90" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/90" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/90" />
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="flex w-full max-w-sm items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-500">
            <svg className="h-3 w-3 shrink-0 text-emerald-600" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 11V7a4 4 0 0 1 8 0v4M5 11h14a1 1 0 0 1 1 1v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a1 1 0 0 1 1-1Z" />
            </svg>
            <span className="truncate">{url}</span>
          </div>
        </div>
        <div className="hidden w-12 sm:block" />
      </div>
      {children}
    </div>
  );
}

function PhoneFrame({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-[32px] border-[6px] border-slate-900 bg-slate-900 p-1 shadow-[0_28px_60px_-18px_rgba(15,23,42,0.4)] ${className}`}
    >
      <div className="relative overflow-hidden rounded-[25px] bg-white">
        <div className="mx-auto flex h-5 w-full items-center justify-center bg-slate-900">
          <span className="h-1.5 w-14 rounded-full bg-slate-700" />
        </div>
        {children}
      </div>
    </div>
  );
}

function MedCross({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z" />
    </svg>
  );
}

/** Section 1: Hero SaaS Dashboard + Floating Mobile Storefront */
export function HeroShowcase() {
  return (
    <div className="relative mx-auto mt-12 max-w-6xl lg:mt-16">
      {/* Glow backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -top-8 bottom-4 rounded-full bg-gradient-to-r from-emerald-200/40 via-teal-100/30 to-sky-100/30 blur-3xl"
      />

      {/* Desktop SaaS Dashboard */}
      <div className="relative lg:pr-20">
        <BrowserChrome url="app.medsstore.in/dashboard">
          <div className="grid min-h-[380px] grid-cols-1 md:grid-cols-[190px_1fr]">
            {/* Mini Sidebar */}
            <aside className="hidden border-r border-slate-100 bg-[#0b1f2a] p-4 text-slate-300 md:flex md:flex-col">
              <div className="mb-5 flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500 text-white">
                  <MedCross className="h-4 w-4" />
                </span>
                <div className="leading-tight">
                  <div className="text-xs font-bold text-white">MedsStore</div>
                  <div className="text-[10px] text-emerald-300">Sharma Medicals</div>
                </div>
              </div>
              <nav className="space-y-1 text-[11px] font-medium">
                {[
                  ["Dashboard", true],
                  ["New Bill (POS)", false],
                  ["Online Orders", false],
                  ["Medicines", false],
                  ["Stock & Expiry", false],
                  ["Google Reviews", false],
                  ["Website & QR", false],
                ].map(([label, active]) => (
                  <div
                    key={label as string}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-2 ${
                      active ? "bg-emerald-500/20 text-emerald-300" : "text-slate-400"
                    }`}
                  >
                    <span>{label}</span>
                    {label === "Online Orders" ? (
                      <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold text-white">3</span>
                    ) : null}
                  </div>
                ))}
              </nav>
            </aside>

            {/* Main Dashboard Body */}
            <div className="bg-slate-50/70 p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900">Good morning, Sharma Medicals</div>
                  <div className="text-[11px] text-slate-500">Live overview · Updated just now</div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Store Online
                </span>
              </div>

              {/* 4 KPI Cards */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  { label: "Total Sales", value: "₹1,42,850", delta: "+14.2%", good: true },
                  { label: "Total Orders", value: "318", delta: "+27 online", good: true },
                  { label: "Medicines", value: "1,248", delta: "32 categories", good: true },
                  { label: "Low Stock", value: "4", delta: "Needs reorder", good: false },
                ].map((k) => (
                  <div key={k.label} className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
                    <div className="text-[11px] font-medium text-slate-500">{k.label}</div>
                    <div className="mt-1 text-lg font-extrabold tracking-tight text-slate-900 tabular-nums">{k.value}</div>
                    <div className={`mt-1 text-[10px] font-semibold ${k.good ? "text-emerald-600" : "text-amber-600"}`}>
                      {k.delta}
                    </div>
                  </div>
                ))}
              </div>

              {/* Chart + Activity row */}
              <div className="mt-4 grid gap-3 lg:grid-cols-12">
                <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs lg:col-span-7">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-900">Monthly Revenue</div>
                      <div className="text-lg font-extrabold text-slate-900">₹4,28,600</div>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      +18.4% vs last mo
                    </span>
                  </div>
                  <svg viewBox="0 0 360 110" className="mt-3 h-24 w-full" aria-hidden="true">
                    <defs>
                      <linearGradient id="heroChartGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#059669" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#059669" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0 90 C30 82, 50 74, 80 70 C110 66, 130 50, 165 54 C200 58, 225 32, 260 36 C295 40, 325 18, 360 12 L360 110 L0 110 Z"
                      fill="url(#heroChartGrad)"
                    />
                    <path
                      d="M0 90 C30 82, 50 74, 80 70 C110 66, 130 50, 165 54 C200 58, 225 32, 260 36 C295 40, 325 18, 360 12"
                      fill="none"
                      stroke="#059669"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    {[
                      [80, 70],
                      [165, 54],
                      [260, 36],
                      [360, 12],
                    ].map(([cx, cy]) => (
                      <circle key={cx} cx={cx} cy={cy} r="3.5" fill="#fff" stroke="#059669" strokeWidth="2" />
                    ))}
                  </svg>
                </div>

                <div className="space-y-2.5 lg:col-span-5">
                  <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-900">
                      <span>Online Orders</span>
                      <span className="text-emerald-600">27 this week</span>
                    </div>
                    <div className="mt-2.5 space-y-2 text-[11px]">
                      {[
                        ["ORD-1042 · Pooja S.", "₹410", "New"],
                        ["ORD-1041 · Amit T.", "₹890", "Ready"],
                      ].map(([name, amt, st]) => (
                        <div key={name} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
                          <span className="truncate font-medium text-slate-700">{name}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900">{amt}</span>
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                st === "New" ? "bg-emerald-100 text-emerald-700" : "bg-sky-100 text-sky-700"
                              }`}
                            >
                              {st}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-500">Repeat Customers</span>
                      <span className="font-extrabold text-slate-900">842</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full w-4/5 rounded-full bg-emerald-500" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </BrowserChrome>
      </div>

      {/* Floating Mobile Website Mockup */}
      <div className="ms-float mt-8 flex justify-center lg:absolute lg:right-0 lg:-bottom-6 lg:mt-0 lg:w-[235px]">
        <PhoneFrame className="w-[230px]">
          <div className="bg-emerald-700 px-3.5 py-4 text-white">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-emerald-700">
                <MedCross className="h-4 w-4" />
              </span>
              <div className="leading-tight">
                <div className="text-[11px] font-bold">Sharma Medicals</div>
                <div className="text-[9px] text-emerald-100">Licensed Pharmacy ✓</div>
              </div>
            </div>
            <div className="mt-3 rounded-lg bg-white px-2.5 py-1.5 text-[10px] text-slate-400">
              Search Dolo 650, Pan 40…
            </div>
          </div>
          <div className="space-y-2 bg-slate-50 p-3">
            {[
              ["Dolo 650", "Strip of 15 · In Stock", "₹34"],
              ["Shelcal 500", "Strip of 15 · In Stock", "₹132"],
            ].map(([name, meta, price]) => (
              <div key={name} className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-2.5">
                <div>
                  <div className="text-[11px] font-bold text-slate-900">{name}</div>
                  <div className="text-[9px] text-emerald-600">{meta}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-extrabold text-slate-900">{price}</div>
                  <div className="text-[8px] font-bold text-emerald-700">+ Add</div>
                </div>
              </div>
            ))}
            <div className="rounded-xl bg-[#16a34a] py-2 text-center text-[10px] font-bold text-white shadow-sm">
              Order on WhatsApp
            </div>
          </div>
        </PhoneFrame>
      </div>

      {/* Subtle floating live alert chip */}
      <div className="ms-float-delayed hidden items-center gap-2 rounded-2xl border border-amber-200 bg-white px-3.5 py-2.5 shadow-lg lg:absolute lg:-top-5 lg:left-6 lg:flex">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-xs font-bold text-amber-700">!</span>
        <div className="leading-tight">
          <div className="text-[11px] font-bold text-slate-900">Expiry Alert · 18 days</div>
          <div className="text-[10px] text-slate-500">Benadryl 150ml · 3 bottles</div>
        </div>
      </div>
    </div>
  );
}

/** Section 2: Mini visual previews for the 6 capability cards */
export function MiniPreview({ kind }: { kind: "website" | "order" | "inventory" | "dashboard" | "review" | "analytics" }) {
  if (kind === "website") {
    return (
      <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
        <div className="mb-2 flex items-center gap-1.5 rounded-md bg-white px-2 py-1 text-[10px] text-slate-500 shadow-2xs">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          yourstore.medsstore.in
        </div>
        <div className="rounded-lg bg-emerald-700 p-2.5 text-white">
          <div className="text-[10px] font-bold">City Care Pharmacy</div>
          <div className="mt-1 h-1.5 w-2/3 rounded bg-white/40" />
          <div className="mt-2 flex gap-1">
            <span className="rounded bg-white/20 px-1.5 py-0.5 text-[8px]">Verified DL</span>
            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[8px] font-bold text-slate-900">Search</span>
          </div>
        </div>
      </div>
    );
  }
  if (kind === "order") {
    return (
      <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50 p-3">
        {[
          ["Dolo 650 × 2", "₹68"],
          ["Electral ORS × 3", "₹66"],
        ].map(([n, p]) => (
          <div key={n} className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-[10px] shadow-2xs">
            <span className="font-medium text-slate-700">{n}</span>
            <span className="font-bold text-slate-900">{p}</span>
          </div>
        ))}
        <div className="rounded-lg bg-emerald-600 py-1.5 text-center text-[10px] font-bold text-white">Send Order · ₹134</div>
      </div>
    );
  }
  if (kind === "inventory") {
    return (
      <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-[10px]">
        <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 shadow-2xs">
          <span className="font-semibold text-slate-800">Pan 40</span>
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-700">20 strips</span>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 shadow-2xs">
          <span className="font-semibold text-slate-800">Volini Gel</span>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-bold text-amber-700">Low: 2</span>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 shadow-2xs">
          <span className="font-semibold text-slate-800">Limcee 500</span>
          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[9px] font-bold text-rose-700">Exp soon</span>
        </div>
      </div>
    );
  }
  if (kind === "dashboard") {
    return (
      <div className="rounded-xl border border-slate-200/80 bg-[#0b1f2a] p-3 text-white">
        <div className="flex items-end justify-between gap-2">
          <div>
            <div className="text-[9px] text-slate-400">Today&apos;s Revenue</div>
            <div className="text-base font-extrabold text-white">₹18,450</div>
          </div>
          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9px] font-bold text-emerald-300">+12%</span>
        </div>
        <div className="mt-3 flex h-10 items-end gap-1.5">
          {[35, 55, 42, 70, 62, 88, 96].map((h, idx) => (
            <span key={idx} className="flex-1 rounded-t bg-emerald-400/80" style={{ height: `${h}%` }} />
          ))}
        </div>
      </div>
    );
  }
  if (kind === "review") {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50 p-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xs">
          <MiniQr />
        </div>
        <div>
          <div className="text-xs tracking-tight text-amber-400">★★★★★</div>
          <div className="text-[11px] font-bold text-slate-900">4.9 Google Rating</div>
          <div className="text-[9px] text-emerald-700">+146 verified reviews</div>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
      <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600">
        <span>Top Category</span>
        <span className="text-emerald-700">68% margin</span>
      </div>
      <div className="mt-2 space-y-1.5">
        {[
          ["Vitamins", "w-5/6"],
          ["Fever & Pain", "w-2/3"],
          ["Digestive", "w-1/2"],
        ].map(([label, w]) => (
          <div key={label} className="flex items-center gap-2 text-[9px]">
            <span className="w-16 text-slate-500">{label}</span>
            <div className="h-2 flex-1 rounded-full bg-slate-200/80">
              <div className={`h-full rounded-full bg-emerald-600 ${w}`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MiniQr() {
  return (
    <svg viewBox="0 0 21 21" className="h-full w-full" aria-hidden="true">
      <rect width="21" height="21" fill="#fff" />
      <rect x="1" y="1" width="6" height="6" fill="none" stroke="#0f172a" strokeWidth="1.5" />
      <rect x="2.8" y="2.8" width="2.4" height="2.4" fill="#0f172a" />
      <rect x="14" y="1" width="6" height="6" fill="none" stroke="#0f172a" strokeWidth="1.5" />
      <rect x="15.8" y="2.8" width="2.4" height="2.4" fill="#0f172a" />
      <rect x="1" y="14" width="6" height="6" fill="none" stroke="#0f172a" strokeWidth="1.5" />
      <rect x="2.8" y="15.8" width="2.4" height="2.4" fill="#0f172a" />
      <rect x="9" y="2" width="1.5" height="1.5" fill="#0f172a" />
      <rect x="11" y="4" width="1.5" height="1.5" fill="#0f172a" />
      <rect x="9" y="14" width="1.5" height="1.5" fill="#0f172a" />
      <rect x="14" y="14" width="2" height="2" fill="#0f172a" />
      <rect x="17" y="17" width="2" height="2" fill="#0f172a" />
      <rect x="14" y="18" width="1.5" height="1.5" fill="#0f172a" />
      <rect x="18" y="13" width="1.5" height="1.5" fill="#0f172a" />
      <rect x="7.5" y="7.5" width="6" height="6" rx="1.2" fill="#059669" />
      <path d="M10.5 8.8v3.4M8.8 10.5h3.4" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** Section 3: Desktop Browser + Mobile Website Mockup */
export function WebsitePreviewMockup() {
  return (
    <div className="relative mx-auto max-w-6xl lg:pr-24">
      <BrowserChrome url="sharmamedicals.medsstore.in">
        {/* Top Store Utility Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#045a2d] px-4 py-1.5 text-[10px] text-emerald-50">
          <div className="flex items-center gap-3">
            <span>+91 98765 43210</span>
            <span className="hidden sm:inline">Daily: 8:00 AM – 10:00 PM</span>
            <span className="hidden md:inline">Main Market Road, Lucknow</span>
          </div>
          <span className="rounded-full bg-white/15 px-2 py-0.5 font-semibold">Licensed Retail Pharmacy</span>
        </div>
        {/* Store Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-white px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-700 text-white">
              <MedCross className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <div className="text-xs font-extrabold text-slate-900">Sharma Medicals</div>
              <div className="text-[9px] font-semibold tracking-wider text-emerald-700 uppercase">Licensed Medical Store</div>
            </div>
          </div>
          <div className="hidden items-center gap-1 rounded-full bg-slate-100 p-0.5 text-[10px] font-semibold text-slate-600 md:flex">
            <span className="rounded-full bg-white px-2.5 py-1 text-emerald-700 shadow-2xs">Home</span>
            <span className="px-2.5 py-1">License</span>
            <span className="px-2.5 py-1">Pharmacists</span>
            <span className="px-2.5 py-1">Medicines</span>
          </div>
          <span className="rounded-full bg-emerald-700 px-3 py-1 text-[10px] font-bold text-white">Upload Rx</span>
        </div>
        {/* Hero strip inside mockup */}
        <div className="grid gap-4 bg-gradient-to-br from-emerald-800 to-emerald-600 px-5 py-6 text-white md:grid-cols-12">
          <div className="md:col-span-7">
            <div className="text-base font-extrabold leading-snug sm:text-lg">
              Pharmacy License &amp; Live Medicine Availability
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-full bg-white p-1 pl-3 shadow-md">
              <span className="flex-1 text-[10px] text-slate-400">Type medicine name, e.g. Dolo 650…</span>
              <span className="rounded-full bg-amber-400 px-3 py-1 text-[10px] font-bold text-slate-900">Search</span>
            </div>
          </div>
          <div className="rounded-2xl bg-white p-3.5 text-slate-800 shadow-lg md:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-[11px] font-bold">License Summary</span>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-700">Verified</span>
            </div>
            <div className="mt-2 space-y-1 text-[10px]">
              <div className="flex justify-between"><span className="text-slate-500">Licence No.</span><span className="font-mono font-bold">UP-LKO-2025-20</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Valid Until</span><span className="font-bold">31 Dec 2030</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Pharmacists</span><span className="font-bold">2 On Duty</span></div>
            </div>
          </div>
        </div>
        {/* Categories & product grid */}
        <div className="bg-slate-50 px-5 py-5">
          <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
            {["All", "Fever & Pain", "Vitamins", "Digestive", "Antibiotics", "Personal Care"].map((c, i) => (
              <span key={c} className={`rounded-full px-2.5 py-1 ${i === 0 ? "bg-emerald-700 text-white" : "bg-white text-slate-600 border border-slate-200"}`}>
                {c}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Dolo 650", "Fever & Pain", "₹34", "In Stock"],
              ["Pan 40", "Digestive", "₹155", "In Stock"],
              ["Shelcal 500", "Vitamins", "₹132", "In Stock"],
              ["Volini Gel", "Personal Care", "₹110", "Low Stock"],
            ].map(([name, cat, price, st]) => (
              <div key={name} className="rounded-xl border border-slate-200/80 bg-white p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-slate-400">{cat}</span>
                  <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-bold ${st === "In Stock" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                    {st}
                  </span>
                </div>
                <div className="mt-1 text-xs font-bold text-slate-900">{name}</div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900">{price}</span>
                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[8px] font-bold text-emerald-700">+ Cart</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </BrowserChrome>

      {/* Mobile Companion Frame */}
      <div className="mt-8 flex justify-center lg:absolute lg:right-0 lg:-bottom-6 lg:mt-0">
        <PhoneFrame className="w-[210px]">
          <div className="p-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-[11px] font-bold text-slate-900">Contact &amp; Map</span>
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
            </div>
            <div className="mt-2.5 flex h-20 flex-col items-center justify-center rounded-xl bg-emerald-50 text-center">
              <span className="text-lg text-emerald-700">📍</span>
              <span className="text-[9px] font-semibold text-emerald-900">Main Market Road</span>
              <span className="text-[8px] text-emerald-700">Open Google Maps →</span>
            </div>
            <div className="mt-2.5 space-y-1.5">
              <div className="rounded-lg bg-[#16a34a] py-2 text-center text-[10px] font-bold text-white">WhatsApp Store</div>
              <div className="rounded-lg border border-slate-200 py-1.5 text-center text-[10px] font-semibold text-slate-700">Call +91 98765 43210</div>
            </div>
          </div>
        </PhoneFrame>
      </div>
    </div>
  );
}

/** Section 4: 6-step Online Ordering Workflow with mobile screens */
export function OrderWorkflowMockup() {
  const steps = [
    { num: "01", title: "Opens Website", desc: "Customer scans your QR code", screen: { top: "sharma.medsstore.in", body: "Welcome to Sharma Medicals", pill: "Open Store" } },
    { num: "02", title: "Searches Medicine", desc: "Checks live availability & MRP", screen: { top: "Search: Dolo 650", body: "Dolo 650 · In Stock", pill: "₹34 / strip" } },
    { num: "03", title: "Adds to Cart", desc: "Picks packs or loose tablets", screen: { top: "Cart (2 items)", body: "Dolo 650 × 2, ORS × 2", pill: "Est. ₹112" } },
    { num: "04", title: "Submits Order", desc: "Pickup or home delivery + Rx", screen: { top: "Checkout", body: "Send via WhatsApp / Online", pill: "Order Placed ✓" } },
    { num: "05", title: "Pharmacy Receives", desc: "Instant alert rings at counter", screen: { top: "New Order Alert", body: "ORD-1042 · Pooja S.", pill: "Review & Accept" } },
    { num: "06", title: "Order Processed", desc: "Bill ready for pickup / delivery", screen: { top: "Ready for Pickup", body: "OTP Verified · Bill Printed", pill: "Completed" } },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {steps.map((s) => (
        <div key={s.num} className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700">
              STEP {s.num}
            </span>
            <span className="text-xs text-slate-300 transition group-hover:text-emerald-500">→</span>
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900">{s.title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{s.desc}</p>

          {/* Mini Mobile Screen */}
          <div className="mt-4 rounded-2xl border-[3px] border-slate-800 bg-white p-3">
            <div className="mx-auto mb-2 h-1 w-8 rounded-full bg-slate-200" />
            <div className="text-[10px] font-bold text-slate-900">{s.screen.top}</div>
            <div className="mt-1 text-[10px] text-slate-500">{s.screen.body}</div>
            <div className="mt-2.5 inline-block rounded-full bg-emerald-600 px-2.5 py-1 text-[9px] font-bold text-white">
              {s.screen.pill}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Section 5: Smart Inventory Management Table + Floating Alerts */
export function InventoryMockup() {
  const rows = [
    { med: "Dolo 650 Tablet", batch: "ML402", exp: "Nov 2027", qty: "250 tabs", cost: "₹1.47", sell: "₹2.27", status: "In Stock", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    { med: "Azithral 500", batch: "AZ118", exp: "Aug 2027", qty: "80 tabs", cost: "₹17.20", sell: "₹26.40", status: "In Stock", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    { med: "Volini Pain Gel", batch: "VL092", exp: "May 2027", qty: "2 tubes", cost: "₹76.00", sell: "₹110.00", status: "Low Stock", tone: "bg-amber-50 text-amber-700 border-amber-200" },
    { med: "Benadryl 150ml", batch: "BN205", exp: "Jan 2027", qty: "3 bottles", cost: "₹88.00", sell: "₹128.00", status: "Expiring Soon", tone: "bg-rose-50 text-rose-700 border-rose-200" },
    { med: "Shelcal 500", batch: "SH774", exp: "Mar 2028", qty: "270 tabs", cost: "₹5.87", sell: "₹8.80", status: "In Stock", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  ];

  return (
    <div className="relative">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_50px_-20px_rgba(15,23,42,0.14)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div>
            <div className="text-sm font-bold text-slate-900">Stock &amp; Batch Control</div>
            <div className="text-[11px] text-slate-500">Every adjustment is logged with user, reason &amp; timestamp</div>
          </div>
          <div className="flex gap-1.5 text-[10px] font-semibold">
            <span className="rounded-full bg-slate-900 px-2.5 py-1 text-white">All Stock</span>
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-600">Expiring 90d</span>
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-600">Low Stock</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                <th className="px-5 py-3">Medicine</th>
                <th className="px-4 py-3">Batch</th>
                <th className="px-4 py-3">Expiry</th>
                <th className="px-4 py-3 text-right">Available</th>
                <th className="px-4 py-3 text-right">Purchase</th>
                <th className="px-4 py-3 text-right">Selling</th>
                <th className="px-5 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.batch} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-semibold text-slate-900">{r.med}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{r.batch}</td>
                  <td className="px-4 py-3 text-slate-600">{r.exp}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">{r.qty}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-500">{r.cost}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">{r.sell}</td>
                  <td className="px-5 py-3 text-right">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${r.tone}`}>
                      {r.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Alert Cards */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-sm font-bold text-white">!</span>
          <div>
            <div className="text-xs font-bold text-rose-900">Expiring Medicine Alert</div>
            <div className="mt-0.5 text-xs text-rose-800/85">
              <strong>Benadryl 150ml (Batch BN205)</strong> expires in <strong>18 days</strong>. Return to distributor or clear stock before expiry.
            </div>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-sm font-bold text-slate-900">↓</span>
          <div>
            <div className="text-xs font-bold text-amber-900">Low-Stock Reorder Notification</div>
            <div className="mt-0.5 text-xs text-amber-900/85">
              <strong>Volini Pain Gel</strong> has only <strong>2 tubes left</strong>. Tap once to generate a WhatsApp distributor order list.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Section 6: Google Review QR Card + Mockup + Growth Analytics */
export function GoogleReviewShowcase() {
  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* QR Standee Card */}
      <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm lg:col-span-4">
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-bold tracking-wider text-emerald-700 uppercase">
          Branded Counter QR
        </span>
        <div className="mt-4 h-44 w-44 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
          <MiniQr />
        </div>
        <div className="mt-4 text-sm font-bold text-slate-900">Scan &amp; Review Us on Google</div>
        <div className="mt-1 text-xs text-slate-500">Customer scans with any phone camera</div>
        <div className="mt-3 text-base tracking-widest text-amber-400">★★★★★</div>
      </div>

      {/* Customer Mobile Review Popup Mockup */}
      <div className="flex items-center justify-center lg:col-span-4">
        <PhoneFrame className="w-[240px]">
          <div className="p-4 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-base font-extrabold text-blue-600">
              G
            </div>
            <div className="mt-2.5 text-sm font-bold text-slate-900">Review Sharma Medicals</div>
            <div className="mt-0.5 text-[10px] text-slate-500">How was your experience today?</div>
            <div className="mt-3 text-2xl tracking-wide text-amber-400">★★★★★</div>
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left text-[10px] text-slate-600">
              “Genuine medicines, quick billing, and very helpful pharmacist!”
            </div>
            <div className="mt-3 rounded-xl bg-emerald-700 py-2 text-[11px] font-bold text-white">
              Post on Google →
            </div>
          </div>
        </PhoneFrame>
      </div>

      {/* Review Growth Analytics Card */}
      <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-[#0b1f2a] p-7 text-white shadow-sm lg:col-span-4">
        <div>
          <div className="text-[11px] font-semibold tracking-wider text-emerald-300 uppercase">Review Growth</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-4xl font-extrabold"><Counter end={4.9} decimals={1} /></span>
            <span className="text-amber-400">★★★★★</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">Average rating across Google Business Profile</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white/5 p-3">
              <div className="text-[10px] text-slate-400">Total Reviews</div>
              <div className="mt-0.5 text-xl font-extrabold text-white"><Counter end={284} suffix="+" /></div>
            </div>
            <div className="rounded-xl bg-white/5 p-3">
              <div className="text-[10px] text-slate-400">This Month</div>
              <div className="mt-0.5 text-xl font-extrabold text-emerald-400"><Counter end={42} prefix="+" /></div>
            </div>
          </div>
        </div>
        <div className="mt-6 flex h-20 items-end gap-2">
          {[22, 34, 46, 58, 72, 95].map((h, idx) => (
            <div key={idx} className="flex flex-1 flex-col items-center gap-1">
              <span className="w-full rounded-t bg-emerald-400/90" style={{ height: `${h}%` }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Section 7: Full Business Dashboard Preview */
export function AnalyticsDashboardMockup() {
  return (
    <BrowserChrome url="app.medsstore.in/reports">
      <div className="bg-slate-50/70 p-5 sm:p-7">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ["Daily Sales", "₹18,450", "+12.5%"],
            ["Monthly Revenue", "₹4,28,600", "+18.4%"],
            ["Total Orders", "318", "27 online"],
            ["Pending Orders", "7", "Action needed"],
            ["Inventory Value", "₹6,84,200", "1,248 SKUs"],
          ].map(([label, val, sub]) => (
            <div key={label} className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="text-[11px] font-medium text-slate-500">{label}</div>
              <div className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums sm:text-xl">{val}</div>
              <div className="mt-1 text-[10px] font-semibold text-emerald-600">{sub}</div>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-900">Sales &amp; Gross Profit Trend</div>
                <div className="text-xs text-slate-500">Last 6 months performance (INR)</div>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1.5 text-slate-700"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Revenue</span>
                <span className="inline-flex items-center gap-1.5 text-slate-700"><span className="h-2.5 w-2.5 rounded-full bg-slate-900" /> Profit</span>
              </div>
            </div>
            <div className="mt-6 grid h-44 grid-cols-6 items-end gap-4 px-2">
              {[
                ["Jul", 58, 30],
                ["Aug", 68, 36],
                ["Sep", 62, 34],
                ["Oct", 79, 44],
                ["Nov", 88, 50],
                ["Dec", 100, 58],
              ].map(([m, rev, prof]) => (
                <div key={m as string} className="flex h-full flex-col items-center justify-end gap-1.5">
                  <div className="flex h-full w-full max-w-[44px] items-end justify-center gap-1">
                    <span className="w-1/2 rounded-t-md bg-emerald-600" style={{ height: `${rev}%` }} />
                    <span className="w-1/2 rounded-t-md bg-slate-900" style={{ height: `${prof}%` }} />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">{m}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <div className="text-sm font-bold text-slate-900">Best-Selling Medicines</div>
              <div className="mt-3 space-y-2.5 text-xs">
                {[
                  ["Dolo 650 Tablet", "214 strips"],
                  ["Pan 40 Tablet", "146 strips"],
                  ["Shelcal 500", "118 strips"],
                  ["Azithral 500", "92 strips"],
                ].map(([n, q]) => (
                  <div key={n} className="flex items-center justify-between">
                    <span className="font-medium text-slate-700">{n}</span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">{q}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="text-xs font-bold text-amber-900">Low-Stock Watchlist</div>
              <div className="mt-2 space-y-1 text-xs text-amber-900/85">
                <div className="flex justify-between"><span>Volini Pain Gel</span><strong>2 left</strong></div>
                <div className="flex justify-between"><span>Digene Mint Gel</span><strong>2 left</strong></div>
                <div className="flex justify-between"><span>Benadryl 150ml</span><strong>3 left</strong></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </BrowserChrome>
  );
}
