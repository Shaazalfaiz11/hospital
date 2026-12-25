-- POS / website search (typo tolerant)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS medicines_search_trgm ON medicines USING gin (search_text gin_trgm_ops);
--> statement-breakpoint

-- Row-Level Security on every pharmacy-owned table (any table with tenant_id),
-- except memberships, which login reads by user id across pharmacies.
-- Fails closed: with neither app.tenant_id nor app.bypass_rls set, no rows match.
CREATE OR REPLACE FUNCTION medstore_apply_rls() RETURNS void LANGUAGE plpgsql AS $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public' AND c.column_name = 'tenant_id'
      AND t.table_type = 'BASE TABLE' AND c.table_name NOT IN ('memberships')
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', r.table_name);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', r.table_name);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (current_setting(''app.bypass_rls'', true) = ''on''
                OR tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')::uuid)
         WITH CHECK (current_setting(''app.bypass_rls'', true) = ''on''
                OR tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')::uuid)',
      r.table_name);
  END LOOP;
END $$;
--> statement-breakpoint
SELECT medstore_apply_rls();
--> statement-breakpoint

-- Application role. Locally infra/db-init creates it with LOGIN; on Neon run
--   ALTER ROLE medstore_app LOGIN PASSWORD '...';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'medstore_app') THEN
    CREATE ROLE medstore_app NOLOGIN;
  END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO medstore_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO medstore_app;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO medstore_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medstore_app;
--> statement-breakpoint
-- pg-boss creates its own schema on first start.
DO $$ BEGIN EXECUTE format('GRANT CREATE ON DATABASE %I TO medstore_app', current_database()); END $$;
--> statement-breakpoint

-- Append-only history: stock moves, the H1 register and the audit log.
CREATE OR REPLACE FUNCTION medstore_forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END $$;
--> statement-breakpoint
CREATE TRIGGER h1_register_append_only BEFORE UPDATE OR DELETE ON h1_register
  FOR EACH ROW EXECUTE FUNCTION medstore_forbid_change();
--> statement-breakpoint
CREATE TRIGGER stock_moves_append_only BEFORE UPDATE OR DELETE ON stock_moves
  FOR EACH ROW EXECUTE FUNCTION medstore_forbid_change();
--> statement-breakpoint
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION medstore_forbid_change();
