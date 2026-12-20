# Admin UX Audit Track (AUA) — D-198 Milestone 3

- **Status:** PLANNED — documentation roadmap only. No browser audit has run. No `/admin/**` route has been reviewed in a browser for this track. No code, test, configuration, environment file, or artifact has been changed.
- **Scope:** Commerce seller/admin panel only — browser pages under `/admin/**`, plus the admin media endpoint where the panel uses it. Storefront, control-plane, the legacy static dashboard, and completed phases are out of scope.
- **Parent decision:** D-198 Milestone 3 — Admin UX.
- **Authority:** `PROJECT_RULES.md` §2, §2.1, §3, §16, §19, §23, §28, §37, §38; `DECISIONS.md` D-198; `commerce/README.md`; `docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md` UI/UX Requirements; `docs/roadmap/LOCAL_STOREFRONT_E2E_TRACK.md`; `docs/runbooks/local-commerce-demo.md`.
- **Planning baseline (2026-12-20):** branch `main`, commit `bb946abf546ce54684a9130141e517244414fea8`, clean working tree before this planning change.

D-198 Milestone 3 wording: **“Admin UX — sales analytics, an operator-visible job/log view, paginated lists and thumbnail handling for the merchant panel.”**

Current recorded status (`DECISIONS.md` D-198 §8–§9 and `TODO.md` D-198 section):

- **Partially done:** A9 admin analytics on `/admin`; C6 server-side pagination; C1 structured address; C5 approved colour/size vocabulary.
- **Open in Milestone 3:** job/log view and gallery-thumbnail display.
- **Not browser-verified:** D-198 records that no admin page was opened for Phase 3, and no variant cards or four-channel schedule list were opened for Phase 4. D-199 records separate browser checks for the spin uploader; those checks are not a full Milestone 3 UX audit.
- This document plans the missing browser review. It does not close Milestone 3 and does not authorize code fixes.

## Stage A — Scope and inventory

### A.1 Exact route inventory (from source files)

The route inventory below is a source-code inspection. It is **not** evidence that a route was tested.

#### Browser pages

| Route | Source file | Purpose and review focus |
| --- | --- | --- |
| `/admin/login` | `commerce/src/app/admin/login/page.tsx` | Only public admin screen. Review configured login form, wrong-credential and throttle feedback, already-signed-in redirect, and fail-closed “not configured” state with no password form. |
| `/admin` | `commerce/src/app/admin/page.tsx` | Overview: sales analytics cards, order counts by status, low-stock list, top sellers, product table with pagination, and links to edit/images. Review empty, populated, pagination, and DB-unconfigured states. |
| `/admin/assistant` | `commerce/src/app/admin/assistant/page.tsx` | Copy assistant for a product or manual brief. Default is the deterministic B7 engine; local bridge is optional and falls back. Review product picker, tone/channel controls, preview output, copy actions, empty and error states. Do not trigger paid or external AI calls. |
| `/admin/categories` | `commerce/src/app/admin/categories/page.tsx` | Category list and create form. Review empty/list states, validation errors, duplicate slug refusal, success feedback, and DB-unconfigured notice. |
| `/admin/inventory` | `commerce/src/app/admin/inventory/page.tsx` | Inventory workspace with inline stock/price editing, search/summary controls, low-stock/out-of-stock states, and pagination. Review table scrolling, row editing, validation, save feedback, and recovery. |
| `/admin/orders` | `commerce/src/app/admin/orders/page.tsx` | Paginated order list with status-transition confirmation dialog, tracking-code modal, and packing-slip link. Review empty/populated lists, allowed/illegal states, dialog focus and recovery, and pagination. |
| `/admin/orders/[id]/slip` | `commerce/src/app/admin/orders/[id]/slip/page.tsx` | Printable packing slip. Review populated slip, print layout, loading/error handling, and unknown-id 404 behaviour. |
| `/admin/products/new` | `commerce/src/app/admin/products/new/page.tsx` | Create-product form: product fields, approved colour × size matrix, image uploader, and spin-frame uploader. Review empty form, validation, upload errors, success/failure feedback, and mobile layout. |
| `/admin/products/[id]/edit` | `commerce/src/app/admin/products/[id]/edit/page.tsx` | Edit-product form: fields, SEO meta description, spin frames, copy preview/apply, and social publishing panel (variants, approval, schedule, queue recovery). Review validation, unsaved-edit confirmation, failure recovery, and unknown-id 404. Do not perform live publication. |
| `/admin/products/[id]/images` | `commerce/src/app/admin/products/[id]/images/page.tsx` | Gallery editor: add, reorder, choose primary, and remove image associations. Review empty gallery, upload errors, reorder controls, primary selection, save feedback, and unknown-id 404. |
| `/admin/promotions` | `commerce/src/app/admin/promotions/page.tsx` | Coupon list and create form with server-derived active/expired/exhausted display state. Review empty/list states, validation, success feedback, and DB-unconfigured notice. |

