"use client";
import { useState } from "react";
import { cancelSaleAction, returnSaleAction } from "@/app/actions/sales";
import { useRun } from "@/lib/client";

export function SaleActions(p: { saleId: string; canCancel: boolean; needsPin: boolean; items: { id: string; name: string; left: number }[] }) {
  const { run, pending } = useRun();
  const [mode, setMode] = useState<"none" | "cancel" | "return">("none");
  const [qty, setQty] = useState<Record<string, number>>({});
  return (
    <section className="card p-4">
      <div className="flex gap-2">
        {p.canCancel ? (
          <button className={`btn ${mode === "cancel" ? "btn-danger" : ""}`} onClick={() => setMode(mode === "cancel" ? "none" : "cancel")}>
            Cancel bill
          </button>
        ) : null}
        {p.items.length ? (
          <button className={`btn ${mode === "return" ? "btn-primary" : ""}`} onClick={() => setMode(mode === "return" ? "none" : "return")}>
            Return items
          </button>
        ) : null}
      </div>
      {!p.canCancel && mode === "none" ? <p className="mt-2 text-xs text-slate-500">Only today&apos;s bills without returns can be cancelled. Use a return for older bills.</p> : null}

      {mode === "cancel" ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(() => cancelSaleAction(p.saleId, { reason: f.get("reason"), overridePin: f.get("pin") || null }), { success: "Bill cancelled. Stock is back." });
          }}
        >
          <input name="reason" className="input" placeholder="Reason (e.g. wrong medicine billed)" required minLength={3} />
          {p.needsPin ? <input name="pin" type="password" inputMode="numeric" className="input" placeholder="Manager PIN" required /> : null}
          <button className="btn btn-danger w-full" disabled={pending}>
            Confirm cancel
          </button>
        </form>
      ) : null}

      {mode === "return" ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const lines = Object.entries(qty)
              .filter(([, q]) => q > 0)
              .map(([saleItemId, q]) => ({ saleItemId, qty: q }));
            if (!lines.length) return;
            void run(() => returnSaleAction(p.saleId, { reason: f.get("reason"), refundMode: f.get("mode"), lines }), {
              success: "Return saved",
              onOk: () => {
                setQty({});
                setMode("none");
              },
            });
          }}
        >
          {p.items.map((i) => (
            <label key={i.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{i.name}</span>
              <input
                type="number"
                min={0}
                max={i.left}
                className="input w-20"
                value={qty[i.id] ?? ""}
                placeholder={`max ${i.left}`}
                onChange={(e) => setQty({ ...qty, [i.id]: Math.max(0, Math.min(i.left, Number(e.target.value) || 0)) })}
              />
            </label>
          ))}
          <input name="reason" className="input" placeholder="Reason" required minLength={3} />
          <select name="mode" className="input" defaultValue="CASH">
            <option value="CASH">Refund in cash</option>
            <option value="UPI">Refund by UPI</option>
            <option value="CARD">Refund to card</option>
            <option value="CREDIT">Reduce credit balance</option>
          </select>
          <p className="text-xs text-slate-500">Quantities are in units (tablets). Expired items go to blocked stock.</p>
          <button className="btn btn-primary w-full" disabled={pending}>
            Save return
          </button>
        </form>
      ) : null}
    </section>
  );
}
