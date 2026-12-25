import { NextRequest } from "next/server";
import { checkSlugAvailability } from "@medstore/core";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getStaff } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Public check for personal website slug availability (used on signup & /website). */
export async function GET(req: NextRequest) {
  try {
    rateLimit(`slug:${await clientIp()}`, 60, 30);
    const raw = req.nextUrl.searchParams.get("slug") ?? "";
    const staff = await getStaff();
    const res = await checkSlugAvailability(raw, staff?.tenantId ?? null);
    return Response.json(res, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    const status = typeof (e as { status?: number })?.status === "number" ? (e as { status: number }).status : 500;
    const message = e instanceof Error ? e.message : "Could not check availability";
    return Response.json({ available: false, slug: "", reason: message }, { status, headers: { "cache-control": "no-store" } });
  }
}
