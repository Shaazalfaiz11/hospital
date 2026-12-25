import Link from "next/link";
import { dashboard } from "@medstore/core";
import { withTenant } from "@medstore/db";
import {
  IconAlert,
  IconCart,
  IconClock,
  IconPackage,
  IconPill,
  IconPos,
  IconQr,
  IconRupee,
  IconScan,
  IconTrendingUp,
  IconTruck,
} from "@/components/icons";
import { Badge, Card, Empty, PageHeader, Stat, statusTone } from "@/components/ui";
import { ORDER_STATUS_LABEL, dateIN, inr, shortQty, timeIN } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const ctx = await requireStaff();
  const sp = await searchParams;
  const money = can(ctx.role, "dashboard.money");
  const d = await withTenant(ctx.tenantId, (tx) => dashboard(tx, ctx, undefined, money));
  const newOrders = d.orders.filter((o) => o.status === "NEW");
  const expiringTotal = d.expiring.reduce((acc, e) => acc + e.batches, 0);

  const quickActions = [
    { href: "/pos", label: "New Bill", icon: <IconPos className="h-5 w-5" />, box: "bg-accent text-[#003032]", show: can(ctx.role, "sales.create") },
    { href: "/medicines?add=1", label: "Add Medicine", icon: <IconPill className="h-5 w-5" />, box: "bg-accent text-[#003032]", show: can(ctx.role, "stock.view") },
    { href: "/purchases/scan", label: "Scan Bill", icon: <IconScan className="h-5 w-5" />, box: "bg-[#3b82f6] text-white", show: can(ctx.role, "purchases.manage") },
    { href: "/orders", label: "Online Orders", icon: <IconCart className="h-5 w-5" />, box: "bg-[#2dbe68] text-white", show: can(ctx.role, "orders.manage") },
    { href: "/website", label: "Website & QR", icon: <IconQr className="h-5 w-5" />, box: "bg-[#f59e0b] text-white", show: can(ctx.role, "website.manage") },
    { href: "/stock?view=expiry", label: "Expiry Alerts", icon: <IconAlert className="h-5 w-5" />, box: "bg-[#ef4444] text-white", show: can(ctx.role, "stock.view") },
  ].filter((a) => a.show);

  // Build real SVG donut segments for batch expiry breakdown
  const segments = [
    ...(d.expired.batches > 0 ? [{ label: "Expired", value: d.expired.batches, color: "#ef4444" }] : []),
    ...d.expiring.map((e, i) => ({
      label: `≤ ${e.bucket} days`,
      value: e.batches,
      color: i === 0 ? "#f59e0b" : i === 1 ? "#3b82f6" : "#c9f15a",
    })),
  ];
  const donutTotal = segments.reduce((s, x) => s + x.value, 0);
  const R = 42;
  const C = 2 * Math.PI * R;
  let offset = 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Good ${greeting()}, ${ctx.userName.split(" ")[0]}`}
        sub={`${ctx.branchName} · ${dateIN(d.date)}`}
        actions={
          <Link href="/pos" className="btn btn-primary">
            <IconPos className="h-4 w-4" />
            New bill
            <span className="rounded bg-[#003032]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold">F2</span>
          </Link>
        }
      />
      {sp.denied ? (
        <p className="rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-sm text-warning">
          You do not have access to that page.
        </p>
      ) : null}

      {/* Quick Actions row (PharmaLy style) */}
      {quickActions.length > 0 ? (
        <Card title="Quick Actions">
          <div className="grid grid-cols-3 gap-3 p-5 sm:grid-cols-6">
            {quickActions.map((a) => (
              <Link
                key={a.href}
                href={a.href}
                className="group flex flex-col items-center gap-2 rounded-xl border border-transparent p-3 text-center transition hover:border-border hover:bg-muted/60"
              >
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl shadow-xs transition group-hover:scale-105 ${a.box}`}>
                  {a.icon}
                </div>
                <span className="text-xs font-semibold text-foreground">{a.label}</span>
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat
          label="Today's sales"
          value={inr(d.sales.collected)}
          sub={`${d.sales.bills} bill${d.sales.bills === 1 ? "" : "s"}`}
          href="/sales"
          icon={<IconRupee className="h-5 w-5" />}
          iconTone="green"
        />
        {d.profit ? (
          <Stat
            label="Today's profit"
            value={inr(d.profit.gross)}
            sub={`${d.profit.marginPct}% margin`}
            href="/reports"
            icon={<IconTrendingUp className="h-5 w-5" />}
            iconTone="lime"
          />
        ) : (
          <Stat
            label="Online orders waiting"
            value={newOrders.length}
            sub="Needs confirmation"
            href="/orders"
            tone={newOrders.length ? "warn" : undefined}
            icon={<IconCart className="h-5 w-5" />}
            iconTone={newOrders.length ? "amber" : "blue"}
          />
        )}
        {d.purchases ? (
          <Stat
            label="Purchases today"
            value={inr(d.purchases.total)}
            sub={`${d.purchases.count} bill${d.purchases.count === 1 ? "" : "s"}`}
            href="/purchases"
            icon={<IconTruck className="h-5 w-5" />}
            iconTone="blue"
          />
        ) : (
          <Stat
            label="Low stock items"
            value={d.lowStockCount}
            sub="Below minimum level"
            href="/distributor"
            tone={d.lowStockCount ? "warn" : undefined}
            icon={<IconPackage className="h-5 w-5" />}
            iconTone="amber"
          />
        )}
        <Stat
          label="Bills to review"
          value={d.billsToReview}
          sub="Scanned distributor bills"
          href="/purchases/scan"
          tone={d.billsToReview ? "warn" : undefined}
          icon={<IconScan className="h-5 w-5" />}
          iconTone={d.billsToReview ? "amber" : "slate"}
        />

        <Stat
          label="Low stock"
          value={d.lowStockCount}
          sub="Order from distributor"
          href="/distributor"
          tone={d.lowStockCount ? "warn" : undefined}
          icon={<IconPackage className="h-5 w-5" />}
          iconTone={d.lowStockCount ? "amber" : "green"}
        />
        <Stat
          label="Expiring soon"
          value={expiringTotal}
          sub="Upcoming batch windows"
          href="/stock?view=expiry"
          tone={expiringTotal ? "warn" : undefined}
          icon={<IconClock className="h-5 w-5" />}
          iconTone={expiringTotal ? "amber" : "green"}
        />
        <Stat
          label="Expired on shelf"
          value={d.expired.batches}
          sub={d.expired.value ? inr(d.expired.value) : "Batches to remove"}
          href="/stock?view=expiry"
          tone={d.expired.batches ? "bad" : undefined}
          icon={<IconAlert className="h-5 w-5" />}
          iconTone={d.expired.batches ? "red" : "green"}
        />
        <Stat
          label="Open online orders"
          value={d.orders.length}
          sub={`${newOrders.length} new waiting`}
          href="/orders"
          icon={<IconCart className="h-5 w-5" />}
          iconTone={newOrders.length ? "blue" : "slate"}
        />
      </div>

      {/* Main Analytics & Queue Row */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title={
            <span className="flex items-center gap-2">
              Online orders {newOrders.length ? <Badge tone="blue">{newOrders.length} new</Badge> : null}
            </span>
          }
          actions={
            <Link href="/orders" className="link text-sm font-medium">
              Open queue
            </Link>
          }
        >
          {d.orders.length === 0 ? (
            <Empty>No open online orders. New orders appear here live as customers place them.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Items</th>
                    <th className="num">Estimate</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.orders.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link href={`/orders?open=${o.id}`} className="link font-semibold">
                          {o.order_no}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {timeIN(o.created_at)} · {o.fulfilment === "DELIVERY" ? "Delivery" : "Pickup"}
                        </div>
                      </td>
                      <td>
                        <div className="font-medium">{o.customer ?? "—"}</div>
                        <div className="text-xs text-muted-foreground">{o.mobile}</div>
                      </td>
                      <td>
                        <span className="font-medium">{o.items}</span>
                        {o.needs_rx ? (
                          <div className="mt-1">
                            <Badge tone={o.rx_status === "VERIFIED" ? "green" : "amber"}>
                              Rx {o.rx_status === "VERIFIED" ? "verified" : "to verify"}
                            </Badge>
                          </div>
                        ) : null}
                      </td>
                      <td className="num font-semibold">{inr(o.estimated_total)}</td>
                      <td>
                        <Badge tone={statusTone(o.status)}>{ORDER_STATUS_LABEL[o.status] ?? o.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Real Expiry Breakdown Donut Card */}
        <Card
          title="Expiry Breakdown"
          actions={
            <Link href="/stock?view=expiry" className="link text-sm font-medium">
              See batches
            </Link>
          }
        >
          <div className="p-5">
            {donutTotal > 0 ? (
              <div className="mb-4 flex items-center justify-center">
                <div className="relative h-36 w-36">
                  <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                    <circle cx="50" cy="50" r={R} fill="none" stroke="var(--muted)" strokeWidth="13" />
                    {segments.map((seg) => {
                      const len = (seg.value / donutTotal) * C;
                      const dashOffset = -offset;
                      offset += len;
                      return (
                        <circle
                          key={seg.label}
                          cx="50"
                          cy="50"
                          r={R}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="13"
                          strokeDasharray={`${len} ${C - len}`}
                          strokeDashoffset={dashOffset}
                        />
                      );
                    })}
                  </svg>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-xl font-bold tabular-nums text-foreground">{donutTotal}</span>
                    <span className="text-[11px] text-muted-foreground">batches</span>
                  </div>
                </div>
              </div>
            ) : null}

            <ul className="divide-y divide-border text-sm">
              {d.expired.batches > 0 ? (
                <li className="flex items-center justify-between py-2.5 text-destructive">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" />
                    Expired on shelf
                  </span>
                  <span className="font-semibold tabular-nums">
                    {d.expired.batches} batch{d.expired.batches === 1 ? "" : "es"}
                    {d.expired.value ? ` · ${inr(d.expired.value)}` : ""}
                  </span>
                </li>
              ) : null}
              {d.expiring.map((e, i) => (
                <li key={e.bucket} className="flex items-center justify-between py-2.5">
                  <span className="flex items-center gap-2 text-foreground">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: i === 0 ? "#f59e0b" : i === 1 ? "#3b82f6" : "#c9f15a" }}
                    />
                    Within {e.bucket} days
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    <b className="text-foreground">{e.batches}</b> batch{e.batches === 1 ? "" : "es"}
                    {money ? ` · ${inr(e.value)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      {/* Recent Bills & Low Stock Row */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Recent bills"
          actions={
            <Link href="/sales" className="link text-sm font-medium">
              All sales
            </Link>
          }
        >
          {d.recent.length === 0 ? (
            <Empty>No bills yet. Press F2 to make the first one.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Bill</th>
                    <th>Customer</th>
                    <th>Time</th>
                    <th>Status</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {d.recent.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link href={`/sales/${r.id}`} className="link font-semibold">
                          {r.bill_no}
                        </Link>
                      </td>
                      <td>{r.customer_name ?? "Walk-in"}</td>
                      <td className="text-muted-foreground">{timeIN(r.created_at)}</td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {r.channel === "ONLINE" ? <Badge tone="purple">Online</Badge> : null}
                          {r.status === "CANCELLED" ? <Badge tone="red">Cancelled</Badge> : <Badge tone="green">Paid</Badge>}
                        </div>
                      </td>
                      <td className="num font-bold">{inr(r.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card
          title={`Low stock (${d.lowStockCount})`}
          actions={
            <Link href="/distributor" className="link text-sm font-medium">
              Order now
            </Link>
          }
        >
          {d.lowStock.length === 0 ? (
            <Empty>Nothing below minimum stock.</Empty>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {d.lowStock.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="truncate font-medium text-foreground">{m.name}</span>
                  <Badge tone={m.stock === 0 ? "red" : "amber"}>
                    {shortQty(m.stock, m.units_per_pack)} / {shortQty(m.min_stock, m.units_per_pack)}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Bottom Expiry Alert banner when expired batches exist */}
      {d.expired.batches > 0 ? (
        <Card
          title={
            <span className="flex items-center gap-2 text-destructive">
              <IconAlert className="h-4 w-4" />
              Expiry Alerts
            </span>
          }
          actions={
            <Link href="/stock?view=expiry" className="btn btn-sm">
              Review expired batches
            </Link>
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/12 text-destructive">
                <IconClock className="h-5 w-5" />
              </div>
              <div>
                <div className="font-semibold text-foreground">
                  {d.expired.batches} expired batch{d.expired.batches === 1 ? "" : "es"} still on shelf
                </div>
                <div className="text-xs text-muted-foreground">
                  Quarantine or return expired stock to avoid accidental dispensing.
                </div>
              </div>
            </div>
            <div className="text-right">
              <Badge tone="red">Expired</Badge>
              {d.expired.value ? <div className="mt-1 text-xs font-semibold tabular-nums text-muted-foreground">{inr(d.expired.value)}</div> : null}
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(new Date()));
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}
