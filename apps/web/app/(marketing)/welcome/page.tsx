import Link from "next/link";
import type { Metadata } from "next";
import {
  AnalyticsDashboardMockup,
  CheckIcon,
  GoogleReviewShowcase,
  HeroShowcase,
  InventoryMockup,
  MiniPreview,
  OrderWorkflowMockup,
  WebsitePreviewMockup,
} from "../mockups";
import { FaqAccordion, Reveal } from "../motion";

export const metadata: Metadata = {
  title: "MedsStore — Pharmacy Management & Digital Growth Platform for India",
  description:
    "Take your medical store online, manage inventory and expiry dates, accept digital orders, grow 5-star Google reviews, and run your entire pharmacy from one simple platform — ₹499/month.",
  openGraph: {
    title: "MedsStore — Your Pharmacy Deserves More Than Just a Shop",
    description:
      "Custom pharmacy website, online medicine ordering, batch & expiry tracking, Google review QR codes, and business analytics for Indian medical stores.",
    url: "https://medsstore.in",
    siteName: "MedsStore",
    type: "website",
  },
};

const CAPABILITIES = [
  {
    kind: "website" as const,
    title: "Custom Pharmacy Website",
    desc: "Launch your own branded online storefront with your logo, drug licence details, pharmacists, and live medicine search.",
  },
  {
    kind: "order" as const,
    title: "Online Medicine Ordering",
    desc: "Let nearby customers browse stock, add packs to cart, attach prescriptions, and place orders online or via WhatsApp.",
  },
  {
    kind: "inventory" as const,
    title: "Smart Inventory Management",
    desc: "Track every medicine by batch number, expiry date, purchase cost, MRP, low-stock threshold, and stock adjustment history.",
  },
  {
    kind: "dashboard" as const,
    title: "Digital Pharmacy Dashboard",
    desc: "Monitor daily counter sales, online orders, pending pickups, and staff activity from a single clean control panel.",
  },
  {
    kind: "review" as const,
    title: "Google Review Growth",
    desc: "Turn happy counter visitors into 5-star Google reviews using a branded QR standee and smart customer review prompt.",
  },
  {
    kind: "analytics" as const,
    title: "Business Analytics",
    desc: "Understand best-selling medicines, category margins, monthly revenue trends, and inventory valuation at a glance.",
  },
];

const WEBSITE_HIGHLIGHTS = [
  "Pharmacy logo, brand color & tagline",
  "Store name, address, timings & phone",
  "Organised medicine categories & live search",
  "Clear product listings with MRP & availability",
  "One-tap WhatsApp ordering integration",
  "Interactive store location & Google Maps link",
];

const BENEFITS = [
  {
    num: "01",
    title: "Build Your Digital Presence",
    desc: "Give your medical store a modern, trustworthy online identity customers can discover, bookmark, and share anytime.",
    pill: "Brand Trust",
    accent: "from-emerald-50 to-teal-50 border-emerald-200/70",
    badge: "bg-emerald-600 text-white",
  },
  {
    num: "02",
    title: "Simplify Daily Operations",
    desc: "Replace scattered notebooks and guesswork with fast billing, batch tracking, expiry alerts, and organised online orders.",
    pill: "Save Hours Daily",
    accent: "from-slate-50 to-sky-50 border-slate-200",
    badge: "bg-[#0b1f2a] text-white",
  },
  {
    num: "03",
    title: "Improve Customer Experience",
    desc: "Let patients verify stock before visiting, order conveniently from mobile, and connect with your pharmacists instantly.",
    pill: "Happy Patients",
    accent: "from-emerald-50/70 to-white border-emerald-200/60",
    badge: "bg-emerald-700 text-white",
  },
  {
    num: "04",
    title: "Grow Your Pharmacy Business",
    desc: "Win more local walk-ins with 5-star Google reviews, repeat online orders, and clear visibility into your highest-margin stock.",
    pill: "Higher Revenue",
    accent: "from-amber-50/60 to-white border-amber-200/70",
    badge: "bg-amber-500 text-slate-900",
  },
];

