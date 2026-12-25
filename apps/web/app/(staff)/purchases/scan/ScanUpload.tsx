"use client";
import { useState } from "react";
import { createScanAction, discardScanAction, retryScanAction } from "@/app/actions/purchases";
import { toast, uploadFile, useRun } from "@/lib/client";

export function ScanUpload({ suppliers }: { suppliers: { id: string; name: string }[] }) {
  const { run, pending } = useRun();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [billNo, setBillNo] = useState("");
  const isExcel = files.some((f) => /\.(csv|xlsx?)$/i.test(f.name));

  const submit = async () => {
    if (!files.length) return toast("Choose a photo, PDF or Excel file", "error");
    setBusy(true);
    try {
      const ids: string[] = [];
      for (const f of files) ids.push(await uploadFile(f, "bill"));
      await run(() => createScanAction({ fileIds: ids, supplierId: supplierId || null, hintBillNo: billNo || null }), {
        success: isExcel ? "Reading the Excel file…" : "Uploaded. Reading the bill — you will get a notification when it is ready.",
        onOk: () => {
          setFiles([]);
          setBillNo("");
        },
      });
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card grid gap-4 p-4 md:grid-cols-[1fr_260px]">
      <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 p-4 text-center hover:border-brand-500">
        <input
          type="file"
          className="sr-only"
          multiple
          accept="image/jpeg,image/png,image/webp,application/pdf,.csv,.xls,.xlsx"
          capture="environment"
          onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 6))}
        />
        {files.length ? (
          <div className="text-sm">
            {files.map((f) => (
              <div key={f.name}>
                📄 {f.name} <span className="text-slate-500">({Math.round(f.size / 1024)} KB)</span>
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="font-medium">Take photo or choose file</div>
            <div className="mt-1 text-xs text-slate-500">Photo (up to 6 pages), PDF, or the distributor&apos;s Excel/CSV · max 10 MB each</div>
          </>
        )}
      </label>
      <div className="space-y-2">
        <label className="block">
          <span className="label">Distributor {isExcel ? "(required for Excel)" : "(optional)"}</span>
          <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">Detect from bill</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Bill number (optional)</span>
          <input className="input" value={billNo} onChange={(e) => setBillNo(e.target.value)} />
        </label>
        <button className="btn btn-primary w-full" disabled={busy || pending || !files.length} onClick={() => void submit()}>
          {busy ? "Uploading…" : "Read bill"}
        </button>
      </div>
    </div>
  );
}

export function ScanRowActions({ id, status }: { id: string; status: string }) {
  const { run, pending } = useRun();
  return (
    <span className="ml-1 inline-flex gap-1">
      {status === "FAILED" || status === "QUEUED" ? (
        <button className="btn btn-sm" disabled={pending} onClick={() => void run(() => retryScanAction(id), { success: "Trying again" })}>
          Retry
        </button>
      ) : null}
      {status !== "CONFIRMED" ? (
        <button
          className="btn btn-ghost btn-sm text-slate-500"
          disabled={pending}
          onClick={() => confirm("Discard this scan?") && void run(() => discardScanAction(id), { success: "Discarded" })}
        >
          Discard
        </button>
      ) : null}
    </span>
  );
}
