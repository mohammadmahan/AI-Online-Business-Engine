# commerce/ — E-Commerce & Social Publishing track (D-172)

The fashion commerce stack: the **Phase 1 catalog schema** and its typed
contracts implemented against the canonical PostgreSQL instance, the **Phase 2
merchant admin panel** (`/admin`) and the **Phase 3 customer storefront**
(`/`, `/catalog`, `/products/[slug]`, `/checkout`).

- **Plan of record:** [`docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md`](../docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md)
  (Phase 1 = §1.1–§1.5; every change on this track must cite its Phase/Section)
- **Decision:** [`D-172`](../docs/decisions/D-172-fashion-ecommerce-roadmap.md) —
  owner rulings **G-1** (this schema is the sole SSOT for the track; D-003 is
  superseded *for this track only*), **G-2** (one canonical PostgreSQL instance,
  Supabase as its hosting — never a second database), **G-3** (Drizzle owns this
  track's schema and migrations)

## Why this package exists separately

`control-plane/` is a **read-only presentation surface** and must never own or
write the SSOT (D-171 §2.1). The commerce track's data model therefore lives
here, in its own package, in its own `commerce` PostgreSQL namespace — one
database, separated ownership, no overlapping migration authority.

| Domain | Owner |
| --- | --- |
| `commerce` namespace (this package) | `commerce/drizzle.config.ts` → `drizzle/` |
| `canonical`, `registry`, `events`, `provenance`, `oms`, `hitl`, `admin`, … | `local/db/schema.sql` (D-055), applied by `local/scripts/apply_schema.py` |

`schemaFilter: ['commerce']` is pinned in the Drizzle config so a fashion
migration can never render against — or mutate — an engine schema.

## Layout

```
src/db/schema/   schema.ts (namespace) · enums.ts · catalog.ts (§1.1–§1.4)
                 ordering.ts (§1.5, incl. the order_status_history audit table)
                 promotions.ts (§2.4) · relations.ts · index.ts
src/db/index.ts  inert client factory (no connection string, no import-time I/O)
src/contracts/   typed read models, raw insert models and write payloads
                 (incl. storefront.ts — the customer surface's view of them)
src/lib/         pure rules shared by both surfaces: validation, variant matrix,
                 inventory/order/coupon rules, cart + cart store, catalog
                 filters, checkout arithmetic, variant selection (the PDP's
                 colour × size matrix), shipping, size chart, display copy
src/server/      db-context (fail-closed gate) · repository.ts (Postgres impl) ·
                 repository-memory.ts (test double) · services/ (read + write
                 paths) · actions/ (the 'use server' edge) · payments/ (the gateway
                 iface, the ZarinPal adapter, the durable authority store and the
                 webhook signature gate) · notifications/ (the order-confirmation
                 outbox dispatcher, the SMS port with its mock/Kavenegar adapters
                 and the operator trigger)
src/app/         (storefront)/ — the customer surface · admin/ — the merchant panel
                 api/webhooks/payment — the signed async callback endpoint
                 api/payments/zarinpal/callback — the browser return (shim only)
                 api/internal/notifications/dispatch — the outbox trigger (shim)
                 healthz — the fail-closed readiness probe (shim)
src/components/  ui/ (primitives) · admin/ · storefront/
drizzle/         generated migration SQL + journal (committed, never hand-edited)
```

## Commands

```bash
npm ci                 # install (lockfile committed)
npm run dev            # dev server (both surfaces)
npm run typecheck      # tsc --noEmit                      — offline
npm run lint           # eslint .                          — offline
npm test               # compiles src/**/*.test.ts to .test-build and runs node --test
npm run db:generate    # regenerate SQL from the schema    — offline
npm run db:check       # journal/schema consistency        — offline
npm run verify         # typecheck + lint + test + db:check — offline
npm run build          # production build                  — offline
npm run media:bucket   # LOCAL MinIO bucket + read policy  — loopback:19000 only
npm run admin:hash     # produce ADMIN_PASSWORD_HASH (scrypt) for commerce/.env
npm run check:http-status # 200 for a published slug, 404 for an unknown one
npm run check:e2e      # full local browser journey; needs seeded loopback DB + admin env
npm run check:e2e:fail-closed # browser check against a server started WITHOUT DATABASE_URL
npm run db:migrate     # APPLY migrations — needs DATABASE_URL, owner-gated
npm run db:studio      # inspect — needs DATABASE_URL, owner-gated
```

The test harness adds no dependency: `tsc` (already installed) compiles the
tests and `node --test` runs them, with `test/alias-resolver.mjs` mapping the
`@/…` alias at load time (and retrying a bare dependency subpath as `X.js` when
Node cannot resolve it — `next` ships extensionless files and no `exports` map).
The live suite (`npm run smoke:db`) is separate and opt-in — see below.

`generate` / `check` never open a connection. Only `migrate` / `studio` read
`DATABASE_URL`, and the callback endpoint reads
`COMMERCE_PAYMENT_WEBHOOK_SECRET` (unset today, and unset means the endpoint
refuses every callback with `503` rather than accepting an unsigned one); see
`.env.example` for the placeholder contract. **No credential
is stored in this repository** (D-045/D-124), and applying a migration to any
shared environment is an owner-gated act (D-139) — the local canonical
PostgreSQL container from `local/infra/docker-compose.yml` (D-053/D-054) is the
development target.

## Data conventions

- **Money and stock are integers.** Prices and amounts are `bigint` in integer
  Iranian Toman (D-010); no floating point anywhere. Stock and quantities are
  `integer` with `CHECK` guards (`stock_quantity >= 0`, `quantity > 0`), matching
  the canonical schema's house style.
- **Identifiers** are `uuid` generated by PostgreSQL (`gen_random_uuid()`;
  PostgreSQL 13+, the local stack runs 16).
- **Nullability** follows the roadmap's explicit `nullable` markers. Absence is
  inferred only where the lifecycle requires it: `orders.payment_ref_id` (before
  payment) and `orders.tracking_code` (before shipment).
- **A UNIQUE constraint is already an index**, so §1.1/§1.2's "unique, index" is
  realised once, never as a duplicate index.
- **Deletion semantics:** `products → variants/images` CASCADE,
  `orders → order_items` CASCADE, `product_images.variant_id → SET NULL`
  (media survives a variant removal), and `customers`/`product_variants`/
  `categories` are `RESTRICT`-protected so order and catalog history is never
  cascaded away.
- **Matrix integrity:** `(product_id, size, color_name)` is unique — the Phase 2.1
  variant generator cannot produce duplicates, and `sku` is globally unique.
- **Gallery integrity:** a gallery that exists has **exactly one** primary image.
  Both write paths decide it before the transaction — the create path promotes the
  first slot when the merchant clears every flag (an omitted flag never becomes a
  second primary), and the gallery editor does the same through
  `@/lib/product-images`.

## Live database harness (opt-in, disposable)

The Phase 2 write paths are verified against a REAL PostgreSQL 16 server through
`docker-compose.db.yml` — a throwaway container published on **127.0.0.1:55431
only**, with its own network and volume. Nothing auto-starts it (no `restart:`
policy, no hook in the repository); every step is an explicit operator command:

| command | what it does |
| --- | --- |
| `npm run db:up` | starts the harness and waits for its healthcheck |
| `npm run db:down` | stops it, keeping the volume |
| `npm run db:migrate` | applies the committed migrations (`COMMERCE_DATABASE_URL`) |
| `npm run db:reset` | drops schema `commerce` + the migration journal, then re-applies every committed migration |
| `npm run db:seed` | loads `scripts/seed-catalog.sql` — the local demo catalog (3 categories, 3 products, 15 variants) |
| `npm run smoke:db` | runs the live suites serially (migrations, §2.1–§2.4 writes and refusals, §3.1–§3.4 storefront funnel, the audit trail + callback seam) |

```bash
export COMMERCE_DATABASE_URL=postgresql://commerce_smoke:commerce_smoke_local_only@127.0.0.1:55431/commerce_smoke
npm run db:up && npm run db:migrate && npm run smoke:db
```

`db:seed` is development convenience, not a migration and not test fixture data:
`scripts/seed-catalog.sql` is **insert-only** — every statement skips a row that is
already present (category slug / product slug / variant sku), so a second run
inserts nothing and rewrites no price, stock, description or category. It also
does not restore values a checkout or an edit has changed; `db:reset` + `db:seed`
is the way back to the pristine demo catalog. `scripts/seed-catalog.mjs` validates
that its target is loopback:55431 **before it connects** and runs the file in one
transaction, so a shared database is out of reach and a failed seed changes
nothing. It carries **no** `product_images` rows — the seed still ships without
dead URLs, because the local media backend (below) is opt-in and the production
G-5 provider remains open — and `smoke:db` never depends on it: the live suites
drop and re-apply the schema themselves.

The suites SKIP with a named reason when `COMMERCE_DATABASE_URL` is absent (they
never guess a target: an absent configuration is a refusal, not a pass) and
refuse a non-loopback target, so staging and production stay out of reach. All
three live files share this one database and each resets the `commerce` schema
and re-applies the committed migrations in `before()`, so `smoke:db` passes
`--test-concurrency=1`: in parallel processes the second `drop schema` would
truncate the first suite's fixtures mid-run.
`db:reset` — the one destructive command — refuses anything that is not
loopback:55431. The credentials in the compose file are the disposable
container's own literals; no real credential exists in this repository.

Port 55431 is the commerce-harness default and leaves 55432 to the Python local
canonical stack. Override it consistently with `COMMERCE_DB_PORT` (the compose
file, `db:reset`, `db:seed`, and `COMMERCE_DATABASE_URL` must agree).

After starting a server, verify product visibility status codes with
`COMMERCE_BASE_URL=http://localhost:13001 KNOWN_PRODUCT_SLUG=<published-slug>
npm run check:http-status`; unknown slugs must be **404**, never a rendered 200.

### Local browser E2E (LSE)

`npm run check:e2e` drives the existing storefront in the local system Chrome
through `playwright-core` (already installed; no downloaded browser): home →
catalog search/filter → PDP → persistent cart → synthetic checkout → merchant
order list, then 320/390/1440 overflow/RTL/basic accessible-name checks and
HTTP 200/404 status. It requires:

- `COMMERCE_BASE_URL` on loopback (default `http://127.0.0.1:13002`);
  non-loopback values are refused before a browser opens;
- a seeded disposable harness (`db:up`, `db:reset`, `db:seed`);
- `ADMIN_USERNAME` and `ADMIN_PASSWORD` for a **local synthetic** merchant
  identity (never commit them).

The customer data is synthetic and the order is written only to the disposable
harness. Payment stays `UNAVAILABLE`; no real provider is called.

`npm run check:e2e:fail-closed` runs against a second server started WITHOUT
`DATABASE_URL`. Every data surface must show the unavailable notice and
`/checkout` must render no customer form. It needs no admin credentials.

Full runbook, scope and owner gates:
[`docs/roadmap/LOCAL_STOREFRONT_E2E_TRACK.md`](../docs/roadmap/LOCAL_STOREFRONT_E2E_TRACK.md).

## Multi-carrier shipping (D-175) — local/mock only

Checkout reads ONE registry from `src/lib/shipping.ts`: Iran Post
(`POST_PISHTAZ`), Tipax (`TIPAX_PAY_ON_DELIVERY`) and local courier
(`EXPRESS_COURIER`). Each record declares enablement, priority, coverage, weight/
dimension limits, pricing, ETA and capability flags. The browser receives the
resolved snapshot from the server checkout page; the server recomputes the same
quote before writing the order and stores `carrier_id`, `carrier_name` and the
shipping amount. Historical orders with no carrier remain valid and show
«ثبت‌نشده (سفارش قدیمی)».

Configuration only — no checkout/order code change:

```bash
# all three (default): leave unset
# subset:
COMMERCE_SHIPPING_ENABLED=POST_PISHTAZ,TIPAX_PAY_ON_DELIVERY
# exactly one:
COMMERCE_SHIPPING_ENABLED=EXPRESS_COURIER
# emergency/negative: none eligible
COMMERCE_SHIPPING_ENABLED=none
# optional order override:
COMMERCE_SHIPPING_PRIORITY=EXPRESS_COURIER,POST_PISHTAZ,TIPAX_PAY_ON_DELIVERY
```

Invalid lists/JSON are rejected at server startup (`src/instrumentation.ts`).
The adapter contract and three local sandboxes live under `src/server/shipping/`;
no carrier network call, credential, label purchase or shipment persistence
exists. Real carrier integration remains owner-gated (D-045/D-139).

Checklist: [`docs/roadmap/MULTI_CARRIER_SHIPPING_TRACK.md`](../docs/roadmap/MULTI_CARRIER_SHIPPING_TRACK.md).

## Local media (G-5) — filesystem store, or MinIO

Two LOCAL backends sit behind the provider-neutral `MediaStoreAdapter`, selected
by `MEDIA_PROVIDER`; the production provider, its credentials and the deployment
remain **OPEN** (G-5 is not closed, and nothing here is a cloud integration).

**Filesystem (the pilot default, Phase 5).** `MEDIA_PROVIDER=local` writes to
`MEDIA_LOCAL_DIR` — content-addressed as
`products/sha256/<first2>/<sha256>.<jpg|png|webp>` — and
`GET /media/[...path]` serves it. The store deliberately does NOT live under
`public/`: Next treats `public/` as build input, so a file written while the
server runs would be invisible to a production build; a route reads the
directory at request time in both `next dev` and `next start`. The compose stack
runs it as:

```bash
# docker-compose.yml passes these through; the directory is inside the bind mount
MEDIA_PROVIDER=local
MEDIA_LOCAL_DIR=/app/.media-data      # gitignored; survives a container recreate
MEDIA_LOCAL_UPLOAD_ENABLED=true
```

**MinIO (the approved local S3 service).** The owner approved the EXISTING local
MinIO service (`local/infra/docker-compose.yml`, `127.0.0.1:19000/19001`) as the
other local-only backend (D-172 §4.4 amendment 2026-10-25):

```bash
# leave MEDIA_PROVIDER unset (or set it to `s3`), start local MinIO, then:
export MEDIA_S3_ENDPOINT=http://127.0.0.1:19000
export MEDIA_S3_BUCKET=commerce-media
export MEDIA_S3_ACCESS_KEY=<local-compose-access-key>
export MEDIA_S3_SECRET_KEY=<local-compose-secret-key>
export MEDIA_PUBLIC_BASE_URL=http://127.0.0.1:19000/commerce-media
export MEDIA_LOCAL_UPLOAD_ENABLED=true
npm run media:bucket
```

**Shared rules, whichever backend is selected.** The resolver is fail-closed
(D-171 §2.2): a missing directory/value, an unrecognised `MEDIA_PROVIDER`, or
`NODE_ENV=production` resolves to no adapter, so the product form shows its
"uploads unavailable" notice and the action refuses pending bytes instead of
writing a gallery that points at nothing. `POST /api/admin/media` **requires the
Phase 4 admin session** (the proxy refuses anonymously; the handler checks
again), accepts JPEG/PNG/WebP determined by **magic bytes** (never the client
name or declared type), caps the file at 5 MiB, is idempotent for identical
bytes, and answers stable codes (`400`/`401`/`413`/`415`/`503`). **`GET
/media/…` is public** — a customer must see a product photo — and is read-only
and narrow: only `jpg`/`png`/`webp`, a fixed content type, no traversal beyond
the store, `nosniff`, and an immutable cache header (the key is a content hash).
The product form uploads each pending preview through this route *before* it
writes the product, so a failed upload stops the submission.

`scripts/media-bucket.mjs` still enforces the loopback:19000 target for the
MinIO path and refuses anything else.

## Browser security headers

Every route sends a restrictive `Content-Security-Policy` (`default-src
'self'`, `frame-ancestors 'none'`, `object-src 'none'`, self-only form actions),
plus `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy: no-referrer` and a `Permissions-Policy` that disables camera,
microphone, geolocation and payment. The dev policy additionally allows
`'unsafe-eval'` for the Next compiler; production does not.

**HSTS belongs at the TLS terminator**, not in this app: local development is
plain HTTP and a forced HSTS header there would poison the browser for
`localhost`. When TLS is terminated by the deployment ingress, send
`Strict-Transport-Security: max-age=31536000; includeSubDomains` there and keep
the app's headers unchanged.

Payment webhook and notification dispatch are fail-closed when their secrets are
absent. Activation is a separate owner-gated procedure:
[`docs/deployment/payment-notification-activation.md`](../docs/deployment/payment-notification-activation.md).

### Orphan media — retention policy and dry run (Phase 5)

**Policy: unreferenced media is RETAINED by default.** Removing a
`product_images` association deletes the row, never the bytes: keys are
content-addressed and one object may be shared by several products, so an
absence of references today is not evidence that the object is disposable. There
is no delete flag, no automatic collection, no reference-count table, no
retention deadline and no scheduled cleanup. A destructive sweep would require a
separate owner decision and a separately reviewed task (`PROJECT_RULES.md` §3).

The only shipped surface is a **read-only, operator-invoked dry run** for the
filesystem provider (`MEDIA_PROVIDER=local`); it is local-only and audits
nothing in MinIO/S3:

```bash
DATABASE_URL=postgresql://…@127.0.0.1:55433/commerce_local \
MEDIA_PROVIDER=local MEDIA_LOCAL_DIR=./.media-data \
  npm run media:orphans              # human summary
  npm run media:orphans -- --json    # machine-readable
```

It reads the COMPLETE `commerce.product_images.storage_path` set with one
`SELECT` — no status filter, so DRAFT and ARCHIVED products' images count as
references — and compares it with the regular files under
`<MEDIA_LOCAL_DIR>/products/sha256/<2 hex>/<hash>.<jpg|png|webp>`. A key
referenced by any product is referenced once, whoever owns it. It reports the
unreferenced candidates, their total bytes and age for review, and separately
counts what it could **not** classify (malformed keys, symlinks, unexpected
entries, non-regular files) so nothing is silently treated as safe. It never
follows a symlink, never leaves the configured root, never writes (no database
statement, no media byte, no permission or timestamp change), prints no
credential and no absolute host path, and has no HTTP or admin surface.

It fails closed when the provider is not exactly `local`, the build is
production, `MEDIA_LOCAL_DIR` is missing or the filesystem root, the directory is
missing/a symlink/not canonical, or `DATABASE_URL` is missing, malformed,
non-PostgreSQL or **not loopback** (a local root paired with a remote database is
a mismatch this tool refuses to guess about). Exit codes: `0` report (with or
without candidates) · `2` configuration refusal · `3` database refused · `4`
unsafe media tree.

> A dry run is a **point-in-time observation, not authorization**. A candidate
> may be referenced again by a later gallery save, and age is shown for review
> only — it is never evidence that deletion is safe. Any future cleanup needs,
> at minimum: a verified backup of the media root and the database, a quiesced or
> coordinated writer, a **fresh** reference check immediately before deleting
> (not a reused report), and explicit owner approval for that specific run.

The production media provider (G-5) remains **OPEN**; this policy and tool say
nothing about a provider that does not exist yet.

## Admin panel access (Phase 4 hardening)

The merchant panel accepts **one** operator identity, supplied by the
environment — not a user table, not a role model. The pilot shop has a single
merchant, so this is the minimum that makes the panel defensible; anything more
(multi-user, roles, password reset, audit of who changed what) is a separate
owner decision.

```bash
# 1) one-time: hash the operator password (scrypt; the script prints the hash)
npm run admin:hash -- 'the password'        # or: npm run admin:hash (stdin)

# 2) put the three values in commerce/.env (gitignored; compose reads it)
ADMIN_USERNAME=owner
ADMIN_PASSWORD_HASH=scrypt:16384:8:1:<salt-hex>:<key-hex>
ADMIN_SESSION_SECRET=$(openssl rand -hex 32)

# 3) recreate the app service so it picks the values up
docker compose up -d --force-recreate commerce-web
```

What is enforced, and where:

- `src/proxy.ts` (Next 16's replacement for `middleware.ts`, Node runtime) guards
  **`/admin/**` pages and `/api/admin/**` routes**. An unauthenticated page
  request is redirected to `/admin/login?next=…`; an API request answers **401**
  JSON so a script fails loudly instead of parsing an HTML login page.
- Every admin Server Action (`products`, `inventory`, `orders`, `coupons`,
  `categories`) goes through `withAdminRepository`, which re-checks the session
  before touching the repository. The proxy and the action guard are separate on
  purpose: an action id is a global URL, so the path rule alone does not describe
  what a POST is allowed to write.
- `POST /api/admin/media` (the local MinIO upload edge) checks the session inside
  the handler as well as at the proxy.
- Order views therefore hold customer PII (name, mobile, address) behind the
  guard — before Phase 4 they were readable by anyone who could reach the port.
- The rules themselves live in `src/server/auth/admin-auth.ts` (pure: config,
  scrypt verify, signed cookie, access decision, throttle) and are unit tested in
  `admin-auth.test.ts`.

Fail-closed behaviour (D-171 §2.2): if `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` or
`ADMIN_SESSION_SECRET` is absent **or malformed**, nothing opens. Pages land on
`/admin/login`, which states the problem and renders **no password form**; APIs
answer `503 ADMIN_NOT_CONFIGURED`. There is no default credential, no
`admin/admin` fallback and no unsigned cookie.

Session properties: HttpOnly, `SameSite=Lax`, `Secure` only under
`NODE_ENV=production`, path `/`, **8 hours**, HMAC-SHA256 signed over the expiry
AND the operator name (so rotating the name signs old cookies out), stateless — no
row to clean up, and a restart does not sign anyone out. A wrong username and a
wrong password answer the same message, and the login form is throttled
in-process (8 failures / 5 minutes). Sign-out clears the cookie.

**Accepted session boundary (owner-approved Stage F Batch 1, 2026-12-20):** the
stateless signed-cookie design is accepted for this single-operator loopback panel.
Because there is no server-side session store, sign-out clears only the browser's
cookie; an unexpired cookie copied before sign-out remains valid until the 8-hour
expiry (or until `ADMIN_USERNAME`/`ADMIN_SESSION_SECRET` is rotated). No database
row or server-side session store is added for this stage; adding one is a separate
owner decision and migration.

**Scope limits, stated plainly:** no HTTPS, no edge rate limiting, no second
identity, no password reset, no per-action audit of the operator. The panel
remains a **loopback-only** surface for the pilot; this guard does not make it
safe to expose, it makes it defensible to run.

**Development-only quick login:** in a host-run development server
(`NODE_ENV=development`, `next dev`), `/admin/login` also renders
«ورود سریع به عنوان مدیر (توسعه)». It calls `quickLoginAction`, which signs in
the configured operator without a password by minting the same signed session
cookie as password login; both the button and the action refuse outside
`NODE_ENV=development`, so production builds and tests do not expose it. It is
local/demo-only and is not a second identity or a password-less production path.

### Category management (`/admin/categories`)

Before Phase 4 a category could only be created by `scripts/seed-catalog.mjs`,
which refuses every target outside the disposable harness — so a merchant could
not open their own catalog at all. The panel now has the missing write path:
create a category (name, slug, description), see the existing ones with their
product counts, and pick the new one immediately in **افزودن محصول** (the action
revalidates that form).

Rules: `validateCategory` (`src/lib/validation.ts`) enforces a 2–255 character
name, a latin lowercase slug that is also the storefront filter identity, and a
≤2000 character optional description; a duplicate slug answers `CONFLICT` on the
slug field (pre-checked, and still caught if the UNIQUE constraint fires on a
concurrent insert); `parentId` is refused rather than silently dropped, because
subcategories have no panel surface yet. Rename and delete are deliberately not
offered: a rename changes storefront copy, and `categories` is FK `RESTRICT`-protected
by its products.

## Seller panel — D-205 (`/seller/**`)

The seller panel is a separate route group (`src/app/(seller)/layout.tsx`) and a
separate identity from the admin panel: its own login page, cookie, expiry,
secret and guard. It shares only the backend and the database. Plan:
`docs/roadmap/SELLER_PANEL_PLAN.md` (D-205).

- **Accounts:** seller accounts live in `commerce.users` (`role = SELLER`, phone,
  scrypt hash) and `commerce.sellers` (shop name, unique slug, phone,
  `PENDING` / `ACTIVE` / `SUSPENDED`, commission percent). One account = one
  shop. Accounts are created by the owner with the harness-only helper (no
  self-signup form and no admin-panel change in Phase 0):

  ```bash
  export COMMERCE_DATABASE_URL=postgresql://commerce_smoke:commerce_smoke_local_only@127.0.0.1:55431/commerce_smoke
  npm run seller:create -- --phone 09120000001 --password 'a test password' \
    --shop-name 'فروشگاه نمونه' --slug sample-shop --status active
  ```

  Omit `--password` to read one line from stdin. The helper refuses any target
  but `loopback:55431`, never guesses a database, and rolls back on a
  duplicate phone or slug. The new shop starts `PENDING` unless `--status
  active` is given.
- **Login:** `/seller/login` — Phase 0 signs in with mobile number + password
  (OTP is Phase 2). `SELLER_SESSION_SECRET` (>= 32 chars) must be set in
  `commerce/.env` (example in `.env.example`); missing or short refuses with
  the problem stated and renders no form (fail-closed). Only an `ACTIVE`
  seller signs in; `PENDING` and `SUSPENDED` get their own Persian message,
  and a wrong phone and a wrong password answer one message.
- **Session:** `commerce_seller_session` — its own name (the admin cookie is
  `commerce_admin_session`), its own expiry (7 days; the admin session is 8
  hours), its own secret (`SELLER_SESSION_SECRET`), HMAC-SHA256 signed over
  the role `SELLER`, the expiry, the seller id and the user id. HttpOnly,
  `SameSite=Lax`, `Secure` only under `NODE_ENV=production`.
- **Guard:** `src/proxy.ts` routes `/seller/**` (and a future `/api/seller/**`)
  to `decideSellerAccess` (`src/server/auth/seller-auth.ts`). The seller branch
  reads ONLY the seller cookie and re-reads the seller row on every request, so
  a `PENDING`/`SUSPENDED` seller (or a vanished row or an absent database)
  loses access before the cookie expires. An admin session does not grant
  `/seller/**`; a seller session never reaches `/admin/**`. Sign-out clears
  only the seller cookie.
- **Isolation:** `listSellerProducts`, `getSellerProductForEdit`,
  `updateSellerProductDetails`, `listSellerOrders`, `getSellerOrderDetail` and
  `updateSellerOrderTracking` are all scoped by `seller_id` in SQL (and in the
  in-memory double). Products with `seller_id = NULL` are the store's own (the
  existing 7 PUBLISHED products stay untouched); `order_items.seller_id` is
  snapshotted from the product at checkout. Unit and live-PostgreSQL suites
  exercise Seller A vs Seller B for both products and orders.
- **Phase 0 is identity only:** `/seller` was a minimal signed-in landing page;
  product CRUD, orders, social requests and finance belong to the later phases.
  Social publishing still lives only in `/admin/social` (D-197/D-203); the
  seller panel submits requests into that existing approval path and never
  publishes directly.
- **Phase 1 (D-205 Phase 1, migration `0022_seller_phase1_profile.sql`)** adds
  the seller's own profile columns (`sellers.description`, `address`,
  `image_path`, `image_url`, `updated_at`; the image pair is both-or-neither):
  - **`/seller` dashboard (read-only):** three cards, each with one stated
    meaning in `src/lib/seller-dashboard.ts` — «فروش امروز» is the seller's own
    lines' gross value (`quantity * unit_price`) in revenue-bearing orders
    (`PAID`, `PROCESSING`, `SHIPPED`, `DELIVERED`) created today in Tehran
    (UTC+03:30 fixed, no DST — commission is NOT subtracted; Phase 5 owns
    that); «سفارش‌های تازه» is the count of distinct orders holding an own line
    that are still `PENDING` or `PAID`; «محصولات ناموجود» is the count of
    PUBLISHED own products with no ACTIVE variant holding a positive quantity
    (the inverse of the storefront's in-stock rule; drafts/archived are not
    counted). Every query is scoped to the seller id from the verified
    session; a failed read shows a banner, never fabricated zeros. The date
    means the ORDER's `created_at`, not a payment date.
  - **`/seller/onboarding`:** the seller completes/updates ONLY their own shop
    name, address, description and optional image (`validateSellerProfile`,
    `saveSellerProfile`, `saveSellerProfileAction`; seller id from the verified
    session, never from the form). The image is chosen from the phone camera or
    gallery, compressed in the browser (`compressImage`), uploaded through the
    seller-guarded `POST /api/seller/media` (the existing local media pipeline)
    and stored as a validated content-addressed reference
    (`validateStoredImageReference` — a forged/foreign URL is refused).
    `slug`, `phone`, `status` and `commission_percent` are NOT writable here.
  - **`/seller/settings`:** read-only account facts (shop name, slug, login
    mobile, status), link to the profile editor, and sign-out.
  - **Bottom navigation:** the plan's 5 slots at ≥48px each
    (`داشبورد | محصولات | سفارش‌ها | مالی | بیشتر`); `بیشتر` opens settings.
    Orders/Finance are honest «به‌زودی» placeholders until Phases 3 and 5
    (no dead links).
  - **Local development quick login (OFF by default):** `/seller/login` shows
    a second button «ورود سریع (فقط محیط توسعه)» ONLY when ALL FOUR gates pass:
    `NODE_ENV === 'development'`, `SELLER_DEV_LOGIN_ENABLED=true`,
    `DATABASE_URL` is EXACTLY `postgresql://…@127.0.0.1:55431/commerce_smoke`,
    and `SELLER_DEV_LOGIN_ID` is the UUID of one ACTIVE test seller. It is a
    no-argument server action that re-checks every gate, reads that seller by
    id (never "the first seller", never creates/activates one), refuses a
    missing/pending/suspended seller, and issues the NORMAL signed seller
    cookie through the same session code as the password login. Not a
    production login method; see `.env.example` for the flags.