#### API endpoint used by the panel

| Endpoint | Source file | Relevance |
| --- | --- | --- |
| `/api/admin/media` | `commerce/src/app/api/admin/media/route.ts` | Admin media upload edge used by product forms. It is an API endpoint, not a browser page. Review safe upload feedback through the UI, plus access-denied and validation behaviour where relevant. It must require the admin session. |

#### Access-control source

- `commerce/src/proxy.ts` guards `/admin`, `/admin/:path*`, `/api/admin`, and `/api/admin/:path*`.
- `commerce/src/server/auth/admin-auth.ts` contains the single access rule:
  - `/admin/login` is allowed without a session.
  - Anonymous page requests redirect to `/admin/login?next=…`.
  - Anonymous admin API requests return `401`.
  - Missing or invalid guard configuration fails closed: no login form, and API `503`.
- `commerce/src/components/admin/admin-nav.tsx` defines the visible section navigation: overview, add product, categories, inventory, orders, promotions, assistant. Product edit/images and order slip are reached from row links.

### A.2 User journeys to review

Review these journeys from the source-backed routes above:

1. **Access and session:** anonymous blocked page → login redirect with `next` → wrong credentials → valid synthetic login → logout; unconfigured fail-closed login; anonymous admin API refusal.
2. **Overview and catalog navigation:** overview analytics → product list pagination → edit product/images → return to list; check empty shop and populated shop.
3. **Category to product creation:** create category → see it in list → select it in add-product form; check validation and duplicate refusal.
4. **Product editing:** open edit form → change fields → validation error → successful save; copy preview/apply and unsaved-edit confirmation; unknown id.
5. **Media and gallery:** upload image through product form/gallery → reorder → set primary → remove association → save; upload rejection; media-unavailable state.
6. **Spin frames:** add/edit product spin-frame uploader; rejected count/aspect/type/size; preview and order; no live external publishing.
7. **Inventory updates:** search/filter inventory → inline stock/price edit → validation failure → save success; low/out-of-stock states; pagination.
8. **Order fulfilment:** paginated order list → change status → confirmation dialog → cancel and confirm → tracking-code dialog → reload persistence → open packing slip.
9. **Promotions:** list coupons → create invalid and valid coupon → see derived state; check empty and populated lists.
10. **Assistant:** pick product or enter manual brief → choose tone/channel → generate/preview → copy/preview-only behaviour; check unavailable-engine error and fallback copy.
11. **Social panel on product edit:** preview channel text, approval state, scheduling controls, queue retry/dismiss controls; use local/mock data only and do not trigger live sends.
12. **Fail-closed data surfaces:** database unavailable on data-backed admin pages → clear notice, no fake zero/empty dashboard, no misleading success.

### A.3 Viewports and states

Use the existing project width floors:

- **Narrow mobile:** 320 CSS px wide.
- **Standard mobile:** 390 × 844 CSS px.
- **Desktop:** 1440 × 900 CSS px.

Persian/RTL layout is required at every viewport. Check tap targets and spacing against the roadmap UI/UX requirements (44 × 44 pt minimum targets, at least 8 px spacing).

Review each applicable state below. A state that source cannot render, or that cannot be reached safely, is recorded as **not applicable** or **not reviewed** with a reason. Do not invent a route, state, or test result.

