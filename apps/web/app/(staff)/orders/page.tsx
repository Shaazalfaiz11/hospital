import Link from "next/link";
import { storage, today } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { Badge, Card, Empty, PageHeader, statusTone } from "@/components/ui";
import { ORDER_STATUS_LABEL, dateTimeIN, inr, shortQty } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";
import { OrderPanel } from "./OrderPanel";

export const metadata = { title: "Online orders" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ open?: string; view?: string }> }) {
  const ctx = await requireStaff("orders.manage");
  const sp = await searchParams;
  const view = sp.view === "closed" ? "closed" : "open";
  const requestedOpen = sp.open && /^[0-9a-f-]{36}$/.test(sp.open) ? sp.open : null;
  const date = today();

  const raw = await withTenant(ctx.tenantId, async (tx) => {
    const statusFilter =
      view === "open"
        ? sql`o.status IN ('NEW', 'ACCEPTED', 'READY', 'OUT_FOR_DELIVERY')`
        : sql`o.status NOT IN ('NEW', 'ACCEPTED', 'READY', 'OUT_FOR_DELIVERY') AND o.created_at > ${date}::date - 30`;
    const r = await one<{
      payload: {
        list: { id: string; order_no: string; status: string; fulfilment: string; estimated_total: string; created_at: string; customer: string | null; mobile: string; needs_rx: boolean; rx_status: string | null }[];
        detail: {
          o: {
            id: string; order_no: string; status: string; fulfilment: string; address: string | null; pincode: string | null; patient_name: string | null; notes: string | null;
            estimated_total: string; created_at: string; customer: string | null; mobile: string; needs_rx: boolean; prescription_id: string | null; rx_status: string | null;
            doctor_name: string | null; sale_id: string | null; bill_no: string | null; net: string | null; reject_reason: string | null; payment_mode: string | null;
          };
          items: { medicine_id: string; name: string; schedule: string; qty: number; mrp_per_unit: string; units_per_pack: number; stock: number }[];
          pages: { storage_key: string | null; mime: string }[];
        } | null;
      };
    }>(
      tx,
      sql`WITH ord_list AS (
            SELECT o.id, o.order_no, o.status, o.fulfilment, o.estimated_total::text AS estimated_total, o.created_at,
                   c.name AS customer, c.mobile, o.needs_rx, rx.status AS rx_status, (o.status = 'NEW') AS is_new
            FROM online_orders o JOIN customers c ON c.id = o.customer_id LEFT JOIN prescriptions rx ON rx.id = o.prescription_id
            WHERE o.tenant_id = ${ctx.tenantId} AND o.branch_id = ${ctx.branchId} AND ${statusFilter}
            ORDER BY (o.status = 'NEW') DESC, o.created_at DESC LIMIT 200
          ),
          picked AS (
            SELECT coalesce(
              (SELECT id FROM ord_list WHERE id = ${requestedOpen}::uuid),
              (SELECT id FROM ord_list ORDER BY is_new DESC, created_at DESC LIMIT 1)
            ) AS id
          )
          SELECT json_build_object(
            'list', coalesce((SELECT json_agg(json_build_object('id', id, 'order_no', order_no, 'status', status, 'fulfilment', fulfilment, 'estimated_total', estimated_total, 'created_at', created_at, 'customer', customer, 'mobile', mobile, 'needs_rx', needs_rx, 'rx_status', rx_status) ORDER BY is_new DESC, created_at DESC) FROM ord_list), '[]'::json),
            'detail', (
              SELECT json_build_object(
                'o', (
                  SELECT json_build_object(
                    'id', o.id, 'order_no', o.order_no, 'status', o.status, 'fulfilment', o.fulfilment,
                    'address', o.address, 'pincode', o.pincode, 'patient_name', o.patient_name, 'notes', o.notes,
                    'estimated_total', o.estimated_total::text, 'created_at', o.created_at, 'customer', c.name, 'mobile', c.mobile,
                    'needs_rx', o.needs_rx, 'prescription_id', o.prescription_id, 'rx_status', rx.status,
                    'doctor_name', rx.doctor_name, 'sale_id', o.sale_id, 'bill_no', s.bill_no, 'net', s.net::text,
                    'reject_reason', o.reject_reason, 'payment_mode', o.payment_mode
                  )
                  FROM online_orders o JOIN customers c ON c.id = o.customer_id LEFT JOIN prescriptions rx ON rx.id = o.prescription_id LEFT JOIN sales s ON s.id = o.sale_id
                  WHERE o.tenant_id = ${ctx.tenantId} AND o.id = picked.id
                ),
                'items', coalesce((
                  SELECT json_agg(it ORDER BY it.name) FROM (
                    SELECT i.medicine_id, m.name, m.schedule, i.qty, i.mrp_per_unit::text AS mrp_per_unit, m.units_per_pack,
                           coalesce((SELECT sum(s.qty_sellable) FROM stock s WHERE s.medicine_id = m.id AND s.branch_id = ${ctx.branchId} AND s.expiry_date >= ${date}), 0)::int AS stock
                    FROM order_items i JOIN medicines m ON m.id = i.medicine_id WHERE i.order_id = picked.id
                  ) it
                ), '[]'::json),
                'pages', coalesce((
                  SELECT json_agg(json_build_object('storage_key', f.storage_key, 'mime', f.mime) ORDER BY p.page_no)
                  FROM online_orders o
                  JOIN prescription_pages p ON p.prescription_id = o.prescription_id
                  JOIN files f ON f.id = p.file_id AND f.tenant_id = o.tenant_id AND f.uploaded
                  WHERE o.tenant_id = ${ctx.tenantId} AND o.id = picked.id AND o.prescription_id IS NOT NULL
                ), '[]'::json)
              )
              FROM picked WHERE picked.id IS NOT NULL
            )
          ) AS payload`,
    );
    return r!.payload;
  });

  const rxFiles = raw.detail
    ? await Promise.all(
        raw.detail.pages.map(async (p) => ({
          url: p.storage_key ? await storage.presignGet(p.storage_key, "private", 900) : null,
          mime: p.mime,
        })),
      )
    : [];
  const data = {
    list: raw.list,
    detail: raw.detail ? { o: raw.detail.o, items: raw.detail.items, rxFiles } : null,
  };

  return (
    <>
      <PageHeader
        title="Online orders"
        sub="New orders ring on every screen. Accepting makes the bill automatically."
        actions={
          <div className="flex rounded-md border border-slate-300 bg-white p-0.5 text-sm">
            <Link href="/orders" className={`rounded px-3 py-1 ${view === "open" ? "bg-brand-700 text-white" : ""}`}>
              Open
            </Link>
            <Link href="/orders?view=closed" className={`rounded px-3 py-1 ${view === "closed" ? "bg-brand-700 text-white" : ""}`}>
              Last 30 days
            </Link>
          </div>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
        <Card>
          {data.list.length === 0 ? (
            <Empty>{view === "open" ? "No open orders right now." : "No closed orders in the last 30 days."}</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.list.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/orders?${view === "closed" ? "view=closed&" : ""}open=${o.id}`}
                    className={`block px-4 py-3 text-sm hover:bg-slate-50 ${data.detail?.o.id === o.id ? "bg-brand-50" : ""}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{o.order_no}</span>
                      <Badge tone={statusTone(o.status)}>{ORDER_STATUS_LABEL[o.status] ?? o.status}</Badge>
                    </div>
                    <div className="mt-0.5 flex justify-between text-xs text-slate-500">
                      <span>
                        {o.customer ?? o.mobile} · {o.fulfilment === "DELIVERY" ? "Delivery" : "Pickup"}
                        {o.needs_rx ? ` · Rx ${o.rx_status === "VERIFIED" ? "✓" : "pending"}` : ""}
                      </span>
                      <span>{inr(o.estimated_total)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {data.detail ? (
          <Card
            title={
              <span className="flex items-center gap-2">
                Order {data.detail.o.order_no} <Badge tone={statusTone(data.detail.o.status)}>{ORDER_STATUS_LABEL[data.detail.o.status]}</Badge>
              </span>
            }
            actions={<span className="text-xs text-slate-500">{dateTimeIN(data.detail.o.created_at)}</span>}
          >
            <div className="grid gap-4 p-4 md:grid-cols-2">
              <div className="text-sm">
                <div className="text-xs text-slate-500">Customer</div>
                <div className="font-medium">{data.detail.o.customer ?? "—"}</div>
                <a href={`tel:${data.detail.o.mobile}`} className="link">
                  {data.detail.o.mobile}
                </a>
                {data.detail.o.patient_name ? <div>Patient: {data.detail.o.patient_name}</div> : null}
              </div>
              <div className="text-sm">
                <div className="text-xs text-slate-500">{data.detail.o.fulfilment === "DELIVERY" ? "Deliver to" : "Store pickup"}</div>
                {data.detail.o.fulfilment === "DELIVERY" ? (
                  <div>
                    {data.detail.o.address} {data.detail.o.pincode}
                  </div>
                ) : (
                  <div>Customer will collect</div>
                )}
                {data.detail.o.notes ? <div className="mt-1 text-xs whitespace-pre-line text-slate-600">{data.detail.o.notes}</div> : null}
              </div>
            </div>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th className="num">Qty</th>
                  <th className="num">In stock</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.detail.items.map((i) => (
                  <tr key={i.medicine_id} className={i.qty === 0 ? "text-slate-400 line-through" : ""}>
                    <td>
                      {i.name} {i.schedule !== "NONE" ? <Badge tone="amber">Sch {i.schedule}</Badge> : null}
                    </td>
                    <td className="num">{shortQty(i.qty, i.units_per_pack)}</td>
                    <td className={`num ${i.stock < i.qty ? "font-medium text-red-700" : "text-slate-500"}`}>{shortQty(i.stock, i.units_per_pack)}</td>
                    <td className="num">{inr(Number(i.mrp_per_unit) * i.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-end px-4 py-2 text-sm font-semibold">
              {data.detail.o.net ? `Bill ${data.detail.o.bill_no}: ${inr(data.detail.o.net)}` : `Estimate ${inr(data.detail.o.estimated_total)}`}
            </div>
            <OrderPanel
              order={{
                id: data.detail.o.id,
                status: data.detail.o.status,
                fulfilment: data.detail.o.fulfilment,
                needsRx: data.detail.o.needs_rx,
                prescriptionId: data.detail.o.prescription_id,
                rxStatus: data.detail.o.rx_status,
                doctorName: data.detail.o.doctor_name,
                saleId: data.detail.o.sale_id,
                rejectReason: data.detail.o.reject_reason,
              }}
              items={data.detail.items.map((i) => ({ medicineId: i.medicine_id, name: i.name, qty: i.qty, stock: i.stock }))}
              rxFiles={data.detail.rxFiles.filter((f) => f.url) as { url: string; mime: string }[]}
              canVerify={can(ctx.role, "prescriptions.verify")}
            />
          </Card>
        ) : null}
      </div>
    </>
  );
}
