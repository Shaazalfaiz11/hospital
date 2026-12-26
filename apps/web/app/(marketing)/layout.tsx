import Link from "next/link";
import { IconCross } from "@/components/icons";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@medsstore.in";
  const year = new Date().getFullYear();

  return (
    <div className="storefront-light flex min-h-screen flex-col bg-slate-50 text-slate-900 antialiased" style={{ colorScheme: "light" }}>
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#003032] text-[#c9f15a] shadow-sm">
              <IconCross className="h-5 w-5" />
            </span>
            <span className="leading-tight">
              <span className="block text-base font-extrabold tracking-tight text-slate-900">MedStore</span>
              <span className="block text-[10px] font-semibold tracking-wider text-emerald-700 uppercase">Pharmacy SaaS</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <Link href="/#features" className="transition hover:text-slate-900">
              Features
            </Link>
            <Link href="/#pricing" className="transition hover:text-slate-900">
              Pricing
            </Link>
            <Link href="/contact" className="transition hover:text-slate-900">
              Contact
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-full px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="rounded-full bg-[#003032] px-4 py-2 text-sm font-semibold text-[#c9f15a] shadow-sm transition hover:bg-[#004447]"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-slate-900 text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <IconCross className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-lg font-bold text-white">MedStore</div>
                  <div className="text-xs text-emerald-400">medsstore.in</div>
                </div>
              </div>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-400">
                Cloud pharmacy management software for Indian medical stores — POS billing, GST reports, Schedule H1 compliance, live stock, and branded QR websites.
              </p>
              <p className="mt-3 text-xs text-slate-400">
                Support:{" "}
                <a href={`mailto:${email}`} className="text-emerald-400 hover:underline">
                  {email}
                </a>
              </p>
            </div>

            <div className="md:col-span-3">
              <h3 className="text-sm font-bold text-white">Product</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-400">
                <li><Link href="/#features" className="hover:text-white">Features</Link></li>
                <li><Link href="/#pricing" className="hover:text-white">Pricing (₹499/mo)</Link></li>
                <li><Link href="/signup" className="hover:text-white">Create pharmacy account</Link></li>
                <li><Link href="/login" className="hover:text-white">Staff login</Link></li>
              </ul>
            </div>

            <div className="md:col-span-4">
              <h3 className="text-sm font-bold text-white">Policies &amp; Support</h3>
              <ul className="mt-3 grid grid-cols-1 gap-2 text-sm text-slate-400 sm:grid-cols-2">
                <li><Link href="/contact" className="hover:text-white">Contact Us</Link></li>
                <li><Link href="/privacy" className="hover:text-white">Privacy Policy</Link></li>
                <li><Link href="/terms" className="hover:text-white">Terms &amp; Conditions</Link></li>
                <li><Link href="/refund-policy" className="hover:text-white">Refund &amp; Cancellation</Link></li>
                <li><Link href="/shipping-policy" className="hover:text-white">Delivery Policy</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-slate-800 pt-6 text-xs text-slate-500 sm:flex-row">
            <p>© {year} MedStore (medsstore.in). All rights reserved.</p>
            <p>Payments securely processed by Razorpay.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