| State | What to check |
| --- | --- |
| Loading | Async save/load/upload controls show a busy state and prevent duplicate submission; record if no feedback exists. |
| Empty | Honest empty message, not a zero-looking dashboard or silent table; DB-unconfigured notice is distinct from empty data. |
| Populated | Normal data at each viewport; long titles/names, tables, cards, pagination, and navigation remain readable. |
| Validation error | Field-level message, Persian copy, focus and error association (`aria-invalid`, `aria-describedby`, `role="alert"` where implemented), form remains usable. |
| Success | Clear confirmation, persisted state after reload where applicable, next step or recovery path. |
| Access denied | Redirect to login with `next`, API `401`, logout, expired/invalid session, and fail-closed unconfigured state. |

Also review the **missing-feature gap** recorded in D-198 Milestone 3: job/log view and gallery-thumbnail display. Record their absence as a scope/finding observation, not as a broken hidden control.

## Stage B — Safety and test-environment gate

All future audit execution must pass this gate before a browser opens.

### B.1 Non-negotiable rules

- Loopback only: `127.0.0.1`, `localhost`, or `::1`. Refuse any non-loopback URL.
- Use a **synthetic merchant identity** generated for the run. Never use real credentials or the existing demo account for audit evidence.
- Use **synthetic data only**. Never use customer data, production data, or copied staging data.
- Use the **disposable harness** at `127.0.0.1:55431` for all audit checks, including write-capable scenarios.
- **Explicitly prohibit write-capable checkout/admin tests against the demo database at port 55433.** Do not run the audit against 55433 at all.
- Use the local/test media directory under `/tmp`, not the repository's `.media-data`.
- Keep mock/fail-closed payment and SMS settings. Do not enable live payment, SMS, social publishing, webhooks, paid AI, or external provider calls.
- No production access, deployment, migrations, real credentials, or production webhooks.
- No package or skill installs. No application code, tests, configuration, environment files, or generated artifacts are changed by the audit.
- Store credentials, session secrets, cookies, tokens, and screenshots with sensitive data outside Git and outside reports. Redact or omit sensitive screenshots.

### B.2 Environment and target verification

Use `commerce/scripts/db-reset.mjs`, `commerce/scripts/seed-catalog.mjs`, and the LSE runbook as the source for harness commands. Before any state-changing test:

1. **Confirm the database URL target without printing secrets.** Parse `COMMERCE_DATABASE_URL` and `DATABASE_URL` and print only hostname, port, and database name. Require loopback host, port `55431`, and the disposable harness database.
2. **Confirm the container mapping.** `docker compose -f docker-compose.db.yml ps` must show the harness mapped to `127.0.0.1:55431`, not `55433`.
3. **Confirm the server target.** Verify the app process resolves `DATABASE_URL` to the harness and `/healthz` returns 200. Do not rely on `commerce/.env` silently pointing at the demo database; pass explicit harness values to the audit server.
4. **Confirm the seed target.** `seed-catalog.mjs` refuses any target other than loopback:55431. `seed-rich-catalog.mjs` only checks loopback and a `*_local` database name, so it could accept the demo database if pointed there. Check its parsed target explicitly before running it and never point it at 55433.
5. **Prepare synthetic identity.** Generate a local password hash with `npm run admin:hash -- '<local-only-password>'` (or stdin), set a synthetic `ADMIN_USERNAME`, and use a local random `ADMIN_SESSION_SECRET`. Do not reuse or print the demo credentials.
6. **Start the audit server on loopback only**, with explicit harness `DATABASE_URL`, temporary `MEDIA_DIR`, mock payment, and SMS/live flags off. Use a free local port such as `13002`.
7. **Stop before any state change if the target cannot be proven to be loopback:55431.** Record the refusal and do not continue.

### B.3 Sensitive-output rule

Evidence may name the route, viewport, synthetic precondition, and observed text. Do not include passwords, hashes, session secrets, cookies, tokens, private keys, or real personal data. If a screenshot contains sensitive content, do not add it to the repository or report; describe the observation without the image.

## Stage C — Tool and capability review

Reuse installed `playwright-core` and system Chrome. Do not install Cypress, Playwright Test, Lighthouse, axe-core, or UX skills as part of this roadmap.