- **Phase 2 (D-205 Phase 2, migration `0023_seller_phase2_approval.sql`)**
  adds the seller's product management behind an owner approval queue:
  - **`/seller/products`:** the seller's own products (ARCHIVED excluded) with
    their derived state — «پیش‌نویس» / «در انتظار تأیید» / «فعال» / «ردشده»
    (`sellerProductState` in `src/lib/seller-products.ts`). `products.status`
    stays `DRAFT`/`PUBLISHED`/`ARCHIVED`; "pending" and "rejected" come from
    the `product_approvals` rows, so a pending or rejected CREATE is still
    DRAFT and therefore invisible in the storefront (which reads PUBLISHED
    only). «محصولات» in the bottom nav is now a real section, and a floating
    «+ محصول جدید» button opens `/seller/products/new` on every seller page
    except login and the forms.
  - **Drafts (`/seller/products/new`, `/seller/products/[id]`):** a new product
    is created directly as the seller's own DRAFT (`seller_id` from the
    verified session; client `sellerId`/`status`/`slug`/`sku` ignored; slug
    `p-<10 hex>` and SKUs generated server-side). Draft details, variants
    and up to 8 images (compressed in the browser and uploaded through the
    seller-guarded `POST /api/seller/media`) save in one transaction;
    «ذخیره و ارسال برای تأیید» opens one PENDING `CREATE` request. While
    pending, edits and a second submit are refused (one pending per product,
    also enforced by the partial unique index). A rejection keeps the product
    DRAFT, shows the owner's reason, and leaves it editable for resubmit (the
    rejected row stays as audit).
  - **Active (PUBLISHED) products:** details (title, description, category,
    fabric, season, images) save directly; nothing about price, stock, status
    or slug rides in that payload. A price change files an `EDIT_PRICE`
    request (`{ basePrice }`), a stock change an `EDIT_STOCK` request
    (`{ items: [{ variantId, stockQuantity }] }`, changed rows only) and
    deletion a `DELETE` request. Live rows are untouched until approval.
  - **`/admin/approvals` (admin-only, added to the admin nav):** the owner's
    queue of PENDING requests on seller-owned products (store-owned products
    never enter it) with shop, title, preview, variants and before/after
    price or stock. Approve applies the request in one transaction
    (`CREATE` → PUBLISHED, `EDIT_PRICE` → `base_price`, `EDIT_STOCK` →
    variant stock plus one `MANUAL_ADJUST` ledger row per changed variant,
    `DELETE` → ARCHIVED while order-history FK RESTRICT is kept) and records
    `reviewed_by`/`reviewed_at`; a retry on an APPROVED request is
    idempotent (`already: true`). Reject requires a 1–1000 character reason,
    records it with `reviewed_by`/`reviewed_at`, and touches no live data;
    an APPROVED request answers NOT_PENDING.
  - **Isolation and suspension:** every seller read/write is scoped by
    `seller_id` in SQL; another seller's or store-owned (`seller_id IS NULL`)
    product reads as absent. Storefront visibility
    (`visibleOnStorefront`) now also excludes every product of a SUSPENDED
    seller — list, PDP, best sellers, category counts, variant availability
    and `placeOrder` — while active-seller and store-owned products stay.
  - **Migration `0023_seller_phase2_approval.sql`** is additive: `DELETE`
    added to `product_approval_action`; `reviewed_at`, `reason` and `payload`
    (jsonb) added to `product_approvals`; check
    `product_approvals_rejection_reason` (a REJECTED request needs a
    non-empty reason); partial unique index `product_approvals_one_pending`
    (ONE PENDING request per product).
