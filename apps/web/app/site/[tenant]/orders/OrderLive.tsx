"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useRun } from "@/lib/client";
import { cancelMyOrder, customerLogout } from "../actions";

/** Refreshes the order status every few seconds while the page is visible. */
export function Poll({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}

export function CancelMine({ slug, id }: { slug: string; id: string }) {
  const { run, pending } = useRun();
  return (
    <button className="mt-4 text-sm text-red-700 underline" disabled={pending} onClick={() => confirm("Cancel this order?") && void run(() => cancelMyOrder(slug, id), { success: "Order cancelled" })}>
      Cancel order
    </button>
  );
}

export function LogoutButton({ slug }: { slug: string }) {
  const { run, pending } = useRun();
  return (
    <button className="text-sm text-slate-500 underline" disabled={pending} onClick={() => void run(() => customerLogout(slug))}>
      Log out
    </button>
  );
}
