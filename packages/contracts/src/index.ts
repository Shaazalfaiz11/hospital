import { z } from "zod";

export const ROLES = ["OWNER", "MANAGER", "PHARMACIST", "STOREKEEPER", "STAFF"] as const;
export type Role = (typeof ROLES)[number];
export const SCHEDULES = ["NONE", "H", "H1", "X"] as const;
export const PAYMENT_MODES = ["CASH", "UPI", "CARD", "CREDIT"] as const;

const money = z.union([z.string(), z.number()]).transform((v) => String(v)).refine((v) => /^-?\d+(\.\d+)?$/.test(v), "Invalid amount");
const uuid = z.string().uuid();
const mobile = z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number");

export const RESERVED_SLUGS = new Set([
  "app",
  "admin",
  "www",
  "api",
  "mail",
  "static",
  "cdn",
  "assets",
  "login",
  "signup",
  "logout",
  "help",
  "support",
  "docs",
  "status",
  "billing",
  "localhost",
]);

export const SlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters")
  .max(40, "Use 40 characters or fewer")
  .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/, "Use lowercase letters, numbers and dashes")
  .refine((v) => !RESERVED_SLUGS.has(v), "This website name is reserved. Choose another.");

// ---------------- Auth ----------------
export const SignupInput = z.object({
  pharmacyName: z.string().min(2).max(120),
  slug: SlugSchema,
  ownerName: z.string().min(2).max(80),
  mobile,
  email: z.string().email().optional().or(z.literal("")),
  password: z.string().min(8).max(100),
  ownerPin: z.string().regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits"),
  stateCode: z.string().length(2).default("09"),
  address: z.string().max(300).optional(),
  pincode: z.string().regex(/^\d{6}$/).optional().or(z.literal("")),
});

export const StaffInput = z.object({
  name: z.string().min(2).max(80),
  mobile,
  password: z.string().min(8).max(100).optional().or(z.literal("")),
  role: z.enum(ROLES),
  pin: z.string().regex(/^\d{4,6}$/).optional().or(z.literal("")),
  maxDiscountPct: z.coerce.number().min(0).max(100).optional().nullable(),
});

export const OpeningStockRow = z.object({
  name: z.string().min(1).max(120),
  unitsPerPack: z.coerce.number().int().min(1).max(1000).default(10),
  batchNo: z.string().min(1).max(40),
  expiry: z.string().min(4),
  mrpPerPack: money,
  costPerPack: money,
  qtyUnits: z.coerce.number().int().min(1),
  gstRate: money.default("12"),
  schedule: z.enum(SCHEDULES).default("NONE"),
  manufacturer: z.string().max(120).optional().nullable(),
});

export const ExpenseInput = z.object({
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: z.string().min(2).max(60),
  amount: money,
  mode: z.enum(PAYMENT_MODES).default("CASH"),
  note: z.string().max(200).optional().nullable(),
});

export const SupplierInput = z.object({
  name: z.string().min(2).max(120),
  gstin: z.string().max(15).optional().nullable(),
  whatsapp: z.string().max(15).optional().nullable(),
  phone: z.string().max(15).optional().nullable(),
  address: z.string().max(300).optional().nullable(),
  dlNo: z.string().max(60).optional().nullable(),
});

export const LoginInput = z.object({
  login: z.string().min(3), // mobile or email
  password: z.string().min(1),
});

export const CATEGORY_COLORS = ["blue", "rose", "pink", "amber", "cyan", "violet", "emerald", "orange", "lime", "slate"] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export const CategoryInput = z.object({
  name: z.string().trim().min(1, "Enter a category name").max(60),
  description: z.string().trim().max(200).optional().nullable(),
  color: z.enum(CATEGORY_COLORS).default("blue"),
});
export type CategoryInput = z.infer<typeof CategoryInput>;

// ---------------- Medicines ----------------
export const MedicineInput = z.object({
  name: z.string().min(1).max(120),
  generic: z.string().max(200).optional().nullable(),
  strength: z.string().max(60).optional().nullable(),
  manufacturer: z.string().max(120).optional().nullable(),
  category: z.string().max(60).optional().nullable(),
  hsn: z.string().max(12).optional().nullable(),
  gstRate: money.default("12"),
  schedule: z.enum(SCHEDULES).default("NONE"),
  unitsPerPack: z.coerce.number().int().min(1).max(1000).default(10),
  packLabel: z.string().max(20).default("strip"),
  looseAllowed: z.coerce.boolean().default(true),
  minStock: z.coerce.number().int().min(0).default(0), // base units
  barcode: z.string().max(40).optional().nullable(),
});
export type MedicineInput = z.infer<typeof MedicineInput>;

// ---------------- Sales ----------------
export const SaleLineInput = z.object({
  medicineId: uuid,
  batchId: uuid.optional().nullable(), // null = FEFO
  qty: z.number().int().positive(), // base units
  discountPct: z.number().min(0).max(100).default(0),
  unitPrice: money.optional().nullable(), // ≤ MRP per unit
});