- **Phase 3 (seller orders) — UNBLOCKED SCOPE IMPLEMENTED 2026-12-23;**
  the owner-decision parts stay blocked (see the D-205 Phase 3
  implementation amendment):
  - **Migration `0024_seller_phase3_item_status.sql`** is additive: the
    closed enum `order_item_seller_status` (`NEW`, `PREPARING`, `SHIPPED`)
    and `order_items.seller_status` (`NOT NULL DEFAULT 'NEW'`). No existing
    row is rewritten and no item-status history table is added.
  - **Per-item status, not order-level:** the seller-facing status belongs
    to ONE `order_items` row. Allowed moves are adjacent and one-way only —
    `NEW → PREPARING`, `PREPARING → SHIPPED`, with `SHIPPED` terminal
    (`SELLER_ITEM_TRANSITIONS` in `src/lib/seller-orders.ts`, the same map
    the server re-checks). A write touches ONLY the line's `seller_status`:
    no `orders.status`, no `order_status_history` row, no tracking code and
    no stock.
  - **`/seller/orders`** lists the orders containing the seller's own lines
    (`seller_id` from the verified session in SQL), with their own
    quantities only; **`/seller/orders/[id]`** shows ONLY the seller's own
    items (a mixed order hides the other seller's lines) and the shared
    order facts read-only. Another seller's order, a store-owned order and
    an unknown/non-uuid id 404.
  - **The only seller write** is `updateSellerOrderItemStatusAction`
    (`withSellerRepository`, so the seller id is the session's; the SQL
    UPDATE carries `seller_id` and the expected `from` status — a foreign
    line answers NOT_FOUND, a concurrent move CONFLICT, an invalid/skipped/
    back/self/terminal move ILLEGAL_TRANSITION). The bottom nav's
    «سفارش‌ها» is now a real link.
  - **Labels:** the Persian labels for the three states are OD-P3-1 (still
    open), so the pages show the approved canonical code — no label is
    invented. **Deferred by decision:** seller tracking-code editing
    (OD-P3-2; the shared `tracking_code` is shown read-only and
    `updateSellerOrderTracking` is unchanged and unwired); seller new-order
    SMS (OD-P3-3; MOCK-only, unbuilt); OTP (OD-P3-4; out of Phase 3).
- **Phase 4 (seller social publishing requests) — IMPLEMENTED 2026-12-24;**
  Telegram-only request + approval hand-off, no publishing from the seller panel:
  - **Migration `0025_seller_social_requests.sql`** is additive: the closed
    enum `seller_social_request_status` (`PENDING`, `APPROVED`, `REJECTED`)
    and the review-item table `seller_social_requests` (`seller_id`,
    `product_id`, `channel` NOT NULL DEFAULT `'TELEGRAM'` with a check,
    `status`, `reviewed_by`, `reviewed_at`, `reason`, timestamps), the review
    consistency and rejection-reason checks, and the partial unique index
    `seller_social_requests_one_pending` (ONE PENDING request per
    seller/product/channel). It applied to the local harness
    `commerce_smoke` without a reset (migrations 26; sellers 4, products 5
    intact).
  - **`/seller/social`** (seller session only): shows only the seller's own
    PUBLISHED products with at least one image as eligible; one
    «ثبت درخواست انتشار» control per product sends only the product id to
    `createSellerSocialRequestAction` (`withSellerRepository`;
    `createSellerSocialRequest` fixes the channel to `TELEGRAM` and fails
    closed for foreign, store-owned, draft/pending-approval, rejected,
    archived, image-less and suspended-seller products). A request appears
    immediately as «در انتظار بررسی»; while PENDING or in-progress APPROVED
    (derived `PREPARING` / `READY` / `SCHEDULED`) the control is disabled
    «درخواست در حال بررسی است» and the server refuses duplicates (OD-P4-3).
    No seller withdrawal/cancel (OD-P4-4), no channel picker, no
    publish/schedule/dispatch control. The seller's request list is read-only
    with derived states (OD-P4-1 labels; `mock` completion reads «ثبت آزمایشی»,
    never «منتشر شد») and shows a stored rejection reason under «دلیل رد شدن».
  - **Entry points (OD-P4-5):** dashboard card «انتشار در تلگرام» and a
    product-detail link only for the seller's own PUBLISHED product with an
    image; the five bottom-nav slots are unchanged.
  - **`/admin/social` pending seller-requests queue (Step 4):** a distinct
    section at the top lists only PENDING seller requests with seller/shop,
    product title + slug, «تلگرام», submission time, current product status,
    a safe stored-media preview when available, and whether a Telegram draft
    already exists (approval reuses it). Approve/reject use the existing
    `approveSellerSocialRequestAction` / `rejectSellerSocialRequestAction`;
    rejection requires a 1–1000 character reason via the same
    `validateRejectionReason` validator as product approvals. A decided
    request leaves the queue after the action's revalidation.
  - **Approval hand-off (OD-P4-2, confirmed):** approval re-checks seller
    ACTIVE, ownership, product PUBLISHED and ≥ 1 image, creates or reuses
    ONLY the TELEGRAM `social_drafts` row (`created_by` = admin reviewer),
    marks the request APPROVED with `reviewed_by`/`reviewed_at`, and creates
    NO `social_publish_jobs` row — no staging, ledger approval, scheduling,
    dispatch or provider call. A draft failure leaves the request PENDING
    and shows the mapped error. Rejection stores reviewer, reviewed_at and
    reason, leaves any existing draft untouched and writes no job. Repeated
    decisions are idempotent (first outcome and first reason stand);
    conflicting later decisions are refused.
  - **Unchanged boundary:** the existing `/admin/social` edit → stage →
    approve → schedule flow remains the sole publisher path; there is no
    Instagram seller path, no seller withdrawal and no live publishing in
    Phase 4 (`TELEGRAM_LIVE_ENABLED=false`, `INSTAGRAM_LIVE_ENABLED=false`).

**Verified (D-205 Phases 0–2, 2026-12-23).** `npm run typecheck`,
`npm run lint` (0 problems), `npm run test:build` and `npm test` (1299
tests / 343 suites, 0 fail) all exit 0; the focused D-205 suites pass 81/81
(`seller-auth`, `lib/seller-products`, `services/seller-products`,
`lib/seller-dashboard`, `lib/seller-profile`, `services/sellers`);
`drizzle-kit check` is clean and `git diff --check` is clean. Live
PostgreSQL on an ISOLATED disposable database
(`commerce_seller_phase2_test`; the suite refuses `commerce_smoke`): Phase 2
8/8, and Phases 0 + 1 + 2 together 17/17 with `--test-concurrency=1`.
Migration `0023` was applied to `commerce_smoke` WITHOUT a reset, which
still holds migrations 24, sellers 4, products 5, approvals 2 and no social
jobs; `GET /healthz` on the local stack answers 200. Browser (phone
viewport, 360px, no horizontal overflow): quick login → seller product list
(own products only) → create a product (two variant rows + an
uploaded/compressed image) → submit → pending view; the product is 404 on
the storefront and absent from the catalog until approval; admin quick login
→ `/admin/approvals` lists the request with seller/shop, title, preview and
variants → approve → the product is PUBLISHED, in the catalog and on its
PDP, and the seller list shows «فعال»; an active product's price request
leaves the storefront and DB price unchanged until the admin rejects it with
a reason, after which the seller sees «آخرین درخواست شما رد شد» + the
reason and the price is unchanged; draft create → edit → save → delete all
worked. **Not started:** Phases 4–7, OTP login, `/admin/sellers`, seller
notifications, and any social-publishing or deploy change (the Phase 3
owner-decision parts also remain open — see the Phase 3 verified record
below).

**Verified (D-205 Phase 3 unblocked scope, 2026-12-23).** `npm run
test:build`, `npm run typecheck` and `npm run lint` (0 problems) all exit
0; full `npm test` 1319/1319; focused D-205 Phase 3 suites 47/47
(`lib/seller-orders`, `services/seller-orders`, `actions/seller-orders`,
`seller-auth`); `drizzle-kit check` is clean and `git diff --check` is
clean. Live PostgreSQL on an ISOLATED disposable database
(`commerce_seller_phase3_test`; the suite refuses `commerce_smoke`): Phase 3
6/6, and Phases 0 + 1 + 2 + 3 together 23/23 with `--test-concurrency=1`.
Migration `0024` was applied to `commerce_smoke` WITHOUT a reset, which
still holds migrations 25, sellers 4, products 5, orders 4, order lines 5
(all `NEW`) and approvals 2. HTTP on the dev server (`127.0.0.1:13002`, the
ACTIVE dev-login seller): anonymous `/seller/orders` → 307 to
`/seller/login?next=%2Fseller%2Forders`; the seller's `/seller/orders` →
200 listing ONLY the two orders holding their own lines; the mixed order's
detail → 200 with ONLY their own SKU (the other seller's SKU absent), the
shared tracking code read-only with no tracking input, and the single
`PREPARING` transition button; another seller's order → 404; an unknown id →
404; `/seller`, `/seller/products` and the bottom nav (now linking
`/seller/orders`) still render. **Still blocked (OD-P3-1..4):** Persian
state labels (the pages show the approved canonical code), seller
tracking-code editing (deferred), seller new-order SMS (MOCK-only,
unbuilt), OTP (out of Phase 3). Both live flags false; no deploy, no
credential, no scheduler, no social post.

**Verified (D-205 Phase 4, 2026-12-24).** `npm run typecheck`, `npm run
lint` (0 problems), `npm run test:build`, `npm run build` (route table
includes `/seller/social`), `npm run db:check` and `git diff --check` all
exit 0; full `npm test` 1418 tests / 382 suites, 0 fail; focused Phase 4
suites 146 tests / 42 suites, 0 fail; live PostgreSQL on the isolated
disposable `commerce_seller_phase4_test` (never `commerce_smoke`) Phase 4
7/7. End-to-end on the production build against an isolated fixture:
separate seller/admin sessions enforced (admin cookie on `/seller/social` and
seller cookie on `/admin/social` both 307 to their own login); seller A saw
only its own eligible PUBLISHED products with images; submitting two
products showed «در انتظار بررسی» immediately with the blocked control, and
a duplicate server submission returned CONFLICT. The admin `/admin/social`
section listed both pending requests with seller/shop, title/slug, «تلگرام»,
time, status and draft-missing indicator; rejecting one stored REJECTED
with `reviewed_by=admin`, `reviewed_at` and the exact reason, no draft and
`jobs = 0`; approving the other stored APPROVED with `reviewed_by=admin`,
`reviewed_at`, exactly ONE TELEGRAM draft (`created_by=admin`, revision 1,
unstaged/unapproved) and `jobs = 0`; that draft appeared in the existing
«پیش‌نویس‌ها» list as «پیش‌نویس» needing staging. The seller then saw the
rejected request as «رد شده» with «دلیل رد شدن» and the exact reason, and
the approved request as «در حال آماده‌سازی»; repeated decisions kept the
first outcome/reason, conflicting decisions returned ILLEGAL_STATE, and an
in-progress APPROVED request blocked a duplicate seller request. Negative
guards returned the expected codes (no image VALIDATION_ERROR; draft,
pending-approval, rejected, archived and suspended seller ILLEGAL_STATE;
store-owned/foreign NOT_FOUND); an Instagram attempt stored channel
`TELEGRAM`; READY/APPROVED/mock-completed derived labels were «آماده
انتشار»/«تأیید شده»/«ثبت آزمایشی» with no false «منتشر شد». Phone-width
checks at true 360px: both `/seller/social` and `/admin/social` have zero
horizontal overflow (`innerWidth = documentElement.scrollWidth =
body.scrollWidth = main.scrollWidth = 360`); seller submit buttons 48px,
admin approve/reject buttons 48px and reason textareas 66px tall. No publish,
schedule, dispatch, deploy, commit or push occurred; both live flags remain
false; Phases 5–7, OTP, SMS and live publishing are NOT started.

## Verification status

Phase 1: `typecheck` exit 0 · `drizzle-kit generate` produces exactly the seven
roadmap tables · `drizzle-kit check` exit 0 · generated DDL applied and probed on
PostgreSQL 16.15 (the local-stack image) in a throwaway container with no
published ports: 7 tables, 2 enums, 80 constraints, 23 indexes, 10/10 refusal
cases refused, cascades and `SET NULL` confirmed.

Phase 2 (§2.1–§2.4): `npm run verify` exit 0 (typecheck, lint, 97 tests in 23
suites, `db:check`) · `build` exit 0 · **live PostgreSQL 16.15 pass** —
migrations 0000 + 0001 applied through the project's own toolchain (8 tables in
schema `commerce`, 3 enums, journal at 2 rows), then `npm run smoke:db`
**22/22 pass, exit 0, twice consecutively** against the real Postgres repository:
product graph writes, stock/price edits, coupon state derivation, the order
lifecycle, and every refusal path (stock < 0, base_price < 0, duplicate
matrix cell, duplicate SKU, duplicate coupon code, percent > 100, unknown enum
label, quantity 0, and illegal/terminal order transitions — each verified to
leave the stored row untouched). The live pass also found and fixed two real
defects the in-memory tests could not see: `listProducts()` reported
`variantCount`/`imageCount` = 0 and `listOrders()` reported `itemCount` = 0 for
every row, because Drizzle renders column references inside a raw `sql` chunk
unqualified (`where "product_id" = "id"` bound both names to the subquery's own
table — a condition that is never true). Both read models now aggregate over
LEFT JOINs and are pinned by live assertions. Details in D-172 §6.

Phase 3 (§3.1–§3.4, customer storefront): `npm run verify` exit 0 (typecheck,
lint 0 problems, **155 tests in 40 suites**, `db:check`) · `build` exit 0 with
`/`, `/catalog`, `/checkout` and `/products/[slug]` dynamic · browser-verified on
the dev server (RTL, the fail-closed notice on every data surface and **no
checkout form at all** with no canonical connection, and the cart exercised
end-to-end: a seeded basket adopted after hydration, the drawer listing it, and a
quantity change written back to `localStorage`). With no connection the
storefront still refuses rather than rendering an empty shop.

Phase 3 **live pass** (with the harness below up): `npm run smoke:db` → **41/41
pass, exit 0, twice consecutively** — 22 Phase 2 subtests plus 19 in
`src/__tests__/live-db/phase3-storefront-live.test.ts`, which drives the real
repository through the whole customer funnel (category counts and rails, facet
derivation and every filter, PDP stock levels and price resolution, the order
write with its items, coupon counter and normalised customer row, the refusals)
and asserts against rows read back from PostgreSQL. It also proves the two
properties the in-memory double cannot: an order **consumes** stock atomically in
its own transaction (returned exactly once on cancellation, coupon usage not
refunded), and two simultaneous buyers of the LAST piece yield exactly one order
and zero stock. That pass found and fixed two real defects — a `for update of
"commerce"."product_variants"` lock clause PostgreSQL refuses (42601), which had
made **every** checkout fail before it could write, and the complete absence of
stock consumption. `smoke:db` runs the live directory with
`--test-concurrency=1` because both live files share one database and each resets
it. Details in D-172 §5.3 and §6.

Phase 3 **close-out** (same day, after the live pass): the reservation policy the
live pass discovered is now the track's stated rule (**a** an order consumes its
lines' stock atomically with the `PENDING` row, **b** a cancellation returns
exactly those quantities once, **c** a redeemed coupon is not refunded), written
into the `placeOrder` contract on `CommerceRepository` rather than only into
prose. Two new offline suites guard it on every `npm test`: `src/lib/
variant-selection.ts` (+ its tests) holds the PDP's colour × size rules — which
colour opens, which sizes are disabled instead of hidden, the level the badge may
claim, the cap, the gallery scope and the cart line — and
`src/__tests__/funnel.test.ts` walks the whole journey in eight stages (catalog →
facets → matrix → persisted cart drawer → pre-flight → order → **merchant grid
reconciliation** → cancellation), ending by driving the real `placeOrderAction`
to prove it refuses `DB_NOT_CONFIGURED` instead of faking an order. The merchant
side is asserted through the panel's own rules (`inventorySummary`, `stockState`,
`filterInventory`), so an order that empties a variant is shown as «ناموجود» on
`/admin/inventory` immediately and a cancellation returns the grid to its
pre-order state. Evidence on the final tree: `npm run verify` exit 0 (typecheck,
lint 0 problems, **176 tests / 46 suites**), `npm run build` exit 0 (same eleven
routes), `npm run smoke:db` **41/41 exit 0** against the loopback harness.

