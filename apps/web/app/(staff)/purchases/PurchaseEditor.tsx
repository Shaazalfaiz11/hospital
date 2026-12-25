"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { D, calcPurchaseLine, formatINR, marginPct } from "@medstore/calc";
import { savePurchaseAction } from "@/app/actions/purchases";
import { saveMedicineAction } from "@/app/actions/stock";
import { getJson, toast, uid, useRun } from "@/lib/client";
import type { PosItem } from "@/app/api/pos/search/route";

export interface EditorLine {
  key: string;
  medicineId: string | null;
  medicineName: string | null;
  unitsPerPack: number;
  supplierItemName: string | null;
  batchNo: string;
  expiry: string;
  mrpPerPack: string;
  ratePerPack: string;
  qtyPacks: number;
  freePacks: number;
  discountPct: number;
  gstRate: string;
  hsn: string | null;
  flags?: string[];
  suggestions?: { id: string; name: string; score: number }[];
  packHint?: number | null;
}

export const blankLine = (): EditorLine => ({
  key: uid(), medicineId: null, medicineName: null, unitsPerPack: 1, supplierItemName: null, batchNo: "", expiry: "", mrpPerPack: "", ratePerPack: "",
  qtyPacks: 1, freePacks: 0, discountPct: 0, gstRate: "12", hsn: null,
});

interface Props {
  suppliers: { id: string; name: string }[];
  initial: { supplierId: string | null; supplierBillNo: string; billDate: string; printedNet: string | null; lines: EditorLine[] };
  source: "MANUAL" | "SCAN_IMAGE" | "SCAN_PDF" | "EXCEL";
  scanId?: string | null;
  distributorOrderId?: string | null;
  headerFlags?: string[];
  showMargin: boolean;
}

