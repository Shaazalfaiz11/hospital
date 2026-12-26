import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Contact Us" };

export default function ContactPage() {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@medsstore.in";
  const phone = process.env.NEXT_PUBLIC_SUPPORT_PHONE || "";
  const address = process.env.NEXT_PUBLIC_BUSINESS_ADDRESS || "Lucknow, Uttar Pradesh, India";

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Contact Us</h1>
      <p className="mt-2 text-sm text-slate-600">
        Need help setting up your pharmacy account, QR website, or Razorpay subscription? Reach out to our team.
      </p>

      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">Email Support</h2>
          <p className="mt-2 text-sm text-slate-600">For billing, refunds, technical help, and onboarding:</p>
          <a href={`mailto:${email}`} className="mt-2 inline-block text-sm font-semibold text-emerald-700 hover:underline">
            {email}
          </a>
          <p className="mt-2 text-xs text-slate-500">Typical response time: within 24 business hours</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">Business Details</h2>
          <p className="mt-2 text-sm text-slate-600">
            <strong>Platform:</strong> MedStore (medsstore.in)
          </p>
          <p className="mt-1 text-sm text-slate-600">
            <strong>Location:</strong> {address}
          </p>
          {phone ? (
            <p className="mt-1 text-sm text-slate-600">
              <strong>Phone:</strong>{" "}
              <a href={`tel:${phone}`} className="font-semibold text-emerald-700 hover:underline">
                {phone}
              </a>
            </p>
          ) : null}
          <p className="mt-1 text-xs text-slate-500">Support hours: Mon–Sat, 10:00 AM – 7:00 PM IST</p>
        </div>
      </div>

      <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-950">
        Looking to manage your pharmacy?{" "}
        <Link href="/login" className="font-bold underline">Log in</Link> or{" "}
        <Link href="/signup" className="font-bold underline">create your store</Link>.
      </div>
    </div>
  );
}