Phase 4 **transition** — the order audit trail and the payment-callback ingress
seam: `commerce.order_status_history` (migration `0002`) records every status an
order reaches — previous status, new status, WHO asked (`STOREFRONT` ·
`MERCHANT_PANEL` · `PAYMENT_CALLBACK` · `SYSTEM`) and optional metadata — appended
by the SAME transaction that moves the order, so a status change cannot commit
without its row and a refused one leaves nothing. `POST /api/webhooks/payment`
(`src/app/api/webhooks/payment/route.ts`) is the async callback endpoint, and it
refuses in a fixed order: no secret configured → `503`; no/forged/mismatched
HMAC-SHA256 signature over the raw body → `401`; unparseable or out-of-contract
payload → `400`; no canonical connection → `503`; unknown order → `404`; a
lifecycle-illegal move → `409`. A REPLAY is answered `200 { duplicate: true }` and
writes nothing, because a provider that sees an error retries forever. The
provider is still an open owner decision (G-4 / decision 10), so the endpoint
processes nothing today. Evidence: `npm run verify` exit 0 (**194 tests / 51
suites**), `npm run build` exit 0 (twelve routes, `/api/webhooks/payment` present),
`npm run smoke:db` **54/54 exit 0, twice consecutively** (22 Phase 2 + 19 Phase 3
+ 13 Phase 4-transition subtests — including a REAL `23505` provoked by hand to
prove the status move rolls back when its audit row cannot be written), plus a
refusal matrix exercised over real HTTP against a running `next start`: unsigned
`503` with no secret, `SIGNATURE_MISSING`/`SIGNATURE_MISMATCH` `401` with one,
`DB_NOT_CONFIGURED` `503` when signed but unconnected, `ORDER_NOT_FOUND` `404`
when connected, `INVALID_EVENT`/`INVALID_JSON` `400`, `405` on GET — and the same
server accepting a correctly signed `PAID` delivery for a real harness order
(`200`, `orders.status = PAID` + `payment_ref_id` + the `PAYMENT_CALLBACK` audit
row in SQL), then answering the identical delivery `duplicate: true` with no
third row.

