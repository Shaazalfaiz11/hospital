import { notFound } from "next/navigation";
import { D, type Decimal, formatExpiry, formatINR, m2 } from "@medstore/calc";
import { one, sql, withTenant } from "@medstore/db";
import { requireStaff } from "@/lib/session";
import { dateIN, timeIN } from "@/lib/format";
import { AutoPrint } from "../../AutoPrint";

export const metadata = { title: "Bill" };

export default async function PrintBill({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ auto?: string; size?: string }> }) {
  const ctx = await requireStaff("sales.create");
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        sale: {
          id: string; bill_no: string; bill_date: string; created_at: string; channel: string; status: string; customer_name: string | null; customer_mobile: string | null;
          doctor_name: string | null; doctor_address: string | null; gross: string; discount: string; taxable: string; gst: string; cgst: string; sgst: string; round_off: string; net: string;
          branch_id: string; created_by: string | null; cancel_reason: string | null;
        } | null;
        items: { name: string; units_per_pack: number; batch_no: string; expiry_date: string; qty: number; mrp_per_unit: string; discount_pct: string; net_amount: string; gst_rate: string; taxable_amount: string; gst_amount: string; hsn: string | null; schedule: string }[];
        payments: { mode: string; amount: string }[];
        shop: { name: string; gstin: string | null; branch_name: string; address: string | null; phone: string | null; footer: string | null } | null;
        licences: { form_type: string; number: string }[];
        pharmacist: { full_name: string; reg_no: string } | null;
        billedBy: { name: string } | null;
      };
    }>(
      tx,
      sql`WITH sl AS (SELECT * FROM sales WHERE tenant_id = ${ctx.tenantId} AND id = ${id})
          SELECT json_build_object(
            'sale', (SELECT to_json(sl) FROM sl),
            'items', coalesce((
              SELECT json_agg(json_build_object(
                'name', m.name, 'units_per_pack', m.units_per_pack, 'hsn', m.hsn, 'schedule', m.schedule,
                'batch_no', b.batch_no, 'expiry_date', b.expiry_date::text, 'qty', si.qty,
                'mrp_per_unit', si.mrp_per_unit::text, 'discount_pct', si.discount_pct::text,
                'net_amount', si.net_amount::text, 'gst_rate', si.gst_rate::text,
                'taxable_amount', si.taxable_amount::text, 'gst_amount', si.gst_amount::text
              ) ORDER BY si.id)
              FROM sale_items si JOIN medicines m ON m.id = si.medicine_id JOIN batches b ON b.id = si.batch_id
              WHERE si.sale_id = ${id}
            ), '[]'::json),
            'payments', coalesce((SELECT json_agg(json_build_object('mode', mode, 'amount', amount::text)) FROM sale_payments WHERE sale_id = ${id}), '[]'::json),
            'shop', (
              SELECT json_build_object('name', t.name, 'gstin', t.gstin, 'branch_name', b.name, 'address', b.address, 'phone', b.phone, 'footer', st.bill_footer)
              FROM sl JOIN tenants t ON t.id = sl.tenant_id JOIN branches b ON b.id = sl.branch_id LEFT JOIN settings st ON st.tenant_id = t.id
            ),
            'licences', coalesce((
              SELECT json_agg(json_build_object('form_type', l.form_type, 'number', l.number) ORDER BY l.form_type)
              FROM sl JOIN licences l ON l.branch_id = sl.branch_id
            ), '[]'::json),
            'pharmacist', (
              SELECT json_build_object('full_name', p.full_name, 'reg_no', p.reg_no)
              FROM sl JOIN pharmacists p ON p.branch_id = sl.branch_id AND p.is_appointed
              ORDER BY p.created_at LIMIT 1
            ),
            'billedBy', (SELECT json_build_object('name', u.name) FROM sl JOIN users u ON u.id = sl.created_by)
          ) AS payload`,
    );
    const p = r?.payload;
    if (!p?.sale || !p.shop) return null;
    return { sale: p.sale, items: p.items, payments: p.payments, shop: p.shop, licences: p.licences, pharmacist: p.pharmacist, billedBy: p.billedBy };
  });
  if (!data) notFound();
  const { sale, items, payments, shop, licences, pharmacist, billedBy } = data;
  const byRate = new Map<string, { taxable: Decimal; gst: Decimal }>();
  for (const it of items) {
    const r = byRate.get(it.gst_rate) ?? { taxable: D(0), gst: D(0) };
    byRate.set(it.gst_rate, { taxable: r.taxable.plus(it.taxable_amount), gst: r.gst.plus(it.gst_amount) });
  }
  const wide = sp.size === "a5";
  return (
    <div className={`mx-auto bg-white p-3 text-[12px] leading-snug text-black ${wide ? "max-w-[148mm]" : "max-w-[80mm]"}`}>
      <style>{`@page { size: ${wide ? "A5" : "80mm auto"}; margin: 4mm; } body { background: white; }`}</style>
      {sp.auto ? <AutoPrint /> : null}
      <div className="text-center">
        <div className="text-[15px] font-bold">{shop.name}</div>
        {shop.address ? <div>{shop.address}</div> : null}
        {shop.phone ? <div>Ph: {shop.phone}</div> : null}
        {shop.gstin ? <div>GSTIN: {shop.gstin}</div> : null}
        {licences.length ? <div>DL: {licences.map((l) => `${l.form_type} ${l.number}`).join(", ")}</div> : null}
        <div className="mt-1 border-y border-dashed border-black py-0.5 font-semibold">{sale.status === "CANCELLED" ? "CANCELLED BILL" : "TAX INVOICE"}</div>
      </div>
      <div className="mt-1 flex justify-between">
        <span>Bill: {sale.bill_no}</span>
        <span>
          {dateIN(sale.bill_date)} {timeIN(sale.created_at)}
        </span>
      </div>
      {sale.customer_name || sale.customer_mobile ? (
        <div>
          Patient: {sale.customer_name ?? ""} {sale.customer_mobile ? `(${sale.customer_mobile})` : ""}
        </div>
      ) : null}
      {sale.doctor_name ? (
        <div>
          Dr: {sale.doctor_name}
          {sale.doctor_address ? `, ${sale.doctor_address}` : ""}
        </div>
      ) : null}
      <table className="mt-1 w-full border-t border-dashed border-black">
        <thead>
          <tr className="text-left">
            <th className="py-0.5 font-semibold">Item</th>
            <th className="text-right font-semibold">Qty</th>
            <th className="text-right font-semibold">MRP</th>
            <th className="text-right font-semibold">Amt</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it, i) => (
            <tr key={i} className="align-top">
              <td className="py-0.5 pr-1">
                {it.name}
                {it.schedule !== "NONE" ? ` [${it.schedule}]` : ""}
                <div className="text-[10px]">
                  B:{it.batch_no} E:{formatExpiry(it.expiry_date)}
                  {wide && it.hsn ? ` HSN:${it.hsn}` : ""} GST {Number(it.gst_rate)}%{Number(it.discount_pct) ? ` Disc ${Number(it.discount_pct)}%` : ""}
                </div>
              </td>
              <td className="text-right">{it.qty}</td>
              <td className="text-right">{D(it.mrp_per_unit).toFixed(2)}</td>
              <td className="text-right">{m2(it.net_amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-1 space-y-0.5 border-t border-dashed border-black pt-1">
        <Row label="MRP total" value={formatINR(sale.gross)} />
        {D(sale.discount).gt(0) ? <Row label="Discount" value={`− ${formatINR(sale.discount)}`} /> : null}
        {!D(sale.round_off).isZero() ? <Row label="Round off" value={m2(sale.round_off)} /> : null}
        <div className="flex justify-between text-[14px] font-bold">
          <span>NET AMOUNT</span>
          <span>{formatINR(sale.net)}</span>
        </div>
        {payments.length ? <Row label="Paid by" value={payments.map((p) => `${p.mode} ${formatINR(p.amount)}`).join(", ")} /> : null}
      </div>
      <table className="mt-1 w-full border-t border-dashed border-black text-[10px]">
        <thead>
          <tr className="text-left">
            <th className="font-semibold">GST%</th>
            <th className="text-right font-semibold">Taxable</th>
            <th className="text-right font-semibold">CGST</th>
            <th className="text-right font-semibold">SGST</th>
          </tr>
        </thead>
        <tbody>
          {[...byRate.entries()].map(([rate, v]) => {
            const half = v.gst.dividedBy(2).toDecimalPlaces(2);
            return (
              <tr key={rate}>
                <td>{Number(rate)}%</td>
                <td className="text-right">{m2(v.taxable)}</td>
                <td className="text-right">{m2(half)}</td>
                <td className="text-right">{m2(v.gst.minus(half))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mt-2 text-center text-[10px]">
        {pharmacist ? (
          <div>
            Pharmacist: {pharmacist.full_name} (Reg. {pharmacist.reg_no})
          </div>
        ) : null}
        {billedBy ? <div>Billed by {billedBy.name}</div> : null}
        <div className="mt-1">{shop.footer ?? "Get well soon. Medicines once sold are returnable within 7 days with bill, if unopened."}</div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
