"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { D, formatINR, formatQty } from "@medstore/calc";
import { getJson, toast, uploadFile, useRun } from "@/lib/client";
import { placeOrderAction } from "../actions";
import { useCart } from "../cart-store";
import { LoginBox } from "../LoginBox";
import { useStoreBase } from "../store-path";
import type { StoreItem } from "../ui";

interface Props {
  slug: string;
  storeName: string;
  whatsapp: string | null;
  phone: string | null;
  branchCode: string;
  branchName: string;
  ordersOpen: boolean;
  pincodes: string[];
  customer: { name: string | null; mobile: string; address: string | null } | null;
}

export function Checkout(p: Props) {
  const router = useRouter();
  const base = useStoreBase(p.slug);
  const cart = useCart(p.slug);
  const { run, pending } = useRun();
  const [live, setLive] = useState<Map<string, StoreItem>>(new Map());
  const [fulfilment, setFulfilment] = useState<"PICKUP" | "DELIVERY">("PICKUP");
  const [address, setAddress] = useState(p.customer?.address ?? "");
  const [pincode, setPincode] = useState("");
  const [patient, setPatient] = useState(p.customer?.name ?? "");
  const [notes, setNotes] = useState("");
  const [rx, setRx] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const ids = cart.items.map((i) => i.id).join(",");

  useEffect(() => {
    if (!ids) return;
    getJson<{ items: StoreItem[] }>(`${base}/api/stock?ids=${ids}`)
      .then((r) => setLive(new Map(r.items.map((i) => [i.id, i]))))
      .catch(() => {});
  }, [ids]);

  const problems = cart.items.flatMap((i) => {
    const l = live.get(i.id);
    if (!l) return [];
    if (!l.orderable) return [`${i.name} is not available online now`];
    if (i.qty > l.maxUnits) return [`${i.name}: only ${formatQty(l.maxUnits, l.unitsPerPack, l.packLabel)} available`];
    return [];
  });
  const needsRx = cart.items.some((i) => i.needsRx);
  const total = useMemo(() => cart.items.reduce((a, i) => a.plus(D(live.get(i.id)?.mrpPerUnit ?? i.mrpPerUnit ?? 0).times(i.qty)), D(0)), [cart.items, live]);

  if (!cart.items.length) {
    return (
      <div className="py-16 text-center">
        <p className="text-slate-600">Your cart is empty.</p>
        <Link href={base || "/"} className="mt-3 inline-block underline">
          Browse medicines
        </Link>
      </div>
    );
  }

  const place = async () => {
    if (problems.length) return toast(problems[0], "error");
    if (needsRx && !rx.length) return toast("Please add a photo of the prescription", "error");
    if (fulfilment === "DELIVERY" && (!address.trim() || !/^\d{6}$/.test(pincode))) return toast("Enter the delivery address and 6-digit PIN code", "error");
    setBusy(true);
    try {
      const fileIds: string[] = [];
      for (const f of rx) fileIds.push(await uploadFile(f, "rx"));
      await run(
        () =>
          placeOrderAction(p.slug, {
            branchCode: p.branchCode,
            items: cart.items.map((i) => ({ medicineId: i.id, qty: i.qty })),
            fulfilment,
            address: fulfilment === "DELIVERY" ? address : null,
            pincode: fulfilment === "DELIVERY" ? pincode : null,
            prescriptionFileIds: fileIds,
            patientName: patient || null,
            notes: notes || null,
          }),
        {
          refresh: false,
          onOk: (d) => {
            cart.clear();
            router.push(`${base}/orders/${d.orderId}?placed=1`);
          },
        },
      );
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const whatsappMsg = useMemo(() => {
    const lines = cart.items.map(
      (i) => `• ${i.name} — ${formatQty(i.qty, i.unitsPerPack, i.packLabel)} (${formatINR(D(live.get(i.id)?.mrpPerUnit ?? i.mrpPerUnit ?? 0).times(i.qty))})`,
    );
    return `Hello ${p.storeName}, I would like to order:\n\n${lines.join("\n")}\n\nEstimated total: ${formatINR(total)}\n${fulfilment === "DELIVERY" ? "Home delivery" : "Store pickup"}${patient ? `\nPatient: ${patient}` : ""}${address ? `\nAddress: ${address}${pincode ? ` - ${pincode}` : ""}` : ""}${notes ? `\nNote: ${notes}` : ""}`;
  }, [cart.items, live, total, p.storeName, fulfilment, patient, address, pincode, notes]);

  const waLink = p.whatsapp ? `https://wa.me/91${p.whatsapp.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(whatsappMsg)}` : null;

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_360px]">
      <section>
        <h1 className="mb-3 text-xl font-semibold">Your cart</h1>
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {cart.items.map((i) => {
            const l = live.get(i.id);
            const upp = i.unitsPerPack;
            return (
              <li key={i.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <div className="font-medium">{i.name}</div>
                  <div className="text-xs text-slate-500">
                    {formatQty(i.qty, upp, i.packLabel)} · {formatINR(D(l?.mrpPerUnit ?? i.mrpPerUnit ?? 0).times(i.qty))}
                    {i.needsRx ? " · prescription needed" : ""}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button className="btn btn-sm" onClick={() => cart.setQty(i.id, i.qty - upp)} aria-label="Less">
                    −
                  </button>
                  <button className="btn btn-sm" onClick={() => cart.setQty(i.id, Math.min(i.qty + upp, l?.maxUnits ?? Infinity))} aria-label="More">
                    +
                  </button>
                  <button className="btn btn-ghost btn-sm text-slate-400" onClick={() => cart.setQty(i.id, 0)} aria-label={`Remove ${i.name}`}>
                    ✕
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        {problems.length ? (
          <div className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">
            {problems.map((x) => (
              <div key={x}>{x}</div>
            ))}
          </div>
        ) : null}
        <p className="mt-3 text-right text-lg">
          Estimated total <b>{formatINR(total)}</b>
        </p>
        <p className="text-right text-xs text-slate-500">Pay at pickup or on delivery. The pharmacy confirms the final bill.</p>
      </section>

      <aside className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="space-y-3">
          <h2 className="font-bold text-slate-900">Complete your order</h2>
          <p className="text-xs text-slate-500">No login needed — send your cart directly to the pharmacy on WhatsApp or call us.</p>
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 p-1 text-sm" role="radiogroup" aria-label="Pickup or delivery">
            <button role="radio" aria-checked={fulfilment === "PICKUP"} className={`rounded-md py-1.5 font-medium ${fulfilment === "PICKUP" ? "text-white" : "text-slate-600"}`} style={fulfilment === "PICKUP" ? { background: "var(--brand)" } : {}} onClick={() => setFulfilment("PICKUP")}>
              Store pickup
            </button>
            <button
              role="radio"
              aria-checked={fulfilment === "DELIVERY"}
              disabled={!p.pincodes.length}
              className={`rounded-md py-1.5 font-medium disabled:opacity-40 ${fulfilment === "DELIVERY" ? "text-white" : "text-slate-600"}`}
              style={fulfilment === "DELIVERY" ? { background: "var(--brand)" } : {}}
              onClick={() => setFulfilment("DELIVERY")}
            >
              Home delivery
            </button>
          </div>
          <input className="input" placeholder="Your name (optional)" value={patient} onChange={(e) => setPatient(e.target.value)} />
          {fulfilment === "DELIVERY" ? (
            <>
              <textarea className="input h-16" placeholder="Delivery address" value={address} onChange={(e) => setAddress(e.target.value)} />
              <input className="input" placeholder="PIN code" inputMode="numeric" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))} />
            </>
          ) : null}
          <input className="input" placeholder="Note for pharmacist (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />

          {waLink ? (
            <a
              href={waLink}
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-92"
              style={{ backgroundColor: "#16a34a" }}
            >
              Order on WhatsApp
            </a>
          ) : null}
          {p.phone ? (
            <a
              href={`tel:${p.phone}`}
              className="flex w-full items-center justify-center rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Call {p.phone}
            </a>
          ) : null}
        </div>

        {p.customer && p.ordersOpen ? (
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="text-xs text-slate-600">
              Signed in as <b>{p.customer.name ?? p.customer.mobile}</b>
            </div>
            {needsRx ? (
              <label className="block rounded-md border border-dashed border-sky-300 bg-sky-50 p-3 text-sm">
                <span className="font-medium">Prescription photo (required)</span>
                <input type="file" accept="image/*,application/pdf" capture="environment" multiple className="mt-1 block text-xs" onChange={(e) => setRx(Array.from(e.target.files ?? []).slice(0, 5))} />
                {rx.length ? <span className="text-xs text-slate-600">{rx.length} file(s) ready</span> : null}
              </label>
            ) : null}
            <button className="btn btn-lg w-full border-transparent text-white" style={{ background: "var(--brand)" }} disabled={busy || pending || problems.length > 0} onClick={() => void place()}>
              {busy ? "Placing order…" : "Place online order"}
            </button>
          </div>
        ) : p.ordersOpen ? (
          <details className="border-t border-slate-100 pt-3">
            <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-slate-800">
              Prefer online order tracking with mobile OTP?
            </summary>
            <div className="mt-3">
              <LoginBox slug={p.slug} onDone={() => router.refresh()} />
            </div>
          </details>
        ) : null}
      </aside>
    </div>
  );
}
