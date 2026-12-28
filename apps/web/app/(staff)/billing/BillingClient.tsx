"use client";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PlanCode } from "@medstore/contracts";
import { Badge, Card } from "@/components/ui";
import { dateTimeIN, inr } from "@/lib/format";
import { toast } from "@/lib/client";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

interface PlanOption {
  code: PlanCode;
  name: string;
  amountPaise: number;
  periodDays: number;
  periodLabel: string;
  savingsLabel?: string;
  autoRenew: boolean;
}

interface PaymentRow {
  id: string;
  razorpay_payment_id: string | null;
  plan_code: string | null;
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
  trialAvailable: boolean;
  trialDays: number;
  validUntil: string | null;
  plans: PlanOption[];
  configured: boolean;
  websiteUrl: string;
  payments: PaymentRow[];
}

function planLabel(code: string | null, source: string): string {
  if (code === "trial" || source === "trial") return "3-Day Free Trial";
  if (code === "starter_6m") return "Starter (6 Months)";
  if (code === "monthly") return "Monthly";
  return "Monthly";
}

export function BillingClient(p: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [sdkReady, setSdkReady] = useState(typeof window !== "undefined" && Boolean(window.Razorpay));

  const startTrial = async () => {
    setBusy("trial");
    try {
      const res = await fetch("/api/billing/trial", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message ?? "Could not start free trial");
      toast(`Your ${data.trialDays}-day free trial is active!`);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(null);
    }
  };

  const startCheckout = async (planCode: PlanCode) => {
    if (!p.configured) {
      toast("Razorpay keys are not configured yet on the server.", "error");
      return;
    }
    if (!window.Razorpay) {
      toast("Razorpay Checkout is still loading. Please try again in a second.", "error");
      return;
    }
    setBusy(planCode);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planCode }),
      });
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
              body: JSON.stringify({ ...response, planCode }),
            });
            const vData = await vRes.json();
            if (!vRes.ok) throw new Error(vData?.error?.message ?? "Payment verification failed");
            toast(
              vData.trial
                ? `AutoPay trial setup complete! Free for ${p.trialDays} days — first charge happens automatically after the trial.`
                : "Subscription activated! Online website and medicine adding are now unlocked.",
            );
            router.refresh();
          } catch (e) {
            toast((e as Error).message, "error");
          } finally {
            setBusy(null);
          }
        },
        modal: {
          ondismiss: () => setBusy(null),
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (e) {
      toast((e as Error).message, "error");
      setBusy(null);
    }
  };

  const tone = p.active ? (p.plan === "TRIAL" ? "amber" : "green") : p.status === "PAST_DUE" ? "amber" : "red";
  const label = p.active
    ? p.plan === "TRIAL"
      ? `${p.trialDays}-Day Free Trial`
      : p.plan === "STARTER_6M"
        ? "Starter 6-Month Active"
        : "Monthly Active"
    : p.status === "INACTIVE"
      ? "Payment Pending"
      : p.status.replace(/_/g, " ");

  const hasAutoRenew = p.plans.some((pl) => pl.autoRenew);

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" onLoad={() => setSdkReady(true)} />

      {!p.configured ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <b>Razorpay keys missing:</b> Add <code>RAZORPAY_KEY_ID</code>, <code>RAZORPAY_KEY_SECRET</code>, and{" "}
          <code>RAZORPAY_WEBHOOK_SECRET</code> (plus optional <code>RAZORPAY_PLAN_ID_MONTHLY</code> &amp;{" "}
          <code>RAZORPAY_PLAN_ID_6M</code> for auto-renew) in Render / <code>.env</code> to accept live payments.
        </div>
      ) : null}

      {/* Current status card */}
      <Card title="Current Status">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-xl font-bold text-foreground">MedsStore Subscription</span>
              <Badge tone={tone}>{label}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {p.active && p.validUntil
                ? `Valid until ${dateTimeIN(p.validUntil)}`
                : hasAutoRenew
                  ? `Complete Razorpay AutoPay setup on a plan below to start your ${p.trialDays}-day free trial. Money is deducted only after ${p.trialDays} days.`
                  : `Start your ${p.trialDays}-day free trial or choose a plan below to keep your online store live.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {p.trialAvailable ? (
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={busy !== null}
                onClick={() => void (hasAutoRenew ? startCheckout("monthly") : startTrial())}
              >
                {busy === "trial" || (hasAutoRenew && busy === "monthly")
                  ? hasAutoRenew
                    ? "Opening Razorpay…"
                    : "Activating trial…"
                  : hasAutoRenew
                    ? `Setup ${p.trialDays}-Day Trial (AutoPay)`
                    : `Start ${p.trialDays}-Day Free Trial`}
              </button>
            ) : null}
            {p.active ? (
              <Link href="/website" className="btn btn-lg">
                View Website &amp; QR
              </Link>
            ) : null}
          </div>
        </div>
      </Card>

      {/* Two Subscription Plan Cards */}
      <div className="grid gap-5 md:grid-cols-2">
        {p.plans.map((pl) => {
          const isStarter = pl.code === "starter_6m";
          const priceLabel = inr((pl.amountPaise / 100).toFixed(0));
          return (
            <div
              key={pl.code}
              className={`relative flex flex-col justify-between rounded-2xl border p-6 shadow-xs ${
                isStarter ? "border-emerald-600 bg-emerald-50/40" : "border-border bg-card"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-foreground">{pl.name}</h3>
                  {pl.savingsLabel ? (
                    <Badge tone="green">{pl.savingsLabel}</Badge>
                  ) : (
                    <Badge tone="slate">{p.trialAvailable ? `${p.trialDays}-day trial first` : "Flexible"}</Badge>
                  )}
                </div>

                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold text-foreground">{priceLabel}</span>
                  <span className="text-sm text-muted-foreground">/ {pl.periodLabel}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {pl.periodDays} days validity · {pl.autoRenew ? "Auto-renew via Razorpay Subscriptions" : "Pay securely via Razorpay"}
                  {pl.autoRenew && p.trialAvailable ? ` · ${p.trialDays}-day free trial before first charge` : ""}
                </p>

                <ul className="mt-5 space-y-2 text-sm text-foreground">
                  <li>✓ Live pharmacy website &amp; branded QR code</li>
                  <li>✓ 240 built-in medicines with Present / Hidden toggle</li>
                  <li>✓ Unlimited custom medicines, batches &amp; expiry tracking</li>
                  <li>✓ POS billing, GST summary &amp; Schedule H1 register</li>
                  <li>✓ Google Review QR popup &amp; online ordering</li>
                </ul>
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  className={`btn w-full btn-lg ${isStarter ? "btn-primary" : ""}`}
                  disabled={busy !== null || !p.configured}
                  onClick={() => void startCheckout(pl.code)}
                >
                  {busy === pl.code
                    ? "Opening Razorpay…"
                    : p.active
                      ? `Extend with ${pl.name} (${priceLabel})`
                      : pl.autoRenew && p.trialAvailable
                        ? `Start ${p.trialDays}-Day Free Trial → ${priceLabel}/${pl.periodLabel}`
                        : `Choose ${pl.name} — ${priceLabel}`}
                </button>
                {!sdkReady && p.configured ? (
                  <p className="mt-2 text-center text-xs text-muted-foreground">Loading Razorpay…</p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {/* Store status indicators */}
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
              "Paused — customers see an inactive notice until trial or subscription is active."
            )}
          </div>
        </div>
        <div className={`rounded-xl border p-4 ${p.active ? "border-emerald-200 bg-emerald-50/60" : "border-rose-200 bg-rose-50/60"}`}>
          <div className="text-sm font-semibold text-slate-900">Add New Medicines</div>
          <div className="mt-1 text-xs text-slate-600">
            {p.active
              ? "Unlocked — add unlimited medicines, batches, and toggle built-in catalog items."
              : "Locked — adding new medicines resumes once trial or subscription is active."}
          </div>
        </div>
      </div>

      <Card title="Payment & Trial History">
        {p.payments.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">No subscription payments or trials yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Plan</th>
                  <th>Payment ID</th>
                  <th>Status</th>
                  <th>Valid Until</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {p.payments.map((pay) => (
                  <tr key={pay.id}>
                    <td>{dateTimeIN(pay.created_at)}</td>
                    <td className="font-medium">{planLabel(pay.plan_code, pay.source)}</td>
                    <td className="font-mono text-xs">{pay.razorpay_payment_id ?? "—"}</td>
                    <td>
                      <Badge tone={pay.status === "PAID" || pay.status === "TRIAL" || pay.status === "AUTHENTICATED" ? "green" : pay.status === "CREATED" ? "slate" : "amber"}>
                        {pay.status}
                      </Badge>
                    </td>
                    <td className="text-xs text-muted-foreground">{pay.period_end ? dateTimeIN(pay.period_end) : "—"}</td>
                    <td className="num font-medium">{pay.amount_paise === 0 ? "Free" : inr((pay.amount_paise / 100).toFixed(2))}</td>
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
