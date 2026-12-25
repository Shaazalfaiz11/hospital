"use client";
import { useMemo, useState } from "react";
import { importOpeningAction } from "@/app/actions/stock";
import { useRun } from "@/lib/client";

const COLUMNS = ["name", "unitsPerPack", "batchNo", "expiry", "mrpPerPack", "costPerPack", "qtyUnits", "gstRate", "schedule", "manufacturer"] as const;
const HEADER = "Name\tUnits per pack\tBatch\tExpiry (MM/YY)\tMRP per pack\tCost per pack\tQty (units)\tGST %\tSchedule\tCompany";
const SAMPLE = `${HEADER}\nDolo 650 Tablet\t15\tDL2301\t08/27\t30.91\t21.50\t150\t12\tNONE\tMicro Labs`;

/** Splits pasted Excel (tab) or CSV text, honouring simple quotes. */
function parse(text: string) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const sep = lines[0]?.includes("\t") ? "\t" : ",";
  const rows = lines.map((l) => {
    const out: string[] = [];
    let cur = "";
    let q = false;
    for (const ch of l) {
      if (ch === '"') q = !q;
      else if (ch === sep && !q) {
        out.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  });
  if (rows[0] && /name/i.test(rows[0][0] ?? "")) rows.shift();
  return rows.map((r) => Object.fromEntries(COLUMNS.map((c, i) => [c, r[i] ?? ""])) as Record<(typeof COLUMNS)[number], string>);
}

export function OpeningImport() {
  const [text, setText] = useState("");
  const { run, pending } = useRun();
  const rows = useMemo(() => parse(text), [text]);
  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm text-slate-600">Columns, in this order (tab or comma separated):</span>
          <button className="btn btn-sm" type="button" onClick={() => setText(SAMPLE)}>
            Fill example
          </button>
        </div>
        <code className="mb-3 block overflow-x-auto rounded bg-slate-100 p-2 text-xs whitespace-pre">{HEADER.replace(/\t/g, " | ")}</code>
        <textarea className="input h-48 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste rows here…" />
        <div className="mt-2 flex items-center gap-3">
          <input
            type="file"
            accept=".csv,text/csv"
            className="text-sm"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setText(await f.text());
            }}
          />
          <span className="ml-auto text-sm text-slate-600">{rows.length} rows</span>
          <button
            className="btn btn-primary"
            disabled={pending || rows.length === 0}
            onClick={() =>
              void run(
                () =>
                  importOpeningAction(
                    rows.map((r) => ({
                      ...r,
                      unitsPerPack: Number(r.unitsPerPack) || 1,
                      qtyUnits: Number(r.qtyUnits),
                      gstRate: r.gstRate || "12",
                      schedule: (r.schedule || "NONE").toUpperCase(),
                      manufacturer: r.manufacturer || null,
                    })),
                  ),
                {
                  onOk: (d) => {
                    alert(`Imported ${d.rows} rows (${d.units} units). ${d.medicinesCreated} new medicines created.`);
                    setText("");
                  },
                },
              )
            }
          >
            {pending ? "Importing…" : "Import"}
          </button>
        </div>
      </div>
      {rows.length ? (
        <div className="card overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 50).map((r, i) => (
                <tr key={i}>
                  {COLUMNS.map((c) => (
                    <td key={c} className="text-xs">
                      {r[c]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 50 ? <p className="p-2 text-xs text-slate-500">Showing first 50 rows.</p> : null}
        </div>
      ) : null}
    </div>
  );
}
