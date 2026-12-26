export const dynamic = "force-dynamic";

/** Lightweight keep-alive endpoint (no DB query so Neon can scale to zero when idle). */
export function GET() {
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
