import Link from "next/link";
import { isPathSiteMode } from "@medstore/core";
import { rows, sql, withTenant } from "@medstore/db";
import { getCustomer, getStore } from "@/lib/customer";
import { ORDER_STATUS_LABEL, dateTimeIN, inr } from "@/lib/format";
import { LoginBox } from "../LoginBox";
import { LogoutButton } from "./OrderLive";

export const metadata = { title: "My orders" };

export default async function MyOrders({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const store = await getStore(tenant);
  const customer = await getCustomer(store.tenantId);
  if (!customer) {
    return (
      <div className="mx-auto max-w-sm px-4 py-10">
        <h1 className="mb-4 text-xl font-semibold">Log in with your mobile</h1>
        <LoginBox slug={tenant} />
      </div>
    );
  }
  const list = await withTenant(store.tenantId, (tx) =>
    rows<{ id: string; order_no: string; status: string; created_at: string; estimated_total: string; net: string | null }>(
      tx,
      sql`SELECT o.id, o.order_no, o.status, o.created_at, o.estimated_total, s.net FROM online_orders o LEFT JOIN sales s ON s.id = o.sale_id
          WHERE o.tenant_id = ${store.tenantId} AND o.customer_id = ${customer.id} ORDER BY o.created_at DESC LIMIT 50`,
    ),
  );
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">My orders</h1>
        <LogoutButton slug={tenant} />
      </div>
      {list.length === 0 ? (
        <p className="py-10 text-center text-slate-500">
          No orders yet.{" "}
          <Link href={isPathSiteMode() ? `/site/${tenant}` : "/"} className="underline">
            Start shopping
          </Link>
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {list.map((o) => (
            <li key={o.id}>
              <Link href={`${isPathSiteMode() ? `/site/${tenant}` : ""}/orders/${o.id}`} className="flex items-center justify-between p-3 hover:bg-slate-50">
                <div>
                  <div className="font-medium">{o.order_no}</div>
                  <div className="text-xs text-slate-500">{dateTimeIN(o.created_at)}</div>
                </div>
                <div className="text-right text-sm">
                  <div>{ORDER_STATUS_LABEL[o.status] ?? o.status}</div>
                  <div className="text-slate-500">{inr(o.net ?? o.estimated_total)}</div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
