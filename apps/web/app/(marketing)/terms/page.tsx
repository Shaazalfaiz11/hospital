import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms & Conditions" };

export default function TermsPage() {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@medsstore.in";
  return (
    <article className="mx-auto max-w-3xl space-y-5 px-4 py-12 text-sm leading-relaxed text-slate-700 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Terms &amp; Conditions</h1>
      <p className="text-xs text-slate-500">Last updated: December 26, 2026</p>

      <p>
        By accessing or subscribing to MedStore (<strong>medsstore.in</strong>), you agree to be bound by these Terms &amp; Conditions.
      </p>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">1. Eligibility &amp; Pharmacy Compliance</h2>
        <p>
          MedStore is intended for licensed retail and wholesale pharmacies operating in compliance with applicable Indian drug laws and regulations. Store owners are solely responsible for maintaining valid drug licences, appointing registered pharmacists, and verifying prescriptions before dispensing Schedule H, H1, or X medicines.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">2. Subscription &amp; Payments</h2>
        <p>
          Access to the active online QR website and adding new medicines requires an active MedStore Pro subscription priced at <strong>₹499 per 30-day billing cycle</strong> (processed securely via Razorpay). If a subscription is inactive, expired, or cancelled, the public storefront link is paused and adding new medicines is temporarily disabled until renewed.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">3. Acceptable Use</h2>
        <p>
          You agree not to misuse the platform, attempt unauthorized access to other pharmacies&apos; accounts, upload malicious files, or list prohibited substances.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">4. Service Availability &amp; Liability</h2>
        <p>
          We strive for continuous uptime but do not guarantee uninterrupted availability during scheduled maintenance or third-party infrastructure outages. MedStore provides software tools only and is not responsible for clinical, dispensing, or tax filing errors made by users.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">5. Governing Law &amp; Contact</h2>
        <p>
          These terms are governed by the laws of India. For questions regarding these terms, contact{" "}
          <a href={`mailto:${email}`} className="font-semibold text-emerald-700 underline">{email}</a>.
        </p>
      </section>
    </article>
  );
}
