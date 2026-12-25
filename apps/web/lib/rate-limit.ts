import "server-only";
import { headers } from "next/headers";
import { AppError } from "@medstore/contracts";

/**
 * In-memory token bucket per key with safe stale-entry pruning (never wipes
 * active attacker buckets). Move to Redis before running multiple web replicas.
 */
const buckets = new Map<string, { tokens: number; at: number }>();
const MAX_BUCKETS = 50_000;
const STALE_MS = 10 * 60_000;

function prune(now: number) {
  for (const [k, v] of buckets) {
    if (now - v.at > STALE_MS) buckets.delete(k);
  }
  if (buckets.size > MAX_BUCKETS) {
    const overflow = buckets.size - MAX_BUCKETS;
    let removed = 0;
    for (const k of buckets.keys()) {
      buckets.delete(k);
      if (++removed >= overflow) break;
    }
  }
}

export function rateLimit(key: string, capacity: number, refillPerMinute: number) {
  const now = Date.now();
  const b = buckets.get(key) ?? { tokens: capacity, at: now };
  b.tokens = Math.min(capacity, b.tokens + ((now - b.at) / 60_000) * refillPerMinute);
  b.at = now;
  if (b.tokens < 1) {
    buckets.set(key, b);
    throw new AppError("RATE_LIMITED", "Too many attempts. Please wait a minute and try again.", 429);
  }
  b.tokens -= 1;
  buckets.set(key, b);
  if (buckets.size > MAX_BUCKETS) prune(now);
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}
