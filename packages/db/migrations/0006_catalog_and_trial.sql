ALTER TABLE "tenants" ADD COLUMN IF NOT EXISTS "trial_started_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "subscription_payments" ADD COLUMN IF NOT EXISTS "plan_code" text;
--> statement-breakpoint
ALTER TABLE "medicines" ADD COLUMN IF NOT EXISTS "in_built" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "medicines" ADD COLUMN IF NOT EXISTS "show_on_website" boolean NOT NULL DEFAULT true;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "medicines_website_visible_idx"
  ON "medicines" ("tenant_id", "show_on_website", "in_built")
  WHERE "is_active" = true;
