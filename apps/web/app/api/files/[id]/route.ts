import { NextResponse } from "next/server";
import { AppError } from "@medstore/contracts";
import { staffRoute } from "@/lib/api";
import { fileUrl } from "@/lib/files";

/** Opens a stored file of the signed-in pharmacy through a short-lived signed URL. */
export const GET = staffRoute<{ id: string }>(null, async ({ ctx, params, tx, req }) => {
  const url = await tx((t) => fileUrl(t, ctx.tenantId, params.id, 300));
  if (!url) throw new AppError("NOT_FOUND", "File not found", 404);
  return NextResponse.redirect(new URL(url, req.nextUrl.origin), 302);
});
