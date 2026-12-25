import Link from "next/link";
import { notFound } from "next/navigation";
import { formatINR } from "@medstore/calc";
import { isPathSiteMode, publicStock } from "@medstore/core";
import { withTenant } from "@medstore/db";
import { getStore } from "@/lib/customer";
import { AddToCart, Availability } from "../../ui";

export default async function MedicinePage({ params }: { params: Promise<{ tenant: string; id: string }> }) {
  const { tenant, id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const store = await getStore(tenant);
  const [item] = await withTenant(store.tenantId, (tx) => publicStock(tx, { tenantId: store.tenantId, branchId: store.branch.id, ids: [id], fewLeftPacks: store.settings.fewLeftPacks }));
  if (!item) notFound();
  return (
    <article className="mx-auto max-w-xl px-4 py-8">
      <Link href={isPathSiteMode() ? `/site/${tenant}` : "/"} className="text-sm text-slate-500 hover:underline">
        ← All medicines
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">{item.name}</h1>
      <p className="text-slate-600">{[item.generic, item.strength].filter(Boolean).join(" · ")}</p>
      {item.manufacturer ? <p className="text-sm text-slate-500">by {item.manufacturer}</p> : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Availability a={item.availability} />
        {item.needsRx ? <span className="badge bg-sky-100 text-sky-800">Prescription needed — upload at checkout</span> : null}
        {item.schedule === "H1" || item.schedule === "X" ? <span className="badge bg-red-100 text-red-800">Schedule {item.schedule}: sold only at the store with a prescription</span> : null}
      </div>
      {item.mrpPerPack ? (
        <p className="mt-4 text-lg">
          MRP <b>{formatINR(item.mrpPerPack)}</b>{" "}
          <span className="text-sm text-slate-500">
            per {item.packLabel}
            {item.unitsPerPack > 1 ? ` of ${item.unitsPerPack}` : ""} ({formatINR(item.mrpPerUnit ?? 0)} each)
          </span>
        </p>
      ) : null}
      <div className="mt-5">
        <AddToCart slug={tenant} item={{ ...item, maxUnits: item.orderable ? item.maxUnits : 0 }} big />
      </div>
      <p className="mt-6 text-xs text-slate-500">Prices are MRP inclusive of GST. The final bill may differ slightly if a different batch is dispensed.</p>
    </article>
  );
}
