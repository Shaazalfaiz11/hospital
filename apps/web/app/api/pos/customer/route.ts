import { one, rows, sql } from "@medstore/db";
import { staffRoute } from "@/lib/api";

/** Looks up a customer by mobile, with their last doctor, for the counter. */
export const GET = staffRoute("sales.create", async ({ ctx, req, tx }) => {
  const mobile = (req.nextUrl.searchParams.get("mobile") ?? "").replace(/\D/g, "").slice(-10);
  const doctorQ = (req.nextUrl.searchParams.get("doctor") ?? "").trim();
  return tx(async (t) => {
    const customer =
      mobile.length === 10
        ? await one<{ id: string; name: string | null; address: string | null; credit_balance: string }>(
            t,
            sql`SELECT id, name, address, credit_balance FROM customers WHERE tenant_id = ${ctx.tenantId} AND mobile = ${mobile}`,
          )
        : null;
    const lastDoctor = customer
      ? await one<{ doctor_name: string | null; doctor_address: string | null }>(
          t,
          sql`SELECT doctor_name, doctor_address FROM sales WHERE tenant_id = ${ctx.tenantId} AND customer_id = ${customer.id} AND doctor_name IS NOT NULL ORDER BY created_at DESC LIMIT 1`,
        )
      : null;
    const doctors = doctorQ
      ? await rows<{ id: string; name: string; address: string | null; reg_no: string | null }>(
          t,
          sql`SELECT id, name, address, reg_no FROM doctors WHERE tenant_id = ${ctx.tenantId} AND lower(name) LIKE ${"%" + doctorQ.toLowerCase() + "%"} ORDER BY name LIMIT 8`,
        )
      : [];
    return { customer: customer ?? null, lastDoctor: lastDoctor ?? null, doctors };
  });
});
