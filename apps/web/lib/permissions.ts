import type { Role } from "@medstore/contracts";

const ALL: Role[] = ["OWNER", "MANAGER", "PHARMACIST", "STOREKEEPER", "STAFF"];
const MGMT: Role[] = ["OWNER", "MANAGER"];

/** Permission map, checked in every route handler and page via requirePermission(). */
export const PERMISSIONS = {
  "dashboard.money": MGMT, // profit and purchase cost: owner/manager only
  "sales.create": ALL,
  "sales.cancel": MGMT, // others need a manager PIN
  "sales.return": ALL,
  "stock.view": ALL,
  "stock.cost": [...MGMT, "STOREKEEPER"],
  "stock.adjust": MGMT,
  "medicines.edit": [...MGMT, "STOREKEEPER", "PHARMACIST"],
  "purchases.manage": [...MGMT, "STOREKEEPER"],
  "suppliers.manage": [...MGMT, "STOREKEEPER"],
  "distributor_orders.manage": [...MGMT, "STOREKEEPER"],
  "prescriptions.upload": ALL,
  "prescriptions.verify": ["OWNER", "PHARMACIST"],
  "h1.view": ["OWNER", "MANAGER", "PHARMACIST"],
  "orders.manage": ALL,
  "reports.profit": MGMT,
  "expenses.manage": MGMT,
  "website.manage": MGMT,
  "settings.manage": ["OWNER"],
  "users.manage": ["OWNER"],
} satisfies Record<string, Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export const can = (role: Role, perm: Permission) => (PERMISSIONS[perm] as Role[]).includes(role);
