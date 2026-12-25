import { NextResponse, type NextRequest } from "next/server";
import { AppError } from "@medstore/contracts";
import { withTenant } from "@medstore/db";
import { errorResponse, readJson } from "@/lib/api";
import { getCustomer, getStore } from "@/lib/customer";
import { PresignBody, createUpload } from "@/lib/files";
import { rateLimit } from "@/lib/rate-limit";

/** Customers upload prescriptions only, after OTP login. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ tenant: string }> }) {
  try {
    const store = await getStore((await ctx.params).tenant);
    const customer = await getCustomer(store.tenantId);
    if (!customer) throw new AppError("UNAUTHENTICATED", "Please verify your mobile number first", 401);
    rateLimit(`cupload:${customer.id}`, 15, 5);
    const body = await readJson(req, PresignBody);
    return NextResponse.json(await withTenant(store.tenantId, (tx) => createUpload(tx, store.tenantId, null, body, ["rx"])));
  } catch (e) {
    return errorResponse(e);
  }
}
