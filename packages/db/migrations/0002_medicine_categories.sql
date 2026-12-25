CREATE TABLE IF NOT EXISTS "medicine_categories" (
  "id" uuid PRIMARY KEY NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "name" text NOT NULL,
  "description" text,
  "color" text DEFAULT 'blue' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "category_name_per_tenant" ON "medicine_categories" ("tenant_id", lower("name"));
--> statement-breakpoint
SELECT medstore_apply_rls();
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "medicine_categories" TO medstore_app;