| Existing command/script | What it actually covers | Limits for this audit |
| --- | --- | --- |
| `npm run check:admin-mobile` → `commerce/scripts/check-admin-mobile.mjs` | Logs into `/admin/login`; checks `/admin/inventory` at 320/390/1440 for document overflow, RTL, populated table rows, and horizontal table scrolling; checks `/admin`, `/admin/orders` for document overflow and navigation presence. | Covers only a narrow layout slice. Does not review copy, hierarchy, validation, dialogs, empty states, accessibility names, or most routes. |
| `npm run check:e2e` → `commerce/scripts/check-storefront-e2e.mjs` | Full synthetic storefront journey plus admin reconciliation: login, `/admin/orders` shows synthetic order/customer/status/carrier; status transitions with confirmation; tracking code; reload persistence; public tracking. | Storefront-focused. Admin checks are a narrow happy path. Write-capable; run only on the disposable harness. Admin layout loops cover storefront pages, not all admin pages. |
| `npm run check:http-status` → `commerce/scripts/check-storefront-status.mjs` | Published/unknown product HTTP status and admin login CSP header. | Not an admin UX review. |
| `node scripts/check-cart-focus.mjs`, `check-catalog-visual.mjs`, `check-checkout-visual.mjs`, `check-pdp-visual.mjs` | Storefront focus and visual checks using `playwright-core` and Chrome. | Out of scope. Do not use as admin coverage. |
| `npm test`, `npm run typecheck`, `npm run lint`, `npm run verify` | Offline unit/source/data tests, types, lint, and schema checks. | Useful regression gates before and after later code fixes, not visual UX evidence. |

Known capability gaps:

- No admin-wide browser journey or visual-review script.
- No existing automated accessibility audit package or screenshot comparison baseline.
- No browser coverage for admin loading, empty, validation, fail-closed, or most dialog states.
- Job/log view and gallery-thumbnail display are recorded open items in D-198 Milestone 3, not existing screens.

If an audit step needs a new dependency or tool, record it as an **owner-decision proposal** in the audit report. Do not install it during the audit.

## Stage D — UX audit execution

### D.1 Before opening a browser

- Pass Stage B.
- Record the baseline commit, branch, clean/dirty status (do not overwrite unrelated work), audit date, server URL, database target proof, seed type, synthetic identity source (never the secret), Chrome path/version, viewports, and scripts used.
- Re-check that no unrelated user changes will be overwritten.

### D.2 Review dimensions

For each route and journey, review:

- **Task completion:** the merchant can finish the task, understand the result, and recover from failure without a dead end.
- **Navigation and information hierarchy:** section navigation, active page indicator, back links, row actions, page titles, and natural order from overview to task.
- **Persian copy and numerals:** consistent labels, plain language, Persian-facing copy, RTL punctuation and numerals, and clear distinction between counts, money, identifiers, and empty/error states.
- **RTL layout and responsive behaviour:** no document horizontal overflow at 320/390/1440; tables scroll inside their wrapper; mobile navigation remains usable; long titles, slugs, and messages wrap cleanly.
- **Forms and validation:** labels, required/optional cues, field-level errors, focus behaviour, confirmation before destructive/irreversible actions, and form state after server refusal.
- **Feedback and recovery:** loading/busy state, success confirmation, empty versus unavailable state, retry path, persistence after reload, and honest failure messages.
- **Accessibility basics:** keyboard reachability and visible focus, dialog focus trap and return, accessible names, headings and landmarks, table captions, status not carried by colour alone, and reduced-motion behaviour where animation exists.
- **Consistency:** matching button hierarchy, dialog patterns, pagination, terminology, status labels, error styling, and icon-plus-label use across routes.
- **Trust and data honesty:** no fake zeros, no fake success, no misleading analytics labels, and fail-closed messages that explain what is wrong without exposing secrets.

Automated scores, when available later, are supporting signals only. They are not the sole basis for a finding.

### D.3 Reproducible evidence record

Every observation or finding must record:

- ID, date, and baseline commit.
- Route and viewport.
- Preconditions: seed type, synthetic product/order/coupon, auth state, DB state.
- Exact steps to reproduce.
- Expected result and observed result.
- Screenshot reference where safe, or an explicit note that no safe screenshot exists.
- Verification class: **verified finding** (observed in browser), **hypothesis** (source/doc suspicion, not yet observed), or **tooling limitation** (could not assess safely with current tooling).
- Related source file and line when useful.

