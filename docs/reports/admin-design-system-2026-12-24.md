# Admin design system — baseline review and system definition

Date: 2026-12-24
Scope: every `/admin/**` route in `commerce/` (16 routes).
Status: baseline reviewed (Impeccable `context` + `init`, detector, browser pass at 360/393 px and 1280 px) before any page edit.

## 1. Baseline review (before changes)

**Impeccable detector:** `impeccable detect --json commerce/src/app/admin commerce/src/components/admin commerce/src/components/ui` → `[]` (clean; no anti-pattern rules fired).

**Browser and source pass** (390 px and 1440 px, authenticated dev session):

| Route | Observed issues |
| --- | --- |
| `/admin` | KPI strip collapses to four tall stacked rows on phone; attention links are small inline text; two bordered boxes inside one card; chart card height unbalanced on desktop. |
| `/admin/products` | Filter row is a bare box; every control 44 px (not 48); 28 controls under target on phone; empty state is plain prose. |
| `/admin/products/new` | Long unstructured form; 71 controls under 48 px; section cards stack without a progress/step cue; submit action only at the very bottom. |
| `/admin/products/[id]/edit` | Back link labelled «بازگشت به فهرست محصولات» points to `/admin`, not `/admin/products`; no loading frame; 404 uses storefront copy. |
| `/admin/products/[id]/images` | Same wrong back-link; gallery empty state is prose; upload/reorder actions below 48 px. |
| `/admin/categories` | Create form and tree are boxed sub-cards inside a card; empty tree has no structured state; inputs 44 px. |
| `/admin/inventory` | Filter chips and inline edit controls below 48 px (30 on phone); table wrapper is correct; ledger card reads as a second page. |
| `/admin/orders` | Nine status chips wrap into a dense block; each 44 px; filter links duplicate «پاک کردن فیلتر»; empty message plain prose. |
| `/admin/orders/[id]/slip` | Print header is a separate boxed card; back link uses an arrow icon in RTL; ledger table sits directly after print document without clear print-only separation. |
| `/admin/promotions` | Summary tiles and create form/list are sub-cards inside one card; controls 44 px. |
| `/admin/social` | Three separate bordered blocks (delivery banner, warnings, create card) crowd the top; draft rows are cards inside a card; empty draft list is one sentence. |
| `/admin/social/[id]` | Loading file exists for the list only, not the editor; editor panels are nested boxes; no route-level error state. |
| `/admin/approvals` | Empty queue is a dashed box with two lines; no loading frame. |
| `/admin/jobs` | Filter form has no true toolbar grouping on mobile; table empty state plain text. |
| `/admin/assistant` | Long stack of sections without clear visual grouping; 11 controls under 48 px; result empty state plain text. |
| `/admin/login` | Display title wraps awkwardly on phone; card has no intro row; inputs/button 44 px. |

**Systemic findings**

- 44 px was the global floor (`.cp-target`), so every control measured below the required 48 px on phone.
- Only one `loading.tsx` existed; there was no admin `error.tsx` or admin-specific `not-found.tsx`.
- Empty states were inconsistent (plain paragraph, dashed box, stray prose) and had no shared component.
- Cards used 8 px radii, blue-tinted borders and plain shadows; sub-panels were commonly drawn as bordered cards inside cards.
- Solid status chips and underlined inline links carried most of the hierarchy; there was no soft status treatment or consistent section rhythm.

**Health score at baseline (audit dimensions):** Accessibility 3/4 · Performance 4/4 · Theming 4/4 · Responsive 3/4 · Implementation integrity 3/4 = **17/20** (Good). Primary gaps: touch targets, missing route-level states, nested card patterns, mobile hierarchy.

## 2. Design direction

**Mode:** Operate (task completion, scanability, consistency, accessibility).
**Direction:** “Calm ledger” — a quiet Persian merchant workstation. The existing measured palette anchors stay untouched; the visible shift comes from refined geometry (12 px cards, 10 px controls), neutral hairlines, layered soft elevation, a disciplined type scale, and state colours expressed as soft chips instead of filled blocks.

**UI/UX Pro Max inputs applied**

- Style: Minimalism / Swiss grid (`--design-system`, variance 3, motion 2, density 6): grid-based alignment, high contrast, essential elements, status colours only for status.
- UX rules used: table overflow in its own scroll region; explicit submit feedback (loading → success/error); labelled fields (no placeholder-only inputs); consistent z-index scale (`z-10 / z-20 / z-30 / z-40 / z-50`); visible focus.
- Typography: keep self-hosted **Vazirmatn** (Persian + Latin subsets) rather than the Latin dashboard pairing suggested by the tool; Latin monospace only for machine identifiers (`.cp-code`).
- Colour: neutral surfaces with the protected deep-blue primary; status hues from the measured palette plus soft/ink pairs for chips. Primary actions use the single shared `--primary-action` token (`#1e40af`), aliased as `--cp-primary` here and `--sf-primary` in the storefront; green remains success only.

