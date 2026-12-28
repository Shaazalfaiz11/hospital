import { NextResponse } from "next/server";
import { handleRazorpayWebhook, verifyWebhookSignature } from "@medstore/core";
import { withSystem } from "@medstore/db";
import { invalidateStoreCacheByTenantId } from "@/lib/customer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const sig = req.headers.get("x-razorpay-signature");
  if (!verifyWebhookSignature(rawBody, sig)) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Invalid webhook signature" } }, { status: 403 });
  }
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: { code: "VALIDATION", message: "Invalid JSON" } }, { status: 400 });
  }
  const eventId = req.headers.get("x-razorpay-event-id");
  const out = await withSystem((tx) => handleRazorpayWebhook(tx, payload as Parameters<typeof handleRazorpayWebhook>[1], eventId));
  if ("tenantId" in out && out.tenantId) invalidateStoreCacheByTenantId(out.tenantId);
  return NextResponse.json({ ok: true, ...out });
}
