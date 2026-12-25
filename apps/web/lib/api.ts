import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { AppError } from "@medstore/contracts";
import { withTenant, type Tx } from "@medstore/db";
import { toApiError } from "./errors";
import { can, type Permission } from "./permissions";
import { getStaff, type StaffCtx } from "./session";

export function errorResponse(e: unknown) {
  const { status, error } = toApiError(e);
  return NextResponse.json({ error }, { status });
}

export async function readJson<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  const json = await req.json().catch(() => {
    throw new AppError("VALIDATION", "Body must be JSON", 400);
  });
  return schema.parse(json);
}

/** Applies an X-Branch-Id header, which must be one of the user's branches. */
export function withBranch(staff: StaffCtx, branchId: string | null): StaffCtx {
  if (!branchId || branchId === staff.branchId) return staff;
  const b = staff.branches.find((x) => x.id === branchId);
  if (!b) throw new AppError("FORBIDDEN", "You do not have access to this branch", 403);
  return { ...staff, branchId: b.id, branchCode: b.code, branchName: b.name };
}

type Handler<P> = (a: { ctx: StaffCtx; req: NextRequest; params: P; tx: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T> }) => Promise<unknown>;

/** Staff route handler: session cookie, permission, tenant-scoped transactions, JSON errors. */
export function staffRoute<P = Record<string, string>>(perm: Permission | null, fn: Handler<P>) {
  return async (req: NextRequest, context: { params: Promise<P> }) => {
    try {
      const staff = await getStaff();
      if (!staff) throw new AppError("UNAUTHENTICATED", "Please log in again", 401);
      if (perm && !can(staff.role, perm)) throw new AppError("FORBIDDEN", "You do not have access to this", 403);
      const ctx = withBranch(staff, req.headers.get("x-branch-id"));
      const out = await fn({ ctx, req, params: (await context?.params) ?? ({} as P), tx: (f) => withTenant(ctx.tenantId, f) });
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}
