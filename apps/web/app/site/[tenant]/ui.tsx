"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatINR, formatQty } from "@medstore/calc";
import { getJson, toast } from "@/lib/client";
import { useCart, type CartItem } from "./cart-store";
import { useStoreBase } from "./store-path";

export interface StoreItem {
  id: string;
  name: string;
  generic: string | null;
  strength: string | null;
  manufacturer: string | null;
  category?: string | null;
  schedule: "NONE" | "H" | "H1" | "X";
  unitsPerPack: number;
  packLabel: string;
  looseAllowed: boolean;
  mrpPerPack: string | null;
  mrpPerUnit: string | null;
  availability: "IN_STOCK" | "FEW_LEFT" | "OUT_OF_STOCK";
  orderable: boolean;
  needsRx: boolean;
  maxUnits: number;
}

export const CARD_TINTS: Record<string, { bg: string; fg: string; pill: string }> = {
  blue: { bg: "bg-[#eaf5fb]", fg: "text-[#1d85c7]", pill: "bg-[#dff0fb] text-[#146ba3]" },
  rose: { bg: "bg-[#fdeef1]", fg: "text-[#dc3f66]", pill: "bg-[#fbe1e7] text-[#bd2a4f]" },
  pink: { bg: "bg-[#fdefF6]", fg: "text-[#d4448d]", pill: "bg-[#fbe0ee] text-[#b22e71]" },
  amber: { bg: "bg-[#fef6e6]", fg: "text-[#d98a07]", pill: "bg-[#fdecc7] text-[#ad6b00]" },
  cyan: { bg: "bg-[#e7f8f8]", fg: "text-[#199b9e]", pill: "bg-[#d4f2f2] text-[#10787a]" },
  violet: { bg: "bg-[#f1edfc]", fg: "text-[#7149d6]", pill: "bg-[#e6defa] text-[#5832ba]" },
  emerald: { bg: "bg-[#eaf7ef]", fg: "text-[#229a57]", pill: "bg-[#d9f1e2] text-[#187641]" },
  orange: { bg: "bg-[#fff1e8]", fg: "text-[#e1671b]", pill: "bg-[#ffe3d1] text-[#b84c0c]" },
  lime: { bg: "bg-[#f0f7e7]", fg: "text-[#5f9d29]", pill: "bg-[#e3f1d2] text-[#497b1e]" },
  slate: { bg: "bg-[#f3f5f9]", fg: "text-[#5b667a]", pill: "bg-[#e5e9f2] text-[#465063]" },
};

export function CartLink({ slug }: { slug: string }) {
  const base = useStoreBase(slug);
  const { items } = useCart(slug);
  return (
    <Link href={`${base}/cart`} className="inline-flex items-center gap-1.5 rounded-full bg-[#24aeb1] px-4 py-2 text-sm font-semibold text-white">
      Cart{items.length ? ` (${items.length})` : ""}
    </Link>
  );
}

export function Availability({ a }: { a: StoreItem["availability"] }) {
  const map = {
    IN_STOCK: ["IN STOCK", "bg-[#84be52] text-white"],
    FEW_LEFT: ["FEW LEFT", "bg-[#eb3b6a] text-white"],
    OUT_OF_STOCK: ["OUT OF STOCK", "bg-slate-400 text-white"],
  } as const;
  const [label, cls] = map[a];
  return <span className={`inline-flex items-center rounded-[4px] px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase ${cls}`}>{label}</span>;
}

