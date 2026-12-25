import { D, addDays, m2, round2 } from "@medstore/calc";
import { one, rows, sql, type Tx } from "@medstore/db";
import { today } from "./common";

interface Scope {
  tenantId: string;
  branchId: string | null; // null = all branches
}

const branchFilter = (alias: string, branchId: string | null) => (branchId ? sql`AND ${sql.raw(alias)}.branch_id = ${branchId}` : sql``);

/**
 * Profit & loss from values saved at the moment of each sale, so history never
 * changes. Net profit = (sales − returns) − (COGS − returned COGS) − expenses − write-offs.
 */
export async function profitLoss(tx: Tx, scope: Scope, from: string, to: string) {
  // Single round-trip combining sales, returns, expenses, and write-offs.
  const agg = await one<{
    sales_ex_gst: string;
    gst: string;
    net: string;
    cogs: string;
    bills: number;
    discount: string;
    ret_taxable: string;
    ret_cogs: string;
    ret_net: string;
    exp_amount: string;
    writeoff_value: string;
  }>(
    tx,
    sql`SELECT
          coalesce((SELECT sum(s.taxable) FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0) AS sales_ex_gst,
          coalesce((SELECT sum(s.gst) FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0) AS gst,
          coalesce((SELECT sum(s.net) FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0) AS net,
          coalesce((SELECT sum(s.cogs) FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0) AS cogs,
          coalesce((SELECT count(*)::int FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0) AS bills,
          coalesce((SELECT sum(s.discount) FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0) AS discount,
          coalesce((SELECT sum(r.taxable) FROM sale_returns r WHERE r.tenant_id = ${scope.tenantId} ${branchFilter("r", scope.branchId)} AND r.return_date BETWEEN ${from} AND ${to}), 0) AS ret_taxable,
          coalesce((SELECT sum(r.cogs) FROM sale_returns r WHERE r.tenant_id = ${scope.tenantId} ${branchFilter("r", scope.branchId)} AND r.return_date BETWEEN ${from} AND ${to}), 0) AS ret_cogs,
          coalesce((SELECT sum(r.net) FROM sale_returns r WHERE r.tenant_id = ${scope.tenantId} ${branchFilter("r", scope.branchId)} AND r.return_date BETWEEN ${from} AND ${to}), 0) AS ret_net,
          coalesce((SELECT sum(e.amount) FROM expenses e WHERE e.tenant_id = ${scope.tenantId} ${branchFilter("e", scope.branchId)} AND e.expense_date BETWEEN ${from} AND ${to}), 0) AS exp_amount,
          coalesce((SELECT sum(-m.qty_delta * m.unit_cost) FROM stock_moves m WHERE m.tenant_id = ${scope.tenantId} ${branchFilter("m", scope.branchId)} AND m.type IN ('EXPIRE', 'DAMAGE') AND m.bucket = 'SELLABLE' AND (m.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from} AND ${to}), 0) AS writeoff_value`,
  );
  const sales = D(agg?.sales_ex_gst).minus(D(agg?.ret_taxable));
  const cogs = D(agg?.cogs).minus(D(agg?.ret_cogs));
  const gross = sales.minus(cogs);
  const expenses = D(agg?.exp_amount);
  const loss = round2(D(agg?.writeoff_value));
  const netProfit = gross.minus(expenses).minus(loss);
  return {
    from,
    to,
    bills: agg?.bills ?? 0,
    collected: m2(D(agg?.net).minus(D(agg?.ret_net))),
    discount: m2(agg?.discount ?? 0),
    salesExGst: m2(sales),
    returnsExGst: m2(agg?.ret_taxable ?? 0),
    cogs: m2(cogs),
    grossProfit: m2(gross),
    grossMarginPct: sales.isZero() ? "0.00" : m2(gross.dividedBy(sales).times(100)),
    expenses: m2(expenses),
    writeOff: m2(loss),
    netProfit: m2(netProfit),
  };
}

