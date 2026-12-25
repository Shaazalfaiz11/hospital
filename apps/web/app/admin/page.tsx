import { rows, sql, withSystem } from "@medstore/db";
import { Badge, Card, PageHeader } from "@/components/ui";
import { dateIN, inr } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { TenantToggle } from "./TenantToggle";

export const metadata = { title: "Platform admin" };

export default async function AdminPage() {
  const admin = await requireAdmin();
  const list = await withSystem((tx) =>
    rows<{ id: string; name: string; slug: string; status: string; plan: string; created_at: string; owner: string | null; owner_mobile: string | null; bills_30d: number; sales_30d: string; orders_30d: number; last_bill: string | null }>(
      tx,
      sql`SELECT t.id, t.name, t.slug, t.status, t.plan, t.created_at,
                 (SELECT u.name FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.tenant_id = t.id AND m.role = 'OWNER' ORDER BY m.created_at LIMIT 1) AS owner,
                 (SELECT u.mobile FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.tenant_id = t.id AND m.role = 'OWNER' ORDER BY m.created_at LIMIT 1) AS owner_mobile,
                 (SELECT count(*)::int FROM sales s WHERE s.tenant_id = t.id AND s.created_at > now() - interval '30 days') AS bills_30d,
                 (SELECT coalesce(sum(net), 0) FROM sales s WHERE s.tenant_id = t.id AND s.status = 'FINAL' AND s.created_at > now() - interval '30 days') AS sales_30d,
                 (SELECT count(*)::int FROM online_orders o WHERE o.tenant_id = t.id AND o.created_at > now() - interval '30 days') AS orders_30d,
                 (SELECT max(created_at) FROM sales s WHERE s.tenant_id = t.id) AS last_bill
          FROM tenants t ORDER BY t.created_at DESC`,
    ),
  );
  return (
    <main className="mx-auto max-w-6xl p-6">
      <PageHeader title="Platform admin" sub={`Signed in as ${admin.name} · ${list.length} pharmacies`} />
      <Card>
        <table className="tbl">
          <thead>
            <tr>
              <th>Pharmacy</th>
              <th>Owner</th>
              <th>Joined</th>
              <th className="num">Bills (30d)</th>
              <th className="num">Sales (30d)</th>
              <th className="num">Online orders</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.id}>
                <td>
                  <div className="font-medium">{t.name}</div>
                  <div className="text-xs text-slate-500">
                    {t.slug} · {t.plan}
                  </div>
                </td>
                <td>
                  {t.owner}
                  <div className="text-xs text-slate-500">{t.owner_mobile}</div>
                </td>
                <td>{dateIN(t.created_at)}</td>
                <td className="num">
                  {t.bills_30d}
                  {t.last_bill ? <div className="text-xs text-slate-500">last {dateIN(t.last_bill)}</div> : null}
                </td>
                <td className="num">{inr(t.sales_30d)}</td>
                <td className="num">{t.orders_30d}</td>
                <td>
                  <Badge tone={t.status === "ACTIVE" ? "green" : "red"}>{t.status}</Badge>
                </td>
                <td className="text-right">
                  <TenantToggle id={t.id} active={t.status === "ACTIVE"} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </main>
  );
}
