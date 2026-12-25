"use client";
import { useRouter } from "next/navigation";
import { saveSupplierAction } from "@/app/actions/purchases";
import { useRun } from "@/lib/client";

interface Values {
  id: string;
  name: string;
  gstin: string | null;
  whatsapp: string | null;
  phone: string | null;
  address: string | null;
  dl_no: string | null;
}

export function SupplierForm({ initial }: { initial?: Values }) {
  const { run, pending } = useRun();
  const router = useRouter();
  return (
    <form
      className="grid gap-3 md:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = Object.fromEntries(new FormData(form));
        void run(() => saveSupplierAction(f, initial?.id), {
          success: initial ? "Saved" : "Distributor added",
          onOk: () => {
            if (initial) router.push("/suppliers");
            else form.reset();
          },
        });
      }}
    >
      <label className="block">
        <span className="label">Name</span>
        <input name="name" className="input" defaultValue={initial?.name} required minLength={2} />
      </label>
      <label className="block">
        <span className="label">GSTIN</span>
        <input name="gstin" className="input uppercase" defaultValue={initial?.gstin ?? ""} maxLength={15} />
      </label>
      <label className="block">
        <span className="label">WhatsApp number</span>
        <input name="whatsapp" className="input" inputMode="numeric" defaultValue={initial?.whatsapp ?? ""} maxLength={13} />
      </label>
      <label className="block">
        <span className="label">Phone</span>
        <input name="phone" className="input" defaultValue={initial?.phone ?? ""} />
      </label>
      <label className="block">
        <span className="label">Drug licence no.</span>
        <input name="dlNo" className="input" defaultValue={initial?.dl_no ?? ""} />
      </label>
      <label className="block">
        <span className="label">Address</span>
        <input name="address" className="input" defaultValue={initial?.address ?? ""} />
      </label>
      <div className="flex justify-end gap-2 md:col-span-3">
        {initial ? (
          <button type="button" className="btn" onClick={() => router.push("/suppliers")}>
            Cancel
          </button>
        ) : null}
        <button className="btn btn-primary" disabled={pending}>
          {initial ? "Save" : "Add distributor"}
        </button>
      </div>
    </form>
  );
}
