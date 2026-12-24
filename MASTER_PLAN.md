# MASTER PLAN

# AI-First Online Business Engine

## 1. Project Vision

Build a reusable, AI-first Online Business Engine for operating online
businesses with emphasis on correctness, security, simplicity, low
operating cost, modularity, portability, observability, and automation.

The first implementation is an Iranian online clothing business selling
women's and men's clothing. The architecture must later be reusable for
other online businesses with minimal change.

### Initial business assumptions

-   Market: Iran
-   Language: Persian / Farsi
-   UI: RTL-first
-   Products: women's and men's clothing
-   Product count: variable and scalable
-   Currency: Iranian Toman
-   Initial acquisition and communication: Instagram
-   Ecommerce core: WooCommerce
-   Automation/orchestration: n8n
-   Business management/knowledge: Notion
-   Runtime AI: locally hosted Ollama model by default; paid API optional
    behind the provider boundary (D-176)
-   Development/custom tooling: Freebuff
-   Engineering/architecture assistance: Claude or another capable
    engineering model
-   Iranian payment and shipping providers: to be researched and
    selected later

## 2. Core Philosophy

Do not rebuild mature systems without a strong reason.

Prefer existing systems and open standards. Build custom software only
when a required capability is missing, integration requires it, or a
reusable internal tool provides clear value.

Priority:

1.  Correctness
2.  Security
3.  Simplicity
4.  Maintainability
5.  Cost efficiency
6.  Scalability
7.  Documentation

## 3. Target Architecture

``` text
Instagram
    |
    v
  n8n <-------> Notion Business OS
    |
    +------> AI Runtime
    |
    v
WooCommerce
    |
    +------> Payment Provider
    |
    +------> Shipping Provider

Freebuff = development/custom-tool layer
```

### System roles

**WooCommerce** is the ecommerce Source of Truth for products, variants,
SKUs, prices, inventory, orders, customers, coupons, and transactional
store state.

**n8n** is the automation/orchestration layer for webhooks, scheduled
jobs, APIs, transformations, AI orchestration, retries, idempotency,
errors, and notifications.

**Notion** is the Business Operating System for dashboards, SOPs,
documentation, knowledge, content planning, ideas, review queues, and
reports. It is not the source of truth for inventory, payment, or order
state.

**AI Runtime** handles classification, extraction, content drafts,
customer assistance, sales assistance, analysis, recommendations, and
low-risk decisions. AI must never invent facts. **D-176 (approved
2026-11-12)** selects a locally hosted Ollama model as the development
default, so no paid AI API is required for local work. The runtime stays
behind the provider-neutral `AiProvider` boundary so a paid provider can
be added later through configuration only. The local default is implemented;
the deterministic mock remains the explicit test/air-gapped fallback.

**Instagram** is the initial customer acquisition and communication
channel. Prefer official Meta APIs and supported integrations.

**Freebuff** is the development/custom application layer for internal
tools, dashboards, utilities, adapters, tests, refactoring, and custom
interfaces. It does not replace WooCommerce or n8n by default.

## 4. Data Architecture

The conceptual normalized model contains:

-   Products
-   Variants
-   Media
-   Options / Taxonomy

### Product

Possible fields:

-   Product ID
-   Name
-   Brand
-   Main category
-   Subcategory
-   Product status
-   Price
-   Previous price
-   Discount
-   Material/fabric
-   Color
-   Size
-   Pattern
-   Model/form
-   Style
-   Season
-   Usage
-   Collar
-   Sleeve
-   Length
-   Closure
-   Stretch
-   Fabric thickness
-   Suitable-for
-   Description
-   Short description
-   SEO title
-   SEO description
-   Keywords
-   Main image
-   Additional media
-   Product URL
-   Publication status
-   Created/updated dates
-   Internal notes

Most attributes are optional.

### Variant

A variant is a real independently sellable combination, for example:

``` text
Product P0001
Color Black
Size L
SKU P0001-BLK-L
```

Possible variant fields:

-   Variant ID
-   Product ID
-   SKU
-   Color
-   Size
-   Price
-   Sale price
-   Stock quantity
-   Stock status
-   Barcode
-   Weight
-   Status

Do not create artificial variants for products that do not need
variants.

### SKU

SKU means Stock Keeping Unit.

Rules:

-   Unique
-   Stable
-   Deterministic
-   Never silently reused
-   Production changes require human approval

A provisional pattern is:

``` text
P0001-BLK-M
```

The final production convention must be explicitly approved before
inventory automation.

### Media

Possible fields:

-   Media ID
-   Product ID
-   Media type
-   URL
-   Alt text
-   Display order
-   Source
-   Created date
-   Status

### Options / Taxonomy

May include:

-   Categories
-   Colors
-   Sizes
-   Fabrics
-   Styles
-   Seasons
-   Uses
-   Collar types
-   Sleeve types
-   Length types
-   Closure types

Use controlled vocabulary where consistency matters, while preserving
unknown/unprovided values.

## 5. Data Integrity

Incomplete product information is allowed.

AI must never invent:

-   Material
-   Color
-   Size
-   Measurements
-   Price
-   Stock
-   Discount
-   Shipping time
-   Payment status
-   Order status
-   Customer information

Use explicit states such as:

``` text
UNKNOWN
NOT_PROVIDED
AI_GENERATED
HUMAN_REVIEWED
HUMAN_VERIFIED
```

AI inference must never be presented as verified fact.

## 6. Pricing

Store Toman prices as numbers, for example:

``` text
590000
```

Do not use formatted strings such as `590,000 تومان` as the primary
stored value.

Production prices must not be changed automatically without explicit
authorization. AI may recommend a price change, but execution requires
authorization and auditability.

## 7. Inventory

WooCommerce is the transactional inventory Source of Truth.

Inventory operations must:

-   Use verified data
-   Be idempotent
-   Prevent duplicate decrements
-   Be auditable
-   Have retry/recovery behavior
-   Never use AI to estimate actual stock

## 8. Customer and Order Data

Transactional customer and order state belongs to WooCommerce or the
verified transactional provider.

Notion may contain operational references but is not the transactional
source of truth.

Payment status must be verified server-side. Shipping status must come
from a verified integration.

## 9. Human-in-the-Loop

### Green --- autonomous

-   Formatting
-   Classification
-   Drafts
-   Internal summaries
-   Low-risk transformations

### Yellow --- monitored

-   Customer response drafts
-   Product-content generation
-   Lead classification
-   Marketing drafts
-   Recommendations

### Red --- human approval

-   Refunds
-   Financial actions
-   Production price changes
-   Credential changes
-   Security changes
-   Destructive operations
-   Permanent deletion
-   High-impact disputes
-   High-risk production deployment

## 10. Security

Required baseline:

-   HTTPS/SSL
-   Secret management
-   API-key protection
-   Webhook authentication
-   Least privilege
-   2FA where available
-   Backups
-   Audit logging
-   Error monitoring
-   Development/production separation
-   Credential rotation
-   Recovery procedures

Never put secrets in source code, Git, documentation, screenshots, logs,
or public repositories.

## 11. Development and Git

Prefer:

``` text
Development -> Testing/Staging -> Production
```

Use Git for project history.

Never commit passwords, tokens, API keys, private credentials, or
unnecessary sensitive customer data.

## 12. Project Documentation

The project should contain:

``` text
MASTER_PLAN.md
PROJECT_RULES.md
README.md
ARCHITECTURE.md
DATA_MODEL.md
SECURITY.md
DECISIONS.md
TODO.md
docs/
```

**Current gate status (owner resolution 2026-11-12).** The fashion-track **G0
gate is ACCEPTED / RESOLVED** by direct owner sign-off (D-173). Mohammad
explicitly reviewed and approved the G0 checkpoint; the acceptance object is the
Phase 5 §5.1/§5.2 completion records, the Phase 5 closure record, D-172 §5.9 and
§6, and the evidence they cite, accepted as **offline** records. **B1–B6 are
unblocked for local/offline preparation.** Production deployment, real payment
capture, SMS, live provider connections and paid third-party AI remain
unauthorized without separate explicit owner authorization (D-045 / D-139). The
earlier 2026-11-03 acceptance claim and the 2026-11-11 review-gap entries below
are retained as history; this later direct sign-off is the governing acceptance
and does not retroactively validate that earlier artifact.

**B1 stabilization follow-up (2026-11-12).** The content-addressed media gate is
now shared by product creation, product update and the gallery editor. Product
updates may carry the gallery selection; the product row and gallery are written
in one transaction only after every new reference is accepted, and a foreign or
legacy row is referenced by id without revalidation. External/hotlinked URLs,
mismatched provider URLs and incomplete references are refused before any write.
This is local/offline hardening only; it changes no production, credential or
provider gate.

**Local Storefront & E2E Verification Track (LSE, D-174, 2026-11-12).** The next
safe local track verifies the storefront and merchant order surface that already
exist in `commerce/`; it does not build a second storefront or adopt WooCommerce.
Its canonical execution checklist is
[`docs/roadmap/LOCAL_STOREFRONT_E2E_TRACK.md`](docs/roadmap/LOCAL_STOREFRONT_E2E_TRACK.md).
LSE adds a repeatable system-Chrome browser check, fail-closed/no-DB checks,
responsive/RTL and basic accessibility guards, synthetic checkout against the
disposable harness with merchant-panel reconciliation, and refreshed evidence.
It remains loopback/local/mock only: production deployment, real payment/SMS,
live webhooks, paid AI and every provider/credential gate remain unauthorized
(D-045 / D-139).

**Local AI runtime default (D-176, 2026-11-12).** The owner approved a locally
hosted Ollama model as the default AI runtime for development, with **no paid AI
API and no credential required**. The architecture keeps the existing
provider-neutral `AiProvider` boundary and routing policy, so a paid
OpenAI/Anthropic/DeepSeek provider can be added later through configuration
without changing business logic. The deterministic `MockAiProvider` remains the
test/air-gapped fallback, not the planned development default. Real external AI
calls, credentials, production deployment and paid spend remain **owner-gated**
(D-045/D-066/D-139). Status: **IMPLEMENTED locally and verified offline
(2026-11-12)** — Ollama is the routing default, the factory injects a loopback
transport, and a missing daemon/model fails closed. No live generation, external
network, paid key or deployment was used.

**Multi-Carrier Shipping Track (MCS, D-175, 2026-11-12).** The owner approved a
local three-carrier shipping layer — Iran Post, Tipax and local courier — with a
declarative registry (enablement, priority, coverage, limits, pricing, ETA,
capabilities), configuration-only all/subset/single modes, server-authoritative
eligibility and price, immutable carrier persistence on the order, merchant
visibility, and one sandbox adapter contract per carrier. Its canonical checklist
is [`docs/roadmap/MULTI_CARRIER_SHIPPING_TRACK.md`](docs/roadmap/MULTI_CARRIER_SHIPPING_TRACK.md).
No real carrier credential, contract, API call, label purchase or production
deployment is authorized; D-045/D-139 still gate go-live.

**Editorial storefront design foundation (D-177, 2026-11-14).** The customer
storefront now carries its own measured visual system — the scoped `--sf-*`
token layer (warm ivory canvas, near-black ink, muted brass accent, hairline
rules) and a self-hosted Noto Naskh Arabic display face paired with Vazirmatn —
while the D-171 §3 merchant-panel tokens (`--cp-*`) keep their exact values. The
separation is enforced by `commerce/src/__tests__/storefront-theme.test.ts`, which
fails any storefront pairing below WCAG 2.2 AA (lowest measured: **5.11:1**) and
pins the admin hexes. Phase 1 covers the masthead, hero, category circles, product
cards, rails, footer and empty/unavailable states. Phase 2A restyled the cart
drawer, Phase 2B the catalog, Phase 2C the PDP and Phase 2D the checkout shell
and inline order-result state; all customer surfaces now use `--sf-*`. Routes,
checkout/cart/server logic and admin tokens remain unchanged. Phases 2B/2C/2D
are owner-approved; Phase 2A remains pending owner visual review. The D-177
Phase 3 stability audit is **COMPLETE (2026-11-15)**: E2E 68/68, fail-closed
13/13, 594/594 contracts, checkout/catalog/PDP visual suites and cart-focus all
pass, with CLS 0.0000 and the catalog loading skeleton wired. Checkout validation
focus, cart decrement/removal/maximum coverage, coupon refusal and zero-image PDP
handling are complete. No deployment, credential, provider or production change
was made (D-045/D-139 unchanged).

**360° product spin viewer and merchant batch upload (D-199, 2026-12-18).**
Local implementation is **COMPLETE and VERIFIED locally** within the existing
storefront/admin track: ordered `products.spin_frames` URLs (migration 0015,
local database only), a drag/inertia 360° PDP viewer enabled only when frames
exist, and a merchant create/edit batch uploader for 12–36 JPEG/WebP frames.
The server validates 4:5 within 2%, renders 1200×1500 WebP as contiguous
`frame-01…36.webp` under `seed-media/spin/<slug>/`, swaps folders through a
staging/backup path so failures preserve the previous sequence, and refuses a
create-mode slug collision with `409 SLUG_TAKEN`. The public edge serves only
safe slug folders and frame filenames. Browser verification (desktop and 375 px
mobile create/edit, 12/24-frame batches, rejections, recovery, storefront tab,
401/409/404 guards) passed; unit suite 936 pass, 0 fail; storefront E2E 102 pass,
0 fail; typecheck, lint and db:check exit 0. No plan phase, payment/SMS/AI flow,
credential, deploy or production gate changed (D-045/D-139 unchanged).

**D-198 System Evolution Roadmap — closeout correction (2026-12-20).**
Milestones 1–3 are complete locally: Milestone 1 (order and checkout
integrity), Milestone 2 (deployable worker, social retry/dead-letter, media
variants, payment-verification policy, failure alerting, stock history/restock
ledger) and Milestone 3 (structured address, approved fashion vocabulary,
admin analytics, server-side pagination, job/log view, gallery thumbnails).
Milestone 4 is partial: A6 (Bale/Eitaa sandbox adapters) and C7 (creative
caption variations) are implemented, while transactional email and account/OTP
checkout remain open. This supersedes earlier wording that implied all four
milestones were complete. Full scope and evidence are in `DECISIONS.md`
D-198 §§12–16 and `TODO.md` (D-198 milestone and Phase 1–4 evidence); no
credential, live provider call, production migration, deploy or push is claimed
(D-045/D-139). Audit note: drizzle-kit loaded the gitignored `.env`, so the
demo database `127.0.0.1:55433` also recorded migration `0016_operational_alerts`
(journal id 18, 2026-12-20T16:35:32Z) and `0017_stock_movements` (journal id
19, 2026-12-20T16:55:36Z); both tables contain 0 rows, and the loopback
harness `127.0.0.1:55431` remained the live-test target.

