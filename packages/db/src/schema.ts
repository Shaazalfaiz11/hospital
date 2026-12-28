import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { v7 as uuidv7 } from "uuid";

// ---------------------------------------------------------------- helpers
const pk = () => uuid("id").primaryKey().$defaultFn(() => uuidv7());
const tenantRef = () => uuid("tenant_id").notNull().references(() => tenants.id);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const money = (name: string) => numeric(name, { precision: 14, scale: 2 }).notNull().default("0");
const unitMoney = (name: string) => numeric(name, { precision: 14, scale: 4 }).notNull().default("0");
const rate = (name: string) => numeric(name, { precision: 5, scale: 2 }).notNull().default("0");
const bizDate = (name: string) => date(name, { mode: "string" });

// ---------------------------------------------------------------- enums
export const roleEnum = pgEnum("role", ["OWNER", "MANAGER", "PHARMACIST", "STOREKEEPER", "STAFF"]);
export const scheduleEnum = pgEnum("drug_schedule", ["NONE", "H", "H1", "X"]);
export const saleStatusEnum = pgEnum("sale_status", ["FINAL", "CANCELLED"]);
export const channelEnum = pgEnum("sale_channel", ["POS", "ONLINE"]);
export const purchaseStatusEnum = pgEnum("purchase_status", ["DRAFT", "FINAL", "VOID"]);
export const purchaseSourceEnum = pgEnum("purchase_source", ["MANUAL", "SCAN_IMAGE", "SCAN_PDF", "EXCEL"]);
export const scanStatusEnum = pgEnum("scan_status", ["QUEUED", "READING", "NEEDS_REVIEW", "CONFIRMED", "FAILED"]);
export const orderStatusEnum = pgEnum("order_status", [
  "NEW",
  "ACCEPTED",
  "READY",
  "OUT_FOR_DELIVERY",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
]);
export const fulfilmentEnum = pgEnum("fulfilment", ["PICKUP", "DELIVERY"]);
export const distOrderStatusEnum = pgEnum("dist_order_status", ["DRAFT", "SENT", "RECEIVED", "CANCELLED"]);
export const rxStatusEnum = pgEnum("rx_status", ["PENDING", "VERIFIED", "REJECTED"]);
export const paymentModeEnum = pgEnum("payment_mode", ["CASH", "UPI", "CARD", "CREDIT"]);
export const moveTypeEnum = pgEnum("move_type", [
  "OPENING",
  "PURCHASE",
  "SALE",
  "SALE_CANCEL",
  "SALE_RETURN",
  "ADJUST",
  "DAMAGE",
  "EXPIRE",
  "SUPPLIER_RETURN",
]);
export const bucketEnum = pgEnum("stock_bucket", ["SELLABLE", "BLOCKED"]);

