"use client";
import { usePathname } from "next/navigation";

/** Returns "/site/{slug}" in path-based mode (e.g. *.onrender.com), or "" on subdomain hosts. */
export function useStoreBase(slug: string): string {
  const path = usePathname() ?? "";
  return path.startsWith(`/site/${slug}`) ? `/site/${slug}` : "";
}
