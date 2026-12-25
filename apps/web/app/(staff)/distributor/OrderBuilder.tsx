"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { shortQty } from "@medstore/calc";
import { cancelDistributorOrderAction, createDistributorOrderAction, sendDistributorOrderAction } from "@/app/actions/purchases";
import { getJson, toast, useRun } from "@/lib/client";
import type { PosItem } from "@/app/api/pos/search/route";

interface Suggestion {
  medicineId: string;
  name: string;
  manufacturer: string | null;
  unitsPerPack: number;
  packLabel: string;
  stockUnits: number;
  minStock: number;
  suggestedPacks: number;
  supplierId: string | null;
  supplierName: string | null;
}

interface Row extends Suggestion {
  packs: number;
  on: boolean;
  supplierChoice: string;
}

export function OrderBuilder({ suggestions, suppliers }: { suggestions: Suggestion[]; suppliers: { id: string; name: string; whatsapp: string | null }[] }) {
  const { run, pending } = useRun();
  const [rows, setRows] = useState<Row[]>(() => suggestions.map((s) => ({ ...s, packs: Math.max(1, s.suggestedPacks), on: true, supplierChoice: s.supplierId ?? "" })));
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PosItem[]>([]);

  useEffect(() => {
    if (q.trim().length < 2) return setFound([]);
    const ac = new AbortController();
    const t = setTimeout(() => getJson<{ items: PosItem[] }>(`/api/pos/search?q=${encodeURIComponent(q.trim())}`, { signal: ac.signal }).then((r) => setFound(r.items)).catch(() => {}), 150);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [q]);

  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows) m.set(r.supplierChoice, [...(m.get(r.supplierChoice) ?? []), r]);
    return [...m.entries()].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : 0));
  }, [rows]);
  const name = (id: string) => suppliers.find((s) => s.id === id)?.name ?? "No distributor chosen";
  const update = (id: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.medicineId === id ? { ...r, ...patch } : r)));

  const createAndSend = (supplierId: string, items: Row[]) => {
    const chosen = items.filter((i) => i.on && i.packs > 0);
    if (!chosen.length) return toast("Tick at least one item", "error");
    void run(() => createDistributorOrderAction({ supplierId, items: chosen.map((i) => ({ medicineId: i.medicineId, qtyPacks: i.packs })) }), {
      onOk: (order) =>
        void run(() => sendDistributorOrderAction(order.id), {
          success: "Order created. WhatsApp is opening…",
          onOk: (r) => {
            window.open(r.url, "_blank", "noopener");
            setRows((rs) => rs.filter((x) => !chosen.some((c) => c.medicineId === x.medicineId)));
          },
        }),
    });
  };

  return (
    <div className="space-y-4">
      <div className="card relative p-3">
        <input className="input" placeholder="Add any other medicine to an order…" value={q} onChange={(e) => setQ(e.target.value)} />
        {found.length ? (
          <ul className="absolute z-20 mt-1 max-h-64 w-[calc(100%-1.5rem)] overflow-auto rounded-md border border-slate-200 bg-white text-sm shadow-lg">
            {found.map((m) => (
              <li key={m.id}>
                <button
                  className="w-full px-3 py-1.5 text-left hover:bg-brand-50"
                  onClick={() => {
                    if (!rows.some((r) => r.medicineId === m.id)) {
                      setRows((rs) => [
                        ...rs,
                        { medicineId: m.id, name: m.name, manufacturer: m.manufacturer, unitsPerPack: m.units_per_pack, packLabel: m.pack_label, stockUnits: m.stock, minStock: 0, suggestedPacks: 1, supplierId: null, supplierName: null, packs: 1, on: true, supplierChoice: "" },
                      ]);
                    }
                    setQ("");
                    setFound([]);
                  }}
                >
                  {m.name} <span className="text-xs text-slate-500">· stock {shortQty(m.stock, m.units_per_pack)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {groups.length === 0 ? <div className="card p-6 text-center text-sm text-slate-500">Nothing is below minimum stock. Set minimum stock on medicines to get suggestions here.</div> : null}
      {groups.map(([sid, items]) => (
        <section key={sid || "none"} className="card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
            <h2 className="text-sm font-semibold">{name(sid)}</h2>
            <div className="flex items-center gap-2">
              {sid ? (
                <button className="btn btn-primary btn-sm" disabled={pending} onClick={() => createAndSend(sid, items)}>
                  Send on WhatsApp ({items.filter((i) => i.on).length})
                </button>
              ) : (
                <span className="text-xs text-amber-700">Choose a distributor for each item below</span>
              )}
            </div>
          </div>
          <table className="tbl">
            <thead>
              <tr>
                <th className="w-8" />
                <th>Medicine</th>
                <th className="num">In stock</th>
                <th className="num">Minimum</th>
                <th className="w-28">Order packs</th>
                <th className="w-48">Distributor</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.medicineId} className={r.on ? "" : "opacity-50"}>
                  <td>
                    <input type="checkbox" checked={r.on} onChange={(e) => update(r.medicineId, { on: e.target.checked })} aria-label={`Include ${r.name}`} />
                  </td>
                  <td>
                    {r.name}
                    {r.manufacturer ? <div className="text-xs text-slate-500">{r.manufacturer}</div> : null}
                  </td>
                  <td className={`num ${r.stockUnits === 0 ? "text-red-700" : ""}`}>{shortQty(r.stockUnits, r.unitsPerPack)}</td>
                  <td className="num text-slate-500">{r.minStock ? shortQty(r.minStock, r.unitsPerPack) : "—"}</td>
                  <td>
                    <input className="input py-1" type="number" min={1} value={r.packs} onChange={(e) => update(r.medicineId, { packs: Math.max(0, Number(e.target.value) || 0) })} />
                  </td>
                  <td>
                    <select className="input py-1" value={r.supplierChoice} onChange={(e) => update(r.medicineId, { supplierChoice: e.target.value })}>
                      <option value="">Choose…</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

export function OrderRowActions({ id, status }: { id: string; status: string }) {
  const { run, pending } = useRun();
  if (status !== "DRAFT" && status !== "SENT") return null;
  return (
    <span className="inline-flex gap-1">
      <button
        className="btn btn-sm"
        disabled={pending}
        onClick={() => void run(() => sendDistributorOrderAction(id), { onOk: (r) => window.open(r.url, "_blank", "noopener") })}
      >
        {status === "SENT" ? "Resend" : "Send"}
      </button>
      <Link className="btn btn-sm" href={`/purchases/new?order=${id}`}>
        Bill arrived
      </Link>
      <button className="btn btn-ghost btn-sm text-slate-500" disabled={pending} onClick={() => confirm("Cancel this order?") && void run(() => cancelDistributorOrderAction(id), { success: "Cancelled" })}>
        Cancel
      </button>
    </span>
  );
}