**D-197 Phase 2 — social workspace and revision-bound approval (2026-12-21).**
The social publishing surface now has its own admin section instead of living
only inside the product edit page: `/admin/social` lists editable drafts (one per
product and channel) and `/admin/social/[id]` edits, previews, stages, approves
and schedules one. The correctness change is that the draft's `revision` is the
unit of approval — an edit bumps it and clears the staging in the same statement,
so an approval can never come to describe text the merchant did not approve — and
that a schedule takes its channel from the draft rather than from the request, so
a job can only ever send the channel it was approved for. Text is seeded from the
existing deterministic B7 mock renderer and is then merchant-authored; no
[redacted] or paid provider is required. Recurrence stays disabled for
Telegram/Instagram. Each row also carries that draft's publication history, projected from the
stored job rows (counts per lifecycle group, the newest status with its Tehran
time, and a failed row's diagnostic) — read in one query, fabricated never.
Evidence: focused suites 52 pass / 0 fail, history rules and rendering 22 pass /
0 fail, repository-wide `npm test` 1143 pass / 0 fail, Python
`test_social_publish_local` 32 pass, and typecheck/lint/`db:check` exit 0. Migration `0019` was applied only to the
isolated harness `127.0.0.1:55431`; no demo, staging or production database was
migrated and no live provider call was made (D-045/D-139).

**D-197 Phase 3 — delivery honesty and an operable queue (2026-12-22).**
A completed job now records HOW it was delivered (`delivery_mode`: mock or live,
NULL = unrecorded) written by the dispatcher from the same flag-and-credential
gates the bridge reads, and the panel labels a mock run «ثبت آزمایشی» instead of
«منتشر شد»; a completion with no recorded mode reads «ثبتشده (نامشخص)». Both
workspace pages state the delivery mode in a persistent banner. The queue's
cancel/retry/dismiss controls are wired (and absent when unwired), draft deletion
refuses while a live job exists, the schedule fields hydrate from the approved
slot, publish codes render as Persian sentences, and the runner's default
endpoint moves to the commerce dev port with its token documented in
`.env.example`. Evidence: repository-wide `npm test` 1194 pass / 0 fail;
typecheck, lint, `db:check` and `build` exit 0. Migration `0020` was applied only
to the harness `127.0.0.1:55431`; no live send, no scheduler run and no dispatch
of a queued job (D-045/D-139 unchanged).

**Status of record (recorded 2026-10-23).** The canonical governance set is
this file, `PROJECT_RULES.md`, `TODO.md`, `DECISIONS.md`, and the records those
documents link (the read-before-work order is `PROJECT_RULES.md` §2).
**`AI_PROJECT_CONTEXT_TRANSFER.md` does not exist in this repository** — it is
not tracked and has never been committed — so it is **not** a source of project
status or constraints, and nothing may be inferred from it. It has been cited
as though it were authoritative, which is why this note exists; per
`PROJECT_RULES.md` §2, a document that does not exist is REPORTED, never
invented or reconstructed.

## 13. Project Phases

**Phase numbering — two schemes share the same numbers (recorded 2026-10-23 to
end a recurring confusion).** The numbered phases in this section are the
**engine track**: here “Phase 5” means **Phase 5 — n8n Foundation**. The fashion
track adopted by **D-172** numbers its own six phases in
`docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md`, where “Phase 5” means **Phase 5 —
Multi-Channel Social Automation**. In any new text write **“engine Phase 5”** or
**“fashion Phase 5 (D-172)”** — never bare “Phase 5”. Existing records keep
their wording (`PROJECT_RULES.md` §2.1), and every D-172 document already
qualifies its citations as “roadmap §N.N”. The same rule separates **engine
Phase 6** (Notion Business OS) from **fashion Phase 6** (Payment, Notification
& Production Launch), and **engine Phase 4** (Infrastructure) from **fashion
Phase 4** (Fashion AI Engine).

> **Progress (2026-09-16):** Phases 0–2 closed; Phase 3 closed at
> foundation level (local-first architecture + executable local stack,
> D-053–D-056); Phase 4 infrastructure gates deferred by owner decision
> (D-058); Phase 5 closed at foundation level (n8n standards, error
> routing, HITL dead-letters — activation steps pending) with the
> core-side live wiring shipped 2026-09-20 (webhook contracts, HMAC
> auth, deterministic dispatcher, live verification script — report
> §8); Phase 10 Telegram live wiring shipped 2026-09-21 (ingress
> contracts on the D-075 seam: webhook secret-token verification
> fail-closed under D-045, strict update parsing, long-poll
> offset/dedup contracts; egress completion on the D-074/D-075/D-076
> seam; validation drill with opt-in live probe); Phase 6 Notion
> live wiring shipped 2026-09-21 (outbound client contracts on the
> D-060 seam: D-045-gated `LiveNotionClient` with injected
> transport, byte-equal block/page mapping, deterministic 3 req/sec
> pacer + jitter-free backoff plans, D-052 error classification,
> token/id redaction; validation drill with opt-in read-only live
> probe); Phase 3/4 Woo live REST client + Phase 9 classified Graph
> API layer shipped 2026-09-21 (D-043/D-047 real adapter with D-050
> RED-tier payload gates + approved-registry taxonomy validation;
> D-069..D-072 graph error taxonomy on the publisher's carriers,
> usage tracking, pinned v26.0; read-only live probes both behind
> D-045 gates); Phase 7/8 multi-provider AI routing shipped
> 2026-09-21 (DeepSeek + local-Ollama drop-in adapters on the
> D-062/D-066 seam, deterministic ProviderChain with terminal mock
> fallback, call-count circuit breaker, five-category wire error
> taxonomy incl. ContextLength→D, D-063 budget ceilings, read-only
> live probes behind D-045); Phase 6
> closed at foundation level (Notion Business OS contracts, ingestion,
> adapter/poller, conformance proof — live Notion connectivity
> owner-gated/deferred); **Phase 7 closed at foundation level** (AI
> runtime M1–M4: contracts, proposal lifecycle, HITL round-trip,
> tasks/batch, gate report — `docs/reports/PHASE_7_GATE_REPORT.md`);
> **Phase 8 complete (AI Product Manager & Operational Observability,
> D-065–D-068 all owner-approved):** unified observability collector
> (`ai.observe.v1`), owner-gated live OpenAI/Anthropic adapters with
> graceful mock fallback + BUDGET_EXCEEDED_HALT quarantine, versioned
> prompt-template registry (`local/templates/`, hash-pinned), and the
> HITL review inbox with idempotent bulk actions — end-to-end proven
> on the live PostgreSQL store. Live AI credentials remain owner-gated
> (D-045, register row 9). **Phase 9 closed at foundation level
> (Instagram Integration, D-069–D-072 all owner-approved):** Graph API
> two-step container workflow as a strict state machine with local
> Class-B pre-dispatch validation, SHA-256 publish idempotency vault
> with exclusive PostgreSQL locking (absolute double-publish
> protection), owner-gated live adapter behind `INSTAGRAM_LIVE_ENABLED`
> with token redaction, and the transactional outbox with
> D-052-aligned classifier (A backoff / B terminal / C cooldown /
> E freeze+alert) and DLQ — end-to-end proven on the live store,
> including restart-safety and concurrency. A cross-batch store defect
> was found and fixed in M4 (see `TODO.md` Phase 9). Live Instagram
> credentials remain owner-gated (D-045). **Phase 10 closed at
> foundation level (Telegram Platform Integration, D-073–D-076 all
> owner-approved):** Bot API content contract with strict local
> MarkdownV2/HTML parsing and payload constraints (caption ≤ 1024,
> text ≤ 4096, album ≤ 10, file ≤ 50 MB), SHA-256 idempotency vault on
> `telegram.publish_lock` with absolute double-post protection
> (incl. durable terminal guard), token-bucket rate pacer (30/s
> global, 1/s per chat), owner-gated live adapter behind
> `TELEGRAM_LIVE_ENABLED` with `bot<token>` redaction everywhere, and
> the transactional outbox with D-052-aligned classifier
> (A backoff / B terminal DLQ / C retry_after cooldown / E freeze +
> HITL alert) — end-to-end proven on the live store incl. 10-thread
> concurrency and restart safety. Live Telegram credentials remain
> owner-gated (D-045). **Phase 11 closed at foundation level
> (Cross-Platform Orchestration & Publication Fan-Out, D-077–D-080
> all owner-approved):** universal fan-out payload with a
> destination-matrix transform pipeline into the real platform
> contracts, the FanOutLifecycle state machine with deterministic
> partial-success aggregation from durable per-target outcomes,
> coordinated release windows (base + per-target stagger), a PG
> PK-as-lock anti-race lock (`orchestration.fanout_lock`) proven
> single-winner under 10 threads, retry coordination that never
> re-triggers served targets, HITL cancellation that never reverts
> published platforms, and a reconciliation worker that rebuilds
> job state from durable event-store data alone. Live platform
> credentials remain owner-gated (D-045). **Phase 11 live pipeline
> hardening (2026-09-21):** content-to-channel pipeline
> (`canonical/content_pipeline.py`) composes AI generation → HUMAN
> review gate (D-050) → product staging (SyncEngine, RED-tier
> proposal-gated) → fan-out (D-077/D-078) → real D-070/D-074 outbox
> publishers with duplicate-content blocking, per-target crash
> isolation, and append-only compensation markers; operator drill
> `validate_orchestration_live.py` (offline 15/15 + read-only
> ORCH_LIVE_ENABLED live probe). **Dokploy production runtime
> hardening (2026-09-21, D-141 plan §24):** hardened prod manifest
> `compose.prod.yml` (no-new-privileges, read-only rootfs + tmpfs
> seams, non-root n8n, resource limits, zero published ports,
> internal data network — empirically verified running in the
> isolated prodcheck project), fail-closed startup pre-flight
> (`runtime_preflight.py`), three-mode runtime validator, and a
> fresh-database schema-ordering fix in `db/schema.sql` (hitl/admin
> before use); deployment itself remains owner-gated (Stage C+,
> D-139). **Stage C sizing & target validation (2026-09-22, D-141
> plan §25):** `stage-c-readiness.md` sizing report derived from the
> validated manifest (6 GiB RAM / 2 vCPU / 40 GB floors, cgroup v2 +
> Docker ≥ 24 required) plus `validate_vps_target.py` — offline plan
> verification with D-045 fail-closed secret-in-planning-env refusal,
> and an opt-in READ-ONLY SSH target probe behind a test-pinned
> command allowlist; no host exists, provisioning owner-gated.
> **Stage D staging verification (2026-09-22, D-141 plan §26):**
> staging runbook + bootstrap (`bootstrap_staging.py`, transport-
> guarded against cross-environment SSOT targets) + smoke harness
> (`run_staging_smoke_tests.py`, 21/21 incl. live stack checks) +
> `test_stage_d_smoke.py` 10/10 — executed against a running local
> staging project with synthetic credentials; external deployment
> remains owner-gated. **Stage E cutover readiness (2026-09-22,
> D-141 plan §27):** cutover runbook (preflight → D-125 snapshot
> proof → health-gated transition → post-cutover smoke; RB-1..RB-6
> rollback matrix with stop→compensate→reconcile ordering; edge
> header policy; D-045 sign-off; D-139 promotion gate) +
> `verify_cutover_readiness.py` (offline V-01..V-07 fail-closed,
> `--snapshot` tamper evidence, opt-in `--edge` probe) +
> `test_stage_e_cutover.py` 15/15 ×2 — PLANNED artifacts; execution
> owner-gated under D-139. **Stage F/G (2026-09-22, D-141 plan
> §28):** Stage F authorization gate (`stage-f-authorization.md`,
> SF-1..SF-7 + token rotation; `--stage-f` machine verification,
> unsigned ⇒ fail closed) and Stage G acceptance spec
> (`stage-g-acceptance.md`, GA-1..GA-7, two-cycle protocol);
> Stage E edge evidence folded into D-138 MON-001; 23-test battery —
> all PLANNED; execution owner-gated under D-139. **Stage H + D-142
> foundation (2026-09-22, D-141 plan §29):** vendor-exit harness
> (`stage-h-vendor-exit.md` + `verify_vendor_exit.py` — SSOT export
> to tamper-evident/armored archive, dry-run import with 100%
> row-parity proof; procedure owner-gated) and the portable agent
> memory foundation (`local/src/memory/` pgvector store +
> MemWal-pattern WAL adapter, offline-first, Walrus NOT connected
> per D-045); 27-test battery. **Memory consumers wired
> (2026-09-22):** Phase 7/8 pipelines read memory context and write
> completed interactions/summaries through
> `local/src/ai/memory_interceptor.py` (zero-blockage degradation,
> D-127 `memory_ops` metering, canonical boundary untouched);
> Stage D smoke embeds the Stage H re-hydration parity proof (S-07);
> 17-test battery. **Publishing feedback loop (2026-09-22):**
> `local/src/publishing/` orchestrator composes the Phase 10/11
> engines with deterministic retry/DLQ hardening and D-142 engagement
> feedback into memory (10-test battery); canonical engines
> untouched, at-most-once delivery preserved end-to-end. **Commerce
> & workspace sync (2026-09-22):** Phase 13–16 facades compose the
> canonical engines with the D-142 memory layer — `local/src/
> commerce/sync_orchestrator.py` (HMAC fail-closed WooCommerce
> webhook intake into the D-081 lifecycle with fingerprint-deduped
> at-most-once semantics; SSOT-first outbound transition sync with
> D-052 classification; refunds via the canonical lifecycle),
> `local/src/integrations/notion_adapter.py` (injected-provider
> replication through the canonical Notion ingest path with
> backpressure and redaction), and `local/src/commerce/>  support_memory_bridge.py` (support agent semantic retrieval over
>  redacted knowledge vectors + injected SSOT order context,
>  deterministic template fallback, memory never order-authority);
>  24-test battery. **Analytics & strategy (2026-09-22):** Phase 17/18
>  facades compose the canonical D-087/D-088 read model with the
>  D-142 memory layer — `local/src/analytics/campaign_correlator.py`
>  (deterministic ROAS/funnel/attribution ratios over the canonical
>  correlator; winning-campaign summaries deep-redacted and persisted
>  through the budget-gated memory write path + portable WAL) and
>  `local/src/analytics/strategy_optimizer.py` (heuristic floor for
>  schedule/category/theme recommendations; fail-closed telemetry
>  circuit latching open on alert-pipeline failure; missing or
>  malformed telemetry is never reported healthy); 25-test battery.
>  **Alerting & learning loop closed (2026-09-22):** the Phase 18
>  telemetry circuit's alerts map onto the canonical D-089 boundary
>  (`telemetry_notification_bridge.py` — severity-tiered
>  missing/malformed=CRITICAL, breaches=HIGH; epoch-keyed D-090
>  dedup coalesces repeats while latched; transport failures surface
>  as structured reports, never silent delivery), and the persisted
>  `campaign-winners` memory session enters Phase 7/8 prompt
>  construction (`campaign_winner_context.py` — bounded, seq-desc
>  deterministic retrieval; D-127 gated; zero-blockage degradation);
>  20-test battery. **Dokploy infrastructure Stage B–H provisioning
>  artifacts (2026-09-22, plan §35 — readiness only, deployment owner-
>  gated under D-141/D-139):** `local/infra/dokploy/` stage contracts
>  (SSOT Postgres env template with D-125 WAL archiving parameters,
>  Redis AUTH/noeviction/AOF template, `deploy_orchestrator.sh`
>  fail-closed stage-by-stage shell skeleton with `--dry-run`) plus
>  `local/src/infra/infra_health_probe.py` (injected-connector health
>  probe over SSOT/broker/heartbeat/telemetry; deep-redacted
>  diagnostics; halts the deployment chain on any failure); 24-test
>  battery. **Phase 12 closed at
> foundation level (Order Management System, D-081–D-084 all
> owner-approved):** canonical order contract with line items bound
> to Product ID / Variant ID / SKU (D-017 discipline), lifecycle
> `PLACED → VALIDATED → FULFILLING → COMPLETED` with CANCELLED/
> REFUNDED terminals and `client_order_id` SHA-256 idempotency
> (D-081), provider-neutral inventory with atomic PostgreSQL
> row-lock reservation — oversell impossible by construction
> (D-082), payment-neutral boundary with fulfillment notifications
> riding the Phase 11 fan-out (D-083), and an immutable transition
> audit with TTL auto-cancel reconciliation for orphaned FULFILLING
> orders (D-084). Payment gateway and live store credentials remain
> owner-gated (D-045). Details and exact closure gates: `TODO.md`.
>
> **Phase 13 — Analytics, Reporting & Metrics Engine — CLOSED at
> foundation level (2026-09-17), D-085–D-088 all owner-approved.**
> CQRS read model over the D-027 store (projection writes ONLY to the
> `analytics` schema; transactional domains untouched, D-085),
> incremental `ingest_seq` cursor with exactly-once consumption and
> deterministic hourly/daily/monthly windows from each event's own
> `occurred_at` — no wall-clock anywhere (D-086), campaign attribution
> join between publication and OMS streams without any hard
> cross-domain dependency (D-087), and idempotent window-hash report
> generation with a PK-as-hash audit vault (D-088). Suite 28/28
> zero-skip (incl. live-PG E2E), battery 526/526, ladder 46/46; the
> live layer exposed and fixed a real snapshot-shape defect plus a
> CQRS write-orphan. Live store credentials remain owner-gated
> (D-045). Details and exact closure gates: `TODO.md`.
>
> **Phase 14 — Notification System & User Alerts — CLOSED at
> foundation level (2026-09-17), D-089–D-092 all owner-approved.**
> Universal NotificationEvent contract with strict local Class-B
> validation before queueing (D-089), exactly-once-per-channel
> delivery vault (SHA-256 dedup keys, PG PK-as-lock) with pure-
> function quiet-hours/frequency guards and independent per-channel
> fan-out (D-090), transactional outbox worker with deterministic
> exponential backoff and a HITL-materializing DLQ (D-091), and a
> fully durable delivery audit with terminal-sticky status tracking
> (D-092). Suite 26/26 zero-skip incl. live-PG E2E, battery 552/552,
> ladder 46/46; the suite exposed and fixed a DLQ read-shape defect,
> a retry-ladder stall, and a terminal-stickiness hole. No provider
> endpoints or credentials exist or are requested (D-045). Details
> and exact closure gates: `TODO.md`.
>
> **Phase 15 — Content Calendar & Scheduling Engine — CLOSED at
> foundation level (2026-09-17), D-093–D-096 all owner-approved.**
> Canonical ScheduledPost lifecycle SCHEDULED → DUE → DISPATCHED
> (+ CANCELLED / RESCHEDULED with full provenance) driven by the
> injectable clock — zero wall-clock reads (D-093); per-platform
> PK-as-lock slot reservations with a configurable gap where
> conflicting plans are recorded slot_conflict Class-B rejections
> and reschedule claims-new-before-supersede (D-094); a durable,
> ingest_seq-ordered due scanner bridging to the Phase 11
> FanOutEngine — the scheduler never publishes (D-095); and
> pre-DISPATCHED-only mutability with an append-only slot ledger and
> a calendar view rebuilt from durable events alone (D-096). Suite
> 24/24 zero-skip incl. live-PG E2E, battery 576/576, ladder 46/46.
> Details and exact closure gates: `TODO.md`.
>
> **Phase 16 — Content Versioning & Media Asset Management — CLOSED
> at foundation level (2026-09-17), D-097–D-100 all owner-approved.**
> Pure content-addressable assets (SHA-256 computed from bytes, one
> checksum = one asset, dedup by construction) with immutable
> append-only ContentVersion chains and durable version numbers
> (D-097); an AssetVault over PG unique constraints + JSON parity
> where corrupt/oversized/mime-mismatched registrations are Class-B
> rejections BEFORE any byte reaches storage (D-098); deterministic
> pure derivation keys with an idempotent PENDING_DERIVATION →
> PROCESSING → READY/FAILED variant state machine and no external
> transcoder call (D-099); and quarantine-with-cooldown lifecycle
> plus historical reconstruction from durable events alone (D-100).
> Suite 20/20 zero-skip incl. live-PG E2E (8-thread single-creator
> race), battery 596/596, ladder 46/46.
> Details and exact closure gates: `TODO.md`.
>
> **Phase 17 — AI Business Analyst & Decision Engine — CLOSED at
> foundation level (2026-09-17), D-101–D-104 all owner-approved.**
> Canonical BusinessInsight with deterministic SHA-256 evidence
> identity and the GENERATED → EVALUATED → DISPATCHED_TO_HITL /
> AUTO_ACCEPTED / DISMISSED (+ SUPERSEDED from any non-terminal
> state) lifecycle (D-101); an AnalystEngine with strict
> evaluation/application separation, evidence-only dedup audits and
> the analytics.business_insight PK as the atomic dedup (D-102);
> injected deterministic detectors over plain durable metric frames
> whose threshold breaches are recorded STRICTLY as D-027 insight
> events — no direct notifications, dispatch delegated through an
> injected seam to the Phase 14 contracts (D-103); and a
> structurally enforced HITL boundary where HIGH/CRITICAL severity
> or state-mutating payloads can never auto-accept, with the full
> decision ledger rebuildable from durable events alone (D-104).
> Suite 27/27 zero-skip incl. live-PG E2E, battery 623/623, ladder
> 46/46.
> Details and exact closure gates: `TODO.md`.
>
> **Phase 18 — HITL Approval Engine & Decision Ledger — CLOSED at
> foundation level (2026-09-17), D-105–D-108 all owner-approved.**
> Canonical HitlReviewTicket across four queues (INSIGHT_REVIEW /
> PUBLISH_GATE / ORDER_OVERRIDE / ASSET_FLAG) with the lifecycle
> PENDING_REVIEW → CLAIMED → APPROVED / REJECTED / MODIFIED /
> ESCALATED / EXPIRED — escalation a re-queuing loop with elevated
> roles, expiry decided ONLY by a deterministic sweep on an injected
> logical clock (D-105); PK-as-lock atomic claims where an 8-thread
> race yields exactly one winner, an append-only SHA-256 hash-chained
> decision ledger with tamper verification, and idempotent ingestion
> of Phase 17 DISPATCHED_TO_HITL insights (D-106/D-108); and
> idempotent resolution application through injected queue-type
> command dispatchers — a repeated approval signal produces zero
> duplicate side-effects, with zero cross-module imports (D-107).
> Suite 22/22 zero-skip incl. live-PG E2E, battery 645/645, ladder
> 46/46.
> Details and exact closure gates: `TODO.md`.
>
> **Phase 19 — Internal Tools, Operator Console & Admin Control
> Plane — CLOSED at foundation level (2026-09-17), D-109–D-112 all
> owner-approved.** A closed six-command operator grammar
> (PAUSE/RESUME_QUEUE, RETRY_DLQ_ITEM, FORCE_SUPERSEDE_INSIGHT,
> MANUAL_SLOT_OVERRIDE, REPLAY_EVENTS) with deterministic local-
> token RBAC (D-109); a ControlPlaneEngine over
> `admin.operator_actions` (PK-as-lock, exactly-once application,
> 8-thread race proven) and a global hash-chained
> `admin.control_audit` with verify_chain tamper detection (D-112);
> REPLAY strictly dry-run unless a single-use per-VALUE
> confirmation key burns before dispatch (D-110); a multi-domain
> state facade over injected reads (DLQ / HITL / insights / assets)
> with reader-error isolation; and durable queue control + DLQ
> retries with attempt budgets + circuit breakers (manual and
> threshold trips, deterministic logical-clock cool-downs,
> HALF_OPEN probes) emitting only D-027 events (D-111). Suite
> 24/24 zero-skip incl. live-PG E2E, battery 669/669, ladder
> 46/46.
> Details and exact closure gates: `TODO.md`.

> **Phase 20 — Security Hardening & Threat Model — CLOSED (2026-09-17),
> D-113–D-116 all owner-approved.** A canonical threat taxonomy and
> battery-backed control registry (every control names its test
> artifact, D-113); a system-wide `InputHardeningGate` (size/
> charset/control-char/confusable/NFC-canonicalization/JSON
> depth-width/duplicate-key, D-114) with ALL prior-phase validators
> re-audited — six unbounded surfaces hardened; chain-head
> attestation **v2** (position-weighted FULL-ROW fold over the
> Phase 18/19 hash chains — interior mutation, swap, truncation and
> append each detected; live-PG tamper proven with byte-exact
> restore) plus a durable `security.hardening_audit` vault and
> deterministic rate-limit/lockout counters on the logical clock
> (D-115); extended AST sweep + secret-entropy scan + bounds
> re-audit all CLEAN (D-116). Suite 33/33 zero-skip incl. 5 live-PG
> E2E, battery 702/702, ladder 46/46. Next: **Phase 21**.
> Details: `docs/phases/phase-20-security-hardening.md` §7, `TODO.md`.

> **Phase 21 — Testing & Quality Engineering — CLOSED (2026-09-18),
> D-117–D-120 all owner-approved.** Deterministic QA toolkit
> (tier taxonomy D-120, state-machine audit D-117, fault injectors
> D-118, seeded fuzzer D-119) in `local/canonical/qa_toolkit.py`;
> invariant battery over ALL five phase-17–20 edge matrices (closed
> by construction); chaos battery (handler/dispatcher exceptions,
> transient dispatch, mid-transaction PG aborts with clean-rollback
> + audit-truth + ledger-integrity invariants, 8-thread ledger and
> live slot-lock contention — exactly-one-winner each); 585-case
> deterministic fuzz over every D-114 entry point with frozen
> verdict fixtures. The regression net caught and fixed 3 shipped
> defects (DueScanner work-starvation on the accumulating durable
> store; a test race-key prefix collision against the never-deleted
> `slot_lock` ledger; D-114 entry-point lint pollution) — each
> pinned deterministically and mutation-checked. Tier census
> reconciles exactly: T1=629 · T2=46 · T3=42 live-PG · T4=7 →
> **battery 724/724 zero-skip, TWO consecutive green runs**;
> ladder 46/46; AST/entropy/bounds sweeps CLEAN. Next: **Phase 22**.
> Details: `docs/phases/phase-21-testing-quality.md` §6, `TODO.md`.

> **Phase 22 — Observability & Health Telemetry — CLOSED
> (2026-09-18), D-121–D-124 all owner-approved.** Canonical
> operational log ledger (`engine.log.v1`: deterministic
> trace/causal ids over causal inputs, JSONL + D-027-backed durable
> vault, D-114/D-124 zero-leak boundary — credential redaction, PII
> keys, marked truncation, Class-B taxonomy); deterministic metrics
> registry (monotone counters, fixed-bucket histograms, declared
> bounded cardinality, byte-identical exposition) with a
> loopback-only Prometheus text exporter in `local/services/`
> (bind hardcoded 127.0.0.1); composable health probes rendering
> the machine-readable `qa.health_report.v1` attestation with an
> operator CLI (live: pg PASS, ledger fold PASS, breakers honestly
> DEGRADED on durable residue). Suite 26/26 zero-skip incl. 5
> live-PG E2E; battery **750/750 zero-skip, two consecutive green
> runs**; ladder 46/46; AST (88 files) / entropy (98 files) /
> bounds (11/11) sweeps CLEAN. Next: **Phase 23**.
> Details: `docs/phases/phase-22-observability.md` §6, `TODO.md`.

> **Phase 23 — Resilience & Cost Optimization — CLOSED (2026-09-18),
> D-125–D-128 all owner-approved same-day.** Deterministic retention
> & compaction (D-125: state-based eligibility, verified-freeze
> JSONL archives with attestation folds, fail-closed teardown,
> hardening_audit manifest rows, `COMPACT_RETIREABLE` admin command,
> declared idempotent indexes + keyset reads — tamper evidence
> never weakened, chain attestation verified unchanged after
> compaction); shared resilience envelope (D-126: D-052-bound
> RetryPolicy with jitter-free logical backoff, BudgetedExecutor,
> psql transport concurrency ceiling with deterministic Class-A
> fast-fail, breaker hygiene); platform resource-budget envelopes
> (D-127: 5 resources × green/yellow, env-configurable,
> D-063-identical ≥80% warn / 100% pre-dispatch refusal, one
> consumption ledger with AI write-through); chaos × compaction ×
> quota battery (D-128: forgery detection, fail-closed compaction,
> pool saturation, quota exhaustion). Suite 20/20 zero-skip incl.
> 3 live-PG E2E; battery **770/770 zero-skip, two consecutive
> green runs**; ladder 46/46; AST (93 files) / entropy (103 files)
> sweeps CLEAN. In-batch catch: slot-lock boolean-parse defect
> (fixed, re-proven, pinned). Next: **Phase 24**.
> Details: `docs/phases/phase-23-resilience-cost.md` §6, `TODO.md`.

> **Phase 24 — Vendor Lock-in & Neutral Portability — CLOSED
> (2026-09-18), D-129–D-132 all owner-approved same-day.**
> Portability is now a tested property, not an assertion:
> ProviderContract conformance over the shipped provider set with
> D-127 token write-through proven to exact metering and 100% hard
> refusal (D-129); BackendPair parity harness — all four declared
> pairs (event store, slot locks, notification locks, media)
> mode=both with ZERO divergences incl. live PG, envelope
> divergence in JSON slot-lock `claim` caught and conformed
> (D-130); channel-adapter registry with deterministic hot-swap
> verdicts audited through the shipped D-121 LogLedger emitter and
> the D-131 channel-confinement AST rule joined to the D-116
> extended sweep (D-131); `test_phase24_portability.py` 26/26
> zero-skip incl. live-PG E2E (D-132). Battery **796/796 zero-skip,
> two consecutive green runs + census run, zero warnings**; ladder
> 46/46; census reconciles exactly (T1=694 · T2=44 · T3=51 · T4=7,
> 31 modules); entropy CLEAN (122 files); canonical AST gate green;
> stack 5/5 healthy. Next: **Phase 25**.
> Details: `docs/phases/phase-24-vendor-lockin.md` §6, `TODO.md`.

> **Phase 25 — Full System Test & E2E Failure/Recovery — CLOSED
> (2026-09-18), D-133–D-136 all owner-approved same-day.**
> The MASTER_PLAN headline flow (Instagram lead → conversation →
> product discovery → cart/order → payment → verification →
> inventory → shipping → notification → analytics) is now ONE
> deterministic execution unit: a pure ten-stage conductor with
> declared stage envelopes, zero schema mutation, and one unbroken
> D-121 trace (D-133); a fault ladder over the real engines —
> Class-A outage recovers by REPLAY, D-127 budget exhaustion
> refuses pre-dispatch, media faults fail closed, lock contention
> yields byte-untouched claims, payment failure CANCELS the order,
> RESTORES inventory, and queues the failure notice (D-134);
> stranded-lock sweeps, durable-only rebuilds, and exactly-once
> outbox replay on JSON AND live PG (D-135); the full-spectrum
> battery with offline-hermetic T4 + live-PG T3 classes (D-136).
> Suite 18/18 zero-skip incl. 3 live-PG E2E. Battery **814/814,
> two consecutive green runs + census run, zero warnings**; ladder
> 46/46; census reconciles exactly (T1=706 · T2=44 · T3=54 · T4=10,
> 32 modules); AST CLEAN (68 files) / entropy CLEAN (112 files);
> stack 5/5 healthy. Next: **Phase 26**.
> Details: `docs/phases/phase-25-full-system-test.md` §7, `TODO.md`.

> **Phase 26 — Launch (CLOSED 2026-09-19).** Nine-domain readiness
> control matrix, fail-closed deterministic Go/No-Go evaluator with
> commit+config-bound attestation, controlled activation state
> machine (preflight → dry-run → canary → observation → promotion;
> rollback reachable from every side-effect-capable state),
> one-time owner approval tokens, launch evidence pack (D-137–D-140).
> Suite 46/46 zero-skip (43 offline + 3 live-PG) ×3 green; battery
> **860/860 ×2 green, zero warnings**; ladder 46/46; census
> T1=710 · T2=46 · T3=56 · T4=13 = 860 (33 modules); sweeps CLEAN;
> stack 5/5 healthy. Result: **launch candidate established —
> NOT a launch**; live activation requires separate explicit
> one-time owner authorization. Next: **Phase 27**.
> Details: `docs/phases/phase-26-launch.md` §8, `TODO.md`.
>
> **Phase 26 extension — resilience drill operationalized
> (2026-09-19).** BAC-001 is now a first-class operator command
> (`local/scripts/resilience_drill.py`): six-stage lifecycle —
> scoped seed+fold → D-125 archive+verify → counted purge →
> rehydration → byte-equal verification → EV-BAC-001 certification —
> with CLI/JSON status output, run-scoped isolation, and fail-closed
> behavior on every fault path (drill failure ⇒ NEGATIVE evidence ⇒
> BAC-001 blocks ⇒ NO_GO). Drill evidence feeds the D-137 matrix via
> `canonical_matrix(drill_result=…)` → the D-138 bundle. Battery
> **870/870 ×2 green, zero warnings**; census (canonical D-120
> toolkit) T1=754 · T2=44 · T3=62 · T4=10 = 870 (34 modules);
> AST/entropy CLEAN; stack 5/5. Details: §9 of the phase doc.
>
> **Phase 26 extension — decision-ledger resilience (2026-09-19).**
> The disaster-proof boundary now includes the Phase 19 hash-chained
> human decision ledger: `compact()` refuses it for teardown (D-125
> governance — row removal breaks the chain permanently); the
> `decision_ledger_drill.py` operator command archives the FULL
> chain (verified-freeze), catastrophically destroys + reinserts it
> atomically, re-verifies tamper evidence (same head hash), and
> reconciles decided-vs-happened against the D-027 store. Suite-
> found defect fixed: `PgEventStore.get_record` dropped its explicit
> source (read-path twin of the Phase 9 finding). Battery
> **877/877 ×2 green, zero warnings**; census T1=758 · T2=44 ·
> T3=65 · T4=10 = 877 (35 modules). The Brain (human + AI decisions)
> is now disaster-proof alongside the transactional data.
>
> **Phase 26 DR closeout (2026-09-19) — the recovery loop is
> closed.** The decision-ledger archive now replicates OFF-HOST
> through the Phase 24 `MediaStoreContract` (re-downloaded and
> re-attested — host-level loss can no longer take chain and backup
> together; drill = 7 stages). D-138 makes a production GO require
> BOTH a fresh green transactional restore drill AND a fresh green
> decision-ledger consistency pass — every missing/failed path is
> fail-closed NO_GO, pinned by a five-path battery. The unified
> attestation command (`launch_attestation.py`) emits
> `qa.health_report.v1` + `qa.launch_attestation.v1` with a
> deterministic hash: live run **GO** — both DR legs RECOVERED,
> 533 decisions reconciled, sweeps CLEAN. Battery **891/891 ×2
> green, zero warnings**; census (D-120 toolkit) T1=769 · T2=44 ·
> T3=68 · T4=10 = 891 (36 modules); ladder 46/46; AST/entropy
> CLEAN. Launch candidate GO — live activation still owner-gated
> (D-139).
>
> **Post-baseline work package — “Dokploy Deployment Integration”
> (2026-09-20, ACTIVE; D-141 Approved — planning + Stages A–B only).**
> Optional, replaceable deployment-management layer for
> Staging/Production, anchored to the open Phase 4 G1 hosting gate
> (the D-058 deferral stands; nothing is reopened).
> `docs/deployment/dokploy-plan.md` + deployment/DR/exit runbooks —
> staged adoption A–H, per-stage owner authorizations, release
> governance (GitHub push ≠ production authorization; approvals
> stay in the Phase 19 chain + D-139 burn tokens; the append-only
> decision ledger keeps D-125 verified-freeze semantics — never
> tool-managed compaction), backups supplement D-125/drills
> (never replace), mandatory Stage-H exit drill preserves the
> Phase 24 lock-in-reduction goals. Facts sourced from official
> Dokploy documentation (reviewed 2026-09-20). **Stage A VERIFIED**
> — architecture & repository assessment committed (plan §20).
> **Stage B VERIFIED** — secret-free staging manifest
> (`local/infra/compose.staging.yml`: digest-pinned images incl. a
> documented quay.io source substitution for the media image,
> exposure remodel with WordPress as the only published surface,
> hosted restart policies, fail-closed `${VAR:?}` secret
> requirements battery-tested), environment contract 23+6,
> synthetic-data policy, volume backup/retention template
> (`docs/deployment/staging-volume-backup-policy.md`); structural
> suite 15/15 ×2 green, later extended to 25 ×2 with the Stage B
> amendment: explicit isolated network topology (data
> internal:true + frontend, wordpress-only), `.env.staging.example`
> env contract (30 variables, secrets placeholder-only), and the
> pre-deploy validator `local/scripts/validate_staging_compose.py`
> (VALID rc=0). **Stage C READY (2026-09-20, not executed):**
> provisioning runbook + read-only VPS readiness probe delivered and
> battery-attested (plan §22); **Stages D–H READY (plan §23):**
> health/E2E validation script, staging DR/backup drill runbook, and
> exit-drill runbook delivered and battery-attested. Execution
> remains gated by the §21.6/§17 per-item owner authorizations.
> **Nothing installed, provisioned, connected, or deployed.**
>
> **Post-baseline work item — “Portable multi-agent shared-memory
> layer (MemWal)” (2026-09-20, D-142 Approved, PLANNED).** Adopt
> `MystenLabs/MemWal` (Walrus Memory) as the external, encrypted,
> portable shared-memory layer for AI agents at live-AI-integration
> time — composing with the Phase 7–10 surfaces (`AiProvider`
> boundary, proposal lifecycle, observability) and the owner-stated
> future optimization workstreams — gated behind Dokploy
> infrastructure stabilization (D-141 stages C+). Boundaries:
> D-045 external-connectivity/credential gating, provider-neutral
> seam with a local deterministic parity backend (D-129/D-131,
> Phase 24 replaceability), memory writes never authority
> (D-026/D-027), zero-leak redaction (D-114/D-124). **Nothing
> installed, connected, or integrated.**
> **Post-baseline work package — "Launch hardening & cutover" (2026-09-24..25,
> D-143..D-153).** Security hardening of the publishing surface
> (D-141 plan §24), Stage C sizing & target validation, Stage D
> staging verification, cutover runbook, Stage F/G readiness (all
> D-141), Stage H + D-142 exit foundation, then the launch chain:
> Stage G acceptance closure with the immutable seal (D-152) and
> **Stage H executed — D-153**
> (commit `36066b6`): the fail-closed H-01..H-05 executor bound the
> seal, the fresh Stage F owner token, and the pre-cutover
> environment assertions into one activation with an immutable
> record. Stage H is EXECUTED; the activation is a TECHNICAL GO,
> not a production launch (D-139).
>
> **Post-baseline work package — "Dokploy Deployment Completion &
> Live Wiring" (2026-09-25..26, ACTIVE; D-154, commit `eba88a1`).**
> `dokploy.completion_attestation.v1` synthesized the full Stages
> B–H track (1606/1606 ×2 across 70 modules) and transitioned the
> program to Live Wiring. Six phases are now VERIFIED under the
> fail-closed attestation recursion (each phase gates on the
> previous attestation, canonical-bytes digest recompute matched
> against its D-112 rooting row):
> **Phase 5 — D-155** (`f2b6963`): PostgreSQL SSOT, Redis (PING
> 28.6 ms, noeviction, isolated namespace), n8n dispatcher with the
> D-027 idempotency drill — `phase5.live_wiring_attestation.v1`.
> **Phase 6 — D-156** (`50e5855`): live Notion contract layer, the
> four canonical databases schema-verified, non-destructive
> create/replay/read/archive probe — `phase6.live_wiring_attestation.v1`.
> **Phase 7 — D-157** (`2167f19`): verified runtime profile,
> deterministic `ModelRouter` routing under hard caps, the
> synthetic PM cycle over the real AI contracts ($0.00 mock
> tariff) — `phase7.live_wiring_attestation.v1`.
> **Phase 8 — D-158** (`8655c10`): Instagram Graph capability
> profile (scopes, token margin, GraphUsageTracker envelope), the
> container probe create→status→archive with NO publish ever —
> `phase8.live_wiring_attestation.v1`.
> **Phase 9 — D-159** (`f424595`): Telegram ingress sandbox (webhook
> shared-secret proven both directions, D-074 RatePacer, reply
> constructed never dispatched, zero outbound dispatch ever) —
> `phase9.live_wiring_attestation.v1`.
> **Phase 10 — D-160** (`d88325d`): Multi-channel Order
> Orchestration in STRICT SANDBOX/DRY-RUN — the synthetic order
> lifecycle through the real OMS stack (D-081 idempotency keys,
> D-082 reservations released, PLACED→VALIDATED→CANCELLED), the
> REAL D-083 fan-out boundary driven with durable receipts under
> publisher-less binds and an ephemeral D-079 lock, zero payment
> boundaries crossed — `phase10.live_wiring_attestation.v1`.
> Battery 1870/1870 ×2 consecutive green across 76 modules.
> **Phase 11 — D-161** (`d284dd9`): Payment Gateway & Settlement
> Verification in STRICT FAIL-CLOSED DRY-RUN — the sandbox gateway
> capability-capped to sandbox/dry_run/status_query (live_charge
> structurally unreachable in probe mode), deterministic
> settlement keys, D-027 settlement idempotency proven both
> directions, the OMS lifecycle through COMPLETED with the D-084
> receipt inside the COMPLETED transition ref (receipt-once
> proven), the settlement event through the REAL fan-out boundary
> under an ephemeral D-079 lock, zero real money movement —
> `phase11.payment_wiring_attestation.v1`.
> Battery 1912/1912 ×2 consecutive green across 77 modules.
> **Phase 12 — D-162** (`2218702`): Shipping & Orchestration Engine
> in STRICT FAIL-CLOSED DRY-RUN — the sandbox carrier capability-
> capped to sandbox/dry_run/tracking_query (live_ship structurally
> unreachable in probe mode, provider unselected per open decision
> 11), the D-154 slot-13 cross-walk pin (orchestration_engine =
> "Shipping"), address-free deterministic shipment keys,
> D-027 shipment idempotency proven both directions, the OMS
> lifecycle through COMPLETED with the D-084 receipt carrying the
> shipment id inside the COMPLETED transition ref (receipt-once
> proven), the tracking event through the REAL fan-out boundary
> under an ephemeral D-079 lock, zero carrier bookings —
> `phase12.shipping_wiring_attestation.v1`.
> Battery 1955/1955 ×2 consecutive green across 78 modules.
> **Phase 14 — D-164** (`f46d8b6`): Scheduling Engine (registry slot
> 15 "Marketing Automation") in STRICT DRY-RUN after the D-163
> slot-14 CRM-not-needed disposition — the REAL D-093/D-094/D-096
> calendar engine driven on the REAL D-027 store with clock-free
> contracts, deterministic idempotency keys, pure 15-minute slot
> buckets, durable SLOT_CONFLICT rejections, new-slots-first
> reschedule with superseded ledger rows, SCHEDULED→DUE→CANCELLED
> with terminal immutability, a drift-free calendar view rebuilt
> from durable events alone, the due-notification through the REAL
> fan-out boundary with publisher-less binds, and EPHEMERAL slot
> locks (zero durable claims) — the probe plans, it never dispatches
> — `phase14.scheduling_wiring_attestation.v1`.
> Battery 1999/1999 ×2 consecutive green across 79 modules.
> **Phase 15 — D-165** (`90e2eb1`): Analytics Engine (registry slot
> 16) in STRICT EPHEMERAL DRY-RUN — the REAL D-085/D-086 CQRS
> projection engine driven read-only over an injected synthetic
> stream with windowing from the recorded event instant (no wall
> clock), the D-087 classifier proven pure, count/revenue rollup
> math deterministic, incremental == full replay (zero drift), a
> malformed payload quarantined with the cursor held, the D-088
> window_hash report identity, and an EPHEMERAL cursor store behind
> a fail-closed entry gate — no warehouse, no external analytics
> platform, zero durable footprint —
> `phase15.analytics_wiring_attestation.v1`.
> Battery 2043/2043 ×2 consecutive green across 80 modules.
> **Phase 16 — D-166** (`2144df5`): Analyst Service (registry slot
> 17 "AI Business Analyst") in STRICT DRY-RUN — the REAL
> D-101/D-102/D-104 insight lifecycle driven over the REAL D-027
> store with an INJECTED PURE evaluator (no LLM SDK, no data lake,
> mock D-142-shaped fixtures), evidence-keyed dedup, the D-104 HITL
> boundary proven structural both ways, supersede with terminals
> exitless, the durable rationale rebuilt from D-027 events alone,
> invalid requests refused with zero durable rows, and an EPHEMERAL
> vault refused by class if non-ephemeral —
> `phase16.analyst_wiring_attestation.v1`.
> Battery 2087/2087 ×2 consecutive green across 81 modules.
> **Phase 17 — D-167** (`ccba01f`): Notification Engine
> (D-089–D-092; no dedicated registry slot — slot 18 stays HITL per
> the D-154 cross-walk, asserted not reassigned) in STRICT DRY-RUN —
> the REAL D-089/D-090/D-092 enqueue path driven over the REAL D-027
> store with the EPHEMERAL in-process claim backend and NO dispatch
> transport bound (zero email/SMS/push/webhook egress), the
> contact-metadata gate fail-closed (subject/phone_ref/endpoint_ref
> present-or-refuse), the D-090 dedup identity deterministic,
> quiet-hours/CRITICAL-bypass/frequency-cap policy pure, dispatch
> idempotency (a same-alert retry durably DUPLICATE_BLOCKED),
> late-transient terminal stickiness, the durable status view
> drift-free, the DLQ trigger proven at contract level, and an
> ephemeral lock backend refused by class if durable —
> `phase17.notification_wiring_attestation.v1`.
> Battery 2131/2131 ×2 consecutive green across 82 modules.
> **Phase 18 — D-168** (`1c5234b`): HITL Service (registry slot 18
> `canonical.ai_hitl_service` — THE FINAL REGISTRY IGNITION) in
> STRICT DRY-RUN — the REAL D-105/D-106/D-108 ledger engine driven
> over the REAL D-027 store with the EPHEMERAL in-process vault and
> NO reviewer-notification channel bound (zero human-surface
> egress), the analyst boundary edge (DISPATCHED_TO_HITL insights
> ingest INSIGHT_REVIEW idempotently), atomic claim discipline,
> human-only resolutions with durable payload overrides, the
> escalation loop with deterministic role elevation, the expiration
> sweep from an injected logical clock (EXPIRED sweep-only), 5
> malformed payloads refused with zero durable rows, and the D-108
> tamper-evident chains verified per ticket —
> `phase18.hitl_wiring_attestation.v1`.
> Battery 2175/2175 ×2 consecutive green across 83 modules. Registry
> slots 5–18 ALL dispositioned (slot 14 closed CRM-not-needed,
> D-163).
> **Program-level completion reconciliation — D-169** (`3cf630a`): the WHOLE
> Live Wiring track re-verified in one place — the REAL phase 5–18
> battery chain-builders re-ran the authentic chain D-154 → … →
> D-168 (14 digests recomputed byte-exactly, rooted in the D-112
> ledger, linkage unbroken, byte-stable with the governance
> record), the FULL-SUITE slot census reconciled against the LIVE
> D-154 cross-walk (12 census rows VERIFIED/WIRED, slot 14 SEALED
> per D-163, slot 18 LOCKED to `canonical.ai_hitl_service`), and
> the fail-closed invariants held end to end —
> `live_wiring.completion_reconciliation.v1`, verdict
> `PROGRAM_RECONCILED`, digest `c30d3047d28d6c69…`. Battery
> test_live_wiring_completion.py 50/50 ×2; full regression 2225/2225
> ×2 consecutive green across 84 modules. Post-closeout sync
> (`eaefa3b`): stage-e dirty-tree tests made deterministic on a
> committed tree; full regression re-run ×2 green at 2226/2226
> across 84 modules. THE LIVE WIRING PROGRAM
> (PHASES 5–18) IS COMPLETE — terminal for the track.
> **Every channel is verified, not opened**: production activation,
> live external credentials, and Iranian payment/shipping provider
> selection (open decisions 10/11) remain owner-gated
> (D-045/D-139, plan §17/§21).
>
> **Post-baseline work package — “Fashion E-Commerce & Social
> Publishing track” (2026-10-10, APPROVED & ACTIVE; D-172,
> owner-directed scope expansion).** The owner expanded scope to a
> full fashion/apparel commerce stack — storefront, merchant admin
> panel, fashion AI copywriting engine and multi-channel social
> automation — and adopted
> `docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md` as the
> **authoritative execution plan** for the **E-Commerce & Social
> Publishing** track (companion record
> `docs/decisions/D-172-fashion-ecommerce-roadmap.md`; ledger row
> 73). Six phases: P1 fashion catalog core schema (categories,
> products, product_variants, product_images, orders/order_items/
> customers in PostgreSQL, integer Toman), P2 mobile-first merchant
> admin (matrix variant generator, compressed multi-image upload,
> inline stock/price grid, order transitions + tracking code,
> packing slip, coupons), P3 customer storefront on Next.js Server
> Components (collections, faceted size/color/price filtering, PDP
> with per-color image switching and per-variant size disabling,
> size chart, slide-over cart, phone-OTP checkout), P4 fashion AI
> engine (Luxury/Casual/Trendy caption presets, Telegram text, SEO
> meta and web copy, hashtag/trend intelligence), P5 multi-channel
> social automation (Telegram album + inline buy button; Instagram
> Graph container pipeline with a scheduling queue), P6
> payment/SMS/production hardening (gateway adapter with idempotent
> callback verification, SMS adapter for OTP/order/tracking,
> staging readiness and cutover checklist). **Every future prompt on
> this track must cite the roadmap's Phase and Section** (drift
> control). **No execution authority:** nothing provisioned,
> installed, connected or deployed; zero live credentials exist or
> are requested (D-045); production activation stays owner-gated
> (D-139); the roadmap's own open sub-decisions (catalog SSOT vs
> D-003, Supabase vs the D-055 canonical database, Drizzle/Prisma
> vs the canonical data layer, provider selections, storefront
> media storage) were recorded as OPEN in D-172 — none resolved
> silently. The static `dashboard/` and the D-171 control plane are
> distinct surfaces and are unaffected.
>
> **RULED 2026-10-10 (D-172 §4 amendment — append-only; the paragraph
> above is left intact as the adoption-time record).** The owner ruled
> the three blocking sub-decisions: **G-1** — the roadmap's native
> PostgreSQL/Supabase schema is the **sole SSOT** for this track and
> **D-003** (WooCommerce = ecommerce SSOT) plus the legacy
> D-034–D-048 sync patterns are **SUPERSEDED for the track only**
> (the D-003 row carries a pointer; nothing is dismantled and every
> non-fashion surface is unchanged); **G-2** — one canonical
> PostgreSQL instance (D-055), Supabase as its hosting, never a second
> database, with D-053 promotion/parity binding and the track's tables
> in a dedicated `commerce` namespace; **G-3** — **Drizzle ORM** owns
> this track's schema and migrations (`schemaFilter: ['commerce']`),
> the engine schemas staying with `local/db/schema.sql`. **Phase 1
> (roadmap §1.1–§1.5) IMPLEMENTED:** the new `commerce/` package
> carries the Drizzle schema (categories, products, product_variants,
> product_images, customers, orders, order_items + enums and
> relations), strictly typed contracts, and a committed migration;
> it is deliberately separate from `control-plane/`, which is a
> read-only surface that must never own the SSOT (D-171 §2.1).
> Verified: typecheck 0, `drizzle-kit generate` → exactly the seven
> tables, `drizzle-kit check` 0, and a live DDL validation on
> PostgreSQL 16.15 (local-stack image) — 7 tables, 2 enums, 80
> constraints, 23 indexes, 10/10 refusal cases refused, cascades and
> SET NULL correct, throwaway container removed. **Phases 2–6 are NOT
> started**, G-4/G-5/G-6 remain open, nothing is deployed or connected,
> and production activation is still the sole owner-gated act (D-139).
>
> **STATUS AMENDMENT 2026-10-23 (append-only — the “Phases 2–6 are NOT
> started” sentence above was true on 2026-10-10 and is left intact as
> history, `PROJECT_RULES.md` §2.1).** Fashion Phases **1–5** of this track
> are now **COMPLETE and VERIFIED offline**: Phase 2 (merchant admin) and
> Phase 3 (storefront) closed 2026-10-12; the Phase 4 transition audit trail
> 2026-10-13; fashion Phase 4 §4.1 and §4.2 plus the provider gate
> 2026-10-20; fashion Phase 5 §5.1 (bundler + HITL, its named
> inline-keyboard gap closed 2026-10-22 at `bc6cd4a`) and §5.2 (peak-hours
> queue). **Fashion Phase 6 is NOT started** and stays owner-gated behind
> the payment (register row 10), shipping (register row 11) and SMS
> (register row 74) selections, plus owner review of the Phase 5 records.
> G-5 (media storage) and G-6 (channel-seam reuse) remain open; nothing is
> deployed, connected or credentialed (D-045/D-139). Full records:
> `DECISIONS.md` ledger row 73, D-172 §5.2–§5.9 and §6, the roadmap's
> Phase 2–5 completion and closure records, `TODO.md` §Forward previews,
> and §16 of this file.
>
> **Provider status update 2026-10-23 (append-only).** Two of the three
> selections named above are now CLOSED: **ZarinPal** is the SELECTED primary
> payment provider (decision-register row 10) and **Kavenegar** the SELECTED
> primary SMS provider (row 74), each behind the seam it already had — adapter
> pattern, provider swappable, no new or second dispatch path. **Only shipping
> (row 11) remains unselected** and stays mock-only with no carrier
> integration, so fashion Phase 6 §6.1/§6.2 are unblocked for BUILD while
> Phase 6 itself remains NOT started.
>
> **Local demo payment sandbox 2026-10-24 (append-only; adds no provider and
> moves no gate).** The fashion track now has an OFFLINE demo payment path,
> opt-in only: `PAYMENT_MODE=mock` (exact value) selects the mock adapter, which
> answers `AUTHORIZED` with a `MOCK-` reference and redirects to
> `/api/payments/mock/callback`. That route is `404` unless the same mode is on
> and the build is not `NODE_ENV=production` (production refuses the selection
> itself), and confirmation applies `PAID` through the SAME
> `applyPaymentCallback` the signed webhook and the ZarinPal return use — one
> transition service, one audit vocabulary, one idempotency boundary. A replay
> writes nothing; the confirmation SMS is only queued in the §6.2 outbox and the
> default `MockSmsChannel` sends nothing (D-045). No credential exists, nothing
> was connected and no sandbox round-trip was run, so roadmap §6.1 remains OPEN
> and production activation remains the sole owner-gated act (D-139).
>
> **Status amendment 2026-11-02 (append-only; the “Phase 6 NOT started”
> sentences above were true when recorded).** The fashion Phase 6 §6.1–§6.3
> **build artifacts are COMPLETE and verified** —
> `docs/deployment/phase-6-cutover-checklist.md` records 24 `[AUTO]` clauses
> passed and 9 `[BLOCKED]`, verdict **build/artifact GO · production activation
> NO-GO** — while **production activation remains NOT authorized** (D-139
> unchanged; G0 has since been accepted 2026-11-12, D-173). Separately, the **local-only** G-5 MinIO media
> backend is IMPLEMENTED and live-tested on loopback (commit `a2ce4c3`; D-172
> amendment 2026-11-02); the **production media provider is still unselected**.
> **G0 status at that date:** OPEN. **Superseded 2026-11-12:** G0 is now
> ACCEPTED / RESOLVED by direct owner sign-off (D-173); B1–B6 are unblocked for
> local/offline preparation. Production activation is still NOT authorized
> (D-139).
>

