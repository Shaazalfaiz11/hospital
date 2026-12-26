import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@medsstore.in";
  return (
    <article className="mx-auto max-w-3xl space-y-5 px-4 py-12 text-sm leading-relaxed text-slate-700 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Privacy Policy</h1>
      <p className="text-xs text-slate-500">Last updated: December 26, 2026</p>

      <p>
        MedStore (<strong>medsstore.in</strong>) provides cloud-based pharmacy billing, inventory, compliance, and online storefront software for licensed medical stores in India. We respect your privacy and protect all personal and business information entrusted to us.
      </p>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">1. Information We Collect</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Account &amp; Pharmacy Information:</strong> pharmacy name, owner name, mobile number, email, store address, GSTIN, drug licence details, and registered pharmacist details.</li>
          <li><strong>Operational Data:</strong> medicines catalogue, batch numbers, expiry dates, purchase bills, sales invoices, and Schedule H1 register entries stored strictly inside your isolated tenant workspace.</li>
          <li><strong>Uploaded Files:</strong> store logos, pharmacist photographs, drug licence documents, and prescription/bill scans stored securely in encrypted cloud object storage (Cloudflare R2).</li>
          <li><strong>Payment Details:</strong> subscription payments are processed securely by <strong>Razorpay</strong>. MedStore never stores your card number, CVV, UPI PIN, or bank credentials.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">2. How We Use Information</h2>
        <p>
          We use collected information solely to operate your pharmacy dashboard, display your public drug licence and medicine availability on your unique QR website, verify Razorpay subscriptions, generate statutory reports (GST &amp; Schedule H1), and provide customer support.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">3. Data Isolation &amp; Security</h2>
        <p>
          Each pharmacy&apos;s data is isolated using PostgreSQL Row-Level Security (RLS). Passwords and staff PINs are hashed, sessions use HttpOnly Secure cookies, and all network traffic is encrypted via HTTPS/TLS.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">4. Data Sharing</h2>
        <p>
          We do not sell or rent your data to third parties. Data is shared only with essential infrastructure providers required to deliver the service (database hosting, Cloudflare R2 storage, Razorpay payment processing, and optional AI bill scanning when initiated by the user).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">5. Contact &amp; Data Requests</h2>
        <p>
          For data access, correction, or account deletion requests, email us at{" "}
          <a href={`mailto:${email}`} className="font-semibold text-emerald-700 underline">{email}</a>.
        </p>
      </section>
    </article>
  );
}
