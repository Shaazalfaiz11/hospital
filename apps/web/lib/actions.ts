import "server-only";
import { AppError } from "@medstore/contracts";
import { withTenant, type Tx } from "@medstore/db";
import { toApiError, type ApiError } from "./errors";
import { can, type Permission } from "./permissions";
import { getStaff, type StaffCtx } from "./session";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

/**
 * Wraps a server action: session, permission, one tenant transaction, and a
 * typed result. Errors are returned (not thrown) so the message reaches the
 * browser in production builds too.
 */
export async function staffAction<T>(perm: Permission | null, fn: (ctx: StaffCtx, tx: Tx) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const ctx = await getStaff();
    if (!ctx) throw new AppError("UNAUTHENTICATED", "Your session has ended. Please log in again.", 401);
    if (perm && !can(ctx.role, perm)) throw new AppError("FORBIDDEN", "You do not have access to this", 403);
    const data = await withTenant(ctx.tenantId, (tx) => fn(ctx, tx));
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: toApiError(e).error };
  }
}

/** Same result shape, for actions that do their own auth (login, storefront). */
export async function publicAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    return { ok: false, error: toApiError(e).error };
  }
}