### Phase 0 --- Foundation

Business definition, technology choices, planning documents, Git
repository.

### Phase 1 --- Project Architecture

Create and validate README, architecture, data model, security,
decisions, TODO, and docs structure. Approve the initial SKU strategy.

### Phase 2 --- Product Data System

Product/variant model, SKU, taxonomy, media, validation, import/export,
Excel import preparation.

### Phase 3 --- WooCommerce Foundation

Hosting, WordPress, WooCommerce, Persian/RTL, domain, SSL, product
mapping, inventory, orders, customers.

### Phase 4 --- Infrastructure

VPS/hosting, backups, monitoring, DNS, SSL, environment separation,
deployment and recovery.

### Phase 5 --- n8n Foundation

Credentials, webhooks, workflow conventions, errors, retries,
idempotency, logging, environments.

### Phase 6 --- Notion Business OS

Dashboard, SOPs, knowledge base, content calendar, ideas, review queues,
reports.

### Phase 7 --- AI Runtime

Model routing, structured outputs, validation, cost control, provenance,
logging, approval gates.

### Phase 8 --- AI Product Manager

Extraction, descriptions, SEO drafts, categorization, attribute
suggestions, data-quality checks.

### Phase 9 --- Instagram

Official Meta integration where supported, lead capture, comments, DMs,
product retrieval, handoff, logging.