export const SaleInput = z.object({
  idempotencyKey: z.string().min(8).max(80),
  channel: z.enum(["POS", "ONLINE"]).default("POS"),
  customer: z
    .object({
      id: uuid.optional().nullable(),
      name: z.string().max(80).optional().nullable(),
      mobile: z.string().max(15).optional().nullable(),
      address: z.string().max(300).optional().nullable(),
    })
    .optional(),
  doctor: z
    .object({
      id: uuid.optional().nullable(),
      name: z.string().max(80).optional().nullable(),
      address: z.string().max(300).optional().nullable(),
      regNo: z.string().max(40).optional().nullable(),
    })
    .optional(),
  prescriptionId: uuid.optional().nullable(),
  lines: z.array(SaleLineInput).min(1).max(100),
  payments: z.array(z.object({ mode: z.enum(PAYMENT_MODES), amount: money })).default([]),
  pharmacistPin: z.string().max(8).optional().nullable(),
  overridePin: z.string().max(8).optional().nullable(),
  onlineOrderId: uuid.optional().nullable(),
});
export type SaleInput = z.infer<typeof SaleInput>;

export const CancelSaleInput = z.object({ reason: z.string().min(3).max(200), overridePin: z.string().max(8).optional().nullable() });
export const ReturnSaleInput = z.object({
  reason: z.string().min(3).max(200),
  lines: z.array(z.object({ saleItemId: uuid, qty: z.number().int().positive() })).min(1),
  refundMode: z.enum(PAYMENT_MODES).default("CASH"),
});

// ---------------- Purchases ----------------
export const PurchaseLineInput = z.object({
  medicineId: uuid,
  batchNo: z.string().min(1).max(40),
  expiry: z.string().min(4), // MM/YY or YYYY-MM-DD
  mrpPerPack: money,
  ratePerPack: money,
  qtyPacks: z.coerce.number().int().min(0),
  freePacks: z.coerce.number().int().min(0).default(0),
  discountPct: z.coerce.number().min(0).max(100).default(0),
  gstRate: money,
  hsn: z.string().max(12).optional().nullable(),
  supplierItemName: z.string().max(200).optional().nullable(), // for matching memory
});
export type PurchaseLineInput = z.infer<typeof PurchaseLineInput>;

export const PurchaseInput = z.object({
  supplierId: uuid,
  supplierBillNo: z.string().min(1).max(40),
  billDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lines: z.array(PurchaseLineInput).min(1).max(300),
  printedNet: money.optional().nullable(),
  source: z.enum(["MANUAL", "SCAN_IMAGE", "SCAN_PDF", "EXCEL"]).default("MANUAL"),
  scanId: uuid.optional().nullable(),
  distributorOrderId: uuid.optional().nullable(),
});
export type PurchaseInput = z.infer<typeof PurchaseInput>;

// ---------------- Bill scanning: extraction contract ----------------
/**
 * The schema sent to the LLM as JSON schema. Kept free of numeric range and
 * default constraints (structured outputs support a subset of JSON Schema);
 * ExtractedBill below re-validates the result strictly.
 */
export const ExtractedBillLLM = z.object({
  supplier: z.object({ name: z.string(), gstin: z.string().nullable() }),
  billNo: z.string(),
  billDate: z.string(), // DD/MM/YYYY
  lines: z.array(
    z.object({
      itemName: z.string(),
      pack: z.string().nullable(), // e.g. "10's"
      batchNo: z.string(),
      expiry: z.string(), // MM/YY
      mrp: z.number(),
      rate: z.number(),
      qty: z.number(),
      freeQty: z.number(),
      discountPct: z.number(),
      gstPct: z.number(),
      hsn: z.string().nullable(),
      confidence: z.number(),
    }),
  ),
  totals: z.object({ taxable: z.number(), gst: z.number(), net: z.number() }),
});

export const ExtractedBill = z.object({
  supplier: z.object({ name: z.string(), gstin: z.string().nullable() }),
  billNo: z.string(),
  billDate: z.string(),
  lines: z.array(
    z.object({
      itemName: z.string(),
      pack: z.string().nullable(),
      batchNo: z.string(),
      expiry: z.string(),
      mrp: z.number(),
      rate: z.number(),
      qty: z.number().int(),
      freeQty: z.number().int().default(0),
      discountPct: z.number().default(0),
      gstPct: z.number(),
      hsn: z.string().nullable(),
      confidence: z.number().min(0).max(1),
    }),
  ),
  totals: z.object({ taxable: z.number(), gst: z.number(), net: z.number() }),
});
export type ExtractedBill = z.infer<typeof ExtractedBill>;