export async function profitByDay(tx: Tx, scope: Scope, from: string, to: string) {
  return rows<{ day: string; sales: string; cogs: string; profit: string; bills: number }>(
    tx,
    sql`SELECT s.bill_date AS day, sum(s.taxable)::numeric(14,2) AS sales, sum(s.cogs)::numeric(14,2) AS cogs,
               (sum(s.taxable) - sum(s.cogs))::numeric(14,2) AS profit, count(*)::int AS bills
        FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)}
          AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}
        GROUP BY s.bill_date ORDER BY s.bill_date`,
  );
}

export async function profitByMedicine(tx: Tx, scope: Scope, from: string, to: string, limit = 50) {
  return rows<{ medicine_id: string; name: string; category: string | null; qty: number; sales: string; cogs: string; profit: string }>(
    tx,
    sql`SELECT m.id AS medicine_id, m.name, m.category, sum(si.qty - si.returned_qty)::int AS qty,
               sum(si.taxable_amount * (si.qty - si.returned_qty) / si.qty)::numeric(14,2) AS sales,
               sum((si.qty - si.returned_qty) * si.unit_cost)::numeric(14,2) AS cogs,
               (sum(si.taxable_amount * (si.qty - si.returned_qty) / si.qty) - sum((si.qty - si.returned_qty) * si.unit_cost))::numeric(14,2) AS profit
        FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN medicines m ON m.id = si.medicine_id
        WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)}
          AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}
        GROUP BY m.id, m.name, m.category ORDER BY profit DESC LIMIT ${limit}`,
  );
}

export async function billsBelowCost(tx: Tx, scope: Scope, from: string, to: string) {
  return rows<{ id: string; bill_no: string; bill_date: string; taxable: string; cogs: string; loss: string }>(
    tx,
    sql`SELECT s.id, s.bill_no, s.bill_date, s.taxable, s.cogs, (s.cogs - s.taxable)::numeric(14,2) AS loss
        FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)}
          AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to} AND s.taxable < s.cogs
        ORDER BY loss DESC LIMIT 100`,
  );
}

