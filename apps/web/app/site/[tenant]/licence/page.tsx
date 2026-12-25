import { getStoreBundle } from "@/lib/customer";
import { dateIN } from "@/lib/format";

export const metadata = { title: "Licence & pharmacist" };

export default async function LicencePage({ params }: { params: Promise<{ tenant: string }> }) {
  const { store, licences, pharmacists } = await getStoreBundle((await params).tenant);
  const d = { licences, pharmacists };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-8">
      <div className="rounded-2xl px-6 py-6 text-white shadow-sm" style={{ backgroundColor: "var(--brand)" }}>
        <h1 className="text-2xl font-extrabold sm:text-3xl">License Details &amp; Registered Pharmacists</h1>
        <p className="mt-1 text-sm text-white/90">
          Official statutory disclosures for <b>{store.name}</b>
          {store.branch.address ? ` · ${store.branch.address}` : ""}
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-slate-900">Drug Licenses</h2>
        {d.licences.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Licence details will be shown here.</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {d.licences.map((l, i) => (
              <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-slate-900">Form {l.form_type}</div>
                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                    Valid
                  </span>
                </div>
                <div className="mt-2 font-mono text-sm font-semibold text-slate-800">{l.number}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {l.valid_to ? `Valid until ${dateIN(l.valid_to)}` : "Active"}
                  {store.branches.length > 1 ? ` · ${l.branch}` : ""}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-slate-900">Registered Pharmacists</h2>
        {d.pharmacists.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Pharmacist details will be shown here.</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {d.pharmacists.map((ph) => (
              <div key={ph.id} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                {ph.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={ph.photoUrl} alt={ph.full_name} className="h-24 w-20 rounded-xl border border-slate-200 object-cover" />
                ) : (
                  <div className="flex h-24 w-20 items-center justify-center rounded-xl text-xl font-bold text-white" style={{ backgroundColor: "var(--brand)" }}>
                    {ph.full_name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((s) => s[0]?.toUpperCase() ?? "")
                      .join("")}
                  </div>
                )}
                <div className="min-w-0 space-y-1">
                  <div className="font-bold text-slate-900">{ph.full_name}</div>
                  <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Currently Appointed
                  </span>
                  <div className="text-xs text-slate-600">
                    Reg. No: <b className="font-mono text-slate-900">{ph.reg_no}</b>
                  </div>
                  {ph.council_state ? <div className="text-xs text-slate-500">{ph.council_state} Pharmacy Council</div> : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-xs">
        <h2 className="mb-1 font-bold text-slate-900">Licensed Premises Address</h2>
        <p>
          {store.branch.name}
          <br />
          {store.branch.address} {store.branch.pincode}
        </p>
        {store.gstin ? <p className="mt-2 font-mono text-xs text-slate-500">GSTIN: {store.gstin}</p> : null}
      </section>
    </div>
  );
}
