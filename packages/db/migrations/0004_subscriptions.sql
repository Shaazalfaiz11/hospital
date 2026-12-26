ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "subscription_status" text NOT NULL DEFAULT 'INACTIVE';
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "razorpay_customer_id" text;
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "razorpay_subscription_id" text;
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "razorpay_payment_id" text;
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "subscription_valid_until" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "subscription_updated_at" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "subscription_payments" (
  "id" uuid PRIMARY KEY NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "provider" text DEFAULT 'razorpay' NOT NULL,
  "razorpay_payment_id" text,
  "razorpay_order_id" text,
  "razorpay_subscription_id" text,
  "razorpay_event_id" text,
  "amount_paise" integer DEFAULT 0 NOT NULL,
  "currency" text DEFAULT 'INR' NOT NULL,
  "status" text NOT NULL,
  "source" text DEFAULT 'checkout' NOT NULL,
  "period_end" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sub_payments_tenant_created" ON "subscription_payments" ("tenant_id", "created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sub_payments_rzp_payment_unique" ON "subscription_payments" ("razorpay_payment_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sub_payments_rzp_event_unique" ON "subscription_payments" ("razorpay_event_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tenants_rzp_subscription_idx" ON "tenants" ("razorpay_subscription_id") WHERE "razorpay_subscription_id" IS NOT NULL;
--> statement-breakpoint
SELECT medstore_apply_rls();
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "subscription_payments" TO medstore_app;