/** All Profit & Loss page data in ONE SQL round-trip for minimal latency on remote Postgres. */
export async function reportsBundle(tx: Tx, scope: Scope, from: string, to: string, limit = 25) {
  const r = await one<{
    payload: {
      sales_ex_gst: string;
      gst: string;
      net: string;
      cogs: string;
      bills: number;
      discount: string;
      ret_taxable: string;
      ret_cogs: string;
      ret_net: string;
      exp_amount: string;
      writeoff_value: string;
      days: { day: string; sales: string; cogs: string; profit: string; bills: number }[];
      meds: { medicine_id: string; name: string; category: string | null; qty: number; sales: string; cogs: string; profit: string }[];
      below: { id: string; bill_no: string; bill_date: string; taxable: string; cogs: string; loss: string }[];
    };
  }>(
    tx,
    sql`SELECT json_build_object(
          'sales_ex_gst', coalesce((SELECT sum(s.taxable) FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0)::text,
          'gst', coalesce((SELECT sum(s.gst) FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0)::text,
          'net', coalesce((SELECT sum(s.net) FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0)::text,
          'cogs', coalesce((SELECT sum(s.cogs) FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0)::text,
          'bills', coalesce((SELECT count(*)::int FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0),
          'discount', coalesce((SELECT sum(s.discount) FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}), 0)::text,
          'ret_taxable', coalesce((SELECT sum(r.taxable) FROM sale_returns r WHERE r.tenant_id = ${scope.tenantId} ${branchFilter("r", scope.branchId)} AND r.return_date BETWEEN ${from} AND ${to}), 0)::text,
          'ret_cogs', coalesce((SELECT sum(r.cogs) FROM sale_returns r WHERE r.tenant_id = ${scope.tenantId} ${branchFilter("r", scope.branchId)} AND r.return_date BETWEEN ${from} AND ${to}), 0)::text,
          'ret_net', coalesce((SELECT sum(r.net) FROM sale_returns r WHERE r.tenant_id = ${scope.tenantId} ${branchFilter("r", scope.branchId)} AND r.return_date BETWEEN ${from} AND ${to}), 0)::text,
          'exp_amount', coalesce((SELECT sum(e.amount) FROM expenses e WHERE e.tenant_id = ${scope.tenantId} ${branchFilter("e", scope.branchId)} AND e.expense_date BETWEEN ${from} AND ${to}), 0)::text,
          'writeoff_value', coalesce((SELECT sum(-m.qty_delta * m.unit_cost) FROM stock_moves m WHERE m.tenant_id = ${scope.tenantId} ${branchFilter("m", scope.branchId)} AND m.type IN ('EXPIRE', 'DAMAGE') AND m.bucket = 'SELLABLE' AND (m.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN ${from} AND ${to}), 0)::text,
          'days', coalesce((
            SELECT json_agg(d ORDER BY d.day) FROM (
              SELECT s.bill_date::text AS day, sum(s.taxable)::numeric(14,2)::text AS sales, sum(s.cogs)::numeric(14,2)::text AS cogs,
                     (sum(s.taxable) - sum(s.cogs))::numeric(14,2)::text AS profit, count(*)::int AS bills
              FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)}
                AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}
              GROUP BY s.bill_date
            ) d
          ), '[]'::json),
          'meds', coalesce((
            SELECT json_agg(mm ORDER BY mm.profit_num DESC) FROM (
              SELECT m.id AS medicine_id, m.name, m.category, sum(si.qty - si.returned_qty)::int AS qty,
                     sum(si.taxable_amount * (si.qty - si.returned_qty) / si.qty)::numeric(14,2)::text AS sales,
                     sum((si.qty - si.returned_qty) * si.unit_cost)::numeric(14,2)::text AS cogs,
                     (sum(si.taxable_amount * (si.qty - si.returned_qty) / si.qty) - sum((si.qty - si.returned_qty) * si.unit_cost))::numeric(14,2)::text AS profit,
                     (sum(si.taxable_amount * (si.qty - si.returned_qty) / si.qty) - sum((si.qty - si.returned_qty) * si.unit_cost)) AS profit_num
              FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN medicines m ON m.id = si.medicine_id
              WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)}
                AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}
              GROUP BY m.id, m.name, m.category ORDER BY profit_num DESC LIMIT ${limit}
            ) mm
          ), '[]'::json),
          'below', coalesce((
            SELECT json_agg(b ORDER BY b.loss_num DESC) FROM (
              SELECT s.id, s.bill_no, s.bill_date::text AS bill_date, s.taxable::text AS taxable, s.cogs::text AS cogs,
                     (s.cogs - s.taxable)::numeric(14,2)::text AS loss, (s.cogs - s.taxable) AS loss_num
              FROM sales s WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)}
                AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to} AND s.taxable < s.cogs
              ORDER BY loss_num DESC LIMIT 100
            ) b
          ), '[]'::json)
        ) AS payload`,
  );
  const p = r!.payload;
  const sales = D(p.sales_ex_gst).minus(D(p.ret_taxable));
  const cogs = D(p.cogs).minus(D(p.ret_cogs));
  const gross = sales.minus(cogs);
  const expenses = D(p.exp_amount);
  const loss = round2(D(p.writeoff_value));
  const netProfit = gross.minus(expenses).minus(loss);
  return {
    pl: {
      from,
      to,
      bills: p.bills ?? 0,
      collected: m2(D(p.net).minus(D(p.ret_net))),
      discount: m2(p.discount ?? 0),
      salesExGst: m2(sales),
      returnsExGst: m2(p.ret_taxable ?? 0),
      cogs: m2(cogs),
      grossProfit: m2(gross),
      grossMarginPct: sales.isZero() ? "0.00" : m2(gross.dividedBy(sales).times(100)),
      expenses: m2(expenses),
      writeOff: m2(loss),
      netProfit: m2(netProfit),
    },
    days: p.days,
    meds: p.meds,
    below: p.below,
  };
}

