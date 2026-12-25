"use client";
import { useState } from "react";
import { createPrescriptionAction } from "@/app/actions/misc";
import { reviewPrescription } from "@/app/actions/orders";
import { toast, uploadFile, useRun } from "@/lib/client";

export function RxForm() {
  const { run, pending } = useRun();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-3 md:grid-cols-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
        setBusy(true);
        try {
          const fileIds: string[] = [];
          for (const file of files) fileIds.push(await uploadFile(file, "rx"));
          await run(() => createPrescriptionAction({ ...f, rxDate: f.rxDate || null, fileIds }), {
            success: "Prescription saved",
            onOk: () => {
              form.reset();
              setFiles([]);
            },
          });
        } catch (err) {
          toast((err as Error).message, "error");
        } finally {
          setBusy(false);
        }
      }}
    >
      <input name="patientName" className="input" placeholder="Patient name" required />
      <input name="patientMobile" className="input" placeholder="Patient mobile" inputMode="numeric" maxLength={10} />
      <input name="doctorName" className="input" placeholder="Doctor name" />
      <input name="doctorAddress" className="input" placeholder="Doctor address / clinic" />
      <input name="rxDate" type="date" className="input" aria-label="Prescription date" />
      <input name="notes" className="input md:col-span-2" placeholder="Notes" />
      <label className="btn cursor-pointer">
        {files.length ? `${files.length} photo(s) chosen` : "Add photo / PDF"}
        <input type="file" className="sr-only" accept="image/*,application/pdf" capture="environment" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 5))} />
      </label>
      <div className="flex justify-end md:col-span-4">
        <button className="btn btn-primary" disabled={busy || pending}>
          {busy ? "Uploading…" : "Save prescription"}
        </button>
      </div>
    </form>
  );
}

export function RxReview({ id, doctorName }: { id: string; doctorName: string | null }) {
  const { run, pending } = useRun();
  return (
    <span className="inline-flex gap-1">
      <button
        className="btn btn-primary btn-sm"
        disabled={pending}
        onClick={() => {
          const name = doctorName ?? prompt("Doctor name on the prescription:") ?? "";
          void run(() => reviewPrescription(id, "VERIFIED", { name }), { success: "Verified" });
        }}
      >
        Verify
      </button>
      <button className="btn btn-sm" disabled={pending} onClick={() => void run(() => reviewPrescription(id, "REJECTED"), { success: "Rejected" })}>
        Reject
      </button>
    </span>
  );
}
