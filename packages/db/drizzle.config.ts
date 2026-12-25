import { defineConfig } from "drizzle-kit";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const rootEnv = resolve(process.cwd(), "../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: {
    // Migrations run as the owner role; the app connects as medstore_app (RLS applies).
    url: process.env.DATABASE_URL_OWNER ?? process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL!,
  },
  strict: true,
});
