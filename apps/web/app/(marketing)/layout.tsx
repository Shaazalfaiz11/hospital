import Link from "next/link";
import { IconCross } from "@/components/icons";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@medsstore.in";
  const year = new Date().getFullYear();

  return (
    <div
      className="storefront-light flex min-h-screen flex-col bg-white text-slate-900 antialiased"
      style={{ colorScheme: "light" }}
    >
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm shadow-emerald-600/20">
              <IconCross className="h-5 w-5" />
            </span>
            <span className="leading-tight">
              <span className="block text-[17px] font-extrabold tracking-tight text-[#0b1f2a]">
                MedsStore
              </span>
              <span className="block text-[10px] font-semibold tracking-wider text-emerald-700 uppercase">
                Pharmacy SaaS
              </span>
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex"
          >
            <Link href="/#features" className="transition hover:text-emerald-700">
              Features
            </Link>
            <Link href="/#website" className="transition hover:text-emerald-700">
              Storefront
            </Link>
            <Link href="/#about" className="transition hover:text-emerald-700">
              About Us
            </Link>
            <Link href="/#pricing" className="transition hover:text-emerald-700">
              Pricing
            </Link>
            <Link href="/contact" className="transition hover:text-emerald-700">
              Contact
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/login"
              className="rounded-full px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 sm:px-4"
            >
              Log in
            </Link>
            <Link
              href="/signup"
              className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 sm:px-5"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-800 bg-[#0b1f2a] text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="md:col-span-5">
              <Link href="/" className="inline-flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm">
                  <IconCross className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-lg font-extrabold tracking-tight text-white">MedsStore</div>
                  <div className="text-xs font-medium text-emerald-400">medsstore.in</div>
                </div>
              </Link>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
                Complete pharmacy management and digital growth SaaS built for Indian medical stores — custom website, online orders, batch &amp; expiry tracking, Google Reviews, and business analytics.
              </p>
              <p className="mt-4 text-xs text-slate-400">
                Support:{" "}
                <a href={`mailto:${email}`} className="font-medium text-emerald-400 hover:underline">
                  {email}
                </a>
              </p>
            </div>

            <div className="md:col-span-2">
              <h3 className="text-xs font-bold tracking-wider text-white uppercase">Product</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
                <li><Link href="/#features" className="transition hover:text-white">Features</Link></li>
                <li><Link href="/#pricing" className="transition hover:text-white">Pricing</Link></li>
                <li><Link href="/#about" className="transition hover:text-white">About Us</Link></li>
                <li><Link href="/signup" className="transition hover:text-white">Start Free Trial</Link></li>
                <li><Link href="/login" className="transition hover:text-white">Staff Login</Link></li>
              </ul>
            </div>

            <div className="md:col-span-2">
              <h3 className="text-xs font-bold tracking-wider text-white uppercase">Platform</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
                <li><Link href="/#website" className="transition hover:text-white">Pharmacy Website</Link></li>
                <li><Link href="/#ordering" className="transition hover:text-white">Online Ordering</Link></li>
                <li><Link href="/#inventory" className="transition hover:text-white">Inventory Control</Link></li>
                <li><Link href="/#reviews" className="transition hover:text-white">Google Reviews</Link></li>
                <li><Link href="/#dashboard" className="transition hover:text-white">Dashboard</Link></li>
              </ul>
            </div>

            <div className="md:col-span-3">
              <h3 className="text-xs font-bold tracking-wider text-white uppercase">Legal &amp; Support</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
                <li><Link href="/contact" className="transition hover:text-white">Contact</Link></li>
                <li><Link href="/privacy" className="transition hover:text-white">Privacy Policy</Link></li>
                <li><Link href="/terms" className="transition hover:text-white">Terms &amp; Conditions</Link></li>
                <li><Link href="/refund-policy" className="transition hover:text-white">Refund &amp; Cancellation</Link></li>
                <li><Link href="/shipping-policy" className="transition hover:text-white">Delivery Policy</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-12 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row">
            <p>© {year} MedsStore (medsstore.in). All rights reserved.</p>
            <p>Built with care for licensed pharmacies across India.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
