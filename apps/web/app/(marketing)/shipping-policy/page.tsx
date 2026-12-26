import type { Metadata } from "next";

export const metadata: Metadata = { title: "Shipping & Delivery Policy" };

export default function ShippingPolicyPage() {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@medsstore.in";
  return (
    <article className="mx-auto max-w-3xl space-y-5 px-4 py-12 text-sm leading-relaxed text-slate-700 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Shipping &amp; Delivery Policy</h1>
      <p className="text-xs text-slate-500">Last updated: December 26, 2026</p>

      <p>
        MedStore (<strong>medsstore.in</strong>) sells digital cloud software subscriptions (SaaS). <strong>No physical goods are shipped</strong> for MedStore platform subscriptions.
      </p>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">Instant Digital Activation</h2>
        <p>
          Once your Razorpay subscription payment (₹499 / 30 days) is confirmed, your pharmacy&apos;s features — including your live online QR website and adding new medicines — are activated <strong>instantly</strong> (typically within seconds).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">Activation Delay Support</h2>
        <p>
          If your payment succeeds but your plan status does not update within 10 minutes, please email your Razorpay Payment ID and registered mobile number to{" "}
          <a href={`mailto:${email}`} className="font-semibold text-emerald-700 underline">{email}</a>.
        </p>
      </section>
    </article>
  );
}