**Not started:** the Phase 4 AI engine itself and Phases 5–6 (copywriting, social
automation, payment/SMS/launch). Open items, unchanged and recorded: media
storage (G-5) is still unselected for production, so unless the local MinIO
backend is configured (see “Local media” above) a submission with pending image
bytes is refused with its reason; the §2.3 buyer SMS stays a Phase 6 adapter (G-4), so
checkout has **no OTP** — the phone number is validated and stored as the customer
identity; payment is a fail-closed `MockPaymentGateway` that answers `UNAVAILABLE`
and leaves the order `PENDING`, and there is no provider-specific webhook scheme
yet because there is no provider; the audit trail is written and read back by
tests but has **no panel surface** yet, and it covers ORDER transitions only — a
product status change (archive/publish), a stock/price edit and a coupon edit are
still unrecorded; image zoom / swipe gestures and mobile
gesture behaviour remain untested on a device; and stock is now reserved at
checkout rather than at payment capture, which is the owner's ruling on the Phase
3 live pass (a cancelled order restocks; coupon usage is not refunded). Nothing is
deployed; no credential exists or is requested (D-045/D-139).

Phase 6 **payment, notification and packaging** (§6.1–§6.3) — this supersedes the
“Phases 5–6 not started” sentence of the Phase 4 record above, for §6.1–§6.3
only; the Phase 4 AI engine and Phase 5 social automation remain separate tracks
with their own records.

