"use client";
import { useState } from "react";
import { adjustStockAction, markDamagedAction, supplierReturnAction } from "@/app/actions/stock";
import { useRun } from "@/lib/client";

interface Props {
  batch: { id: string; name: string; batchNo: string; sellable: number; blocked: number; unitCost: string; supplierId: string | null };
  suppliers: { id: string; name: string }[];
  canAdjust: boolean;
  canReturn: boolean;
}

export function BatchActions({ batch, suppliers, canAdjust, canReturn }: Props) {
  const { run, pending } = useRun();
  const [open, setOpen] = useState<null | "adjust" | "damage" | "return">(null);
  const close = () => setOpen(null);
  return (
    <>
      <div className="flex justify-end gap-1">
        {canAdjust ? (
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen("adjust")}>
            Correct
          </button>
        ) : null}
        {batch.sellable > 0 ? (
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen("damage")}>
            Damaged
          </button>
        ) : null}
        {canReturn && batch.sellable + batch.blocked > 0 ? (
          <button className="btn btn-ghost btn-sm" onClick={() => setOpen("return")}>
            Return
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 text-left" role="dialog" aria-modal="true" onClick={close}>
          <form
            className="card w-96 space-y-3 p-5"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
              if (open === "adjust") {
                void run(
                  () =>
                    adjustStockAction({
                      batchId: batch.id,
                      qtyDelta: Number(f.newQty) - (f.bucket === "BLOCKED" ? batch.blocked : batch.sellable),
                      bucket: f.bucket,
                      reason: f.reason,
                      overridePin: f.pin || null,
                    }),
                  { success: "Stock corrected", onOk: close },
                );
              } else if (open === "damage") {
                void run(() => markDamagedAction({ batchId: batch.id, qty: Number(f.qty), reason: f.reason }), { success: "Moved to blocked stock", onOk: close });
              } else {
                void run(
                  () =>
                    supplierReturnAction({ batchId: batch.id, supplierId: f.supplierId, qty: Number(f.qty), fromBucket: f.fromBucket, amount: f.amount, reason: f.reason }),
                  { success: "Debit note created", onOk: close },
                );
              }
            }}
          >
            <h2 className="font-semibold">
              {open === "adjust" ? "Correct stock count" : open === "damage" ? "Mark damaged" : "Return to distributor"}
              <div className="text-sm font-normal text-slate-500">
                {batch.name} · {batch.batchNo} · sellable {batch.sellable}, blocked {batch.blocked} units
              </div>
            </h2>
            {open === "adjust" ? (
              <>
                <label className="block">
                  <span className="label">Which stock</span>
                  <select name="bucket" className="input">
                    <option value="SELLABLE">Sellable</option>
                    <option value="BLOCKED">Blocked</option>
                  </select>
                </label>
                <label className="block">
                  <span className="label">Actual count on shelf (units)</span>
                  <input name="newQty" type="number" min={0} className="input" defaultValue={batch.sellable} required />
                </label>
                <label className="block">
                  <span className="label">Owner PIN (needed for large corrections)</span>
                  <input name="pin" type="password" inputMode="numeric" className="input" />
                </label>
              </>
            ) : open === "damage" ? (
              <label className="block">
                <span className="label">Damaged units</span>
                <input name="qty" type="number" min={1} max={batch.sellable} className="input" required />
              </label>
            ) : (
              <>
                <label className="block">
                  <span className="label">Distributor</span>
                  <select name="supplierId" className="input" defaultValue={batch.supplierId ?? ""} required>
                    <option value="" disabled>
                      Choose…
                    </option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="label">From</span>
                    <select name="fromBucket" className="input" defaultValue={batch.blocked > 0 ? "BLOCKED" : "SELLABLE"}>
                      <option value="BLOCKED">Blocked</option>
                      <option value="SELLABLE">Sellable</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="label">Units</span>
                    <input name="qty" type="number" min={1} className="input" defaultValue={batch.blocked || batch.sellable} required />
                  </label>
                </div>
                <label className="block">
                  <span className="label">Credit amount (₹)</span>
                  <input name="amount" inputMode="decimal" className="input" defaultValue={(Number(batch.unitCost) * (batch.blocked || batch.sellable)).toFixed(2)} required />
                </label>
              </>
            )}
            <label className="block">
              <span className="label">Reason</span>
              <input name="reason" className="input" required minLength={3} placeholder={open === "return" ? "Expiry return" : open === "damage" ? "Broken strip" : "Physical count"} />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={close}>
                Close
              </button>
              <button className="btn btn-primary" disabled={pending}>
                Save
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
