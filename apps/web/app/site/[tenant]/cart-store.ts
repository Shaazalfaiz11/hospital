"use client";
import { useSyncExternalStore } from "react";

export interface CartItem {
  id: string;
  name: string;
  qty: number; // units
  unitsPerPack: number;
  packLabel: string;
  looseAllowed: boolean;
  mrpPerUnit: string | null;
  needsRx: boolean;
}

const key = (slug: string) => `ms_cart_${slug}`;
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; items: CartItem[] }>();

function read(slug: string): CartItem[] {
  if (typeof window === "undefined") return EMPTY;
  const raw = localStorage.getItem(key(slug));
  const hit = cache.get(slug);
  if (hit && hit.raw === raw) return hit.items;
  let items: CartItem[] = [];
  try {
    items = raw ? (JSON.parse(raw) as CartItem[]) : [];
  } catch {}
  cache.set(slug, { raw, items });
  return items;
}
const EMPTY: CartItem[] = [];

export function writeCart(slug: string, items: CartItem[]) {
  localStorage.setItem(key(slug), JSON.stringify(items));
  listeners.forEach((l) => l());
}

export function useCart(slug: string) {
  const items = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      const onStorage = (e: StorageEvent) => e.key === key(slug) && cb();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(cb);
        window.removeEventListener("storage", onStorage);
      };
    },
    () => read(slug),
    () => EMPTY,
  );
  return {
    items,
    add(item: Omit<CartItem, "qty">, qty: number) {
      const cur = read(slug);
      const found = cur.find((i) => i.id === item.id);
      writeCart(slug, found ? cur.map((i) => (i.id === item.id ? { ...i, qty: i.qty + qty } : i)) : [...cur, { ...item, qty }]);
    },
    setQty(id: string, qty: number) {
      writeCart(slug, qty <= 0 ? read(slug).filter((i) => i.id !== id) : read(slug).map((i) => (i.id === id ? { ...i, qty } : i)));
    },
    clear() {
      writeCart(slug, []);
    },
  };
}
