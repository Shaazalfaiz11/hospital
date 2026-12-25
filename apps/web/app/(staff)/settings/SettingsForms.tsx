"use client";
import { useRef, useState } from "react";
import {
  addLicenceAction,
  addPharmacistAction,
  addStaffAction,
  deleteLicenceAction,
  removePharmacistAction,
  saveBranchAction,
  savePharmacyAction,
  setPinAction,
  setStaffActiveAction,
  updatePharmacistPhotoAction,
} from "@/app/actions/misc";
import { toast, uploadFile, useRun } from "@/lib/client";

const formData = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as Record<string, string>;

export function PharmacyForm({ initial }: { initial: { name: string; gstin: string | null; gstScheme: string; roundOff: boolean; staffMaxDiscountPct: string; managerMaxDiscountPct: string; nearExpiryDays: number; largeAdjustUnits: number; billFooter: string | null } }) {
  const { run, pending } = useRun();
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = formData(e.currentTarget);
        void run(() => savePharmacyAction({ ...f, roundOff: f.roundOff === "on" }), { success: "Saved" });
      }}
    >
      <label className="block sm:col-span-2">
        <span className="label">Pharmacy name</span>
        <input name="name" className="input" defaultValue={initial.name} required />
      </label>
      <label className="block">
        <span className="label">GSTIN</span>
        <input name="gstin" className="input uppercase" defaultValue={initial.gstin ?? ""} maxLength={15} />
      </label>
      <label className="block">
        <span className="label">GST scheme</span>
        <select name="gstScheme" className="input" defaultValue={initial.gstScheme}>
          <option value="REGULAR">Regular</option>
          <option value="COMPOSITION">Composition</option>
        </select>
      </label>
      <label className="block">
        <span className="label">Staff max discount %</span>
        <input name="staffMaxDiscountPct" type="number" min={0} max={100} step="0.5" className="input" defaultValue={initial.staffMaxDiscountPct} />
      </label>
      <label className="block">
        <span className="label">Manager max discount %</span>
        <input name="managerMaxDiscountPct" type="number" min={0} max={100} step="0.5" className="input" defaultValue={initial.managerMaxDiscountPct} />
      </label>
      <label className="block">
        <span className="label">Near-expiry warning (days)</span>
        <input name="nearExpiryDays" type="number" min={7} className="input" defaultValue={initial.nearExpiryDays} />
      </label>
      <label className="block">
        <span className="label">Stock correction needing owner PIN (units)</span>
        <input name="largeAdjustUnits" type="number" min={1} className="input" defaultValue={initial.largeAdjustUnits} />
      </label>
      <label className="block sm:col-span-2">
        <span className="label">Bill footer</span>
        <input name="billFooter" className="input" defaultValue={initial.billFooter ?? ""} maxLength={300} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input name="roundOff" type="checkbox" defaultChecked={initial.roundOff} /> Round bills to the nearest rupee
      </label>
      <div className="text-right">
        <button className="btn btn-primary" disabled={pending}>
          Save
        </button>
      </div>
    </form>
  );
}

export function BranchForm({ initial }: { initial?: { id: string; code: string; name: string; address: string | null; pincode: string | null; phone: string | null; licence_name: string | null; licence_holder: string | null } }) {
  const { run, pending } = useRun();
  return (
    <form
      className="grid gap-2 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        void run(() => saveBranchAction(formData(form), initial?.id), { success: initial ? "Branch saved" : "Branch added", onOk: () => !initial && form.reset() });
      }}
    >
      <input name="code" className="input uppercase" placeholder="Code e.g. MAIN" defaultValue={initial?.code} required />
      <input name="name" className="input sm:col-span-2" placeholder="Branch name" defaultValue={initial?.name} required />
      <input name="address" className="input sm:col-span-2" placeholder="Address" defaultValue={initial?.address ?? ""} />
      <input name="pincode" className="input" placeholder="PIN code" defaultValue={initial?.pincode ?? ""} maxLength={6} />
      <input name="phone" className="input" placeholder="Phone" defaultValue={initial?.phone ?? ""} />
      <input name="licenceName" className="input" placeholder="Name on licence" defaultValue={initial?.licence_name ?? ""} />
      <input name="licenceHolder" className="input" placeholder="Licence holder" defaultValue={initial?.licence_holder ?? ""} />
      <div className="text-right sm:col-span-3">
        <button className="btn btn-sm" disabled={pending}>
          {initial ? "Save branch" : "Add branch"}
        </button>
      </div>
    </form>
  );
}

export function LicenceForm({ branchId }: { branchId: string }) {
  const { run, pending } = useRun();
  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        void run(() => addLicenceAction({ ...formData(form), branchId }), { success: "Licence added", onOk: () => form.reset() });
      }}
    >
      <select name="formType" className="input w-24" aria-label="Form">
        {["20B", "21B", "20", "21", "20C", "20D", "21C", "20F", "20G"].map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
      <input name="number" className="input w-40" placeholder="Licence number" required />
      <input name="validTo" type="date" className="input w-40" aria-label="Valid to" />
      <button className="btn btn-sm" disabled={pending}>
        Add
      </button>
    </form>
  );
}