## 3. Tokens

Defined in `commerce/src/app/globals.css` (`@theme`, `:root`, `[data-theme='dark']`, `@theme inline`). The five protected tokens keep their exact values.

| Role | Token | Light | Notes |
| --- | --- | --- | --- |
| Page canvas | `--cp-canvas` | `#f8fafc` | protected (test) |
| Surface | `--cp-surface` | `#ffffff` | protected (test) |
| Muted surface | `--cp-surface-muted` | `#f1f5f9` | neutral slate replaces blue tint |
| Primary ink | `--cp-text` | `#0f172a` | protected (test) |
| Muted ink | `--cp-text-muted` | `#475569` | protected (test) |
| Hairline | `--cp-border` | `#e2e8f0` | neutral border |
| Control border | `--cp-border-strong` | `#64748b` | 4.76:1 on white |
| Primary | `--cp-primary` (alias of shared `--primary-action`) | `#1e40af` | protected value; shared with storefront `--sf-primary` and seller; white text 8.72:1 |
| Success / Danger / Warning | `--cp-success` / `--cp-danger` / `--cp-warning` | `#15803d` / `#dc2626` / `#b45309` | ≥ 4.8:1 with white |
| Soft/ink state pairs | `--cp-{primary,success,danger,warning}-soft` + `-ink` | e.g. `#dcfce7` / `#166534` | chips and banners |
| Focus | `--cp-focus` | `#1e40af` | 2 px outline, 2 px offset |

Dark theme mirrors the same roles (`[data-theme='dark']`) so a future theme switch cannot break contrast.

**Geometry:** `--radius-cp: 12px` (cards, sections), `--radius-cp-sm: 10px` (controls, chips), `--radius-cp-lg: 16px` (hero panels). Layered `--shadow-cp` / `--shadow-cp-lg` for surface and overlay elevation.

**Typography scale (final, 2026-12-24 second pass):** admin panel only, set by `.admin-panel` overrides in `globals.css` (applied on the admin shell root):

| Role | Size (phone / from 640 px) | Weight | Line height |
| --- | --- | --- | --- |
| Page title (h1) | 24 px / 28 px | 700 | 1.4 |
| Section and card title (h2) | 18 px | 700 | 1.375 |
| Body | 16 px | 400 | 1.7 |
| Label and button | 14 px | 600 | 20 px (primitives) |
| Caption and helper | 13 px | 400–600 | 1.6 (measured 19.5–22.1 px) |

The seller panel keeps the shared tokens: title 28 px at 360 px and 36 px at 1440 px, card title 17 px, caption 12 px. Figures use tabular numerals and Persian digits.

**Spacing scale (final, second pass):** 4 px base. Tokens in `globals.css`: `--spacing-cp-xs` 8 px, `--spacing-cp-sm` 12 px, `--spacing-cp-md` 16 px, `--spacing-cp-lg` 24 px, `--spacing-cp-xl` 32 px. Card padding 16 px on phone and 24 px from `sm`; page header bottom padding 16 px with 24 px below it; form fields 12 to 16 px apart; table cells 12 px horizontal and vertical padding (headers 12 px by 8 px); banners and empty states 16 px. The seller layout reserves 136 px of bottom padding so the floating «محصول جدید» button never covers a control.

**Motion:** 150–200 ms colour/shadow transitions only; `prefers-reduced-motion` already disables animation. No scroll reveals, no parallax.

## 4. Base components (`components/ui/primitives.tsx`)

- `buttonClass`: 48 px minimum height on every pointer, 10 px radius, primary/secondary/ghost/ghostDanger/destructive; clear hover, active and disabled states; 2 px focus ring.
- `inputClass`: 48 px minimum height, white surface, `edge-strong` border, primary focus ring, invalid ring, logical padding; selects and textareas share it.
- `Card` / `CardHeader`: 12 px radius, hairline border, soft shadow, no nested bordered cards (sub-sections use dividers or muted rows).
- `PageHeader`: clamp title, optional icon/eyebrow, description, responsive action row; never a heavy box.
- `Badge`: soft-tinted chip with dot and ink colour per tone (contrast-checked).
- `Banner`: status banner with soft tint, start accent bar, title + body, `role=status` or `alert` for danger.
- `EmptyState` (new): shared empty/zero-data block with icon, title, description, optional action; replaces ad-hoc dashed boxes and plain prose.
- `Table`: scroll region with its own horizontal scroll, sticky header on tall tables, neutral dividers, row hover.
- `Skeleton`, `Placeholder`, `Field`, `Code`: aligned to the same geometry and typography.
- `PaginationBar`: 48 px page controls, concise range text, current page as a non-link chip.