/** Monthly GST summary: output tax on sales (less returns) and input tax on purchases, by rate. Single SQL round-trip. */
export async function gstSummary(tx: Tx, scope: Scope, month: string /* YYYY-MM */) {
  const from = `${month}-01`;
  const [y, mo] = month.split("-").map(Number);
  const to = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
  const r = await one<{
    payload: {
      output: { rate: string; taxable: string; gst: string }[];
      input: { rate: string; taxable: string; gst: string }[];
    };
  }>(
    tx,
    sql`SELECT json_build_object(
          'output', coalesce((
            SELECT json_agg(o ORDER BY o.rate_num) FROM (
              SELECT x.rate::text AS rate, x.rate AS rate_num, sum(x.taxable)::numeric(14,2)::text AS taxable, sum(x.gst)::numeric(14,2)::text AS gst FROM (
                SELECT si.gst_rate AS rate, si.taxable_amount AS taxable, si.gst_amount AS gst
                FROM sale_items si JOIN sales s ON s.id = si.sale_id
                WHERE s.tenant_id = ${scope.tenantId} ${branchFilter("s", scope.branchId)} AND s.status = 'FINAL' AND s.bill_date BETWEEN ${from} AND ${to}
                UNION ALL
                SELECT ri.gst_rate, -ri.taxable_amount, -ri.gst_amount
                FROM sale_return_items ri JOIN sale_returns r ON r.id = ri.return_id
                WHERE r.tenant_id = ${scope.tenantId} ${branchFilter("r", scope.branchId)} AND r.return_date BETWEEN ${from} AND ${to}
              ) x GROUP BY x.rate
            ) o
          ), '[]'::json),
          'input', coalesce((
            SELECT json_agg(i ORDER BY i.rate_num) FROM (
              SELECT pi.gst_rate::text AS rate, pi.gst_rate AS rate_num, sum(pi.taxable)::numeric(14,2)::text AS taxable, sum(pi.gst)::numeric(14,2)::text AS gst
              FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id
              WHERE p.tenant_id = ${scope.tenantId} ${branchFilter("p", scope.branchId)} AND p.status = 'FINAL' AND p.bill_date BETWEEN ${from} AND ${to}
              GROUP BY pi.gst_rate
            ) i
          ), '[]'::json)
        ) AS payload`,
  );
  const output = r?.payload.output ?? [];
  const input = r?.payload.input ?? [];
  const outGst = output.reduce((a, row) => a.plus(D(row.gst)), D(0));
  const inGst = input.reduce((a, row) => a.plus(D(row.gst)), D(0));
  return {
    month,
    output: output.map((row) => ({ ...row, cgst: m2(round2(D(row.gst).dividedBy(2))), sgst: m2(D(row.gst).minus(round2(D(row.gst).dividedBy(2)))) })),
    input,
    outputGst: m2(outGst),
    inputGst: m2(inGst),
    netPayable: m2(outGst.minus(inGst)),
  };
}

