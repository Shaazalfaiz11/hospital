import { createHmac, timingSafeEqual } from "node:crypto";
import { one, s, sql, type Tx } from "@medstore/db";
import { AppError, assert, audit, uuidv7, type Ctx } from "./common";

const DEFAULT_AMOUNT_PAISE = 49900; // ₹499 / month
const DEFAULT_PERIOD_DAYS = 30;

/** Subscription gate toggle. Defaults to OFF (false) until Razorpay live KYC verification is complete. */
export function subscriptionGateEnabled(): boolean {
  return process.env.SUBSCRIPTION_GATE_ENABLED === "true";
}

export function isSubscriptionActive(status: string | null | undefined, validUntil?: string | Date | null): boolean {
  if (status !== "ACTIVE") return false;
  if (validUntil && new Date(validUntil).getTime() < Date.now()) return false;
  return true;
}

export function razorpayConfig() {
  return {
    keyId: process.env.RAZORPAY_KEY_ID?.trim() || "",
    keySecret: process.env.RAZORPAY_KEY_SECRET?.trim() || "",
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "",
    planId: process.env.RAZORPAY_PLAN_ID?.trim() || "",
    amountPaise: Math.max(100, Number(process.env.SUBSCRIPTION_AMOUNT_PAISE) || DEFAULT_AMOUNT_PAISE),
    periodDays: Math.max(1, Number(process.env.SUBSCRIPTION_PERIOD_DAYS) || DEFAULT_PERIOD_DAYS),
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
  assert(cfg.keyId && cfg.keySecret, "INVALID_STATE", "Razorpay is not configured on the server yet (add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET).", 503);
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

export async function createSubscriptionCheckout(
  tx: Tx,
  ctx: Ctx,
  info: { tenantName: string; ownerName?: string; contact?: string | null },
) {
  const cfg = razorpayConfig();
  assert(cfg.keyId && cfg.keySecret, "INVALID_STATE", "Razorpay keys are missing. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Render / .env.", 503);

  const notes = { tenant_id: ctx.tenantId, pharmacy: info.tenantName.slice(0, 80) };

  if (cfg.planId) {
    const sub = await rzpPost<{ id: string; status: string }>("/subscriptions", {
      plan_id: cfg.planId,
      total_count: 120,
      quantity: 1,
      customer_notify: 1,
      notes,
    });
    await tx.execute(
      sql`UPDATE tenants
          SET razorpay_subscription_id = ${sub.id}, subscription_updated_at = now()
          WHERE id = ${ctx.tenantId}`,
    );
    await audit(tx, ctx, "billing.subscription_created", "tenant", ctx.tenantId, null, { subscriptionId: sub.id });
    return {
      mode: "subscription" as const,
      keyId: cfg.keyId,
      subscriptionId: sub.id,
      amountPaise: cfg.amountPaise,
      currency: cfg.currency,
      periodDays: cfg.periodDays,
      name: "MedStore Pharmacy Subscription",
      description: `${info.tenantName} — Monthly Plan`,
      prefill: { name: info.ownerName ?? ctx.userName ?? "", contact: info.contact ?? "" },
    };
  }

  const order = await rzpPost<{ id: string; amount: number; currency: string }>("/orders", {
    amount: cfg.amountPaise,
    currency: cfg.currency,
    receipt: `sub_${ctx.tenantId.replace(/-/g, "").slice(0, 20)}_${Date.now().toString(36)}`,
    notes,
  });
  await tx.insert(s.subscriptionPayments).values({
    id: uuidv7(),
    tenantId: ctx.tenantId,
    razorpayOrderId: order.id,
    amountPaise: order.amount,
    currency: order.currency,
    status: "CREATED",
    source: "checkout",
  });
  await audit(tx, ctx, "billing.order_created", "tenant", ctx.tenantId, null, { orderId: order.id, amountPaise: order.amount });
  return {
    mode: "order" as const,
    keyId: cfg.keyId,
    orderId: order.id,
    amountPaise: order.amount,
    currency: order.currency,
    periodDays: cfg.periodDays,
    name: "MedStore Pharmacy Subscription",
    description: `${info.tenantName} — ${cfg.periodDays}-Day Plan`,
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
    periodEnd?: Date | null;
    source: "checkout" | "webhook";
    userId?: string | null;
  },
) {
  const cfg = razorpayConfig();
  // Idempotency: if this payment or webhook event was already processed as PAID/ACTIVE, skip double-extending.
  const existing = await one<{ id: string; status: string }>(
    tx,
    sql`SELECT id, status FROM subscription_payments
        WHERE (razorpay_payment_id = ${params.paymentId} AND status = 'PAID')
           OR (${params.eventId ?? null}::text IS NOT NULL AND razorpay_event_id = ${params.eventId ?? null})
        LIMIT 1`,
  );
  if (existing) return { alreadyProcessed: true };

  const cur = await one<{ subscription_valid_until: Date | string | null }>(
    tx,
    sql`SELECT subscription_valid_until FROM tenants WHERE id = ${params.tenantId} FOR UPDATE`,
  );
  const nowMs = Date.now();
  const baseMs = cur?.subscription_valid_until ? Math.max(nowMs, new Date(cur.subscription_valid_until).getTime()) : nowMs;
  const nextValidUntil = params.periodEnd ?? new Date(baseMs + cfg.periodDays * 86_400_000);

  await tx.execute(
    sql`UPDATE tenants
        SET subscription_status = 'ACTIVE',
            plan = 'PRO',
            razorpay_payment_id = ${params.paymentId},
            razorpay_subscription_id = coalesce(${params.subscriptionId ?? null}, razorpay_subscription_id),
            subscription_valid_until = ${nextValidUntil.toISOString()},
            subscription_updated_at = now()
        WHERE id = ${params.tenantId}`,
  );

  // Update matching CREATED order row if present, else insert new PAID audit row.
  const updated = params.orderId
    ? await one<{ id: string }>(
        tx,
        sql`UPDATE subscription_payments
            SET razorpay_payment_id = ${params.paymentId},
                razorpay_event_id = coalesce(${params.eventId ?? null}, razorpay_event_id),
                status = 'PAID',
                source = ${params.source},
                period_end = ${nextValidUntil.toISOString()}
            WHERE tenant_id = ${params.tenantId} AND razorpay_order_id = ${params.orderId} AND status = 'CREATED'
            RETURNING id`,
      )
    : undefined;

  if (!updated) {
    await tx.execute(
      sql`INSERT INTO subscription_payments (
            id, tenant_id, razorpay_payment_id, razorpay_order_id, razorpay_subscription_id,
            razorpay_event_id, amount_paise, currency, status, source, period_end
          ) VALUES (
            ${uuidv7()}, ${params.tenantId}, ${params.paymentId}, ${params.orderId ?? null}, ${params.subscriptionId ?? null},
            ${params.eventId ?? null}, ${params.amountPaise ?? cfg.amountPaise}, 'INR', 'PAID', ${params.source}, ${nextValidUntil.toISOString()}
          )
          ON CONFLICT DO NOTHING`,
    );
  }

  await audit(tx, { tenantId: params.tenantId, userId: params.userId ?? null }, "billing.subscription_activated", "tenant", params.tenantId, null, {
    paymentId: params.paymentId,
    subscriptionId: params.subscriptionId ?? null,
    validUntil: nextValidUntil.toISOString(),
    source: params.source,
  });

  return { alreadyProcessed: false, validUntil: nextValidUntil.toISOString() };
}

export async function handleRazorpayWebhook(
  tx: Tx,
  body: {
    event?: string;
    payload?: {
      subscription?: { entity?: { id?: string; current_end?: number; status?: string; notes?: { tenant_id?: string } } };
      payment?: { entity?: { id?: string; order_id?: string; amount?: number; status?: string; notes?: { tenant_id?: string } } };
    };
  },
  eventId?: string | null,
) {
  const ev = body.event ?? "";
  const sub = body.payload?.subscription?.entity;
  const pay = body.payload?.payment?.entity;

  let tenantId = sub?.notes?.tenant_id ?? pay?.notes?.tenant_id ?? null;
  if (!tenantId && sub?.id) {
    const t = await one<{ id: string }>(tx, sql`SELECT id FROM tenants WHERE razorpay_subscription_id = ${sub.id} LIMIT 1`);
    tenantId = t?.id ?? null;
  }
  if (!tenantId && pay?.order_id) {
    const p = await one<{ tenant_id: string }>(tx, sql`SELECT tenant_id FROM subscription_payments WHERE razorpay_order_id = ${pay.order_id} LIMIT 1`);
    tenantId = p?.tenant_id ?? null;
  }
  if (!tenantId) return { ignored: true, reason: "tenant_not_found" };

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
      periodEnd,
      source: "webhook",
    });
    return { handled: true, status: "ACTIVE" };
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
        sql`INSERT INTO subscription_payments (id, tenant_id, razorpay_subscription_id, razorpay_event_id, status, source)
            VALUES (${uuidv7()}, ${tenantId}, ${sub?.id ?? null}, ${eventId}, ${nextStatus}, 'webhook')
            ON CONFLICT DO NOTHING`,
      );
    }
    await audit(tx, { tenantId, userId: null }, `billing.${ev}`, "tenant", tenantId, null, { subscriptionId: sub?.id ?? null });
    return { handled: true, status: nextStatus };
  }

  return { ignored: true, reason: `unhandled_event:${ev}` };
}
