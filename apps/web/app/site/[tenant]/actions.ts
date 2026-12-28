"use server";
import { cookies } from "next/headers";
import { z } from "zod";
import { AppError, OtpSendInput, OtpVerifyInput, PlaceOrderInput } from "@medstore/contracts";
import { QUEUES, cancelOrder, enqueue, hmac, otpCode, placeOrder, randomToken, safeEqual, sha256, smsConfigured, uuidv7 } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { publicAction } from "@/lib/actions";
import { CUSTOMER_COOKIE, customerCookieOptions, getCustomer, getStore } from "@/lib/customer";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const otpHash = (tenantId: string, mobile: string, code: string) => hmac(`otp:${tenantId}:${mobile}:${code}`);

export async function sendOtp(slug: string, raw: unknown) {
  return publicAction(async () => {
    const store = await getStore(slug);
    const { mobile } = OtpSendInput.parse(raw);
    // Test mode (code shown on screen) is for development only: in production it would let anyone log in as any mobile.
    const testMode = !smsConfigured();
    if (testMode && process.env.NODE_ENV === "production") {
      throw new AppError("INVALID_STATE", "Online login is not available right now. Please call the store.", 503);
    }
    rateLimit(`otp:ip:${await clientIp()}`, 10, 2);
    rateLimit(`otp:m:${store.tenantId}:${mobile}`, 3, 1);
    const code = otpCode(6);
    await withTenant(store.tenantId, (tx) =>
      tx.execute(
        sql`INSERT INTO customer_otps (id, tenant_id, mobile, code_hash, expires_at) VALUES (${uuidv7()}, ${store.tenantId}, ${mobile}, ${otpHash(store.tenantId, mobile, code)}, now() + interval '10 minutes')`,
      ),
    );
    await enqueue(QUEUES.sendSms, { mobile, kind: "OTP", otp: code });
    return { sent: true, devCode: testMode ? code : null };
  });
}

export async function verifyOtp(slug: string, raw: unknown) {
  return publicAction(async () => {
    const store = await getStore(slug);
    const input = OtpVerifyInput.parse(raw);
    rateLimit(`otpv:ip:${await clientIp()}`, 20, 5);
    const token = randomToken();
    await withTenant(store.tenantId, async (tx) => {
      const otp = await one<{ id: string; code_hash: string; attempts: number }>(
        tx,
        sql`SELECT id, code_hash, attempts FROM customer_otps WHERE tenant_id = ${store.tenantId} AND mobile = ${input.mobile} AND used_at IS NULL AND expires_at > now()
            ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      );
      if (!otp) throw new AppError("VALIDATION", "Code expired. Send a new one.", 400);
      if (otp.attempts >= 5) throw new AppError("RATE_LIMITED", "Too many wrong tries. Send a new code.", 429);
      if (!safeEqual(otp.code_hash, otpHash(store.tenantId, input.mobile, input.code))) {
        await tx.execute(sql`UPDATE customer_otps SET attempts = attempts + 1 WHERE id = ${otp.id}`);
        throw new AppError("PIN_INVALID", "Wrong code", 400);
      }
      await tx.execute(sql`UPDATE customer_otps SET used_at = now() WHERE id = ${otp.id}`);
      const c = await one<{ id: string }>(
        tx,
        sql`INSERT INTO customers (id, tenant_id, name, mobile, consent_sms) VALUES (${uuidv7()}, ${store.tenantId}, ${input.name || null}, ${input.mobile}, true)
            ON CONFLICT (tenant_id, mobile) DO UPDATE SET name = coalesce(customers.name, excluded.name) RETURNING id`,
      );
      await tx.execute(
        sql`INSERT INTO customer_sessions (id, tenant_id, customer_id, token_hash, expires_at) VALUES (${uuidv7()}, ${store.tenantId}, ${c!.id}, ${sha256(token)}, now() + interval '90 days')`,
      );
    });
    (await cookies()).set(CUSTOMER_COOKIE, token, customerCookieOptions);
    return { ok: true };
  });
}

export async function customerLogout(slug: string) {
  return publicAction(async () => {
    const store = await getStore(slug);
    const jar = await cookies();
    const token = jar.get(CUSTOMER_COOKIE)?.value;
    if (token) await withTenant(store.tenantId, (tx) => tx.execute(sql`DELETE FROM customer_sessions WHERE token_hash = ${sha256(token)}`));
    jar.delete(CUSTOMER_COOKIE);
    return { ok: true };
  });
}

export async function placeOrderAction(slug: string, raw: unknown) {
  return publicAction(async () => {
    const store = await getStore(slug);
    if (!store.subscriptionActive) {
      throw new AppError("PAYMENT_REQUIRED", "This pharmacy's online store is currently inactive.", 402);
    }
    const customer = await getCustomer(store.tenantId);
    if (!customer) throw new AppError("UNAUTHENTICATED", "Please verify your mobile number first", 401);
    rateLimit(`order:${store.tenantId}:${customer.id}`, 5, 1);
    const input = PlaceOrderInput.parse(raw);
    const branch = store.branches.find((b) => b.code === input.branchCode) ?? store.branch;
    return withTenant(store.tenantId, async (tx) => {
      if (input.prescriptionFileIds.length) {
        const owned = await one<{ n: number }>(
          tx,
          sql`SELECT count(*)::int AS n FROM files WHERE tenant_id = ${store.tenantId} AND id IN ${input.prescriptionFileIds} AND uploaded AND purpose = 'rx'`,
        );
        if (owned?.n !== input.prescriptionFileIds.length) throw new AppError("VALIDATION", "Prescription upload did not finish. Please upload again.", 400);
      }
      if (input.fulfilment === "DELIVERY" && input.address) {
        await tx.execute(sql`UPDATE customers SET address = ${input.address} WHERE id = ${customer.id}`);
      }
      return placeOrder(tx, { tenantId: store.tenantId, branchId: branch.id, customerId: customer.id, input });
    });
  });
}

export async function cancelMyOrder(slug: string, orderId: string) {
  return publicAction(async () => {
    const store = await getStore(slug);
    const customer = await getCustomer(store.tenantId);
    if (!customer) throw new AppError("UNAUTHENTICATED", "Please log in", 401);
    const id = z.string().uuid().parse(orderId);
    await withTenant(store.tenantId, async (tx) => {
      const o = await one<{ branch_id: string }>(tx, sql`SELECT branch_id FROM online_orders WHERE tenant_id = ${store.tenantId} AND id = ${id} AND customer_id = ${customer.id}`);
      if (!o) throw new AppError("NOT_FOUND", "Order not found", 404);
      const owner = await one<{ user_id: string }>(tx, sql`SELECT user_id FROM memberships WHERE tenant_id = ${store.tenantId} AND role = 'OWNER' AND is_active LIMIT 1`);
      await cancelOrder(tx, { tenantId: store.tenantId, branchId: o.branch_id, userId: owner!.user_id, role: "OWNER" }, id, "Cancelled by customer", "CUSTOMER");
    });
    return { ok: true };
  });
}
