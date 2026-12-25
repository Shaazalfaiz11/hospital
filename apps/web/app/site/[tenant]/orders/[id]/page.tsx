import Link from "next/link";
import { notFound } from "next/navigation";
import { isPathSiteMode } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { getCustomer, getStore } from "@/lib/customer";
import { ORDER_STATUS_LABEL, dateTimeIN, inr, shortQty } from "@/lib/format";
import { CancelMine, Poll } from "../OrderLive";

export const metadata = { title: "Order status" };

const STEPS = ["NEW", "ACCEPTED", "READY", "COMPLETED"];

export default async function OrderStatus({ params, searchParams }: { params: Promise<{ tenant: string; id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const { tenant, id } = await params;
  const placed = (await searchParams).placed;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const store = await getStore(tenant);
  const customer = await getCustomer(store.tenantId);
  if (!customer) {
    return (
      <p className="py-10 text-center">
        <Link href={`${isPathSiteMode() ? `/site/${tenant}` : ""}/orders`} className="underline">
          Log in
        </Link>{" "}
        to see this order.
      </p>
    );
  }
  const d = await withTenant(store.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        o: { order_no: string; status: string; fulfilment: string; created_at: string; estimated_total: string; handover_otp: string | null; reject_reason: string | null; needs_rx: boolean; rx_status: string | null; net: string | null; bill_no: string | null; address: string | null } | null;
        items: { name: string; qty: number; units_per_pack: number; mrp_per_unit: string }[];
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'o', (
              SELECT json_build_object(
                'order_no', o.order_no, 'status', o.status, 'fulfilment', o.fulfilment, 'created_at', o.created_at,
                'estimated_total', o.estimated_total::text, 'handover_otp', o.handover_otp, 'reject_reason', o.reject_reason,
                'needs_rx', o.needs_rx, 'rx_status', rx.status, 'net', s.net::text, 'bill_no', s.bill_no, 'address', o.address
              )
              FROM online_orders o LEFT JOIN prescriptions rx ON rx.id = o.prescription_id LEFT JOIN sales s ON s.id = o.sale_id
              WHERE o.tenant_id = ${store.tenantId} AND o.id = ${id} AND o.customer_id = ${customer.id}
            ),
            'items', coalesce((
              SELECT json_agg(json_build_object('name', m.name, 'qty', i.qty, 'units_per_pack', m.units_per_pack, 'mrp_per_unit', i.mrp_per_unit::text) ORDER BY m.name)
              FROM order_items i JOIN medicines m ON m.id = i.medicine_id WHERE i.order_id = ${id}
            ), '[]'::json)
          ) AS payload`,
    );
    return r?.payload.o ? { o: r.payload.o, items: r.payload.items } : null;
  });
  if (!d) notFound();
  const { o, items } = d;
  const closed = ["COMPLETED", "REJECTED", "CANCELLED"].includes(o.status);
  const steps = o.fulfilment === "DELIVERY" ? ["NEW", "ACCEPTED", "OUT_FOR_DELIVERY", "COMPLETED"] : STEPS;
  const at = steps.indexOf(o.status);
  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      {!closed ? <Poll seconds={15} /> : null}
      {placed ? <p className="mb-4 rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">Order placed! The pharmacy will confirm it shortly. You will also get an SMS.</p> : null}
      <h1 className="text-xl font-semibold">Order {o.order_no}</h1>
      <p className="text-sm text-slate-500">{dateTimeIN(o.created_at)} · {o.fulfilment === "DELIVERY" ? `Delivery to ${o.address ?? ""}` : "Store pickup"}</p>

      {o.status === "REJECTED" || o.status === "CANCELLED" ? (
        <p className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {ORDER_STATUS_LABEL[o.status]}
          {o.reject_reason ? `: ${o.reject_reason}` : ""}
        </p>
      ) : (
        <ol className="mt-5 grid grid-cols-4 gap-1 text-center text-xs">
          {steps.map((s, i) => (
            <li key={s}>
              <div className={`mx-auto mb-1 h-2 rounded ${i <= at ? "" : "bg-slate-200"}`} style={i <= at ? { background: "var(--brand)" } : {}} />
              <span className={i <= at ? "font-medium" : "text-slate-400"}>{ORDER_STATUS_LABEL[s]}</span>
            </li>
          ))}
        </ol>
      )}

      {o.needs_rx && o.status === "NEW" ? (
        <p className="mt-4 text-sm text-slate-600">Prescription: {o.rx_status === "VERIFIED" ? "checked by the pharmacist ✓" : o.rx_status === "REJECTED" ? "not accepted — the store will call you" : "waiting for the pharmacist to check"}</p>
      ) : null}

      {o.handover_otp && ["ACCEPTED", "READY", "OUT_FOR_DELIVERY"].includes(o.status) ? (
        <div className="mt-5 rounded-lg border-2 border-dashed p-4 text-center" style={{ borderColor: "var(--brand)" }}>
          <div className="text-sm text-slate-600">Show this code when you collect your medicines</div>
          <div className="mt-1 text-3xl font-bold tracking-[0.4em]">{o.handover_otp}</div>
        </div>
      ) : null}

      <ul className="mt-5 divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
        {items.map((i, n) => (
          <li key={n} className={`flex justify-between p-3 ${i.qty === 0 ? "text-slate-400 line-through" : ""}`}>
            <span>
              {i.name} × {shortQty(i.qty, i.units_per_pack)}
            </span>
            <span>{inr(Number(i.mrp_per_unit) * i.qty)}</span>
          </li>
        ))}
        <li className="flex justify-between p-3 font-semibold">
          <span>{o.net ? `Bill ${o.bill_no}` : "Estimated total"}</span>
          <span>{inr(o.net ?? o.estimated_total)}</span>
        </li>
      </ul>
      {o.status === "NEW" ? <CancelMine slug={tenant} id={id} /> : null}
      <Link href={`${isPathSiteMode() ? `/site/${tenant}` : ""}/orders`} className="mt-6 inline-block text-sm underline">
        All my orders
      </Link>
    </div>
  );
}