export interface ReviewLine {
  idx: number;
  itemName: string;
  pack: string | null;
  batchNo: string;
  expiry: string; // MM/YY as read
  expiryDate: string | null;
  mrp: string;
  rate: string;
  qty: number;
  freeQty: number;
  discountPct: number;
  gstPct: number;
  hsn: string | null;
  confidence: number;
  medicineId: string | null;
  medicineName: string | null;
  matchedBy: "MEMORY" | "BARCODE" | "FUZZY" | null;
  suggestions: { id: string; name: string; score: number }[];
  computedTotal: string;
  flags: string[]; // non-empty = yellow
}

export interface ScanReview {
  supplierId: string | null;
  supplierName: string;
  supplierGstin: string | null;
  billNo: string;
  billDate: string | null;
  printedTotals: { taxable: number; gst: number; net: number };
  computedNet: string;
  totalsMatch: boolean;
  duplicate: boolean;
  lines: ReviewLine[];
  headerFlags: string[];
}

export const ConfirmScanInput = z.object({
  supplierId: uuid,
  supplierBillNo: z.string().min(1),
  billDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lines: z.array(PurchaseLineInput).min(1),
});

// ---------------- Stock ----------------
export const StockAdjustInput = z.object({
  batchId: uuid,
  qtyDelta: z.number().int().refine((v) => v !== 0, "Must not be zero"),
  reason: z.string().min(3).max(200),
  bucket: z.enum(["SELLABLE", "BLOCKED"]).default("SELLABLE"),
  overridePin: z.string().max(8).optional().nullable(),
});
export const StockDamageInput = z.object({ batchId: uuid, qty: z.number().int().positive(), reason: z.string().min(3).max(200) });
export const SupplierReturnInput = z.object({
  batchId: uuid,
  supplierId: uuid,
  qty: z.number().int().positive(),
  fromBucket: z.enum(["SELLABLE", "BLOCKED"]).default("BLOCKED"),
  amount: money,
  reason: z.string().min(3).max(200),
});

// ---------------- Distributor orders ----------------
export const DistributorOrderInput = z.object({
  supplierId: uuid,
  items: z.array(z.object({ medicineId: uuid, qtyPacks: z.number().int().positive() })).min(1),
});

// ---------------- Prescriptions ----------------
export const PrescriptionInput = z.object({
  patientName: z.string().min(1).max(80),
  patientMobile: z.string().max(15).optional().nullable(),
  doctorId: uuid.optional().nullable(),
  doctorName: z.string().max(80).optional().nullable(),
  doctorAddress: z.string().max(300).optional().nullable(),
  doctorRegNo: z.string().max(40).optional().nullable(),
  rxDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  fileIds: z.array(uuid).max(5).default([]),
  notes: z.string().max(500).optional().nullable(),
});

// ---------------- Storefront ----------------
export const OtpSendInput = z.object({ mobile });
export const OtpVerifyInput = z.object({ mobile, code: z.string().regex(/^\d{6}$/), name: z.string().max(80).optional() });
export const PlaceOrderInput = z.object({
  branchCode: z.string().max(20).optional(),
  items: z.array(z.object({ medicineId: uuid, qty: z.number().int().positive().max(1000) })).min(1).max(30),
  fulfilment: z.enum(["PICKUP", "DELIVERY"]),
  address: z.string().max(300).optional().nullable(),
  pincode: z.string().regex(/^\d{6}$/).optional().nullable(),
  prescriptionFileIds: z.array(uuid).max(5).default([]),
  patientName: z.string().max(80).optional().nullable(),
  notes: z.string().max(300).optional().nullable(),
});

// ---------------- Events ----------------
export type AppEventType = "order.new" | "order.updated" | "stock.changed" | "scan.ready" | "sale.created";
export interface AppEvent {
  tenantId: string;
  branchId: string | null;
  type: AppEventType;
  id: string | null;
  data?: Record<string, unknown>;
}

// ---------------- Errors ----------------
export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INSUFFICIENT_STOCK"
  | "PRICE_ABOVE_MRP"
  | "DISCOUNT_LIMIT"
  | "PIN_REQUIRED"
  | "PIN_INVALID"
  | "H1_DETAILS_REQUIRED"
  | "RX_REQUIRED"
  | "DUPLICATE_BILL"
  | "EXPIRED_BATCH"
  | "INVALID_STATE"
  | "RATE_LIMITED"
  | "PAYMENT_REQUIRED"
  | "CONFLICT";

// ---------------- Billing (Razorpay) ----------------
export const PLAN_CODES = ["monthly", "starter_6m"] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export const RazorpayCheckoutInput = z.object({
  planCode: z.enum(PLAN_CODES).default("monthly"),
});

export const RazorpayVerifyInput = z.object({
  razorpay_payment_id: z.string().min(4).max(120),
  razorpay_subscription_id: z.string().min(4).max(120).optional(),
  razorpay_order_id: z.string().min(4).max(120).optional(),
  razorpay_signature: z.string().min(16).max(256),
  planCode: z.enum(PLAN_CODES).optional(),
});

export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public status = 400,
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}