### Phase 10 --- AI Sales Agent

FAQ, product discovery, availability, variants, order lookup, sales
assistance, human escalation.

### Phase 11 --- Order Management

Order notifications, status synchronization, internal tasks, customer
notifications, exception handling.

### Phase 12 --- Payment

Research Iranian provider, implement initiation, callback, server-side
verification, idempotency, failed-payment handling, logging, human
approval.

### Phase 13 --- Shipping

Research Iranian provider, shipping calculation where supported,
shipment creation, tracking, status synchronization, notifications.

### Phase 14 --- CRM

Introduce a separate CRM only if WooCommerce + Notion + n8n are
insufficient.

### Phase 15 --- Marketing Automation

Content planning, content generation, campaigns, follow-up,
segmentation, re-engagement.

### Phase 16 --- Analytics

Revenue, orders, average order value, conversion, product performance,
inventory, marketing, customers, automation, AI cost.

### Phase 17 --- AI Business Analyst

Sales trends, product performance, inventory risk, customer patterns,
marketing effectiveness, bottlenecks, cost optimization.

### Phase 18 --- Human-in-the-Loop System

Approval queues, risk levels, escalation, audit trail, manual overrides,
recovery.

### Phase 19 --- Custom Internal Tools

Build only high-value custom tools such as product bulk editors,
data-quality dashboards, workflow monitors, AI review consoles, and
business command centers.

