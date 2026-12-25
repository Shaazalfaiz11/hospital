"use client";
import { switchContext } from "@/app/actions/auth";
import { useRun } from "@/lib/client";

export function ContextSwitcher(p: {
  branchId: string;
  branches: { id: string; code: string; name: string }[];
  tenantId: string;
  pharmacies: { tenantId: string; name: string }[];
}) {
  const { run, pending } = useRun();
  return (
    <div className="space-y-1">
      {p.pharmacies.length > 1 ? (
        <select
          aria-label="Pharmacy"
          className="block w-full rounded-md border border-white/15 bg-white/10 px-2 py-1 text-xs text-white focus:border-accent focus:outline-none"
          value={p.tenantId}
          disabled={pending}
          onChange={(e) => void run(() => switchContext({ tenantId: e.target.value }), { onOk: () => window.location.assign("/") })}
        >
          {p.pharmacies.map((x) => (
            <option key={x.tenantId} value={x.tenantId} className="bg-[#003032] text-white">
              {x.name}
            </option>
          ))}
        </select>
      ) : null}
      {p.branches.length > 1 ? (
        <select
          aria-label="Branch"
          className="block w-full rounded-md border border-white/15 bg-white/10 px-2 py-1 text-xs text-white focus:border-accent focus:outline-none"
          value={p.branchId}
          disabled={pending}
          onChange={(e) => void run(() => switchContext({ branchId: e.target.value }))}
        >
          {p.branches.map((b) => (
            <option key={b.id} value={b.id} className="bg-[#003032] text-white">
              {b.name}
            </option>
          ))}
        </select>
      ) : (
        <div className="truncate text-[11px]" style={{ color: "var(--sidebar-text-muted)" }}>
          {p.branches[0]?.name}
        </div>
      )}
    </div>
  );
}
