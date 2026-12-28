"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/lib/client";
import { bulkToggleBuiltInWebsiteAction, loadBuiltInMedicinesAction } from "@/app/actions/stock";

export function CatalogActions({
  builtInCount,
  targetTotal,
  presentCount,
  category,
  canEdit,
}: {
  builtInCount: number;
  targetTotal: number;
  presentCount: number;
  category: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  if (!canEdit) return null;

  const load240 = async () => {
    setBusy("load");
    try {
      const res = await loadBuiltInMedicinesAction();
      if (!res.ok) {
        toast(res.error?.message ?? "Could not load built-in medicines", "error");
        return;
      }
      toast(
        res.data.added > 0
          ? `Added ${res.data.added} built-in medicines! Toggle Yes/No to show on your customer website.`
          : `All ${res.data.total} built-in medicines are already in your catalogue.`,
      );
      router.refresh();
    } finally {
      setBusy(null);
    }
  };

  const bulkToggle = async (show: boolean) => {
    setBusy(show ? "show" : "hide");
    try {
      const res = await bulkToggleBuiltInWebsiteAction(show, category || null);
      if (!res.ok) {
        toast(res.error?.message ?? "Could not update medicines", "error");
        return;
      }
      toast(
        `${res.data.count} built-in medicine${res.data.count === 1 ? "" : "s"} marked ${show ? "Present (Yes)" : "Not Present (No)"}${category ? ` in ${category}` : ""}.`,
      );
      router.refresh();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-4 py-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-slate-900">
          240 Built-in Pharmacy Medicines{" "}
          <span className="ml-1.5 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-200">
            {builtInCount} / {targetTotal} loaded · {presentCount} live on site
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-600">
          Toggle <b>Yes</b> if a medicine is present in your store (shows on your customer website) or <b>No</b> to keep it hidden.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {builtInCount < targetTotal ? (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy !== null}
            onClick={() => void load240()}
          >
            {busy === "load" ? "Loading 240…" : `Load ${targetTotal} Built-in Medicines`}
          </button>
        ) : null}
        {builtInCount > 0 ? (
          <>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy !== null}
              onClick={() => void bulkToggle(true)}
            >
              {busy === "show" ? "Updating…" : category ? `Mark ${category} Yes` : "Mark All Yes"}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy !== null}
              onClick={() => void bulkToggle(false)}
            >
              {busy === "hide" ? "Updating…" : category ? `Mark ${category} No` : "Mark All No"}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