### Phase 20 --- Security Hardening

Credential audit, permission audit, webhook audit, dependency audit,
backup/recovery verification, access review, logging review.

### Phase 21 --- Testing

Normal, empty, missing, invalid, duplicate, API failure, timeout,
authentication failure, rate limit, partial failure, malformed AI
output, rejection, retry, and recovery cases.

### Phase 22 --- Observability

Structured logs, alerts, workflow monitoring, integration health checks,
AI usage monitoring, cost monitoring, audit events.

### Phase 23 --- Cost Control

Before adding a paid service, evaluate existing capabilities, open
source, self-hosting, n8n, Freebuff, total cost, maintenance, and
lock-in.

### Phase 24 --- Vendor Lock-in

Keep provider integrations replaceable where practical, using clear
provider boundaries.

### Phase 25 --- Full System Test

Test the end-to-end flow:

``` text
Instagram lead
-> conversation
-> product discovery
-> cart/order
-> payment
-> payment verification
-> inventory
-> shipping
-> notification
-> analytics
```

Test failures and recovery at every important step.

### Phase 26 --- Launch

Launch only after security, backups, payment, inventory, shipping,
monitoring, escalation, end-to-end, and recovery checks pass.

> Status: **closed (launch candidate `f6d0904`+; verdict machinery
> shipped, no activation performed)** — see the blockquote above and
> `docs/phases/phase-26-launch.md` §8. Recovery rehearsal
> operationalized as the `resilience_drill.py` operator command
> (phase doc §9); drill evidence feeds the launch matrix (D-137/D-138).

