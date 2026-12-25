"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { calcBillTotals, calcSaleLine, formatExpiry, formatINR, parseQty, shortQty, type SaleLineResult } from "@medstore/calc";
import { createSale } from "@/app/actions/sales";
import { getJson, toast, uid } from "@/lib/client";
import type { PosItem } from "@/app/api/pos/search/route";

type Mode = "CASH" | "UPI" | "CARD" | "CREDIT";
const MODES: Mode[] = ["CASH", "UPI", "CARD", "CREDIT"];

interface Line {
  key: string;
  item: PosItem;
  batchId: string | null; // null = FEFO
  qtyText: string;
  discountPct: number;
}

interface PinAsk {
  kind: "override" | "pharmacist";
  message: string;
}

export function Pos(p: { roundOff: boolean; maxDiscount: number; canCredit: boolean }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PosItem[]>([]);
  const [hi, setHi] = useState(0);
  const [searching, setSearching] = useState(false);
  const [customer, setCustomer] = useState({ mobile: "", name: "", address: "" });
  const [credit, setCredit] = useState<string | null>(null);
  const [doctor, setDoctor] = useState({ name: "", address: "", regNo: "" });
  const [mode, setMode] = useState<Mode>("CASH");
  const [received, setReceived] = useState("");
  const [pins, setPins] = useState({ overridePin: "", pharmacistPin: "" });
  const [pinAsk, setPinAsk] = useState<PinAsk | null>(null);
  const [saving, setSaving] = useState(false);
  const [last, setLast] = useState<{ id: string; billNo: string; net: string } | null>(null);
  const idem = useRef(uid());
  const searchRef = useRef<HTMLInputElement>(null);
  const mobileRef = useRef<HTMLInputElement>(null);
  const qtyRefs = useRef(new Map<string, HTMLInputElement>());
  const pinRef = useRef<HTMLInputElement>(null);

  // ---- search (debounced, cancels stale requests)
  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setResults([]);
      return;
    }
    const ac = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const r = await getJson<{ items: PosItem[] }>(`/api/pos/search?q=${encodeURIComponent(term)}`, { signal: ac.signal });
        setResults(r.items);
        setHi(0);
      } catch (e) {
        if (!ac.signal.aborted) toast((e as Error).message, "error");
      } finally {
        if (!ac.signal.aborted) setSearching(false);
      }
    }, 120);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [q]);

  // ---- customer lookup by mobile
  useEffect(() => {
    const m = customer.mobile.replace(/\D/g, "");
    if (m.length !== 10) {
      setCredit(null);
      return;
    }
    let live = true;
    getJson<{ customer: { name: string | null; address: string | null; credit_balance: string } | null; lastDoctor: { doctor_name: string | null; doctor_address: string | null } | null }>(
      `/api/pos/customer?mobile=${m}`,
    )
      .then((r) => {
        if (!live || !r.customer) return;
        setCustomer((c) => ({ ...c, name: c.name || r.customer!.name || "", address: c.address || r.customer!.address || "" }));
        setCredit(Number(r.customer.credit_balance) > 0 ? r.customer.credit_balance : null);
        if (r.lastDoctor?.doctor_name) setDoctor((d) => (d.name ? d : { ...d, name: r.lastDoctor!.doctor_name!, address: r.lastDoctor!.doctor_address ?? "" }));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [customer.mobile]);

  // ---- maths (same functions as the server)
  const computed = useMemo(
    () =>
      lines.map((l) => {
        const units = parseQty(l.qtyText, l.item.units_per_pack);
        const batch = l.batchId ? l.item.batches.find((b) => b.id === l.batchId) : l.item.batches[0];
        const avail = l.batchId ? (batch?.qty ?? 0) : l.item.stock;
        let error: string | null = null;
        if (units == null || units <= 0) error = "Enter quantity like 2 or 2+4";
        else if (units > avail) error = `Only ${shortQty(avail, l.item.units_per_pack)} in stock`;
        else if (!l.item.loose_allowed && units % l.item.units_per_pack !== 0) error = `Full ${l.item.pack_label}s only`;
        const calc: SaleLineResult | null =
          batch && units && units > 0
            ? calcSaleLine({ mrpPerPack: batch.mrp_per_pack, unitsPerPack: l.item.units_per_pack, qty: units, discountPct: l.discountPct, gstRate: l.item.gst_rate })
            : null;
        return { line: l, units, batch, error, calc };
      }),
    [lines],
  );
  const totals = useMemo(() => calcBillTotals(computed.flatMap((c) => (c.calc ? [c.calc] : [])), p.roundOff), [computed, p.roundOff]);
  const schedules = new Set(lines.map((l) => l.item.schedule));
  const needsH1 = schedules.has("H1") || schedules.has("X");
  const needsRx = needsH1 || schedules.has("H");
  const change = mode === "CASH" && received ? Number(received) - totals.net.toNumber() : null;

  // ---- actions
  const addItem = useCallback((item: PosItem) => {
    if (item.stock <= 0) {
      toast(`${item.name} is out of stock`, "error");
      return;
    }
    const key = uid();
    setLines((ls) => {
      const existing = ls.find((l) => l.item.id === item.id && l.batchId === null);
      if (existing) {
        setTimeout(() => qtyRefs.current.get(existing.key)?.select(), 0);
        return ls;
      }
      setTimeout(() => qtyRefs.current.get(key)?.select(), 0);
      return [...ls, { key, item, batchId: null, qtyText: item.units_per_pack > 1 ? "1" : "1", discountPct: 0 }];
    });
    setQ("");
    setResults([]);
  }, []);

  const update = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const remove = (key: string) => setLines((ls) => ls.filter((l) => l.key !== key));

  const clearBill = useCallback(() => {
    setLines([]);
    setCustomer({ mobile: "", name: "", address: "" });
    setDoctor({ name: "", address: "", regNo: "" });
    setMode("CASH");
    setReceived("");
    setPins({ overridePin: "", pharmacistPin: "" });
    setCredit(null);
    idem.current = uid();
    searchRef.current?.focus();
  }, []);

  const printBill = (id: string) => {
    const old = document.getElementById("print-frame");
    old?.remove();
    const f = document.createElement("iframe");
    f.id = "print-frame";
    f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    f.src = `/print/bill/${id}?auto=1`;
    document.body.appendChild(f);
  };

  const save = useCallback(
    async (extraPins = pins) => {
      if (saving) return;
      if (!lines.length) return toast("Add at least one medicine", "error");
      const bad = computed.find((c) => c.error);
      if (bad) {
        qtyRefs.current.get(bad.line.key)?.focus();
        return toast(`${bad.line.item.name}: ${bad.error}`, "error");
      }
      if (mode === "CREDIT" && customer.mobile.replace(/\D/g, "").length !== 10) {
        mobileRef.current?.focus();
        return toast("Credit (udhaar) needs the customer's mobile number", "error");
      }
      setSaving(true);
      const r = await createSale({
        idempotencyKey: idem.current,
        customer: customer.mobile || customer.name ? { name: customer.name || null, mobile: customer.mobile || null, address: customer.address || null } : undefined,
        doctor: doctor.name ? { name: doctor.name, address: doctor.address || null, regNo: doctor.regNo || null } : undefined,
        lines: computed.map((c) => ({ medicineId: c.line.item.id, batchId: c.line.batchId, qty: c.units!, discountPct: c.line.discountPct })),
        payments: [{ mode, amount: totals.net.toFixed(2) }],
        overridePin: extraPins.overridePin || null,
        pharmacistPin: extraPins.pharmacistPin || null,
      }).catch(() => null);
      setSaving(false);
      if (!r) return toast("Network problem. The bill was not saved — try again (it will not be billed twice).", "error");
      if (!r.ok) {
        const e = r.error;
        if (e.code === "PIN_REQUIRED" || e.code === "PIN_INVALID") {
          const kind = /pharmacist/i.test(e.message) ? "pharmacist" : "override";
          setPins((x) => ({ ...x, [kind === "pharmacist" ? "pharmacistPin" : "overridePin"]: "" }));
          setPinAsk({ kind, message: e.code === "PIN_INVALID" ? "Wrong PIN. Try again." : e.message });
          setTimeout(() => pinRef.current?.focus(), 0);
          return;
        }
        return toast(e.message, "error");
      }
      setLast({ id: r.data.saleId, billNo: r.data.billNo, net: r.data.net });
      toast(`Saved bill ${r.data.billNo} · ${formatINR(r.data.net)}`);
      printBill(r.data.saleId);
      clearBill();
    },
    [saving, lines.length, computed, mode, customer, doctor, totals.net, pins, clearBill],
  );

  // ---- keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pinAsk) return;
      if (e.key === "F2") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "F3") {
        e.preventDefault();
        mobileRef.current?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        setMode((m) => {
          const avail = p.canCredit ? MODES : MODES.filter((x) => x !== "CREDIT");
          return avail[(avail.indexOf(m) + 1) % avail.length];
        });
      } else if (e.key === "F10" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        void save();
      } else if (e.key === "Escape") {
        if (q) setQ("");
        else if (lines.length && confirm("Clear this bill?")) clearBill();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, q, lines.length, clearBill, pinAsk, p.canCredit]);

  useEffect(() => searchRef.current?.focus(), []);

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
      {/* ---------- left: search + lines */}
      <div className="min-w-0 space-y-3">
        <div className="relative">
          <input
            ref={searchRef}
            className="input py-2.5 text-base"
            placeholder="Search medicine, generic or scan barcode…  (F2)"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHi((h) => Math.min(h + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHi((h) => Math.max(h - 1, 0));
              } else if (e.key === "Enter" && results[hi]) {
                e.preventDefault();
                addItem(results[hi]);
              }
            }}
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="pos-results"
            aria-label="Search medicine"
          />
          {searching ? <span className="absolute top-3 right-3 text-xs text-slate-400">searching…</span> : null}
          {results.length > 0 ? (
            <ul id="pos-results" role="listbox" className="absolute z-20 mt-1 max-h-96 w-full overflow-auto rounded-md border border-slate-200 bg-white shadow-lg">
              {results.map((r, i) => (
                <li
                  key={r.id}
                  role="option"
                  aria-selected={i === hi}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addItem(r);
                  }}
                  onMouseEnter={() => setHi(i)}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm ${i === hi ? "bg-brand-50" : ""} ${r.stock <= 0 ? "opacity-50" : ""}`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      {r.name} {r.schedule !== "NONE" ? <span className={`badge ${r.schedule === "H" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"}`}>{r.schedule}</span> : null}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {[r.generic, r.strength, r.manufacturer].filter(Boolean).join(" · ")} · {r.units_per_pack}/{r.pack_label}
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-xs">
                    <div className="font-medium">{r.batches[0] ? formatINR(r.batches[0].mrp_per_pack) : "—"}</div>
                    <div className={r.stock > 0 ? "text-slate-500" : "text-red-600"}>{r.stock > 0 ? shortQty(r.stock, r.units_per_pack) : "Out of stock"}</div>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="card overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th className="w-8">#</th>
                <th>Medicine</th>
                <th className="w-44">Batch</th>
                <th className="w-28">Qty</th>
                <th className="w-20">Disc %</th>
                <th className="num w-24">MRP/unit</th>
                <th className="num w-28">Amount</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {computed.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    Type a medicine name and press <span className="kbd">Enter</span>. Quantity <b>2+4</b> means 2 {`strips`} and 4 tablets.
                  </td>
                </tr>
              ) : (
                computed.map((c, i) => (
                  <tr key={c.line.key}>
                    <td className="text-slate-400">{i + 1}</td>
                    <td>
                      <div className="font-medium">
                        {c.line.item.name}{" "}
                        {c.line.item.schedule !== "NONE" ? (
                          <span className={`badge ${c.line.item.schedule === "H" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"}`}>Sch {c.line.item.schedule}</span>
                        ) : null}
                      </div>
                      <div className="text-xs text-slate-500">
                        {c.line.item.units_per_pack} per {c.line.item.pack_label} · stock {shortQty(c.line.item.stock, c.line.item.units_per_pack)}
                      </div>
                    </td>
                    <td>
                      <select
                        className="input py-1 text-xs"
                        value={c.line.batchId ?? ""}
                        onChange={(e) => update(c.line.key, { batchId: e.target.value || null })}
                        aria-label="Batch"
                      >
                        <option value="">Auto (earliest expiry)</option>
                        {c.line.item.batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.batch_no} · exp {formatExpiry(b.expiry_date)} · {shortQty(b.qty, c.line.item.units_per_pack)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        ref={(el) => {
                          if (el) qtyRefs.current.set(c.line.key, el);
                          else qtyRefs.current.delete(c.line.key);
                        }}
                        className={`input py-1 ${c.error ? "border-red-400" : ""}`}
                        value={c.line.qtyText}
                        onChange={(e) => update(c.line.key, { qtyText: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            searchRef.current?.focus();
                          }
                        }}
                        aria-label="Quantity"
                        aria-invalid={Boolean(c.error)}
                      />
                      <div className={`mt-0.5 text-[11px] ${c.error ? "text-red-600" : "text-slate-500"}`}>
                        {c.error ?? (c.units ? `${c.units} unit${c.units === 1 ? "" : "s"}` : "")}
                      </div>
                    </td>
                    <td>
                      <input
                        className="input py-1"
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={c.line.discountPct || ""}
                        placeholder="0"
                        onChange={(e) => update(c.line.key, { discountPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                        aria-label="Discount percent"
                      />
                      {c.line.discountPct > p.maxDiscount ? <div className="mt-0.5 text-[11px] text-amber-700">Needs PIN</div> : null}
                    </td>
                    <td className="num">{c.calc ? c.calc.mrpPerUnit.toFixed(2) : "—"}</td>
                    <td className="num font-medium">{c.calc ? formatINR(c.calc.net) : "—"}</td>
                    <td>
                      <button className="btn btn-ghost btn-sm text-slate-400 hover:text-red-600" onClick={() => remove(c.line.key)} aria-label={`Remove ${c.line.item.name}`}>
                        ✕
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-slate-500">
          <span>
            <span className="kbd">F2</span> search
          </span>
          <span>
            <span className="kbd">F3</span> customer
          </span>
          <span>
            <span className="kbd">F4</span> payment mode
          </span>
          <span>
            <span className="kbd">F10</span> save &amp; print
          </span>
          <span>
            <span className="kbd">Esc</span> clear
          </span>
        </div>
      </div>

      {/* ---------- right: customer, doctor, payment */}
      <div className="space-y-3">
        <div className="card space-y-2 p-3">
          <div className="text-xs font-semibold text-slate-500 uppercase">Customer</div>
          <input
            ref={mobileRef}
            className="input"
            placeholder="Mobile (F3)"
            inputMode="numeric"
            maxLength={10}
            value={customer.mobile}
            onChange={(e) => setCustomer({ ...customer, mobile: e.target.value.replace(/\D/g, "") })}
          />
          <input className="input" placeholder={needsH1 ? "Patient name (required)" : "Name"} value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} />
          {needsH1 ? <input className="input" placeholder="Patient address" value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} /> : null}
          {credit ? <div className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">Pending credit: {formatINR(credit)}</div> : null}
        </div>

        {needsRx ? (
          <div className={`card space-y-2 p-3 ${needsH1 ? "border-red-200" : "border-amber-200"}`}>
            <div className="text-xs font-semibold text-slate-500 uppercase">
              Prescription {needsH1 ? <span className="text-red-700">· Schedule H1 register entry</span> : <span className="text-amber-700">· Schedule H</span>}
            </div>
            <input className="input" placeholder="Doctor name (required)" value={doctor.name} onChange={(e) => setDoctor({ ...doctor, name: e.target.value })} />
            <input
              className="input"
              placeholder={needsH1 ? "Doctor address (required)" : "Doctor address"}
              value={doctor.address}
              onChange={(e) => setDoctor({ ...doctor, address: e.target.value })}
            />
            {needsH1 ? <p className="text-xs text-slate-500">A pharmacist confirms with their PIN when you save.</p> : null}
          </div>
        ) : null}

        <div className="card p-3">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between text-slate-600">
              <dt>MRP total</dt>
              <dd className="tabular-nums">{formatINR(totals.gross)}</dd>
            </div>
            {totals.discount.gt(0) ? (
              <div className="flex justify-between text-emerald-700">
                <dt>Discount</dt>
                <dd className="tabular-nums">− {formatINR(totals.discount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between text-xs text-slate-500">
              <dt>incl. GST</dt>
              <dd className="tabular-nums">{formatINR(totals.gst)}</dd>
            </div>
            {!totals.roundOff.isZero() ? (
              <div className="flex justify-between text-xs text-slate-500">
                <dt>Round off</dt>
                <dd className="tabular-nums">{totals.roundOff.toFixed(2)}</dd>
              </div>
            ) : null}
          </dl>
          <div className="mt-2 flex items-baseline justify-between border-t border-slate-100 pt-2">
            <span className="text-sm font-medium">To pay</span>
            <span className="text-3xl font-bold tabular-nums">{formatINR(totals.net)}</span>
          </div>
          <div className="mt-3 grid grid-cols-4 gap-1" role="radiogroup" aria-label="Payment mode (F4)">
            {MODES.filter((m) => m !== "CREDIT" || p.canCredit).map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={mode === m}
                className={`btn btn-sm ${mode === m ? "btn-primary" : ""}`}
                onClick={() => setMode(m)}
              >
                {m === "CREDIT" ? "Credit" : m === "CASH" ? "Cash" : m}
              </button>
            ))}
          </div>
          {mode === "CASH" ? (
            <div className="mt-2 flex items-center gap-2">
              <input className="input" placeholder="Cash received" inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value.replace(/[^\d.]/g, ""))} />
              {change != null && !Number.isNaN(change) ? (
                <span className={`text-sm whitespace-nowrap ${change < 0 ? "text-red-600" : "text-emerald-700"}`}>
                  {change < 0 ? "Short" : "Return"} {formatINR(Math.abs(change))}
                </span>
              ) : null}
            </div>
          ) : null}
          <button className="btn btn-primary btn-lg mt-3 w-full" disabled={saving || !lines.length} onClick={() => void save()}>
            {saving ? "Saving…" : "Save & print"} <span className="kbd bg-brand-800 text-white">F10</span>
          </button>
        </div>

        {last ? (
          <div className="card flex items-center justify-between p-3 text-sm">
            <div>
              Last bill <b>{last.billNo}</b> · {formatINR(last.net)}
            </div>
            <button className="btn btn-sm" onClick={() => printBill(last.id)}>
              Reprint
            </button>
          </div>
        ) : null}
      </div>

      {pinAsk ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30" role="dialog" aria-modal="true" aria-labelledby="pin-title">
          <form
            className="card w-80 space-y-3 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              const pin = pinRef.current?.value ?? "";
              const next = { ...pins, [pinAsk.kind === "pharmacist" ? "pharmacistPin" : "overridePin"]: pin };
              setPins(next);
              setPinAsk(null);
              void save(next);
            }}
          >
            <h2 id="pin-title" className="font-semibold">
              {pinAsk.kind === "pharmacist" ? "Pharmacist PIN" : "Manager PIN"}
            </h2>
            <p className="text-sm text-slate-600">{pinAsk.message}</p>
            <input ref={pinRef} type="password" inputMode="numeric" maxLength={6} className="input text-center text-lg tracking-widest" autoComplete="off" />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setPinAsk(null)}>
                Cancel
              </button>
              <button className="btn btn-primary">Confirm</button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