// ---------------------------------------------------------------- tenancy
export const tenants = pgTable("tenants", {
  id: pk(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  gstin: text("gstin"),
  gstScheme: text("gst_scheme").notNull().default("REGULAR"),
  stateCode: text("state_code").notNull().default("09"),
  status: text("status").notNull().default("ACTIVE"),
  plan: text("plan").notNull().default("TRIAL"),
  subscriptionStatus: text("subscription_status").notNull().default("INACTIVE"),
  razorpayCustomerId: text("razorpay_customer_id"),
  razorpaySubscriptionId: text("razorpay_subscription_id"),
  razorpayPaymentId: text("razorpay_payment_id"),
  trialStartedAt: timestamp("trial_started_at", { withTimezone: true }),
  subscriptionValidUntil: timestamp("subscription_valid_until", { withTimezone: true }),
  subscriptionUpdatedAt: timestamp("subscription_updated_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const subscriptionPayments = pgTable(
  "subscription_payments",
  {
    id: pk(),
    tenantId: tenantRef(),
    provider: text("provider").notNull().default("razorpay"),
    razorpayPaymentId: text("razorpay_payment_id"),
    razorpayOrderId: text("razorpay_order_id"),
    razorpaySubscriptionId: text("razorpay_subscription_id"),
    razorpayEventId: text("razorpay_event_id"),
    amountPaise: integer("amount_paise").notNull().default(0),
    currency: text("currency").notNull().default("INR"),
    status: text("status").notNull(),
    planCode: text("plan_code"),
    source: text("source").notNull().default("checkout"),
    periodEnd: timestamp("period_end", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("sub_payments_tenant_created").on(t.tenantId, t.createdAt),
    uniqueIndex("sub_payments_rzp_payment_unique").on(t.razorpayPaymentId),
    uniqueIndex("sub_payments_rzp_event_unique").on(t.razorpayEventId),
  ],
);

export const branches = pgTable(
  "branches",
  {
    id: pk(),
    tenantId: tenantRef(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    address: text("address"),
    pincode: text("pincode"),
    phone: text("phone"),
    licenceName: text("licence_name"),
    licenceHolder: text("licence_holder"),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("branches_code").on(t.tenantId, t.code)],
);

export const files = pgTable(
  "files",
  {
    id: pk(),
    tenantId: tenantRef(),
    storageKey: text("storage_key").notNull(),
    bucket: text("bucket").notNull().default("private"),
    purpose: text("purpose").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull().default(0),
    uploaded: boolean("uploaded").notNull().default(false),
    createdBy: uuid("created_by"),
    createdAt: createdAt(),
  },
  (t) => [index("files_tenant").on(t.tenantId, t.createdAt)],
);

export const licences = pgTable("licences", {
  id: pk(),
  tenantId: tenantRef(),
  branchId: uuid("branch_id").notNull().references(() => branches.id),
  formType: text("form_type").notNull(), // e.g. 20B, 21B
  number: text("number").notNull(),
  validTo: bizDate("valid_to"),
  fileId: uuid("file_id").references(() => files.id),
  createdAt: createdAt(),
});

export const pharmacists = pgTable("pharmacists", {
  id: pk(),
  tenantId: tenantRef(),
  branchId: uuid("branch_id").notNull().references(() => branches.id),
  fullName: text("full_name").notNull(),
  regNo: text("reg_no").notNull(),
  councilState: text("council_state"),
  photoFileId: uuid("photo_file_id").references(() => files.id),
  isAppointed: boolean("is_appointed").notNull().default(true),
  createdAt: createdAt(),
});

export const settings = pgTable("settings", {
  tenantId: uuid("tenant_id").primaryKey().references(() => tenants.id),
  roundOff: boolean("round_off").notNull().default(true),
  staffMaxDiscountPct: rate("staff_max_discount_pct").default("10"),
  managerMaxDiscountPct: rate("manager_max_discount_pct").default("30"),
  nearExpiryDays: integer("near_expiry_days").notNull().default(30),
  onlineOrdersEnabled: boolean("online_orders_enabled").notNull().default(false),
  deliveryPincodes: text("delivery_pincodes").array().notNull().default(sql`'{}'::text[]`),
  autoCancelMinutes: integer("auto_cancel_minutes").notNull().default(240),
  uncollectedReleaseHours: integer("uncollected_release_hours").notNull().default(48),
  fewLeftPacks: integer("few_left_packs").notNull().default(3),
  largeAdjustUnits: integer("large_adjust_units").notNull().default(100),
  billFooter: text("bill_footer"),
});

// ---------------------------------------------------------------- users
export const users = pgTable("users", {
  id: pk(),
  name: text("name").notNull(),
  mobile: text("mobile").unique(),
  email: text("email").unique(),
  passwordHash: text("password_hash").notNull(),
  passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: pk(),
    userId: uuid("user_id").notNull().references(() => users.id),
    tokenHash: text("token_hash").notNull().unique(),
    activeTenantId: uuid("active_tenant_id").references(() => tenants.id),
    activeBranchId: uuid("active_branch_id").references(() => branches.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user").on(t.userId)],
);

/** Not under RLS: read by user id during login to list a user's pharmacies. */
export const memberships = pgTable(
  "memberships",
  {
    id: pk(),
    userId: uuid("user_id").notNull().references(() => users.id),
    tenantId: tenantRef(),
    role: roleEnum("role").notNull(),
    branchIds: uuid("branch_ids").array().notNull().default(sql`'{}'::uuid[]`), // empty = all branches
    pinHash: text("pin_hash"),
    maxDiscountPct: numeric("max_discount_pct", { precision: 5, scale: 2 }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("memberships_user_tenant").on(t.userId, t.tenantId), index("memberships_tenant").on(t.tenantId)],
);

// ---------------------------------------------------------------- catalogue
export const medicines = pgTable(
  "medicines",
  {
    id: pk(),
    tenantId: tenantRef(),
    name: text("name").notNull(),
    generic: text("generic"),
    strength: text("strength"),
    manufacturer: text("manufacturer"),
    category: text("category"),
    hsn: text("hsn"),
    gstRate: rate("gst_rate").default("12"),
    schedule: scheduleEnum("schedule").notNull().default("NONE"),
    unitsPerPack: integer("units_per_pack").notNull().default(10),
    packLabel: text("pack_label").notNull().default("strip"),
    looseAllowed: boolean("loose_allowed").notNull().default(true),
    minStock: integer("min_stock").notNull().default(0), // base units
    inBuilt: boolean("in_built").notNull().default(false),
    showOnWebsite: boolean("show_on_website").notNull().default(true),
    isActive: boolean("is_active").notNull().default(true),
    searchText: text("search_text").generatedAlwaysAs(
      sql`lower(name || ' ' || coalesce(generic, '') || ' ' || coalesce(strength, '') || ' ' || coalesce(manufacturer, ''))`,
    ),
    createdAt: createdAt(),
  },
  (t) => [
    index("medicines_name_prefix").using("btree", t.tenantId, sql`lower(${t.name}) text_pattern_ops`).where(sql`is_active`),
  ],
);

export const medicineBarcodes = pgTable(
  "medicine_barcodes",
  {
    id: pk(),
    tenantId: tenantRef(),
    medicineId: uuid("medicine_id").notNull().references(() => medicines.id),
    barcode: text("barcode").notNull(),
  },
  (t) => [uniqueIndex("barcode_per_tenant").on(t.tenantId, t.barcode)],
);

export const medicineCategories = pgTable(
  "medicine_categories",
  {
    id: pk(),
    tenantId: tenantRef(),
    name: text("name").notNull(),
    description: text("description"),
    color: text("color").notNull().default("blue"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("category_name_per_tenant").on(t.tenantId, sql`lower(${t.name})`)],
);

// ---------------------------------------------------------------- stock
export const batches = pgTable(
  "batches",
  {
    id: pk(),
    tenantId: tenantRef(),
    medicineId: uuid("medicine_id").notNull().references(() => medicines.id),
    batchNo: text("batch_no").notNull(),
    expiryDate: bizDate("expiry_date").notNull(),
    mrpPerPack: money("mrp_per_pack"),
    unitCost: unitMoney("unit_cost"), // weighted average, ex-GST, per base unit
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("batch_per_medicine").on(t.tenantId, t.medicineId, sql`upper(${t.batchNo})`)],
);

export const stock = pgTable(
  "stock",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    batchId: uuid("batch_id").notNull().references(() => batches.id),
    medicineId: uuid("medicine_id").notNull().references(() => medicines.id),
    expiryDate: bizDate("expiry_date").notNull(),
    qtySellable: integer("qty_sellable").notNull().default(0),
    qtyBlocked: integer("qty_blocked").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("stock_branch_batch").on(t.branchId, t.batchId),
    index("stock_fefo").on(t.tenantId, t.branchId, t.medicineId, t.expiryDate, t.batchId).where(sql`qty_sellable > 0`),
    check("stock_sellable_nonneg", sql`${t.qtySellable} >= 0`),
    check("stock_blocked_nonneg", sql`${t.qtyBlocked} >= 0`),
  ],
);

export const stockMoves = pgTable(
  "stock_moves",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    batchId: uuid("batch_id").notNull().references(() => batches.id),
    medicineId: uuid("medicine_id").notNull().references(() => medicines.id),
    type: moveTypeEnum("type").notNull(),
    bucket: bucketEnum("bucket").notNull().default("SELLABLE"),
    qtyDelta: integer("qty_delta").notNull(),
    balanceAfter: integer("balance_after").notNull(),
    unitCost: unitMoney("unit_cost"),
    refType: text("ref_type"),
    refId: uuid("ref_id"),
    reason: text("reason"),
    userId: uuid("user_id"),
    createdAt: createdAt(),
  },
  (t) => [
    index("moves_by_batch").on(t.tenantId, t.batchId, t.createdAt),
    index("moves_by_type_day").on(t.tenantId, t.branchId, t.type, t.createdAt),
  ],
);

// ---------------------------------------------------------------- distributors
export const suppliers = pgTable(
  "suppliers",
  {
    id: pk(),
    tenantId: tenantRef(),
    name: text("name").notNull(),
    gstin: text("gstin"),
    whatsapp: text("whatsapp"),
    phone: text("phone"),
    address: text("address"),
    dlNo: text("dl_no"),
    balance: money("balance"),
    excelLayout: jsonb("excel_layout").$type<Record<string, string>>(),
    createdAt: createdAt(),
  },
  (t) => [index("suppliers_tenant").on(t.tenantId, t.name)],
);

export const supplierItemMap = pgTable(
  "supplier_item_map",
  {
    id: pk(),
    tenantId: tenantRef(),
    supplierId: uuid("supplier_id").notNull().references(() => suppliers.id),
    supplierItemName: text("supplier_item_name").notNull(), // normalised
    medicineId: uuid("medicine_id").notNull().references(() => medicines.id),
    unitsPerPackHint: integer("units_per_pack_hint"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("supplier_item_once").on(t.tenantId, t.supplierId, t.supplierItemName)],
);

export const distributorOrders = pgTable(
  "distributor_orders",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    supplierId: uuid("supplier_id").notNull().references(() => suppliers.id),
    orderNo: text("order_no").notNull(),
    status: distOrderStatusEnum("status").notNull().default("DRAFT"),
    shareToken: text("share_token").notNull().unique(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    receivedPurchaseId: uuid("received_purchase_id"),
    createdBy: uuid("created_by"),
    createdAt: createdAt(),
  },
  (t) => [index("dist_orders_tenant").on(t.tenantId, t.supplierId, t.status)],
);

export const distributorOrderItems = pgTable("distributor_order_items", {
  id: pk(),
  tenantId: tenantRef(),
  orderId: uuid("order_id").notNull().references(() => distributorOrders.id),
  medicineId: uuid("medicine_id").notNull().references(() => medicines.id),
  qtyPacks: integer("qty_packs").notNull(),
  receivedPacks: integer("received_packs"),
});

// ---------------------------------------------------------------- purchases
export const purchases = pgTable(
  "purchases",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    supplierId: uuid("supplier_id").notNull().references(() => suppliers.id),
    supplierBillNo: text("supplier_bill_no").notNull(),
    billDate: bizDate("bill_date").notNull(),
    fy: text("fy").notNull(),
    status: purchaseStatusEnum("status").notNull().default("FINAL"),
    source: purchaseSourceEnum("source").notNull().default("MANUAL"),
    scanId: uuid("scan_id"),
    distributorOrderId: uuid("distributor_order_id"),
    taxable: money("taxable"),
    gst: money("gst"),
    net: money("net"),
    createdBy: uuid("created_by"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("supplier_bill_once")
      .on(t.tenantId, t.supplierId, sql`lower(${t.supplierBillNo})`, t.fy)
      .where(sql`status <> 'VOID'`),
    index("purchases_by_day").on(t.tenantId, t.branchId, t.billDate),
  ],
);

export const purchaseItems = pgTable("purchase_items", {
  id: pk(),
  tenantId: tenantRef(),
  purchaseId: uuid("purchase_id").notNull().references(() => purchases.id),
  medicineId: uuid("medicine_id").notNull().references(() => medicines.id),
  batchId: uuid("batch_id").notNull().references(() => batches.id),
  batchNo: text("batch_no").notNull(),
  expiryDate: bizDate("expiry_date").notNull(),
  mrpPerPack: money("mrp_per_pack"),
  ratePerPack: unitMoney("rate_per_pack"),
  qtyPacks: integer("qty_packs").notNull(),
  freePacks: integer("free_packs").notNull().default(0),
  discountPct: rate("discount_pct"),
  gstRate: rate("gst_rate"),
  taxable: money("taxable"),
  gst: money("gst"),
  total: money("total"),
  units: integer("units").notNull(),
  unitCost: unitMoney("unit_cost"),
  supplierItemName: text("supplier_item_name"),
});

export const billScans = pgTable(
  "bill_scans",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    fileIds: uuid("file_ids").array().notNull(),
    sourceType: text("source_type").notNull(), // IMAGE | PDF | EXCEL
    supplierId: uuid("supplier_id").references(() => suppliers.id),
    hintBillNo: text("hint_bill_no"),
    hintBillDate: bizDate("hint_bill_date"),
    status: scanStatusEnum("status").notNull().default("QUEUED"),
    extracted: jsonb("extracted"),
    review: jsonb("review"),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    purchaseId: uuid("purchase_id"),
    createdBy: uuid("created_by"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bill_scans_status").on(t.tenantId, t.status)],
);

// ---------------------------------------------------------------- customers & prescriptions
export const customers = pgTable(
  "customers",
  {
    id: pk(),
    tenantId: tenantRef(),
    name: text("name"),
    mobile: text("mobile"),
    address: text("address"),
    consentSms: boolean("consent_sms").notNull().default(true),
    consentWhatsapp: boolean("consent_whatsapp").notNull().default(false),
    creditBalance: money("credit_balance"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("customers_mobile").on(t.tenantId, t.mobile)],
);

export const doctors = pgTable(
  "doctors",
  {
    id: pk(),
    tenantId: tenantRef(),
    name: text("name").notNull(),
    regNo: text("reg_no"),
    address: text("address"),
    phone: text("phone"),
    createdAt: createdAt(),
  },
  (t) => [index("doctors_tenant").on(t.tenantId, t.name)],
);

export const prescriptions = pgTable(
  "prescriptions",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    customerId: uuid("customer_id").references(() => customers.id),
    patientName: text("patient_name").notNull(),
    patientMobile: text("patient_mobile"),
    doctorId: uuid("doctor_id").references(() => doctors.id),
    doctorName: text("doctor_name"),
    doctorAddress: text("doctor_address"),
    rxDate: bizDate("rx_date"),
    status: rxStatusEnum("status").notNull().default("PENDING"),
    source: text("source").notNull().default("COUNTER"), // COUNTER | WEBSITE | PROFILE
    verifiedBy: uuid("verified_by"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    notes: text("notes"),
    createdBy: uuid("created_by"),
    createdAt: createdAt(),
  },
  (t) => [index("rx_tenant").on(t.tenantId, t.branchId, t.createdAt)],
);

export const prescriptionPages = pgTable("prescription_pages", {
  id: pk(),
  tenantId: tenantRef(),
  prescriptionId: uuid("prescription_id").notNull().references(() => prescriptions.id),
  fileId: uuid("file_id").notNull().references(() => files.id),
  pageNo: integer("page_no").notNull(),
});

// ---------------------------------------------------------------- sales
export const sales = pgTable(
  "sales",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    billNo: text("bill_no").notNull(),
    billDate: bizDate("bill_date").notNull(),
    fy: text("fy").notNull(),
    channel: channelEnum("channel").notNull().default("POS"),
    status: saleStatusEnum("status").notNull().default("FINAL"),
    customerId: uuid("customer_id").references(() => customers.id),
    customerName: text("customer_name"),
    customerMobile: text("customer_mobile"),
    doctorName: text("doctor_name"),
    doctorAddress: text("doctor_address"),
    prescriptionId: uuid("prescription_id").references(() => prescriptions.id),
    onlineOrderId: uuid("online_order_id"),
    gross: money("gross"),
    discount: money("discount"),
    taxable: money("taxable"),
    gst: money("gst"),
    cgst: money("cgst"),
    sgst: money("sgst"),
    roundOff: money("round_off"),
    net: money("net"),
    cogs: money("cogs"),
    idempotencyKey: text("idempotency_key").notNull(),
    createdBy: uuid("created_by"),
    createdAt: createdAt(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    cancelledBy: uuid("cancelled_by"),
  },
  (t) => [
    index("sales_by_day").on(t.tenantId, t.branchId, t.billDate),
    uniqueIndex("one_bill_per_key").on(t.tenantId, t.idempotencyKey),
    uniqueIndex("bill_no_once").on(t.tenantId, t.branchId, t.billNo),
  ],
);

export const saleItems = pgTable(
  "sale_items",
  {
    id: pk(),
    tenantId: tenantRef(),
    saleId: uuid("sale_id").notNull().references(() => sales.id),
    medicineId: uuid("medicine_id").notNull().references(() => medicines.id),
    batchId: uuid("batch_id").notNull().references(() => batches.id),
    qty: integer("qty").notNull(), // base units
    mrpPerUnit: unitMoney("mrp_per_unit"),
    unitPrice: unitMoney("unit_price"),
    discountPct: rate("discount_pct"),
    grossAmount: money("gross_amount"),
    discountAmount: money("discount_amount"),
    taxableAmount: money("taxable_amount"),
    gstRate: rate("gst_rate"),
    gstAmount: money("gst_amount"),
    netAmount: money("net_amount"),
    unitCost: unitMoney("unit_cost"), // snapshot at sale time
    returnedQty: integer("returned_qty").notNull().default(0),
  },
  (t) => [index("sale_items_sale").on(t.saleId), index("sale_items_medicine").on(t.tenantId, t.medicineId)],
);

export const salePayments = pgTable("sale_payments", {
  id: pk(),
  tenantId: tenantRef(),
  saleId: uuid("sale_id").notNull().references(() => sales.id),
  mode: paymentModeEnum("mode").notNull(),
  amount: money("amount"),
  createdAt: createdAt(),
});

export const saleReturns = pgTable(
  "sale_returns",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    saleId: uuid("sale_id").notNull().references(() => sales.id),
    returnNo: text("return_no").notNull(),
    returnDate: bizDate("return_date").notNull(),
    reason: text("reason").notNull(),
    refundMode: paymentModeEnum("refund_mode").notNull().default("CASH"),
    taxable: money("taxable"),
    gst: money("gst"),
    net: money("net"),
    cogs: money("cogs"),
    createdBy: uuid("created_by"),
    createdAt: createdAt(),
  },
  (t) => [index("returns_by_day").on(t.tenantId, t.branchId, t.returnDate)],
);

export const saleReturnItems = pgTable("sale_return_items", {
  id: pk(),
  tenantId: tenantRef(),
  returnId: uuid("return_id").notNull().references(() => saleReturns.id),
  saleItemId: uuid("sale_item_id").notNull().references(() => saleItems.id),
  batchId: uuid("batch_id").notNull().references(() => batches.id),
  qty: integer("qty").notNull(),
  taxableAmount: money("taxable_amount"),
  gstRate: rate("gst_rate"),
  gstAmount: money("gst_amount"),
  netAmount: money("net_amount"),
  unitCost: unitMoney("unit_cost"),
});

export const docSequences = pgTable(
  "doc_sequences",
  {
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    series: text("series").notNull(), // BILL, RET, ORD, DO, DN
    fy: text("fy").notNull(),
    nextNo: integer("next_no").notNull(),
  },
  (t) => [primaryKey({ columns: [t.branchId, t.series, t.fy] })],
);

export const h1Register = pgTable(
  "h1_register",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    serial: integer("serial").notNull(),
    entryDate: bizDate("entry_date").notNull(),
    patientName: text("patient_name").notNull(),
    patientAddress: text("patient_address"),
    doctorName: text("doctor_name").notNull(),
    doctorAddress: text("doctor_address").notNull(),
    medicineId: uuid("medicine_id").notNull(),
    medicineName: text("medicine_name").notNull(),
    batchNo: text("batch_no").notNull(),
    qty: integer("qty").notNull(),
    pharmacistUserId: uuid("pharmacist_user_id").notNull(),
    pharmacistName: text("pharmacist_name").notNull(),
    saleId: uuid("sale_id").notNull(),
    saleItemId: uuid("sale_item_id").notNull(),
    billNo: text("bill_no").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("h1_by_day").on(t.tenantId, t.branchId, t.entryDate)],
);

// ---------------------------------------------------------------- online orders
export const onlineOrders = pgTable(
  "online_orders",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    orderNo: text("order_no").notNull(),
    customerId: uuid("customer_id").notNull().references(() => customers.id),
    status: orderStatusEnum("status").notNull().default("NEW"),
    fulfilment: fulfilmentEnum("fulfilment").notNull(),
    address: text("address"),
    pincode: text("pincode"),
    patientName: text("patient_name"),
    notes: text("notes"),
    prescriptionId: uuid("prescription_id").references(() => prescriptions.id),
    needsRx: boolean("needs_rx").notNull().default(false),
    saleId: uuid("sale_id"),
    handoverOtp: text("handover_otp"),
    estimatedTotal: money("estimated_total"),
    rejectReason: text("reject_reason"),
    paymentMode: paymentModeEnum("payment_mode"),
    createdAt: createdAt(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    readyAt: timestamp("ready_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("order_no_once").on(t.tenantId, t.orderNo),
    index("orders_queue").on(t.tenantId, t.branchId, t.status, t.createdAt),
    index("orders_customer").on(t.tenantId, t.customerId),
  ],
);

export const orderItems = pgTable("order_items", {
  id: pk(),
  tenantId: tenantRef(),
  orderId: uuid("order_id").notNull().references(() => onlineOrders.id),
  medicineId: uuid("medicine_id").notNull().references(() => medicines.id),
  qty: integer("qty").notNull(), // base units
  mrpPerUnit: unitMoney("mrp_per_unit"),
});

export const customerOtps = pgTable(
  "customer_otps",
  {
    id: pk(),
    tenantId: tenantRef(),
    mobile: text("mobile").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("otps_mobile").on(t.tenantId, t.mobile, t.createdAt)],
);

export const customerSessions = pgTable("customer_sessions", {
  id: pk(),
  tenantId: tenantRef(),
  customerId: uuid("customer_id").notNull().references(() => customers.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------- money, website, records
export const expenses = pgTable(
  "expenses",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    expenseDate: bizDate("expense_date").notNull(),
    category: text("category").notNull(),
    amount: money("amount"),
    mode: paymentModeEnum("mode").notNull().default("CASH"),
    note: text("note"),
    createdBy: uuid("created_by"),
    createdAt: createdAt(),
  },
  (t) => [index("expenses_by_day").on(t.tenantId, t.branchId, t.expenseDate)],
);

export const debitNotes = pgTable("debit_notes", {
  id: pk(),
  tenantId: tenantRef(),
  branchId: uuid("branch_id").notNull().references(() => branches.id),
  supplierId: uuid("supplier_id").notNull().references(() => suppliers.id),
  noteNo: text("note_no").notNull(),
  noteDate: bizDate("note_date").notNull(),
  batchId: uuid("batch_id").notNull().references(() => batches.id),
  qty: integer("qty").notNull(),
  amount: money("amount"),
  reason: text("reason").notNull(),
  createdBy: uuid("created_by"),
  createdAt: createdAt(),
});

export const siteSettings = pgTable("site_settings", {
  tenantId: uuid("tenant_id").primaryKey().references(() => tenants.id),
  theme: text("theme").notNull().default("teal"),
  primaryColor: text("primary_color").notNull().default("#0f766e"),
  logoFileId: uuid("logo_file_id").references(() => files.id),
  tagline: text("tagline"),
  about: text("about"),
  hours: text("hours"),
  phone: text("phone"),
  whatsapp: text("whatsapp"),
  mapUrl: text("map_url"),
  googleReviewUrl: text("google_review_url"),
});

export const stockRecords = pgTable(
  "stock_records",
  {
    id: pk(),
    tenantId: tenantRef(),
    branchId: uuid("branch_id").notNull().references(() => branches.id),
    recordDate: bizDate("record_date").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
    itemCount: integer("item_count").notNull(),
    fileId: uuid("file_id").notNull().references(() => files.id),
  },
  (t) => [uniqueIndex("stock_record_once").on(t.branchId, t.recordDate)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: pk(),
    tenantId: tenantRef(),
    userId: uuid("user_id"),
    action: text("action").notNull(),
    entity: text("entity"),
    entityId: uuid("entity_id"),
    before: jsonb("before"),
    after: jsonb("after"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_tenant").on(t.tenantId, t.at)],
);
