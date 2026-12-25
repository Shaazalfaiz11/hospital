"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  IconCart,
  IconChart,
  IconChevronDown,
  IconDashboard,
  IconFileText,
  IconPackage,
  IconPill,
  IconPos,
  IconQr,
  IconReceipt,
  IconScan,
  IconSettings,
  IconShield,
  IconTag,
  IconTruck,
  IconUsers,
  IconWallet,
} from "@/components/icons";

export type NavIconName =
  | "dashboard"
  | "pos"
  | "receipt"
  | "cart"
  | "rx"
  | "package"
  | "pill"
  | "tag"
  | "truck"
  | "scan"
  | "users"
  | "shield"
  | "chart"
  | "wallet"
  | "qr"
  | "settings";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIconName;
  key?: string;
}

export interface NavGroup {
  id: string;
  label: string;
  icon: NavIconName;
  items: NavItem[];
  collapsible?: boolean;
}

function NavIcon({ name, className }: { name: NavIconName; className?: string }) {
  switch (name) {
    case "dashboard": return <IconDashboard className={className} />;
    case "pos": return <IconPos className={className} />;
    case "receipt": return <IconReceipt className={className} />;
    case "cart": return <IconCart className={className} />;
    case "rx": return <IconFileText className={className} />;
    case "package": return <IconPackage className={className} />;
    case "pill": return <IconPill className={className} />;
    case "tag": return <IconTag className={className} />;
    case "truck": return <IconTruck className={className} />;
    case "scan": return <IconScan className={className} />;
    case "users": return <IconUsers className={className} />;
    case "shield": return <IconShield className={className} />;
    case "chart": return <IconChart className={className} />;
    case "wallet": return <IconWallet className={className} />;
    case "qr": return <IconQr className={className} />;
    case "settings": return <IconSettings className={className} />;
  }
}

export function NavLinks({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const path = usePathname();
  const all = groups.flatMap((g) => g.items.map((i) => i.href));
  // Longest prefix wins so /purchases/scan does not also light up /purchases.
  const active = all.filter((h) => (h === "/" ? path === "/" : path === h || path.startsWith(h + "/"))).sort((a, b) => b.length - a.length)[0];

  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const g of groups) {
      if (g.collapsible) init[g.id] = g.items.some((i) => i.href === active) || g.id === "counter";
    }
    return init;
  });

  useEffect(() => {
    for (const g of groups) {
      if (g.collapsible && g.items.some((i) => i.href === active)) {
        setOpen((prev) => (prev[g.id] ? prev : { ...prev, [g.id]: true }));
      }
    }
  }, [active, groups]);

  return (
    <div className="space-y-1">
      {groups.map((g) => {
        if (!g.collapsible || g.items.length === 1) {
          return g.items.map((i) => {
            const isActive = active === i.href;
            return (
              <Link
                key={i.href}
                href={i.href}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                className={`nav-item justify-between ${isActive ? "nav-item-active" : ""}`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <NavIcon name={i.icon} className="h-5 w-5" />
                  <span className="truncate">{i.label}</span>
                </span>
                {i.key ? (
                  <span className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/80">
                    {i.key}
                  </span>
                ) : null}
              </Link>
            );
          });
        }

        const isOpen = Boolean(open[g.id]);
        const hasActive = g.items.some((i) => i.href === active);
        return (
          <div key={g.id}>
            <button
              type="button"
              onClick={() => setOpen((prev) => ({ ...prev, [g.id]: !prev[g.id] }))}
              aria-expanded={isOpen}
              className={`nav-item w-full justify-between ${hasActive ? "nav-item-active" : ""}`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <NavIcon name={g.icon} className="h-5 w-5" />
                <span className="truncate">{g.label}</span>
              </span>
              <IconChevronDown className={`h-4 w-4 opacity-70 transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`} />
            </button>
            {isOpen ? (
              <div className="mt-1 ml-4 space-y-0.5 border-l border-white/10 pl-3">
                {g.items.map((i) => {
                  const isActive = active === i.href;
                  return (
                    <Link
                      key={i.href}
                      href={i.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm transition ${
                        isActive
                          ? "bg-white/10 font-semibold text-accent"
                          : "text-[var(--sidebar-text)] hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <NavIcon name={i.icon} className="h-4 w-4" />
                        <span className="truncate">{i.label}</span>
                      </span>
                      {i.key ? (
                        <span className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/80">
                          {i.key}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
