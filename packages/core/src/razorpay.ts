import { createHmac, timingSafeEqual } from "node:crypto";
import type { PlanCode } from "@medstore/contracts";
import { one, s, sql, type Tx } from "@medstore/db";
import { AppError, assert, audit, uuidv7, type Ctx } from "./common";

export const TRIAL_DAYS = 3;

export interface SubscriptionPlanDef {
  code: PlanCode;
  name: string;
  amountPaise: number;
  periodDays: number;
  periodLabel: string;
  savingsLabel?: string;
  totalCount: number;
}

export const SUBSCRIPTION_PLANS: Record<PlanCode, SubscriptionPlanDef> = {
  monthly: {
    code: "monthly",
    name: "Monthly Plan",
    amountPaise: 50000, // ₹500 / month
    periodDays: 30,
    periodLabel: "1 month",
    totalCount: 120,
  },
  starter_6m: {
    code: "starter_6m",
    name: "Starter 6-Month Plan",
    amountPaise: 250000, // ₹2,500 / 6 months (save ₹500 vs ₹3,000)
    periodDays: 180,
    periodLabel: "6 months",
    savingsLabel: "Save ₹500",
    totalCount: 20,
  },
};

export function resolvePlan(code?: string | null): SubscriptionPlanDef {
  if (code === "starter_6m") return SUBSCRIPTION_PLANS.starter_6m;
  return SUBSCRIPTION_PLANS.monthly;
}

/** Subscription gate toggle. Defaults to ON (true) so customer sites stay hidden until 3-day AutoPay trial or recurring plan is active. Set SUBSCRIPTION_GATE_ENABLED=false to override. */
export function subscriptionGateEnabled(): boolean {
  return process.env.SUBSCRIPTION_GATE_ENABLED !== "false";
}

export function isSubscriptionActive(status: string | null | undefined, validUntil?: string | Date | null): boolean {
  if (status !== "ACTIVE") return false;
  if (validUntil && new Date(validUntil).getTime() < Date.now()) return false;
  return true;
}

export function razorpayConfig() {
  const monthlyPlanId = process.env.RAZORPAY_PLAN_ID_MONTHLY?.trim() || process.env.RAZORPAY_PLAN_ID?.trim() || "";
  const sixMonthPlanId = process.env.RAZORPAY_PLAN_ID_6M?.trim() || "";
  return {
    keyId: process.env.RAZORPAY_KEY_ID?.trim() || "",
    keySecret: process.env.RAZORPAY_KEY_SECRET?.trim() || "",
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "",
    planId: monthlyPlanId,
    planIds: {
      monthly: monthlyPlanId,
      starter_6m: sixMonthPlanId,
    } satisfies Record<PlanCode, string>,
    amountPaise: Math.max(100, Number(process.env.SUBSCRIPTION_AMOUNT_PAISE) || SUBSCRIPTION_PLANS.monthly.amountPaise),
    periodDays: Math.max(1, Number(process.env.SUBSCRIPTION_PERIOD_DAYS) || SUBSCRIPTION_PLANS.monthly.periodDays),
    trialDays: Math.max(0, Number(process.env.SUBSCRIPTION_TRIAL_DAYS) || TRIAL_DAYS),
    currency: "INR" as const,
  };
}

export const razorpayConfigured = () => {
  const c = razorpayConfig();
  return Boolean(c.keyId && c.keySecret);
};

function safeHexEqual(a: string, b: string) {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

async function rzpPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const cfg = razorpayConfig();
  assert(
    cfg.keyId && cfg.keySecret,
    "INVALID_STATE",
    "Razorpay is not configured on the server yet (add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET).",
    503,
  );
  const auth = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64");
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: { description?: string } } & T;
  if (!res.ok) {
    throw new AppError("INVALID_STATE", data.error?.description ?? `Razorpay error (${res.status})`, 502);
  }
  return data;
}