- **§6.1 payment.** `src/server/payments/zarinpal.ts` implements the EXISTING
  `PaymentGateway` (`authorize()` = request step, `verifyCallback()` = verify
  step) over an injected transport; the `authority → amount` pair is persisted on
  the order row (`payment_provider` / `payment_authority` / `payment_amount`,
  migration `0003`) behind `authority-store.ts`, so a callback verifies in a
  process that never issued the request. `GET /api/payments/zarinpal/callback`
  asks the provider for the amount PERSISTED at request time (Toman → Rial once,
  never the query string) and applies the move through the SAME
  `applyPaymentCallback` pipeline the signed webhook uses — one write path, one
  audit vocabulary, one idempotency boundary, and concurrent duplicates converge
  to one `PAID` row.
- **§6.2 notification.** The `PAID` transaction also enqueues one
  `commerce.notification_outbox` row (migration `0004`; UNIQUE
  `(order_id, kind, channel)`, `ON CONFLICT DO NOTHING`), so a provider outage
  can never fail a payment. `src/server/notifications/` holds the dispatcher
  (claim `PENDING → SENDING` under `FOR UPDATE SKIP LOCKED`, bounded retries,
  stale-lease reclaim), the `SmsChannel` port with `MockSmsChannel` as the
  DEFAULT and `KavenegarSmsChannel` live only behind credentials, and the
  operator trigger `POST /api/internal/notifications/dispatch` (bearer token,
  constant-time compare, `no-store`, counts only). The queue stores **no phone
  number and no body** — both are resolved at dispatch. There is **no
  scheduler**: a cron or operator call drains the queue, and not calling it is
  safe.