const PLAN_GROUPS = [
  {
    heading: "Website & Digital Presence",
    items: [
      "Your own pharmacy website",
      "Custom pharmacy branding",
      "Store address and contact information",
      "Medicine catalogue",
      "Mobile-friendly website",
      "WhatsApp ordering integration",
    ],
  },
  {
    heading: "Pharmacy Management",
    items: [
      "Medicine inventory management",
      "Stock tracking",
      "Batch management",
      "Expiry date monitoring",
      "Low-stock alerts",
      "Order management",
    ],
  },
  {
    heading: "Business Growth",
    items: [
      "Google Review QR code",
      "Customer review assistance",
      "Online order management",
      "Pharmacy business dashboard",
    ],
  },
  {
    heading: "Maintenance & Support",
    items: [
      "Website maintenance",
      "Regular technical updates",
      "Bug fixes",
      "Hosting and uptime monitoring",
      "Technical assistance",
      "Customer support",
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: "What is MedsStore?",
    a: "MedsStore is an all-in-one pharmacy management and digital growth SaaS platform designed specifically for Indian medical stores. It combines a branded customer website, online medicine ordering, batch & expiry inventory control, Google Review QR tools, and a business dashboard in one place.",
  },
  {
    q: "Can I create my own pharmacy website?",
    a: "Yes. Every pharmacy gets its own mobile-friendly website featuring your logo, brand color, drug licence details, registered pharmacists, opening hours, store location, and live medicine catalogue — complete with a custom shareable link and QR code.",
  },
  {
    q: "Can customers order medicines online?",
    a: "Yes. Customers can open your store link or scan your QR code, search medicine availability, add items to their cart, submit an order or prescription note, and connect with your pharmacy directly via online order alerts or WhatsApp.",
  },
  {
    q: "Can I manage medicine inventory?",
    a: "Absolutely. You can add medicines by category, track available stock in real time, monitor purchase price and selling price, view low-stock reorder alerts, and record stock adjustments with a complete audit trail.",
  },
  {
    q: "Does it support multiple medicine batches?",
    a: "Yes. MedsStore tracks separate batches for every medicine with individual batch numbers, expiry dates, purchase rates, and quantities so you can follow FEFO (First Expiry, First Out) and catch expiring stock before it causes losses.",
  },
  {
    q: "Can I generate Google review QR codes?",
    a: "Yes. Add your Google Maps / review link inside the dashboard and MedsStore automatically shows a customer review prompt and slider on your website alongside a printable QR code branded with your pharmacy logo.",
  },
  {
    q: "Is technical knowledge required?",
    a: "Not at all. MedsStore is built to be simple enough for any store owner or counter staff to use on a laptop, tablet, or mobile phone — and our support team handles hosting, updates, and technical assistance for you.",
  },
  {
    q: "How do I subscribe?",
    a: "Create your pharmacy account in under two minutes using the Get Started button, set up your store profile, and activate the MedsStore Complete Plan for ₹499/month. Billing is monthly and you can cancel anytime.",
  },
];

export default function WelcomePage() {
  return (
    <>
      {/* 1. HERO SECTION */}
      <section className="ms-grid-bg relative overflow-hidden border-b border-slate-100 bg-gradient-to-b from-emerald-50/55 via-white to-white pt-14 pb-20 sm:pt-20 sm:pb-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full bg-gradient-to-r from-emerald-200/35 via-teal-100/25 to-emerald-100/30 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-2xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Built for Modern Indian Medical Stores
            </div>

            <h1 className="mt-6 text-4xl leading-[1.08] font-extrabold tracking-tight text-[#0b1f2a] sm:text-5xl lg:text-[58px]">
              Your Pharmacy Deserves More Than Just a{" "}
              <span className="bg-gradient-to-r from-emerald-600 to-teal-600 bg-clip-text text-transparent">
                Shop.
              </span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Take your medical store online, manage inventory, accept digital orders, grow Google reviews, and manage your entire pharmacy business from one platform.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:-translate-y-0.5 hover:bg-emerald-700"
              >
                Start Free Trial
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="#features"
                className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-7 py-3.5 text-sm font-semibold text-[#0b1f2a] shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50/40"
              >
                Explore Features
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckIcon className="h-4 w-4 text-emerald-600" />
                One simple plan · ₹499/month
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckIcon className="h-4 w-4 text-emerald-600" />
                No technical skills needed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckIcon className="h-4 w-4 text-emerald-600" />
                Dedicated hosting &amp; support
              </span>
            </div>
          </div>

          <Reveal delay={100}>
            <HeroShowcase />
          </Reveal>
        </div>
      </section>

      {/* 2. EVERYTHING YOUR PHARMACY NEEDS */}
      <section id="features" className="scroll-mt-16 bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold tracking-wider text-emerald-700 uppercase">
                Platform Overview
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0b1f2a] sm:text-4xl">
                Everything Your Pharmacy Needs
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Six connected tools built to work together — so your counter, inventory, website, and customer growth stay effortlessly in sync.
              </p>
            </div>
          </Reveal>

          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((c, idx) => (
              <Reveal key={c.title} delay={idx * 60}>
                <article className="group flex h-full flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-xs transition hover:-translate-y-1 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-900/5">
                  <div className="mb-5 overflow-hidden rounded-xl transition group-hover:scale-[1.01]">
                    <MiniPreview kind={c.kind} />
                  </div>
                  <h3 className="text-lg font-bold tracking-tight text-[#0b1f2a]">{c.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{c.desc}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 3. YOUR OWN PHARMACY WEBSITE */}
      <section id="website" className="scroll-mt-16 border-y border-slate-100 bg-slate-50/70 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="mx-auto max-w-3xl text-center">
              <span className="inline-flex rounded-full bg-emerald-100/70 px-3 py-1 text-xs font-bold tracking-wider text-emerald-800 uppercase">
                Custom Storefront
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0b1f2a] sm:text-4xl">
                Your Pharmacy. Your Brand. Your Website.
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Give your medical store a clean, professional website that builds patient trust, showcases live stock, and drives WhatsApp and online orders — on desktop and mobile.
              </p>
            </div>

            <div className="mx-auto mt-8 grid max-w-4xl grid-cols-1 gap-x-8 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {WEBSITE_HIGHLIGHTS.map((item) => (
                <div key={item} className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <CheckIcon className="h-3.5 w-3.5" />
                  </span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal delay={100} className="mt-12">
            <WebsitePreviewMockup />
          </Reveal>
        </div>
      </section>

      {/* 4. ONLINE MEDICINE ORDERING */}
      <section id="ordering" className="scroll-mt-16 bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold tracking-wider text-emerald-700 uppercase">
                Seamless Ordering Flow
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0b1f2a] sm:text-4xl">
                Let Customers Order Medicines Online.
              </h2>
              <p className="mt-3 text-base text-slate-600">
                From scanning your counter QR code to picking up a packed order — every step feels fast, familiar, and effortless for patients and staff.
              </p>
            </div>
          </Reveal>

          <Reveal delay={80} className="mt-12">
            <OrderWorkflowMockup />
          </Reveal>
        </div>
      </section>

      {/* 5. SMART INVENTORY MANAGEMENT */}
      <section id="inventory" className="scroll-mt-16 border-y border-slate-100 bg-slate-50/70 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <span className="inline-flex rounded-full bg-emerald-100/70 px-3 py-1 text-xs font-bold tracking-wider text-emerald-800 uppercase">
                  Stock &amp; Batch Control
                </span>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0b1f2a] sm:text-4xl">
                  Never Lose Track of Your Medicine Stock.
                </h2>
                <p className="mt-3 text-base text-slate-600">
                  Track every strip, bottle, batch number, expiry date, purchase price, and selling price in real time — with automatic low-stock and expiring-soon alerts.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-600">
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5">Batch Tracking</span>
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5">Expiry Alerts</span>
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5">Stock Adjustments</span>
              </div>
            </div>
          </Reveal>

          <Reveal delay={80} className="mt-10">
            <InventoryMockup />
          </Reveal>
        </div>
      </section>

      {/* 6. GOOGLE REVIEW GROWTH */}
      <section id="reviews" className="scroll-mt-16 bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-bold tracking-wider text-amber-700 uppercase">
                Local Reputation
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0b1f2a] sm:text-4xl">
                Turn Happy Customers Into 5-Star Reviews.
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Place your branded QR code at the billing counter. Satisfied customers scan it, see a friendly review prompt, and leave a genuine Google review in seconds — helping nearby families find your store first.
              </p>
            </div>
          </Reveal>

          <Reveal delay={80} className="mt-12">
            <GoogleReviewShowcase />
          </Reveal>
        </div>
      </section>

      {/* 7. PHARMACY BUSINESS DASHBOARD */}
      <section id="dashboard" className="scroll-mt-16 border-y border-slate-100 bg-slate-50/70 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full bg-emerald-100/70 px-3 py-1 text-xs font-bold tracking-wider text-emerald-800 uppercase">
                Command Center
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0b1f2a] sm:text-4xl">
                Your Entire Pharmacy Business. One Dashboard.
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Know your daily sales, monthly revenue, pending orders, inventory value, best-selling medicines, and low-stock products without flipping through registers.
              </p>
            </div>
          </Reveal>

          <Reveal delay={80} className="mt-12">
            <AnalyticsDashboardMockup />
          </Reveal>
        </div>
      </section>

      {/* 8. BUILT FOR MODERN PHARMACY BUSINESSES */}
      <section id="about" className="scroll-mt-16 bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold tracking-wider text-emerald-700 uppercase">
                Why MedsStore
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0b1f2a] sm:text-4xl">
                Built for Modern Pharmacy Businesses
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Practical software designed around real Indian medical stores — fast at the counter, simple for staff, and built to grow local trust.
              </p>
            </div>
          </Reveal>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {BENEFITS.map((b, idx) => (
              <Reveal key={b.title} delay={idx * 60}>
                <div
                  className={`flex h-full flex-col justify-between rounded-3xl border bg-gradient-to-br p-6 shadow-xs transition hover:-translate-y-1 hover:shadow-md ${b.accent}`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-slate-400">{b.num}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${b.badge}`}>
                        {b.pill}
                      </span>
                    </div>
                    <h3 className="mt-5 text-lg font-bold tracking-tight text-[#0b1f2a]">{b.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{b.desc}</p>
                  </div>
                  <div className="mt-6 h-1 w-12 rounded-full bg-emerald-500/70" aria-hidden="true" />
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 9. PRICING — ONE SIMPLE COMPLETE PLAN */}
      <section
        id="pricing"
        className="scroll-mt-16 border-y border-emerald-100 bg-gradient-to-b from-emerald-50/60 via-white to-slate-50/60 py-20 sm:py-24"
      >
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <span className="inline-flex rounded-full bg-emerald-100 px-3.5 py-1 text-xs font-bold tracking-wider text-emerald-800 uppercase">
                Simple, Transparent Pricing
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0b1f2a] sm:text-4xl">
                Everything Your Pharmacy Needs. One Simple Plan.
              </h2>
              <p className="mt-3 text-base text-slate-600">
                No complicated pricing. No hidden charges. Get all essential pharmacy digital solutions with ongoing maintenance and support.
              </p>
            </div>
          </Reveal>

          <Reveal delay={80} className="mt-12">
            <div className="relative overflow-hidden rounded-[32px] border-2 border-emerald-600 bg-white shadow-[0_30px_80px_-28px_rgba(5,150,105,0.28)]">
              {/* Top Emerald Banner */}
              <div className="bg-gradient-to-r from-[#0b1f2a] via-[#064e3b] to-emerald-700 px-6 py-8 text-center text-white sm:px-10 sm:py-10">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-emerald-100">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                  All-Inclusive Subscription
                </span>
                <h3 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  MedsStore Complete Plan
                </h3>
                <div className="mt-4 flex items-baseline justify-center gap-1.5">
                  <span className="text-5xl font-extrabold tracking-tight sm:text-6xl">₹499</span>
                  <span className="text-lg font-semibold text-emerald-200">/ month</span>
                </div>
                <p className="mt-2 text-sm font-medium text-emerald-100/90">
                  Everything included in one subscription.
                </p>
              </div>

              {/* 4 Feature Groups */}
              <div className="p-6 sm:p-10">
                <div className="grid gap-8 sm:grid-cols-2">
                  {PLAN_GROUPS.map((group) => (
                    <div
                      key={group.heading}
                      className="rounded-2xl border border-slate-100 bg-slate-50/70 p-5"
                    >
                      <h4 className="text-sm font-bold tracking-tight text-[#0b1f2a]">
                        {group.heading}
                      </h4>
                      <ul className="mt-4 space-y-2.5">
                        {group.items.map((item) => (
                          <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                              <CheckIcon className="h-3.5 w-3.5" />
                            </span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                {/* Pricing CTA Footer */}
                <div className="mt-9 flex flex-col items-center border-t border-slate-100 pt-8 text-center">
                  <p className="text-sm font-semibold text-slate-700">
                    ₹499/month · Billed monthly. Cancel anytime.
                  </p>
                  <Link
                    href="/signup"
                    className="mt-4 inline-flex w-full max-w-md items-center justify-center gap-2 rounded-full bg-emerald-600 px-8 py-4 text-base font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:-translate-y-0.5 hover:bg-emerald-700"
                  >
                    Get Started – ₹499/month
                    <span aria-hidden="true">→</span>
                  </Link>
                  <p className="mt-3 text-xs font-medium text-slate-500">
                    One plan. All essential features. Continuous support.
                  </p>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 10. FAQ */}
      <section id="faq" className="scroll-mt-16 bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="text-center">
              <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold tracking-wider text-emerald-700 uppercase">
                Common Questions
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0b1f2a] sm:text-4xl">
                Frequently Asked Questions
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Everything you need to know before taking your pharmacy online with MedsStore.
              </p>
            </div>
          </Reveal>

          <Reveal delay={80} className="mt-10">
            <FaqAccordion items={FAQ_ITEMS} />
          </Reveal>
        </div>
      </section>

      {/* 11. FINAL CTA */}
      <section className="px-4 pb-20 sm:px-6 sm:pb-24 lg:px-8">
        <Reveal>
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[32px] bg-gradient-to-br from-[#0b1f2a] via-[#064e3b] to-emerald-700 px-6 py-16 text-center text-white shadow-2xl sm:px-12 sm:py-20">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -right-20 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -left-20 h-72 w-72 rounded-full bg-teal-300/15 blur-3xl"
            />

            <div className="relative mx-auto max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-emerald-100">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                Ready in Minutes
              </span>
              <h2 className="mt-5 text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
                Take Your Pharmacy Business to the Next Level.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-emerald-50/90 sm:text-lg">
                Join the digital transformation of pharmacy businesses with MedsStore.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-4 text-sm font-bold text-[#0b1f2a] shadow-lg transition hover:-translate-y-0.5 hover:bg-emerald-50"
                >
                  Get Started Today
                  <span aria-hidden="true">→</span>
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-7 py-4 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  Talk to Support
                </Link>
              </div>
              <p className="mt-5 text-xs text-emerald-100/80">
                One plan. ₹499/month. Hosting, updates, and support included.
              </p>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