### Phase 27 --- Optimization

Continuously improve conversion, automation, AI quality, cost,
performance, reliability, and customer experience.

### Phase 28 --- Reusable Business Engine

Extract reusable product, customer, order, workflow, AI, analytics,
notification, admin, and provider-adapter components.

## 14. Definition of Done

A phase is complete only when:

-   Implementation exists
-   Relevant tests/checks pass
-   Failure cases are considered
-   Security is reviewed
-   Documentation is updated
-   Git history is understandable
-   Required human approval exists
-   No known critical issue is hidden
-   The next phase has a clear entry condition

## 15. Freebuff Work Protocol

For every meaningful task:

1.  Read `MASTER_PLAN.md`.
2.  Read `PROJECT_RULES.md`.
3.  Read relevant documentation.
4.  Identify current phase.
5.  Identify the smallest safe change.
6.  Explain the plan before major architectural changes.
7.  Implement only approved scope.
8.  Run tests/checks.
9.  Review changes.
10. Update documentation when behavior or architecture changes.
11. Update `TODO.md` when it exists.
12. Report changes, checks, issues, risks, and next step.

For database, ecommerce, authentication, payment, security,
infrastructure, data ownership, API strategy, vendor dependency, or
production changes: stop and request human approval before high-risk
implementation.

## 16. Current Status

Current phase: **Live Wiring program-level completion reconciliation
(registry closeout, D-169) --- COMPLETE --- THE LIVE WIRING PROGRAM
(PHASES 5–18) IS COMPLETE --- the engine is a verified Launch
Candidate with Stages A–H VERIFIED and Live Wiring registry slots
5--18 ALL dispositioned (5–13 and 15–18 VERIFIED/WIRED, 14 closed
CRM-not-needed, 18 TAKEN by the HITL ignition); production
activation remains owner-gated (D-139) --- owner sign-off on the
closeout record RECORDED (D-170, 2026-09-29); the track is
OFFICIALLY CLOSED and the verified Launch Candidate hands off to
Infrastructure Deployment & Staging orchestration (Dokploy Stage C
rollout — every step still owner-gated)**

**Active work package (recorded 2026-10-23).** The engine track above is
CLOSED and dormant: no engine phase is running, and production activation
remains owner-gated (D-139). The **active** track is the D-172 Fashion
E-Commerce & Social Publishing work package — fashion Phases 1–5 are COMPLETE
and VERIFIED offline, and **fashion Phase 6 (Payment, Notification &
Production Launch) is NOT started**. Its entry condition is an owner act, not
engineering: selection of the payment provider (decision-register row 10), the
shipping provider (row 11) and the SMS provider (row 74), plus owner review of
the fashion Phase 5 completion records. Read “CLOSED” in the headline above as
the ENGINE track only — it does not mean this project is finished or idle.

**Status amendment 2026-11-02 (append-only — the paragraph above was recorded
2026-10-23).** Fashion Phase 6 §6.1–§6.3 **build artifacts are now COMPLETE
and verified** (24 `[AUTO]` clauses passed, 9 `[BLOCKED]`; **build/artifact GO ·
production activation NO-GO**), so “NOT started” above describes the pre-build
state only. **G0 status at that date: OPEN.** **Superseded 2026-11-12:** the
owner's direct sign-off accepted G0 (D-173), so B1–B6 are unblocked for
local/offline preparation. Separately, the **local-only G-5
media backend** is implemented and live-tested on loopback (commit `a2ce4c3`)
and its **local flag is closed**; the **production media provider remains
OPEN**. Production activation is still NOT authorized (D-139).

**Reconciliation note 2026-11-11 (append-only; status evidence only).** The
actual active track is **fashion Phase 6**, not engine Phase 25/26: the engine
track is closed and dormant. Phase 6 build artifacts are complete, but the
governing gate is unresolved. `docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md`
records a **2026-11-03 G0 acceptance claim**, while this file, `TODO.md`,
`docs/README.md` and `docs/deployment/local-pilot-readiness.md` record **G0 as
UNVERIFIED / owner-gated because no owner-signed acceptance artifact has been
located**. That conflict is **pending an explicit owner decision**; it does not
authorize B1–B6, deployment, credentials or production activation. No engine
Phase 27 optimization work is approved or started. Latest recorded isolated
evidence (2026-11-11 remediation) is commerce 540/129 offline + 87/26 live,
control plane 119/21, Python 2,877/0 failed/102 skipped; not every suite was
rerun at every later commit. See `docs/audits/remediation-2026-11-11.md`.

**Owner resolution 2026-11-12 (append-only; supersedes the current-status reading
of the two paragraphs above).** Mohammad directly and explicitly reviewed and
approved the **G0** checkpoint. **G0 is ACCEPTED / RESOLVED** and recorded as
**D-173**. The acceptance is of the Phase 5 completion and closure records —
roadmap §5.1/§5.2 and the Phase 5 closure record, D-172 §5.9/§6, and the
evidence they cite — as **offline** records. **B1–B6 are unblocked for
local/offline preparation only.** The 2026-11-03 acceptance claim and the
2026-11-11 unverified finding remain as history; this later direct sign-off is
the governing acceptance and does not retroactively validate the earlier
artifact. Production deployment, credentials, real payment/SMS and live or paid
provider activation remain unauthorized without separate explicit owner
authorization (D-045 / D-139). The first safe B1 stabilization task is the
product-creation media reference gate recorded in the roadmap and
`docs/audits/remediation-2026-11-11.md`.

Completed (Phases 0--26 plus the post-baseline hardening, Dokploy
and Live Wiring programs; per-phase detail in §13 and the
`docs/phases/` specifications):

-   Business concept, architecture foundation, and planning documents
    (Phases 0--1)
-   Canonical governance: decision ledger D-001--D-172, authority
    tiers (D-050), local-first isolation (D-053), error taxonomy
    (D-052), provenance (D-026), idempotent event store (D-027)
-   Local stack: PostgreSQL canonical store, n8n foundation, mock
    Notion/Woo providers, offline dashboard (Phases 2--6)
-   AI runtime: provider-neutral router, strict output contracts,
    HITL proposal lifecycle, budget guardrails (Phases 7--8; D-062--D-068)
-   Channels: Instagram, Telegram, cross-platform fan-out (Phases 9--11)
-   Operations: order management, analytics, notifications, scheduling,
    versioning/media (Phases 12--16)
-   Intelligence & control: AI analyst, HITL approval engine, operator
    console, security hardening, QA engineering, observability,
    resilience/cost (Phases 17--23)
-   Portability: vendor-neutral provider/storage/channel contracts
    (Phase 24; D-129--D-132)
-   Full-system E2E ladder with fault injection and self-healing
    (Phase 25; D-133--D-136)
-   Launch readiness: D-137 control matrix, D-138 fail-closed Go/No-Go
    attestation, D-139 controlled activation protocol (owner-gated),
    D-140 evidence battery (Phase 26)
-   Launch hardening & cutover: D-143..D-153, ending with Stage G
    acceptance closure (D-152, immutable seal) and the EXECUTED
    Stage H cutover (D-153, commit `36066b6`) --- a technical GO
    activation record, not a production launch
-   Dokploy Deployment Integration: Stages A--H **VERIFIED and
    COMPLETED** (D-141 program; completion attestation
    `dokploy.completion_attestation.v1` under D-154, commit
    `eba88a1`)
-   Live Wiring registry slots 5--18 **ALL DISPOSITIONED** under the
    fail-closed attestation recursion: Phase 5 data/queue/
    orchestration wiring (D-155), Phase 6 Notion Business OS
    (D-156), Phase 7 AI Runtime + Product Manager (D-157), Phase 8
    Instagram Graph probe-only (D-158), Phase 9 Telegram ingress
    sandbox (D-159), Phase 10 Multi-channel Order Orchestration
    dry-run (D-160, commit `d88325d`), Phase 11 Payment Gateway &
    Settlement dry-run with the capability-capped sandbox gateway
    (D-161, commit `d284dd9`),    Phase 12 Shipping & Orchestration
    dry-run with the capability-capped sandbox carrier and the
    slot-13 cross-walk pin
    (D-162, commit `2218702`), registry slot
    14 dispositioned CRM-not-needed (D-163 — no CRM built or
    ignited; the existing `commerce.sync_orchestrator` facade
    stands), Phase 14 Scheduling Engine dry-run with ephemeral slot
    locks and the slot-15 cross-walk pin (D-164, commit `f46d8b6`),
    Phase    15 Analytics Engine ephemeral read-side dry-run with the
    slot-16 cross-walk pin (D-165, commit `90e2eb1`), Phase 16
    Analyst Service dry-run with the injected pure evaluator and the
    slot-17 cross-walk pin (D-166, commit `2144df5`), Phase 17
    Notification Engine dry-run with NO dispatch transport bound,
    the slot-18 registry fact asserted (NOT reassigned — the D-154
    binding to `canonical.ai_hitl_service` stands; D-167, commit
    `ccba01f`), Phase 18 HITL Service ignition TAKING slot 18
    exactly as the D-154 cross-walk binds it — the final registry
    ignition, ephemeral vault, no reviewer-notification channel,
    escalation loop and D-108 tamper-evident ledger proven (D-168,
    commit `1c5234b`); the program-level completion reconciliation
    re-verified the whole track (D-169, commit `3cf630a` — chain
    unbroken, census reconciled, invariants green); decision
    ledger current through D-169
-   Disaster recovery closeout: D-125 verified-freeze compaction,
    transactional + decision-ledger drills (EV-BAC-001), off-host
    archive replication via Phase 24 `MediaStoreContract`, two-leg
    D-138 launch-gate binding, unified `qa.launch_attestation.v1`
