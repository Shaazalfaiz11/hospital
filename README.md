# MedStore: pharmacy software for Indian medical stores

One multi-tenant app covering the seven features in the product spec:

| Feature | Where |
|---|---|
| Dashboard | `/` (today's sales, profit, low stock, expiring, online orders) |
| POS billing | `/pos` (keyboard-first, FEFO batches, Schedule H/H1 rules, PIN overrides, 80 mm / A5 print) |
| Stock & inventory, bill scanning | `/stock`, `/medicines`, `/purchases`, `/purchases/scan` (photo/PDF via AI, Excel without AI) |
| WhatsApp distributor orders | `/distributor` (builds the order, opens WhatsApp, distributor sees a share link) |
| Prescriptions & H1 register | `/prescriptions`, `/h1` (append-only, printable) |
| Profit & loss | `/reports`, `/reports/gst`, `/expenses` |
| QR, website, online ordering | `/website`, `/print/poster` (QR), storefront at `{shop}.<domain>` with OTP login, cart, Rx upload and order tracking |

## Run it locally

Needs Node 22+, Docker, and pnpm (`corepack enable` picks the pinned version).

```bash
pnpm install
cp .env.example .env          # works as-is for local use
pnpm run setup                # starts Postgres (port 5434), migrates, seeds a demo pharmacy
pnpm start                    # builds once, then runs web on :3100 + worker (fast: pages in ~0.1 s)
```

Use `pnpm start` to use or demo the app. Use `pnpm dev` only while changing code: it recompiles each page on
first visit (1-9 s with Turbopack) and needs much more memory. On an 8 GB machine, close unused browser tabs and
apps while Docker and the dev server run.

| URL | What |
|---|---|
| http://app.localhost:3100 | Staff app |
| http://shivamedicals.localhost:3100 | Demo pharmacy's website |
| http://admin.localhost:3100 | Platform console (mobiles listed in `PLATFORM_ADMINS`) |

Demo logins (password `demo1234`): owner `9999999999` (PIN 1234), pharmacist `9888888888` (PIN 2222), staff `9777777777`.
Without an MSG91 key, website OTPs are shown on screen (development only; production refuses to send OTPs until MSG91 is set up).

Bill **photos/PDFs** need `GEMINI_API_KEY` (or `LLM_PROVIDER=claude`). Excel/CSV bills never use AI.

## Layout

```
apps/web        Next.js 15 (App Router): staff app, storefront, admin. Mutations are Server Actions.
apps/worker     pg-boss jobs: bill scans, SMS, image resize, expiry sweep, daily stock record,
                low-stock digest, auto-cancel stale orders, nightly stock reconciliation
packages/core   All business rules (sales, purchases, stock, orders, reports, scanning)
packages/db     Drizzle schema, migrations, RLS helpers (withTenant / withSystem)
packages/calc   Money, GST, FEFO and quantity maths (decimal.js, unit-tested)
packages/contracts  zod input schemas and shared types
```

Rules worth knowing before changing anything:

- **Money** is `NUMERIC` in Postgres and `decimal.js` in code, never JS floats. MRP is GST-inclusive.
- **Stock** is kept in base units (tablets, not strips). Every change goes through `moveStock()`, which writes an append-only `stock_moves` row; `reconcileStock()` proves `stock` equals the sum of moves.
- **Tenancy**: the app connects as `medstore_app` (no superuser, no BYPASSRLS), so Row-Level Security filters every query. Use `withTenant(tenantId, tx => …)`; `withSystem` is for the worker and cross-tenant jobs only.
- **One sale path**: counter bills and accepted online orders both go through `finalizeSale()` (idempotency key, FEFO with row locks, H1 entries, gap-free bill numbers per branch and financial year).
- `h1_register`, `stock_moves` and `audit_log` reject UPDATE/DELETE at the database level.

## Checks

```bash
pnpm typecheck                               # all packages
pnpm test                                    # calc unit tests
pnpm --filter @medstore/core flow-check      # end-to-end business flow against the real DB, rolled back
pnpm --filter @medstore/core scan-check      # Excel bill through the running worker (leaves one scan to review)
```

`flow-check` covers 36 assertions: purchase with free goods, POS sale, double-submit, discount PIN, Schedule H/H1 rules, H1 immutability, online order with prescription, verification, handover OTP, return, cancellations, P&L/GST figures and stock reconciliation.
CI (`.github/workflows/ci.yml`) runs all of these plus a production build against Postgres 17.

## Deploy (Railway + Neon + Cloudflare R2)

1. **Database (Neon, `aws-ap-southeast-1`).** Create the app role once, as the owner:
   `CREATE ROLE medstore_app LOGIN PASSWORD '<strong password>';`
   Set `DATABASE_URL` (pooled endpoint, app role), `DATABASE_URL_DIRECT` (direct endpoint, app role; needed for LISTEN/NOTIFY and pg-boss) and `DATABASE_URL_OWNER` (owner role; migrations only).
2. **Railway: two services from this repo**, root directory `/`:
   - *web*: config file `apps/web/railway.json` (builds Next, runs `pnpm db:migrate` before each deploy, health check `/api/health`).
   - *worker*: config file `apps/worker/railway.json` (exactly one replica).
   Both get the same variables (see `.env.example`). Generate `AUTH_SECRET` with `openssl rand -base64 48`.
3. **Domains** on the web service: `app.<domain>`, `admin.<domain>` and the wildcard `*.<domain>` for shop websites. Set `APP_HOST`, `ADMIN_HOST`, `SITE_ROOT_DOMAIN=<domain>`, `PUBLIC_SCHEME=https`.
4. **Files**: `STORAGE_DRIVER=r2` plus the `R2_*` keys (private bucket for bills/prescriptions, public bucket for logos). Allow `PUT` from your domains in the bucket's CORS rules.
5. **SMS**: `MSG91_AUTH_KEY` and the two DLT-approved template IDs. **AI**: `GEMINI_API_KEY` (check `GEMINI_MODEL` against Google's current model list).

## Differences from the technical design (v1.0)

| Design | Built | Why |
|---|---|---|
| Better Auth | Own session table (httpOnly cookie, hashed tokens, 30-day sliding) + PINs | Mobile-number login, per-pharmacy roles and counter PINs fit poorly; ~150 lines |
| @react-pdf bills | HTML print pages (80 mm / A5) | Thermal printers print HTML directly; no PDF step at the counter |
| PDF pages rendered to images before AI | PDFs sent to the AI as-is | Both Gemini and Claude read PDFs natively |
| `daily_summary` table | P&L computed live from sales/returns | Always correct after returns/cancels; fast enough at single-shop volume |
| Redis-style rate limit/cache | In-memory | One web instance; move to Postgres/Redis before scaling out |
| Nightly `pg_dump` | Not built | Use Neon's point-in-time restore |
| Roles | Added STOREKEEPER | Stock entry without billing or money access |
| Claude for bill reading | Gemini by default, Claude optional (`LLM_PROVIDER`) | Owner's choice |
| Order edits | Quantity can only be reduced or removed | Customer approved the original amount |
| REST for mutations | Server Actions (GET route handlers for search, SSE, files, QR) | Less code, same validation and error shape |

## Not done yet

- Bill photo/PDF reading is untested against a live AI key (Excel path is tested).
- No error monitoring yet: `SENTRY_DSN` in `.env.example` is a placeholder nothing reads.
- Website OTP and order SMS are untested against live MSG91.
