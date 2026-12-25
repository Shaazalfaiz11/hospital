"use client";
import { useState } from "react";
import {
  acceptOrderAction,
  advanceOrderAction,
  cancelOrderAction,
  completeOrderAction,
  editOrderItemAction,
  rejectOrderAction,
  reviewPrescription,
} from "@/app/actions/orders";
import { useRun } from "@/lib/client";

interface Props {
  order: {
    id: string;
    status: string;
    fulfilment: string;
    needsRx: boolean;
    prescriptionId: string | null;
    rxStatus: string | null;
    doctorName: string | null;
    saleId: string | null;
    rejectReason: string | null;
  };
  items: { medicineId: string; name: string; qty: number; stock: number }[];
  rxFiles: { url: string; mime: string }[];
  canVerify: boolean;
}

export function OrderPanel({ order, items, rxFiles, canVerify }: Props) {
  const { run, pending } = useRun();
  const [otp, setOtp] = useState("");
  const [mode, setMode] = useState<"CASH" | "UPI" | "CARD">("CASH");
  const [doctor, setDoctor] = useState({ name: order.doctorName ?? "", address: "" });
  const open = ["NEW", "ACCEPTED", "READY", "OUT_FOR_DELIVERY"].includes(order.status);
  const short = items.filter((i) => i.qty > 0 && i.stock < i.qty);
  const rxBlocking = order.needsRx && order.rxStatus !== "VERIFIED";

  return (
    <div className="space-y-4 border-t border-slate-100 p-4">
      {order.needsRx ? (
        <div className="rounded-md border border-amber-200 bg-amber-50/50 p-3">
          <div className="mb-2 text-sm font-medium">
            Prescription — {order.rxStatus === "VERIFIED" ? "verified ✓" : order.rxStatus === "REJECTED" ? "rejected" : "needs a pharmacist to check"}
          </div>
          <div className="flex flex-wrap gap-2">
            {rxFiles.map((f, i) =>
              f.mime === "application/pdf" ? (
                <a key={i} href={f.url} target="_blank" rel="noreferrer" className="btn btn-sm">
                  Open PDF page {i + 1}
                </a>
              ) : (
                <a key={i} href={f.url} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt={`Prescription page ${i + 1}`} className="h-40 rounded border border-slate-200 object-contain" />
                </a>
              ),
            )}
            {rxFiles.length === 0 ? <span className="text-xs text-slate-500">No prescription file.</span> : null}
          </div>
          {canVerify && order.prescriptionId && order.status === "NEW" && order.rxStatus !== "VERIFIED" ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
              <input className="input" placeholder="Doctor name (from Rx)" value={doctor.name} onChange={(e) => setDoctor({ ...doctor, name: e.target.value })} />
              <input className="input" placeholder="Doctor address" value={doctor.address} onChange={(e) => setDoctor({ ...doctor, address: e.target.value })} />
              <button className="btn btn-primary" disabled={pending} onClick={() => void run(() => reviewPrescription(order.prescriptionId!, "VERIFIED", doctor), { success: "Prescription verified" })}>
                Verify
              </button>
              <button className="btn" disabled={pending} onClick={() => void run(() => reviewPrescription(order.prescriptionId!, "REJECTED"), { success: "Prescription rejected" })}>
                Reject Rx
              </button>
            </div>
          ) : null}
          {!canVerify && rxBlocking ? <p className="mt-2 text-xs text-slate-600">Ask the pharmacist or owner to verify it.</p> : null}
        </div>
      ) : null}

      {order.status === "NEW" ? (
        <>
          {short.length ? (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-800">
              Not enough stock for {short.map((s) => s.name).join(", ")}. Reduce the quantity or remove the item, then accept.
              <div className="mt-2 flex flex-wrap gap-2">
                {short.map((s) => (
                  <button
                    key={s.medicineId}
                    className="btn btn-sm"
                    disabled={pending}
                    onClick={() => void run(() => editOrderItemAction(order.id, s.medicineId, Math.max(0, s.stock)), { success: "Quantity reduced" })}
                  >
                    Set {s.name} to {s.stock}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              className="btn btn-primary btn-lg"
              disabled={pending || rxBlocking || short.length > 0}
              onClick={() => void run(() => acceptOrderAction(order.id), { success: "Accepted. Bill created and customer notified." })}
            >
              Accept & bill
            </button>
            <button
              className="btn btn-lg"
              disabled={pending}
              onClick={() => {
                const reason = prompt("Reason for rejecting (the customer will see this):", "Medicine not available");
                if (reason) void run(() => rejectOrderAction(order.id, reason), { success: "Order rejected" });
              }}
            >
              Reject
            </button>
          </div>
        </>
      ) : null}

      {order.saleId ? (
        <div className="flex flex-wrap items-center gap-2">
          <a className="btn" href={`/print/bill/${order.saleId}`} target="_blank" rel="noreferrer">
            Print bill
          </a>
          <a className="btn" href={`/sales/${order.saleId}`}>
            Open bill
          </a>
        </div>
      ) : null}

      {order.status === "ACCEPTED" ? (
        <div className="flex flex-wrap gap-2">
          {order.fulfilment === "PICKUP" ? (
            <button className="btn" disabled={pending} onClick={() => void run(() => advanceOrderAction(order.id, "READY"), { success: "Customer told it is ready" })}>
              Mark ready for pickup
            </button>
          ) : (
            <button className="btn" disabled={pending} onClick={() => void run(() => advanceOrderAction(order.id, "OUT_FOR_DELIVERY"), { success: "Marked out for delivery" })}>
              Out for delivery
            </button>
          )}
        </div>
      ) : null}
      {order.status === "READY" && order.fulfilment === "DELIVERY" ? (
        <button className="btn" disabled={pending} onClick={() => void run(() => advanceOrderAction(order.id, "OUT_FOR_DELIVERY"), { success: "Marked out for delivery" })}>
          Out for delivery
        </button>
      ) : null}

      {["ACCEPTED", "READY", "OUT_FOR_DELIVERY"].includes(order.status) ? (
        <form
          className="flex flex-wrap items-end gap-2 rounded-md border border-slate-200 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => completeOrderAction(order.id, otp, mode), { success: "Handed over. Payment recorded.", onOk: () => setOtp("") });
          }}
        >
          <label>
            <span className="label">Customer&apos;s handover OTP</span>
            <input className="input w-28 text-center tracking-widest" inputMode="numeric" maxLength={4} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} required />
          </label>
          <label>
            <span className="label">Paid by</span>
            <select className="input" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
            </select>
          </label>
          <button className="btn btn-primary" disabled={pending || otp.length !== 4}>
            Complete handover
          </button>
        </form>
      ) : null}

      {open && order.status !== "NEW" ? (
        <button
          className="text-sm text-red-700 hover:underline"
          disabled={pending}
          onClick={() => {
            const reason = prompt("Reason for cancelling? Stock goes back and the bill is cancelled or returned.");
            if (reason) void run(() => cancelOrderAction(order.id, reason), { success: "Order cancelled" });
          }}
        >
          Cancel order
        </button>
      ) : null}
      {order.rejectReason ? <p className="text-sm text-slate-600">Reason: {order.rejectReason}</p> : null}
    </div>
  );
}
