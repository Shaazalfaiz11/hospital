"use client";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Card } from "@/components/ui";
import { dateTimeIN, inr } from "@/lib/format";
import { toast } from "@/lib/client";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

interface PaymentRow {
  id: string;
  razorpay_payment_id: string | null;
  amount_paise: number;
  status: string;
  source: string;
  period_end: string | null;
  created_at: string;
}

interface Props {
  active: boolean;
  status: string;
  plan: string;
  validUntil: string | null;
  amountPaise: number;
  periodDays: number;
  mode: "subscription" | "order";
  configured: boolean;
  websiteUrl: string;
  payments: PaymentRow[];
}

export function BillingClient(p: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [sdkReady, setSdkReady] = useState(typeof window !== "undefined" && Boolean(window.Razorpay));
  const priceLabel = inr((p.amountPaise / 100).toFixed(2));

  const startCheckout = async () => {
    if (!p.configured) {
      toast("Razorpay keys are not configured yet on the server.", "error");
      return;
    }
    if (!window.Razorpay) {
      toast("Razorpay Checkout is still loading. Please try again in a second.", "error");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/billing/checkout", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not start payment");

      const options: Record<string, unknown> = {
        key: data.keyId,
        name: data.name,
        description: data.description,
        prefill: data.prefill,
        theme: { color: "#003032" },
        ...(data.mode === "subscription"
          ? { subscription_id: data.subscriptionId }
          : { order_id: data.orderId, amount: data.amountPaise, currency: data.currency }),
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_subscription_id?: string;
          razorpay_order_id?: string;
          razorpay_signature: string;
        }) => {
          try {
            const vRes = await fetch("/api/billing/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(response),
            });
            const vData = await vRes.json();
            if (!vRes.ok) throw new Error(vData?.error?.message ?? "Payment verification failed");
            toast("Subscription activated! Online website and medicine adding are now unlocked.");
            router.refresh();
          } catch (e) {
            toast((e as Error).message, "error");
          } finally {
            setBusy(false);
          }
        },
        modal: {
          ondismiss: () => setBusy(false),
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (e) {
      toast((e as Error).message, "error");
      setBusy(false);
    }
  };

  const tone = p.active ? "green" : p.status === "PAST_DUE" ? "amber" : "red";
  const label = p.active ? "Active" : p.status === "INACTIVE" ? "Payment Pending" : p.status.replace(/_/g, " ");

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" onLoad={() => setSdkReady(true)} />

      {!p.configured ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <b>Razorpay keys missing:</b> Add <code>RAZORPAY_KEY_ID</code>, <code>RAZORPAY_KEY_SECRET</code>, and{" "}
          <code>RAZORPAY_WEBHOOK_SECRET</code> (plus optional <code>RAZORPAY_PLAN_ID</code> for auto-renew) in Render /{" "}
          <code>.env</code> to accept live payments.
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <Card title="Current Plan">
          <div className="space-y-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl font-bold text-foreground">MedStore Pro</span>
                  <Badge tone={tone}>{label}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {p.active && p.validUntil
                    ? `Active until ${dateTimeIN(p.validUntil)}`
                    : "Complete your subscription to activate your online store link and add new medicines."}
                </p>
              </div>
              <div className="text-right">
                <div className="text-3xl font-extrabold text-foreground">{priceLabel}</div>
                <div className="text-xs text-muted-foreground">
                  per {p.periodDays} days · {p.mode === "subscription" ? "auto-renew" : "Razorpay checkout"}
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className={`rounded-xl border p-4 ${p.active ? "border-emerald-200 bg-emerald-50/60" : "border-rose-200 bg-rose-50/60"}`}>
                <div className="text-sm font-semibold text-slate-900">Online QR Website</div>
                <div className="mt-1 text-xs text-slate-600">
                  {p.active ? (
                    <>
                      Live at{" "}
                      <a href={p.websiteUrl} target="_blank" rel="noreferrer" className="font-medium underline">
                        {p.websiteUrl}
                      </a>
                    </>
                  ) : (
                    "Paused — customers see an inactive notice until payment is completed."
                  )}
                </div>
              </div>
              <div className={`rounded-xl border p-4 ${p.active ? "border-emerald-200 bg-emerald-50/60" : "border-rose-200 bg-rose-50/60"}`}>
                <div className="text-sm font-semibold text-slate-900">Add New Medicines</div>
                <div className="mt-1 text-xs text-slate-600">
                  {p.active
                    ? "Unlocked — add unlimited medicines, batches, and categories."
                    : "Locked — adding new medicines is stopped until subscription is completed."}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={busy || !p.configured}
                onClick={() => void startCheckout()}
              >
                {busy
                  ? "Opening Razorpay…"
                  : p.active
                    ? `Extend Subscription (${priceLabel})`
                    : `Pay & Activate Now (${priceLabel})`}
              </button>
              {p.active ? (
                <Link href="/website" className="btn btn-lg">
                  View Website &amp; QR
                </Link>
              ) : null}
              {!sdkReady && p.configured ? <span className="text-xs text-muted-foreground">Loading Razorpay…</span> : null}
            </div>
          </div>
        </Card>

        <Card title="Included Features">
          <ul className="space-y-2.5 p-5 text-sm text-foreground">
            <li>• Live personal pharmacy website &amp; branded QR poster</li>
            <li>• Medical banner logo centered inside every QR code</li>
            <li>• Unlimited medicine catalogue &amp; category management</li>
            <li>• POS billing, GST summary &amp; Schedule H1 register</li>
            <li>• Licence &amp; registered pharmacist public verification portal</li>
            <li>• Secure Razorpay payment verification &amp; webhook sync</li>
          </ul>
        </Card>
      </div>

      <Card title="Payment History">
        {p.payments.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">No subscription payments yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Payment ID</th>
                  <th>Status</th>
                  <th>Source</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {p.payments.map((pay) => (
                  <tr key={pay.id}>
                    <td>{dateTimeIN(pay.created_at)}</td>
                    <td className="font-mono text-xs">{pay.razorpay_payment_id ?? "—"}</td>
                    <td>
                      <Badge tone={pay.status === "PAID" ? "green" : pay.status === "CREATED" ? "slate" : "amber"}>
                        {pay.status}
                      </Badge>
                    </td>
                    <td className="text-xs capitalize text-muted-foreground">{pay.source}</td>
                    <td className="num font-medium">{inr((pay.amount_paise / 100).toFixed(2))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
