"use client";
import { setTenantStatus } from "./actions";
import { useRun } from "@/lib/client";

export function TenantToggle({ id, active }: { id: string; active: boolean }) {
  const { run, pending } = useRun();
  return (
    <button
      className={`btn btn-sm ${active ? "" : "btn-primary"}`}
      disabled={pending}
      onClick={() => confirm(active ? "Suspend this pharmacy? Staff and customers lose access." : "Reactivate this pharmacy?") && void run(() => setTenantStatus(id, active ? "SUSPENDED" : "ACTIVE"), { success: "Updated" })}
    >
      {active ? "Suspend" : "Reactivate"}
    </button>
  );
}