/** One-time 3-day free trial per pharmacy (only used when auto-debit Razorpay Plans aren't configured). */
export async function startFreeTrial(tx: Tx, ctx: Ctx) {
  const cfg = razorpayConfig();
  assert(
    !cfg.planIds.monthly,
    "INVALID_STATE",
    "Complete Razorpay AutoPay trial setup from the Monthly or Starter plan card to start your 3-day free trial.",
    400,
  );
  const days = cfg.trialDays || TRIAL_DAYS;
  const tenant = await one<{
    trial_started_at: string | Date | null;
    subscription_status: string;
    subscription_valid_until: string | Date | null;
  }>(
    tx,
    sql`SELECT trial_started_at, subscription_status, subscription_valid_until
        FROM tenants WHERE id = ${ctx.tenantId} FOR UPDATE`,
  );
  assert(tenant, "NOT_FOUND", "Pharmacy not found", 404);
  assert(
    !tenant.trial_started_at,
    "CONFLICT",
    `Your ${days}-day free trial has already been used. Choose a subscription plan to continue.`,
    409,
  );
  assert(
    !isSubscriptionActive(tenant.subscription_status, tenant.subscription_valid_until),
    "CONFLICT",
    "Your pharmacy already has an active subscription.",
    409,
  );

  const validUntil = new Date(Date.now() + days * 86_400_000);
  await tx.execute(
    sql`UPDATE tenants
        SET subscription_status = 'ACTIVE',
            plan = 'TRIAL',
            trial_started_at = now(),
            subscription_valid_until = ${validUntil.toISOString()},
            subscription_updated_at = now()
        WHERE id = ${ctx.tenantId}`,
  );
  await tx.insert(s.subscriptionPayments).values({
    id: uuidv7(),
    tenantId: ctx.tenantId,
    provider: "trial",
    amountPaise: 0,
    currency: "INR",
    status: "TRIAL",
    planCode: "trial",
    source: "trial",
    periodEnd: validUntil,
  });
  await audit(tx, ctx, "billing.trial_started", "tenant", ctx.tenantId, null, {
    trialDays: days,
    validUntil: validUntil.toISOString(),
  });
  return { validUntil: validUntil.toISOString(), trialDays: days };
}

export async function createSubscriptionCheckout(
  tx: Tx,
  ctx: Ctx,
  info: { tenantName: string; ownerName?: string; contact?: string | null; planCode?: PlanCode },
) {
  const cfg = razorpayConfig();
  assert(
    cfg.keyId && cfg.keySecret,
    "INVALID_STATE",
    "Razorpay keys are missing. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Render / .env.",
    503,
  );

  const plan = resolvePlan(info.planCode);
  const amountPaise =
    plan.code === "monthly" && process.env.SUBSCRIPTION_AMOUNT_PAISE
      ? cfg.amountPaise
      : plan.amountPaise;
  const periodDays =
    plan.code === "monthly" && process.env.SUBSCRIPTION_PERIOD_DAYS
      ? cfg.periodDays
      : plan.periodDays;
  const planId = cfg.planIds[plan.code];

  const notes = {
    tenant_id: ctx.tenantId,
    pharmacy: info.tenantName.slice(0, 80),
    plan_code: plan.code,
  };

  if (planId) {
    const tenant = await one<{ trial_started_at: string | Date | null }>(
      tx,
      sql`SELECT trial_started_at FROM tenants WHERE id = ${ctx.tenantId}`,
    );
    const applyTrial = !tenant?.trial_started_at && cfg.trialDays > 0;
    const payload: Record<string, unknown> = {
      plan_id: planId,
      total_count: plan.totalCount,
      quantity: 1,
      customer_notify: 1,
      notes: { ...notes, trial_days: applyTrial ? String(cfg.trialDays) : "0" },
    };
    if (applyTrial) {
      payload.start_at = Math.floor(Date.now() / 1000) + cfg.trialDays * 86_400;
    }

    const sub = await rzpPost<{ id: string; status: string }>("/subscriptions", payload);
    await tx.execute(
      sql`UPDATE tenants
          SET razorpay_subscription_id = ${sub.id}, subscription_updated_at = now()
          WHERE id = ${ctx.tenantId}`,
    );
    await tx.insert(s.subscriptionPayments).values({
      id: uuidv7(),
      tenantId: ctx.tenantId,
      razorpaySubscriptionId: sub.id,
      amountPaise: applyTrial ? 0 : amountPaise,
      currency: cfg.currency,
      status: "CREATED",
      planCode: plan.code,
      source: "checkout",
    });
    await audit(tx, ctx, "billing.subscription_created", "tenant", ctx.tenantId, null, {
      subscriptionId: sub.id,
      planCode: plan.code,
      trialDays: applyTrial ? cfg.trialDays : 0,
    });
    return {
      mode: "subscription" as const,
      planCode: plan.code,
      keyId: cfg.keyId,
      subscriptionId: sub.id,
      amountPaise,
      currency: cfg.currency,
      periodDays,
      trialDays: applyTrial ? cfg.trialDays : 0,
      name: "MedsStore Pharmacy Subscription",
      description: `${info.tenantName} — ${plan.name}${applyTrial ? ` (${cfg.trialDays}-day free trial)` : ""}`,
      prefill: { name: info.ownerName ?? ctx.userName ?? "", contact: info.contact ?? "" },
    };
  }

  const order = await rzpPost<{ id: string; amount: number; currency: string }>("/orders", {
    amount: amountPaise,
    currency: cfg.currency,
    receipt: `sub_${plan.code}_${ctx.tenantId.replace(/-/g, "").slice(0, 14)}_${Date.now().toString(36)}`,
    notes,
  });
  await tx.insert(s.subscriptionPayments).values({
    id: uuidv7(),
    tenantId: ctx.tenantId,
    razorpayOrderId: order.id,
    amountPaise: order.amount,
    currency: order.currency,
    status: "CREATED",
    planCode: plan.code,
    source: "checkout",
  });
  await audit(tx, ctx, "billing.order_created", "tenant", ctx.tenantId, null, {
    orderId: order.id,
    planCode: plan.code,
    amountPaise: order.amount,
  });
  return {
    mode: "order" as const,
    planCode: plan.code,
    keyId: cfg.keyId,
    orderId: order.id,
    amountPaise: order.amount,
    currency: order.currency,
    periodDays,
    trialDays: 0,
    name: "MedsStore Pharmacy Subscription",
    description: `${info.tenantName} — ${plan.name} (${plan.periodLabel})`,
    prefill: { name: info.ownerName ?? ctx.userName ?? "", contact: info.contact ?? "" },
  };
}

