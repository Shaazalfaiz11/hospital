"use client";
import { useState } from "react";
import { toast } from "@/lib/client";
import { toggleMedicineWebsiteAction } from "@/app/actions/stock";

export function WebsiteToggle({
  id,
  initialVisible,
  inBuilt,
  canEdit,
}: {
  id: string;
  initialVisible: boolean;
  inBuilt: boolean;
  canEdit: boolean;
}) {
  const [visible, setVisible] = useState(initialVisible);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (!canEdit || busy) return;
    const next = !visible;
    setVisible(next);
    setBusy(true);
    try {
      const res = await toggleMedicineWebsiteAction(id, next);
      if (!res.ok) {
        setVisible(!next);
        toast(res.error?.message ?? "Could not update visibility", "error");
        return;
      }
      toast(next ? "Now visible on customer website (Yes)" : "Hidden from customer website (No)");
    } catch {
      setVisible(!next);
      toast("Network error updating visibility", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={visible}
        aria-label={visible ? "Present on customer website" : "Not present on customer website"}
        disabled={!canEdit || busy}
        onClick={() => void toggle()}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
          visible ? "border-emerald-600 bg-emerald-600" : "border-slate-300 bg-slate-200"
        } ${!canEdit ? "cursor-not-allowed opacity-60" : ""} ${busy ? "opacity-70" : ""}`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
            visible ? "translate-x-5" : "translate-x-1"
          }`}
        />
      </button>
      <span className={`text-xs font-semibold ${visible ? "text-emerald-700" : "text-slate-500"}`}>
        {visible ? "Yes" : "No"}
      </span>
      {inBuilt ? (
        <span className="hidden rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 xl:inline">
          Built-in
        </span>
      ) : null}
    </div>
  );
}
