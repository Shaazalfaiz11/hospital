import { SUBSCRIPTION_PLANS, TRIAL_DAYS, isSubscriptionActive, razorpayConfig, razorpayConfigured, siteUrl } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/session";
import { BillingClient } from "./BillingClient";

export const metadata = { title: "Billing & Subscription" };

export default async function BillingPage() {
  const ctx = await requireStaff("settings.manage");
  const cfg = razorpayConfig();
  const data = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        subscription_status: string;
        plan: string;
        trial_started_at: string | null;
        subscription_valid_until: string | null;
        razorpay_subscription_id: string | null;
        payments: {
          id: string;
          razorpay_payment_id: string | null;
          plan_code: string | null;
          amount_paise: number;
          status: string;
          source: string;
          period_end: string | null;
          created_at: string;
        }[];
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'subscription_status', t.subscription_status,
            'plan', t.plan,
            'trial_started_at', t.trial_started_at,
            'subscription_valid_until', t.subscription_valid_until,
            'razorpay_subscription_id', t.razorpay_subscription_id,
            'payments', coalesce((
              SELECT json_agg(p ORDER BY p.created_at DESC) FROM (
                SELECT id, razorpay_payment_id, plan_code, amount_paise, status, source, period_end, created_at
                FROM subscription_payments
                WHERE tenant_id = ${ctx.tenantId}
                ORDER BY created_at DESC LIMIT 20
              ) p
            ), '[]'::json)
          ) AS payload
          FROM tenants t WHERE t.id = ${ctx.tenantId}`,
    );
    return r!.payload;
  });

  const active = isSubscriptionActive(data.subscription_status, data.subscription_valid_until);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Billing & Subscription"
        sub="Start your 3-day free trial or subscribe to keep your online QR website live and medicine catalogue unlocked."
      />
      <BillingClient
        active={active}
        status={data.subscription_status}
        plan={data.plan}
        trialAvailable={!data.trial_started_at && !active}
        trialDays={cfg.trialDays || TRIAL_DAYS}
        validUntil={data.subscription_valid_until}
        plans={[
          {
            code: "monthly",
            name: SUBSCRIPTION_PLANS.monthly.name,
            amountPaise: cfg.amountPaise,
            periodDays: cfg.periodDays,
            periodLabel: "month",
            autoRenew: Boolean(cfg.planIds.monthly),
          },
          {
            code: "starter_6m",
            name: SUBSCRIPTION_PLANS.starter_6m.name,
            amountPaise: SUBSCRIPTION_PLANS.starter_6m.amountPaise,
            periodDays: SUBSCRIPTION_PLANS.starter_6m.periodDays,
            periodLabel: "6 months",
            savingsLabel: SUBSCRIPTION_PLANS.starter_6m.savingsLabel,
            autoRenew: Boolean(cfg.planIds.starter_6m),
          },
        ]}
        configured={razorpayConfigured()}
        websiteUrl={siteUrl(ctx.tenantSlug, "/")}
        payments={data.payments}
      />
    </div>
  );
}
