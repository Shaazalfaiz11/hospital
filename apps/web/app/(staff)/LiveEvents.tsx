"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "@/lib/client";

/** Plays a short two-tone chime without an audio file, closing AudioContext to avoid leaks. */
function chime() {
  try {
    const ctx = new AudioContext();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.connect(g);
      g.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.start(t);
      o.stop(t + 0.4);
    });
    setTimeout(() => void ctx.close().catch(() => {}), 800);
  } catch {
    /* audio blocked until the user interacts with the page */
  }
}

const LIVE_PAGES = ["/", "/orders", "/purchases/scan", "/stock"];

/**
 * One EventSource for the staff app. New online orders ring and show a toast on
 * every screen; pages that show live data refresh. EventSource reconnects by itself.
 */
export function LiveEvents() {
  const router = useRouter();
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;
  useEffect(() => {
    const es = new EventSource("/api/events");
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refreshSoon = () => {
      const p = pathRef.current;
      if (!LIVE_PAGES.some((x) => (x === "/" ? p === "/" : p.startsWith(x)))) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 400);
    };
    es.addEventListener("app", (e) => {
      const ev = JSON.parse((e as MessageEvent).data) as { type: string; data?: Record<string, unknown> };
      if (ev.type === "order.new") {
        chime();
        toast(`New online order ${String(ev.data?.orderNo ?? "")} — ₹${String(ev.data?.total ?? "")}`, "info");
      } else if (ev.type === "scan.ready") {
        toast("A scanned bill is ready to check", "info");
      }
      refreshSoon();
    });
    return () => {
      es.close();
      if (timer) clearTimeout(timer);
    };
  }, [router]);
  return null;
}
