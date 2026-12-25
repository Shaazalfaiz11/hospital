import { ZodError } from "zod";
import { AppError } from "@medstore/contracts";

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

/** Turns any thrown value into the public error shape and an HTTP status. */
export function toApiError(e: unknown): { status: number; error: ApiError } {
  if (e instanceof AppError) return { status: e.status, error: { code: e.code, message: e.message, details: e.details ?? {} } };
  if (e instanceof ZodError) {
    const first = e.issues[0];
    const where = first?.path.filter((p) => typeof p !== "symbol").join(".");
    return { status: 400, error: { code: "VALIDATION", message: first ? `${where ? where + ": " : ""}${first.message}` : "Invalid input" } };
  }
  const pg = e as { code?: string; constraint?: string };
  if (pg?.code === "23505") return { status: 409, error: { code: "CONFLICT", message: "This already exists", details: { constraint: pg.constraint } } };
  if (pg?.code === "23514") return { status: 409, error: { code: "INSUFFICIENT_STOCK", message: "Stock cannot go below zero" } };
  // Next.js redirect()/notFound() signals must propagate.
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
  console.error("[medstore] unhandled", e);
  return { status: 500, error: { code: "INTERNAL", message: "Something went wrong. Please try again." } };
}