export function PharmacistForm({ branchId }: { branchId: string }) {
  const { run, pending } = useRun();
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <form
      className="grid gap-2 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = formData(form);
        setBusy(true);
        try {
          const photoFileId = photo ? await uploadFile(photo, "photo") : null;
          await run(() => addPharmacistAction({ ...f, branchId, photoFileId }), {
            success: "Pharmacist added",
            onOk: () => {
              form.reset();
              setPhoto(null);
              if (fileRef.current) fileRef.current.value = "";
            },
          });
        } catch (err) {
          toast((err as Error).message, "error");
        } finally {
          setBusy(false);
        }
      }}
    >
      <input name="fullName" className="input" placeholder="Full name" required />
      <input name="regNo" className="input" placeholder="Reg. no." required />
      <input name="councilState" className="input" placeholder="State council (e.g. Uttar Pradesh)" />
      <label className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground">
        <span className="truncate">{photo ? photo.name : "Upload photo (optional)"}</span>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
        />
      </label>
      <div className="sm:col-span-2 text-right">
        <button className="btn btn-primary btn-sm" disabled={pending || busy}>
          {busy ? "Uploading…" : "Add pharmacist"}
        </button>
      </div>
    </form>
  );
}

export function PharmacistPhotoButton({ id, hasPhoto }: { id: string; hasPhoto: boolean }) {
  const { run, pending } = useRun();
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setBusy(true);
          try {
            const photoFileId = await uploadFile(file, "photo");
            await run(() => updatePharmacistPhotoAction(id, photoFileId), { success: "Pharmacist photo updated" });
          } catch (err) {
            toast((err as Error).message, "error");
          } finally {
            setBusy(false);
            if (inputRef.current) inputRef.current.value = "";
          }
        }}
      />
      <button
        type="button"
        className="btn btn-sm h-7 px-2 text-xs"
        disabled={pending || busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? "…" : hasPhoto ? "Change photo" : "Upload photo"}
      </button>
    </>
  );
}

export function StaffForm() {
  const { run, pending } = useRun();
  return (
    <form
      className="grid gap-2 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = formData(form);
        void run(() => addStaffAction({ ...f, maxDiscountPct: f.maxDiscountPct ? Number(f.maxDiscountPct) : null }), { success: "Staff member added", onOk: () => form.reset() });
      }}
    >
      <input name="name" className="input" placeholder="Name" required />
      <input name="mobile" className="input" placeholder="Mobile (login)" inputMode="numeric" maxLength={10} required />
      <select name="role" className="input" defaultValue="STAFF" aria-label="Role">
        <option value="STAFF">Staff (billing)</option>
        <option value="PHARMACIST">Pharmacist</option>
        <option value="STOREKEEPER">Storekeeper (purchases)</option>
        <option value="MANAGER">Manager</option>
        <option value="OWNER">Owner</option>
      </select>
      <input name="password" type="password" className="input" placeholder="Password (new users)" autoComplete="new-password" />
      <input name="pin" type="password" className="input" placeholder="PIN (4–6 digits)" inputMode="numeric" maxLength={6} />
      <input name="maxDiscountPct" type="number" min={0} max={100} className="input" placeholder="Max discount % (optional)" />
      <div className="text-right sm:col-span-3">
        <button className="btn btn-primary btn-sm" disabled={pending}>
          Add staff
        </button>
      </div>
    </form>
  );
}

export function StaffRowActions({ userId, active, self }: { userId: string; active: boolean; self: boolean }) {
  const { run, pending } = useRun();
  return (
    <span className="inline-flex gap-1">
      <button
        className="btn btn-ghost btn-sm"
        disabled={pending}
        onClick={() => {
          const pin = prompt("New 4–6 digit PIN:");
          if (pin) void run(() => setPinAction(userId, pin), { success: "PIN updated" });
        }}
      >
        Set PIN
      </button>
      {!self ? (
        <button className="btn btn-ghost btn-sm text-slate-500" disabled={pending} onClick={() => void run(() => setStaffActiveAction(userId, !active), { success: active ? "Deactivated and logged out" : "Activated" })}>
          {active ? "Deactivate" : "Activate"}
        </button>
      ) : null}
    </span>
  );
}

export function RowButton({ kind, id }: { kind: "licence" | "pharmacist"; id: string }) {
  const { run, pending } = useRun();
  return (
    <button
      className="text-xs text-slate-400 hover:text-red-600"
      disabled={pending}
      onClick={() => confirm("Remove?") && void run(() => (kind === "licence" ? deleteLicenceAction(id) : removePharmacistAction(id)), { success: "Removed" })}
    >
      Remove
    </button>
  );
}
