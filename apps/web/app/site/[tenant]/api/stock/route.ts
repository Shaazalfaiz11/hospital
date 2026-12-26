import { NextResponse, type NextRequest } from "next/server";
import { publicStock } from "@medstore/core";
import { withTenant } from "@medstore/db";
import { errorResponse } from "@/lib/api";
import { getStore } from "@/lib/customer";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/** Public live availability: search (q) or specific ids (cart refresh). Never exposes quantities beyond availability bands. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ tenant: string }> }) {
  try {
    rateLimit(`stock:${await clientIp()}`, 120, 120);
    const store = await getStore((await ctx.params).tenant);
    if (!store.subscriptionActive) {
      return NextResponse.json(
        { error: { code: "PAYMENT_REQUIRED", message: "Store website is temporarily inactive." } },
        { status: 402 },
      );
    }
    const q = req.nextUrl.searchParams.get("q")?.slice(0, 60) ?? "";
    const ids = (req.nextUrl.searchParams.get("ids") ?? "").split(",").filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 30);
    const items = await withTenant(store.tenantId, (tx) =>
      publicStock(tx, { tenantId: store.tenantId, branchId: store.branch.id, q: ids.length ? undefined : q, ids: ids.length ? ids : undefined, fewLeftPacks: store.settings.fewLeftPacks, limit: 40 }),
    );
    // maxUnits is needed to cap the cart; it is only sent for orderable items.
    const cacheHeader = ids.length ? "private, max-age=10" : "public, s-maxage=15, stale-while-revalidate=60";
    return NextResponse.json({ items: items.map((i) => ({ ...i, maxUnits: i.orderable ? i.maxUnits : 0 })) }, { headers: { "cache-control": cacheHeader } });
  } catch (e) {
    return errorResponse(e);
  }
}
