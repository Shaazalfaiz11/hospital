"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveCategoryAction, saveMedicineAction, setMedicineActive } from "@/app/actions/stock";
import { toast, useRun } from "@/lib/client";

export interface MedicineValues {
  id?: string;
  name: string;
  generic: string | null;
  strength: string | null;
  manufacturer: string | null;
  category: string | null;
  hsn: string | null;
  gst_rate: string;
  schedule: string;
  units_per_pack: number;
  pack_label: string;
  loose_allowed: boolean;
  min_stock: number;
  is_active?: boolean;
}

const EMPTY: MedicineValues = {
  name: "",
  generic: null,
  strength: null,
  manufacturer: null,
  category: null,
  hsn: "3004",
  gst_rate: "12",
  schedule: "NONE",
  units_per_pack: 10,
  pack_label: "strip",
  loose_allowed: true,
  min_stock: 0,
};

export function MedicineForm({
  initial,
  categories = [],
  onDone,
  onCancel,
  compact = false,
}: {
  initial?: MedicineValues;
  categories?: string[];
  onDone?: () => void;
  onCancel?: () => void;
  compact?: boolean;
}) {
  const v = initial ?? EMPTY;
  const { run, pending } = useRun();
  const router = useRouter();
  const [catOptions, setCatOptions] = useState<string[]>(() => {
    const base = [...categories];
    if (v.category && !base.some((c) => c.toLowerCase() === v.category!.toLowerCase())) {
      base.push(v.category);
    }
    return base.sort((a, b) => a.localeCompare(b));
  });
  const [selectedCat, setSelectedCat] = useState(v.category ?? "");
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [savingCat, setSavingCat] = useState(false);

  const createInlineCategory = async () => {
    const clean = newCatName.trim();
    if (!clean) return;
    setSavingCat(true);
    try {
      const res = await saveCategoryAction({ name: clean, color: "blue" });
      if (!res.ok) {
        toast(res.error.message, "error");
        return;
      }
      setCatOptions((prev) =>
        prev.some((c) => c.toLowerCase() === clean.toLowerCase())
          ? prev
          : [...prev, clean].sort((a, b) => a.localeCompare(b)),
      );
      setSelectedCat(clean);
      setNewCatName("");
      setAddingCat(false);
      toast(`Category "${clean}" added`);
      router.refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setSavingCat(false);
    }
  };

  return (
    <form
      className={compact ? "grid grid-cols-1 gap-4 sm:grid-cols-2" : "grid grid-cols-2 gap-4 md:grid-cols-4"}
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const input = {
          ...f,
          category: selectedCat || null,
          looseAllowed: f.looseAllowed === "on",
          unitsPerPack: Number(f.unitsPerPack),
          minStock: Math.round(Number(f.minStockPacks || 0) * Number(f.unitsPerPack)),
        };
        void run(() => saveMedicineAction(input, v.id), {
          success: v.id ? "Saved" : "Medicine added",
          onOk: (d) => {
            if (!v.id) {
              (e.target as HTMLFormElement).reset();
              if (!onDone) router.push(`/medicines/${d.id}`);
              else router.refresh();
            }
            onDone?.();
          },
        });
      }}
    >
      <label className={compact ? "block" : "col-span-2 block"}>
        <span className="label">Medicine name (as on strip)</span>
        <input name="name" className="input" defaultValue={v.name} required autoFocus={compact} placeholder="Dolo 650 Tablet" />
      </label>
      <label className={compact ? "block" : "col-span-2 block"}>
        <span className="label">Generic / salt</span>
        <input name="generic" className="input" defaultValue={v.generic ?? ""} placeholder="Paracetamol" />
      </label>

      <div className={compact ? "block" : "col-span-2 block md:col-span-1"}>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">Category</span>
          <button
            type="button"
            className="text-xs font-semibold text-primary hover:underline dark:text-accent"
            onClick={() => setAddingCat((x) => !x)}
          >
            {addingCat ? "Choose list" : "+ New category"}
          </button>
        </div>
        {addingCat ? (
          <div className="flex gap-1.5">
            <input
              className="input"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="e.g. Ayurvedic"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void createInlineCategory();
                }
              }}
            />
            <button type="button" className="btn btn-primary btn-sm h-auto shrink-0" disabled={savingCat} onClick={() => void createInlineCategory()}>
              {savingCat ? "…" : "Add"}
            </button>
          </div>
        ) : (
          <select name="category" className="input" value={selectedCat} onChange={(e) => setSelectedCat(e.target.value)}>
            <option value="">Select category…</option>
            {catOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
      </div>

      <label className="block">
        <span className="label">Schedule</span>
        <select name="schedule" className="input" defaultValue={v.schedule}>
          <option value="NONE">None (OTC)</option>
          <option value="H">H — prescription</option>
          <option value="H1">H1 — register entry</option>
          <option value="X">X — narcotic</option>
        </select>
      </label>

      <label className="block">
        <span className="label">Strength</span>
        <input name="strength" className="input" defaultValue={v.strength ?? ""} placeholder="650 mg" />
      </label>
      <label className="block">
        <span className="label">Company / brand</span>
        <input name="manufacturer" className="input" defaultValue={v.manufacturer ?? ""} placeholder="Micro Labs" />
      </label>
      <label className="block">
        <span className="label">Units per pack</span>
        <input name="unitsPerPack" type="number" min={1} className="input" defaultValue={v.units_per_pack} required />
      </label>
      <label className="block">
        <span className="label">Pack word</span>
        <select name="packLabel" className="input" defaultValue={v.pack_label}>
          {["strip", "bottle", "tube", "box", "vial", "sachet", "pack"].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">GST %</span>
        <select name="gstRate" className="input" defaultValue={String(Number(v.gst_rate))}>
          {["0", "5", "12", "18", "28"].map((r) => (
            <option key={r} value={r}>
              {r}%
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label">HSN</span>
        <input name="hsn" className="input" defaultValue={v.hsn ?? ""} />
      </label>
      <label className="block">
        <span className="label">Minimum stock (packs)</span>
        <input
          name="minStockPacks"
          type="number"
          min={0}
          step="1"
          className="input"
          defaultValue={v.units_per_pack ? Math.round(v.min_stock / v.units_per_pack) : 0}
        />
      </label>
      <label className="block">
        <span className="label">Barcode (optional)</span>
        <input name="barcode" className="input" placeholder="Scan or type barcode" />
      </label>
      <label className={`${compact ? "sm:col-span-2" : "col-span-2"} flex items-center gap-2 self-end pb-1 text-sm text-foreground`}>
        <input name="looseAllowed" type="checkbox" defaultChecked={v.loose_allowed} className="h-4 w-4 rounded accent-[#c9f15a]" />
        Can sell loose tablets
      </label>

      <div className={`${compact ? "sm:col-span-2 border-t border-border pt-4" : "col-span-2 md:col-span-4"} flex items-center justify-end gap-2`}>
        {v.id ? (
          <button
            type="button"
            className="btn btn-ghost mr-auto text-destructive"
            disabled={pending}
            onClick={() =>
              void run(() => setMedicineActive(v.id!, !v.is_active), {
                success: v.is_active ? "Hidden from billing" : "Active again",
              })
            }
          >
            {v.is_active ? "Deactivate" : "Activate"}
          </button>
        ) : null}
        {onCancel ? (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {v.id ? "Save changes" : "Add Medicine"}
        </button>
      </div>
    </form>
  );
}
