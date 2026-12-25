"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { logout } from "@/app/actions/auth";
import {
  IconBell,
  IconChevronRight,
  IconCross,
  IconHome,
  IconLogout,
  IconMenu,
  IconSearch,
  IconX,
} from "@/components/icons";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ContextSwitcher } from "./ContextSwitcher";
import { NavLinks, type NavGroup } from "./NavLinks";

const LABELS: Record<string, string> = {
  pos: "New bill (POS)",
  sales: "Sales & returns",
  orders: "Online orders",
  prescriptions: "Prescriptions",
  stock: "Stock & expiry",
  medicines: "Medicines",
  categories: "Categories",
  opening: "Opening stock",
  purchases: "Purchases",
  scan: "Scan a bill",
  new: "New entry",
  distributor: "Order from distributor",
  suppliers: "Distributors",
  h1: "H1 register",
  reports: "Profit & loss",
  gst: "GST summary",
  expenses: "Expenses",
  website: "Website & QR",
  settings: "Settings & staff",
};

interface Props {
  groups: NavGroup[];
  tenantId: string;
  tenantName: string;
  branchId: string;
  branches: { id: string; code: string; name: string }[];
  pharmacies: { tenantId: string; name: string }[];
  userName: string;
  roleLabel: string;
  waitingOrders: number;
  canManageOrders: boolean;
  children: React.ReactNode;
}

export function StaffShell(p: Props) {
  const path = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [search, setSearch] = useState("");

  const segments = path.split("/").filter(Boolean);
  const crumbs = segments.map((seg, i) => ({
    label: LABELS[seg] ?? (seg.length > 16 ? "Details" : seg.charAt(0).toUpperCase() + seg.slice(1)),
    href: "/" + segments.slice(0, i + 1).join("/"),
  }));

  const initials = p.userName
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("");

  const sidebarContent = (
    <div className="flex h-full flex-col" style={{ backgroundColor: "var(--sidebar)" }}>
      <div className="flex h-16 items-center gap-3 border-b border-white/10 px-4">
        <Link href="/" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-[#003032]" onClick={() => setDrawerOpen(false)}>
          <IconCross className="h-5 w-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold text-white">{p.tenantName}</div>
          <ContextSwitcher branchId={p.branchId} branches={p.branches} tenantId={p.tenantId} pharmacies={p.pharmacies} />
        </div>
        <button
          type="button"
          className="rounded-lg p-1 text-white/70 hover:bg-white/10 hover:text-white lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation"
        >
          <IconX className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Main">
        <NavLinks groups={p.groups} onNavigate={() => setDrawerOpen(false)} />
      </nav>

      <div className="flex items-center gap-3 border-t border-white/10 px-4 py-3.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/20 text-xs font-bold text-accent">
          {initials || "MS"}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white">{p.userName}</div>
          <div className="truncate text-xs" style={{ color: "var(--sidebar-text-muted)" }}>
            {p.roleLabel}
          </div>
        </div>
        <form action={logout}>
          <button
            type="submit"
            title="Log out"
            aria-label="Log out"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white"
          >
            <IconLogout className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="staff-theme flex min-h-screen bg-background">
      {/* Desktop fixed sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen ? (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 h-full w-64 max-w-[82vw] shadow-xl">{sidebarContent}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky top header bar */}
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-card px-4 sm:h-16 lg:px-6">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          >
            <IconMenu className="h-5 w-5" />
          </button>

          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm sm:flex">
            <Link href="/" className="flex items-center gap-1 text-muted-foreground transition hover:text-foreground">
              <IconHome className="h-4 w-4" />
            </Link>
            {crumbs.length === 0 ? (
              <>
                <IconChevronRight className="h-3.5 w-3.5 text-muted-foreground/60" />
                <span className="truncate font-semibold text-foreground">Dashboard</span>
              </>
            ) : (
              crumbs.map((c, idx) => (
                <span key={c.href} className="flex min-w-0 items-center gap-1.5">
                  <IconChevronRight className="h-3.5 w-3.5 text-muted-foreground/60" />
                  {idx === crumbs.length - 1 ? (
                    <span className="truncate font-semibold text-foreground">{c.label}</span>
                  ) : (
                    <Link href={c.href} className="truncate text-muted-foreground hover:text-foreground">
                      {c.label}
                    </Link>
                  )}
                </span>
              ))
            )}
          </nav>

          <form
            className="relative ml-auto hidden w-64 md:block lg:w-72"
            onSubmit={(e) => {
              e.preventDefault();
              const q = search.trim();
              if (q) router.push(`/medicines?q=${encodeURIComponent(q)}`);
            }}
          >
            <IconSearch className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search medicines…"
              aria-label="Search medicines"
              className="h-9 w-full rounded-lg border border-border bg-muted/50 pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground transition focus:border-accent focus:bg-card focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </form>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <ThemeToggle />
            {p.canManageOrders ? (
              <Link
                href="/orders"
                title={p.waitingOrders ? `${p.waitingOrders} online order(s) waiting` : "Online orders"}
                aria-label="Online orders"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <IconBell className="h-4 w-4" />
                {p.waitingOrders > 0 ? (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
                    {p.waitingOrders > 9 ? "9+" : p.waitingOrders}
                  </span>
                ) : null}
              </Link>
            ) : null}
            <div className="hidden h-8 w-px bg-border sm:block" />
            <div className="flex items-center gap-2.5 pl-0.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-fg">
                {initials || "MS"}
              </div>
              <div className="hidden leading-tight xl:block">
                <div className="max-w-[120px] truncate text-sm font-semibold text-foreground">{p.userName}</div>
                <div className="text-[11px] text-muted-foreground">{p.roleLabel}</div>
              </div>
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-5 lg:px-6 lg:py-6">{p.children}</main>
      </div>
    </div>
  );
}