- **§6.3 packaging.** `Dockerfile` (digest-pinned `node:20-alpine`, `standalone`
  runner, `USER node`, `node -e` probe), `.dockerignore`, and
  `docker-compose.local.yml` (loopback `127.0.0.1:13000`, `read_only`,
  `cap_drop: [ALL]`, `no-new-privileges`, tmpfs `/tmp` + `/app/.next/cache`,
  512 MiB / 1.0 CPU, every env reference `${VAR:-}`). `GET /healthz` answers
  **200** only when the canonical database resolves `SELECT 1`, and **503**
  `db_unconfigured` / `db_unreachable` otherwise, with `no-store` on every
  answer. Every unset variable refuses rather than degrading — see
  `.env.example` for the names and the refusal each one produces.
- **Evidence.** `npm run verify` → **298 tests / 74 suites, 0 fail** (lint 0,
  typecheck exit 0, `db:check` clean); `npm run smoke:db` → **68 / 0** against the
  disposable loopback harness with migrations 0000–0004; `docker build` → rc=0,
  292 MB, every Phase 6 route in the shipped route table; the container runs
  healthy under the hardened posture with `/healthz` 200, `db_unconfigured` 503
  and `db_unreachable` 503 reproduced in-image; the dispatch endpoint answers
  503/401/405 in-image and drains a real row exactly once (`claimed 1 / sent 1`,
  then `claimed 0`); `SMS_LIVE_ENABLED=true` without a key is a hard
  `SMS_LIVE_MODE_MISSING_CREDENTIAL` refusal that claims nothing.
- **Not done, owner-gated.** No credential exists (D-045), so **no** payment or
  SMS has ever reached a provider; nothing is deployed (D-139); the sealed
  template registry is untouched (D-168), which governs the canonical worker and
  the unbuilt OTP step, not this app's own bodies; the image is not pinned into
  any deployment manifest (G-5/C-8). Cutover status, clause by clause:
  [`docs/deployment/phase-6-cutover-checklist.md`](../docs/deployment/phase-6-cutover-checklist.md)
  — **build/artifact GO, production activation NO-GO**.

Phase 4 **pilot hardening — admin guard & categories**. The panel is no longer an
open surface: `src/proxy.ts` guards `/admin/**` and `/api/admin/**`, every admin
Server Action re-checks the session through `withAdminRepository`, and the local
media upload route checks it in-handler as well. Access, sign-out, the fail-closed
configuration states and the rules themselves are covered by
`src/server/auth/admin-auth.test.ts` (configuration ABSENT vs INVALID, scrypt
verify, signed/expiring/name-bound cookie, the access decision matrix, the open-
redirect guard, the login throttle). Categories gained their first merchant-
reachable write path (`/admin/categories`, service + validation + action), tested
in `src/server/services/categories.test.ts`.