export function verifyCheckoutSignature(input: {
  razorpay_payment_id: string;
  razorpay_subscription_id?: string;
  razorpay_order_id?: string;
  razorpay_signature: string;
}): boolean {
  const { keySecret } = razorpayConfig();
  if (!keySecret) return false;
  let payload: string;
  if (input.razorpay_subscription_id) {
    payload = `${input.razorpay_payment_id}|${input.razorpay_subscription_id}`;
  } else if (input.razorpay_order_id) {
    payload = `${input.razorpay_order_id}|${input.razorpay_payment_id}`;
  } else {
    return false;
  }
  const expected = createHmac("sha256", keySecret).update(payload).digest("hex");
  return safeHexEqual(expected, input.razorpay_signature);
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const { webhookSecret } = razorpayConfig();
  if (!webhookSecret || !signatureHeader) return false;
  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  return safeHexEqual(expected, signatureHeader);
}

export async function activateSubscription(
  tx: Tx,
  params: {
    tenantId: string;
    paymentId: string;
    orderId?: string | null;
    subscriptionId?: string | null;
    eventId?: string | null;
    amountPaise?: number;
    planCode?: PlanCode | string | null;
    periodEnd?: Date | null;
    source: "checkout" | "webhook";
    userId?: string | null;
  },
) {
  const cfg = razorpayConfig();
  const existing = await one<{ id: string; status: string }>(
    tx,
    sql`SELECT id, status FROM subscription_payments
        WHERE (razorpay_payment_id = ${params.paymentId} AND status = 'PAID')
           OR (${params.eventId ?? null}::text IS NOT NULL AND razorpay_event_id = ${params.eventId ?? null})
        LIMIT 1`,
  );
  if (existing) return { alreadyProcessed: true };

  // Infer plan from stored order row if caller didn't supply it.
  let planCode = params.planCode ?? null;
  if (!planCode && params.orderId) {
    const row = await one<{ plan_code: string | null }>(
      tx,
      sql`SELECT plan_code FROM subscription_payments WHERE tenant_id = ${params.tenantId} AND razorpay_order_id = ${params.orderId} LIMIT 1`,
    );
    planCode = row?.plan_code ?? null;
  }
  const plan = resolvePlan(planCode);
  const periodDays =
    plan.code === "monthly" && process.env.SUBSCRIPTION_PERIOD_DAYS ? cfg.periodDays : plan.periodDays;

  const cur = await one<{ subscription_valid_until: Date | string | null; trial_started_at: Date | string | null }>(
    tx,
    sql`SELECT subscription_valid_until, trial_started_at FROM tenants WHERE id = ${params.tenantId} FOR UPDATE`,
  );
  const isTrialAuth = Boolean(params.subscriptionId && !cur?.trial_started_at && params.source === "checkout" && cfg.trialDays > 0);
  const nowMs = Date.now();
  const baseMs = cur?.subscription_valid_until ? Math.max(nowMs, new Date(cur.subscription_valid_until).getTime()) : nowMs;
  const nextValidUntil = isTrialAuth
    ? new Date(nowMs + cfg.trialDays * 86_400_000 + 12 * 3_600_000) // 3-day trial + 12h webhook grace
    : params.periodEnd ?? new Date(baseMs + periodDays * 86_400_000);
  const tenantPlanLabel = isTrialAuth ? "TRIAL" : plan.code === "starter_6m" ? "STARTER_6M" : "PRO";
  const paymentStatus = isTrialAuth ? "AUTHENTICATED" : "PAID";

  await tx.execute(
    sql`UPDATE tenants
        SET subscription_status = 'ACTIVE',
            plan = ${tenantPlanLabel},
            razorpay_payment_id = ${params.paymentId},
            razorpay_subscription_id = coalesce(${params.subscriptionId ?? null}, razorpay_subscription_id),
            trial_started_at = coalesce(trial_started_at, now()),
            subscription_valid_until = ${nextValidUntil.toISOString()},
            subscription_updated_at = now()
        WHERE id = ${params.tenantId}`,
  );

  const updated = params.orderId
    ? await one<{ id: string }>(
        tx,
        sql`UPDATE subscription_payments
            SET razorpay_payment_id = ${params.paymentId},
                razorpay_event_id = coalesce(${params.eventId ?? null}, razorpay_event_id),
                plan_code = coalesce(plan_code, ${plan.code}),
                status = ${paymentStatus},
                source = ${params.source},
                period_end = ${nextValidUntil.toISOString()}
            WHERE tenant_id = ${params.tenantId} AND razorpay_order_id = ${params.orderId} AND status = 'CREATED'
            RETURNING id`,
      )
    : params.subscriptionId
      ? await one<{ id: string }>(
          tx,
          sql`UPDATE subscription_payments
              SET razorpay_payment_id = ${params.paymentId},
                  razorpay_event_id = coalesce(${params.eventId ?? null}, razorpay_event_id),
                  plan_code = coalesce(plan_code, ${plan.code}),
                  status = ${paymentStatus},
                  amount_paise = ${isTrialAuth ? 0 : params.amountPaise ?? plan.amountPaise},
                  source = ${params.source},
                  period_end = ${nextValidUntil.toISOString()}
              WHERE tenant_id = ${params.tenantId} AND razorpay_subscription_id = ${params.subscriptionId} AND status = 'CREATED'
              RETURNING id`,
        )
      : undefined;

  if (!updated) {
    await tx.execute(
      sql`INSERT INTO subscription_payments (
            id, tenant_id, razorpay_payment_id, razorpay_order_id, razorpay_subscription_id,
            razorpay_event_id, amount_paise, currency, status, plan_code, source, period_end
          ) VALUES (
            ${uuidv7()}, ${params.tenantId}, ${params.paymentId}, ${params.orderId ?? null}, ${params.subscriptionId ?? null},
            ${params.eventId ?? null}, ${isTrialAuth ? 0 : params.amountPaise ?? plan.amountPaise}, 'INR', ${paymentStatus}, ${plan.code}, ${params.source}, ${nextValidUntil.toISOString()}
          )
          ON CONFLICT DO NOTHING`,
    );
  }

  await audit(tx, { tenantId: params.tenantId, userId: params.userId ?? null }, isTrialAuth ? "billing.trial_mandate_authorized" : "billing.subscription_activated", "tenant", params.tenantId, null, {
    paymentId: params.paymentId,
    subscriptionId: params.subscriptionId ?? null,
    planCode: plan.code,
    validUntil: nextValidUntil.toISOString(),
    source: params.source,
  });

  return { alreadyProcessed: false, validUntil: nextValidUntil.toISOString(), planCode: plan.code, trial: isTrialAuth };
}

