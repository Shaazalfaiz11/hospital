import { AppError, RazorpayVerifyInput } from "@medstore/contracts";
import { activateSubscription, verifyCheckoutSignature } from "@medstore/core";
import { readJson, staffRoute } from "@/lib/api";

export const POST = staffRoute("settings.manage", async ({ ctx, req, tx }) => {
  const input = await readJson(req, RazorpayVerifyInput);
  if (!verifyCheckoutSignature(input)) {
    throw new AppError("VALIDATION", "Payment signature verification failed.", 400);
  }
  const result = await tx((dbtx) =>
    activateSubscription(dbtx, {
      tenantId: ctx.tenantId,
      paymentId: input.razorpay_payment_id,
      orderId: input.razorpay_order_id ?? null,
      subscriptionId: input.razorpay_subscription_id ?? null,
      source: "checkout",
      userId: ctx.userId,
    }),
  );
  return { ok: true, ...result };
});
