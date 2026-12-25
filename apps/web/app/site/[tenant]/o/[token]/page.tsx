import { notFound } from "next/navigation";
import { loadOrderForSharing } from "@medstore/core";
import { one, sql, withSystem, withTenant } from "@medstore/db";
import { getStore } from "@/lib/customer";
import { dateTimeIN } from "@/lib/format";

export const metadata = { title: "Purchase order", robots: { index: false } };

/** The link sent to the distributor on WhatsApp: a printable order, found by its unguessable token. */
export default async function DistributorOrderPage({ params }: { params: Promise<{ tenant: string; token: string }> }) {
  const { tenant, token } = await params;
  if (!/^[\w-]{8,40}$/.test(token)) notFound();
  const store = await getStore(tenant);
  const ref = await withSystem((tx) => one<{ id: string }>(tx, sql`SELECT id FROM distributor_orders WHERE tenant_id = ${store.tenantId} AND share_token = ${token}`));
  if (!ref) notFound();
  const { order, items } = await withTenant(store.tenantId, (tx) => loadOrderForSharing(tx, store.tenantId, ref.id));
  return (
    <article className="mx-auto max-w-2xl px-4 py-8 bg-white">
      <h1 className="text-xl font-semibold">Purchase order {order.order_no}</h1>
      <p className="text-sm text-slate-600">
        From <b>{order.tenant_name}</b>, {order.branch_name}
        {order.branch_address ? `, ${order.branch_address}` : ""}
        {order.licence_no ? ` · DL No: ${order.licence_no}` : ""}
      </p>
      <p className="text-sm text-slate-600">
        To <b>{order.supplier_name}</b> · {dateTimeIN(order.sent_at ?? order.created_at)}
      </p>
      <table className="tbl mt-4">
        <thead>
          <tr>
            <th>#</th>
            <th>Item</th>
            <th>Company</th>
            <th className="num">Qty</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i, n) => (
            <tr key={n}>
              <td>{n + 1}</td>
              <td>
                {i.name} {i.strength ?? ""}
              </td>
              <td>{i.manufacturer ?? ""}</td>
              <td className="num">
                {i.qty_packs} {i.pack_label}
                {i.qty_packs === 1 ? "" : "s"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-sm text-slate-500">Please confirm availability and rates on WhatsApp.</p>
    </article>
  );
}