-   E-Commerce & Social Publishing track: the owner-approved fashion
    commerce roadmap ([`docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md`](docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md),
    **D-172**, approved 2026-10-10) is the **authoritative execution
    plan** for that track — six phases (fashion catalog core,
    merchant admin panel, customer storefront, fashion AI engine,
    multi-channel social automation, payment/SMS/production
    hardening) with its own schema, API contract set and UI/UX
    requirements. **Amended 2026-10-10 (append-only — the adoption-time
    text above is left intact):** the owner then ruled the blocking
    sub-decisions (G-1 the roadmap schema as sole SSOT, D-003
    superseded for this track; G-2 one canonical PostgreSQL instance
    with Supabase as hosting; G-3 Drizzle owning schema and
    migrations) and authorized immediate execution, so **Phase 1
    (roadmap §1.1–§1.5) is IMPLEMENTED and VERIFIED** in the new
    `commerce/` package — Drizzle schema, enums, relations, strictly
    typed contracts and a committed migration, verified by typecheck,
    `drizzle-kit generate`/`check` and a live DDL run on PostgreSQL
    16.15 (7 tables, 2 enums, 80 constraints, 23 indexes, 10/10
    refusals refused, cascades/SET NULL correct, throwaway container
    removed). **Amended 2026-10-12 (append-only — the sentence above was
    true when Phase 1 landed and is superseded for Phases 2 and 3; the
    full records are in D-172 §5.2/§5.3/§6 and the roadmap):**
    **Phase 2 (merchant admin panel, roadmap §2.1–§2.4) and Phase 3
    (customer storefront, roadmap §3.1–§3.4) are IMPLEMENTED, VERIFIED
    and — for Phase 3 — CLOSED.** Phase 2: the five panel routes on the
    D-171 §3 design system (matrix generator, image ingestion, inline
    stock/price grid, order transitions with confirmation and tracking
    code, coupons), with a live PostgreSQL pass (22/22) that fixed the
    read-model counts it exposed and with an executable client/server
    boundary gate. Phase 3: the server-rendered storefront (home rails,
    faceted catalog, PDP with the colour × size matrix and levels instead
    of quantities, persistent slide-over cart, checkout persisting
    `PENDING` through a server action) — verified offline, by `build`,
    and by a live PostgreSQL pass (41/41 pass twice) that found and fixed
    two REAL defects: a `for update of "commerce"."product_variants"`
    clause PostgreSQL refuses (42601), which failed EVERY checkout before
    it could write, and the total absence of stock consumption, which let
    the last piece be sold repeatedly. **The inventory reservation policy
    is RATIFIED**: an order consumes its stock atomically with its
    `PENDING` row; a cancellation returns exactly those quantities once;
    a redeemed coupon is not refunded. The Phase 3 close-out guards all
    three on every `npm test` (a hermetic eight-stage funnel suite ending
    at the real `placeOrderAction` fail-closed gate, plus the PDP's
    selection rules extracted into a pure tested module) and asserts
    MERCHANT INVENTORY RECONCILIATION through the panel's own rules, so a
    bought-out variant reads «ناموجود» on `/admin/inventory` immediately
    and a cancellation returns the grid to its pre-order state. Offline
    evidence on the final tree: `npm run verify` exit 0 (typecheck, lint 0
    problems, 176 tests / 46 suites), `npm run build` exit 0, live
    `smoke:db` 41/41 exit 0. **Further amended 2026-10-13 (append-only — the
    sentences above were true when written):** the **Phase 4 TRANSITION
    scope** is DELIVERED and VERIFIED — the order state machine now has an
    audit trail (`commerce.order_status_history`, migration `0002`: previous
    status, new status, a REQUIRED actor from a closed set, optional
    metadata, appended by the SAME transaction as the move, with
    `unique (order_id, to_status)` as the storage-level idempotency boundary)
    and the async callback ingress seam exists as `POST
    /api/webhooks/payment` (a three-line shim over a tested pipeline that
    refuses, in order: unconfigured seam 503, unsigned/forged HMAC 401, body
    over 64 KiB 413, unparseable or out-of-contract payload 400, no canonical
    connection 503, unknown order 404, lifecycle-illegal move 409, and
    answers a REPLAY `200 { duplicate: true }` writing nothing). That closes
    the "missing order-transition audit record" this paragraph listed as
    open. Evidence: `npm run verify` exit 0 (lint 0 problems, 194 tests / 51
    suites), `npm run build` exit 0 (twelve routes), live `smoke:db` 54/54
    exit 0 twice consecutively (including a hand-provoked real 23505 proving
    the status move rolls back when its audit row cannot be written), plus a
    refusal matrix over real HTTP against a running `next start`. **The
    Phase 4 AI engine itself and Phases 5–6 are NOT started**, G-4 (provider
    selections — payment 10, shipping 11, SMS, AI 9), G-5 (storefront
    media storage) and G-6 (channel
    reuse) remain open, as do the audit trail's absent panel surface, its
    possible enrolment in the engine's canonical provenance (an owner schema
    decision),
    OTP at checkout, image zoom/swipe gestures and device testing of the
    PDP; nothing is provisioned, installed,
    connected or deployed — no live credential exists or is requested
    (D-045/D-139).
    **Further amended 2026-10-20 (append-only — the sentences above were
    true when written):** **Phase 4 §4.1 (Fashion Copywriting Engine,
    roadmap §4.1 / AC-3) is IMPLEMENTED and VERIFIED offline**, so the
    clause “the Phase 4 AI engine itself … NOT started” is superseded for
    §4.1 only (§4.2 and Phases 5–6 remain not started).
    `local/canonical/fashion_copy.py` turns a structured brief
    (fabric_type, season, title, raw seller notes, optional product_id,
    tone preset) into the three §4.1 outputs — Instagram caption with
    Luxury/Casual/Trendy presets, Telegram announcement, SEO meta
    description and web copy — as ONE request per channel through the
    existing AI runtime (`ModelRouter` → `AiProvider`), never a direct
    provider call. The Instagram channel REUSES the approved
    `generate_caption` task and `caption_proposal.v1` contract (G-6: one
    dispatch path per channel; the tone preset is request-side input),
    while Telegram and SEO get two new strict, versioned contracts
    (`telegram_announcement.v1` — capped at the channel's own 4096 chars
    INCLUDING the CTA and hashtags (D-073) — and `seo_copy.v1` — meta
    50–160 chars, 1–15 keywords) registered with their routing keys and
    mirrored byte-for-byte into the frozen schema fixture. Divergence is
    Class B with nothing persisted: the ONE shared
    `check_hashtag_vocabulary` guard covers hashtags AND keywords, a new
    deterministic invented-facts check flags any price/link/discount token
    absent from the brief (quoting the seller's own price is allowed;
    AC-4/AC-5), and the composed Telegram text is length-checked before it
    could ever reach a publisher. Persist mode lands every output as
    `PROPOSED` through the M2 proposal lifecycle (event + provenance +
    HITL queue), repeats are idempotent on a deterministic request key
    (AC-3), dry-run is the default and side-effect free, and the module
    exposes no publication surface at all (AST-asserted: no network
    import, no credential access, no publish/approve verb). Evidence:
    `python3 -m unittest local.tests.test_phase4_fashion_copy` → 48 tests
    OK; targeted `test_phase7_ai_runtime_m1..m4`, `m4_stdlib` and
    `test_phase8_ai_observability` OK; full sweep → 2487 tests, 3
    failures, all three the known live-PostgreSQL-dependent tests that
    fail identically on the untouched HEAD (proved by stashing this
    change). **Still open and NOT implied:** §4.2 trend/hashtag
    intelligence, a merchant-panel/storefront caller, and any live model
    path — the AI provider (G-4 / decision 9) is unselected, so nothing
    live was called; no deployment, provisioning, connection, credential
    or push.
    **Further amended 2026-10-20 (append-only — the sentences above were
    true when written):** **Phase 4 §4.2 (Trend & Hashtag Intelligence,
    roadmap §4.2) is IMPLEMENTED and VERIFIED offline**, so the clause
    “§4.2 … NOT started” is superseded for §4.2 only (the AI provider
    gate and Phases 5–6 remain open).
    `local/canonical/fashion_trends.py` turns a structured `TrendBrief`
    (garment category, season, optional fabric and raw notes, optional
    product id) into ONE strict `trend_hashtag_set.v1` proposal of 5–30
    tags on the new `fashion_trend_hashtags` routing key (mock),
    rendered from `fashion_trend_hashtags@v1.0.0`. §4.2's “based on
    garment category and season” is CHECKED rather than hoped for: the
    tags are partitioned into category / season / niche groups that must
    be disjoint and share one union with the published list, and the
    category and season groups must contain the merchant's OWN category
    and season after deterministic normalisation (equality, not
    substring). Every tag passes the ONE shared
    `check_hashtag_vocabulary` (extended with an exact-match `allow` for
    the merchant's own stated facts — the fabric «کرپ» is not a
    misspelling of the colour «کرم»), and the reused invented-facts
    guard still refuses a price, link or discount the brief never
    stated (AC-4/AC-5). Tags are stored unhashed and may carry neither
    whitespace nor an inner `#`; divergence is Class B with nothing
    persisted. Persist mode lands a `PROPOSED` item through the M2
    lifecycle, repeats are idempotent, `generate_batch` covers one brief
    per category/season on the shared budget-disciplined batch, dry-run
    is the default and side-effect free, and the module exposes no
    publication surface (AST-asserted). Evidence: `python3 -m unittest
    local.tests.test_phase4_fashion_trends` → 52 tests OK; targeted §4.1
    + phase7 `m1..m4`/`m4_stdlib` + phase8 observability → 190 tests OK;
    full sweep → 2539 tests with the same three known live-PostgreSQL
    failures as HEAD. **Still open and NOT implied:** any
    merchant-panel/storefront caller, publishing (Phase 5), and any live
    model path — the AI provider (G-4 / decision 9) is unselected, so
    nothing live was called; no deployment, provisioning, connection,
    credential or push.
    **Further amended 2026-10-20 (append-only — the sentences above were
    true when written):** the Phase 4 **provider gate** (the open TODO
    item; this roadmap has no §4.3 — its only Phase 4 sections are §4.1
    and §4.2, and D-172 §4.3 is the G-3 schema ruling) is **IMPLEMENTED
    and VERIFIED offline**, and it **grants nothing**: no provider was
    selected, named, constructed or contacted, and decision 9 / G-4 stays
    OPEN. `local/canonical/ai_provider_gate.py` makes one fail-closed
    decision per fashion task: a provider must be DECLARED and REGISTERED,
    the routed schema must be a registered contract, `mock` is the only
    ungated class, and a `live` class additionally needs a recorded
    `OwnerDecision` covering BOTH the task and the provider (unexpired,
    with a reference and an approver), an injected credential-PRESENCE
    predicate for a declared variable name (the gate never reads the
    process environment and never receives a value), a positive declared
    budget, and a non-production environment (live AI is
    production-blocked, D-045). An env flag is configuration, not consent:
    the D-066 construction gate is necessary for an adapter to exist and
    explicitly not sufficient to serve a task. Budget and rate are the
    router's own numbers through four new read-only views
    (`TokenBucket.available()`, `ModelRouter.budget_state()`,
    `rate_limit_available`, `rate_limit_capacity`) — enforcement stays in
    `_guardrails` (D-063), `preflight()` dispatches nothing and consumes
    no token, and every refusal is a stable code (`RATE_LIMITED` Class A,
    the rest Class B). Wiring is additive: `guarded_router()` returns a new
    router restricted to approved tasks and `wire_fashion_engines()` binds
    the §4.1/§4.2 engines unchanged, with strict wiring refusing a partial
    surface. Evidence: 57 gate tests OK; targeted 298 tests OK (15
    pre-existing live-DB skips); full sweep 2596 tests with the same three
    known live-PostgreSQL failures as HEAD. **Still open and NOT implied:**
    provider selection and any live path (decision 9 / G-4), Phase 5
    publishing, and any merchant/storefront caller; no deployment,
    provisioning, credential, network call or push.
    **Further amended 2026-10-22 (append-only — the sentences above were
    true when written):** **Phase 5 (roadmap §5.1–§5.2, multi-channel
    social automation) is COMPLETE and VERIFIED offline**, so the clauses
    “publishing (Phase 5)” and “Phase 5 publishing” above are superseded
    (full records: D-172 §5.7/§5.8/§5.9 and §6, the roadmap's Phase 5
    §5.1/§5.2 completion records plus its closure record, and TODO
    §Forward previews; commit `bc6cd4a`). §5.1's post assembly and HITL
    pipeline (`local/canonical/fashion_social_bundler.py`) compose ONE
    `social_bundle_proposal.v1` from both Phase 4 engines plus the
    merchant's own media list, and the last named gap — “inline keyboard
    with direct purchase link” — is **CLOSED**: `telegram_contracts` now
    carries a first-class, strictly validated `inline_keyboard` (URL-only
    rows, 8 rows / 3 per row / 8 buttons / 64-char label / 2048-char URL;
    `callback_data`, `web_app` and `login_url` are not representable), URL
    hygiene fails closed before any dispatch (absolute public `http(s)`
    domain only — no userinfo, IP literal, `localhost` or single-label
    host, no control characters or interior whitespace, no bot-token
    material, no credential-shaped query parameter), and the bundler pins
    every button to the merchant's own `purchase_url` while KEEPING the
    caption CTA line as the fallback. Backwards compatibility holds at both
    seams: the D-074 idempotency key extends with a keyboard digest only
    when a keyboard exists (pre-keyboard payloads keep their exact
    historical key), and an empty keyboard passes no adapter argument;
    because `sendMediaGroup` takes no keyboard, an album is followed by
    exactly ONE `sendMessage` carrying the first button's own label. §5.2's
    peak-hours queue (`local/canonical/instagram_publish_queue.py`) adds
    WHEN an accepted post goes out on the REAL scheduling engine and the
    durable Instagram outbox, and RE-CHECKS the same shared acceptance gate
    at release time, so a stale acceptance cannot publish. Nothing
    auto-publishes: the keyboard lives inside the artifact and its
    `payload_hash`, and therefore inside the M2 human acceptance. Evidence:
    `test_phase5_telegram_keyboard` → 23 tests OK; targeted §5.1/§5.2 +
    `test_phase10_telegram` → 240 tests OK (2 pre-existing env skips);
    `test_phase20_security` → 38 OK (5 skips); `compileall` exit 0;
    `full_security_sweep` → `clean: true` (AST 189 files / 0 findings;
    entropy 0 flagged; channel isolation 0 findings); full sweep → 2752
    tests with the same three known live-PostgreSQL failures as untouched
    HEAD. **Still open and NOT implied:** no live Telegram or Instagram
    call, token or credential exists or is requested (D-045); the §5.1
    webhook trigger remains the existing n8n/direct-publisher seam;
    **Phase 6 is NOT started** and stays owner-gated behind the payment
    (open decision 10), shipping (open decision 11) and SMS provider
    selections, together with owner review of the Phase 5 completion
    records; G-4, G-5 and G-6 remain open; nothing deployed or provisioned
    (D-139).
    **Status amendment 2026-11-02:** the “Phase 6 is NOT started” sentence
    above was true when written; the §6.1–§6.3 build artifacts are now complete
    and verified (build GO / activation NO-GO), and the local-only G-5 media
    backend is implemented and loopback-tested (`a2ce4c3`) and its local flag is
    closed. Production activation and the production media provider remain
    open; **G0 status at that date: OPEN** (superseded 2026-11-12 — G0 is now
    ACCEPTED / RESOLVED by direct owner sign-off, D-173, and B1–B6 are unblocked
    for local/offline preparation).
    **Provider status update (2026-10-23):** two of the three selections named
    here are CLOSED — payment = **ZarinPal** (register row 10) and SMS =
    **Kavenegar** (row 74), both behind their existing seams (adapter pattern,
    provider swappable, no new dispatch path). Only shipping (row 11) remains
    unselected and mock-only; fashion Phase 6 §6.1/§6.2 are unblocked for
    build while Phase 6 itself remains not started (superseded 2026-11-02 —
    see the status amendment above).
