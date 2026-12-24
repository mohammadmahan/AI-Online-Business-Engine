# Admin panel critique (2026-12-24, after the spacing and type pass)

⚠️ DEGRADED: single-context (no sub-agent tool exposed in this session)

Target: `/admin/**` (16 routes), with the shared components they use (`commerce/src/components/admin`, `commerce/src/components/ui`). The seller panel is checked where it uses the same primitives.
Method: LLM review in this context, the Impeccable CLI detector, and Chrome measurements (Playwright) at 360, 390, 768 and 1440 px.
Mode: Operate.

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Loading frame, empty state and banner exist on every admin route. Slow and failing database states were not exercised. |
| 2 | Match System / Real World | 3 | Persian vocabulary follows the operator's own section names. Order and product rows show raw codes (PENDING, PUBLISHED) beside the labels. |
| 3 | User Control and Freedom | 3 | Drawer closes on Escape, outside tap and navigation. Destructive actions were not re-audited in this pass. |
| 4 | Consistency and Standards | 3 | One primitive set across pages. Seller page titles (28/36 px) use a different scale from the admin panel (24/28 px). Some page classes stay off the 4 px grid. |
| 5 | Error Prevention | 2 | Not changed in this pass and not re-audited. |
| 6 | Recognition Rather Than Recall | 3 | Navigation items and top-bar quick actions carry text. Icon-only links have aria-labels. |
| 7 | Flexibility and Efficiency | 2 | No keyboard shortcuts. Product filters need the Apply button. No bulk actions on the product list. |
| 8 | Aesthetic and Minimalist Design | 3 | Restrained palette and hairline rules. The phone dashboard is long: about 4,600 px at 360 px. |
| 9 | Error Recovery | 3 | Route error boundary with retry. Server banners are normalised. The retry path was not exercised. |
| 10 | Help and Documentation | 1 | Descriptions under headings only. No contextual help. |
| **Total** | | **26/40** | **Acceptable (65%)** |

Most scores rest on code and measured DOM, not on exercised flows.

## Design Specificity Verdict

**LLM assessment.** The content is specific to this product: Persian RTL copy, Toman amounts, Jalali dates, the operator's section vocabulary, and status chips that state the consequence. The page structure (header, KPI row, cards, tables) is conventional admin structure. The content and wording are not generic.

**Deterministic scan.** `impeccable detect` on `commerce/src/app/admin`, `components/admin` and `components/ui` returned no findings. On the seller app and seller components it returned one `broken-image` warning at `commerce/src/app/(seller)/seller/products/page.tsx:95`. That file is not changed by this work, so the warning predates it. It is not fixed here.

**Visual overlays.** Not attempted. No live server was started and no script was injected.

## Overall Impression

The panel reads as one calm, Persian-first workspace. Hierarchy is clear on desktop. The weak points are on the phone: the dashboard is a long single column, and text roles do not have one line-height each.

## What's Working

1. Status is never colour alone. Each state uses a tinted chip with a Persian label, so the meaning survives greyscale and screen readers.
2. The mobile drawer meets the target rules: 11 rows at 48 px, focus moves in and returns to the toggle, body scroll locks, and Escape, outside tap and navigation all close it.
3. One primitive set (Card, PageHeader, EmptyState, Table, Badge) is used across the admin pages, so the routes look like one product.

## Priority Issues

**[P2] Seller and admin title scales diverge.** The seller page title measures 28 px at 360 px and 36 px at 1440 px. The admin title measures 24 px and 28 px. One merchant app shows the same role at two sizes.
- Why it matters: the owner moves between the two panels and sees a different heading system each time.
- Fix: choose one scale for both panels. Today the admin scale lives in `.admin-panel` overrides in `commerce/src/app/globals.css`.
- Command: `$impeccable typeset`

**[P2] Line-height is not one value per role.** Fourteen-pixel labels measure 20 px where primitives set `leading-5`, and 23.8 px where the body's 1.7 is inherited. Captions measure between 19.5 and 22.1 px.
- Why it matters: the same role looks uneven from one page to the next.
- Fix: set line-height on the role tokens and remove per-element overrides.
- Command: `$impeccable typeset`

**[P2] The phone dashboard is one long column.** At 360 px its full-page height is about 4,600 px. The attention list sits below the KPI row, and the 7-day chart sits above it.
- Why it matters: the owner's first question is "what needs attention now", and the answer is several screens down.
- Fix: keep the KPI row and attention list at the top. Move the chart and the detail tables below them.
- Command: `$impeccable layout`

**[P3] Off-grid spacing remains.** Page-level classes still use `gap-1.5`, `gap-3.5`, `px-3.5` and `py-2.5` in several admin and seller files, so the 4 px scale is not enforced everywhere.
- Fix: map these to the tokens during a polish pass. No count was taken.
- Command: `$impeccable polish`

Resolved in this pass: the seller floating «محصول جدید» button covered the last control on the settings and onboarding pages. The seller layout's bottom padding now reserves room for it. The settings page is confirmed in a post-fix screenshot. The onboarding page is confirmed only by the bottom-scroll occlusion check, which reports one input covered by its own section, most likely the visually hidden file input.

## Persona Red Flags

**Sam (accessibility-dependent).**
- The drawer traps Tab while open and returns focus to its toggle. Measured.
- Focus outlines come from the global `:focus-visible` rule (2 px, offset 2 px). Not tested with a screen reader.
- Status words sit beside every colour chip, so colour is not the only signal.

**Casey (one-handed, on the phone).**
- The admin top bar holds the menu toggle and sign-out. The "افزودن محصول" action sits in the page header, not in the thumb zone.
- The seller panel's bottom navigation and floating button sit in the thumb zone. The floating button covered controls until this pass.

## Minor Observations

- The Next.js development indicator (a round "N" control, bottom left) overlays content in development captures. The production build was not captured, so its absence there is unverified.
- Raw status codes (PENDING, PUBLISHED, ARCHIVED) sit next to the Persian labels in the admin product edit and image headers, and in seller order rows. They help support work and add noise for the owner.
- The product table is about 968 px wide and scrolls inside its own wrapper at 360 px, as intended.

## Questions to Consider

- Should the seller panel adopt the admin title scale, or keep its larger titles on purpose?
- On the phone, should the 7-day chart sit above or below the attention list?

## Run Notes

- Target slug: not computed. `critique-storage` was not run, so nothing was written to `.impeccable/critique/`. This report is saved here as requested.
- Ignore list: none present.
- Assessment independence: not isolated. No sub-agent tool was available, so the degraded banner applies.
- CLI detector: ran on admin, components/admin and components/ui (no findings), and on the seller app and components (one pre-existing warning).
- Browser visibility: Chrome driven by Playwright. The Impeccable [Human] overlay was not used. Overlay injection was not attempted and no live server was started.
- Temporary files: the audit scripts remain in the chat scratchpad, outside the repository. The temporary social draft was created and deleted, and `commerce.social_drafts` is back to 0.

## Screenshots Reviewed

Admin at 360 px, after: `/scratchpad/screenshots/refine/after/` (16 routes; a few captures were too tall to view at full resolution).
Seller at 360 px: `/scratchpad/screenshots/seller/`.
