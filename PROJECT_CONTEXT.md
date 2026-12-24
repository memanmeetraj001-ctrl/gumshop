# Project context
<!-- generated/maintained by recall: stable facts only, temp state lives in STATUS.md -->

## Stack
- Next.js 16.4.2 (App Router, Turbopack) · React 19 · Tailwind CSS v4
- Deployment: Cloudflare Workers via `@opennextjs/cloudflare` 1.20.12 (`wrangler.jsonc` worker `gumshop`)
- Primary DB: Cloudflare D1 SQLite (`gumshop-db`, binding `DB`, id `5838411f-f1b5-46a5-a63c-1c7d28045ea3`) via `lib/db/d1.js`
- Legacy fallback/migration DB: Supabase PostgreSQL (`lib/db/client.js`, `lib/serverDb.js`)
- Checkout engine: Gumroad dynamic checkout (`app/api/gumroad/dynamic-checkout/route.js` + `components/GumroadIframeModal.jsx`)
- Domain: `https://gumshop.online` (apex domain enforced via 301 in `middleware.js`)

## Commands
- dev: `npm.cmd run dev`
- build_cf: `npm.cmd run build:cf`
- deploy_cf: `npm.cmd run deploy:cf`
- d1_export: `npx.cmd wrangler d1 export gumshop-db --remote --output=backups/gumshop-db.sql`
- live_regression: `verify_hugtap_fix.mjs`, `audit_308.mjs`, `seo_audit.js`, `verify_usa_optimization.mjs` (in Brain artifact `scratch/`)

## Architecture & Store Fleet
- 4 live creator stores totaling 308 active products (`2026-12-24`):
  - `the-lkcj-gel-blaster-shop` (`stores.id = store_rubber-couch-toys-official-store`): 188 products
  - `squishy-wang-diy` (`stores.id = store_squishy-wang-diy`): 117 products
  - `that-og-hugtaps-shop` (`stores.id = store_hugtap`): 2 products (`singleProductStore` style spotlight)
  - `hauntdrone` (`stores.id = store_hauntdrone`): 1 product
- Data projections (`lib/db/products.js`): `getFastCatalogProducts()` (for `/` and `/shop`), `getFastStoreProducts()` (for `/creator/[username]`, `/shop/[username]`, `/[username]`), and `getFastDiscoveryData()` (for `/llms.txt`, `/llms-full.txt`, `/api/ai/catalog`, `/api/ai/summary`).
- AI & Shopping Feeds: `/sitemap.xml`, `/api/feed/google-shopping`, `/api/feed/pinterest`, `/api/feed/meta`, `/llms.txt`, `/llms-full.txt`, `/api/ai/catalog`, `/api/ai/summary`, `/.well-known/ai.txt`.

## External Services & Env Vars (names only)
- `ADMIN_PASSWORD` (`.env.local`) — Admin HQ & `/api/indexnow` session cookie auth
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_BASE_URL` (`https://gumshop.online`)
- `NEXT_PUBLIC_GA_MEASUREMENT_ID` (`G-70Y6ESKK1X`)
- `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` (`eeoD4y3J6f3mk3SUHhVu1SAyEh5n3B8GRVbxvJc0dWc`)