## 5. Shell and states

- `AdminShell`: 64 px sticky top bar; desktop sidebar 272 px with grouped navigation (48 px rows, soft active fill + start bar); mobile drawer with 48 px rows, Escape/outside/route-close and focus return (existing behaviors preserved); user/connection block moved to the sidebar footer so the top bar stays quiet; quick actions remain in the top bar from `md`.
- Route states: shared `AdminLoading` skeleton + `loading.tsx` for every admin route; `/admin/error.tsx` (client retry boundary); `/admin/not-found.tsx` (admin-specific 404); existing server-action success/error banners normalized through `Banner`.

## 6. Execution order

1. Tokens, primitives, shell, navigation, pagination, loading/error/not-found.
2. Dashboard.
3. Most-used pages: products (list/create/edit/images), orders (list/slip), inventory, social (list/editor), approvals.
4. Remaining pages: categories, promotions, jobs, assistant, login.
5. After each group: Impeccable `detect`, browser pass at 360 px (document scroll width, target heights, RTL, focus), focused tests.

## 7. Preserved contracts

Routes and query parameters; form `name`s, methods, actions and hidden fields; all `data-*` hooks used by tests/scripts; `aria-current` navigation semantics; the `#main-content` skip target; `logoutAction`; `TELEGRAM_LIVE_ENABLED` / `INSTAGRAM_LIVE_ENABLED` remain `false`; no schema or data changes; no commits or pushes.

## 8. Implementation and verification (completed)

**Redesigned routes (16):** `/admin` (dashboard), `/admin/products`, `/admin/products/new`, `/admin/products/[id]/edit`, `/admin/products/[id]/images`, `/admin/categories`, `/admin/inventory`, `/admin/orders`, `/admin/orders/[id]/slip`, `/admin/promotions`, `/admin/social`, `/admin/social/[id]`, `/admin/approvals`, `/admin/jobs`, `/admin/assistant`, `/admin/login`.

**Key changes**

- `commerce/src/app/globals.css`: new geometry/elevation tokens (12/10/16 px radii, layered shadows, 48 px target floor), neutral hairlines, soft/ink status token pairs, refined Persian type scale, explicit 48 px height for native selects/date inputs. The five protected D-171 tokens keep their exact values.
- `commerce/src/components/ui/primitives.tsx`, `pagination.tsx`: redesigned buttons, inputs, cards, badges, banners, tables, page headers; new shared `EmptyState`; 48 px page controls.
- `commerce/src/components/admin/admin-shell.tsx`: 272 px grouped sidebar with active rail, 64 px top bar with breadcrumb and quick actions, sidebar operator footer, 48 px drawer rows with Tab containment, Escape/outside/route close and focus return.
- Every admin route received a shared loading frame (`loading.tsx` + `admin-loading.tsx`), plus `/admin/error.tsx` (retry boundary) and `/admin/not-found.tsx` (admin-specific 404).
- Pages and admin components: consistent page headers (eyebrow + icon), flattened nested boxes into muted rows/panels, shared empty states, soft status chips, 48 px controls, RTL-safe tables that scroll inside their wrapper, restrained warning/success/error banners. Wrong back-link on product edit/images fixed to `/admin/products`.
- New docs: `PRODUCT.md` (Impeccable init, evidence-based) and this report.

**Checks**

- Impeccable detector (after all edits): `[]` — clean.
- Browser pass at 393 px (phone) and 1280 px (desktop), authenticated dev session: every checked route has `document.documentElement.scrollWidth === innerWidth`, `direction: rtl`, and **0** visible buttons/links/inputs/selects under 48 px. The 360 px layout relies on the same fluid rules (no fixed widths outside horizontally scrolling tables); the existing Playwright `check:admin-mobile` script was not run from the shell because this Mac's sandbox stops Chrome launches from bash.
- Drawer: focus moves into the dialog, 12 nav rows all 48 px, Escape closes and returns focus to the toggle.
- Social draft editor checked with a temporary draft row, then deleted (table back to 0 rows).
- Tests: **1418 tests / 382 suites, all pass** (unchanged from baseline).
- Typecheck, ESLint, `drizzle-kit check`, `git diff --check`: pass.
- Production build: pass (`npm run build`).
- Flags unchanged: `TELEGRAM_LIVE_ENABLED=false`, `INSTAGRAM_LIVE_ENABLED=false`.
- No backend, API, database schema, auth, cookie, guard or server-action changes. Nothing committed or pushed.