export async function handleRazorpayWebhook(
  tx: Tx,
  body: {
    event?: string;
    payload?: {
      subscription?: {
        entity?: { id?: string; current_end?: number; status?: string; notes?: { tenant_id?: string; plan_code?: string } };
      };
      payment?: {
        entity?: { id?: string; order_id?: string; amount?: number; status?: string; notes?: { tenant_id?: string; plan_code?: string } };
      };
    };
  },
  eventId?: string | null,
) {
  const ev = body.event ?? "";
  const sub = body.payload?.subscription?.entity;
  const pay = body.payload?.payment?.entity;

  let tenantId = sub?.notes?.tenant_id ?? pay?.notes?.tenant_id ?? null;
  const planCode = sub?.notes?.plan_code ?? pay?.notes?.plan_code ?? null;

  if (!tenantId && sub?.id) {
    const t = await one<{ id: string }>(tx, sql`SELECT id FROM tenants WHERE razorpay_subscription_id = ${sub.id} LIMIT 1`);
    tenantId = t?.id ?? null;
  }
  if (!tenantId && pay?.order_id) {
    const p = await one<{ tenant_id: string }>(tx, sql`SELECT tenant_id FROM subscription_payments WHERE razorpay_order_id = ${pay.order_id} LIMIT 1`);
    tenantId = p?.tenant_id ?? null;
  }
  if (!tenantId) return { ignored: true, reason: "tenant_not_found" };

  if (ev === "subscription.authenticated") {
    const startAt = (sub as { start_at?: number } | undefined)?.start_at;
    const validUntil = startAt
      ? new Date(startAt * 1000 + 12 * 3_600_000)
      : new Date(Date.now() + (razorpayConfig().trialDays || TRIAL_DAYS) * 86_400_000 + 12 * 3_600_000);
    await tx.execute(
      sql`UPDATE tenants
          SET subscription_status = 'ACTIVE',
              plan = CASE WHEN plan = 'INACTIVE' OR plan = 'TRIAL' THEN 'TRIAL' ELSE plan END,
              razorpay_subscription_id = coalesce(${sub?.id ?? null}, razorpay_subscription_id),
              trial_started_at = coalesce(trial_started_at, now()),
              subscription_valid_until = GREATEST(coalesce(subscription_valid_until, ${validUntil.toISOString()}::timestamptz), ${validUntil.toISOString()}::timestamptz),
              subscription_updated_at = now()
          WHERE id = ${tenantId}`,
    );
    await tx.execute(
      sql`INSERT INTO subscription_payments (id, tenant_id, razorpay_subscription_id, razorpay_event_id, amount_paise, currency, status, plan_code, source, period_end)
          VALUES (${uuidv7()}, ${tenantId}, ${sub?.id ?? null}, ${eventId ?? null}, 0, 'INR', 'AUTHENTICATED', ${planCode}, 'webhook', ${validUntil.toISOString()})
          ON CONFLICT DO NOTHING`,
    );
    await audit(tx, { tenantId, userId: null }, "billing.subscription_authenticated", "tenant", tenantId, null, { subscriptionId: sub?.id ?? null, validUntil: validUntil.toISOString() });
    return { handled: true, status: "AUTHENTICATED", tenantId };
  }

  if (ev === "subscription.activated" || ev === "subscription.charged" || ev === "payment.captured") {
    const paymentId = pay?.id ?? `${sub?.id ?? tenantId}:${ev}:${eventId ?? Date.now()}`;
    const periodEnd = sub?.current_end ? new Date(sub.current_end * 1000) : null;
    await activateSubscription(tx, {
      tenantId,
      paymentId,
      orderId: pay?.order_id ?? null,
      subscriptionId: sub?.id ?? null,
      eventId: eventId ?? null,
      amountPaise: pay?.amount ?? undefined,
      planCode,
      periodEnd,
      source: "webhook",
    });
    return { handled: true, status: "ACTIVE", tenantId };
  }

  if (ev === "subscription.pending" || ev === "subscription.halted" || ev === "subscription.cancelled" || ev === "subscription.paused") {
    const nextStatus = ev === "subscription.cancelled" ? "CANCELLED" : ev === "subscription.pending" ? "PAST_DUE" : "HALTED";
    await tx.execute(
      sql`UPDATE tenants
          SET subscription_status = ${nextStatus}, subscription_updated_at = now()
          WHERE id = ${tenantId}`,
    );
    if (eventId) {
      await tx.execute(
        sql`INSERT INTO subscription_payments (id, tenant_id, razorpay_subscription_id, razorpay_event_id, status, plan_code, source)
            VALUES (${uuidv7()}, ${tenantId}, ${sub?.id ?? null}, ${eventId}, ${nextStatus}, ${planCode}, 'webhook')
            ON CONFLICT DO NOTHING`,
      );
    }
    await audit(tx, { tenantId, userId: null }, `billing.${ev}`, "tenant", tenantId, null, { subscriptionId: sub?.id ?? null });
    return { handled: true, status: nextStatus, tenantId };
  }

  return { ignored: true, reason: `unhandled_event:${ev}` };
}