/** Medilazar signature pill ADD TO CART button with circular teal basket icon */
export function AddToCart({ slug, item, big }: { slug: string; item: StoreItem; big?: boolean }) {
  const cart = useCart(slug);
  const inCart = cart.items.find((i) => i.id === item.id);
  const step = item.looseAllowed && item.unitsPerPack > 1 ? 1 : item.unitsPerPack;
  if (!item.orderable) {
    return (
      <span className="inline-flex h-9 items-center rounded-full bg-[#f3f5f9] px-3.5 text-[11px] font-bold tracking-wide text-[#7d879c] uppercase">
        {item.schedule === "H1" || item.schedule === "X"
          ? "Store Only"
          : item.availability === "IN_STOCK"
            ? "At Store"
            : "Unavailable"}
      </span>
    );
  }
  const toCart: Omit<CartItem, "qty"> = {
    id: item.id,
    name: item.name,
    unitsPerPack: item.unitsPerPack,
    packLabel: item.packLabel,
    looseAllowed: item.looseAllowed,
    mrpPerUnit: item.mrpPerUnit,
    needsRx: item.needsRx,
  };
  if (inCart) {
    return (
      <div className="inline-flex h-[38px] items-center gap-1 rounded-full border border-[#24aeb1] bg-[#e9f8f8] px-1">
        <button
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-sm font-bold text-[#1d2a38] shadow-xs hover:bg-[#24aeb1] hover:text-white"
          onClick={() => cart.setQty(item.id, inCart.qty - item.unitsPerPack)}
          aria-label="One pack less"
        >
          −
        </button>
        <span className="min-w-12 text-center text-xs font-bold text-[#1d2a38]">
          {formatQty(inCart.qty, item.unitsPerPack, item.packLabel)}
        </span>
        <button
          className="flex h-7 w-7 items-center justify-center rounded-full bg-[#24aeb1] text-sm font-bold text-white shadow-xs hover:bg-[#1d9699]"
          onClick={() =>
            inCart.qty + item.unitsPerPack > item.maxUnits
              ? toast(`Only ${formatQty(item.maxUnits, item.unitsPerPack, item.packLabel)} available`, "error")
              : cart.setQty(item.id, inCart.qty + item.unitsPerPack)
          }
          aria-label="One pack more"
        >
          +
        </button>
      </div>
    );
  }
  return (
    <button
      className={`group/btn inline-flex items-center gap-2.5 rounded-full bg-[#f3f5f9] pr-4 font-bold tracking-wide text-[#1d2a38] uppercase transition duration-200 hover:bg-[#24aeb1] hover:text-white ${
        big ? "h-11 pr-6 text-sm" : "h-[38px] text-[12px]"
      }`}
      onClick={() => {
        cart.add(toCart, Math.min(item.unitsPerPack, item.maxUnits) || step);
        toast(`${item.name} added to cart`);
      }}
    >
      <span
        className={`flex shrink-0 items-center justify-center rounded-full bg-[#24aeb1] text-white transition group-hover/btn:bg-white group-hover/btn:text-[#24aeb1] ${
          big ? "h-11 w-11" : "h-[38px] w-[38px]"
        }`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4">
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
          <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
        </svg>
      </span>
      Add to cart
    </button>
  );
}

/** Crisp Medilazar-style product card */
export function ProductCard({ slug, item, color = "cyan" }: { slug: string; item: StoreItem; color?: string }) {
  const base = useStoreBase(slug);
  const tint = CARD_TINTS[color] ?? CARD_TINTS.cyan;
  return (
    <article className="group flex h-full flex-col rounded-lg bg-white p-3.5 transition hover:shadow-[0_8px_24px_rgba(29,42,56,0.08)]">
      {/* Square visual frame */}
      <div className={`relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-md ${tint.bg}`}>
        <Link href={`${base}/m/${item.id}`} className="flex h-full w-full items-center justify-center">
          <span className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-sm transition group-hover:scale-105 ${tint.fg}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-8 w-8">
              <path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" />
              <path d="m8.5 8.5 7 7" />
            </svg>
          </span>
        </Link>
        {/* Top-left lime status badge */}
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1">
          <Availability a={item.availability} />
          {item.needsRx ? (
            <span className="w-fit rounded-[4px] bg-[#1d2a38] px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
              Rx
            </span>
          ) : null}
        </div>
        {/* Top-right circular view icon (Medilazar style) */}
        <Link
          href={`${base}/m/${item.id}`}
          title="View medicine details"
          aria-label={`View ${item.name}`}
          className="absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full border border-[#f3f5f9] bg-white text-[#1d2a38] shadow-2xs transition hover:bg-[#24aeb1] hover:text-white"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-3.5 w-3.5">
            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </Link>
      </div>

      {/* Text body */}
      <div className="flex flex-1 flex-col pt-3.5">
        <div className="text-[12px] text-[#7d879c]">
          {[item.category, item.manufacturer].filter(Boolean).join(", ") || "Pharmacy"}
        </div>
        <Link href={`${base}/m/${item.id}`} className="mt-1 line-clamp-2 text-[16px] leading-snug font-semibold text-[#1d2a38] hover:text-[#24aeb1]">
          {item.name}
        </Link>
        {item.generic || item.strength ? (
          <div className="mt-0.5 line-clamp-1 text-[12px] text-[#7d879c]">
            {[item.generic, item.strength].filter(Boolean).join(" · ")}
          </div>
        ) : null}

        {/* Price + pack size */}
        <div className="mt-2.5 flex items-baseline gap-2">
          {item.mrpPerPack ? (
            <>
              <span className="text-[17px] font-bold text-[#eb3b6a] tabular-nums">{formatINR(item.mrpPerPack)}</span>
              <span className="text-[12px] text-[#7d879c]">
                / {item.unitsPerPack > 1 ? `${item.packLabel} of ${item.unitsPerPack}` : item.packLabel}
              </span>
            </>
          ) : (
            <span className="text-xs text-[#7d879c]">Price at counter</span>
          )}
        </div>

        {/* Add to Cart pinned bottom */}
        <div className="mt-auto pt-3.5">
          <AddToCart slug={slug} item={item} />
        </div>
      </div>
    </article>
  );
}

export function StoreSearch({
  slug,
  initial,
  categories = [],
  query,
  onQueryChange,
  selectedCategory,
  onSelectCategory,
}: {
  slug: string;
  initial: StoreItem[];
  categories?: { name: string; color: string }[];
  query?: string;
  onQueryChange?: (q: string) => void;
  selectedCategory?: string;
  onSelectCategory?: (cat: string) => void;
}) {
  const base = useStoreBase(slug);
  const [localQ, setLocalQ] = useState("");
  const [localCat, setLocalCat] = useState("ALL");
  const q = query !== undefined ? query : localQ;
  const setQ = onQueryChange ?? setLocalQ;
  const selectedCat = selectedCategory !== undefined ? selectedCategory : localCat;
  const setSelectedCat = onSelectCategory ?? setLocalCat;

  const [items, setItems] = useState(initial);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (!term) return setItems(initial);
    const ac = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        setItems((await getJson<{ items: StoreItem[] }>(`${base}/api/stock?q=${encodeURIComponent(term)}`, { signal: ac.signal })).items);
      } catch {
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [q, initial]);

  const colorMap = new Map(categories.map((c) => [c.name.toLowerCase(), c.color]));

  const grouped = new Map<string, StoreItem[]>();
  for (const it of items) {
    const cat = it.category?.trim() || "Other Medicines";
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat)!.push(it);
  }
  const catNames = [...grouped.keys()].sort((a, b) => a.localeCompare(b));
  const visibleItems = selectedCat === "ALL" ? items : grouped.get(selectedCat) ?? [];

  return (
    <div className="space-y-7">
      {/* Clean filter pills bar */}
      {q || selectedCat !== "ALL" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white px-5 py-3.5 shadow-[0_1px_3px_rgba(29,42,56,0.04)]">
          <div className="flex flex-wrap items-center gap-2 text-sm text-[#1d2a38]">
            {loading ? (
              <span className="text-[#7d879c]">Searching live stock…</span>
            ) : (
              <span>
                Showing <b>{visibleItems.length}</b> medicine{visibleItems.length === 1 ? "" : "s"}
                {selectedCat !== "ALL" ? (
                  <> in <b className="text-[#24aeb1]">{selectedCat}</b></>
                ) : null}
                {q ? <> matching “<b>{q}</b>”</> : null}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedCat("ALL");
              setQ("");
            }}
            className="rounded-full bg-[#f3f5f9] px-4 py-1.5 text-xs font-semibold text-[#1d2a38] hover:bg-[#24aeb1] hover:text-white"
          >
            Reset filter
          </button>
        </div>
      ) : null}

      {visibleItems.length === 0 ? (
        <div className="rounded-lg bg-white px-6 py-16 text-center text-sm text-[#7d879c]">
          No medicine found. Call or WhatsApp us — we can arrange it for you.
        </div>
      ) : q.trim() || selectedCat !== "ALL" ? (
        /* Filtered / Search 4-column white shelf */
        <div className="rounded-lg bg-white p-5 sm:p-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {visibleItems.map((item) => (
              <ProductCard
                key={item.id}
                slug={slug}
                item={item}
                color={colorMap.get((item.category ?? "").toLowerCase()) ?? "cyan"}
              />
            ))}
          </div>
        </div>
      ) : (
        /* Medilazar White Product Shelves — grouped by category, max 4 cards per row! */
        catNames.map((catName) => {
          const list = grouped.get(catName) ?? [];
          const color = colorMap.get(catName.toLowerCase()) ?? "cyan";
          return (
            <section key={catName} className="rounded-lg bg-white p-5 sm:p-7">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <h3 className="text-[22px] font-semibold tracking-tight text-[#1d2a38] sm:text-[26px]">{catName}</h3>
                  <span className="rounded-full bg-[#eb3b6a]/10 px-2.5 py-0.5 text-xs font-bold text-[#eb3b6a]">
                    {list.length} items
                  </span>
                </div>
                {list.length > 4 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCat(catName);
                      document.getElementById("medicines")?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#f3f5f9] px-4 py-1.5 text-xs font-bold text-[#1d2a38] uppercase transition hover:bg-[#24aeb1] hover:text-white"
                  >
                    View all →
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {list.slice(0, 4).map((item) => (
                  <ProductCard key={item.id} slug={slug} item={item} color={color} />
                ))}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
