# Learnings
<!-- expensive lessons only: anything that cost real time to discover -->

## 2026-12-23: Store ID vs Username slug mismatch breaks naive D1 `WHERE store_id` queries
- `the-lkcj-gel-blaster-shop` products carry `store_id = 'store_rubber-couch-toys-official-store'` and `that-og-hugtaps-shop` products carry `store_id = 'store_hugtap'`.
- Symptom: `getFastStoreProducts()` returned 0 rows and fell back to `SELECT *` `getProductsByStore()`, triggering Cloudflare Worker `503` (Error 1102) and `3.2s` TTFB.
- Fix: Resolve `store_id` via inline SQLite subquery (`OR store_id = (SELECT id FROM stores WHERE LOWER(username) = ? OR LOWER(id) = ? LIMIT 1)`) in `lib/db/products.js`.

## 2026-12-23: Client mount `/api/store/data?fresh=true` destroys SSR speed & caches
- Both `CreatorClient.jsx` and `ShopClient.jsx` refetched uncached `/api/store/data?fresh=true` on mount even after SSR already hydrated `initialStore` & `initialProducts`, causing `2.8 MB` transfers and `476ms` TBT.
- Fix: Skip initial mount fetch when `initialStore` is provided from SSR; use `?slim=true` only on cross-tab sync events.

## 2026-12-23: Cloudflare Worker Error 1102 on 308 synchronous SEO template calls
- Calling `getSeoCopyForProduct(p)` synchronously across 308 products inside `/llms-full.txt` and `/api/ai/catalog` exceeded Cloudflare Worker CPU limits (`HTTP 503`).
- Fix: Read persisted `description`/`bulletPoints` via SQLite `json_extract` (`getFastDiscoveryData()`) and avoid regenerating 308 templates per request.

## 2026-12-23: Next.js 16.4.2 first build stops on SecurityFatalError nudge
- First `npm.cmd run build:cf` after edits halts once on `SecurityFatalError`; immediately retrying compiles cleanly.

## 2026-12-23: Windows Desktop Chrome/Edge renders US flag emoji as `"us "` text
- Using regional indicator emojis (`🇺🇸`) before `"United States"` or `"All 50 U.S. States"` renders `"us United States"` on Windows systems without colored flag emoji fonts. Use plain text or vector icons instead.

## 2026-12-23: Mobile `<iframe>` inside padded containers clips Gumroad checkout
- Fixed `h-[470px]` + modal margins left `<320px` width on `390px` phones, shrinking Gumroad's checkout frame and causing horizontal scrollbars + 3-line header wraps. Use `h-[100dvh]`, `p-0 sm:p-4`, `whitespace-nowrap` header items, and `flex-1` iframe height in `checkoutStep === 'payment'`.
