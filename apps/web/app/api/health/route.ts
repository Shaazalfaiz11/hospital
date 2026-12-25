import { pool } from "@medstore/db";

export const dynamic = "force-dynamic";

/** Load-balancer / Railway health check: the app is up and can reach Postgres. Says nothing else. */
export async function GET() {
  try {
    await pool.query("SELECT 1");
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
