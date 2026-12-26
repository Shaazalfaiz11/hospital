import { can, type Permission } from "@/lib/permissions";
import { requireStaff } from "@/lib/session";
import { LiveEvents } from "./LiveEvents";
import type { NavIconName, NavGroup } from "./NavLinks";
import { StaffShell } from "./StaffShell";

interface NavDef {
  id: string;
  label: string;
  icon: NavIconName;
  collapsible?: boolean;
  items: { href: string; label: string; icon: NavIconName; perm?: Permission; key?: string }[];
}

const NAV: NavDef[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: "dashboard",
    items: [{ href: "/", label: "Dashboard", icon: "dashboard" }],
  },
  {
    id: "counter",
    label: "Counter & Sales",
    icon: "pos",
    collapsible: true,
    items: [
      { href: "/pos", label: "New bill", icon: "pos", perm: "sales.create", key: "F2" },
      { href: "/sales", label: "Sales & returns", icon: "receipt", perm: "sales.create" },
      { href: "/orders", label: "Online orders", icon: "cart", perm: "orders.manage" },
      { href: "/prescriptions", label: "Prescriptions", icon: "rx", perm: "prescriptions.upload" },
    ],
  },
  {
    id: "stock",
    label: "Inventory",
    icon: "pill",
    collapsible: true,
    items: [
      { href: "/medicines", label: "Medicines", icon: "pill", perm: "stock.view" },
      { href: "/medicines/categories", label: "Categories", icon: "tag", perm: "stock.view" },
      { href: "/stock", label: "Stock & expiry", icon: "package", perm: "stock.view" },
    ],
  },
  {
    id: "purchases",
    label: "Purchases",
    icon: "truck",
    collapsible: true,
    items: [
      { href: "/purchases", label: "Purchase bills", icon: "receipt", perm: "purchases.manage" },
      { href: "/purchases/scan", label: "Scan a bill", icon: "scan", perm: "purchases.manage" },
      { href: "/distributor", label: "Order distributor", icon: "truck", perm: "distributor_orders.manage" },
      { href: "/suppliers", label: "Distributors", icon: "users", perm: "suppliers.manage" },
    ],
  },
  {
    id: "records",
    label: "Reports & Compliance",
    icon: "chart",
    collapsible: true,
    items: [
      { href: "/h1", label: "H1 register", icon: "shield", perm: "h1.view" },
      { href: "/reports", label: "Profit & loss", icon: "chart", perm: "reports.profit" },
      { href: "/reports/gst", label: "GST summary", icon: "file" as NavIconName, perm: "reports.profit" },
      { href: "/expenses", label: "Expenses", icon: "wallet", perm: "expenses.manage" },
    ],
  },
  {
    id: "website",
    label: "Website & QR",
    icon: "qr",
    items: [{ href: "/website", label: "Website & QR", icon: "qr", perm: "website.manage" }],
  },
  {
    id: "billing",
    label: "Billing & Plan",
    icon: "wallet",
    items: [{ href: "/billing", label: "Billing & Plan", icon: "wallet", perm: "settings.manage" }],
  },
  {
    id: "settings",
    label: "Settings & staff",
    icon: "settings",
    items: [{ href: "/settings", label: "Settings & staff", icon: "settings", perm: "settings.manage" }],
  },
];

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const canManageOrders = can(staff.role, "orders.manage");
  const waitingOrders = canManageOrders ? staff.waitingOrders : 0;

  const groups: NavGroup[] = NAV.map((g) => ({
    id: g.id,
    label: g.label,
    icon: g.icon,
    collapsible: g.collapsible,
    items: g.items
      .filter((i) => !i.perm || can(staff.role, i.perm))
      .map(({ href, label, icon, key }) => ({ href, label, icon: (icon as string) === "file" ? "rx" : icon, key })),
  })).filter((g) => g.items.length > 0);

  return (
    <>
      <StaffShell
        groups={groups}
        tenantId={staff.tenantId}
        tenantName={staff.tenantName}
        branchId={staff.branchId}
        branches={staff.branches}
        pharmacies={staff.pharmacies}
        userName={staff.userName}
        roleLabel={staff.role.charAt(0) + staff.role.slice(1).toLowerCase()}
        waitingOrders={waitingOrders}
        canManageOrders={canManageOrders}
      >
        {!staff.subscriptionActive ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <span>
              <b>Subscription pending:</b> Your online QR website is paused and adding new medicines is locked until payment is completed.
            </span>
            {can(staff.role, "settings.manage") ? (
              <a href="/billing" className="btn btn-primary btn-sm whitespace-nowrap">
                Activate Plan
              </a>
            ) : null}
          </div>
        ) : null}
        {children}
      </StaffShell>
      <LiveEvents />
    </>
  );
}
