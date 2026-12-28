# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Store owner / operator (primary):** a single Persian-speaking merchant running an Iranian fashion store from a phone or desktop. They manage the catalog, variants and stock, orders, coupons, social drafts and seller submissions, and they need to know what needs attention now without reading technical logs.
- **Sellers (indirect):** independent sellers submit products, price/stock changes and social publishing requests through their own mobile panel; the merchant reviews those requests in the admin panel's approval queues.

## Product Purpose

The commerce package (`commerce/`) is the store's operational backbone: a merchant admin panel at `/admin/**` and a customer storefront. The admin panel exists so one operator can run the shop end to end — add and edit products, maintain stock and prices, fulfil orders, manage discount codes, prepare and approve social posts, and review seller submissions. Success means a task is completed correctly on the first try, with figures that match the database, on a 360 px phone as well as on desktop.

## Positioning

A local-first, fail-closed Persian (RTL) merchant workspace built on a single canonical PostgreSQL store. It never invents data or renders zeros when no database is configured, every state derives from the same stored rows the server actions enforce, and money, stock, orders and publishing stay auditable through explicit history records.

## Operating Context

- Language: Persian/Farsi, RTL-first; currency: Iranian Toman (integer amounts); dates shown in the Persian (Jalali) calendar; Persian digits for counts.
- The panel is single-operator and protected by a session cookie; `/admin/login` is the only public admin screen. In local development a quick-login button is shown.
- The panel runs next to a customer storefront and a separate seller panel; `/admin/**` is `noindex`.
- Social publishing has a dry-run (test) mode by default and real Telegram/Instagram publishing sits behind owner activation flags.
- Work is verified offline with Node tests, typecheck, lint, Drizzle checks and a production build; live database checks use a disposable environment.

## Capabilities and Constraints

- Admin routes: overview dashboard; product list, create, edit and images; categories; inventory and price grid with stock ledger; orders and printable packing slips; promotions (coupons); social publishing workspace and draft editor; seller product approvals and seller social requests; job log; AI copy assistant; login.
- Every server action re-validates on the server; the UI only reflects states the data supports.
- Fail-closed: when `DATABASE_URL` is absent or auth is not configured, the panel states the problem instead of rendering empty or fake data.
- UI work in this repository is styling and presentation only: no backend, API, database, auth, cookie, guard or business-logic changes, and no enabling of live publishing flags.
- All interactive controls are RTL, keyboard-accessible, labelled and at least 48 px tall on the web panel; no page-level horizontal scroll at 360 px; WCAG 2.2 AA contrast.

## Brand Commitments

- Existing product names in the interface: «پنل مدیریت فروشگاه», «فروشگاه پوشاک», and the operator's own section vocabulary (نمای کلی، محصول‌ها، موجودی و قیمت، سفارش‌ها، تخفیف‌ها، انتشار شبکه‌های اجتماعی، گزارش کارها، دستیار هوش مصنوعی).
- Self-hosted Vazirmatn is the panel's Persian typeface.
- Primary actions across the storefront, admin and seller panels share ONE token — `--primary-action` (`#1e40af`) with white text `--primary-action-ink` (`#ffffff`); it is exposed as `--cp-primary` (admin/seller) and `--sf-primary` (storefront). The merchant palette's measured anchors (canvas `#f8fafc`, surface `#ffffff`, ink `#0f172a`, muted ink `#475569`, primary `#1e40af`) are protected by the existing theme test and must stay unchanged.
- Calm, professional and restrained: no decorative gradients, no purple gradients, no cards inside cards.

## Evidence on Hand

- Code and tests are the source of truth: `commerce/src/app/admin/**`, `commerce/src/components/admin/**`, `commerce/src/components/ui/primitives.tsx`, `commerce/src/app/globals.css`.
- Product decisions and constraints: `DECISIONS.md` (D-171, D-172, D-177, D-197, D-198, D-203, D-205), `docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md`, `commerce/README.md`.
- Existing tests: full commerce suite (1418 tests / 382 suites at the current baseline) including `storefront-theme.test.ts` (admin token anchors) and structural a11y wiring tests.
- No testimonials, marketing claims or benchmark figures exist; do not fabricate any.

## Product Principles

1. **Truth over polish:** every number, badge and empty state reflects stored data or says why it cannot.
2. **One-hand, small-screen first:** primary tasks work at 360 px with 48 px targets and no horizontal page scroll.
3. **Calm authority:** quiet surfaces, strong hierarchy, colour reserved for state and money.
4. **Consistency is trust:** one set of primitives, states and vocabulary across every admin route.
5. **Nothing is lost in a redesign:** routes, forms, server actions and behaviors stay exactly as they are.

## Accessibility & Inclusion

- Target WCAG 2.2 AA: 4.5:1 text contrast, visible keyboard focus rings, logical landmarks and heading order, labelled fields and icon-only controls, Persian numerals, `prefers-reduced-motion` support.
- Touch targets at least 48 px tall for buttons, action links, selects and inputs.

## Assumptions

- The primary user is the single store owner named in `commerce/README.md` and D-172; the seller panel is a separate surface (inferred from the D-205 commits and routes).
- The 48 px touch floor applies to the admin panel as well as the seller panel (inferred from the current request; enforced in this redesign).