Evidence: `npm run verify` **exit 0 — 430 tests / 102 suites, 0 fail**, lint 0,
`db:check` clean; `npm run build` exit 0 with `/admin/login`, `/admin/categories`
and `ƒ Proxy (Middleware)` in the route table. Browser, on the loopback stack:
anonymous `/admin` → **307 `/admin/login?next=%2Fadmin`**; `POST /api/admin/media`
anonymous → **401**; wrong password → the single “wrong username or password”
message, no navigation; correct sign-in → `/admin` with the operator name and a
sign-out control; sign-out → login screen, and `/admin/orders` (the PII view) then
redirects to `?next=%2Fadmin%2Forders`; a category created through the form
(“شال و روسری” / `shal-va-rosari`) appeared in the table with a product count of
0, in PostgreSQL (`commerce.categories`), and immediately in the **افزودن محصول**
dropdown.

Two real defects were found while verifying, both fixed and now pinned by tests:
(1) a TRUNCATED hash verified, because scrypt's derived key is prefix-stable — the
verifier now requires the canonical 32-byte key length; (2) a `$`-delimited hash
cannot survive `commerce/.env`, because Docker Compose expands `$…` and then
Next.js's env loader expands (and overwrites) it again — the stored format is now
colon-delimited (`scrypt:N:r:p:salt:key`) and `npm run admin:hash` produces it.

**Not done, and deliberately so:** one identity only (no accounts, roles, reset or
per-action audit), no HTTPS or edge rate limiting, and the panel remains
loopback-only — this guard makes the pilot defensible, not publicly exposable.

Phase 5 **local media upload — filesystem provider**. `MEDIA_PROVIDER=local`
adds a second `MediaStoreAdapter` (`src/server/media/local.ts`) that writes to
`MEDIA_LOCAL_DIR` instead of MinIO, and `GET /media/[...path]`
(`src/app/media/[...path]/route.ts` + `src/server/media/serve.ts`) serves those
bytes. The store is deliberately outside `public/`: Next snapshots `public/` at
build time, so a file written by a running server would be invisible to a
production build; the route reads the directory per request. The resolver stays
fail-closed — unknown provider, missing directory, the filesystem root itself or
`NODE_ENV=production` all resolve to no adapter — while an unset
`MEDIA_PROVIDER` keeps the MinIO/S3 behaviour exactly as before. The writer is
the existing `POST /api/admin/media`, now behind the Phase 4 session guard; the
reader is public, read-only, restricted to jpg/png/webp with a fixed content
type, refuses traversal, sends `nosniff` and an immutable cache header.

Evidence: `npm run verify` **exit 0 — 442 tests / 106 suites, 0 fail** (12 new
tests in `src/server/media/local.test.ts`: resolver matrix, content-addressed
idempotent writes, no-write refusals for a non-image and a length mismatch,
read-side traversal/extension/depth refusals, and handler → disk → reader
end-to-end), lint 0, `db:check` clean; `npm run build` exit 0 with
`ƒ /media/[...path]` in the route table. Browser, on the loopback stack: signed in
as `owner`, attached a generated 800×1000 PNG through **افزودن محصول**; the form
POSTed `/api/admin/media` → **200**, the bytes landed at
`.media-data/products/sha256/9d/9dc0e2ca….jpg` (browser-side compression), and
the product (`shal-abrishami-tarme`, PUBLISHED, 1 variant, stock 4) was written
with `is_primary = true` and `public_url = /media/products/sha256/9d/…jpg`.
`GET` that path → **200 `image/jpeg`, 50 046 bytes, `immutable`, `nosniff`**;
`/media/../.env` and an encoded `../` walk → **404**; anonymous
`POST /api/admin/media` → **401**; `/catalog` and
`/products/shal-abrishami-tarme` both rendered the image (natural size 800×1000,
PDP alt text and the ۸۹۰٬۰۰۰ price). **Not verified live:** JPEG/WebP files
uploaded from a real picker (the browser re-encoded to JPEG in this pass),
concurrent uploads, and survival of a `docker compose down -v` (the bind mount
survives a recreate, not a volume purge).

**Gallery editing for an existing product (D-172 §2.1, owner-directed
extension).** The multi-image uploader only ever ran inside *افزودن محصول*, so a
product's photos were frozen at creation — no editor, no replacement, no
reordering after the fact. `/admin/products/[id]/images` closes that: the admin
product table links to it, and it adds images (compressed in the browser, stored
through the same `/api/admin/media` edge), reorders them, selects the primary and
removes associations, then saves the whole ordered list in one server action.

- **Owner-approved scope, one table.** The write touches `product_images` only
  (`replaceProductImages`, one transaction: delete the omitted rows, update the
  kept ones, insert the new ones). Title, prices, variants, stock and orders are
  not part of it, which the live suite asserts column by column.
- **The session is checked in the action, not only at the page/proxy.** An action
  id is a global URL, so `updateProductImagesAction` goes through
  `withAdminRepository` (`UNAUTHORIZED` before any validation or write — pinned
  by a test that calls it with no request scope).
- **References are validated against the configured provider.** A *new* image
  must be exactly `products/sha256/<first2>/<sha256>.<jpg|png|webp>` with
  `publicUrl === <provider prefix>/<storagePath>` (`/media` for the filesystem
  store, the bucket's public base for S3/MinIO). A foreign origin, a query
  string, a `data:` URI, a traversal or a hash/directory mismatch is refused and
  nothing is written. New references require a configured provider; a reorder or
  removal does not (it touches no bytes). An *existing* row keeps its identity and
  is not re-validated, so a gallery attached before this feature still saves.
- **Ownership is decided in SQL.** A kept id the product does not own answers
  `FOREIGN_IMAGE` and commits nothing, so a forged or stale id cannot move or
  delete another product's photo.
- **Removing an association never deletes a file.** Keys are content-addressed and
  may be shared; collecting unreferenced objects is a separate policy, and the
  copy on the page says so.
- **Unchanged:** the production media provider (G-5) is still open and the local
  provider still refuses `NODE_ENV=production`; there is no file/URL field for
  third-party hosting on this page (the server would refuse it), and no variant ↔
  image binding.

**Verified.** `npm run verify` exit 0 — **469 tests / 114 suites, 0 fail** (27 new:
the pure slot rules, the reference gate for both providers, the service against
the in-memory double, and the action's anonymous refusal); `npm run build` exit 0
with `ƒ /admin/products/[id]/images` in the route table. Live PostgreSQL (the
disposable harness, `COMMERCE_DATABASE_URL`): the new suite **5/5 pass**
(`phase5-product-images-live.test.ts`) — order/primary/add/remove persisted with
the kept row ids preserved, product columns and variants unchanged byte for byte,
a foreign image id and a foreign url each refused with the gallery untouched, and
an emptied gallery that keeps the product and its variant. The live run at that checkpoint was **77/77**. Current remediation-baseline
evidence at `73b27de` is **86/86**; the 77/77 figure is historical. The two
failures this change inherited at HEAD (`1cc782d`) are repaired — the Phase 2 suite pinned five migrations while `0005` was committed,
and one Phase 6 refusal case used `order.shipped` as its "unknown kind" after
`0005` deliberately admitted it (D-172 §5.11 records both causes and fixes). Browser, on the loopback stack: `/admin` now links each row to
**ویرایش تصویرها**; on a new DRAFT test product (`image-edit-test`, so no
published catalog row was touched) three PNGs were uploaded (`POST
/api/admin/media` → 200 each), the gallery was reordered, its primary changed and
one association removed, then saved (`POST /admin/products/<id>/images` → 200) —
`commerce.product_images` held exactly two rows with the chosen order and primary;
a second save kept the SAME row ids. Publishing the test product for one check
showed the primary photo first on `/products/image-edit-test` (natural size
800×1000) and on its `/catalog` card, then it was returned to DRAFT. Recreating
`commerce-web` (`up -d --force-recreate`, no volume removal) left every gallery
row and **all three** files served (`200 image/jpeg`), including the one whose
association had been removed. Anonymous `/admin/products/<id>/images` → **307** to
login with `next`, anonymous `POST /api/admin/media` → **401**.

**Not verified / not built:** concurrent edits of the same gallery by two
merchants (the row lock and the transaction cover it, but no two-client run was
made); orphan-file cleanup; JPEG/WebP picker input end to end (the browser
re-encodes to JPEG); any production media provider (G-5 remains OPEN).
