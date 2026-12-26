import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "MedStore — Pharmacy Billing, Stock & QR Website Platform",
  description: "Complete cloud software for Indian medical stores: POS billing, GST summary, Schedule H1 register, expiry tracking, AI bill scanning, and your own branded QR website.",
};

const FEATURES = [
  {
    title: "Fast POS Billing & Returns",
    desc: "FEFO batch selection, loose tablet billing, discounts with owner PIN override, and 80mm / A5 printable GST invoices.",
  },
  {
    title: "Personal Website & Branded QR",
    desc: "Every pharmacy gets its own public website showing drug licence details, registered pharmacists, live stock, and Google Reviews.",
  },
  {
    title: "Stock, Expiry & AI Bill Scan",
    desc: "Track 30/60/90-day expiry alerts, stock write-offs, distributor orders, and upload photo/PDF/Excel purchase bills.",
  },
  {
    title: "Schedule H1 & GST Ready",
    desc: "Automatic immutable Schedule H1 register and monthly GST output vs input summaries ready for your CA.",
  },
  {
    title: "Online Orders & WhatsApp",
    desc: "Customers can check medicine availability, add items to cart, upload prescriptions, and message your store directly.",
  },
  {
    title: "Multi-Branch & Isolated Data",
    desc: "Strict tenant-level database isolation (PostgreSQL RLS), staff role permissions, and encrypted cloud file storage.",
  },
];

export default function WelcomePage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#003032] via-[#044749] to-[#067a3e] py-20 text-white sm:py-24">
        <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#c9f15a]/10 blur-3xl" />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-emerald-50">
                <span className="h-2 w-2 rounded-full bg-[#c9f15a]" />
                Built for Indian Medical Stores
              </div>
              <h1 className="mt-5 text-4xl leading-tight font-extrabold tracking-tight sm:text-5xl">
                Run your entire pharmacy &amp; online QR store from one simple platform
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-emerald-50/90 sm:text-lg">
                MedStore gives licensed retail pharmacies fast POS billing, batch &amp; expiry control, GST &amp; Schedule H1 compliance, and a live customer-facing website with your own QR code.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/signup"
                  className="rounded-full bg-[#c9f15a] px-6 py-3 text-sm font-bold text-[#003032] shadow-md transition hover:bg-[#b8e249]"
                >
                  Create Your Pharmacy →
                </Link>
                <Link
                  href="/login"
                  className="rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  Staff Login
                </Link>
              </div>
              <p className="mt-5 text-xs text-emerald-100/80">
                Transparent pricing: <strong className="text-white">₹499/month</strong> per pharmacy · Cancel anytime · Powered by Razorpay
              </p>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-white/20 bg-white p-7 text-slate-900 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <div className="text-xs font-bold tracking-wider text-emerald-700 uppercase">MedStore Pro</div>
                    <div className="mt-0.5 text-2xl font-extrabold text-slate-900">All-in-One Pharmacy Plan</div>
                  </div>
                  <div className="text-right">
                    <div className="text-3xl font-extrabold text-[#003032]">₹499</div>
                    <div className="text-xs text-slate-500">per month</div>
                  </div>
                </div>
                <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                  <li>✓ Unlimited POS bills, returns &amp; GST invoices</li>
                  <li>✓ Branded QR code with medical logo &amp; live website</li>
                  <li>✓ Drug licence &amp; registered pharmacist display</li>
                  <li>✓ Batch, expiry alerts &amp; distributor orders</li>
                  <li>✓ Schedule H1 digital register &amp; P&amp;L reports</li>
                  <li>✓ Google Review popup &amp; slide integration</li>
                </ul>
                <Link
                  href="/signup"
                  className="mt-6 flex w-full items-center justify-center rounded-xl bg-[#003032] py-3 text-sm font-bold text-[#c9f15a] transition hover:bg-[#004447]"
                >
                  Start Now — ₹499/month
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold tracking-wider text-emerald-700 uppercase">Everything You Need</span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
              Designed for daily counter speed &amp; compliance
            </h2>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:shadow-md">
                <h3 className="text-lg font-bold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-t border-slate-200 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
          <span className="text-xs font-bold tracking-wider text-emerald-700 uppercase">Simple Pricing</span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">One clear plan, zero hidden fees</h2>
          <p className="mt-3 text-sm text-slate-600 sm:text-base">
            Activate your subscription instantly online via UPI, Debit/Credit Card, Netbanking, or Wallets using Razorpay.
          </p>
          <div className="mx-auto mt-8 max-w-md rounded-3xl border-2 border-[#003032] bg-slate-50 p-8 shadow-sm">
            <div className="text-sm font-bold text-emerald-700 uppercase">Monthly Subscription</div>
            <div className="mt-2 text-5xl font-extrabold text-slate-900">
              ₹499<span className="text-lg font-semibold text-slate-500"> / 30 days</span>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Unlocks your live online QR website, adding new medicines, inventory tracking, billing, and compliance tools immediately upon payment confirmation.
            </p>
            <Link
              href="/signup"
              className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-[#003032] py-3 text-sm font-bold text-[#c9f15a] transition hover:bg-[#004447]"
            >
              Get Started Today
            </Link>
            <p className="mt-3 text-xs text-slate-500">
              By subscribing, you agree to our{" "}
              <Link href="/terms" className="underline">Terms</Link>,{" "}
              <Link href="/privacy" className="underline">Privacy Policy</Link>, and{" "}
              <Link href="/refund-policy" className="underline">Refund Policy</Link>.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