/** The owner's morning screen. Executes in ONE single SQL round-trip for minimal latency on remote Postgres. */
export async function dashboard(tx: Tx, ctx: { tenantId: string; branchId: string }, date = today(), includeMoney = true) {
  const d30 = addDays(date, 30);
  const d60 = addDays(date, 60);
  const d90 = addDays(date, 90);

  const r = await one<{
    payload: {
      sales_ex_gst: string;
      sales_net: string;
      sales_cogs: string;
      bills: number;
      ret_taxable: string;
      ret_net: string;
      ret_cogs: string;
      purchases_total: string;
      purchases_count: number;
      scans_count: number;
      expired_batches: number;
      expired_value: string;
      orders: { id: string; order_no: string; status: string; fulfilment: string; estimated_total: string; created_at: string; customer: string | null; mobile: string; needs_rx: boolean; rx_status: string | null; items: number }[];
      low_stock: { id: string; name: string; stock: number; min_stock: number; units_per_pack: number }[];
      low_stock_count: number;
      expiring: { bucket: number; batches: number; value: string }[];
      recent: { id: string; bill_no: string; net: string; customer_name: string | null; created_at: string; status: string; channel: string }[];
    };
  }>(
    tx,
    sql`WITH low AS (
          SELECT m.id, m.name, coalesce(st.qty, 0)::int AS stock, m.min_stock, m.units_per_pack,
                 count(*) OVER ()::int AS total_count,
                 coalesce(st.qty, 0)::float / greatest(m.min_stock, 1) AS ratio
          FROM medicines m
          LEFT JOIN LATERAL (
            SELECT sum(s.qty_sellable) AS qty FROM stock s
            WHERE s.medicine_id = m.id AND s.branch_id = ${ctx.branchId} AND s.expiry_date >= ${date}
          ) st ON true
          WHERE m.tenant_id = ${ctx.tenantId} AND m.is_active AND m.min_stock > 0 AND coalesce(st.qty, 0) <= m.min_stock
        )
        SELECT json_build_object(
          'sales_ex_gst', coalesce((SELECT sum(s.taxable) FROM sales s WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} AND s.status = 'FINAL' AND s.bill_date = ${date}), 0)::text,
          'sales_net', coalesce((SELECT sum(s.net) FROM sales s WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} AND s.status = 'FINAL' AND s.bill_date = ${date}), 0)::text,
          'sales_cogs', coalesce((SELECT sum(s.cogs) FROM sales s WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} AND s.status = 'FINAL' AND s.bill_date = ${date}), 0)::text,
          'bills', coalesce((SELECT count(*)::int FROM sales s WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} AND s.status = 'FINAL' AND s.bill_date = ${date}), 0),
          'ret_taxable', coalesce((SELECT sum(r.taxable) FROM sale_returns r WHERE r.tenant_id = ${ctx.tenantId} AND r.branch_id = ${ctx.branchId} AND r.return_date = ${date}), 0)::text,
          'ret_net', coalesce((SELECT sum(r.net) FROM sale_returns r WHERE r.tenant_id = ${ctx.tenantId} AND r.branch_id = ${ctx.branchId} AND r.return_date = ${date}), 0)::text,
          'ret_cogs', coalesce((SELECT sum(r.cogs) FROM sale_returns r WHERE r.tenant_id = ${ctx.tenantId} AND r.branch_id = ${ctx.branchId} AND r.return_date = ${date}), 0)::text,
          'purchases_total', coalesce((SELECT sum(p.net) FROM purchases p WHERE p.tenant_id = ${ctx.tenantId} AND p.branch_id = ${ctx.branchId} AND p.status = 'FINAL' AND p.bill_date = ${date}), 0)::text,
          'purchases_count', coalesce((SELECT count(*)::int FROM purchases p WHERE p.tenant_id = ${ctx.tenantId} AND p.branch_id = ${ctx.branchId} AND p.status = 'FINAL' AND p.bill_date = ${date}), 0),
          'scans_count', coalesce((SELECT count(*)::int FROM bill_scans bs WHERE bs.tenant_id = ${ctx.tenantId} AND bs.branch_id = ${ctx.branchId} AND bs.status IN ('QUEUED', 'READING', 'NEEDS_REVIEW')), 0),
          'expired_batches', coalesce((SELECT count(*)::int FROM stock s WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} AND s.expiry_date < ${date} AND (s.qty_sellable + s.qty_blocked) > 0), 0),
          'expired_value', coalesce((SELECT sum((s.qty_sellable + s.qty_blocked) * b.unit_cost)::numeric(14,2) FROM stock s JOIN batches b ON b.id = s.batch_id WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} AND s.expiry_date < ${date} AND (s.qty_sellable + s.qty_blocked) > 0), 0)::text,
          'orders', coalesce((
            SELECT json_agg(t ORDER BY t.created_at DESC) FROM (
              SELECT o.id, o.order_no, o.status, o.fulfilment, o.estimated_total::text, o.created_at,
                     c.name AS customer, c.mobile, o.needs_rx, rx.status AS rx_status,
                     (SELECT count(*)::int FROM order_items oi WHERE oi.order_id = o.id) AS items
              FROM online_orders o
              JOIN customers c ON c.id = o.customer_id
              LEFT JOIN prescriptions rx ON rx.id = o.prescription_id
              WHERE o.tenant_id = ${ctx.tenantId} AND o.branch_id = ${ctx.branchId}
                AND o.status IN ('NEW', 'ACCEPTED', 'READY', 'OUT_FOR_DELIVERY')
              ORDER BY o.created_at DESC LIMIT 20
            ) t
          ), '[]'::json),
          'low_stock', coalesce((
            SELECT json_agg(json_build_object('id', l.id, 'name', l.name, 'stock', l.stock, 'min_stock', l.min_stock, 'units_per_pack', l.units_per_pack) ORDER BY l.ratio, l.name)
            FROM (SELECT * FROM low ORDER BY ratio, name LIMIT 15) l
          ), '[]'::json),
          'low_stock_count', coalesce((SELECT total_count FROM low LIMIT 1), 0),
          'expiring', coalesce((
            SELECT json_agg(e ORDER BY e.bucket) FROM (
              SELECT CASE WHEN s.expiry_date <= ${d30} THEN 30 WHEN s.expiry_date <= ${d60} THEN 60 ELSE 90 END AS bucket,
                     count(*)::int AS batches, coalesce(sum(s.qty_sellable * b.unit_cost), 0)::numeric(14,2)::text AS value
              FROM stock s JOIN batches b ON b.id = s.batch_id
              WHERE s.tenant_id = ${ctx.tenantId} AND s.branch_id = ${ctx.branchId} AND s.qty_sellable > 0
                AND s.expiry_date >= ${date} AND s.expiry_date <= ${d90}
              GROUP BY 1
            ) e
          ), '[]'::json),
          'recent', coalesce((
            SELECT json_agg(rec ORDER BY rec.created_at DESC) FROM (
              SELECT id, bill_no, net::text, customer_name, created_at, status, channel
              FROM sales WHERE tenant_id = ${ctx.tenantId} AND branch_id = ${ctx.branchId}
              ORDER BY created_at DESC LIMIT 10
            ) rec
          ), '[]'::json)
        ) AS payload`,
  );

  const p = r!.payload;
  const sales = D(p.sales_ex_gst).minus(D(p.ret_taxable));
  const cogs = D(p.sales_cogs).minus(D(p.ret_cogs));
  const gross = sales.minus(cogs);
  const marginPct = sales.isZero() ? "0.00" : m2(gross.dividedBy(sales).times(100));

  return {
    date,
    sales: { collected: m2(D(p.sales_net).minus(D(p.ret_net))), bills: p.bills },
    profit: includeMoney ? { gross: m2(gross), marginPct } : null,
    purchases: includeMoney ? { total: m2(p.purchases_total), count: p.purchases_count } : null,
    orders: p.orders,
    billsToReview: p.scans_count,
    lowStock: p.low_stock,
    lowStockCount: p.low_stock_count,
    expiring: [30, 60, 90].map((b) => p.expiring.find((e) => e.bucket === b) ?? { bucket: b, batches: 0, value: "0.00" }),
    expired: { batches: p.expired_batches, value: includeMoney ? p.expired_value : null },
    recent: p.recent,
  };
}