-   Graph remediation track (Phases 1--5, **CLOSED 2026-10-14**): the
    graph-tooling audit returned **zero real defects**. Phase 1 (baseline
    drift): HEAD `913531a` byte-identical to the audit anchor, zero tracked
    drift, the sole untracked entry `graphify-out/`. Phase 2 (test runtime
    leakage / cross-coupling): **INFERRED false positive** --- 73 tests,
    `OK (skipped=7)`, byte-identical in forward and reverse order, no test
    file modified. Phase 3 (duplicate-named modules): `core.py` x7,
    `design_system.py` x3, `validate_data.py` x3 all originate inside the
    immutable vendored pack `.claude/skills/ui-ux-pro-max/**` with **zero**
    project importers, so the tree is untouched. Phase 4 (God nodes):
    `EventStore` (162 edges) and `PgEventStore` (106 edges) are legitimate
    **one-way Event-Sourcing hubs**, not violations --- allowlisted rather
    than suppressed. Phase 5 codified the findings as rules **R-1--R-7** in
    [`docs/standards/graph-hygiene-and-exclusions.md`](docs/standards/graph-hygiene-and-exclusions.md),
    enforced by `.graphifyignore` with `graphify-out/` also excluded in
    `.gitignore` so the working tree reports clean between runs. The track
    changed **no** runtime logic, **no** canonical contract and **no** test
    assertion; the vendored tree was neither deleted nor symlinked; no live
    database was touched; nothing was deployed. Standing owner gates
    (D-139/D-045) are unaffected --- repository hygiene is **not**
    deployment authorization, and per §11 a GitHub push is never production
    authorization.


Verified state at the D-169 reconciliation boundary:
full battery **2225/2225 ×2 consecutive green across 84 modules**,
zero skipped; post-closeout sync (`eaefa3b`): full regression re-run
×2 green at **2226/2226 across 84 modules** on the committed tree;
the D-169 reconciliation re-ran the authentic upstream
attestation chain (D-154 → … → D-168) — every digest recomputed
byte-exactly, matched its D-112 rooting, linkage unbroken and
byte-stable with the governance record; engine-local stack 5/5
healthy; attestation chain unrevoked (`dokploy.completion_attestation.v1`
→ `phase5` … → `phase12.shipping_wiring_attestation.v1` →
`phase14.scheduling_wiring_attestation.v1` →
`phase15.analytics_wiring_attestation.v1` →
`phase16.analyst_wiring_attestation.v1` →
`phase17.notification_wiring_attestation.v1` →
`phase18.hitl_wiring_attestation.v1` →
`live_wiring.completion_reconciliation.v1`). Every channel is
verified, NOT opened: zero public publishing, zero outbound Telegram
dispatch, zero real money movement ever (the settlement gateway
holds no live-charge capability), zero carrier bookings ever (the
shipping carrier holds no live-ship capability and the provider is
unselected), zero scheduled-post dispatches ever (the scheduling
probe plans and never dispatches), zero analytics egress ever (the
projection loop is read-only, in-process and ephemeral),zero LLM/AI-provider contact in the analyst probe (the evaluator is
injected and pure; insights stop at DISPATCHED_TO_HITL, ingested by
the D-168 HITL service — ignited, not opened), zero email/SMS/push/webhook egress ever in the
notification probe (no channel adapter is bound; alerts stop at
durable QUEUED/receipted states), zero human-notification or
reviewer-signal egress ever in the HITL probe (no dashboard or
notification emitter is bound; decisions stop at durable tickets and
the tamper-evident ledger).

Next milestone: **owner-authorized controlled activation**
(D-139 preflight → dry run → canary → observation → promotion) ---
a separate, explicit, one-time owner decision; a technical GO is
necessary but NOT sufficient. The Live Wiring program itself is
CLOSED (D-169 reconciliation: the chain unbroken, the all-slot
census reconciled, the fail-closed invariants green — no further
wiring phases exist). Provider selection for Iranian payment (open
decision 10) and shipping (open decision 11) remains open and is
required before payment-capture and shipping-purchase go-live;
owner review of the Phase 14–18 completion records (D-164–D-168)
closes those phases. The owner has SIGNED OFF on the D-169 closeout
record (D-170, 2026-09-29) — the Live Wiring track is OFFICIALLY
CLOSED; the Launch Candidate hands off to Infrastructure Deployment
& Staging orchestration (Dokploy Stage C rollout and beyond — every
step still owner-gated;
`docs/deployment/launch-candidate-handoff.md`).

Standing invariants (reaffirmed): fail-closed posture on every
ignition path; local-first sandbox isolation (D-053); all
production switches owner-gated (D-139/D-045); payment and shipping
live providers UNSELECTED; release governance holds --- GitHub push
is never production authorization.
6.  Create DECISIONS.md.
7.  Create TODO.md.
8.  Create docs/.
9.  Review SKU strategy.
10. Commit the foundation.

Do not build production WooCommerce, n8n, payment, shipping, or
Instagram integrations before the architecture foundation is approved.

## 17. Final Principle

The engine must be simple, modular, automated, secure, affordable,
observable, recoverable, AI-first, API-first, scalable, portable,
maintainable, testable, and replaceable.

When two approaches are valid, prefer the simpler, safer, cheaper, more
portable, more testable, more recoverable, and less vendor-dependent
approach.



**D-197 Phase 4 — the workspace is the sole approval surface; legacy panel
removed; controlled mock dispatch rehearsal (2026-12-22).** The legacy
`SocialPublishPanel` and its panel-only actions, helpers and tests were removed
from the commerce app; drafts, previews, approval, scheduling and history live
only in `/admin/social` and `/admin/social/[id]`. A one-shot controlled
rehearsal then ran through the normal path (runner → token-gated dispatch
endpoint → worker → canonical ledger → mock adapter): one Instagram job completed
with `delivery_mode=mock` and a mock receipt, the preserved pending Telegram job
was unchanged, and no live channel or external API was contacted. No scheduler
was left running and the throwaway token was removed from the server environment.
The preserved job `f80e8dd5-3845-4b8b-8089-8755c98e5bd4` remains intentionally
`PENDING` (2026-12-23 09:00 UTC = 12:30 Tehran) pending an explicit operator
decision; it is not evidence of successful live publishing, and dispatch after
09:15 UTC would exceed the 15-minute `SLOT_GRACE`.



**D-200 — Telegram live canary proven; manual publishing is the operating mode
(2026-12-22).** Under an owner authorization of exactly three posts, real
Telegram publishing completed through the full application path at 17:12, 17:17
and 17:22 Tehran on 2026-12-22 (jobs `8490c8c0…`, `38586e39…`, `06687386…`,
`delivery_mode='live'`, Telegram message_ids 8, 9, 10). Instagram stayed
disabled. The kill-switch restored the normal server with both live flags false,
removed the throwaway token, and confirmed tokenless dispatch returns 503
`SOCIAL_DISPATCH_NOT_CONFIGURED`. The pre-canary job
`f80e8dd5-3845-4b8b-8089-8755c98e5bd4` stays intentionally `PENDING` at
2026-12-23 12:30 Tehran and must not be dispatched. Manual, one-shot,
owner-approved publishing remains the only supported mode; the runbook is
`docs/runbooks/social-telegram-manual-publishing.md`. A persistent scheduler is
designed on paper only and is NOT implemented or enabled.



**D-201 — real-product pilot catalog (DRAFT) and preserved Dec 23 job cleanup
(2026-12-22).** Six real-photo women's manteau products were created in `DRAFT`
through the normal catalog services (category `manto`); every primary image is a
real Wikimedia Commons photograph (Museum Rotterdam, CC BY-SA 3.0), downloaded,
not AI-generated or hotlinked, and stored in gitignored local media storage.
The existing product `7f84624a-bf7c-445c-80cb-24af597ff420` was corrected to
title «مانتو کتان» with a factual description; price/stock/variants/slug/media
and the consumed Telegram draft revision 7 are unchanged. No social draft or
post was created for the new products. The preserved job
`f80e8dd5-3845-4b8b-8089-8755c98e5bd4` was pre-verified and cancelled once through
the guarded cancel service (`CANCELLED`, attempts 0, delivery_mode null, no
ledger message); the three canary jobs remain `COMPLETED` live with message_ids
8, 9, 10. Both live flags stayed false, no scheduler ran, tokenless dispatch
returned 503. Details: `DECISIONS.md` D-201, runbook §G–H.

**D-205 — seller panel plan: separate mobile-first `/seller/**` web app
(2026-12-23, documentation only).** The owner adopted
`docs/roadmap/SELLER_PANEL_PLAN.md` as the plan for a multi-seller panel
inside the same commerce project, database (`commerce_smoke`) and deployment.
The seller panel is a completely separate route set `/seller/**` (route group
e.g. `(seller)`) with its own layout, login (`/seller/login`, mobile number +
SMS OTP, or password in Phase 1 if OTP needs a provider), session cookie
(different name and expiry from the admin cookie) and `SELLER` role guard;
admin sessions must not enter `/seller/**` and seller sessions must never
access `/admin/**`. The owner (`SUPER_ADMIN`) creates/approves seller accounts
in `/admin/sellers` (no self-signup in Phase 1); one seller = one shop; every
product/order/payout belongs to exactly one seller via `seller_id`, and
`seller_id = NULL` keeps the store's own products (the 7 PUBLISHED products
untouched). Phases 0–7 are planned in `TODO.md` and the plan document:
role infrastructure, dashboard/profile, products with admin approval, seller
orders, social publishing from the seller panel (requests into the existing
`/admin/social` approval queue, D-197/D-203 — no parallel publishing path),
finance/settlement, PWA/notifications, monthly subscription. Documentation
only: no code, migration, schema change, deploy or credential; both live flags
remain false, no scheduler is running, and no post is authorized.

**D-205 status update (2026-12-23 — Phases 0–2 implemented; Phase 3 scope
recorded, docs only).** This supersedes the "documentation only" status
sentence of the paragraph above, for Phases 0–2 and the Phase 3 scope only;
the plan, the owner-confirmed requirements and the boundaries above are
unchanged. Phases 0–2 are DONE and committed (`3be3441`, `843fc7d`,
`3630529`; migrations `0021`, `0022`, `0023`; `/seller` dashboard,
profile/settings, products and `/admin/approvals`; both live flags still
false, no deploy, no credential). **Phase 3 (seller orders) scope is
RECORDED in `DECISIONS.md` D-205 Phase 3 amendment — documentation only;
implementation NOT started.** It records: seller order status is per order
item (`NEW → PREPARING → SHIPPED`, never changing the shared order status);
own items only; seller tracking-code editing deferred (OD-P3-2); seller
new-order SMS MOCK-only with its trigger, recipient and seller-scoped key
defined (OD-P3-3 for the kind id and Persian body); OTP deferred from
Phase 2 and OUT of Phase 3 (OD-P3-4); per-item Persian labels open
(OD-P3-1). Phases 4–7 remain NOT started. No code, schema, migration, test
or runtime change was made by the Phase 3 scope record.


**D-205 Phase 3 unblocked scope implemented (2026-12-23).** This supersedes
the "Phase 3 ... implementation NOT started" sentence of the paragraph above,
for the UNBLOCKED Phase 3 scope only; the plan, the owner-confirmed
requirements, the Phase 3 recorded scope and OD-P3-1..4 are unchanged and
still open. Implemented: migration `0024_seller_phase3_item_status.sql`
(the closed `order_item_seller_status` enum and `order_items.seller_status`
NOT NULL DEFAULT `'NEW'`, additive, applied to the harness without a reset);
`/seller/orders` and `/seller/orders/[id]` (own-line orders and own items
only, ownership in SQL; another seller's, store-owned or unknown order
404s); per-item status updates `NEW → PREPARING → SHIPPED` (one-way, adjacent
step only; the write touches ONLY the line's status — no order status,
history, tracking code or stock); the bottom-nav «سفارش‌ها» is now a real
link. Because OD-P3-1 is still open, the pages show the approved canonical
code (`NEW` / `PREPARING` / `SHIPPED`) — no Persian state label was
invented. Still blocked: seller tracking-code editing (OD-P3-2, deferred),
seller new-order SMS (OD-P3-3, MOCK-only, unbuilt), per-item Persian labels
(OD-P3-1), OTP (OD-P3-4, out of Phase 3). Phases 4–7 remain NOT started;
no deploy, credential, live provider call, scheduler or social post; both
live flags remain false. Details: `DECISIONS.md` D-205 Phase 3
implementation amendment.



**D-205 Phase 4 implemented and verified (2026-12-24).** This supersedes
the "Phases 4–7 remain NOT started" sentence of the paragraph above for
Phase 4 only; the plan, the owner-confirmed requirements and the Phase 3
records are unchanged. Implemented: migration
`0025_seller_social_requests.sql` (closed `seller_social_request_status`
enum and `seller_social_requests` review-item table, Telegram channel check,
review/rejection-reason consistency checks, one-PENDING partial unique
index, additive); `/seller/social` (own eligible PUBLISHED products with
images, one Telegram request per product, derived read-only states, no
seller withdrawal, no channel picker, exact OD-P4-1 labels); dashboard and
PUBLISHED-with-image product-detail entry points (OD-P4-5); and a top
PENDING seller-requests queue in the existing `/admin/social` workspace with
approve/reject + 1–1000 character reason, safe preview and existing-draft
indication. Approval follows OD-P4-2 exactly: it re-checks the seller/
product guards, creates or reuses ONLY the TELEGRAM `social_drafts` row
(marks the request APPROVED with reviewer/time) and writes NO
`social_publish_jobs` row — no staging, ledger approval, scheduling,
dispatch or provider call; the existing `/admin/social` draft flow remains
the sole publisher path. Duplicate PENDING or in-progress APPROVED
(PREPARING/READY/SCHEDULED) requests block a new seller request (OD-P4-3);
no seller withdrawal in Phase 4 (OD-P4-4); Telegram only. Verified: focused
Phase 4 suites 146/146, full `npm test` 1418/1418, live isolated PostgreSQL
Phase 4 7/7, browser/E2E submit → reject → approve on an isolated fixture
and 360px checks for both pages; no Phase 4 defect found in final
verification. Phases 5–7 (finance/payouts, PWA/notifications, subscription)
remain NOT started; no deploy, credential, scheduler, social post, publish,
schedule or dispatch; both live flags remain false. Details:
`DECISIONS.md` D-205 Phase 4 amendment.
