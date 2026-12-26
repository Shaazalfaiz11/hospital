import type { Metadata } from "next";

export const metadata: Metadata = { title: "Cancellation & Refund Policy" };

export default function RefundPolicyPage() {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@medsstore.in";
  return (
    <article className="mx-auto max-w-3xl space-y-5 px-4 py-12 text-sm leading-relaxed text-slate-700 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Cancellation &amp; Refund Policy</h1>
      <p className="text-xs text-slate-500">Last updated: December 26, 2026</p>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">1. Subscription Cancellation</h2>
        <p>
          You may cancel your <strong>₹499/month</strong> MedStore Pro subscription at any time before the next renewal date by emailing{" "}
          <a href={`mailto:${email}`} className="font-semibold text-emerald-700 underline">{email}</a>. Your store retains full access through the end of the current paid 30-day billing period.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">2. Refunds for Duplicate or Failed Payments</h2>
        <p>
          If an amount is debited twice or deducted without activating your subscription, please share your Razorpay Payment ID and registered mobile number with us within <strong>7 days</strong>. Verified duplicate or failed-activation payments are refunded in full within <strong>5–7 business days</strong> to the original payment method.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">3. Partial Period Refunds</h2>
        <p>
          Because MedStore is a digital SaaS product activated immediately upon payment, completed subscription billing cycles that have already been activated are generally non-refundable for partial unused days, except where required by law.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">4. Request a Refund</h2>
        <p>
          Contact billing support at{" "}
          <a href={`mailto:${email}`} className="font-semibold text-emerald-700 underline">{email}</a>{" "}
          with your pharmacy name, mobile number, and Razorpay Payment ID.
        </p>
      </section>
    </article>
  );
}
