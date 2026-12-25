-- The web app and worker connect as medstore_app: not a superuser and without
-- BYPASSRLS, so Row-Level Security policies apply to every query it runs.
-- Migrations run as the owner role (DATABASE_URL_OWNER).
CREATE ROLE medstore_app LOGIN PASSWORD 'medstore_app';
