import { v7 as uuidv7 } from "uuid";
import { AppError, type Role } from "@medstore/contracts";
import { financialYear, istDate } from "@medstore/calc";
import { one, rows, s, sql, type Tx } from "@medstore/db";
import { verifySecret } from "./crypto";

export { uuidv7, AppError };

export interface Ctx {
  tenantId: string;
  branchId: string;
  userId: string;
  role: Role;
  userName?: string;
  maxDiscountPct?: string | null;
}

export const today = () => istDate();

/** Row-locked document numbering per branch, series and financial year. Never reused. */
export async function nextDocNo(tx: Tx, tenantId: string, branchId: string, series: string, fy: string): Promise<number> {
  const r = await one<{ no: number }>(
    tx,
    sql`INSERT INTO doc_sequences (tenant_id, branch_id, series, fy, next_no)
        VALUES (${tenantId}, ${branchId}, ${series}, ${fy}, 2)
        ON CONFLICT (branch_id, series, fy) DO UPDATE SET next_no = doc_sequences.next_no + 1
        RETURNING next_no - 1 AS no`,
  );
  return r!.no;
}

export async function formattedDocNo(tx: Tx, ctx: { tenantId: string; branchId: string }, series: string, date = today()) {
  const fy = financialYear(date);
  const no = await nextDocNo(tx, ctx.tenantId, ctx.branchId, series, fy);
  const branch = await one<{ code: string }>(tx, sql`select code from branches where id = ${ctx.branchId}`);
  const fyShort = fy.replace("-", "").slice(2); // 2026-27 -> 2627
  const prefix = series === "BILL" ? "" : `${series}/`;
  return { no, fy, text: `${prefix}${branch?.code ?? "B"}/${fyShort}/${String(no).padStart(5, "0")}` };
}

export async function audit(
  tx: Tx,
  ctx: { tenantId: string; userId?: string | null },
  action: string,
  entity: string | null,
  entityId: string | null,
  before?: unknown,
  after?: unknown,
) {
  await tx.insert(s.auditLog).values({
    tenantId: ctx.tenantId,
    userId: ctx.userId ?? null,
    action,
    entity,
    entityId,
    before: before ?? null,
    after: after ?? null,
  });
}

/**
 * Finds the active member of this pharmacy whose PIN matches and who holds
 * one of the roles. Used for discount/cancel overrides and H1 confirmation.
 */
export async function verifyPin(tx: Tx, tenantId: string, pin: string | null | undefined, roles: Role[]) {
  if (!pin) return null;
  const candidates = await rows<{ user_id: string; name: string; role: Role; pin_hash: string }>(
    tx,
    sql`select m.user_id, u.name, m.role, m.pin_hash from memberships m join users u on u.id = m.user_id
        where m.tenant_id = ${tenantId} and m.is_active and m.pin_hash is not null
          and m.role in ${roles}`,
  );
  for (const c of candidates) {
    if (await verifySecret(pin, c.pin_hash)) return { userId: c.user_id, name: c.name, role: c.role };
  }
  return null;
}

export async function getSettings(tx: Tx, tenantId: string) {
  const r = await tx.query.settings.findFirst({ where: (t, { eq }) => eq(t.tenantId, tenantId) });
  if (!r) throw new AppError("NOT_FOUND", "Pharmacy settings missing", 500);
  return r;
}

export function assert(cond: unknown, code: ConstructorParameters<typeof AppError>[0], message: string, status = 400, details?: Record<string, unknown>): asserts cond {
  if (!cond) throw new AppError(code, message, status, details);
}
