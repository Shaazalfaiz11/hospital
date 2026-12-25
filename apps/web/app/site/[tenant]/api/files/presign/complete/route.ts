import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AppError } from "@medstore/contracts";
import { withTenant } from "@medstore/db";
import { errorResponse, readJson } from "@/lib/api";
import { getCustomer, getStore } from "@/lib/customer";
import { completeUpload } from "@/lib/files";

export async function POST(req: NextRequest, ctx: { params: Promise<{ tenant: string }> }) {
  try {
    const store = await getStore((await ctx.params).tenant);
    if (!(await getCustomer(store.tenantId))) throw new AppError("UNAUTHENTICATED", "Please verify your mobile number first", 401);
    const { fileId } = await readJson(req, z.object({ fileId: z.string().uuid() }));
    return NextResponse.json(await withTenant(store.tenantId, (tx) => completeUpload(tx, store.tenantId, fileId)));
  } catch (e) {
    return errorResponse(e);
  }
}
