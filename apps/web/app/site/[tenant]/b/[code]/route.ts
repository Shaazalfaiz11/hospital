import { NextResponse, type NextRequest } from "next/server";
import { siteUrl } from "@medstore/core";
import { BRANCH_COOKIE, getStore } from "@/lib/customer";

/** Branch QR codes point here: remember the branch, then open the store home page. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ tenant: string; code: string }> }) {
  const { tenant, code } = await ctx.params;
  const store = await getStore(tenant);
  const res = NextResponse.redirect(new URL(siteUrl(tenant, "/")), 302);
  if (store.branches.some((b) => b.code === code.toUpperCase())) {
    res.cookies.set(BRANCH_COOKIE, code.toUpperCase(), { path: "/", maxAge: 180 * 86400, sameSite: "lax", httpOnly: true });
  }
  return res;
}
