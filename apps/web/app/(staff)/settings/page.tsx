import { storage } from "@medstore/core";
import { one, sql, withTenant } from "@medstore/db";
import { Badge, Card, PageHeader } from "@/components/ui";
import { dateIN } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { BranchForm, LicenceForm, PharmacistForm, PharmacistPhotoButton, PharmacyForm, RowButton, StaffForm, StaffRowActions } from "./SettingsForms";

export const metadata = { title: "Settings & staff" };

export default async function SettingsPage() {
  const ctx = await requireStaff("settings.manage");
  const raw = await withTenant(ctx.tenantId, async (tx) => {
    const r = await one<{
      payload: {
        tenant: { name: string; gstin: string | null; gst_scheme: string; slug: string };
        settings: {
          round_off: boolean;
          staff_max_discount_pct: string;
          manager_max_discount_pct: string;
          near_expiry_days: number;
          large_adjust_units: number;
          bill_footer: string | null;
        };
        branches: { id: string; code: string; name: string; address: string | null; pincode: string | null; phone: string | null; licence_name: string | null; licence_holder: string | null }[];
        licences: { id: string; branch_id: string; form_type: string; number: string; valid_to: string | null }[];
        pharmacists: { id: string; branch_id: string; full_name: string; reg_no: string; council_state: string | null; photo_key: string | null }[];
        staff: { user_id: string; name: string; mobile: string | null; role: string; is_active: boolean; has_pin: boolean; max_discount_pct: string | null }[];
      };
    }>(
      tx,
      sql`SELECT json_build_object(
            'tenant', (SELECT json_build_object('name', name, 'gstin', gstin, 'gst_scheme', gst_scheme, 'slug', slug) FROM tenants WHERE id = ${ctx.tenantId}),
            'settings', (SELECT json_build_object(
              'round_off', round_off, 'staff_max_discount_pct', staff_max_discount_pct::text,
              'manager_max_discount_pct', manager_max_discount_pct::text, 'near_expiry_days', near_expiry_days,
              'large_adjust_units', large_adjust_units, 'bill_footer', bill_footer
            ) FROM settings WHERE tenant_id = ${ctx.tenantId}),
            'branches', coalesce((
              SELECT json_agg(b ORDER BY b.is_default DESC, b.name) FROM (
                SELECT id, code, name, address, pincode, phone, licence_name, licence_holder, is_default
                FROM branches WHERE tenant_id = ${ctx.tenantId}
              ) b
            ), '[]'::json),
            'licences', coalesce((
              SELECT json_agg(l ORDER BY l.form_type) FROM (
                SELECT id, branch_id, form_type, number, valid_to::text AS valid_to
                FROM licences WHERE tenant_id = ${ctx.tenantId}
              ) l
            ), '[]'::json),
            'pharmacists', coalesce((
              SELECT json_agg(p ORDER BY p.full_name) FROM (
                SELECT p.id, p.branch_id, p.full_name, p.reg_no, p.council_state, f.storage_key AS photo_key
                FROM pharmacists p
                LEFT JOIN files f ON f.id = p.photo_file_id AND f.tenant_id = p.tenant_id AND f.uploaded
                WHERE p.tenant_id = ${ctx.tenantId} AND p.is_appointed
              ) p
            ), '[]'::json),
            'staff', coalesce((
              SELECT json_agg(st ORDER BY st.is_active DESC, st.role, st.name) FROM (
                SELECT m.user_id, u.name, u.mobile, m.role, m.is_active, (m.pin_hash IS NOT NULL) AS has_pin, m.max_discount_pct::text AS max_discount_pct
                FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.tenant_id = ${ctx.tenantId}
              ) st
            ), '[]'::json)
          ) AS payload`,
    );
    return r!.payload;
  });

  const pharmacists = await Promise.all(
    raw.pharmacists.map(async (p) => ({
      ...p,
      photoUrl: p.photo_key ? await storage.presignGet(p.photo_key, "private", 3600) : null,
    })),
  );
  const d = {
    tenant: raw.tenant,
    settings: {
      roundOff: raw.settings.round_off,
      staffMaxDiscountPct: raw.settings.staff_max_discount_pct,
      managerMaxDiscountPct: raw.settings.manager_max_discount_pct,
      nearExpiryDays: raw.settings.near_expiry_days,
      largeAdjustUnits: raw.settings.large_adjust_units,
      billFooter: raw.settings.bill_footer,
    },
    branches: raw.branches,
    licences: raw.licences,
    pharmacists,
    staff: raw.staff,
  };
  return (
    <>
      <PageHeader title="Settings & staff" sub={`Website: ${d.tenant.slug}`} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Pharmacy">
          <div className="p-4">
            <PharmacyForm
              initial={{
                name: d.tenant.name,
                gstin: d.tenant.gstin,
                gstScheme: d.tenant.gst_scheme,
                roundOff: d.settings.roundOff,
                staffMaxDiscountPct: String(Number(d.settings.staffMaxDiscountPct)),
                managerMaxDiscountPct: String(Number(d.settings.managerMaxDiscountPct)),
                nearExpiryDays: d.settings.nearExpiryDays,
                largeAdjustUnits: d.settings.largeAdjustUnits,
                billFooter: d.settings.billFooter,
              }}
            />
          </div>
        </Card>

        <Card title="Staff">
          <table className="tbl">
            <tbody>
              {d.staff.map((u) => (
                <tr key={u.user_id} className={u.is_active ? "" : "text-slate-400"}>
                  <td>
                    <div className="font-medium">{u.name}</div>
                    <div className="text-xs text-slate-500">{u.mobile}</div>
                  </td>
                  <td>
                    <Badge tone={u.role === "OWNER" ? "purple" : "slate"}>{u.role.charAt(0) + u.role.slice(1).toLowerCase()}</Badge>
                    {u.has_pin ? null : <div className="text-xs text-amber-700">no PIN</div>}
                  </td>
                  <td className="text-right">
                    <StaffRowActions userId={u.user_id} active={u.is_active} self={u.user_id === ctx.userId} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="border-t border-slate-100 p-4">
            <div className="mb-2 text-sm font-medium">Add staff member</div>
            <StaffForm />
          </div>
        </Card>

        {d.branches.map((b) => (
          <Card key={b.id} title={`Branch: ${b.name} (${b.code})`}>
            <div className="space-y-4 p-4">
              <BranchForm initial={b} />
              <div>
                <div className="mb-1 text-sm font-medium">Drug licences</div>
                <ul className="mb-2 text-sm">
                  {d.licences
                    .filter((l) => l.branch_id === b.id)
                    .map((l) => (
                      <li key={l.id} className="flex items-center justify-between border-b border-slate-100 py-1">
                        <span>
                          Form {l.form_type}: <b>{l.number}</b> {l.valid_to ? <span className="text-slate-500">valid to {dateIN(l.valid_to)}</span> : null}
                        </span>
                        <RowButton kind="licence" id={l.id} />
                      </li>
                    ))}
                </ul>
                <LicenceForm branchId={b.id} />
              </div>
              <div>
                <div className="mb-2 text-sm font-medium">Registered pharmacists (shown on your QR website)</div>
                <ul className="mb-3 space-y-2 text-sm">
                  {d.pharmacists
                    .filter((p) => p.branch_id === b.id)
                    .map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-2.5">
                        <div className="flex min-w-0 items-center gap-3">
                          {p.photoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.photoUrl} alt={p.full_name} className="h-12 w-10 shrink-0 rounded-md border border-border object-cover" />
                          ) : (
                            <span className="flex h-12 w-10 shrink-0 items-center justify-center rounded-md bg-primary/15 text-xs font-bold text-primary dark:text-accent">
                              {p.full_name
                                .split(/\s+/)
                                .slice(0, 2)
                                .map((s) => s[0]?.toUpperCase() ?? "")
                                .join("")}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-medium">{p.full_name}</div>
                            <div className="truncate text-xs text-muted-foreground">
                              Reg. {p.reg_no} {p.council_state ? `· ${p.council_state}` : ""}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <PharmacistPhotoButton id={p.id} hasPhoto={Boolean(p.photoUrl)} />
                          <RowButton kind="pharmacist" id={p.id} />
                        </div>
                      </li>
                    ))}
                </ul>
                <PharmacistForm branchId={b.id} />
              </div>
            </div>
          </Card>
        ))}

        <Card title="Add another branch">
          <div className="p-4">
            <BranchForm />
          </div>
        </Card>
      </div>
    </>
  );
}