Do not label a source-code suspicion as a verified browser finding.

### D.4 Execution rules

- Do not modify code or tests during the audit.
- Prefer read-only review first. Any write-capable action must use the disposable harness and synthetic data.
- Do not trigger live payment, SMS, social publishing, AI provider, or webhook paths.
- If an action creates or changes state, record the synthetic record used and whether the harness needs a reset before the next run.
- Stop and report if the environment becomes non-loopback, the database target is uncertain, a live provider path is reached, or sensitive data appears.

## Stage E — Findings and prioritization

### E.1 Severity scale

| Severity | Definition |
| --- | --- |
| **Blocker** | Prevents a core merchant task, exposes sensitive data/security, or breaks the admin access/fail-closed gate. Stop and report immediately. |
| **High** | Major task blocked or very hard to complete, serious confusion or data risk, major accessibility barrier, or mobile layout unusable. |
| **Medium** | Real friction, ambiguity, weak feedback, or recovery gap with a workaround. |
| **Low** | Minor copy, spacing, consistency, or polish issue with little task impact. |

Rank findings by severity first, then by user impact, frequency, and risk. Separate missing D-198 Milestone 3 features (job/log view, gallery thumbnails) from defects in existing screens.

### E.2 Required finding fields

For every finding, record:

- Title and severity.
- Affected route(s) and viewport(s).
- Evidence reference and reproducible steps.
- User impact.
- Proposed fix.
- Acceptance criteria (observable and testable).
- Whether the fix needs an owner decision, dependency, schema change, or new provider capability.

Do not modify code during this planning or audit-execution track. Propose fixes for a separate, owner-approved implementation task.

## Stage F — Review and implementation gates

1. **Authorization gate:** browser review is owner-approved only for D-198 Milestone 3 and only within the safe environment in Stage B. Scope changes require a new owner decision.
2. **Pre-audit gate:** Stage B passes, baseline is recorded, and the audit plan is accepted.
3. **Audit-complete gate:** route, viewport, and state coverage is recorded; every finding has evidence or is marked hypothesis/limitation; no secrets or sensitive screenshots are present.
4. **Owner review gate:** the owner reviews the findings and approves the prioritized fix list. Audit findings do not authorize code changes by themselves.
5. **Implementation gate (separate task):** before any code change, re-check `git status`, re-read affected source, run the relevant existing tests (for example `cd commerce && npm test` and the appropriate build/typecheck checks), then implement the smallest fix. No commit or push without a separate explicit request.
6. **Stop conditions:** non-loopback target, database target not proven to be 55431, missing/misconfigured synthetic identity, need for real credentials or live providers, production data exposure, or a destructive operation outside the disposable harness.

## Stage G — Completion criteria and reporting

The admin UX audit is complete only when:

- **Route coverage:** every browser route in Stage A has a coverage record, plus `/api/admin/media` where relevant. Access-denied, login, logout, and fail-closed behaviour are checked.
- **Viewport coverage:** every browser route is reviewed at 390 and 1440 in its populated state; every route with navigation, forms, or tables is checked at 320 for overflow/RTL/navigation. Any exception is listed with a reason.
- **State coverage:** each applicable state from Stage A (loading, empty, populated, validation error, success, access denied) is marked reviewed, not applicable, or not reviewed with a reason.
- **Evidence quality:** findings have reproducible steps, route/viewport/preconditions, expected versus observed result, and safe screenshot references. Verified findings are separated from hypotheses and tooling limitations.
- **Safety:** evidence contains no credentials, secrets, real customer data, or live-provider actions; all write-capable work used only the disposable harness on `127.0.0.1:55431`.
- **Explicit exclusions:** the final report lists every route not reviewed and why.
- **Tests and limits:** the report lists test commands and actual results. Do not claim the whole repository is green if known failures remain. Do not claim browser review that did not happen.
- **No code changes:** the audit task changes no application code, tests, configuration, or generated artifacts.

The final audit report must contain: baseline and environment; commands and results; coverage matrix; findings by severity with required fields; unresolved risks and limitations; routes not reviewed with reasons; and the recommended next safe action. The audit report does not close D-198 Milestone 3; implementation and owner acceptance are separate gates.