**Screenshots (chat scratchpad `screenshots/`)**: final-dashboard-mobile-393px, final-dashboard-desktop, final-products-list-mobile, final-orders-mobile, final-packing-slip-mobile, final-social-workspace-mobile, mobile-navigation-drawer, admin-login-mobile-after-redesign, add-product-mobile-top, product-images-mobile, social-draft-editor-mobile-after-redesign.

## 9. Exact 360 px verification (completed)

Method: Playwright 159.0.8154.113 (headless Chrome), viewport **360 × 740**, deviceScaleFactor 2, `isMobile`/`hasTouch`, authenticated via the dev quick-login. Every route returned HTTP 200 with `innerWidth = 360`, `documentElement.scrollWidth = 360`, `pageOverflow = false`, `direction = rtl`, and **0** visible interactive controls (including labels wrapping inputs) under 48 px. All `<table>` elements sit in `overflow-x: auto` wrappers; the wider tables scroll only inside those wrappers.

| Route | Status | Width | Overflow | RTL | Controls < 48 px |
| --- | --- | --- | --- | --- | --- |
| `/admin/login` (signed out) | 200 | 360/360 | no | yes | 0 |
| `/admin` | 200 | 360/360 | no | yes | 0 |
| `/admin/products` | 200 | 360/360 | no | yes | 0 |
| `/admin/products/new` | 200 | 360/360 | no | yes | 0 |
| `/admin/products/[id]/edit` | 200 | 360/360 | no | yes | 0 |
| `/admin/products/[id]/images` | 200 | 360/360 | no | yes | 0 |
| `/admin/categories` | 200 | 360/360 | no | yes | 0 |
| `/admin/inventory` | 200 | 360/360 | no | yes | 0 |
| `/admin/orders` | 200 | 360/360 | no | yes | 0 |
| `/admin/orders/[id]/slip` | 200 | 360/360 | no | yes | 0 |
| `/admin/promotions` | 200 | 360/360 | no | yes | 0 |
| `/admin/social` | 200 | 360/360 | no | yes | 0 |
| `/admin/social/[id]` | 200 | 360/360 | no | yes | 0 |
| `/admin/approvals` | 200 | 360/360 | no | yes | 0 |
| `/admin/jobs` | 200 | 360/360 | no | yes | 0 |
| `/admin/assistant` | 200 | 360/360 | no | yes | 0 |

Drawer at 360×740: opens with `aria-expanded="true"`, focus moves into the `role="dialog"` panel, 12 nav rows each 48 px, body scroll locked, no page overflow. Escape closes it and returns focus to `[data-drawer-toggle]`; an outside tap on the 48 px overlay closes it and returns focus to the toggle; navigating via the drawer to `/admin/products` closes it (`aria-expanded="false"`, dialog removed, body overflow restored) and focus lands on the new page body.

Repository check: `COMMERCE_BASE_URL=http://127.0.0.1:13002 npm run check:admin-mobile -- --quick` → exit 0 (320/390/1440 widths, RTL, table-wrapper scroll, nav present, no page overflow).

Temporary social draft `9ee97903-7851-49f4-83d9-3a982860e5bb` deleted after the check; `commerce.social_drafts` count is 0.


## 10. Second pass: decisions (2026-12-24)

- **Rejected: UI/UX Pro Max dark glassmorphism with Fira Code and Fira Sans.** The design-system search suggested a dark, blurred, monospace-led palette. It conflicts with the approved calm light direction and with the self-hosted Vazirmatn requirement, and it would change the measured palette anchors that the theme test protects. Not applied.
- **Seller panel:** verified, not scoped out. The shared primitives keep the new spacing and type. The one seller fix is the bottom padding of `commerce/src/app/(seller)/layout.tsx`.
- **Skip link:** `focus:min-h-11` changed to `focus:min-h-12` in `commerce/src/app/layout.tsx`. Measured 48 px when focused on the storefront, the admin login and the seller login.
- **Critique:** `docs/reports/admin-critique-2026-12-24.md`.


**Second-pass checks (2026-12-24):** `tsc --noEmit` pass; ESLint pass; `git diff --check` pass; `npm test` 1418 tests, 382 suites, 1418 pass, 0 fail; `npm run build` pass; `check:admin-mobile --quick` pass (320, 390 and 1440 px). Admin audit at 360, 390, 768 and 1440 px (64 loads, 16 routes): 0 horizontal overflow, 0 visible controls under 48 px, `dir="rtl"` on all. Seller audit at 360 and 1440 px (20 loads, 10 routes): same results. Skip link: 48 px when focused. Impeccable detector on admin and shared UI: no findings.
