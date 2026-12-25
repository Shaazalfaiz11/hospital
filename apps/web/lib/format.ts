import { formatExpiry, formatINR, formatQty, shortQty } from "@medstore/calc";

export { formatExpiry, formatINR, formatQty, shortQty };

export const inr = (v: string | number | null | undefined) => formatINR(v ?? 0);

export function dateIN(v: string | Date | null | undefined) {
  if (!v) return "—";
  const d = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + "T00:00:00+05:30") : new Date(v);
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function timeIN(v: string | Date | null | undefined) {
  if (!v) return "—";
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(new Date(v));
}

export function dateTimeIN(v: string | Date | null | undefined) {
  if (!v) return "—";
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(v));
}

export const ORDER_STATUS_LABEL: Record<string, string> = {
  NEW: "New",
  ACCEPTED: "Accepted",
  READY: "Ready for pickup",
  OUT_FOR_DELIVERY: "Out for delivery",
  COMPLETED: "Completed",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};
