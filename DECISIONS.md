# Decisions
<!-- newest first: one entry per decision, always with the why -->

## [Active] 2026-12-24: Full site & D1 snapshot before viral/SEO growth rollout
- Created tagged Git snapshot `backup-2026-12-24` (at commit `bfb4406`) and remote D1 SQL + JSON/XML backups under gitignored `backups/2026-12-24/` (and mirrored in Brain artifact `backups/2026-12-24/`).
- Why: preserve clean verified 4-store / 308-product baseline prior to implementing GSC organic/viral plan changes.
- Revisit when: major post-growth milestone backup is taken.

## [Active] 2026-12-23: Mobile full-bleed Step 2 Gumroad iframe checkout
- Updated `components/GumroadIframeModal.jsx` to render a single-line non-wrapping header, edge-to-edge `100dvh` mobile layout in Step 2, `max-w-2xl` on desktop, and full-width `flex-1` iframe container (`367x676` mobile, `626x560` desktop).
- Why: Gumroad checkout clipped horizontally inside `316px` padded mobile containers with 3-line header wrapping.
- Revisit when: replacing iframe checkout with direct payment links.

## [Active] 2026-12-23: US-First + Worldwide Shipping & Dynamic $0 Free Delivery
- Set `<html lang="en-US">`, removed internal dropship/cloner copy from root `app/layout.jsx` metadata, added `0.00 USD` shipping in JSON-LD `OfferShippingDetails` & `/api/feed/google-shopping` for `$50+` items (`US` 3–7d + `CA/GB/AU` 5–10d), added 50-US-State dropdown + iOS/Chrome `autoComplete` + 9-country selector in checkout, and updated CCPA/CPRA + US/Worldwide shipping policy tables.
- Why: US is #1 Search Console market while supporting worldwide buyers without losing `$0` Google Free Delivery badges.
- Revisit when: fulfillment expands to regional warehouses.

## [Active] 2026-12-23: Fast D1 SQLite projections & on-demand QuickView hydration
- Replaced full `SELECT *` catalog/store loads on SSR and `?slim=true` API paths with `json_extract` scalar projections (`8` initial cards on `/` and `/creator/[username]`), removed redundant `/api/store/data?fresh=true` mount refetches, code-split heavy modals (`ssr: false`), and hydrated full variants on demand via `/api/products?id=...`.
- Why: eliminated Worker Error 1102 `503`s on `/llms-full.txt`, `/api/ai/catalog`, and `/creator/the-lkcj-gel-blaster-shop`, cutting homepage payload `-87%` and creator TTFB `-90%` (`3,222ms -> 310ms`).
- Preserved `Organization.sameAs` untouched in `app/layout.jsx` per explicit user constraint.
- Revisit when: total catalog exceeds ~1,500 items and SQL pagination at D1 level becomes required.