export function PurchaseEditor(p: Props) {
  const router = useRouter();
  const { run, pending } = useRun();
  const [supplierId, setSupplierId] = useState(p.initial.supplierId ?? "");
  const [billNo, setBillNo] = useState(p.initial.supplierBillNo);
  const [billDate, setBillDate] = useState(p.initial.billDate);
  const [printedNet, setPrintedNet] = useState(p.initial.printedNet ?? "");
  const [lines, setLines] = useState<EditorLine[]>(p.initial.lines.length ? p.initial.lines : [blankLine()]);
  const update = (key: string, patch: Partial<EditorLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const calcs = useMemo(
    () =>
      lines.map((l) => {
        try {
          return calcPurchaseLine({
            qtyPacks: Number(l.qtyPacks) || 0,
            freePacks: Number(l.freePacks) || 0,
            ratePerPack: l.ratePerPack || 0,
            discountPct: l.discountPct || 0,
            gstRate: l.gstRate || 0,
            unitsPerPack: l.unitsPerPack,
          });
        } catch {
          return null;
        }
      }),
    [lines],
  );
  const total = calcs.reduce((a, c) => a.plus(c?.total ?? 0), D(0));
  const diff = printedNet ? total.minus(D(printedNet)).abs() : null;

  const submit = () => {
    if (!supplierId) return toast("Choose the distributor", "error");
    const missing = lines.findIndex((l) => !l.medicineId);
    if (missing >= 0) return toast(`Line ${missing + 1}: choose the medicine`, "error");
    void run(
      () =>
        savePurchaseAction({
          supplierId,
          supplierBillNo: billNo,
          billDate,
          printedNet: printedNet || null,
          source: p.source,
          scanId: p.scanId ?? null,
          distributorOrderId: p.distributorOrderId ?? null,
          lines: lines.map((l) => ({
            medicineId: l.medicineId,
            batchNo: l.batchNo,
            expiry: l.expiry,
            mrpPerPack: l.mrpPerPack,
            ratePerPack: l.ratePerPack,
            qtyPacks: l.qtyPacks,
            freePacks: l.freePacks,
            discountPct: l.discountPct,
            gstRate: l.gstRate,
            hsn: l.hsn,
            supplierItemName: l.supplierItemName,
          })),
        }),
      { success: "Purchase saved. Stock updated.", refresh: false, onOk: (d) => router.push(`/purchases/${d.purchaseId}`) },
    );
  };

  return (
    <div className="space-y-4">
      {p.headerFlags?.length ? (
        <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {p.headerFlags.map((f) => (
            <div key={f}>⚠ {f}</div>
          ))}
        </div>
      ) : null}
      <div className="card grid gap-3 p-4 md:grid-cols-4">
        <label className="block">
          <span className="label">Distributor</span>
          <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
            <option value="">Choose…</option>
            {p.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Bill number</span>
          <input className="input" value={billNo} onChange={(e) => setBillNo(e.target.value)} required />
        </label>
        <label className="block">
          <span className="label">Bill date</span>
          <input type="date" className="input" value={billDate} onChange={(e) => setBillDate(e.target.value)} required />
        </label>
        <label className="block">
          <span className="label">Net amount printed on bill</span>
          <input className="input" inputMode="decimal" value={printedNet} onChange={(e) => setPrintedNet(e.target.value)} placeholder="to cross-check" />
        </label>
      </div>

      <div className="card overflow-x-auto">
        <table className="tbl min-w-[1100px]">
          <thead>
            <tr>
              <th className="w-6">#</th>
              <th className="min-w-56">Medicine</th>
              <th className="w-28">Batch</th>
              <th className="w-20">Exp MM/YY</th>
              <th className="w-20">MRP/pack</th>
              <th className="w-20">Rate/pack</th>
              <th className="w-16">Qty</th>
              <th className="w-14">Free</th>
              <th className="w-14">Disc%</th>
              <th className="w-16">GST%</th>
              <th className="num w-24">Total</th>
              <th className="w-6" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const c = calcs[i];
              const margin = p.showMargin && l.mrpPerPack && l.ratePerPack ? marginPct(l.mrpPerPack, l.ratePerPack, l.gstRate || 0) : null;
              return (
                <tr key={l.key} className={l.flags?.length ? "bg-amber-50/60" : ""}>
                  <td className="text-slate-400">{i + 1}</td>
                  <td>
                    <MedicinePicker line={l} onPick={(m) => update(l.key, m)} />
                    {l.supplierItemName && l.supplierItemName !== l.medicineName ? <div className="mt-0.5 text-[11px] text-slate-500">Bill says: {l.supplierItemName}</div> : null}
                    {l.flags?.map((f) => (
                      <div key={f} className="text-[11px] text-amber-800">
                        ⚠ {f}
                      </div>
                    ))}
                  </td>
                  <td>
                    <input className="input py-1 font-mono text-xs" value={l.batchNo} onChange={(e) => update(l.key, { batchNo: e.target.value.toUpperCase() })} />
                  </td>
                  <td>
                    <input className="input py-1" value={l.expiry} placeholder="08/27" onChange={(e) => update(l.key, { expiry: e.target.value })} />
                  </td>
                  <td>
                    <input className="input py-1" inputMode="decimal" value={l.mrpPerPack} onChange={(e) => update(l.key, { mrpPerPack: e.target.value })} />
                  </td>
                  <td>
                    <input className="input py-1" inputMode="decimal" value={l.ratePerPack} onChange={(e) => update(l.key, { ratePerPack: e.target.value })} />
                    {margin ? <div className={`text-[11px] ${margin.lt(10) ? "text-red-600" : "text-slate-500"}`}>{margin.toFixed(0)}% margin</div> : null}
                  </td>
                  <td>
                    <input className="input py-1" type="number" min={0} value={l.qtyPacks} onChange={(e) => update(l.key, { qtyPacks: Math.max(0, Number(e.target.value) || 0) })} />
                  </td>
                  <td>
                    <input className="input py-1" type="number" min={0} value={l.freePacks} onChange={(e) => update(l.key, { freePacks: Math.max(0, Number(e.target.value) || 0) })} />
                  </td>
                  <td>
                    <input className="input py-1" type="number" min={0} max={100} step="0.01" value={l.discountPct} onChange={(e) => update(l.key, { discountPct: Number(e.target.value) || 0 })} />
                  </td>
                  <td>
                    <select className="input py-1" value={String(Number(l.gstRate))} onChange={(e) => update(l.key, { gstRate: e.target.value })}>
                      {["0", "5", "12", "18", "28"].map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="num font-medium">{c ? formatINR(c.total) : "—"}</td>
                  <td>
                    <button className="btn btn-ghost btn-sm text-slate-400 hover:text-red-600" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label="Remove line">
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex items-center justify-between border-t border-slate-100 p-3">
          <button className="btn btn-sm" onClick={() => setLines((ls) => [...ls, blankLine()])}>
            + Add line
          </button>
          <div className="flex items-center gap-4 text-sm">
            {diff ? (
              diff.lte(1) ? (
                <span className="text-emerald-700">✓ Matches printed total</span>
              ) : (
                <span className="font-medium text-red-700">Differs from printed total by {formatINR(diff)}</span>
              )
            ) : null}
            <span className="text-lg font-semibold">Total {formatINR(total)}</span>
          </div>
        </div>
      </div>
      <div className="flex justify-end">
        <button className="btn btn-primary btn-lg" disabled={pending} onClick={submit}>
          {pending ? "Saving…" : "Save purchase & add stock"}
        </button>
      </div>
    </div>
  );
}

function MedicinePicker({ line, onPick }: { line: EditorLine; onPick: (m: Partial<EditorLine>) => void }) {
  const [editing, setEditing] = useState(!line.medicineId);
  const [q, setQ] = useState(line.medicineId ? "" : (line.supplierItemName ?? ""));
  const [items, setItems] = useState<PosItem[]>([]);
  const [focus, setFocus] = useState(false);
  const { run, pending } = useRun();
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing || q.trim().length < 2 || !focus) return;
    const ac = new AbortController();
    const t = setTimeout(() => {
      getJson<{ items: PosItem[] }>(`/api/pos/search?q=${encodeURIComponent(q.trim())}`, { signal: ac.signal })
        .then((r) => setItems(r.items))
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [q, editing, focus]);

  const pick = (m: { id: string; name: string; units_per_pack: number; gst_rate?: string }) => {
    onPick({ medicineId: m.id, medicineName: m.name, unitsPerPack: m.units_per_pack, ...(m.gst_rate && !line.gstRate ? { gstRate: String(Number(m.gst_rate)) } : {}) });
    setEditing(false);
    setItems([]);
  };

  if (!editing && line.medicineId) {
    return (
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-medium">{line.medicineName}</div>
          <div className="text-[11px] text-slate-500">{line.unitsPerPack} units per pack</div>
        </div>
        <button className="text-xs text-brand-700 hover:underline" onClick={() => setEditing(true)}>
          change
        </button>
      </div>
    );
  }
  return (
    <div className="relative">
      <input
        ref={ref}
        className="input border-amber-400 py-1"
        placeholder="Search medicine…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setTimeout(() => setFocus(false), 150)}
      />
      {line.suggestions?.length && !items.length ? (
        <div className="mt-1 flex flex-wrap gap-1">
          {line.suggestions.slice(0, 3).map((s) => (
            <button key={s.id} className="badge bg-slate-100 text-slate-700 hover:bg-brand-100" onClick={() => pick({ id: s.id, name: s.name, units_per_pack: line.packHint ?? line.unitsPerPack })}>
              {s.name} ({Math.round(s.score * 100)}%)
            </button>
          ))}
        </div>
      ) : null}
      {focus && (items.length > 0 || q.trim().length >= 2) ? (
        <ul className="absolute z-20 mt-1 max-h-64 w-80 overflow-auto rounded-md border border-slate-200 bg-white text-sm shadow-lg">
          {items.map((m) => (
            <li key={m.id}>
              <button className="w-full px-3 py-1.5 text-left hover:bg-brand-50" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(m)}>
                <div className="font-medium">{m.name}</div>
                <div className="text-xs text-slate-500">
                  {[m.generic, m.manufacturer].filter(Boolean).join(" · ")} · {m.units_per_pack}/{m.pack_label}
                </div>
              </button>
            </li>
          ))}
          <li className="border-t border-slate-100">
            <button
              className="w-full px-3 py-1.5 text-left text-brand-700 hover:bg-brand-50"
              disabled={pending}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const upp = Number(prompt(`Units per pack for “${q.trim()}”?`, String(line.packHint ?? 10)));
                if (!upp) return;
                void run(() => saveMedicineAction({ name: q.trim(), unitsPerPack: upp, gstRate: line.gstRate || "12", hsn: line.hsn }), {
                  refresh: false,
                  success: "Medicine created",
                  onOk: (d) => pick({ id: d.id, name: q.trim(), units_per_pack: upp }),
                });
              }}
            >
              + Create new medicine “{q.trim()}”
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  );
}
