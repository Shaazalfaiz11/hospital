import { isSubscriptionActive, razorpayConfig, razorpayConfigured, siteUrl } from "@medstore/core";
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
        subscription_valid_until: string | null;
        razorpay_subscription_id: string | null;
        payments: {
          id: string;
          razorpay_payment_id: string | null;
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
            'subscription_valid_until', t.subscription_valid_until,
            'razorpay_subscription_id', t.razorpay_subscription_id,
            'payments', coalesce((
              SELECT json_agg(p ORDER BY p.created_at DESC) FROM (
                SELECT id, razorpay_payment_id, amount_paise, status, source, period_end, created_at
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
        sub="Manage your Razorpay subscription to keep your online QR website live and medicine catalogue unlocked."
      />
      <BillingClient
        active={active}
        status={data.subscription_status}
        plan={data.plan}
        validUntil={data.subscription_valid_until}
        amountPaise={cfg.amountPaise}
        periodDays={cfg.periodDays}
        mode={cfg.planId ? "subscription" : "order"}
        configured={razorpayConfigured()}
        websiteUrl={siteUrl(ctx.tenantSlug, "/")}
        payments={data.payments}
      />
    </div>
  );
}
