# TODO

Living task list for the AI-First Online Business Engine.

> **Current execution status (owner resolution 2026-11-12).** The engine track is
> **closed through Phase 26** and dormant; no engine Phase 27 work is approved.
> The active D-172 fashion track has **Phase 6 build artifacts complete**, and
> **G0 is ACCEPTED / RESOLVED** by Mohammad's direct owner sign-off (**D-173**).
> **B1–B6 are unblocked for local/offline preparation only.** Production
> deployment, credentials, real payment/SMS and live or paid provider activation
> remain unauthorized without separate explicit owner authorization (D-045 /
> D-139). The earlier 2026-11-03 acceptance claim and the 2026-11-11 unverified
> finding are retained as history. The latest isolated evidence is in
> `docs/audits/remediation-2026-11-11.md`.
>
> **Track (updated 2026-12-20): D-198 — Milestones 1–3 complete locally;
> Milestone 4 partial.**
> Milestone 1 (order and checkout integrity), Milestone 2 (deployable worker,
> social retry/dead-letter, media variants, payment-verification policy, failure
> alerting, stock history/restock ledger) and Milestone 3 (structured address,
> approved fashion vocabulary, admin analytics, server-side pagination, job/log
> view, gallery thumbnails) are complete locally. Milestone 4 is partial: A6
> (Bale/Eitaa sandbox adapters) and C7 (creative caption variations) are
> implemented; transactional email and account/OTP checkout remain open. The
> D-198 roadmap is recorded in `DECISIONS.md`; the milestone list and Phase 1–4
> evidence are at the end of this file. Everything stayed local and headless:
> no credential, no live payment/SMS/provider call, no production migration, no
> deploy. No new track is open; the unverified items are browser reviews and
> live runs, both owner-gated.
>
> **Seller panel plan (added 2026-12-23, D-205):** the owner adopted
> `docs/roadmap/SELLER_PANEL_PLAN.md` — a separate mobile-first `/seller/**`
> panel with phases 0–7. **Phases 0–2 are DONE, 2026-12-23** (Phase 0:
> migration 0021, login, separate seller cookie/guard, harness-only
> `npm run seller:create`, isolation tests; Phase 1: migration 0022,
> read-only dashboard, own-profile onboarding/settings, `/api/seller/media`,
> 5-slot bottom nav, and the local-dev quick-login button behind all four
> gates — OFF by default; Phase 2: migration 0023, `/seller/products` +
> create/edit (draft direct; price/stock/delete via approval requests),
> `/admin/approvals` approve/reject queue, unapproved + suspended products
> hidden from the storefront). Details in the D-205 Phase 0 / Phase 1 /
> Phase 2 amendments. **Phase 3's UNBLOCKED SCOPE is DONE, 2026-12-23**
> (migration 0024, `/seller/orders` + `/seller/orders/[id]`, per-item seller
> status `NEW → PREPARING → SHIPPED`, bottom-nav «سفارش‌ها» is a real link).
> The owner-decision parts stay open and blocked: OD-P3-1 (per-item Persian
> labels — the pages show the approved canonical code), OD-P3-2 (seller
> tracking model — tracking-code editing deferred), OD-P3-3 (seller-SMS kind
> id + Persian body — SMS stays MOCK-only and unbuilt), OD-P3-4 (OTP
> phase/provider — OTP out of Phase 3). **Phase 4 is DONE, 2026-12-24**
> (migration 0025 `seller_social_requests`; Telegram-only `/seller/social`
> requests with derived states and dashboard/product-detail entry points;
> `/admin/social` pending seller-requests queue; approval creates/reuses only
> the TELEGRAM draft and writes zero publish jobs; OD-P4-1..5 implemented or
> resolved; no seller withdrawal). It reuses the existing `/admin/social`
> approval path and does not authorize any publish, schedule, dispatch or
> deploy. **Phases 5–7 are NOT started.** Details: the D-205 Phase 3 scope
> amendment and implementation amendment and the D-205 Phase 4 amendment.

- Conventions: `[ ]` open, `[x]` done. Completed items stay until the
  phase closes.
- Required reading before work: `MASTER_PLAN.md`, `PROJECT_RULES.md`,
  relevant docs, then this file (`PROJECT_RULES.md` §2).

---

## Phase 1 — Project Architecture (closed)

Status: **Complete** (foundation committed in `e6d85ca`); scope in
`docs/phases/phase-01-project-architecture.md`

- [x] Validate planning documents (`MASTER_PLAN.md`, `PROJECT_RULES.md`)
- [x] Create `README.md`
- [x] Create `ARCHITECTURE.md`
- [x] Create `DATA_MODEL.md`
- [x] Create `SECURITY.md`
- [x] Create `DECISIONS.md`
- [x] Create `TODO.md`
- [x] Create `docs/` structure (`docs/README.md`, `docs/glossary.md`,
      `docs/phases/phase-01-project-architecture.md`)
- [x] SKU strategy review → recorded as **D-014 (Approved)** in
      `DECISIONS.md`; final convention approved by the human owner
      (see D-014 / D-015)
- [x] Self-review pass: valid Markdown, no secrets, cross-references
      valid, Definition of Done checked per file
- [x] Commit the foundation (explicit human approval; commit `e6d85ca`)

## Phase 2 — Product Data System (closed)

Scope from MASTER_PLAN §13: product/variant model, SKU, taxonomy,
media, validation, import/export, Excel import preparation. Decisions
D-014 (SKU convention), D-015 (identifier separation), D-017
(identifier policy), D-018 (variant-defining attributes), D-019
(vocabulary governance), D-020 (size-system architecture), D-021
(required-field policy), D-022 (product status state machine),
D-023 (publication status state machine), D-024 (price model), D-025
(discount model), D-026 (provenance mechanism), D-027 (event-level
idempotency), D-028 (Excel import contract), D-029 (registry v1
structure), and D-030 (size-code governance) are **Approved**; the
remaining Phase 2 open items include registry v1 concrete values
(D-016.C), concrete size-code mappings (D-020/D-030), and SEO slug
language (D-016.M).

Ordered tasks (tasks 1–10 resolved via D-017–D-021, D-022/D-023,
D-024–D-027, and D-028–D-030 — do not treat
other items as done until verified):

- [x] ~~SKU strategy~~ — resolved: D-014 **Approved** (2026-09-11)
- [x] 1. Finalize Product/Variant identifier policy — **D-017
       Approved** (2026-09-11): Product ID = product code (`P00001`…),
       Variant ID = opaque UUIDv4, AI never issues identifiers;
       event-level idempotency still open (D-016.K)
- [x] 2. Finalize variant-defining attributes — **D-018 Approved**
       (2026-09-11): exactly {Color, Size}, per-axis applicability,
       SKU suffix = active axes (Color, then Size)
- [x] 3. Finalize minimum required product fields — **D-021 Approved**
       (2026-09-11): minimal creation minimums, publication minimum,
       verified-data-only inventory, bounded AI enrichment
- [x] 4. Design controlled-vocabulary registry v1 — governance
       **D-019 Approved**; v1 structure **D-029 Approved** (required:
       color, size, category); concrete registry v1 values remain OPEN
       and owner-supplied
- [x] 5. Resolve size system — architecture **D-020 Approved**
       (multi-family); size-code governance **D-030 Approved**
       (O/I/L-safe); concrete size-code mappings remain an explicit
       OPEN owner sub-decision
- [x] 6. Define product/publication status state machines —
       **D-022 / D-023 Approved** (2026-09-12): product lifecycle
       `draft`/`active`/`archived`; publication `unpublished`/
       `in_review`/`published`/`withdrawn`; publication transitions are
       Red-tier (human approval); AI may suggest, never execute
- [x] 7. Define price/discount model — **D-024 / D-025 Approved**
       (2026-09-12): three-field minimal price model (list price,
       variant override, optional sale price with explicit validity);
       sale-price-only discounts, no discount engine; AI suggests
       only, Red tier applies to production changes
- [x] 8. Define provenance mechanism — **D-026 Approved**
       (2026-09-12): per-value provenance tuple (source, actor,
       timestamp, review state, optional source ref + raw value),
       immutable/append-only; five source types; provenance ≠ audit log
- [x] 9. Define import idempotency policy — **D-027 Approved**
       (2026-09-12): event-level idempotency via (source system, event
       ID) unique key with terminal processing states; safe retries;
       distinct from identifier-based idempotency (D-017)
- [x] 10. Decide Excel import scope — **D-028 Approved**
       (2026-09-12): input-only contract over semantic fields (the
       physical sheet/column mapping is confirmed at the specification
       task); dry-run first; human-approved exceptions; Excel never
       issues IDs/SKUs and never writes inventory
- [x] 11. Consolidate the logical data model — **done (2026-09-12)**:
       `DATA_MODEL.md` §13 consolidates D-014–D-030 into one
       implementation-ready logical model (entity catalog,
       relationships, identity, missing-value semantics, import/
       idempotency, provenance, authority matrix, deferred boundary);
       no new business rules
- [x] 12. Produce Excel import specification — **done (2026-09-12)**:
       semantic import contract + validation pipeline + error classes
       + dry-run/partial-failure/re-import rules in the phase-02
       document; physical sheet/column mapping remains an **open
       dependency** pending the owner's workbook (not in the repo —
       not invented)
- [x] 13. Perform Phase 2 final review — **done (2026-09-12)**: full
       D-014–D-030 audit passed; no contradictions; open gates
       preserved (see the phase-02 review section)
- [ ] 14. Commit Phase 2 foundation only after human approval

Standing constraints (always apply):

- No API keys or credentials in the repository, ever.
- No production infrastructure.
- SKU convention is approved (D-014); SKU issuance remains human/approved
  tooling only — AI never assigns or invents a SKU.
- No major architectural decisions outside `DECISIONS.md` (STOP →
  EXPLAIN → APPROVAL).

## Phase 2.5 — Business Data Configuration (closed)

Owner-approved configuration on top of the closed Phase 2 decision
set (specification/configuration only — no implementation). Scope and
values in `docs/phases/phase-02-5-business-data-configuration.md`.

- [x] Batch 1 — Register approved store structure **(2026-09-12,
      owner-approved; recorded in the Phase 2.5 document)**:
      category structure (2 primaries + 12 women's + 8 men's
      subcategories; category NOT variant-defining); Registry v1 =
      exactly {color, size, category}; 25 owner-approved color terms
      (Persian display values; no aliases invented; no SKU codes
      assigned); approved size families Alpha/8 · Numeric/11 ·
      Pants Waist/9 (shoe excluded; no code mappings; no equivalence
      links); approved product-attribute list (8 general + 5
      garment-specific; Color/Size remain the only variant-defining
      axes); seller-enters-readable-values principle; AI authority
      unchanged. Recorded as owner-approved configuration, not
      AI-generated defaults.
- [x] Batch 2 — Color & size code governance **(2026-09-12,
      owner-approved; recorded as decision D-032 + the Phase 2.5
      document)**: 25 owner-approved color codes (BK, WHT, GRY, …,
      CAM — the owner corrected the initial BLK/BLU/YLW to the
      O/I/L-safe BK/BU/YW; D-014 rule 7 and D-030 remain fully
      intact, no exception); size codes family-scoped — Alpha
      XS→XS · S→S · M→M · L→LG · XL→XG · XXL→XXG · 3XL→3XG ·
      4XL→4XG (separate O/I/L-safe codes; display labels remain
      L/XL per D-020 rule 4), Numeric 34→34 … 54→54 and Pants Waist
      28→28 … 44→44 (canonical value = code); no aliases created,
      no equivalence links, no runtime SKU generation; AI may
      validate but never assign codes. *(Historical note: the Alpha-L
      code `LG` later conflicted with D-030; resolved 2026-09-13 by
      owner decision **D-057** — the canonical code is now `LRG`,
      no D-030 exception created.)*
- [x] Batch 3 — Physical Excel contract **(2026-09-12,
      owner-approved; recorded as decision D-033 + the new
      `docs/phases/phase-02-5-excel-master-template.md`)**:
      `product-master.xlsx` with 4 sheets (محصولات، تنوع‌ها، راهنما،
      گزینه‌ها); exact columns/types/required-optional, canonical
      Persian↔canonical status/vocabulary mappings, D-032 codes,
      D-024/D-025 price fields, blank=NOT_PROVIDED / نامشخص=UNKNOWN /
      invalid=rejected, active-axis encoding, dropdown validation,
      D-026/D-027/D-028/D-017 import semantics unchanged; closes the
      D-028 physical-mapping gate. Template file itself is built at
      the implementation task — no code/implementation in this batch.
- [ ] Size equivalence mappings, if ever needed (owner-curated only,
      D-020 rule 7)
- [ ] Color/size aliases (owner-supplied when needed; none invented)
- [ ] Data-entry language for general product data (register item 4;
      not resolved by Batch 1)
- [ ] SEO slug language (D-016.M)
- [ ] Inventory design constraints (D-016.I)
- [ ] Registry promotion decisions for brand/material/pattern/style/
      season/usage/collar/sleeve/length/closure/fit (separate owner
      decisions; D-019/D-029 governance)
- [ ] Phase 3+ integration decisions (blocked until their phase)

## Phase 3 — WooCommerce Foundation (closed)

Scope from MASTER_PLAN §13: WooCommerce foundation. The owner opened
Phase 3 (2026-09-12); Batch 1 is the complete **design/specification
batch** (decisions D-034–D-045; normative design in
`docs/phases/phase-03-1-woocommerce-foundation.md`). No production
integration, no connection to a real instance, no credentials, no
n8n workflows, no implementation code.

Batch 1 — completed design (do not treat implementation as done):

- [x] WooCommerce foundation architecture design (architectural
      role, two-layer canonical/projection contract) — **D-034–D-045
      Approved** (2026-09-12)
- [x] Product/Variant identity mapping design — **D-034 Approved**
      (five distinct identifiers; mapping-registry model; Woo numeric
      IDs are technical, never our identity)
- [x] Simple vs variable product-type mapping design — **D-035
      Approved** (deterministic from D-018 active axes; no third type)
- [x] Category mapping design — **D-036 Approved** (two-level
      hierarchy; duplicate leaf names stay distinguishable)
- [x] Attribute/size-family mapping design — **D-037 Approved**
      (pa_color; one size attribute per family; Size Family is
      internal context; non-registry attributes not created)
- [x] Price mapping design — **D-038 Approved** (D-024/D-025 →
      regular/sale price fields; price-divergence resolution sub-gate
      OPEN)
- [x] Lifecycle/publication mapping design — **D-039 Approved**
      (canonical D-022/D-023 states; Woo projection; never deleted)
- [x] Media mapping design — **D-040 Approved** (featured + gallery
      order; storage sub-decision OPEN)
- [x] Inventory boundary design — **D-041 Approved** (D-016.I stays
      open; no stock fields/sync in this batch)
- [x] API boundary design — **D-043 Approved** (conceptual resource
      contract; implementation-time verification points)
- [x] n8n boundary design — **D-042 Approved** (explicit per-field
      sync directions; no default bidirectional field sync)
- [x] Security/credentials boundary design — **D-045 Approved** (no
      secrets exist or requested; least privilege; per-environment)

Batch 2 — sync architecture (2026-09-12; design/specification only;
normative design in `docs/phases/phase-03-2-woocommerce-sync-architecture.md`):

- [x] D-038 sub-gate analysis + price-sync architecture proposal —
      **D-048 Approved** (2026-09-13, owner — Option A: canonical-
      layer projection; options A/B/C compared; consequences
      recorded)
- [x] Mapping-registry complete conceptual design — **D-046
      Approved** (entry types, authoritative side, uniqueness both
      directions, immutable/write-once/mutable classes, creation/
      update/lookup rules, missing/stale/conflicting/orphaned
      states, recovery, review conditions, provenance,
      D-017/D-027 relationship)
- [x] Field-level sync contract — **D-047 Approved** (every field
      group: canonical owner, Woo projection, direction, write
      actor, Woo-manual-edit/divergence behavior, UNKNOWN/
      NOT_PROVIDED behavior, AI propose / tooling execute,
      approval tier; no default bidirectional sync)
- [x] Product/variation CRUD contract — **D-047 Approved**
      (create/update/read product + variation, hide/withdraw/
      archive, no destructive delete by default; preconditions,
      validation, registry lookup, idempotency key, read-back
      verification, failure handling, compensation concept,
      provenance)
- [x] Idempotency + duplicate prevention operational model — within
      **D-044/D-046** (D-017 identifier level + D-027 event level;
      ambiguous-response read-back reconciliation; SKU never the
      identity)
- [x] Conflict-detection classes — within **D-044** (11 deterministic
      classes with severity, automatic action, review requirement,
      recovery path; AI never silently resolves)
- [x] Woo-side divergence handling — within **D-047** (detection,
      canonical preservation, review queue, optional controlled
      re-projection, no silent overwrite)
- [x] Green/Yellow/Red authority matrix for Woo operations — **D-050
      Approved**
- [x] Media storage direction — **D-049 Approved** (external/object
      storage + Woo references; provider decision deferred to
      Phase 4)
- [x] Non-registry attribute representation — **D-051 Approved**
      (canonical free-text fields + Woo product meta; no automatic
      vocabularies; Color/Size untouched)
- [x] Test/sandbox strategy — **D-052 Approved** (unit validation,
      mocks, isolated staging, failure/duplicate/conflict/price-
      divergence simulations, compensation tests, production-
      readiness gate; execution in Batch 3+)
- [x] Credential/secret structure (conceptual) — within **D-045**
      (environment separation, Woo base URL handling, reference-
      based credentials for Woo/n8n/AI-provider, rotation concept,
      least privilege, log redaction, Git exclusion, Freebuff
      prompt exclusion)

Batch 3 — local development environment (2026-09-13; design only;
normative design in `docs/phases/phase-03-3-local-development-
environment.md`; owner directive: **LOCAL-FIRST**):

- [x] Local-first architecture + Local → Staging → Production
      promotion contract — **D-053 Approved** (owner directive;
      change-configuration-not-business-logic model; local stack =
      development tooling, Phase 4 stays blocked)
- [x] Local component architecture (WordPress+Woo, Woo DB, canonical
      DB, registry, event store, n8n, mock adapter, local media,
      logging) — designed in phase-03-3 §2
- [x] Local runtime technology evaluation — **D-054 Approved**
      (2026-09-13, owner; Docker Compose recommended; native macOS
      and remote-VPS rejected)
- [x] Environment configuration strategy (.env.example committed;
      real env files gitignored; reference-based credentials) —
      extends D-045
- [x] Local WordPress + WooCommerce design (permalinks/REST/webhooks/
      cron/timezone/Toman/RTL; D-035/D-036/D-037 seeds only; local
      Woo never canonical)
- [x] Local database responsibility split + canonical storage
      analysis — **D-055 Approved** (2026-09-13, owner; relational
      app DB — PostgreSQL; files rejected; Woo-as-canonical
      forbidden)
- [x] Mapping-registry local implementation plan — D-046 realized
      (schema, bidirectional uniqueness, lifecycle, orphan/conflict,
      SKU-as-data)
- [x] Event/idempotency store design — D-027 realized (composite key,
      payload-hash conflict detection, terminal states, test reset)
- [x] Mock WooCommerce adapter architecture — same interface as the
      real adapter (D-043/D-047); all D-044 failure classes; no real
      connection
- [x] Price-projection test environment — **D-048 Option A verified
      as approved** (11-case matrix incl. the divergence case;
      canonical inputs never modified)
- [x] Local media design — **D-056 Approved** (2026-09-13, owner;
      S3-compatible emulator behind the D-049 adapter boundary; real
      provider stays Phase 4)
- [x] n8n local boundaries — conceptual workflows only; deterministic
      /AI-proposal/human-approval/Woo-execution stages separated; AI
      never executes Red operations
- [x] AI runtime boundary (local stubbing; unchanged authority) —
      D-050/RULES §32 preserved
- [x] Excel import local test matrix (approved sheets/values only;
      D-028/D-033 semantics)
- [x] Testing strategy (10 layers per D-052) + reset strategy
- [x] Deterministic fictional test dataset (P90001–P90010; approved
      vocabulary only)
- [x] Observability design (structured logs; D-027/D-044 fields; no
      secrets logged)
- [x] Local security baseline (.gitignore plan, localhost-only,
      least privilege, throwaway credentials)

Batch 4 — local environment scaffolding (2026-09-13; D-054/D-055/
D-056 owner-approved; implementation per phase-03-3 §22 boundary B):

- [x] Local project structure (local/{infra,db,canonical,services,
      scripts,fixtures}; guide in `local/README.md`)
- [x] Docker Compose stack (D-054: wordpress+woo, mysql, postgres
      canonical, n8n, minio media, deferred mock service; named
      volumes; 127.0.0.1-only ports; healthchecks)
- [x] Canonical PostgreSQL schema (D-055: seed/canonical/registry/
      events/provenance schemas; identifier separation; sale rules;
      active-combo uniqueness; D-046 bidirectional 1:1; D-027 key;
      D-026 append-only trigger)
- [x] Owner-approved vocabulary seed script + verification (D-031/
      D-032; idempotent; O/I/L audit; **D-030 gate clear since
      D-057**: the historic LG conflict was resolved — 28/28 size
      terms seed)
- [x] Canonical logic layer + 31 unit tests (vocab, identifiers,
      D-046 second guard, D-027 repeats, D-024/D-025/D-048 11-case
      matrix, provenance)
- [x] Mock Woo adapter (D-043/D-047 interface; D-044 failure
      injection: 401/403/429/5xx/timeout/ambiguous-timeout/
      malformed/duplicate/partial; inventory read-only per D-041)
- [x] Media abstraction + local object store (D-056; content-hash
      dedupe; metadata/alt text; provider swap = env-only change)
- [x] D-033 Excel fixture generator — 12/12 deterministic error-code
      profile (products P90001–P90010 + variants; approved values
      only); .xlsx rendering deferred (openpyxl not installed)
- [x] Reset tooling (`local_env.py reset-volumes`; explicit
      RESET-LOCAL confirmation; volumes enumerated; local-only by
      construction)
- [x] .env.example (committed, dummy local values) + .gitignore
      (env secrets, volumes, noise)
- [x] Smoke test (§17): **9 passed / 3 skipped / 0 failed** — the 3
      skipped checks need the running containers (Docker not
      installed on this machine yet)

Batch 4b — local executable architecture (2026-09-13; D-042/D-044/
D-046/D-047/D-048/D-050/D-026/D-027 as approved; runs offline today,
against the real canonical DB once Docker exists):

- [x] Sync engine (D-042/D-047): canonical → mapping → projection →
      mock Woo; D-048 Option A price materialization at sync; D-039
      projection table (draft = no Woo record; publish = RED-gated);
      D-014 SKU derivation (Color then Size, approved D-032 codes);
      D-051 attribute meta; SEO slug NOT projected (D-016.M open);
      post-write read-back verification
- [x] D-027 event store (executable): (source_system, event_id) key;
      identical repeat → skipped_duplicate; conflicting payload →
      integrity error (human review); terminal states never re-entered;
      non-terminal retry under the same ID; sync and re-projection
      kept in separate event namespaces (drift must be re-writable)
- [x] D-026 provenance engine (executable): five source types;
      append-only records; review_state only advances; per-field
      value linkages supersede with full history retained
- [x] D-046 mapping registry (executable): bidirectional 1:1 active
      uniqueness; deterministic second guard; Woo IDs write-once;
      stale/superseded entries archived (never deleted); replacement
      only via reviewed relink; SKU stored as data, never a key
- [x] D-050 Green/Yellow/Red operational gate (executable):
      require_authority() enforces RED = explicit human authorization
      (publish/withdraw/price-write/conflict-resolution); AI never
      passes the gate
- [x] Taxonomy seed into Woo (D-031/D-032/D-036/D-037): 2 primaries +
      20 leaves, pa_color (25 terms), 3 family-scoped size attributes;
      idempotent; alpha/L blocked at the D-030 gate (24/28 size terms
      seeded)
- [x] Divergence detection (GREEN) + controlled re-projection (RED
      when price-affecting or published; own D-027 namespace) — Woo
      hand-edits never silently adopted or overwritten
- [x] D-044 failure classes (executable): 6 injected classes fail
      cleanly (event = failed, nothing adopted); ambiguous timeout
      recovered deterministically via the _pm_pid marker lookup with
      provenance (never blind re-create, never fuzzy name matching)
- [x] Compensation: hide-and-flag; no destructive delete (RULES §22)
- [x] Full test ladder (local/tests/test_ladder.py): **46 tests —
      43 passed / 3 skipped (need Docker) / 0 failed**; originals:
      31/31 unit + smoke 9/3/0
- [x] Same engine against the REAL canonical PostgreSQL (live, D-055):
      **DONE 2026-09-14** — colima stack up (5 services healthy,
      127.0.0.1-only), schema applied + re-apply verified idempotent
      (DO-block guard for `product_publication_minimum`), full
      vocabulary seeded 28/28 sizes incl. D-057 `LRG` (seed-script
      per-row ON CONFLICT bug fixed; `size_term_code_check` aligned
      with the approved sanction), ladder **0 skipped — 105/105 pass**
      with live schema+seed layers, smoke **12/12** (live-DB checks;
      self-cleaning + code-not-display-value fixes). Mock-Woo runs
      in-process; its container service wrapper stays deferred
      (phase-03-3 §22)

Phase 4 (owner-sequenced 2026-09-13: "Data Entry & Verification
Engine" runs locally first; official Phase 4 "Infrastructure" gates
run in parallel and stay owner-gated):

- [x] Import runner CLI (`local/scripts/import_runner.py`): dry-run →
      report (exit 2 on invalid rows); promotion ONLY with explicit
      `--authorize` (D-028 human boundary); D-027 event per run
      (identical workbook → skipped_duplicate); D-017 identifier
      idempotency (same ID + changed values → CONFLICTING_UPDATE
      review item, canonical preserved); D-026 IMPORTED provenance +
      linkages; SKU-as-data uniqueness; optional mock-Woo sync verb
      (hidden records only; publish stays RED)
- [x] Pipeline verified on the D-033 fixture: dry-run 16-error
      profile across all 12 error codes; promote → 5 products +
      3 variants (price-invalid rows are now EXCLUDED from promotion —
      validator gap closed, see edge-case suite below); re-promote →
      skipped_duplicate; sync → 5 created_hidden (P90002 ×2 variations
      incl. the D-048 divergence case, P90006 ×1 variant-sale case);
      re-sync → all skipped_duplicate
- [x] Phase 4 edge-case suite (`local/tests/test_phase4_edge_cases.py`,
      16 tests): D-027 zero-write identical re-import + conflicting-
      payload integrity error; D-024/D-025/D-048 full precedence
      matrix incl. expiry boundaries; D-030/D-031/D-032/D-057 registry
      + sanction-ledger invariants; D-019/D-020 no-auto-vocabulary and
      family scoping through the validator; D-026 append-only
      provenance + advancing review state; executable refusal ledger
      (`NO_INVENTED_RULES` in import_runner.py) documenting that
      1,000-Toman rounding, negative-margin checks and provenance
      rewriting on re-import were REFUSED as unapproved rules
- [x] Validator gap closed (`local/canonical/excel.py`):
      INVALID_PRICE rows were previously reported AND retained in the
      valid set (promotable with a recorded error); they are now
      rejected per D-028 — invalid = rejected
- [x] Persistence fixes surfaced by the run (in `sync_engine.py`):
      registry keys JSON-serializable (`type\x1fkey`) + one-time
      tuple-key migration; `_as_date` guard for JSON-round-tripped
      dates (D-024/D-025 sale-validity comparisons)
- [x] Phase 4 Infrastructure decision brief (design-only):
      `docs/phases/phase-04-infrastructure-brief.md` — G1 hosting,
      G2 instance model, G3 media provider (D-049 gate), G4 backups,
      G5 domain/SSL, G6 observability, G7 promotion gates — ALL OPEN
- [x] Owner: ~~decide G1–G7~~ — **DEFERRED via D-058 (2026-09-14,
      owner)**: all seven gates deferred until product operational
      validation concludes; local-first strategy continues; closure
      evidence in `docs/reports/phase-4-infrastructure-gates-status.md`.
      Reopening any gate requires its own owner decision record
- [x] **Live Woo REST client shipped 2026-09-21** (`local/canonical/`
      `woo_live.py`): the real adapter implementing the SAME interface
      as `services/mock_woo.py` (that module's stated design intent).
      HTTP Basic auth over HTTPS (Woo REST v3 documented pattern) with
      credentials resolved from `WOO_LIVE_ENABLED` + `WOO_STORE_URL`
      + `WOO_CONSUMER_KEY`/`WOO_CONSUMER_SECRET` env references only
      (fail-closed, D-045); **D-050 enforced at the PAYLOAD level** —
      publish/private status, `catalog_visibility=visible`, and price
      writes on published products are RED-tier and refuse BEFORE any
      request is built unless `authorized=True` (hidden/draft
      projections and taxonomy seeding stay YELLOW, matching the
      SyncEngine tier table); taxonomy validated against the approved
      registries (D-031/D-033 pairs, D-032 codes, D-030 O/I/L gate
      with the D-057 LRG sanction) locally; product/post publishing
      contracts + media-reference seam (D-040/D-049 — Woo holds
      references only); deterministic D-052-aligned error carriers
      (401/403→E, 429→C Retry-After, 5xx→A, 400→B) and ck_/cs_
      redaction (D-124). Health/contract drill
      `local/scripts/validate_wordpress_live.py`: offline synthetic
      drill + opt-in READ-ONLY `/wc/v3/system_status` probe behind
      the full gate (exit 2 without — none exist). Standing owner
      gate: no Woo store credentials exist, none requested (D-045);
      live store connection = owner-gated Phase 4 G1/G2 territory.
- [x] Owner: ~~resolve register row 24 (alpha/L LG code)~~ —
      **RESOLVED 2026-09-13 via D-057 (`LRG`)**; full vocabulary
      seed and alpha-size sync unblocked
- [x] Verification-queue tooling (`local/canonical/`
      `verification_tool.py` + `local/tests/`
      `test_verification_queue.py`, 11 tests): append-only HITL review
      (D-026) — decisions stamped in place with reviewer identity +
      provenance, never popped; deduplicated enqueue of runner review
      items; D-050: decisions are human-only (`--reviewer` required;
      no auto-resolve path exists); queue state lives under gitignored
      `local/volumes/verification/`; 16 fixture error rows materialize
      end-to-end (report → queue → decision)
      (human review workflow — the queue currently reports; it does
      not yet provide an interactive review UI)

Batch 4 — findings and open items:

- [x] ~~**Owner decision (BLOCKER for full vocabulary seed):**
      D-032's owner-approved size code **LG** (for size L) contains
      the letter L, which D-030 rule 1 forbids~~ — **RESOLVED
      2026-09-13, owner decision D-057**: the canonical Alpha-L code
      is now **`LRG`** (O/I/L-safe, no D-030 exception created;
      deprecate+replace per D-030 rule 5 — `LG` was never referenced
      by real data). Conflict ledger (`CODE_CONFLICTS`) is empty;
      the seed gate stays armed; **28/28 size codes seed**
- [x] ~~BLOCKED (2026-09-14): host disk full~~ — **RESOLVED same
      day**: owner freed disk space (34 Gi available); colima restart
      with registry mirrors → full stack up, schema+seed live, all
      skips converted to passes (see live-DB record above)
- [ ] Install openpyxl to render the .xlsx fixture
      (`pip install openpyxl`, then re-run `make_fixtures.py`)
- [ ] WooCommerce plugin activation + store configuration inside the
      local instance (implementation-time verification points per
      phase-03-3 §5)

Batch 3+ — remaining Phase 3 work (OPEN, in order):

- [x] ~~Owner decision: D-048 price-sync architecture proposal~~ —
      **Resolved 2026-09-13: Option A (canonical-layer projection)
      owner-approved** (alternatives B/C not chosen)
- [x] ~~Owner decisions: D-054 (Docker Compose local stack), D-055
      (relational canonical database), D-056 (local media emulator)~~ —
      **Resolved 2026-09-13: all three owner-approved**
- [x] ~~Local scaffolding after approval~~ — **done in Batch 4**
      (Compose stack, .gitignore, .env.example, canonical schema +
      registry/vocabulary seeding, mock Woo adapter, media emulator,
      price-projection harness, Excel fixtures, reset tooling — see the
      Batch 4 section above)
- [ ] WooCommerce environment selection/setup (hosting/VPS —
      register row 6; environment separation per RULES §18;
      production/staging only — the local stack is separate)
- [ ] Media storage provider selection (D-049 direction approved;
      provider deferred to Phase 4)
- [ ] API credential configuration (after environment exists;
      secrets never in this repository — D-045/RULES §16)
- [ ] Mapping registry implementation (D-034/D-046 — required before
      any sync implementation)
- [ ] Controlled-vocabulary seed into Woo (categories D-036;
      pa_color + family size attributes D-037 — one-time,
      owner-approved data)
- [ ] Product/variation synchronization implementation (D-048 now
      approved; prerequisites: environment, credentials, registry
      seed)
- [ ] Automated tests for the sync flows per the D-052 strategy
      (unit + mock + staging; RULES §23 failure cases)
- [ ] Sandbox/test environment verification
- [ ] Inventory implementation (blocked — D-016.I open)
- [ ] Media implementation (blocked — D-040 sub-decision open)
- [ ] n8n sync workflows — foundation **closed** (Phase 5 M1–M4,
      gate report `docs/reports/phase-5-n8n-foundation-gate-report.md`):
      standards, sandbox, error router with D-052 dead-letter → HITL
      bridge (D-026 provenance); production sync workflows still await
      the real WooCommerce connection. **Live wiring core side shipped
      (2026-09-20, report §8):** webhook contracts + HMAC auth +
      deterministic dispatcher (`canonical/n8n_webhook_contracts.py`)
      and `local/scripts/validate_n8n_live.py` (offline + live modes;
      API round-trip behind the N8N_API_PROBE/N8N_API_KEY owner gate);
      battery 18/18 ×2 green.

## Active Phase — Infrastructure Deployment & Staging Orchestration
(Dokploy Stage C rollout and beyond) — handoff ACTIVE; every stage
owner-gated, nothing provisioned, connected, or deployed

Previous phase record — Live Wiring Program-Level Completion
Reconciliation (registry closeout, D-169) — COMPLETE — **THE LIVE
WIRING PROGRAM (PHASES 5–18) IS COMPLETE — OFFICIALLY CLOSED
(D-170 owner sign-off, 2026-09-29)**

Registry note: D-168 took slot 18 = `canonical.ai_hitl_service` per
the D-154 cross-walk — the final ignition. The D-169 reconciliation
re-verified the whole track in one place: the REAL phase 5–18
chain-builders re-ran the authentic chain D-154 → … → D-168 (14
digests byte-exact, rooted, linkage unbroken, byte-stable with the
governance record), the full-suite slot census reconciled against
the LIVE D-154 registry (12 census rows VERIFIED/WIRED, slot 14
SEALED per D-163, slot 18 LOCKED), and the fail-closed invariants
held end to end. Verdict `PROGRAM_RECONCILED`, attestation digest
`c30d3047d28d6c69…`, 17/17 rule checks PASS. NO further Live Wiring
phases exist — the track is CLOSED; production activation stays
owner-gated (D-139).

- [x] D-169 engine — `live_wiring_completion_reconciliation.py`
      (REC-01..REC-05, fail-closed, injected chain/census
      providers, exactly-once emission guard, deep redaction D-124,
      AST-pure — no os/socket/subprocess imports)
- [x] REC-01 — the REAL phase 5–18 chain re-run: 14 digests
      recompute byte-exactly, rooted in the D-112 ledger (anchored
      by the D-154 certificate row), linkage unbroken, byte-stable
      with the governance record (D-167 `048952dc…` full-match,
      D-168 `0026f4c9…` full-match); chain digest `97d88f42…`
- [x] REC-02 — the full-suite census against the LIVE D-154
      `ENTRY_POINTS`: 12 rows (5–12, 15–18) present+VERIFIED+WIRED,
      byte-exact seam matches, slot 14 SEALED (D-163), slot 18
      LOCKED to `canonical.ai_hitl_service`
- [x] REC-03 — the fail-closed invariants: zero durable footprint,
      the REAL D-027 store carrying ONLY `hitl::` rows (15), ZERO
      human-surface egress, egress-marker sweep clean, AST purity
- [x] Battery `test_live_wiring_completion.py` 50/50 ×2 (PASS over
      the REAL chain re-run; every refusal class; redaction; AST)
- [x] Full regression 2225/2225 ×2 consecutive green across 84
      modules (2175 + 50; the 83 untouched modules still carrying
      exactly 2175)
- [x] Report `docs/deployment/phase-19-reconciliation-report.md`
      (re-run digest table, all-slot census cross-walk, invariant
      matrix, program completion boundary)
- [x] Owner review of the D-169 program closeout record
      (attestation digest `c30d3047…`) — **SIGNED OFF (2026-09-29;
      D-170)** — closes the Live Wiring program

Post-closeout verification sync (2026-09-28, commit `eaefa3b`): the
stage-e dirty-tree battery tests were made deterministic on a
committed tree (probe-file setUp/tearDown; a clean tree now asserts
GO — the old tests assumed the battery runs dirty by design, which
no longer held once D-169 landed); full regression re-run ×2 on the
committed tree — **2226/2226 green across 84 modules** (2175 + 50
+ 1 clean-tree GO counter-pin), zero fails, no skips.

Reality check (2026-09-27, this reconciliation): the D-163
disposition and the D-164 engine, battery, report and governance
were **landed in commit `f46d8b6`**
(`phase14.scheduling_wiring_attestation.v1`, battery 44/44 ×2, full
regression 1999/1999 ×2 across 79 modules); governance hashes and
the status timeline were synced in the follow-up docs commit. The
items below are the phase's standing execution checklist — CLOSED:
the owner review completed 2026-09-29 (D-170). Phases 10 (D-160,
`d88325d`), 11 (D-161, `d284dd9`), 12 (D-162, `2218702`),14 (`f46d8b6`), 15 (`90e2eb1`), 16 (`2144df5`), 17 (`ccba01f`), 18
(`4c224cd`) and the D-169 reconciliation (this phase) are CLOSED at
owner-reviewed (D-170, 2026-09-29).

- [x] D-163 — the CRM-not-needed conditional formally resolved
      NEGATIVE with the pillar-sufficiency evidence (WooCommerce
      facade hermetic-proven, Notion D-156, n8n D-155); registry
      slot 14 stays bound to the existing
      `commerce.sync_orchestrator` facade; no CRM built or ignited;
      the D-154 certificate unaffected
- [x] Upstream attestation verification — SCH-01 recomputes the
      `phase12.shipping_wiring_attestation.v1` canonical bytes and
      matches the D-112 rooting row
      `phase12_shipping_wiring_attestation` BEFORE any calendar
      call (refusals never construct the engine or the store)
- [x] Seams asserted against the repo and the D-154 registry —
      `canonical.scheduling_engine` (ENTRY_POINTS[15] "Marketing
      Automation" per the D-154 cross-walk, re-asserted
      defense-in-depth), `canonical.scheduling_contracts`,
      `canonical.scheduling_worker`, `canonical.orchestration_engine`
      (ENTRY_POINTS[13]), `services.sync_engine`; census Phases
      5–12 VERIFIED/WIRED (slot 14 deliberately not required)
- [x] Scheduling contracts through the REAL validator — 7
      post-rejection classes with named reasons; deterministic
      SHA-256 idempotency keys over (content_ref, sorted targets,
      scheduled_for); pure 15-minute slot-bucket arithmetic
      (same-bucket keys collide cross-post, never cross-platform);
      pure due semantics; clock-free throughout (D-093)
- [x] Dry-run scheduling cycle over the REAL SchedulingEngine —
      identical re-schedule → `retried` (same key); conflicting
      payload under the same post_id → `IntegrityError`; a
      same-(platform,bucket) post is a durable SLOT_CONFLICT
      rejection (the post is NOT scheduled); reschedule claims NEW
      slots FIRST, supersedes old (the ledger keeps the row) and
      the freed slot is re-claimable; SCHEDULED→DUE→CANCELLED with
      terminal immutability (cancel AND reschedule on CANCELLED
      refuse); the due-notification event through the REAL
      FanOutEngine with publisher-less binds under an EPHEMERAL
      D-079 lock; the calendar view rebuilt from DURABLE events
      alone matching the driven lifecycle exactly (zero drift);
      the publish-marker sweep over the LIVE store records plus a
      refusal of any non-ephemeral slot backend; zero-residue
      cleanup
- [x] Lock hygiene — `_EphemeralSlotLocks` injected (claim/supersede/
      history parity with `_JsonSlotLocks`, ZERO durable footprint);
      no `scheduling.slot_lock` PG rows and no shared-file writes
      (the D-079 discipline applied to the calendar)
- [x] Attestation emission — canonical `phase14.scheduling_wiring_attestation.v1`
      with SHA-256 `attestation_digest`, exactly once per run
      (aborts included)
- [x] Test battery — `local/tests/test_live_wiring_phase14.py`
      44/44 ×2 over the authentic D-162→…→D-154 chain; full
      regression 1999/1999 ×2 across 79 modules (the 78 untouched
      modules still carrying exactly 1955)
- [ ] Owner review of the D-163 + D-164 completion record
      (attestation digest `29b3c5df…`, commit `f46d8b6`) — closes
      the phase
- [x] **Probe-safe locking in the canonical layer — DONE (2026-10-22),
      implementation-level hardening under D-079/D-093/D-094** (amended
      in the D-079 row; no new owner decision, no owner gate crossed).
      The ephemeral D-079 fan-out lock and the D-094 slot-lock variant
      are now **probe modes of the engines themselves**, not private
      classes an author had to remember to import:
      `orchestration_engine.EphemeralFanOutLock` with
      `FanOutEngine(..., probe=True)` and
      `scheduling_engine.EphemeralSlotLocks` with
      `SchedulingEngine(..., probe=True)`. Probe mode is explicit,
      bool-only, and REFUSES an injected backend (a call cannot ask for
      a durable claim and a zero-footprint run at once); it constructs
      its backend without calling the default factory, so it never even
      probes live PostgreSQL. Semantics are unchanged (INSERT-once;
      claim/supersede/history) but claims live and die with the engine
      instance — a probe is repeatable instead of freezing the key, and
      the D-027 events stay durable because the lock is transport, never
      the record. All four igniters (Phases 10, 11, 12, 14) now alias
      the canonical classes and build `probe=True`; Phase 14 refuses a
      non-ephemeral slot backend BEFORE the cycle (the VERIFY check
      remains as defense in depth). Evidence:
      `test_probe_lock_modes.py` → 23 tests OK (construction guards,
      default-factory-never-called proof, INSERT-once/conflict/holder/
      supersede parity, zero `local/volumes/**` footprint for a full
      fan-out and calendar cycle, JSON backends still writing their
      files, alias identity, no private class copy remains); targeted
      `test_phase11_orchestration*` + `test_phase15_scheduling` +
      `test_live_wiring_phase10..14` + the new suite → 302 tests OK (8
      pre-existing env skips); full sweep → 2704 tests with the same
      three known live-PostgreSQL baseline failures as untouched HEAD;
      `full_security_sweep` → `clean: true` (AST 186 files / 0 findings,
      entropy 0 flagged, channel isolation 0 findings). No deployment,
      provisioning, connection or credential (D-045/D-139).

## Phase 27 — Admin Dashboard Scaffolding & Control Plane (D-171)

Unified Web Control Plane — **D-171 Approved (2026-10-03,
owner-directed)**. Plan anchor: `MASTER_PLAN.md` §13 Phase 19 (Custom
Internal Tools — "business command centers"). NOTE: this is the
admin-dashboard track, **not** MASTER_PLAN §13 Phase 27
(Optimization), which is distinct and unaffected. Spec:
`docs/decisions/D-171-unified-web-control-plane.md`.

Standing gates (unchanged): nothing installed, connected, provisioned,
or activated; no live credentials exist or are requested (D-045);
production activation remains the sole owner-gated act (D-139); the
plane is never an authority (D-026/D-027/D-146 preserved). The
existing static `dashboard/` snapshot stays untouched.

Design standards are MANDATED (not advisory) by
`.claude/skills/ui-ux-pro-max` v2.13.0: RTL + Vazirmatn; WCAG 2.2 AA
contrast (text ≥ 4.5:1, large text ≥ 3:1, non-text/icons/borders ≥
3:1, measured independently in BOTH themes); touch targets web ≥
24×24 CSS px (or documented exception), mobile ≥ 44×44 pt / ≥ 48×48
dp, ≥ 8px gap; non-color-dependent semantics (icon + Persian label +
English status code); no raw hex in components; SVG icons only.

**Numbering note (2026-10-03):** the owner's execution directives split
this roadmap into 27.1 tooling, 27.2 app shell, and 27.3 executive
overview, shifting the D-171 §4 phases to 27.4–27.8. D-171 §4 content
is unchanged; only these TODO labels follow the directives.

**Numbering note (2026-10-04):** the owner's Inventory & Canonical SKU
Control directive places Inventory at **27.5**, ahead of Telemetry &
Gates; those two labels swap below (D-171 §4 content unchanged).

**Numbering note (2026-10-05):** the owner's Live Read-Only Probes
directive labels the telemetry live-wiring milestone **27.7** (D-171
§5.5) and adds it above the roadmap; the roadmap's own «Phase 27.7 —
AI Ops & Shared Memory Hub» keeps its content and label below.

### Phase 27.1 — Foundation & Tooling Setup

Owner directive 2026-10-03 (Foundation & Tooling Setup).

- [x] Next.js (App Router) + Tailwind CSS scaffold committed to the
      repo (no package installed into the engine's Python tree)
- [x] Strict RTL layout (`dir="rtl"`, `lang="fa"`), Vazirmatn
      typographic hierarchy self-hosted via `next/font` with
      `system-ui` fallback and `font-display: swap`
- [x] Semantic color-token layer (`#1E40AF` primary, `#F8FAFC` /
      `#0F172A` canvases, `#FFFFFF` / `#1E293B` cards, `#D97706` /
      `#B45309` accent/warning, `#15803D` / `#4ADE80` success,
      `#DC2626` / `#F87171` destructive)
- [x] Contrast audit in both themes, enforced fail-closed
      (`npm run check:contrast`): 52 pairings, 0 violations; non-text
      ≥ 3:1; white text forbidden on `#D97706`
- [x] Token discipline enforced: the gate scans every file under
      `src/` and fails on any 6-digit hex literal outside the three
      token-definition files
- [x] Radix UI / Shadcn baseline primitives (Slot, Dialog) with 8px
      radius, 44×44 px minimum targets, and ARIA attributes
- [ ] Auth layer with fail-closed sessions; no token persisted in
      browser storage (outside the owner's 27.1 scope — pending)
- [ ] Direct canonical PostgreSQL (D-055) connection — READ-ONLY
      role, bounded pool, parameterized allow-listed queries only
      (deferred to live wiring; 27.3 renders a labeled mock)

### Phase 27.2 — App Shell & Navigation Structure

Owner directive 2026-10-03 (App Shell & Navigation Structure).

- [x] Global shell: responsive RTL sidebar + header + main content
      container, with a skip-link to main content
- [x] Master Layout: sidebar navigation, header, light/dark theme
      toggle with a no-flash pre-paint bootstrap, and a connection
      status indicator (mock hook; live probe deferred)
- [x] Header extras: environment badge, system status banner, and an
      emergency kill-switch placeholder that is inert and says so
- [x] Seven canonical routes scaffolded (`/dashboard`, `/hitl-queue`,
      `/inventory`, `/automations`, `/ai-engine`, `/orders`,
      `/settings`) with Persian titles, breadcrumbs, and card
      containers
- [x] Accessibility: `aria-current` on the active route, visible
      focus rings, reduced-motion respect, SVG icons only, and
      24 px web / 44 px coarse-pointer target floors

### Phase 27.3 — Executive Overview Dashboard

Owner directive 2026-10-03 (Executive Overview). `/dashboard` is
upgraded from its stub to the executive surface.

- [x] System health grid: PostgreSQL / Dokploy / n8n / Walrus with
      explicit UNKNOWN or UNAVAILABLE (danger) states — absent
      evidence is never green
- [x] Executive KPI grid (4 columns, responsive) with trend
      indicators and non-color-only direction cues
- [x] Pending-approvals quick list (top 3, linking to
      `/hitl-queue`) and recent system events (last 5, D-121 trace
      ids)
- [x] Emergency action trigger cards (soft-pause, system-wide flush
      preview) — preview-only, disabled with an explicit Persian
      reason
- [x] Typed contracts in `src/types/telemetry.ts` +
      `src/types/dashboard.ts` and a deterministic mock provider in
      `src/lib/mock/dashboard-data.ts` behind a single
      `DashboardDataSource` swap seam
- [x] Zero external network calls in the mock layer; deterministic
      values (fixed seed, fixed instants) so the page prerenders
      statically
- [x] Fail-closed consistency guard: a snapshot claiming `ok` while
      any of its own metrics read NOT_PROBED/UNKNOWN/NOT_CONNECTED
      throws at build time instead of rendering a green badge
- [ ] Live data from the canonical SSOT (live-wiring phase) — this
      phase is mock-only by design

### Phase 27.4 — HITL Approval Center

Owner directive 2026-10-04 (HITL Review Queue). The canonical
vocabulary is mirrored from `local/canonical/hitl_contracts.py`
(D-105/D-106) — queue types, lifecycle states, roles and the D-101
severity/category taxonomy are the engine's own values, not UI
inventions.

- [x] Card-table over AI decisions: severity, category, source,
      age, status (severity-first ordering; `sortBySeverityFirst`)
- [x] Diff drawer for payload and `payload_override` — native
      `<dialog>` (focus trap and Escape for free), per-field
      current-vs-proposed table
- [x] Reasoning log rebuilt from D-027 events — never raw model
      chain-of-thought; each step carries its D-121 trace id
- [x] Filters (severity / status / free text) as client state only:
      filtering never mutates a ticket, and the hidden count is
      stated as text
- [x] No-token ⇒ action disabled; single-winner claim semantics
      preserved; irreversible acts require a second confirmation
      (`ESCALATED` carries `CONFIRM_2X`)
- [x] Fail-closed consistency guard: a snapshot claiming a state the
      engine cannot produce throws at BUILD time instead of
      rendering — verified live against two injected violations
      (enabled action without token; `PENDING_REVIEW` carrying a
      reviewer), each of which failed the build
- [x] Zero external network calls in the mock layer; fixed literal
      instants so the queue prerenders statically in both themes
- [ ] One-click actions routed through the REAL HITL engine
      (D-068 / D-168) — the four actions are rendered and DISABLED
      with their own stated reason; the UI neither mints nor holds a
      single-use owner token and has no signing key (D-146). Gated on
      live wiring.
- [ ] Every action produces one D-121 traceable ledger record — no
      action can execute in this phase, so no such record exists yet.
      Gated on the same live wiring as the item above.

### Phase 27.7 — Live Read-Only Probes & Mock Seam Retirement

Owner directive 2026-10-05 (Live Read-Only Probes & Mock Seam
Retirement). `/automations` gains a server-only read-only probe source
behind the existing swap seam; the deterministic mock remains the
default. (See the numbering note above: this is the owner's 27.7; the
roadmap's AI Ops section keeps its label below.)

- [x] Read-only probe contracts in `src/types/live-probes.ts`:
      `ProbeResult` with latency (ms), status
      (`HEALTHY`/`DEGRADED`/`DOWN`/`UNKNOWN`), SHA-256 payload digest,
      probe instant and Persian reason — serialised by construction; no
      token, credential or network handle can cross the seam
- [x] Server-only live source in `src/lib/probes/live-source.ts` (Node
      runtime): one bounded GET per configured endpoint; configuration
      from `CP_PROBE_ENDPOINTS` / `CP_PROBE_TOKENS` (optionally
      `CP_PROBE_TIMEOUT_MS` / `CP_PROBE_SLOW_MS`); tokens are used only
      as an Authorization header, and the endpoint label is reduced to
      `host + pathname` so a query-string credential is never echoed
- [x] Fail-closed probe mapping: 2xx → HEALTHY (slower than the
      threshold → DEGRADED), 3xx (not followed) → DEGRADED, and a
      non-2xx response renders the verdict its canonical sidecar body
      declares — `DOWN` or `UNKNOWN` — with a malformed or partial body
      rejected to UNKNOWN rather than coerced into `DOWN` (corrected by
      the 27.7 verdict-fidelity follow-up below; the original seam
      collapsed every non-2xx to `DOWN`); timeout / network error /
      invalid or missing endpoint → UNKNOWN with the Persian reason; a
      DOWN or UNKNOWN surface discards any metrics its payload carried —
      verified live against a 503 endpoint whose payload contained
      CPU/memory (rendered with no metric bars)
- [x] Graceful degradation: an unreachable endpoint affects only its
      own surface and the page still renders. Verified with all five
      endpoints unreachable (all UNKNOWN + NO_DATA notice) and with a
      mixed run (2 HEALTHY, 1 DEGRADED, 1 DOWN, 1 UNKNOWN, live queue
      readings 12/90 parsed from the Redis payload)
- [x] `getTelemetrySource()` factory: the deterministic mock stays the
      default for CI; `CP_TELEMETRY_MODE=LIVE` selects the live source.
      A default build statically prerenders the mock (the build-time
      guard runs on it); a LIVE build opts the route into request-time
      rendering via `connection()`, so probes never execute during a
      build
- [x] MOCK vs LIVE transparency: the snapshot carries `sourceMode`,
      and the provenance notice renders a LIVE (green) or MOCK (amber)
      badge, with NO_DATA on top when nothing could be assessed
- [x] UI renders probe payloads: per-container latency badges, probe
      instants, short SHA-256 digests and endpoint labels; the queue
      monitor shows the same for Redis/n8n when their endpoints answer
      and exposes `depth`/`throughputPerMin` and
      `active`/`waiting`/`failedLast24h` only when the payload provides
      every field (missing fields are never defaulted to zero)
- [x] Shared build-time guard extended: a measurement (metrics OR
      probe) is required for HEALTHY/DEGRADED, a probe's status must
      match its container, a HEALTHY probe carries no error reason, a
      mock snapshot carries no probe records, and queue probe records
      are shape-checked — verified against an injected DOWN container
      carrying live metrics (the build failed with the exact guard
      message; source restored byte-identical, sha256)
- [x] Verification: contrast gate 52/52 (0 violations, 0 raw hex
      outside the token layer); `tsc` and ESLint clean; production
      builds exit 0 in MOCK (static prerender) and LIVE (dynamic)
      modes; browser check with zero console messages; backend
      regression battery 2433/2433 with the one known skip
- [x] Pointing the probes at a real loopback surface — the Phase 27.8
      read-only sidecar (`local/services/health_sidecar.py`, pinned
      `127.0.0.1:8088`) answers
      `/health/{postgres,redis,n8n,dokploy,walrus}` with serialised
      `ProbeResult`-shaped payloads; endpoints stay opt-in via
      `CP_PROBE_ENDPOINTS`, so a default build still probes nothing
- [ ] Redis, Dokploy and Walrus surfaces in a real deployment — no
      Redis or Dokploy service exists locally and Walrus is PLANNED
      (D-142); the sidecar reports those surfaces UNKNOWN/DOWN with
      reasons rather than inventing a reading
- [ ] Probe credential policy: tokens are read from the server
      environment only; rotation, scoping and an audit record for
      token use still need the owner-gated secrets decision
- [ ] Failure tracking with D-121 ledger links — probe failures carry
      their reasons and instants but are not yet written to the ledger
      read path (same gate as Phase 27.6)

### Phase 27.6 — Telemetry & Gates

Owner directive 2026-10-05 (Telemetry, Container Health & Pipeline
Gates). `/automations` is upgraded from its stub to a mock-backed,
read-only telemetry plane; the D-171 §5.4 bullets the directive did not
scope stay unchecked below.

- [x] Typed contracts in `src/types/telemetry.ts`: container health for
      the five named surfaces (postgres, n8n, redis, dokploy, walrus)
      with `HEALTHY`/`DEGRADED`/`DOWN`/`UNKNOWN`, CPU/memory/uptime,
      port mapping and last-probe instant; pipeline gates `V-01`..`V-10`
      with `PASS`/`BLOCKED`/`EVALUATING`/`BYPASS_PREVENTED`, evidence
      staleness and the D-121 audit record; queue telemetry (Redis
      depth/throughput, n8n active/waiting/failed); and gated action
      specs whose `blockedReasonFa` is non-optional
- [x] Deterministic mock provider in `src/lib/mock/telemetry-data.ts`
      with Persian metrics for all containers and V-01..V-10 — zero
      external network calls, fixed literal instants, so the page
      prerenders statically byte-identically
- [x] Fail-closed build-time invariant guard
      (`assertTelemetryConsistency`): a snapshot throws at BUILD time
      when a container marked `DOWN` carries live metrics, or when a
      gate whose status is not `PASS` claims to pass — plus absent/stale
      evidence on a PASS gate, missing audit reasons on
      BLOCKED/BYPASS_PREVENTED gates and actions enabled without token +
      signed path; verified live against two injected violations, each
      of which failed the build with the exact guard message, source
      restored byte-identical (sha256)
- [x] Scenario harness behind `CP_TELEMETRY_SCENARIO`: `steady`
      (default), `degraded-pipeline`, `gate-blocked`; an unrecognised
      value falls back to `all-unknown`, which renders NO_DATA with
      UNKNOWN containers, EVALUATING gates and unread queues
- [x] Container health grid — CPU/memory meters drawn from real
      readings only; a `DOWN` or `UNKNOWN` surface renders no bar and
      states `METRICS: UNAVAILABLE`; incident notes, probe instants and
      the concrete `containerRef` (non-null only where a manifest names
      a service; Walrus is PLANNED, D-142)
- [x] Gates matrix V-01..V-10 — the canonical Cutover Verification
      Matrix semantics (D-145) plus the Stage-F single-use owner
      authorization (`V-10`, D-146/D-147): verifier FAIL → `BLOCKED`,
      exit 2 → `EVALUATING`, V-10 refusal → `BYPASS_PREVENTED`; evidence
      reference per gate with `FRESH`/`STALE` labeled, absent evidence
      never green
- [x] Queue & throughput monitor — Redis depth + throughput and n8n
      active/waiting/failed with derived pressure against fixed
      thresholds; an unread broker is `UNKNOWN`, never a zero-depth
      queue
- [x] Emergency gate override panel rendered DISABLED with per-action
      stated reasons (force-gate / restart / flush-queue): no
      single-use owner token exists here (D-146) and no signed write
      path is connected (D-171 §6)
- [x] Audit rationale drawer for blocked / bypass-prevented gates as a
      native `<dialog>` — keyboard-accessible with platform focus trap
      and Escape-to-close, read-only by construction
- [x] Full RTL + Vazirmatn layout verified in a production build in
      both themes, with zero console errors
- [x] Live probes for the containers — delivered in Phase 27.7: a
      server-only read-only probe source behind the swap seam (mock
      remains the default); pointing it at the real `engine-local-*` /
      `engine-staging-*` health surfaces is tracked as its own unchecked
      item there
- [ ] Failure tracking with D-121 trace context and ledger links — the
      audit reasons and trace ids are rendered; ledger links need the
      live ledger read path
- [ ] DLQ depth and listing — the queue monitor covers depth,
      throughput and recent failures; a DLQ panel needs the live queue
      API

### Phase 27.5 — Inventory & Canonical SKU Viewer

Owner directive 2026-10-04 (Inventory & Canonical SKU Control).
`/inventory` is upgraded from its stub to a mock-backed, read-only
inventory control plane; the D-171 §5.3 bullets that the directive did
not scope stay unchecked below.

- [x] Typed contracts in `src/types/inventory.ts` mirroring the
      canonical product/inventory schema: Product ID `P#####`, Variant
      ID (canonical UUIDv4) and SKU `P#####[-CC][-SS]` with approved
      D-032 axis codes (D-014/D-015/D-017), Persian product name,
      integer Toman price (D-010), stock quantity + safe threshold,
      sync status (`IN_SYNC`, `PENDING_SYNC`, `SYNC_ERROR`,
      `DRIFT_DETECTED`), WooCommerce mapping ids (D-046 / `woo_live.py`)
      and lock state (Price Freeze / Out-of-Stock Override)
- [x] Deterministic mock provider in `src/lib/mock/inventory-data.ts`
      with Persian catalog samples across tech, digital and physical
      accessories — zero external network calls, fixed literals, so the
      page prerenders statically byte-identically
- [x] Fail-closed build-time invariant guard
      (`assertInventoryConsistency`): a snapshot throws at BUILD time
      when (a) a row with `stock_qty <= safe_threshold` carries no
      low-stock alert, or (b) a `DRIFT_DETECTED` row is marked
      clean/synced — verified live against both injected violations,
      each of which failed the build, source restored byte-identical
- [x] Scenario harness behind `CP_INVENTORY_SCENARIO`: `steady` (default),
      `low-stock-surge`, `sync-drift`; an unrecognised value falls back
      to `all-unknown`, which renders NO_DATA without any counts
- [x] Metrics banner — Total SKUs, Low Stock Warnings, Out of Stock and
      active WooCommerce Drift count — derived from the rendered rows and
      guarded against disagreement
- [x] Search & filter controls: SKU/title search, sync status, stock
      category and price range; an invalid range is explicit and yields
      no rows rather than silently ignoring the filter
- [x] Dense RTL SKU table: integer-Toman price formatting, stock against
      threshold, non-color-only status badges, and an expandable row
      carrying the WooCommerce sync history (D-121 trace per step),
      mapping ids, lock reason and D-026 provenance
- [x] Manual sync / override gate rendered DISABLED with its own stated
      reasons — no owner token (D-146) and no canonical/webhook write
      path — preserving the fail-closed rule that no control looks live
      while doing nothing (D-171 §6)
- [x] Product ID / Variant ID / SKU displayed separately, never derived
      from each other (D-015)
- [ ] Data-dense table with keyset server-side pagination (stable
      under concurrent data change) — the 14-row mock needs none; gated
      on the live read path
- [ ] Inline edit (price, stock, status) with pre-submit validation
      and rollback on error — deliberately absent while there is no
      write path (same gate as the action panel)
- [ ] Sync status with WooCommerce (D-003, D-034–D-045) and Notion
      (D-060, D-156); conflicts explicit and fail-closed — the
      WooCommerce status/drift half is delivered and guarded; Notion
      remains pending
- [ ] D-011 provenance and missing-data states surfaced per value —
      the row carries D-026 source/review state; per-value provenance
      needs the D-026 store
- [ ] CSV export with rate limiting and a mandatory ledger record

### Phase 27.7 — AI Ops & Shared Memory Hub (the roadmap's own 27.7 — distinct from the owner's live-probe 27.7 above; see the numbering note) — **IMPLEMENTED & VERIFIED (uncommitted — owner gate, D-139)**

- [x] Memory-layer status (Walrus / D-142) — `NOT_CONNECTED` shown
      explicitly until the D-045 owner gate is passed; never
      fabricated data
- [x] Agent observability: execution routes, pipeline-stage usage
      (the canonical engine has no tool-calling registry — stage
      usage is reported in place of tools invoked; the deviation is
      recorded below and in D-171 §10), success rate, latency
- [x] Token and cost analytics per route/model under the D-063 /
      D-127 ceilings
- [x] AI proposal drafts and their D-060 lifecycle states
- [x] No provider call originates from the UI; no credential is ever
      rendered

**Phase 27.7 — AI Ops & Shared Memory Hub (D-171 §4 Phase 5 / §5.5) — 2026-10-08 (append-only per PROJECT_RULES §2.1):** the last unwired route of the D-171 roadmap is now IMPLEMENTED & VERIFIED on `/ai-engine` (previously the 11-line `PageShell` placeholder), completing the owner's five §5.5 surfaces with **no provider call, no credential and no memory connection**. `control-plane/src/types/ai-ops.ts` carries the contracts grounded in the canonical vocabulary rather than invented: `AiRouteId` = the three task types (`local/canonical/ai_tasks.py`), `ObserveStageId` = the `ai.observe.v1` stages (D-065), `BudgetResource`/`BudgetWindow` = the D-127 resources and windows, `ProposalState` = the D-064 lifecycle (`PROPOSED → IN_REVIEW → {ACCEPTED, REJECTED, MODIFIED_BY_HUMAN}`), proposal ids in the canonical durable `aiprop|<pid>` form, and integer micro-USD money mirroring the canonical 1e-6 cost precision (never a float in a renderer). `control-plane/src/lib/mock/ai-ops-data.ts` is the deterministic provider (fixed literals only) with four scenarios — `steady`, `token-pressure`, `idle`, `all-unknown` (an unrecognised `CP_AI_OPS_SCENARIO` falls back to `all-unknown`) — plus `assertAiOpsConsistency`, a build-time fail-closed guard that REFUSES: a memory layer that is not connected yet reports namespaces or counts; a half-measured route; counts that do not add up; a measured route with no latency; a zero-invocation route claiming a success rate; a consumption ratio or pressure that disagrees with its derivation; a price for any (provider, model) pair outside the canonical tariff table; a proposal whose decision instant disagrees with its lifecycle state; an enabled control without a provider call path and a credential; and a summary that disagrees with its rows. **Honest limits, stated rather than papered over:** the canonical observability schema records pipeline STAGES and the engine has no tool-calling registry, so the route table reports stage usage and never invents a tool list; the canonical tariff table prices ONLY the free deterministic mock provider, so the cost column reads exactly 0.000000 USD (the guard refuses any other pair) and the D-127 window allowance is metered in TOKENS — a quantity the provider genuinely reports — with the canonical 0.8 soft ratio (D-063) deciding the warning; and no live seam exists (no canonical read-only surface for agent observability, token analytics or proposals), so `sourceMode` is `MOCK` and the page cannot claim a live reading. **The Walrus/D-142 boundary is intact and visible:** the layer renders `NOT_CONNECTED` with NO namespaces and NO counts (never a fabricated zero), the Business card carries the mandated code beside its Persian label, and all three crossing controls (`RUN_AGENT_ROUTE`, `QUERY_MEMORY`, `CONNECT_MEMORY_LAYER`) are disabled with their own Persian reasons. **Dual-view compliance:** every console surface is behind the approved pre-paint gate (`ai-engine-page-meta`, `ai-engine-notice`, `ai-engine-memory`, `ai-engine-routes`, `ai-engine-cost`, `ai-engine-proposals`, `ai-engine-controls`, `page-phase-ref`) while the Business view reads only the aggregated card. **Verified:** `npm test` **119/119** (was 89; the new `src/lib/ai-ops.test.ts` adds 30 cases, all of them negative-first — the guard's refusals and the derivations' boundaries are proven, not asserted), `typecheck` rc=0, `lint` rc=0 **with zero warnings**, `check:contrast` 52/52 (0 violations, 0 raw hex; 92 files scanned), `check:live-verdicts` 30/30, `check:view-isolation` **7/7 routes, 0 Business-view leaks, every console proof intact** (`/ai-engine` 12 gated surfaces, 8/8 asset proofs — the new `NOT_CONNECTED` state is allow-listed as a mandated §5.5 status code rather than a machine key), `build` rc=0 with an UNCHANGED route table (`/ai-engine` stays static), and the D-116 security suite **38/38 OK (6.5 s)**. Browser-verified on the PRODUCTION artifact (`node .next/standalone/server.js`, the exact container surface) in both views: the Business card renders the mandated `NOT_CONNECTED` memory state with no console leak, the console renders all five panels in full, the switcher flips `data-view-mode` with the preference persisted and the card correctly leaving the DOM flow, and `document.scrollWidth == viewport` (zero page-level horizontal overflow; the three data tables scroll inside their own cards, as elsewhere in the console). **MASTER_PLAN.md not modified:** no truth of that document changed (the governing anchor §13 Phase 19 already stands; the D-171 sub-phase ledger lives here and in DECISIONS.md row 72). **Uncommitted by design** — the owner gate (D-139) governs the commit decision. Nothing is activated, provisioned, connected or credentialled.


### Phase 27.8 — Commerce & Analytics

Owner directive 2026-10-05 (Commerce, Orders & Analytics). `/orders`
renders the order book, its masked payment audit and the revenue
roll-up from a deterministic mock behind the swap seam; the requested
read-only health sidecar gives the Phase 27.7 probes a loopback surface
to read.

- [x] Stdlib read-only health sidecar (`local/services/health_sidecar.py`):
      `ThreadingHTTPServer` pinned to `127.0.0.1:8088` (D-122
      precedent), probing `/health/{postgres,redis,n8n,dokploy,walrus}`;
      fail-closed — 200 only for HEALTHY/DEGRADED, 503 with a
      structured JSON payload and a Persian reason otherwise; write
      methods answer 501; a D-114 redaction gate masks
      credential-shaped keys; 19 tests including the psql-channel
      regression guard (host `psql`, docker fallback)
- [x] Commerce contracts in `src/types/commerce.ts`: `ORD-#####` ids,
      WooCommerce id, Persian customer, integer Toman (D-010), payment
      `PAID`/`PENDING_PAYMENT`/`FAILED`/`REFUNDED`, fulfillment
      `UNFULFILLED`/`PROCESSING`/`SHIPPED`/`DELIVERED`/`CANCELLED`,
      risk score/level and the derived revenue summary (daily/weekly
      GMV, AOV, pending settlement, failed count)
- [x] Deterministic mock provider (`src/lib/mock/commerce-data.ts`):
      orders covering every legal payment/fulfillment shape, D-081
      history with D-121 traces, masked gateway audit (`GW-****NNNN`),
      shipping provider UNSELECTED (decision 11), D-084 receipts;
      `CP_COMMERCE_SCENARIO` = `steady` / `surge` / `payment-degraded`,
      an unrecognised value falls back to `all-unknown` (NO_DATA)
- [x] Fail-closed build-time invariant guard
      (`assertCommerceConsistency`): a FAILED payment marked
      SHIPPED/DELIVERED fails the build — verified twice (the spec
      builder rejects the pair; with the legality table altered to
      admit it, the snapshot guard failed the build with the exact
      message and the source was restored byte-identical, sha256) — as
      do a settlement/GMV/AOV roll-up disagreeing with integer-Toman
      recomputation, an impossible D-081 triple/history, non-integer
      money, a gateway reference leaking a digit run, and an action
      enabled without an owner token and a selected provider
- [x] Orders table with channel tags (telegram / instagram_dm /
      web_store) along the D-081 lifecycle — RTL with
      payment/fulfillment/risk badges and filters by order id,
      WooCommerce id, customer, payment status, fulfillment status and
      a strict placed-at date range that yields no rows when malformed
- [x] Order detail: items with SKU, status history, D-084 receipts —
      plus shipping and the full masked gateway log, in a native
      `<dialog>` drawer reachable by keyboard
- [x] Payment gateway log fully masked — zero PAN, auth code, or
      gateway secret (D-114 / D-124); the guard rejects any reference
      without the mask marker or with a 12+ digit run
- [x] Shipping status with provider UNSELECTED (open decision 11)
- [x] Integer-Toman invoice/receipt amounts, no decimals (D-010) —
      enforced by the guard across orders, receipts and the audit log
- [x] **DRY-RUN ONLY** until the owner selects the payment provider
      (open decision 10) and shipping provider (open decision 11) —
      no real payment path exists in the UI; every fulfillment/payment
      action is disabled with its own reason (no owner token, D-146)
- [x] Verification: contrast gate 52/52 (0 raw hex outside the token
      layer); `tsc` and ESLint clean; production builds exit 0 for
      steady, surge and payment-degraded plus an unrecognised scenario
      (NO_DATA); browser check (drawer, filtering, zero console
      messages); sidecar suite 19/19; backend regression battery
      2452/2452 with the one known skip (the 2433 baseline plus the
      19 sidecar tests)
- [ ] Conversion, basket and returns analytics rebuilt from SSOT
      events — needs the live read path; the revenue summary is
      delivered and guarded
- [ ] Invoice issuance and fulfillment write paths — the gated actions
      exist but the signed write path (D-171 §6), the owner token
      (D-146) and provider selections (decisions 10/11) remain absent
      by design

### Phase 27 closeout — 2026-10-05

Owner directive 2026-10-05 (Phase 27 Integration Closeout & Staging
Health Verification Gate). The Unified Web Control Plane (D-171) is
certified operational in BOTH modes, verified end to end:

- [x] MOCK mode (the default build): every route prerenders statically
      from a guarded deterministic mock — contrast gate 52/52, zero
      raw hex outside the token layer, `tsc --noEmit` and
      `npm run lint` clean, builds exit 0 across every scenario
      harness (27.5/27.6/27.8), verified again in this closeout
- [x] LIVE mode, end to end against the stdlib health sidecar:
      `CP_PROBE_ENDPOINTS` pointed at `127.0.0.1:8088/health/*` (local
      `.env.local`, never committed) makes `/automations` build as a
      request-time (ƒ) route — no probe runs during a build — and each
      request renders live payload digests, latency badges, endpoint
      labels and health states (postgres/n8n HEALTHY with
      `METRICS: UNAVAILABLE` where the payload exposes no CPU/memory;
      redis/walrus DOWN and dokploy UNKNOWN, each rendered from its own
      canonical 503 verdict — see the verdict-fidelity follow-up below,
      which corrected the then-current mapping of every non-2xx to
      `DOWN`). Zero console
      messages; the served HTML was scanned for credential material
      (PGPASSWORD, bearer tokens, env-var names) and stack traces —
      none present
- [x] Negative fail-closed runtime verification (at that commit a 503
      surface degraded to DOWN with a Persian mapping reason and no
      metrics; the verdict-fidelity follow-up below makes a canonical
      `UNKNOWN` verdict render `UNKNOWN` instead):
      with the sidecar fully stopped every surface renders UNKNOWN
      with «اتصال به endpoint کاوش برقرار نشد» reasons, all
      measurements are discarded, the page still answers HTTP 200 and
      no exception reaches the log or the client
- [x] Quality battery (this closeout): contrast 52/52 + 0 raw hex;
      `tsc` 0 errors; `npm run lint` 0 errors/0 warnings; backend
      regression battery 2452/2452 (1 known skip) on a fresh isolated
      DB, the same 2452 tests the single-process discover would cover
- [ ] Single-process `python3 -m unittest discover -s local/tests`
      against the DEFAULT local DB: it was run and does not terminate —
      it stalls in `test_retry_isolation_live`
      (`test_phase11_orchestration.TestM4LivePgE2E`), which spins
      against leftover state (`business_engine_local` carries 2392
      `admin.control_audit` rows from earlier drills). The module
      passes in 9.4 s on a fresh isolated DB. Either keep using the
      per-module 4-chunk runner (as the battery does) or make that
      test hermetic against a populated local DB
- [x] `/telemetry` is NOT a route: the canonical D-171 route map puts
      the telemetry plane at `/automations` (the directive's
      `/telemetry` reference resolves there); unknown paths answer 404
      by design — no alias was added, because the route registry is
      canonical and navigation must match it

Remaining unchecked bullets across 27.1–27.8 stay unchecked ON
PURPOSE: they are deferred by owner gates — live-wiring data paths
(27.1/27.3/27.5), real HITL execution and its D-121 ledger records
(27.4), ledger-linked failure tracking and DLQ (27.6/27.7), the probe
credential policy (owner secrets decision), the roadmap's AI Ops
section (27.7), and conversion/returns analytics plus write paths
(27.8). This closeout certifies the control plane's MOCK and LIVE
read-only modes; it does not silently close gated write paths.

#### Phase 27.7 corrective — live verdict fidelity (2026-10-05)

Owner directive 2026-10-05 (Close the LIVE Probe Verdict Seam). The
closeout above recorded one limitation that was semantic, not
cosmetic: the sidecar emits `UNKNOWN` in its canonical 503 body for a
surface it could not assess (e.g. Dokploy without a configured
loopback URL, Walrus PLANNED), but the seam collapsed every non-2xx
response to `DOWN` — a stronger claim than the evidence supported.

- [x] `src/lib/probes/verdict.ts` (new, dependency-free): exact typed
      parsing of the canonical sidecar verdict body (`containerId`
      must match the probed surface; `status` must be one of the four
      canonical states; `reasonFa` must be a bounded,
      control-character-free string, empty exactly for `HEALTHY`;
      optional `latencyMs` / `probedAtUtc` must be well-typed when
      present). A malformed or partial body is rejected — never
      coerced — and the resolver honors the declared verdict exactly:
      `503 + DOWN` → `DOWN`, `503 + UNKNOWN` → `UNKNOWN`, `200 +
      UNKNOWN` never promoted, a non-2xx health claim refused to
      `DOWN`, and a non-2xx body without a canonical verdict (or a
      redirect) degrades to `UNKNOWN`. `ProbeResult` gained
      `verdictSource: 'sidecar' | 'transport'`, so the decision path
      is explicit in every probe record
- [x] Fail-closed unchanged: measurements cross only for a 2xx
      response whose resolved status is `HEALTHY`/`DEGRADED`; a `DOWN`
      or `UNKNOWN` payload is discarded whole (container metrics and
      Redis/n8n queue readings alike), and endpoint labels remain
      `host + pathname` only
- [x] Shared build-time guard extended (telemetry-data.ts): a
      `sidecar` verdict requires its parsed payload digest, the
      `verdictSource` vocabulary is closed, probe reasons are bounded
      and control-free, and queue readings must be absent unless the
      broker probe assessed `HEALTHY`/`DEGRADED` — all verified by
      injected contradictions, not by inspection
- [x] New suite `scripts/check-live-verdicts.mjs` (`npm run
      check:live-verdicts`): 30/30 cases, covering verdict fidelity
      (503 DOWN / 503 UNKNOWN / 200 UNKNOWN not promoted / malformed
      and partial bodies rejected / contradiction refused), reading
      gating (no phantom metrics or queue readings), label redaction,
      and negative guard injections
- [x] End-to-end against the production LIVE build: real sidecar
      `503 + DOWN` (postgres) and `503 + UNKNOWN` (dokploy) rendered as
      exactly those states; crafted `200 + UNKNOWN` stayed UNKNOWN with
      every phantom field discarded; a malformed 503 body rendered
      UNKNOWN; a query-string token never reached the page while the
      `host + pathname` label did; full outage rendered transport
      UNKNOWN reasons; a crafted `200 + HEALTHY` carried its measured
      CPU/memory (21% / 300 of 2,048 MB) through the seam
- [x] Regression battery re-run on a fresh isolated DB: 2452 unique
      tests (1 known skip) across four chunks, all green; the only
      non-green line under the fresh-DB chunking was
      `test_stage_d_smoke.TestBootstrapContract.test_transport_guard_pins_staging_con
      tainer`, which requires `LOCAL_PGDATABASE` to be unset and passes
      in its own chunk (10/10) — and the canonical-DB run of the
      `[p-z]` chunk still stalls in `test_retry_isolation_live`, so the
      open bullet below remains open

### Phase 27 dual-view roadmap — sub-phases 27.9–27.14 (27.9–27.14 IMPLEMENTED, VERIFIED, **COMMITTED `68b8d5b` & PUSHED** — EPIC 27 COMPLETE)

**Numbering note (2026-10-05; status reconciled 2026-10-06):** the
owner's Dual-View Architecture directive (D-171 amendment, approved
2026-10-05) adds sub-phases 27.9–27.14 below; the spec is
`docs/decisions/D-171-unified-web-control-plane.md` §2.3 and §10.
**27.9–27.12 are now IMPLEMENTED and VERIFIED (uncommitted)**, as
are **27.13 and 27.14 (status reconciled 2026-10-07)** — the owner
started each sub-phase (2026-10-05/06/07) — so **every sub-phase of
the dual-view arc is now IMPLEMENTED & VERIFIED and the Phase 27
(Epic) objective is COMPLETE** (uncommitted; the owner gates below
still stand). The sentences above are left intact as history per
PROJECT_RULES §2.1. Every sub-phase keeps
the 27.1–27.8 assets intact: the dual-view work adds a presentation
layer, it does not rewrite completed phases. The 27.10 implementation
deviation (CSS view-gating on the pre-paint `data-view-mode`
attribute instead of `useViewMode()` in JS) is recorded in D-171 §10
and in the D-171 decision row.

**Commit & push reconciled 2026-10-07:** the owner authorized the atomic
commit and the push, so Phase 27 (27.9–27.14) is **committed in `68b8d5b`**
("feat(control-plane): complete Phase 27 dual-view isolation and quality gate
(27.9–27.14)", 48 files, +2772/−291) and **pushed to `origin/main`**
(`a609513..68b8d5b`, fast-forward, exit 0; `git ls-remote` confirms
`refs/heads/main = 68b8d5b`), with the working tree clean afterwards. Every
"uncommitted" status marker in this block — including the sub-phase headings
and the per-phase evidence lines that end «Uncommitted — the owner's commit
decision is pending» — is **superseded for Phase 27** and kept only as history
per PROJECT_RULES §2.1. Gates still open: production activation, any
provisioning or live credential, and owner review of each phase completion
record (D-139/D-045); the commit decision itself is closed.

**Same-Signal Gates milestone — reconciliation 2026-10-07 (append-only; the
sentences above are left intact as history per PROJECT_RULES §2.1):** the
`git ls-remote` line above records the server-side ref as it stood at the
`68b8d5b` push. It is now **stale as a current-state claim, not wrong as
history**: two forward, docs-only commits followed it — `695e033`
(`docs(control-plane)`: this block and the D-171 ledger row reconciled) and
`2a5b912` (`docs(decisions)`: the D-171 record reconciled) — so **the current
HEAD and `origin/main` are both `2a5b912`**, the working tree is clean, and
`68b8d5b` remains an ancestor on the same fast-forward line (no force push, no
divergence, nothing lost). Separately, the owner's **Same-Signal Gates**
milestone closed the two gaps the full-system audit raised, under an owner
ruling: (a) **`SKU` is approved canonical commerce vocabulary** (شناسه کالا /
Stock Keeping Unit) — readable in Business cards *and* tables alike — so it was
removed from the business-card jargon guard `assertBusinessCard` and promoted
into the census's explicit, owner-controlled `BUSINESS_TERMS` allowlist
(`control-plane/scripts/check-view-isolation.mjs`); every other console term
stays forbidden. (b) **A test that needs absent infrastructure now SKIPs
descriptively instead of failing** (PROJECT_RULES §41): the missing
`check:view-isolation` npm script was registered in
`control-plane/package.json`, `local/tests/test_phase21_qa.py` guards its two
live-PostgreSQL pins with a TCP availability probe, and
`local/tests/test_stage_e_cutover.py` guards the clean-tree GO pin on
`launch_attestation.stack_up()` so a stopped Docker stack yields a named SKIP
(`BAC-001`/`MON-001` absent, not failed). Verified: `typecheck`, `lint`,
`check:contrast` (52/52), `check:live-verdicts` (30/30) and
`check:view-isolation` (7/7 routes, 0 leaks) all exit 0; `test_ladder` 46 OK
(3 env skips), `test_phase21_qa` 22 OK (2 named skips), `test_stage_e_cutover`
16 OK (1 named skip). Gates still open and unchanged: production activation,
any provisioning or live credential, and owner review of each phase completion
record (D-139/D-045).

**Native unit-test surface — reconciliation 2026-10-07 (append-only per
PROJECT_RULES §2.1):** the control plane now has a real `npm test`, closing the
last High-risk gap the full-system audit raised (it had NO JavaScript test
runner at all). **Tooling decision, stated with its evidence:** the audit's
suggested command needed `tsx`, and `tsx`/`ts-node`/jest/vitest are **not
installed** while the runtime is **Node 20.16.0**, which has no built-in
TypeScript support (type stripping only arrives in 22.6) — so the directive's
zero-external-bloat rule was honoured with the tooling already present:
`tsc -p tsconfig.test.json` emits the test graph as ESM into the gitignored
`.test-build/`, and a first-party 27-line hook (`test/register.mjs` +
`test/alias-resolver.mjs`, built only on `node:module`) maps the `@/…` path
alias and states the ESM format the package's Next-owned `package.json` cannot.
**No dependency was added** (`package.json` dependencies and devDependencies are
byte-identical; only the `test` and `test:build` scripts and a
`.test-build/` ignore line are new). Coverage: 3 suites / **89 tests, 89 pass,
0 fail, 0 skipped** — the render-time jargon guard (accepts `SKU` and the
mandated status codes; rejects پروب/سایدکار/کانتینر/تلمتری/لجر/HTTP/latency/D-121/
sidecar **and the V-01…V-10 gate ids**, plus empty text, a metric-less card, a
green card without a live reading, and unavailable data reported as anything but
«بدون داده»), the precedence/fail-closed ladder of all five cards (a NO_DATA
source outranks every component state; mock data is never green; the worst state
wins with no averaging), the deterministic Persian formatting layer, and the
frozen view-gate contract (both class strings, the `data-view-gate`/
`data-surface` census hooks, `display: contents`, and no cross-view gate leak)
across both wrapper hops. **The suite was mutation-checked, not just run:**
deleting `سایدکار` from the forbidden set and moving the NO_DATA short-circuit
down both turned the suite red (88 pass / 1 fail each), and the restored source
was byte-identical (md5 `d081dcb9…`) with 89/89 green again. The new tests are
pure-logic pins: they render no DOM and mount no React component (that surface
stays with the browser census, `npm run check:view-isolation`). The card guard
was hardened in the same commit: cutover gate ids are now rejected on a Business
card, matching the census's own classification of them as console-only assets.
Regression: `typecheck`, `lint`, `check:contrast` (52/52), `check:live-verdicts`
(30/30), `check:view-isolation` (7/7 routes, 0 leaks) and `build` (Compiled
successfully, route table unchanged) all exit 0. Gates still open and unchanged:
production activation, any provisioning or live credential, and owner review of
each phase completion record (D-139/D-045).

**Dokploy Deployment Phase B — infrastructure reconnaissance & manifest validation — reconciliation 2026-10-07 (append-only per PROJECT_RULES §2.1):** the owner directive (Mohammad) asked for a **zero-mutation** audit of container manifests, service wiring and the environment-variable surface against Dokploy staging readiness, plus the baseline gates, a readiness report, and a fix **only if strictly necessary**. **Documentation anchor reconciliation:** the directive cited `MASTER_PLAN.md §Phase B`, `TODO.md §Phase B` and `DECISIONS.md §Infrastructure & Deployment` — **none of the three exists as a heading on disk** (the string `Phase B` appears **0 times** in all four governance files). The real anchors, reported rather than silently substituted per §2 step 10 / §4, are **D-141 Stage B**: `MASTER_PLAN.md` line 868 (*"Dokploy Deployment Integration"*, *"**Stage B VERIFIED**"*) + line 1098 (`### Phase 4 --- Infrastructure`, the open G1 gate) + line 1283 (§16 handoff); this TODO's `## Active Phase — Infrastructure Deployment & Staging Orchestration` (line 560) and the Dokploy work-package block (line 1855); and `DECISIONS.md` line 3390 (D-141) + ledger row 43 (line 6320). **Manifest inventory (7 artifacts, all present):** `local/infra/docker-compose.yml` (local, 7 loopback-bound ports), `compose.staging.yml` (**Stage B**, 5 services, digest-pinned, internal `data` network, fail-closed), `compose.prod.yml` (production hardening, **zero published ports**, `no-new-privileges` everywhere), `dokploy_compose_template.yaml` (Stage D, 4 image slots) and its rendering `docker-compose.dokploy.yaml`, `stage_d_fingerprint.envelope` (`manifest_sha256: 7ca49705…`), and the two provisioning contracts `postgres-ssot.env.example` / `redis.env.example`. Confirmed by full-tree search and `git ls-files`: **no `Dockerfile` and no `.dockerignore` exist anywhere in the repository**, and Traefik/Dokploy ingress is deliberately uncommitted (vendor-neutral gateway-attach contract on the `frontend`/`edge` networks). **§41:** every credential is `${VAR:?}` and the refusal was **proven live**, not asserted — `validate_staging_compose.py` rc=0 (*"fail-closed proven for all 6 deploy secrets"*, digest pins, exposure model, network isolation, volumes, 30-variable env contract) and `validate_dokploy_runtime.py --gate` rc=0 (10 refusal cases, `GATE VERIFIED`). Three honest caveats recorded: the `wordpress` healthcheck is a **constant-true no-op** (`php -r "exit(0);"`) used by nothing as a gate; the `media` healthcheck (`mc ready local`) probably **cannot converge** because `mc` is the MinIO *client* and absent from the server image (unverifiable here — no Docker daemon; flagged as *needs verification*, never a confirmed defect); and `restart: unless-stopped` restarts on **exit, not on health failure**, so nothing self-heals an unhealthy-but-alive container. **Env surface:** `git ls-files` tracks only `.example`/`.template` files — no `.env*` has ever entered a commit; a value-shaped scan of all six tracked env files returned 4 non-secret hits (a host, a port, a host:port and a REST namespace); `control-plane/.env.local` is **untouched** (md5 `5f5baf669ba3e725494a8a429869bc31`) and gitignored at `control-plane/.gitignore:10`. **Gaps ranked:** **G-1 (High)** the D-171 control plane has **no container manifest of any kind** — no Dockerfile, no compose service, no health route, no `output: 'standalone'`; **G-2 (High)** the rendered Stage D manifest carries **placeholder digests** (`aaaa…`/`bbbb…`/`cccc…`/`dddd…`) and is therefore not deployable as-is; G-3 no `.dockerignore`; G-4 ingress uncommitted **by design** (a cutover *step*, not a defect); G-5/G-6 the two healthcheck caveats; G-7 no health-based restart; G-8 the rendered manifest still carries the template's *"TEMPLATE, not a deployable manifest"* header; G-9 no manifest entry for the probe **sidecar** (`127.0.0.1:8088`), so staging renders fail-closed «بدون داده» until one exists. **Topology caution:** the Stage B stack (wordpress + woodb + canonical-db + n8n + media) and the Stage D target (app-orchestrator + postgres-ssot + redis + telemetry-circuit) are **mutually exclusive as written** — the Stage D generator fails any service-set drift, so they are separate deployment targets, not an evolution. **Gates re-run this pass, all exit 0:** `npm test` **89/89** (17 suites, 0 fail, 0 skipped), `typecheck`, `lint`, `check:contrast` (82 files, 52/52 pairings), `check:live-verdicts` (30/30), `check:view-isolation` (7/7 routes, **0 leaks**; the dev server was restarted for it — launchd `com.freebuff.preview-b7576189`, `next dev --webpack`), `build` (`✓ Compiled successfully`, route table unchanged), plus `/` → **307 /dashboard** and the four 404s. **No fix was applied:** G-1 is an architecture decision reserved to the owner (§3/§4) and the rest are out-of-scope manifest mutations; the deliverable is `docs/deployment/dokploy-deployment-readiness-report.md`. Zero-mutation confirmed by re-hashing all 13 audited artifacts identically. Gates still open and unchanged: production activation, any provisioning or live credential, and owner review of each phase completion record (D-139/D-045).

**Dokploy Stage B — local stack manifest repair & infra-gated battery verification — reconciliation 2026-10-07 (append-only per PROJECT_RULES §2.1; commit `e09e83d`):** the owner directive (Mohammad) ordered the local-first (D-053) repair before any staging/Dokploy step: fix the `media` healthcheck defect recorded above, bring the local Compose stack up, and convert the infra-gated SKIPs in `local/tests/` into real PASSes, without touching the D-171 control-plane container setup. **Environment re-probe (never assumed):** the Docker daemon was **absent** (Colima `Stopped`) — started with `colima start --runtime docker` → server/client **29.5.2 / 29.8.0** on Ubuntu 24.04.4 LTS (overlayfs); the control-plane dev server on `:3000` (pid 1255) was already healthy. **The recorded caveat was disproven on its own premise, and the real defect condition was found instead.** The Phase B note said `mc ready local` *probably cannot converge* because `mc` is the MinIO **client** and absent from the server image — **that is false**: `minio/minio:latest` ships `/usr/bin/mc` (RELEASE.2025-08-13T08-35-41Z) **and** `curl`, and `mc ready local` returns **rc=0, «The cluster 'local' is ready»**, because mc's **compiled-in default config** already defines a `local` alias → `http://localhost:9000` — no alias is configured by the manifest and **no config file exists** on a clean container (`MC_CONFIG_DIR=/tmp/.mc` and `/root/.mc` both absent). Probing under the manifest's **exact** env (`MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD` set) still converges healthy through Docker's own health engine. The **genuine** defect condition is a **hardened rootfs**: with `read_only: true` the probe fails **rc=1 forever** — `mc: <ERROR> Unable to save new mc config. mkdir /tmp/.mc: read-only file system` — because mc must materialise its config dir on first use. `compose.prod.yml` gives `media` exactly that posture (**`read_only: true`**, verified on disk), so **that manifest's media healthcheck can never converge** (G-6 upgraded from *needs verification* to **confirmed**); the **local** manifest has no `read_only`, so the defect was unobservable locally — recorded as *not reproducible in the local posture*, never silently "fixed" as though it had reproduced. **Repair applied to the local manifest only** (D-054; the control-plane container setup was not touched, as instructed): the probe is now the server's own liveness endpoint, `curl -fsS -o /dev/null http://127.0.0.1:9000/minio/health/live || exit 1` — no config write, no implicit alias, no new project dependency (`curl` ships in the image). Proven through Docker's real health engine under **both** a writable rootfs (healthy) and `--read-only` (healthy, where `mc` fails), and all three MinIO health endpoints flip `200` together only once the server serves HTTP (no premature healthy). **Exposure verified:** `docker compose config` VALID; 5 published ports, **every one `127.0.0.1`** — canonical-db `127.0.0.1:55432 → 5432`, media `19000 → 9000` + `19001 → 9001`, wordpress `18080`, n8n `15678`; `mock-woo` still `profiles: [deferred]`. **Stack:** `docker compose -f local/infra/docker-compose.yml up -d` rc=0 → **5/5 healthy** (wordpress, woodb, canonical-db, n8n, media — media healthy via the repaired probe); `apply_schema.py` rc=0 (schemas `canonical,events,provenance,registry,seed`). **Infra-gated SKIPs → real PASSes:** `test_phase21_qa` **22 tests / OK / 0 skipped / rc=0**, including both `test_live_pg_abort_leaves_no_succeeded_row` and `test_live_pg_slot_lock_race_key_isolation` (previously `skipUnless`); `test_stage_e_cutover`'s **clean-tree GO pin** (`AttestationComposition.test_clean_tree_reports_go_not_dirty`) now runs and reports **ok** (previously SKIP) — exercised on a **clean tree at `e09e83d`**, not waived. **Both D-138 DR legs are now assessable and RECOVERED — EV-BAC-001 positive:** transactional drill ≈4 s (13 events, restore verified, 0 collateral rows) and decision-ledger drill ≈100 s (chain 2392 rows, head `be6f4bab…`, atomic full-chain round-trip, decided-vs-happened 1632 decisions / 353 approvals, attested off-host copy `c5/c5d364a6…`), which **clears the `BAC-001` launch blocker** that the Phase B pass recorded as absent-environment; **`MON-001` remains open** (no sidecar/ingress surface). **Operational consequence recorded honestly:** with infra live, every V-01/attestation invocation now performs **both DR legs (~105 s)**, so `test_stage_e_cutover` costs roughly 10–12 min instead of the 0.5 s it took while the stack was down — a wall-clock consequence of producing real evidence, not a defect. **Regression gates, all rc=0:** `npm test` **89/89** (17 suites, 0 fail, 0 skipped), `typecheck`, and the fail-closed validators `validate_staging_compose.py` (**VALID** — 5 services, 6 secrets proven refusing) and `validate_dokploy_runtime.py --gate` (**GATE VERIFIED** — 13 refusal/readiness cases). **Deliberately not repaired (scope):** the same `mc ready local` probe still sits in `compose.staging.yml:156` (no `read_only` there, so it converges) and `compose.prod.yml:205` (**confirmed non-converging** under its `read_only: true`) — propagating the fix to the staging/production manifests is a separate owner-approved change; G-1…G-9 otherwise stand unchanged, as do the `wordpress` constant-true no-op healthcheck and the absence of health-based restart.

**Dokploy Stage B — full local battery closure & the pre-existing D-116 sweep finding — reconciliation 2026-10-08 (append-only per PROJECT_RULES §2.1; commits `e09e83d` + `874f3e4`):** the repair recorded in the paragraph above was re-verified end to end after the host runtime was lost and restarted. **Environment re-probe:** Colima reported `Stopped`; `colima start --runtime docker` brought the daemon back (server/client **29.5.2 / 29.8.0**), `docker compose -f local/infra/docker-compose.yml up -d` rc=0, and the stack reached **5/5 healthy** by poll 5 (~25 s) — `engine-local-minio` healthy through the **repaired** probe (`failingstreak=0`, health-log `rc=0` ×3, `curl` silent by design), `/minio/health/{live,ready,cluster}` → **200** and console `:19001` → **200**. **Exposure unchanged and loopback-only:** all 5 published ports are `127.0.0.1` (canonical-db `55432→5432`, media `19000→9000` + `19001→9001`, n8n `15678→5678`, wordpress `18080→80`); PostgreSQL **16.15** answered host-side on `127.0.0.1:55432`; `apply_schema.py` rc=0 (*"Schema applied (idempotent)."*) — **idempotency re-proven against a persisted volume** (17 schemas already present and unchanged, not a fresh-database artifact). **Canonical full battery, run to completion on a clean committed tree:** `python3 -u -m unittest discover -s local/tests -p "test_*.py" -v` → **`Ran 2452 tests in 3074.863s` — 2451 pass / 1 fail / 0 skipped / 0 errors** (rc=1). **Zero skips is the headline invariant:** every gate that previously short-circuited now ran against live infrastructure — 26 `stack_up()`-gated modules plus `test_phase21_qa` (live PG) and `test_dokploy_runtime` (daemon), i.e. **23 live classes** (`TestM4LivePgE2E` in phases 11–20 and 22–23, `TestT5BackendParityLivePg`, `TestPhase25LivePgE2E`, `TestPhase26LivePgE2E`, `TestPhase26ResilienceDrillLivePgE2E`, `TestDecisionLedgerLivePgE2E`, `TestUnifiedAttestationLivePgE2E`, `TestLivePgReplayStore` (Stage G), `TestLiveCycles` (Phase 6), `TestHealthScriptLiveReadOnly` (Stage H), `TestDep04LiveWiring` (Stage D)). The previously-skipped pins are now **real, executed PASSes**: `test_live_pg_abort_leaves_no_succeeded_row` **ok**, `test_live_pg_slot_lock_race_key_isolation` **ok**, and the **clean-tree GO pin** `AttestationComposition.test_clean_tree_reports_go_not_dirty` **ok** on the clean committed tree at `874f3e4`, together with its negative twin `test_dirty_tree_reports_dirty_not_no_go` **ok** — the GO verdict is therefore attested on a genuinely clean tree, not waived. **The single failure is pre-existing, source-level, and provably independent of this workstream:** `test_full_security_sweep_clean (test_phase20_security.TestM4Sweep)`. The D-116 sweep (`local/canonical/security_worker.py:397`) scans `local/canonical` **and** `local/tests`; its `ast.findings` bucket holds exactly **one** entry — `local/tests/test_phase21_qa.py:147` `import socket` (`network_socket`, the `_live_postgres_available()` TCP probe) — while the harness's **62** `import subprocess` occurrences are tolerated in the separate `test_tooling` bucket. `entropy`, `bounds` and `channel_isolation` are all **clean**, so `clean=False` is driven solely by that one classification. **Independence proof (evidence, not assertion):** the flagged line exists **verbatim at `c43a996`**, the commit preceding this workstream (introduced by `d7febff`, 2026-10-07), and this workstream's entire diff (`c43a996..HEAD`) contains **0 `.py` files** (`DECISIONS.md`, `TODO.md`, `local/infra/docker-compose.yml` only) while the sweep reads Python sources only — the outcome is byte-identical with or without the repair, and is **not** an effect of the stack being up. **Not repaired, deliberately (§4/§42):** reclassifying test-harness `import socket` as tolerated tooling is a **security-policy semantics** change that belongs to the owner; the assertion was **not** weakened, the scan was **not** narrowed, and the finding is recorded rather than silenced. **Correction of the interrupted pass:** the earlier battery killed at marker 1105 with 0 failures was **incomplete, not green** — discovery had not yet reached test index 1395 — and is superseded by this run. **Regression gates re-verified after the repair, all rc=0:** `npm test` **89/89** (17 suites, 0 fail, 0 skipped), `npm run typecheck`, `validate_staging_compose.py` **VALID** (5 services, 6 deploy secrets proven refusing, 30-variable env contract) and `validate_dokploy_runtime.py --gate` **GATE VERIFIED** (13 refusal/readiness cases). **Still open:** `MON-001` (no sidecar/ingress surface), the `compose.prod.yml:205` media probe (**confirmed non-converging** under `read_only: true`), the D-116 classification ruling, and production activation (D-139).

**D-116 harness classification ruling — `import socket` inside `local/tests/` is harness tooling, not a network breach — 2026-10-08 (owner-directed; append-only per PROJECT_RULES §2.1):** the closing item of the paragraph above was ruled on the same day. The D-116 extended AST sweep's tolerated bucket — until now process-control only (`process_escape`/`os_system`/`os_popen`, the Phase 5 Node/psql tooling) — now also covers a **`network_socket` finding confined to a `tests/` path**, because a harness legitimately opens a TCP socket to decide whether live PostgreSQL is reachable (`test_phase21_qa._live_postgres_available`). **The application-code boundary is untouched — proven, not asserted:** one identical source file (`import socket` + `import subprocess`) swept under a canonical path reports `clean=False, findings=['network_socket','process_escape']`, while the same bytes under a `tests/` path report `clean=True, findings=[], test_tooling=['network_socket','process_escape']` — the tolerance keys on a `tests/` path segment, so no file under `local/canonical/` can reach it. **Deliberately narrow:** `network_library` (`requests`/`urllib`/`urllib3`/`httpx`/`http.client`/`ftplib`/`telnetlib`/`smtplib`) is **excluded** from the tolerance, so an HTTP client in a harness is still a hard finding and the allowance cannot hide an outbound data channel; the `ctl-ast-sweep` control still claims only *"extended AST detectors over canonical modules"* and its test artifact scopes the sweep to `local/canonical`, which remains strict, as does the V-01 attestation's own canonical-only `ast_sweep`. **Implementation:** the private kind set was renamed `_TEST_ALLOWED_PROCESS` → `_TEST_ALLOWED_KINDS` and gained `network_socket` (`local/canonical/security_worker.py`); the tolerated finding is still **recorded** in its own bucket — reclassified, never suppressed. **Verification (single-suite, per owner directive — the 51-minute battery was deliberately NOT re-run):** `python3 -m unittest local/tests/test_phase20_security.py` → **Ran 33 tests / OK / rc=0**, with the previously failing `test_full_security_sweep_clean ... ok` and all five live-PG E2E tests executed (0 skipped); the sweep called directly on the repository returns **`clean=True`, `findings=[]`, `test_tooling=63`** (62 `process_escape` + 1 `network_socket`), with `entropy`, `bounds` and `channel_isolation` all clean; `test_phase21_qa` (the file whose socket use motivated the ruling) 22/22 OK; and the fast baseline gates `npm test` **89/89** (17 suites, 0 fail, 0 skipped) plus `typecheck` rc=0. **Scope remark recorded rather than silently widened:** the tolerance keys on a `tests/` path segment, so a hypothetical `tests/` directory *inside* `local/canonical` would qualify — no such directory exists (`find local/canonical -type d -name tests` → none) and the identical pre-existing semantics already applied to `subprocess`; not changed here. **Still open:** `MON-001` (no sidecar/ingress surface), the `compose.prod.yml:205` media probe (**confirmed non-converging** under `read_only: true`), and production activation (D-139).

**D-116 harness-tolerance boundary pin + control-plane container spec — 2026-10-08 (append-only per PROJECT_RULES §2.1):** the ruling recorded above is now pinned by **tests**, not prose. `local/tests/test_phase20_security.py::TestM4Sweep` gained five hermetic pins (throwaway temp trees, no repository fixtures): one identical source file is a **hard finding** (`network_socket` + `process_escape`) under a canonical path and **tolerated-but-recorded** under a `tests/` path; `network_library` (an HTTP client) stays a **hard finding even inside tests**; the tolerance keys on an exact `tests/` segment, so a lookalike `tests_extra/` directory is still refused; and the repository's own live-PG socket probe must stay **recorded in `test_tooling` — never dropped**. Suite result on this tree: `python3 -m unittest local/tests/test_phase20_security.py` → **Ran 38 tests / OK / rc=0 in ~6 s** (was 33; the five live-PG E2E tests still execute), so the single failure of the 2451/2452 battery now has a regression guard. **Container spec authored — specification only, no manifest committed:** `docs/deployment/control-plane-container-spec.md` defines the G-1 artifact with measured evidence rather than intent — base `node:20-alpine` **46.8 MiB** pinned to the multi-arch **OCI index** digest `sha256:fb4cd12c…` (registry-verified, amd64 + arm64 children), standalone payload **49 MB + 880 KB static** against 501 MB of `node_modules`, and that payload proven to serve **all 8 routes under `read_only: true` + `cap_drop: ALL` + `no-new-privileges` as non-root** with a `node -e fetch` healthcheck converging to **healthy** through Docker's own health engine (`touch /app/x` → *Read-only file system*). **Blocking finding for the Dokploy seam:** Stage D renders **exactly four digest-pinned image slots** and fails the whole render on any leftover `{{…}}` (`unresolved template slots remain — fail closed`), while `edge` attachment is exclusive to `app-orchestrator` (F-3) — so a control-plane slot **cannot** be added by editing the template alone, and doing so also amends edge exclusivity. Route A (a separate Dokploy application mirroring Stage D's posture: digest pin, zero published ports, read_only, cap_drop ALL, ceilings, fail-closed `${VAR:?}` env) is recommended and leaves the pinned contracts and their tests intact; Route B (extend Stage D) needs an explicit owner ruling. **Open owner decisions:** authorize `control-plane/Dockerfile` + `.dockerignore` (G-1), add the `/api/health` route (none exists — zero route handlers today), choose Route A vs B, and decide the unused 27 MB sharp/@img trim (`next/image` is imported nowhere).

**G-1 authorized and the control-plane container materialized — 2026-10-08 (owner-authorized; append-only per PROJECT_RULES §2.1):** the container architecture reserved in the paragraph above was released by the owner, and the spec's Route A was executed (separate Dokploy application — **no Stage D change, no fifth slot, no F-3 amendment**). Materialized: `control-plane/Dockerfile` (three stages, base pinned to the multi-arch **OCI index** digest `sha256:fb4cd12c…`, lockfile-only dependency layer, `USER node`, `EXPOSE ${PORT}`, and a `node -e fetch` healthcheck that needs no shell utility), `control-plane/.dockerignore` (keeps the 500 MB `node_modules` out of the context and every `.env*` out of the layers, D-124), `control-plane/src/app/api/health/route.ts` (dependency-free, `force-dynamic`, minimal `{"status":"ok"}` body with `no-store`, disclosing no version or probe state), and `output: 'standalone'` in `next.config.mjs`. **Measured build:** `docker build -t control-plane:verify control-plane` → success; the image adds **98.8 MB of unique layers** on top of the shared base and occupies **293 MB on disk** — the spec's §7.1 table was corrected in place because its first revision mixed a *compressed* base figure (46.8 MiB) with *unpacked* payload figures and under-stated the disk footprint ~3×. **Measured hardened run** (`--read-only --cap-drop ALL --security-opt no-new-privileges:true -u node`, no tmpfs, loopback port only): `/` **307**, all seven pages **200**, `/api/health` **200** with `cache-control: no-store`; `id` → **uid=1000(node)**; `touch /app/x` → **Read-only file system**; and the image's own built-in healthcheck reached **healthy** through Docker's health engine with **rc=0 ×5** and `failingstreak=0`. Probe container removed; the local stack stayed **5/5 healthy** and the dev server on `:3000` kept serving (**200**). **Gates:** `npm test` **89/89** (17 suites, 0 skipped), `typecheck` rc=0, and the 38-test D-116 security suite **38/38 OK in 6 s**. **Still open:** the image is **not pushed to any registry** (no registry credentials exist; a Dokploy deploy needs a digest-pinned reference), the Route A compose/application manifest itself is not authored, the probes are still unwired (mock data), and the unused 27 MB sharp payload is undecided. `public/` does not exist yet, so its `COPY` stays commented out.

**Deployment-environment inspection + Route A manifest — 2026-10-08 (append-only per PROJECT_RULES §2.1):** the registry/Dokploy surface was inspected instead of assumed, and the result is **Case B — no registry credentials exist**. `~/.docker/config.json` carries **zero auth entries** (keys `auths` + `currentContext`, no `credsStore`, no `credHelpers`), the `docker-credential-osxkeychain` helper is absent, `GITHUB_TOKEN`/`GH_TOKEN`/`CR_PAT`/`DOCKERHUB_TOKEN`/`DOCKER_PASSWORD`/`REGISTRY_TOKEN`/`GHCR_TOKEN` are all **unset**, and the `gh` CLI is not installed; the repository itself configures **no** staging host or registry endpoint (Stage D injects images through its four `${VAR:?}`-style slots at deploy time, and its rendered manifest still carries placeholder digests, G-2). **No secret value was read or printed** — discovery reported key names, presence and helper availability only. **Consequence, per Case B:** nothing was pushed. `control-plane:verify` stays local, and the manifest pins its **LOCAL-ONLY** digest — Docker records the image's config digest as the local `RepoDigest`, `control-plane@sha256:90ea787726ccfe8f5202eeedbfb7df0e672208ac11c45a6a138871d60d513904` — with the `ghcr.io/mohammadmahan/control-plane@sha256:<registry digest>` form documented as the replacement once a push happens. The push is blocked on a **missing owner grant (registry credentials)**, not on code. **Route A manifest materialized:** `docs/deployment/dokploy-control-plane.compose.yaml` — placed under `docs/deployment/` deliberately, so the Stage D generator/test directory is not perturbed by a file it might glob. It mirrors Stage D key-for-key (`read_only: true`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`, `user: "1000:1000"`, `mem_limit: 512m`, `cpus: 1.0`, `restart: unless-stopped`, zero published ports, **no volumes**, a bounded `tmpfs`, the `node -e fetch /api/health` healthcheck, and an `edge`-only network with **ingress deliberately absent**, G-4) and declares every injected value as a strict `${VAR:?}` reference — no value, secret or otherwise, exists in the file. **Fail-closed proven live:** `docker compose config` **refuses** (rc=1) without `CONTROL_PLANE_IMAGE`/`CP_PROBE_ENDPOINTS`/`CP_PROBE_TOKENS`, naming all three, and renders cleanly with them; 15 structural assertions on the rendered config pass (no `ports:`, read_only, cap_drop ALL, no-new-privileges, uid:gid, ceilings, `edge`-only, digest-pinned image, no `CP_*_SCENARIO` leakage) — one first-pass assertion was a **false negative of my own check**: `mem_limit` renders as the string `"536870912"` (exactly 512 MiB), so the manifest was right and the comparison was wrong. **The manifest was then executed as written:** `docker compose -p cp-route-a up -d` with the local pin → container **healthy** via the compose healthcheck (poll 3), in-container `fetch` of `/api/health` → `{"status":"ok"}`, runtime identity `uid=1000(node)`, `docker port` → **empty** (the `ps` column shows the image's `EXPOSE` metadata, never a host mapping), and teardown left no container and no network behind. **Validators:** `validate_staging_compose.py` **VALID** rc=0 and `validate_dokploy_runtime.py --gate` **GATE VERIFIED** rc=0 — noting honestly that the staging validator is hard-coded to `local/infra/compose.staging.yml`, so **no repo validator covers an arbitrary manifest**; the compose render, the assertions and the live run stand in for it. **Gates:** `npm test` **89/89**, `typecheck` rc=0, D-116 security suite **38/38 OK in 6 s**. **Still open:** the registry credential grant (push + replace the local placeholder digest), Traefik routing labels (an operator step by design, G-4), and probe endpoints remain unwired (`{}` supplied locally), so the dashboard still renders mock data.

**Route A manifest validation gate — 2026-10-08 (append-only per PROJECT_RULES §2.1):** the gap recorded in the paragraph above — *"no repo validator covers an arbitrary manifest"* — is now closed by a **new, narrowly scoped gate**, `local/scripts/validate_route_a_manifest.py`, plus its proof-of-teeth suite `local/tests/test_route_a_manifest_gate.py`. The gate **reads `docs/deployment/dokploy-control-plane.compose.yaml` and only that file**; it is **not** `validate_staging_compose.py`, and that validator was **not extended** — it stays hard-coded to `local/infra/compose.staging.yml`, so a green run of it remains no evidence about Route A. It resolves the manifest through `docker compose config` (client-side; exit code 2 — never a silent pass — when the docker CLI or compose plugin is absent) and pins the approved Route A invariants fail-closed: **R-A1** schema; **R-A2** each of `CONTROL_PLANE_IMAGE` / `CP_PROBE_ENDPOINTS` / `CP_PROBE_TOKENS` is declared in the strict `${VAR:?reason}` form **and** individually makes resolution REFUSE when absent (three independent re-resolutions with the one variable dropped, so a declared-but-not-required variable is caught); **R-A3** zero published ports, no volumes, `edge`-only; **R-A4** `read_only: true`, non-root `user "1000:1000"`, `cap_drop: [ALL]`, `no-new-privileges:true`, an explicit restart policy, and bounded resources (`mem_limit` > 0 and ≤ 2 GiB **and** `cpus` > 0 and ≤ 4); **R-A5** the healthcheck targets `/api/health` through `node -e` and is refused if it depends on `wget`/`curl` (a hardened read-only rootfs and a base-image swap would break it); **R-A6** the image reference must be immutable (`@sha256:` + 64 lowercase hex) — a mutable tag is refused, and a reference with **no registry host** is classified `LOCAL_FIXTURE`, accepted only for local development and **refused by `--require-deployable`**, because a local `RepoDigest` is **never evidence of a published OCI manifest digest**; **R-A7** no `CP_*_SCENARIO` mock switch in the deployed environment. **The gate has teeth — proven, not asserted:** `python3 -m unittest local/tests/test_route_a_manifest_gate.py -v` → **Ran 10 tests / OK / rc=0 in 3.1 s**, driving nine **negative mutations of the real manifest text** — `read_only` removed, a published port added, a mutable tag as the image, the non-strict `${VAR}` form, a root user, `cap_drop` removed, `mem_limit` removed, a volume added, and the healthcheck repointed away from `/api/health` — each of which the gate **refuses with its own specific finding**, while a companion test proves every mutant still **resolves** (so each refusal is a refusal of the weakened invariant, not of an unparsable file) and the mutation helper asserts the text actually changed (so the suite cannot drift away from the artifact it claims to guard). The suite also pins the positive path, the `--require-deployable` refusal of the local fixture, acceptance of a registry-pinned digest, refusal of a mutable `--image` value, and the documented CLI exit codes (`0` valid / `1` refusal / `2` environment). **Re-run exactly as an operator runs it:** default → **rc=0**, ~19 `[OK]` findings, an explicit `[NOTE]` that the local fixture digest *"is NOT evidence of a published OCI manifest digest"*, `=== VALID ===`; `--require-deployable` → **rc=1**, `[FAIL] … local development fixture`, `=== REFUSED: no published OCI manifest digest ===`. **Directly relevant existing suites re-run** (the new test module lives in a D-116-scanned directory): `local/tests/test_phase20_security.py` **38/38 OK** (~6 s, so the D-116 entropy/AST sweeps stay clean) and `local/tests/test_deployment_staging_manifest.py` **26/26 OK**. **Unchanged by design and verified so:** the Stage D generator, its four digest-pinned slots and `edge` exclusivity (F-3), the registry-credentials surface, the Dokploy server configuration, and the live probe wiring were **not touched** — this work adds one validator and one test module, so **no architectural deviation was needed and no owner ruling was required**. **Still open (blocked, not failed):** the registry credential grant (the manifest keeps its documented local placeholder digest), Traefik routing labels (an operator step by design, G-4), probe endpoints remain unwired (`{}` supplied locally) so the dashboard still renders mock data, `MON-001`, the `compose.prod.yml:205` non-converging media probe, and production activation (D-139). **No image was published and no deployment was attempted.**

**Route A manifest gate — pipeline wiring & container hardening verification — 2026-10-08 (append-only per PROJECT_RULES §2.1):** the gate added in the paragraph above is now **wired into the pipeline that actually exists**, and the container was verified end to end in local mode. **Automation reconnaissance (by inspection, not assumption):** this repository has **no CI and no pre-commit framework** — there is no `.github/`, `.gitlab-ci.yml`, `.circleci/`, `Jenkinsfile`, `Makefile`, `justfile` or `.pre-commit-config.yaml`, and `.git/hooks/` holds only the `.sample` files every clone ships — so **no CI system was invented**. The primary automated pipeline is the canonical battery `python3 -m unittest discover -s local/tests -p "test_*.py"`, and it already reaches the gate: a **load-only** discovery (nothing executed) reports **2467 tests across 485 classes**, the gate's **10** among them (`test_route_a_manifest_gate.TestRouteAManifestFixture` + `TestRouteAManifestGate`). **The wiring is now explicit and self-proving:** `local/tests/test_route_a_manifest_pipeline.py` is itself a battery member and it (a) asserts the canonical discovery pattern collects the gate suite and pins its census at 10, with a **sensitivity control** — the same discovery under a non-matching pattern must collect nothing, so the assertion cannot pass from a hard-coded list; (b) executes the gate **as an operator runs it** (subprocess, repository root, `CONTROL_PLANE_IMAGE` removed from the inherited environment) and requires **rc=0**, `=== VALID ===`, the explicit local-fixture `[NOTE]`, and no `=== REFUSED`; (c) pins that the deployable requirement is **opt-in only** — fixture fallback, local-style digest and registry-style digest are all green **without** the flag, while `--require-deployable` alone refuses the fixture (rc=1); and (d) scans every automatic surface (all `local/tests/test_*.py`, installed git hooks, `control-plane/package.json` scripts) and requires that **no surface other than the Route A files passes the boundary flag**, again with a sensitivity control (with the allow-list removed the scan must see the flag in the gate suite, so an empty result means *absent*, not *blind*). **Deployment boundary, reported honestly:** **no formal release/deployment script for Route A exists** (the Stage C–H chain targets the Stage D stack, and the repository has no root-level runner), so there is **no automated boundary at which the flag could be required**; the requirement is carried by the manifest header ("Before ANY remote deployment it must be replaced by the digest a push produces"), by the gate's refusal semantics, and by the pin that the standard run must never require it. A future Route A release script must call the gate with `--require-deployable`; that contract is **recorded rather than invented as a new script**. **Container hardening verification (local mode, the Route A manifest executed as written):** pinned to the local fixture digest `control-plane@sha256:90ea7877…` — first proven identical to `docker image inspect` (image-level user `node`, overridden by the manifest's `user`) — `docker compose -p cp-route-a-verify up -d` produced a container **running**, `Restarting=false`, **restart_count 0**, **health `healthy`**, **failing_streak 0** and five consecutive healthcheck exit codes **`0 0 0 0 0`**. **Structural proof (`docker inspect`):** `Config.User="1000:1000"`, `ReadonlyRootfs=true`, `CapDrop=["ALL"]`, `SecurityOpt=["no-new-privileges:true"]`, `Privileged=false`, `Memory=536870912` (512 MiB), `NanoCpus=1000000000` (1.0 CPU), `PortBindings={}`, `Binds=null`, the only mount `tmpfs:/tmp`, and exactly one network (`cp-route-a-verify_edge`). **Runtime proof (inside the container):** `id` → **uid=1000(node) gid=1000(node)**; `touch /app/probe` → **Read-only file system**; `CapInh`/`CapPrm`/`CapEff`/`CapBnd` all **`0000000000000000`** (every capability dropped, bounding set included); `fetch('http://127.0.0.1:3000/api/health')` → **200**, `cache-control: no-store`, body `{"status":"ok"}`. **No host port bound or leaked:** `docker port` → empty and `NetworkSettings.Ports` = `{"3000/tcp":null}` — the image's `EXPOSE` metadata, never a host mapping; the container publishes nothing, so no unapproved listener can exist. **Boot cleanliness:** the log holds `▲ Next.js 16.3.8` and `✓ Ready in 0ms`, and a case-insensitive scan for `error|fatal|unhandled|exception|warn` over the whole log returns **0** matches. **Teardown:** `docker compose -p cp-route-a-verify down --remove-orphans` removed the container and the network, and the residue check reports **0 containers / 0 networks / 0 volumes**; the pre-existing `engine-local`/`engine-staging` stacks were left running with **0 of their 10 containers unhealthy**, and the local fixture image is still present. **Verification runs:** the two Route A suites together **14/14 OK (rc=0)** and the D-116 security suite **38/38 OK (~6 s)** — the new module lives in a scanned directory and adds no entropy or AST finding. **Correction recorded:** the previous commit's append helper ran twice against `DECISIONS.md` and **duplicated** the gate paragraph in ledger rows 43 and 72; the duplication was removed by a strict rebuild from the pre-change backup, which proves **only those two lines changed** and preserves the original text exactly once — recorded rather than silently rewritten. **Constraints held:** nothing was pushed to any registry, no credential/host/token was requested or injected, and the Stage D generator, topology tuples, F-3 edge exclusivity, registry-credentials surface and Dokploy server configuration are **untouched** (the diff is one new test module plus the two governance files). **Still blocked:** the registry credential grant (a deployable digest does not exist), Traefik ingress labels (G-4), probe endpoints unwired (`{}`), `MON-001`, the `compose.prod.yml:205` media probe, and production activation (D-139).

### Phase 27.9 — View State Management & Header Dual-View Switcher — **IMPLEMENTED & VERIFIED (committed in `68b8d5b`)**

Owner directive 2026-10-05 (Dual-View Architecture, D-171 amendment).

- [x] Single view-state source with `BUSINESS` (default) and
      `TECHNICAL` modes; a clean session resolves to `BUSINESS`
- [x] Accessible in-header switcher (`aria-pressed`, live region,
      focus ring, ≥ 44×44 target, ≥ 3:1 control contrast)
- [x] Preference persisted client-side and restored after reload;
      no server session, no credential, no new connection
- [x] Acceptance: both views render independently; reload restores
      the chosen view; a clean session defaults to Business
- Evidence (2026-10-06): `npm run typecheck`, `npm run lint`,
      `npm run check:contrast` (52/52 pairings), `npm run build`
      (route table unchanged) and `npm run check:live-verdicts`
      (30/30) all exit 0; browser-verified toggle, reload
      persistence, fail-closed fallback on a corrupt token and on a
      throwing `localStorage`, zero layout shift, no console errors.
      **Uncommitted — the owner's commit decision is pending.**
      *(Superseded 2026-10-07: committed in `68b8d5b` and pushed to
      `origin/main`.)*

### Phase 27.10 — Dual Navigation Shell (Contextual Sidebar) — **IMPLEMENTED & VERIFIED (committed in `68b8d5b`)**

- [x] Business view shows a short, task-oriented Persian sidebar;
      the technical view keeps the full operational list
- [x] `aria-current` tracks the active route in both shells, and the
      corresponding route is kept when the view is switched
- [x] Acceptance: each view carries its own navigation; no
      technical surface is deleted — only contextualized/hidden in
      Business; the active route is always explicit
- Evidence (2026-10-06): `npm run typecheck`, `npm run lint`,
      `npm run check:contrast`, `npm run build` and
      `npm run check:live-verdicts` all exit 0; both nav sets render
      in the first paint (CSS gate on the pre-paint `data-view-mode`
      attribute — no flash, no hydration mismatch) and the inactive
      set is `display:none` (not focusable, absent from the a11y
      tree); switching views keeps the URL and the active row, the
      off-view active route stays explicit through a «صفحهٔ جاری»
      entry, no route was added/renamed/removed, and the pending
      badge tracks its HITL source (`busy` ⇒ 5, unrecognised ⇒ no
      badge). **Uncommitted — the owner's commit decision is
      pending.** *(Superseded 2026-10-07: committed in `68b8d5b` and
      pushed to `origin/main`.)*

### Phase 27.11 — Persian Localization & Micro-Help Tooltip Integration — **IMPLEMENTED & VERIFIED (committed in `68b8d5b`, owner-scoped to the shell + switcher)**

- [x] Business-view copy in plain Persian with zero unexplained IT
      jargon (no container names, ports, HTTP, or stack names)
- [x] Explanatory tooltips on every core card/table, reachable by
      keyboard and screen reader, with an accessible label and SVG
      icon (D-171 §3.5 — no emoji as a structural icon)
- [x] Persian numerals in narrative text and Latin numerals in
      identifiers/SKU/raw amounts (D-171 §3.1)
- [x] Acceptance: no unexplained technical text in Business; every
      core card has a reachable tooltip; typography rules honored
- Evidence (2026-10-06): micro-help tooltips (hover + keyboard
      focus, `aria-describedby`, token-only) on all five Business
      sidebar items, the «صفحهٔ جاری» entry, all seven technical
      entries, both switcher segments — and, added by 27.12, a help
      button on every metric of every Business card; 114 ezafe
      renderings corrected («صفحه‌ی» → «صفحهٔ»), 0 remaining on any
      rendered route; zero forbidden jargon in the Business
      navigation on all seven routes; the six ezafe forms inside the
      protected probe seam (`src/lib/probes/verdict.ts`) are
      deliberately untouched; `typecheck`, `lint`, `check:contrast`
      (52/52), `build` and `check:live-verdicts` (30/30) all exit 0.
      **Uncommitted — the owner's commit decision is pending.**
      *(Superseded 2026-10-07: committed in `68b8d5b` and pushed to
      `origin/main`.)*

### Phase 27.12 — Aggregate Business Health Badge & Drill-Down Bridge — **IMPLEMENTED & VERIFIED (committed in `68b8d5b`)**

- [x] A single aggregate badge over SAFE / DEGRADED / DOWN / UNKNOWN
      with no raw HTTP code or container id in the Business view
- [x] Fail-closed: the aggregate never hides a worse component
      state; absent evidence renders UNKNOWN, never green (§2.2)
- [x] Drill-down link from the error badge to the matching technical
      diagnostic entry
- [x] Acceptance: the worst component state surfaces in the
      aggregate; UNKNOWN is never green; the drill-down opens the
      matching technical record
- Evidence (2026-10-06): one aggregated Business card on each of
      `/dashboard`, `/automations`, `/hitl-queue`, `/orders` and
      `/inventory`, each derived from that page's OWN snapshot by the
      pure `src/lib/business-summary.ts` (no new data source, no
      fetch); counts render in Persian digits and every card string is
      jargon-guarded at render time; the status ladder surfaces the
      WORST component state and can never be green without a live
      reading (mock ⇒ «نامشخص» + «دادهٔ نمونه», unavailable ⇒ «بدون
      داده»); the guard caught and forced the fix of a real ordering
      bug on the live `/automations` route; MOCK and every
      `*-SCENARIO=bogus` run render 200 with «بدون داده»; the
      drill-down switches the view on the SAME page — URL, scroll
      position and page instance retained, no reload, focus handed to
      the content region; the card is Business-only through the
      approved pre-paint CSS gate, so the technical console is
      byte-identical to 27.8; `typecheck`, `lint`, `check:contrast`
      (52/52), `build` (route table unchanged) and
      `check:live-verdicts` (30/30) all exit 0. **Uncommitted — the
      owner's commit decision is pending.** *(Superseded 2026-10-07:
      committed in `68b8d5b` and pushed to `origin/main`.)*

### Phase 27.13 — Technical Diagnostics View Consolidation (Freeze & Isolate 27.1–27.8 assets) — **IMPLEMENTED & VERIFIED (committed in `68b8d5b`)**

- [x] All 27.1–27.8 assets visible in the technical console:
      container ids, live sidecar probes, latency, HTTP status, trace
      context, payload (redacted), and the D-121 log stream
- [x] No technical asset leaks into the default Business view and no
      asset is deleted or weakened
- [x] Acceptance: the full 27.1–27.8 asset set is present in the
      technical view and absent from Business; the before/after asset
      census is identical
- Isolation uses the SAME approved pre-paint mechanism as 27.9/27.10/
      27.12 (`src/components/ui/view-gate.tsx`: `VIEW_GATE_CLASS` +
      `<TechnicalOnly>`/`<BusinessOnly>`, `display: contents` in the
      active view and `display: none` in the other), so the correct
      surface set is on screen in the FIRST paint — no JS read of the
      view state, no hydration mismatch, no flicker, no layout jump.
      The mechanism, the census and the boundary rules are recorded in
      D-171 §10 and in the D-171 decision row (2026-10-07).
- The census is executable, not documentary:
      `node scripts/check-view-isolation.mjs [--dump] [--explain
      <needle>] [--report <file>]` (dependency-free; needs the running
      dev server; exit 1 on any violation) renders all seven routes and
      proves BOTH directions from the markup — the Business view's
      readable text (INCLUDING `sr-only` text and every accessible
      name/`title`) carries zero technical assets, and every declared
      console asset is still rendered in full — plus census fidelity
      against a per-route manifest.
- Evidence (2026-10-07): 7/7 routes, **0 Business-view leaks**, every
      console asset proof intact (`/dashboard` 4/4, `/automations` 5/5,
      `/hitl-queue` 2/2, `/orders` 1/1, `/inventory` 3/3, `/ai-engine`
      1/1, `/settings` 1/1) with 11/11/8/9/10/5/5 gated surfaces per
      route; `npm run typecheck`, `npm run lint`, `npm run
      check:contrast` (52/52), `npm run build` (route table unchanged:
      `/automations` ƒ, the rest ○) and `npm run check:live-verdicts`
      (30/30) all exit 0; browser-verified in LIGHT **and** DARK —
      Business view 16/16 gated surfaces hidden with the business card
      visible, console 40/40 (inventory) and 16/16 (dashboard) shown
      with the card hidden, cumulative layout shift 0.014 across view +
      theme switching, console clean. **Uncommitted — the owner's commit
      decision is pending.** *(Superseded 2026-10-07: committed in
      `68b8d5b` and pushed to `origin/main`.)*
- Boundary rules frozen this phase (recorded in the D-171 decision
      row): STRUCTURED references a shop owner uses stay readable in
      both views (canonical `ORD-`/`HITL-`/`P#####` record ids, the
      merchant SKU code, `Product ID`, the store platform's own name,
      D-### cross-references, the mandated English status codes beside
      Persian labels), while OPAQUE machine values and developer
      surfaces are console-only (service/container/probe names, probe
      verdicts, latency and units, HTTP/telemetry readings, gate ids and
      matrix, taxonomy/source codes, WooCommerce record numbers, variant
      UUIDs in **both** the full and shortened rendering, trace contexts,
      payload diffs and reasoning logs, override/write gates, route
      machine codes, roadmap phase labels, debug tooling).
- Six real Business-view leaks were found and fixed rather than
      documented away — a shortened variant key was still readable
      because only its full form had been gated; the `GMV`/`AOV`
      acronyms in the `/orders` KPI strip; the English word `sweep` in a
      HITL seed title; the internal roadmap label `Phase 27.x` on
      `/settings` + `/ai-engine`; the transliterated console word
      «کاننیکال» in the `/orders` section description and the order
      drawer's item heading (now «مرجع»); and the Latin word `canonical`
      in the expanded inventory row's lock note. Matching rules were
      added to the gate (roadmap phase ref, finance acronyms, shortened
      opaque key, engineering vocabulary, Persian console
      transliterations) so each class is enforced on every route.
- Honest scope limit of the script: drawers and expanded rows render
      only after an interaction, so they are NOT in the initial markup
      the census walks. They carry the same gates and were verified
      separately in the browser — technical view: inventory expanded row
      + order drawer + HITL drawer show their identifiers, provenance,
      payload diff, reasoning log, logical ids and `sha256`/`trace`
      context in full; Business view: the same surfaces are
      `display: none` and the remaining drawer text is clean (the Latin
      `canonical` leak above was found exactly this way; the Persian
      transliteration class it also exposed is now an explicit rule).

### Phase 27.14 — Security Scrubbing, Accessibility & Smoke Verification Gate — **IMPLEMENTED & VERIFIED (committed in `68b8d5b`)**

- [x] Redaction audit across both views: zero token/secret/
      credential/PAN (D-114/D-124)
- [x] WCAG 2.2 AA verification in both views and both themes
      (contrast, focus, touch targets, color-independent semantics)
- [x] Smoke gate: both views render, the view switch is stable, zero
      console errors, and no fail-closed regression in 27.1–27.8
- [x] Acceptance: redaction audit PASS; accessibility PASS in both
      themes; smoke PASS; the fail-closed guarantees of 27.1–27.8
      remain intact
- Evidence — **regression suite** (2026-10-07, all on the final tree):
      `npm run typecheck` exit 0, `npm run lint` exit 0 **with zero
      warnings**, `npm run check:contrast` 52/52 pairings 0 violations,
      `npm run check:live-verdicts` **30/30**, `npm run build` exit 0
      with an unchanged route table (`/automations` ƒ, the rest ○), and
      `node scripts/check-view-isolation.mjs` **7/7 routes, 0 Business
      leaks, every console proof intact** (4/4, 5/5, 2/2, 1/1, 3/3, 1/1,
      1/1).
- Evidence — **view transition & persistence**: the served HTML carries
      `<html lang="fa" dir="rtl" data-theme="light"
      data-view-mode="business">` (the mandated default) plus an inline
      **synchronous** bootstrap in `<head>` (358 chars before `<body>`,
      not `async`/`defer`/`module`) that reads `control_plane_view_mode`
      and writes `dataset.viewMode` with a `try/catch` fail-closed
      fallback to `business` — so the right view is on screen in the
      first frame. Hard reload measured in both modes: `data-view-mode`
      matches the stored value, the switcher's `aria-pressed` is already
      correct, and **cold-load CLS = 0** (0 layout-shift entries,
      DCL 120 ms); the keyboard view toggle produced **CLS = 0** with no
      reload (`beforeunload` count 0, page instance retained, URL and
      `scrollY` unchanged).
- Evidence — **accessibility**: all seven routes audited in **both
      modes × both themes**; Business view leaks 0 on every route with
      16/16, 11/11, 8/8, 20/20, 40/40, 5/5 and 5/5 gated surfaces hidden
      and the console showing the same counts revealed. Real `Tab`/
      `Shift+Tab` walk on `/inventory`: skip link → BUSINESS → TECHNICAL
      → theme toggle → sidebar, every stop with a visible 2px focus ring
      and **zero stops inside a gated subtree**; the 5–11 focusables that
      exist inside hidden gated subtrees cannot take focus at all
      (programmatic `focus()` probe on every route: no leak). Switcher is
      a `role="group"` labelled «انتخاب نمای صفحه» with `aria-pressed`
      segments described by `role="tooltip"` help (`aria-describedby`),
      and a polite live region announces «نمای مدیریت فروشگاه فعال
      است» / «کنسول زیرساخت فعال است»; keyboard activation (Enter) of a
      segment switches the view without a reload.
- Evidence — **security / fail-closed**: no cookies, no iframes, no
      `CP_*` environment variable name anywhere in the document, no
      credential/secret/token value; `localStorage` holds exactly
      `control_plane_view_mode` + `cp-theme` and `sessionStorage` is
      empty (the temporary audit runner was removed and re-verified).
      With the sidecar down the Business view of `/automations` reads
      «بدون داده (NO_DATA)» with «هیچ جریانی خوانده نشده است» and the
      Business text contains **no** endpoint, error, stack-trace or
      socket signature; the dev-server log shows every request at 200
      with no error line. Loopback probe-source URLs
      (`127.0.0.1:8088/health/…`) appear only inside the gated console
      provenance markup (and therefore in the SSR payload the console is
      built from) — no credentials, no env names; classified as
      diagnostics, not a secret (see the decision row).
- Evidence — **routing**: `/webhooks`, `/logs`, `/webhooks/foo` and
      `/logs/2026` all return **404** (strictly non-routable), while all
      seven canonical routes return 200.
- Evidence — **bundle / dependencies**: production `.next/static` is
      **880 KB** across 16 JS chunks (723,830 bytes of chunk JS) with
      **zero new dependencies** — `package.json` + lockfile diff empty
      and every added import specifier is internal (`@/…`); the whole
      dual-view feature adds 41,663 bytes of TypeScript source across
      six small modules. **Limitation:** a numeric pre-27.9 baseline
      could not be produced — Turbopack rejects the symlinked
      `node_modules` in an out-of-tree worktree — so the delta is
      bounded by source, not measured; the absolute numbers above are
      the measurement.

### Epic 27 — Unified Web Control Plane, dual-view arc (D-171) — **COMPLETED, COMMITTED `68b8d5b` & PUSHED**

- [x] 27.1–27.8 diagnostic foundations preserved byte-for-byte; 27.9
      view state + switcher, 27.10 dual navigation shell, 27.11 Persian
      localization + guidance tooltips, 27.12 aggregated Business cards
      + drill-down, 27.13 technical-asset census + strict isolation,
      27.14 security/accessibility/regression gate — every sub-phase
      IMPLEMENTED & VERIFIED
- [x] Epic exit criteria: 7/7 routes clean in Business with 100% of
      the console's diagnostic depth intact; contrast 52/52; probe seam
      30/30; build green with an unchanged route table; zero hydration
      flash (cold-load CLS 0); zero layout thrashing on view/theme
      switches (CLS 0–0.014 measured); no credential, env name, cookie
      or secret reachable from the client; `/webhooks` and `/logs`
      non-routable (404)
- [ ] **Owner gates that survive the Epic** (D-139/D-045): production
      activation, any provisioning or live credential, and owner review
      of each phase completion record — the commit decision was closed
      by the owner on 2026-10-07 (commit `68b8d5b`, pushed to
      `origin/main`)

### Phase 27 standing gates

- [ ] Owner review of each phase completion record before the next
      phase starts (PROJECT_RULES §3, D-139)
- [ ] No production activation, provisioning, or live credential use
      is authorized by D-171

## Graph Remediation Track — Phases 1–5 (closed 2026-10-14)

Status: **Complete** — artifacts committed as
`chore(graph): close 5-phase graph remediation and codify hygiene rules`.

- [x] **Phase 1 — baseline drift audit:** HEAD `913531a` byte-identical to
      the audit anchor; zero tracked drift; the sole untracked entry was
      `graphify-out/` (now excluded)
- [x] **Phase 2 — test runtime leakage / cross-coupling:** INFERRED false
      positive; the three suspect modules are byte-identical in forward and
      reverse order (73 tests, `OK (skipped=7)`); no test file modified
- [x] **Phase 3 — duplicate-named modules:** `core.py` ×7,
      `design_system.py` ×3, `validate_data.py` ×3 all originate inside the
      immutable vendored pack `.claude/skills/ui-ux-pro-max/**`; zero project
      importers; untouched
- [x] **Phase 4 — God-node coupling audit:** `EventStore` (162 edges) and
      `PgEventStore` (106 edges) are legitimate one-way Event-Sourcing hubs,
      not violations; no cycle; allowlisted rather than suppressed
- [x] **Phase 5 — hygiene codification:** rules **R-1…R-7** recorded in
      [`docs/standards/graph-hygiene-and-exclusions.md`](docs/standards/graph-hygiene-and-exclusions.md)
      and enforced by `.graphifyignore`, with `graphify-out/` also excluded
      in `.gitignore` so the tree reports clean between runs
- [x] **Regression gate green on the closing tree:** `python3 -m unittest`
      → 73 tests, `OK (skipped=7)` (the 7 skips are docker/Postgres env guards)

Non-goals held: no runtime logic, canonical contract, or test assertion was
changed; the vendored tree was neither deleted nor symlinked; no live database
was touched. Standing owner gates (D-139/D-045) are unaffected — this track is
repository hygiene, not deployment authorization.


## Forward previews

- [x] Live Wiring program-level completion reconciliation — **DONE
      (D-169)**: every registry slot is dispositioned (slots 5–13
      and 15–17 VERIFIED/WIRED, slot 14 closed CRM-not-needed per
      D-163, slot 18 TAKEN by the HITL ignition per D-168); the
      full attestation chain D-154 → … → D-168 re-verified against
      the D-154 certificate (14 digests byte-exact, rooted in the
      D-112 ledger, linkage unbroken), the all-slot census
      reconciled against the LIVE registry, the fail-closed
      invariants green (zero human-surface egress, zero durable
      footprint, AST purity); verdict `PROGRAM_RECONCILED`, digest
      `c30d3047d28d6c69…`; battery 50/50 ×2; full regression
      2225/2225 ×2 across 84 modules. The Live Wiring program is
      COMPLETE — the standing owner gates remain: owner-authorized
      controlled activation (D-139 preflight → dry run → canary →
      observation → promotion; Iranian payment provider (open
      decision 10) and shipping provider (open decision 11) must be
      selected before payment-capture and shipping-purchase
      go-live), and owner review of the Phase 14–18 completion
      records (D-164–D-168)
- [ ] Owner-authorized controlled activation (D-139 preflight →
      dry run → canary → observation → promotion) — a separate,
      explicit, one-time owner decision; the payment provider
      (decision 10) is SELECTED (ZarinPal, 2026-10-23) though no live
      credential exists, and the shipping provider (open decision 11)
      must still be selected before shipping-purchase go-live
- [ ] E-Commerce & Social Publishing track — **D-172 ADOPTED;
      pre-start rulings DONE; Phases 1–3 COMPLETE & VERIFIED; Phase 4
      §4.1–§4.2 COMPLETE & VERIFIED (offline); the AI provider gate and
      **Phase 5 100% COMPLETE & VERIFIED (offline — §5.1's inline
      keyboard closed 2026-10-22)**; fashion Phase 6 **BUILD COMPLETE &
      VERIFIED (2026-10-24); **G0 ACCEPTED / RESOLVED 2026-11-12 by direct owner
      sign-off (D-173); B1–B6 unblocked for local/offline preparation**, while
      production activation stays owner-gated (D-139)** — payment (10) and SMS
      (register row 74) SELECTED 2026-10-23,
      leaving only the shipping provider (11) selection**:
      [`docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md`](docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md)
      is the **authoritative execution plan** for the fashion commerce
      stack; every prompt on this track must cite its Phase and
      Section.
      **Naming (recorded 2026-10-23):** the “Phase N” numbers used under
      this bullet are the ROADMAP's phases (fashion track, D-172). They
      are **not** the engine phases of `MASTER_PLAN.md` §13 — engine
      Phase 5 is n8n Foundation and engine Phase 6 is Notion Business
      OS. Write **“fashion Phase N (D-172)”** in new text and never
      bare “Phase N”.
    - [x] **Pre-start owner rulings (2026-10-10, D-172 §4):** **G-1**
          — the roadmap's native PostgreSQL/Supabase schema is the
          **sole SSOT** for this track and D-003 (WooCommerce SSOT)
          with the legacy D-034–D-048 sync patterns is **SUPERSEDED
          for the track only** (dated amendment, nothing dismantled,
          non-fashion surfaces unchanged); **G-2** — one canonical
          PostgreSQL instance (D-055) with Supabase as its hosting,
          never a second database, D-053 promotion/parity binding;
          **G-3** — Drizzle ORM owns this track's schema and
          migrations (`schemaFilter: ['commerce']`), the engine
          schemas staying with `local/db/schema.sql`
    - [x] **Phase 1 — Fashion Catalog Database Core (roadmap
          §1.1–§1.5): COMPLETE & VERIFIED** — new `commerce/` package:
          Drizzle schema for `categories`, `products`,
          `product_variants`, `product_images`, `customers`,
          `orders`, `order_items` (plus enums and relations) in the
          `commerce` namespace, strictly typed contracts (read
          models, raw insert models, create/update payloads) for
          every entity, and the committed migration
          `commerce/drizzle/0000_sharp_ogun.sql`. Evidence:
          `tsc --noEmit` exit 0; `drizzle-kit generate` → exactly the
          seven roadmap tables; `drizzle-kit check` exit 0; live DDL
          validation on PostgreSQL 16.15 (the local-stack image, in a
          throwaway container with no published ports) → 7 tables, 2
          enums, 80 constraints, 23 indexes, 10/10 refusal cases
          refused, order→items CASCADE, variant→image SET NULL,
          product→variants/images CASCADE
    - [x] **Phase 2 — Merchant Admin Panel (roadmap §2.1–§2.4):
          IMPLEMENTED & VERIFIED (2026-10-10, `commerce/`)** — the
          track's Next.js 16 admin surface, on the D-171 §3 design
          system (same semantic tokens, RTL Persian-first, Vazirmatn
          self-hosted by `next/font`, ESLint raw-hex gate, ≥16px body,
          non-colour-dependent state = tone + Persian label + Latin
          status code):
          **§2.1 smart ingestion** — `variant-matrix-generator`
          (multi-select colour palette + size chips → cartesian rows,
          every SKU/stock/price cell editable, SKU proposed from the
          product slug), `image-uploader` (browser-side compression with
          longest edge 1600 px and aspect ratio preserved, previews,
          order and primary toggles, external URL path) and
          `product-ingestion-form` submitting ONE
          `ProductCreatePayload` through a server action;
          **§2.2 inventory** — inline grid (`updateStockAction` /
          `updatePriceAction`, per-row result, Enter-to-save) with
          threshold badges and low/out/inactive filters;
          **§2.3 fulfillment** — order list whose dropdown offers only
          the transitions `@/lib/order-rules` allows and then REQUIRES
          a confirmation before writing (every transition is one-way;
          cancellation is styled destructive, and the copy promises no
          audit record because none exists yet), tracking-code modal,
          printable packing slip (`.cp-slip`/`.cp-no-print`) that
          reports a stored-total drift instead of printing an
          unreconciled number; RTL modal centring fixed after
          measurement (the logical `start-1/2` + physical
          `-translate-x-1/2` pairing had put dialogs at `left: -128px`);
          **§2.4 promotions** — coupon manager (PERCENT/FIXED, min
          spend, expiry, usage limit, activation toggle) with state
          DERIVED at read time (`ACTIVE`/`INACTIVE`/`EXPIRED`/
          `EXHAUSTED`).
          Services are a pure function of an injected repository
          (`CommerceRepository`, Postgres impl + in-memory test double),
          every write is validated server-side, and the whole panel is
          fail-closed: with no `DATABASE_URL` each route states that
          nothing is connected instead of rendering zeros.
          **Honest open items (unchanged, not silently resolved):**
          **G-5** — media storage is still unselected, so
          `src/server/media.ts` resolves to `null` and a submission with
          pending image bytes is REFUSED with its reason rather than
          writing gallery rows pointing at images that do not exist;
          the §2.3 buyer SMS stays a Phase 6 adapter (G-4) and the panel
          says so after saving a tracking code.
          **G-5 local-media status amendment (2026-11-02, append-only — the
          “still unselected” wording above describes the 2026-10-10 state).**
          The owner approved the **local-only** MinIO backend on 2026-10-25
          (D-172 §4.4 amendment) and it is now IMPLEMENTED & VERIFIED on
          loopback in commit `a2ce4c3` — resolver, JPEG/PNG/WebP magic-byte
          gate, 5 MiB cap, content-addressed keys, `POST /api/admin/media`,
          and the bucket bootstrap. A real PNG upload/retrieval and both
          fail-closed guards (flag off; production build) were exercised on
          loopback; live JPEG/WebP uploads, the browser → product-creation
          flow and `smoke:db` remain **unverified**. The route has **no
          request-level authentication** and must stay on a loopback-bound
          process. The **production media provider is still unselected**: the
          **local** G-5 flag is closed as of 2026-11-02, while production G-5
          remains open.
          §2.4 storage: the `coupons` table + `discount_type`
          enum are owned by Drizzle (`db/schema/promotions.ts`) with
          committed migration `commerce/drizzle/
          0001_right_rocket_racer.sql` (12 columns, UNIQUE code, 6
          CHECK constraints, 2 indexes) — generated and journal-
          checked, **not applied to any environment**.
          Evidence:
          `npm run verify` → `typecheck` exit 0, `lint` exit 0 (0
          warnings),          `npm test` **95/95 pass** across 21 suites
          (validation, matrix generator, inventory/order/coupon rules
          incl. the transition confirmations,
          formatting, the four services against the memory repository,
          and the fail-closed DB gate incl. the driver-message
          non-leak case), `build` exit 0 with the seven expected routes;
          browser-verified on the dev server at 1280×900 (the panel,
          matrix generation → `MANTO-KETI-LENIN-36-1`… SKUs, the
          inventory badges/filters, the PROCESSING-only transition set,
          the tracking modal, both packing-slip reconciliation states
          and all four coupon states), and each of the four
          client→action paths (stock, price, tracking, coupon) round-
          tripped through its real server action and surfaced the
          fail-closed refusal in the row/banner. **Live PostgreSQL was
          NOT available in this environment** (no server binary, Docker
          daemon down), so the Postgres repository path — and the
          `notFound()` 404 for an unknown order — are confirmed by the
          typechecked implementation and the Phase 1 DDL validation,
          not by a live query; the `commerce` migration was not applied
          anywhere
    - [x] **Phase 2 — Live PostgreSQL evidence (hardening pass,
          2026-10-10): CLOSED** — the gap recorded above is closed with
          a repo-native, re-runnable harness rather than a one-off
          probe: `commerce/docker-compose.db.yml` (PostgreSQL 16.15 =
          `postgres:16-alpine`, the Phase 1 version; own network +
          volume; published on **127.0.0.1:55432 only**; no restart
          policy, so nothing auto-starts) plus `commerce/scripts/
          db-reset.mjs` and the scripts `db:up` / `db:down` /
          `db:reset` / `smoke:db`. Evidence: `npm run db:up` →
          container healthy at `127.0.0.1:55432->5432/tcp`;
          `COMMERCE_DATABASE_URL=… npm run db:migrate` → migrations
          applied, journal `drizzle.__drizzle_migrations` = 2 rows,
          schema `commerce` = 8 tables (the 7 roadmap tables + the
          §2.4 `coupons` table) + 3 enums; `npm run smoke:db` →
          **22/22 pass, exit 0, twice consecutively** (the suite resets
          the schema and re-applies both migrations at the start of
          every run, so it is re-runnable by construction) exercising
          the REAL Postgres repository: category + product graph (4
          variants, 2 images) writes, inline stock/price edits, coupon
          creation + derived state, and the order lifecycle; refusal
          paths refused live — stock < 0 (`product_variants_stock_
          non_negative`), base_price < 0 (`products_base_price_
          non_negative`), duplicate (product_id, size, color_name)
          (`product_variants_matrix_unique`), duplicate SKU, duplicate
          coupon code, percent > 100, `used_count` < 0, quantity = 0,
          an unknown enum label (22P02), and illegal/terminal status
          transitions (PENDING→SHIPPED, self-transition, SHIPPED→
          CANCELLED) each proven to leave the stored row unmoved;
          gates proven too — URL absent → SKIP with a named reason
          (exit 0), non-loopback → SKIP, and `db:reset` refused on
          `127.0.0.1:5432`, on `staging.internal`, and with no URL
          (exit 1 each), acting only on loopback:55432. The live pass
          **found and fixed two real defects the memory-double tests
          could not see**: `listProducts()` reported
          `variantCount`/`imageCount` = 0 and `listOrders()` reported
          `itemCount` = 0 for every row — Drizzle renders column
          references inside a raw `sql` chunk unqualified, so
          `where "product_id" = "id"` bound both names to the
          subquery's own table (never true); both read models now
          aggregate over LEFT JOINs and are pinned by live assertions.
          Regression + separation guards: `npm run verify` exit 0
          (97 tests / 23 suites, live suite skipping with its named
          reason) and, with the harness up, `npm test` exit 0
          (119 tests / 28 suites); `build` exit 0 with `.next/static`
          free of `createPostgresRepository`/`db-context`/
          `drizzle-orm`/connection strings (server build contains it),
          and a new static boundary test fails any `'use client'`
          module that value-imports `@/db`/`@/server` outside the
          `@/server/actions/*` edge. No secret introduced (the compose
          credential is the throwaway container's own literal), no
          environment provisioned, Stage C untouched
    - [x] **Phase 3 — Customer Storefront (roadmap §3.1–§3.4):
          IMPLEMENTED & VERIFIED (2026-10-12, `commerce/`)** — the customer
          surface, on the same D-171 §3 design system as the panel. One
          structural change: the document shell now owns only language,
          direction, font, tokens and the skip link, the merchant chrome moved
          to `app/admin/layout.tsx`, and the storefront has its own
          `(storefront)/layout.tsx` — so a customer never sees the merchant
          navigation (and `robots: noindex` moved with the panel; the shop is
          public).
          **§3.1** hero + category circles + three rails, each from a real read
          and hidden when empty (newest = the read path's order, discounted =
          products that actually carry a discount price, best-sellers =
          quantity shipped with cancelled orders excluded) — no invented
          "featured" badge, no rail of placeholders.
          **§3.2** `catalog-browser` filters by category, size, colour, price
          range, availability and text with sort + paging; the facets are
          DERIVED from the published cards (a size nobody stocks is never
          offered) and the derivation/filter/paging/empty-copy are pure
          functions under test.
          **§3.3** PDP: gallery viewer, colour selector re-scoping the gallery
          to that colour's photos (product gallery as fallback, never empty),
          colour × size matrix with out-of-stock variants disabled, stock as a
          LEVEL (raw quantities never reach the browser), centimetre size-chart
          modal, related products from the same category; the merchant's
          `description_html` is deliberately NOT rendered to customers (the
          description is escaped `descriptionRaw` text — sanitizing
          merchant-authored HTML is a separate decision).
          **§3.2/§3.4 cart** — pure `@/lib/cart-rules` (merge, cap, remove,
          parse, serialize) behind `@/lib/cart-store`, read through
          `useSyncExternalStore`: `localStorage` is untrusted input, so the
          parser is fail-closed (corrupt blob → empty cart, malformed line
          dropped, quantity clamped, duplicates collapsed) and the stored price
          is display data only. The store replaced an effect + `setState`
          read that was a cascading render on every mount and is rejected by
          the project's lint gate; `hydrated` still separates "no basket yet"
          from "an empty basket".
          **§3.4 checkout** — customer block validated with the same
          `@/lib/validation` rules the server applies, cart PRE-FLIGHTED
          (`checkCartAvailabilityAction`, non-authoritative, reports a server
          price the browser disagreed with before submitting), coupon applied
          server-side against the existing promotions service, totals computed
          inside the order transaction, order persisted as `PENDING`.
          **§3.4 payment adapter** — `src/server/payments/gateway.ts` defines
          the fail-closed gateway interface + `MockPaymentGateway` answering
          `UNAVAILABLE` (the customer is told nothing was charged); this is the
          seam the Phase 6 live provider plugs into (G-4 / decision 10).
          **Open, stated rather than faked:** OTP verification is NOT built
          (SMS provider unselected, G-4 — a mock code field would be worse than
          none; the phone number is validated and stored as the identity),
          image zoom / swipe gestures and live payment capture stay Phase 6,
          mobile gesture behaviour was not device-tested, and the live
          storefront read path is not yet exercised against a real server.
          Evidence: `npm run verify` **exit 0** (typecheck no diagnostics, lint
          **0 problems**, `npm test` **146 tests / 37 suites — 146 pass / 0
          fail** incl. the new catalog/cart/checkout/size-chart/shipping/
          gateway suites and the cart store's cross-tab + persistence cases,
          `db:check` fine); `npm run build` **exit 0** with `/`, `/catalog`,
          `/checkout`, `/products/[slug]` dynamic (`ƒ`) and the admin routes
          intact; the client/server boundary test still passes over the
          enlarged tree. Browser-verified on the dev server: RTL
          (`lang="fa" dir="rtl"`) on every route, the fail-closed notice on
          every data surface and **no checkout form at all** while the
          canonical connection is absent, and the cart exercised end-to-end —
          a seeded `commerce.cart.v1` adopted after hydration (badge «سبد
          خرید، ۳ کالا»), the drawer listing the line, and «افزودن یک عدد»
          writing quantity 4 back to `localStorage` with the badge at ۴; dev
          console clean (no hydration error, no warning). The hydration
          defence (`suppressHydrationWarning` on `<html>`/`<body>`, committed
          earlier) was re-verified against the installed React:
          `diffHydratedProperties` reports extra attributes
          (`cz-shortcut-listen`) **unless the element's own props** carry the
          flag — per element, not per subtree, hence both tags and nowhere
          else. An A/B reproduction through a loopback proxy that injects the
          extension attribute was attempted and is **INCONCLUSIVE** (the
          proxied origin never hydrated under Turbopack dev), recorded as such
          and not as a pass; the proxy was not added to the repository.
          Container/test-stack state: `npm run db:down` reported the Docker API
          unreachable (Colima not running), consistent with the observed
          reality — no `postgres`/`dockerd` process, nothing listening on
          55432/5432, no `engine-staging-*` container — so nothing was left
          running and nothing had to be stopped; the harness stays opt-in by
          construction (no `restart:`, no hook runs `db:up`) and the live suite
          proved it by SKIPPING with its named reason. No deployment,
          provisioning, migration, credential or environment change
    - [x] **Phase 3 — live PostgreSQL storefront pass (2026-10-12,
          owner-authorized): CLOSED** — the gap the record above stated is
          closed by `commerce/src/__tests__/live-db/
          phase3-storefront-live.test.ts`, which drives the REAL Postgres
          repository through the whole customer funnel and asserts against
          rows read back from the database: §3.1 category counts (a DRAFT
          product is never counted, listed or readable by slug) and the
          rails; §3.2 facet derivation from published ACTIVE variants only
          (a deactivated variant leaves the sizes, colours and the matrix)
          plus every filter and search; §3.3 PDP levels derived from stored
          quantities, price resolution (override > discount > base), gallery
          order, and no raw quantity in the read model; §3.3/§3.4 the
          pre-flight check writing nothing; §3.4 the real order — PENDING
          row, `order_items` with the server-resolved unit price, coupon
          counter incremented in the same transaction, Persian-digit
          phone/postal normalised to ASCII in the customer row,
          `payment_ref_id` NULL — and every refusal with its own code and
          provably no write. Evidence: harness up (`db:up` healthy,
          `db:migrate` → 8 tables + 2 journal rows on PostgreSQL 16.15),
          `npm run smoke:db` → **41/41 pass, exit 0, twice consecutively**
          (22 Phase 2 + 19 Phase 3), each file resetting and re-applying
          both migrations so the run is re-runnable; `npm run verify` exit 0
          (**155 tests / 40 suites**, lint 0 problems) with both live suites
          skipping by name when `COMMERCE_DATABASE_URL` is absent;
          `npm run build` exit 0. **The live pass found two REAL defects,
          both fixed here:** (1) `placeOrder` locked its rows with
          `for update of "commerce"."product_variants"`, which PostgreSQL
          refuses (42601 — the OF list must be unqualified) while Drizzle
          renders the schema-bound table qualified, so **every** checkout
          failed at the lock before it could write anything and the
          fail-closed wrapper reported it as a generic `UNEXPECTED`; the
          lock is now a single-table `for update` on `product_variants`
          (no OF needed for one relation) with the product columns read in a
          second statement, so only variant rows are locked and catalog rows
          stay writeable. (2) **Nothing consumed stock**, so the last piece
          could be sold repeatedly; on the owner's ruling this pass, an
          order now consumes stock atomically inside its own transaction
          (conditional `update … where stock_quantity >= n`, backed by the
          column's `>= 0` CHECK, with a throw so a partial decrement can
          never commit) and `updateOrderStatus(CANCELLED)` returns the lines
          exactly once — in BOTH repository implementations, the memory
          double's stored order lines now keeping the variant binding the
          restock needs. Concurrency is measured, not asserted: two orders
          for a variant with ONE piece left, submitted simultaneously
          through the real service, yield exactly one order and zero stock.
          The reservation rule is therefore a §3.4 behaviour the
          specification did not spell out: **stock is reserved at checkout,
          not at payment capture**, cancellations restock, and coupon usage
          is not refunded (asserted). Offline half: new
          `src/server/services/checkout.test.ts` (9 tests over the double)
          so the rule cannot regress between live passes. Harness: the local
          Colima VM was started for this pass only and the disposable
          container + network were removed with `db:down`, the VM returned
          to its as-found stopped state; the `engine-staging-*` containers
          came up on the daemon's own `restart: unless-stopped` policy,
          publish no host ports (so they cannot shadow the harness, 5432 or
          a dev server), their policy was left untouched, and they went down
          with the VM; `smoke:db` now serialises the live directory with
          `--test-concurrency=1` because both files share one database and
          each resets it. No deployment, provisioning, migration outside the
          disposable harness, credential or push
    - [x] **Phase 3 — CLOSED: reservation policy ratified, funnel guarded
          offline, inventory reconciliation asserted (2026-10-12,
          owner-authorized)** — three deliverables on top of the live pass.
          (1) **Policy of record**, promoted from "what the implementation
          happens to do" to a stated rule written into the `placeOrder`
          contract on `CommerceRepository`: (a) placing an order consumes its
          lines' stock atomically in the same transaction as the `PENDING`
          row; (b) a transition to `CANCELLED` returns exactly the quantities
          that order consumed, once, guarded by the previous status (and
          `CANCELLED` is terminal); (c) a redeemed coupon is NOT refunded —
          the usage counter keeps the redemption. The doc comment that claimed
          the opposite ("does NOT decrement stock … reservation is a later
          owner decision") was itself made false by the live pass and was
          replaced at the cause rather than left standing
          (`PROJECT_RULES.md` §37).
          (2) **Merchant inventory reconciliation is now asserted** against
          the panel's OWN rules rather than a hand-read quantity: after a real
          order, `inventorySummary`/`stockState`/`filterInventory` (the
          functions `/admin/inventory` renders from) must show the emptied
          variant as `OUT_OF_STOCK`/«ناموجود», the reduced one as
          `LOW_STOCK` (4 → 2), the «ناموجود» chip must list exactly the empty
          rows, the storefront's colour selector must agree from the same
          read, and cancelling must return EVERY opening quantity with the
          summary back to its pre-order state and the coupon counter
          untouched.
          (3) **Hermetic funnel guard + extracted PDP rules** — new
          `src/lib/variant-selection.ts` (which colour opens, which sizes are
          disabled rather than hidden, what the badge may claim before a size
          is picked, the per-level cap, the colour-scoped gallery, the cart
          line) with `variant-selection.test.ts`, and
          `src/__tests__/funnel.test.ts`, which walks eight stages
          (catalog → facets → colour × size matrix → cart line in the
          PERSISTED drawer store, `localStorage` round trip and merge/stepper
          semantics included → pre-flight warning that writes nothing →
          `placeCheckoutOrder` writing the PENDING order with server-side
          totals and consuming stock → merchant grid reconciliation →
          cancellation → the REAL `placeOrderAction` refusing
          `DB_NOT_CONFIGURED` with no canonical connection, proving the
          fail-closed gate at the surface the browser calls). No browser, no
          database, no network: it runs on every `npm test`. One harness gap
          closed on the way: `next` declares no `exports` map and ships
          extensionless subpath files, so `test/alias-resolver.mjs` now
          retries a FAILED bare specifier as `X.js` (fallback only; the
          original error is re-raised when the retry fails), without which no
          offline test could import a server action that calls
          `revalidatePath`.
          Evidence on the final tree: `npm run verify` exit 0 (typecheck,
          lint 0 problems, **176 tests / 46 suites**, `db:check`);
          `npm run build` exit 0 (same eleven routes); `npm run smoke:db`
          **41/41 pass, exit 0** against the disposable loopback harness
          (PostgreSQL 16.15), re-run after these changes. Phase 3 open items
          carried forward, unchanged and unresolved: OTP/§3.4 SMS (G-4),
          live payment capture (decision 10), media storage (G-5), the absent
          audit record for order transitions, image zoom/swipe gestures, and
          device testing of the PDP. Harness torn down and the local VM
          returned to its as-found stopped state; nothing deployed, nothing
          provisioned, no credential, nothing pushed
    - [x] **Phase 4 TRANSITION — order audit trail + payment-callback ingress
          seam (2026-10-13, owner-authorized)** — the groundwork Phase 4 and
          §6.1 both need, taken BEFORE the AI engine and the provider
          selections. Closes one carried-forward item: the "missing audit
          record for order transitions".
          (1) **Audit trail.** New `commerce.order_status_history`
          (migration `0002`) plus a closed enum `order_status_source`:
          previous status (`NULL` only for the creation row), new status, WHO
          asked (`STOREFRONT` / `MERCHANT_PANEL` / `PAYMENT_CALLBACK` /
          `SYSTEM`), optional `metadata`, and a timestamp. It is not a general
          activity log — order lines, the coupon counter and `updated_at` are
          not duplicated, and recording a tracking code writes NO row because
          it is not a status change.
          (2) **One transaction.** Order creation and every transition append
          their row inside the SAME transaction that changes the order, so a
          status change cannot commit without its trail and a REFUSED change
          leaves neither a write nor a restock. The trigger source is a
          REQUIRED argument on the write path: a default would silently
          attribute a machine's move to the merchant panel, which is the one
          fact an audit trail exists to get right.
          (3) **Idempotency at the storage layer.**
          `unique (order_id, to_status)` reflects the one-way lifecycle (an
          order reaches a status at most once), so a retried callback cannot
          append a second row even if the code above it were wrong; a repeat
          asked of the repository is a documented no-op (success, nothing
          written). The index is an assumption about the lifecycle — a future
          back-edge must drop it in its own reviewed migration.
          (4) **Webhook ingress seam.** `POST /api/webhooks/payment` as a
          three-line shim over a tested pipeline, refusing in a fixed order:
          no secret → `503` (no unverified mode exists, not even locally);
          missing/malformed/mismatched HMAC-SHA256 over the RAW body → `401`
          (constant-time); oversized body → `413`; bad JSON or payload outside
          the contract → `400`; no canonical connection → `503`; unknown order
          → `404`; lifecycle-illegal move → `409`. A valid delivery
          dispatches through the SAME transition service the panel uses (so
          the lifecycle map, the restock and the audit row are the governed
          ones) and a REPLAY answers `200 { duplicate: true }` writing
          nothing, because a provider that sees an error retries forever. A
          callback may assert only `PAID` or `CANCELLED` — `PROCESSING` and
          `SHIPPED` are merchant acts about a parcel. The signing scheme is
          provider-neutral on purpose (provider = G-4 / decision 10); Phase
          6.1 adapts the seam rather than replacing it, and the secret lives
          in `COMMERCE_PAYMENT_WEBHOOK_SECRET` (unset, and unset means
          refuse).
          Evidence on the final tree: `npm run verify` exit 0 (typecheck,
          lint 0 problems, **194 tests / 51 suites**, `db:check`);
          `npm run build` exit 0 (twelve routes, `/api/webhooks/payment`
          present); `npm run smoke:db` **54/54 pass, exit 0, twice
          consecutively** (22 Phase 2 + 19 Phase 3 + 13 Phase 4-transition) —
          including a REAL `23505` provoked by hand to prove the status move
          ROLLS BACK when its audit row cannot be written, the audit CHECKs
          and the unique index refused at the database, and the callback path
          persisting its row against real PostgreSQL — plus a refusal matrix
          exercised over real HTTP against a running `next start` (unsigned
          `503` with no secret, `SIGNATURE_MISSING`/`SIGNATURE_MISMATCH` `401`
          with one, `DB_NOT_CONFIGURED` `503` when signed but unconnected,
          `ORDER_NOT_FOUND` `404` when connected, `INVALID_EVENT`/
          `INVALID_JSON` `400`, `405` on GET, and a correctly signed `PAID`
          delivery for a real harness order ACCEPTED with `200`, SQL confirming
          `status = PAID` + `payment_ref_id` + the `PAYMENT_CALLBACK` row, and
          the identical replay answered `duplicate: true` with no third row).
          Open, unchanged: the Phase 4 AI
          engine itself is NOT started; the audit trail has no panel surface
          yet; it covers ORDER transitions only (a product archive/publish, a
          stock/price edit and a coupon edit are still unrecorded, so the
          merchant-panel requirement "every irreversible action leaves an
          auditable record" is met for the order lifecycle and not yet for the
          catalog surface); and the audit table's enrolment in the engine's
          canonical provenance is still an owner schema decision. Harness torn down and
          the local VM returned to its as-found stopped state; nothing
          deployed, nothing provisioned, no credential, nothing pushed
    - [x] **Phase 4 §4.1 — Fashion Copywriting Engine (2026-10-20,
          owner-authorized)** — IMPLEMENTED & VERIFIED offline; the AI
          provider stays OPEN (decision 9 / G-4), so nothing live runs.
          `local/canonical/fashion_copy.py` takes a structured brief
          (fabric_type, season, title, raw seller notes, optional
          product_id, tone preset) and produces all three §4.1 outputs in
          ONE request per channel through the existing runtime
          (`ModelRouter` → `AiProvider`), never a direct provider call.
          The Instagram channel REUSES the approved `generate_caption`
          task and `caption_proposal.v1` contract (G-6) with the tone
          preset (Luxury/Casual/Trendy) as request-side input rendered
          from a v1.0.0 template — no second caption contract and no
          forked vocabulary rule. Telegram gets a new strict
          `telegram_announcement.v1` (plain text + CTA + hashtags)
          validated against the channel's own 4096-char cap with the CTA
          and hashtags counted (D-073); SEO gets `seo_copy.v1` (meta
          50–160 chars, web copy, 1–15 keywords). Both new contracts are
          registered strict/versioned AND mirrored into the frozen
          fixture, and each template's `response_contract` must stay
          byte-equal to the registry; an out-of-contract output raises
          `OutputValidationError` (Class B) — never repaired. Divergence
          guards: the ONE shared `check_hashtag_vocabulary` (extracted
          from `CaptionTask`) for hashtags AND keywords, a deterministic
          invented-facts check that flags any price/link/discount token
          absent from the brief (quoting what the seller stated is
          allowed; AC-4/AC-5), and the Telegram render cap — all Class B,
          nothing persisted. Persist mode lands three PROPOSED items
          through the M2 lifecycle (D-027 event + D-026 provenance + HITL
          queue), repeats are idempotent, dry-run is the default and
          side-effect free, and the module exposes no publication surface
          (AST-asserted: no network import, no credential/environment
          access, no publish/approve verb). Entity key
          `fashion/<product_id|brief>/<season>/<fabric>/<title>` with the
          tone in the idempotency tag (AC-3 deterministic request key).
          Evidence: `python3 -m unittest local.tests.test_phase4_fashion_copy`
          → 48 tests OK; full sweep → 2487 tests, 3 failures, all three
          the known live-PostgreSQL-dependent tests (phase23 transport
          ceiling, phase26 decision-ledger drill, phase26 DR closeout)
          that fail identically on the untouched HEAD (proved by stashing
          this change). One pinned expectation was amended deliberately:
          m4's `test_default_policy_has_no_real_provider` now lists the
          two new routing keys (both mock). Not built, not implied: §4.2
          trend/hashtag intelligence, a merchant-panel/storefront caller,
          and any live model path. No deployment, provisioning or
          credential
    - [x] **Phase 4 §4.2 — Trend & Hashtag Intelligence (2026-10-20,
          owner-authorized)** — IMPLEMENTED & VERIFIED offline; the AI
          provider stays OPEN (decision 9 / G-4), so nothing live runs.
          `local/canonical/fashion_trends.py` turns a structured
          `TrendBrief` (garment_category, season, optional fabric_type,
          raw seller notes, optional product_id) into ONE strict
          `trend_hashtag_set.v1` proposal whose 5–30 tags are split into
          `category_tags` / `season_tags` / `niche_tags`, on the new
          `fashion_trend_hashtags` routing key (mock) and rendered from
          `fashion_trend_hashtags@v1.0.0` with template_id + hash.
          §4.2's “based on garment category and season” is CHECKED, not
          merely prompted: the three groups must PARTITION `hashtags`
          (disjoint, same union, same count), `category_tags` must
          contain the merchant's OWN category and `season_tags` the
          merchant's OWN season after deterministic normalisation
          (`#`, ZWNJ, whitespace and `-` collapse; the comparison is
          equality, so «مانتوپاییزی» does not satisfy «مانتو»), every
          tag passes the ONE shared `check_hashtag_vocabulary` (whose
          new optional `allow` accepts only the merchant's own stated
          category/season/fabric — a fact, not model vocabulary: «کرپ»
          is the seller's fabric, not a misspelling of the colour
          «کرم»), and the reused `check_invented_facts` guard refuses an
          invented price/link/discount. Tags are stored unhashed and
          may not contain whitespace or an inner `#`.
          Divergence is Class B with nothing persisted; persist mode
          lands a PROPOSED item through the M2 lifecycle, repeats are
          idempotent on
          `fashion-trend/<product_id|brief>/<season>/<category>[/<fabric>]`,
          `generate_batch` runs one brief per category/season on the
          shared D-063 budget-disciplined batch, dry-run is the default
          and side-effect free, and the module exposes no publication
          surface (AST-asserted: no network import, no
          credential/environment access, no publish/approve verb).
          Evidence: `python3 -m unittest
          local.tests.test_phase4_fashion_trends` → 52 tests OK;
          targeted §4.1 + phase7 m1–m4/m4_stdlib + phase8 observability
          → 190 tests OK (15 pre-existing live-DB skips); full sweep →
          2539 tests with the SAME three known live-PostgreSQL failures
          as HEAD (phase23 transport ceiling, phase26 decision-ledger
          drill, phase26 DR closeout). The first sweep additionally hit
          `test_phase10_telegram`'s concurrent-publisher race once — a
          module this change shares no code with, 0/20 failures in
          isolation and absent from the second sweep. One pinned
          expectation was amended deliberately: m4's
          `test_default_policy_has_no_real_provider` now lists the new
          routing key (mock). Not built, not implied: any
          merchant-panel/storefront caller, publishing (Phase 5), and
          any live model path. No deployment, provisioning or
          credential
    - [x] **Phase 4 provider gate — fail-closed runtime wiring
          (2026-10-20, owner-authorized)** — the gate and the fashion
          wiring are IMPLEMENTED & VERIFIED offline; **no provider was
          selected, named, constructed or contacted**, and the AI
          provider decision (9 / G-4) remains the owner's. NOTE ON THE
          ANCHOR: this repository's roadmap has **no Phase 4 §4.3**
          (only §4.1 copywriting and §4.2 trend intelligence; D-172
          §4.3 is the G-3 schema-authority ruling and is unrelated), so
          the executed item is the open TODO "Phase 4 provider gate"
          and nothing was invented to fill a section number.
          `local/canonical/ai_provider_gate.py` answers one question in
          one place: WHICH provider may serve a fashion task, on whose
          authority, and with what remaining budget. It never selects a
          provider and never reaches a network.
          **Deny by default** — a provider must be DECLARED in the
          catalogue (only `mock` is declared unless the caller declares
          more) AND registered on the router; anything else is refused
          by name. **Mock is the only ungated class.** A `live` class
          additionally needs (a) a recorded `OwnerDecision` covering
          BOTH the task and the provider, unexpired, carrying a decision
          reference and approver — a boolean env flag is configuration,
          not consent; (b) an injected credential-PRESENCE predicate for
          the declared variable name (the gate never reads the process
          environment and never receives a value); (c) a positive
          declared budget; and (d) a non-production environment, because
          live AI is production-blocked (D-045 / runtime preflight). The
          routed schema must be a registered contract. Stable refusal
          codes: `TASK_NOT_ROUTED`, `PROVIDER_UNDECLARED`,
          `PROVIDER_NOT_REGISTERED`, `SCHEMA_UNREGISTERED`,
          `OWNER_DECISION_MISSING`/`_EXPIRED`,
          `TASK_OUTSIDE_OWNER_SCOPE`, `PROVIDER_OUTSIDE_OWNER_SCOPE`,
          `CREDENTIAL_UNAVAILABLE`, `BUDGET_NOT_DECLARED`,
          `BUDGET_EXHAUSTED`, `RATE_LIMITED` (Class A),
          `LIVE_BLOCKED_IN_PRODUCTION`.
          **Budget/rate are the router's own numbers, not a copy** —
          `ai_runtime` gained read-only views (`TokenBucket.available()`,
          `ModelRouter.budget_state()` / `rate_limit_available` /
          `rate_limit_capacity`); enforcement stays in
          `ModelRouter._guardrails` (D-063), and `preflight()` consumes
          no token and dispatches nothing.
          **Wiring** — `ProviderGate.guarded_router()` returns a NEW
          router whose policy holds only gate-approved tasks;
          `wire_fashion_engines()` binds `FashionCopywritingEngine` and
          `FashionTrendEngine` to it unchanged; `strict=True` (default)
          refuses a partially wired surface instead of silently
          shrinking it. Every decision is a frozen, timestamp-free,
          value-free record (`ai.provider_gate.v1`) that can be fed to
          an audit sink.
          Evidence: `python3 -m unittest
          local.tests.test_phase4_provider_gate` → 57 tests OK;
          targeted §4.1/§4.2 + phase7 m1–m4/m4_stdlib + phase8
          observability → 298 tests OK (15 pre-existing live-DB skips);
          full sweep → 2596 tests with the SAME three known
          live-PostgreSQL failures as HEAD. Not built, not implied: any
          live adapter wiring, any provider selection, a
          merchant-panel/storefront caller, publishing (Phase 5). No
          deployment, provisioning, credential or network call
    - [ ] **Phase 4 provider SELECTION (owner decision 9 / G-4)** — the
          gate above is ready but deliberately grants nothing beyond
          `mock`; choosing the provider (and creating any credential) is
          the owner's decision, and no credential exists or is requested
          (D-045)
    - [x] **Phase 5 §5.1 — Social Publishing Bundler & HITL pipeline
          (2026-10-20, owner-authorized)** — the bundler and the review
          pipeline are IMPLEMENTED & VERIFIED offline; **no live
          Telegram/Instagram call was made, no adapter was constructed
          and no credential exists or is requested** (D-045).
          ANCHOR, stated rather than silently substituted: the roadmap's
          §5.1 is the **Telegram Channel Publisher** and §5.2 is the
          **Instagram Business Publisher**; this item executes §5.1's
          *post assembly* half — “Image group + formatted caption +
          purchase link, one reviewable artifact” — on the canonical
          seams, and leaves §5.2 untouched.
          `local/canonical/fashion_social_bundler.py` is the JOIN the
          two Phase 4 engines were missing: a structured brief (a §4.1
          `FashionBrief`, a §4.2 `TrendBrief`, the merchant's own media
          list, both channel slots and an optional `purchase_url`) is
          dispatched through the SAME `ModelRouter` → `AiProvider` seam
          for BOTH engines and composed into ONE strict, versioned
          `social_bundle_proposal.v1` artifact: the Telegram post
          (single photo or 2–10-item album, caption, slot), the
          Instagram post (media ref + content hash, caption with the
          CTA line, aspect ratio, slot), the §4.2 tag set, the §4.1 SEO
          block, both engines' source provenance, and an `approval`
          block that is **schema-pinned to `required: true` /
          `state: PROPOSED`** — an auto-publishing bundle is not
          representable at all, which is the fail-closed guarantee the
          request demanded rather than a documented intention.
          **Refused at assembly, never at send time (Class B):** every
          composed string is re-validated by the CHANNEL'S OWN contract
          (`telegram_contracts` / `instagram_contracts`); a hashtag
          outside the §4.2 set is refused (the §4.1 caption's own tags
          are deliberately NOT carried — one post, one tag set); every
          URL must be the merchant's own `purchase_url`; the REUSED
          `check_invented_facts` guard refuses an invented price, link
          or discount (AC-4/AC-5). **No publication surface:** no
          network import, no adapter/publisher import, no
          credential/environment read, no `publish`/`send`/`dispatch`
          verb, no `os` import (AST-asserted). Channel identity is taken
          from the ONE declared target vocabulary
          (`orchestration_contracts.KNOWN_TARGETS`, D-077) instead of
          re-typed, so the D-131 channel-isolation sweep stays clean for
          a module that legitimately spans both channels.
          **HITL pipeline (reuses the M2 lifecycle, no new queue):**
          `persist` lands `PROPOSED` (D-027 event + D-026 provenance +
          verification-queue item) and repeats are idempotent on a
          deterministic 32-hex `bundle_key` (content id, copy hash, trend
          hash, media hashes, chat id, both slots, URL), so a double
          click cannot open two reviews. `hand_off_to_outbox()` is the
          ONLY escape and refuses unless the proposal is `ACCEPTED` by a
          human (`PROPOSED`/`IN_REVIEW`/`REJECTED` are refused by
          state), carries the bundle schema, still hashes to its
          recorded `payload_hash` (tamper-evident), declares
          `approval.required: true`, AND at least one outbox is supplied
          (a silent no-op is not a release); it then enqueues through the
          canonical `TelegramOutboxPublisher`/`InstagramOutboxPublisher`
          seams and never calls their send path.
          `pending_bundles()` is the merchant's durable review list
          (ordered by scheduled slot, rebuilt from the event store after
          a restart).
          **Scope honesty:** the canonical Telegram publisher has no
          inline-keyboard field yet, so §5.1's inline buy button is
          carried as a validated CTA LINE in the caption and the
          keyboard remains a named gap of the publisher seam; the
          §5.1 webhook trigger stays the existing n8n/direct-publisher
          seam (the outbox queue is what it consumes) and nothing is
          triggered here; §5.2 (Instagram container publishing +
          peak-hours queue) is NOT started — the bundle only produces
          the per-channel `scheduled_slot` that queue will consume.
          Evidence: `python3 -m unittest
          local.tests.test_phase5_social_bundler` → 85 tests OK;
          targeted §4.1/§4.2/provider-gate + §5.1 → 240 tests OK;
          `full_security_sweep` → `clean: true` (AST 185 files, 0
          findings; entropy 0 flagged; bounds 11 modules; channel
          isolation 0 findings).          Nothing was skipped, weakened or
          suppressed. Not built, not implied: any live publish path, any
          provider selection (decision 9 / G-4 OPEN), a
          merchant-panel/storefront caller of the bundler, §5.2, any
          deployment, provisioning, credential or network call
          **GAP CLOSED 2026-10-22 — the inline buy button is now a
          first-class keyboard, not a caption line.** The paragraph
          above is left intact as history (`PROJECT_RULES` §2.1); the
          canonical `telegram_contracts` payload gained a validated
          `inline_keyboard` field (rows of `{text, url}` buttons,
          URL-only by construction — `callback_data`/`web_app`/
          `login_url` are refused, 8 rows / 3 per row / 64-char label /
          2048-char URL), so §5.1's “inline keyboard with direct
          purchase link” is representable at last. URL hygiene is
          fail-closed before any dispatch: absolute `http(s)` only, a
          real public domain (no userinfo, no IP literal, no
          `localhost`, valid port), no control/interior whitespace, no
          bot-token material and no credential-shaped query parameter;
          an `allowed_urls` pin makes the bundler accept ONLY the
          merchant's own `purchase_url`, so a foreign domain cannot
          ride along. The bundler now emits BOTH halves when a
          `purchase_url` is present — the fallback CTA caption line
          AND the structured single-button keyboard whose label is the
          §4.1 copy pack's own `cta_fa` (action fallback `خرید` only
          when the copy has none), URL verbatim — and emits NO keyboard
          when it is absent, so plain photo/album bundles keep their
          exact previous artifact. The keyboard lives inside the
          `social_bundle_proposal.v1` artifact and therefore inside the
          `payload_hash`, so the M2 HITL acceptance (and §5.2's
          release-time re-check) already cover it. Idempotency stays
          compatible: the D-074 key EXTENDS with the keyboard digest
          only when a keyboard exists, so every pre-keyboard payload
          keeps its exact historical key. Dispatch respects the Bot
          API's own shape — `reply_markup` on text/photo/video/
          document, and an album (sendMediaGroup takes no keyboard) is
          followed by exactly ONE `sendMessage` carrying the first
          button's own label + the keyboard, never an invented string;
          empty keyboards pass no argument at all, so pre-keyboard
          adapters still serve button-less payloads. Evidence:
          `test_phase5_telegram_keyboard.py` → 23 tests OK (contract
          normalization + full structural/URL/token refusal matrices,
          key compatibility, bundler generation/absence/determinism/
          idempotent persist, hand-off refusal then keyboard-bearing
          release, photo + album dispatch incl. the legacy adapter);
          targeted §5.1/§5.2 + `test_phase10_telegram` +
          `test_phase20_security` → 240 tests OK (2 pre-existing env
          skips) and 38 OK (5 skips); `compileall` exit 0;
          `full_security_sweep` → `clean: true`; full sweep → 2752
          tests with the same three known live-PostgreSQL baseline
          failures as untouched HEAD. Nothing was skipped, weakened or
          suppressed. **Phase 5 is now 100% complete against the
          roadmap's §5.1–§5.2 bullets**; the next gate is the owner's
          review of the Phase 5 completion records and the provider
          selections that unlock Phase 6 — payment (decision 10),
          shipping (decision 11) and SMS — with no live call, token or
          credential created (D-045)
    - [x] **Phase 5 §5.2 — Instagram Business Publisher — DONE
          (2026-10-22, offline): container publishing REUSED, the
          peak-hours queue is new** — both roadmap §5.2 bullets are met
          on the canonical seams (G-6). Container publishing was NOT
          rebuilt: `InstagramOutboxPublisher.publish()` already drives
          `create_media_container` → `container_status` →
          `publish_container` through the injected adapter (D-069/
          D-072), with `GraphApiAdapter` behind its D-045 construction
          gate and `MockInstagramAdapter` for offline runs. New
          `local/canonical/instagram_publish_queue.py` adds the missing
          half — WHEN an accepted post goes out: `PeakHoursPolicy`
          (merchant-supplied windows; fixed explicit UTC offset;
          15-minute aligned, ordered, non-overlapping; NO invented
          default and NO wall clock) → `SchedulingEngine` slot claim
          (D-093/D-094) → at release `outbox.enqueue()` (D-072) → the
          publisher's own worker sends. **HITL reused, not
          re-implemented:** the queue calls the same
          `approved_bundle_payload()` gate §5.1's hand-off uses
          (ACCEPTED state, bundle schema, intact `payload_hash`,
          `approval.required: true`) and RE-CHECKS it at release time.
          **Fail-closed:** a conflicted (D-094) post is never released
          even though the calendar keeps its conflict row; foreign
          calendar entries are untouched; an outbox refusal leaves the
          post DUE, never falsely DISPATCHED; a repeated pass is a
          no-op (terminal posts skipped + idempotent outbox key);
          `cancel()` is scoped to queue posts and refuses after
          DISPATCHED. `SchedulingEngine.mark_dispatched()` was added as
          the public transition instead of poking private methods.
          Evidence: `test_phase5_instagram_queue.py` → 25 tests OK
          (policy validation incl. overlap/alignment, boundary + offset
          + pure slot math, scheduling an ACCEPTED bundle, refusal of a
          PROPOSED one, replay idempotency, slot conflict, release at
          the injected instant with exactly one outbox item, repeat
          pass no-op, ledger DISPATCHED record, not-approved refusal,
          conflicted-post exclusion, outbox-refusal leaves DUE, cancel
          scoping/immutability, AST hygiene, shared-gate identity);
          targeted §5.1/§5.2 + phase9 Instagram + phase11 orchestration
          + phase15 scheduling + phase14 wiring → 252 tests OK (10
          pre-existing env skips); full sweep → 2729 tests with the
          same three known live-PostgreSQL baseline failures as
          untouched HEAD; `full_security_sweep` → `clean: true` (AST
          188 files / 0 findings; entropy 0 flagged; channel isolation
          0 findings — the module is a declared Instagram home).
          Nothing deployed, connected or sent, and no credential
          exists; no live Graph API call is on this path (D-045).
    - [ ] **Phase 6 — Payment, Notification & Production Launch**
          (roadmap §6.1–§6.3; payment (decision 10) and SMS
          (decision-register row 74) were SELECTED 2026-10-23, so §6.1/§6.2
          are unblocked for build; only the shipping provider
          (decision 11) is still unselected and stays mock-only)
          **Status 2026-10-24 (Step 5 readiness assessment — the phase box
          stays UNTICKED, and for ONE reason only: activation is
          owner-gated, not code):** every §6.1–§6.3 deliverable now exists,
          is packaged in a pinned-digest image, and is verified by an
          executed clause set — `docs/deployment/phase-6-cutover-checklist.md`
          → **24 `[AUTO]` clauses passed, 9 `[BLOCKED]`**, verdict
          **build/artifact GO · production activation NO-GO**. §6.1 (adapter
          + durable authority + browser return + idempotent updating), §6.2
          (outbox + dispatcher + Kavenegar adapter + operator endpoint) and
          §6.3 (image + local posture + `/healthz`) are all built; what
          remains is **B1** credentials (D-045), **B2** the sealed-template
          re-attestation (D-168, canonical worker/OTP only), **B3**
          deployment authorization and manifest wiring (D-139/C-1/C-2),
          **B4** digest pinning (G-5/C-8), **B5** a dispatch scheduler, and
          **B6** observability (MON-001). **G0** (owner review of the Phase 5
          closure records) is **ACCEPTED / RESOLVED 2026-11-12 by direct owner
          sign-off (D-173)**, so the B1–B6 items below are unblocked for
          **local/offline preparation only**. The records (D-172 §5.9 and §6,
          the roadmap's §5.1/§5.2 records plus the Phase 5 closure record) were
          accepted as offline records; production activation and provider
          credentials remain unauthorized (D-045 / D-139).
          **Next Launch Checklist — fashion Phase 6 only (recorded
          2026-10-23).** Ordered; a **B** item starts only after the **O**
          item it sits under. **O** marks what the docs call an owner act
          (an `Open` register row, or “owner-gated”), **B** what the roadmap
          assigns as implementation work — no document uses these letters, so
          they are a reading of its own language. Nothing here is new: every
          line restates an existing record and cites it. **Scope is the
          fashion track only** — the engine-track controlled activation
          (D-139, above) stays its own separate owner decision and is NOT part
          of this list, and the AI provider (row 9), media storage (G-5) and
          G-6 are not Phase 6 gates and are deliberately absent.
      - [x] **G0 — owner sign-off of Phase 5 — ACCEPTED / RESOLVED 2026-11-12
            (B1–B6 unblocked for local/offline preparation; production
            activation still blocked)**
            - [x] **O** Owner explicit informed review/acceptance of the
                  fashion Phase 5 completion and closure records (D-172 §5.9
                  and §6; roadmap §5.1/§5.2 records plus the Phase 5 closure
                  record) — **ACCEPTED / RESOLVED 2026-11-12 by direct owner
                  sign-off (D-173).** The earlier “NOT ACCEPTED; no acceptance
                  date exists” finding is retained in D-173 as history and no
                  longer describes the current gate. Production activation
                  remains unauthorized (D-139) and shipping (row 11) remains
                  OPEN.
            - [x] **Earlier 2026-11-03 acceptance claim — historical only.**
                  It is not the basis of D-173 and is not treated as a
                  retroactively verified owner-signed artifact. The acceptance
                  object is the five
                  records named above (roadmap §5.1 and §5.2 completion records
                  and the Phase 5 closure record; D-172 §5.9 and §6) plus the
                  evidence they cite, accepted as **offline** records. **B1–B6
                  are unblocked for preparation work.** Production activation
                  remains blocked behind the separate one-time D-139 owner
                  authorization; shipping (row 11), the AI provider (row 9) and
                  the production media provider (G-5) remain OPEN; no
                  credential, deployment or live provider connection exists.
            - [x] **Documentation review for offline mode — recorded
                  2026-11-03. This is NOT acceptance and does not close G0.**
                  The §6.2 offline evidence (71/71 live-db smoke, 350/350
                  offline unit, focused 15/15) and the outbox clock-skew repair
                  (commit `5753bfa`) were reviewed and recorded, alongside the
                  Phase 5 acceptance package (D-172 §5.9 and §6; roadmap
                  §5.1/§5.2 records plus the Phase 5 closure record). **This
                  review was not acceptance at that date and is retained as
                  history; G0 was later ACCEPTED / RESOLVED on 2026-11-12 by
                  direct owner sign-off (D-173).** Production activation remains
                  unauthorized (D-139). Shipping (row 11), production media
                  (G-5) and the AI provider (row 9) remain unselected; nothing
                  was deployed, credentialed or sent.
      - [x] **B1 (owner-scoped fashion-store stabilization slice) — media/
            gallery integrity — EXECUTED 2026-11-12 (create + update parity).**
            Creation, product update and the gallery editor now share ONE
            content-addressed media-reference gate. `createProduct` refuses
            external/hotlinked URLs and images when no media provider is
            configured; `updateProduct` accepts an optional gallery selection,
            validates every new reference before any lookup/write, and writes
            the product row plus gallery in one transaction. External/mismatched
            URLs and incomplete slots are refused without a partial update;
            existing rows keep their ids and legacy values. Focused offline tests
            cover update refusal, no-provider refusal, rolling back on a foreign
            image id, and a successful product+gallery update; gallery tests
            cover the same reference rules. This is the **local/offline** slice
            only. The phase-6 checklist's **B1 credentials** item
            (ZarinPal/Kavenegar IDs, dispatch token, webhook secret) remains
            unchecked and owner-gated (D-045).
      - [ ] **LSE — Local Storefront & E2E Verification Track (D-174,
            owner-directed 2026-11-12).** Canonical checklist:
            [`docs/roadmap/LOCAL_STOREFRONT_E2E_TRACK.md`](docs/roadmap/LOCAL_STOREFRONT_E2E_TRACK.md).
            This verifies the ALREADY IMPLEMENTED storefront; it is not a second
            storefront, not WooCommerce, and not production authorization.
            - [x] **LSE-01** Baseline reconciliation and canonical LSE record —
                  DONE 2026-11-12 (baseline `e30d42d`; historical pilot/graph
                  records classified; no code changed)
            - [x] **LSE-02** Repeatable E2E harness (`check:e2e`, loopback guard,
                  system Chrome, PASS/FAIL report) — DONE 2026-11-12
            - [x] **LSE-03** Storefront golden path: home → catalog → PDP →
                  persistent cart → synthetic checkout — DONE 2026-11-12
                  (55/55, three consecutive runs)
            - [x] **LSE-04** Fail-closed/no-DB, HTTP status, responsive/RTL and
                  basic accessibility guards — DONE 2026-11-12 (13/13; HTTP
                  200/404; 320/390/1440)
            - [x] **LSE-05** Merchant order reconciliation for the synthetic
                  checkout order — DONE 2026-11-12 (order prefix + PENDING)
            - [x] **LSE-06** Final offline/live-local/E2E verification and
                  evidence close-out — DONE 2026-11-12 (547/547 offline;
                  87/87 live; build 22 routes)
      - [x] **MCS — Multi-Carrier Shipping Track (D-175, owner-approved
            2026-11-12).** **COMPLETE (local/offline) 2026-11-12.** Canonical
            checklist:
            [`docs/roadmap/MULTI_CARRIER_SHIPPING_TRACK.md`](docs/roadmap/MULTI_CARRIER_SHIPPING_TRACK.md).
            Iran Post, Tipax and local courier behind one data-driven registry;
            all/subset/single enabled by configuration only. Local/mock only;
            real carrier credentials, API calls and go-live remain D-045/D-139.
            - [x] **MCS-01** Baseline, canonical track document and decision
                  reconciliation
            - [x] **MCS-02** Registry, validation, parcel estimate and pure
                  eligibility/quote + unit tests (11 registry + 7 config tests)
            - [x] **MCS-03** Order carrier persistence/migration, legacy fallback
                  and live tests (migration `0008`; live 88/88)
            - [x] **MCS-04** Server-authoritative checkout validation and dynamic
                  client selection
            - [x] **MCS-05** Adapter contract, hashes and three sandbox adapters
                  with timeout/retry/no-fallback tests (7/7)
            - [x] **MCS-06** Admin order and packing-slip carrier visibility
            - [x] **MCS-07** E2E extension and all/subset/single/no-eligible tests
                  (E2E 59/59)
            - [x] **MCS-08** Full verification, evidence and close-out
      - [x] **SF-UI Phase 1 — storefront editorial design foundation (D-177,
            owner-approved 2026-11-14).** **COMPLETE (local/offline) 2026-11-14**
            and committed after owner visual review. Scoped `--sf-*` token layer
            beside the untouched D-171 `--cp-*` tokens, Noto Naskh Arabic display
            face self-hosted through `next/font`, hairline rules, editorial
            masthead/hero/category circles/product cards/rails/footer, and a
            warm-ink scoped focus ring. Contrast is enforced by
            `src/__tests__/storefront-theme.test.ts` (lowest measured pairing
            **5.11:1**, `--sf-ink-muted` on `--sf-surface-muted`); admin tokens
            are pinned to their D-171 values in the same test. Browser evidence:
            `review/home-390.png`, `home-1440.png`, `catalog-390.png`,
            `catalog-1440.png`, `pdp-390.png`, `pdp-1440.png`,
            `cart-drawer-390.png`, `admin-login-1440.png`; 390/1440 review plus a
            320px overflow check (no document overflow on any of the three pages).
            Verification: typecheck exit 0, lint exit 0, build exit 0 (22 routes),
            **576 tests / 573 pass**. The 3 remaining failures are Windows
            `fs.symlink` **`EPERM` environment limiters** (no Developer Mode /
            `SeCreateSymbolicLinkPrivilege`), not code defects; they stay
            unskipped. A 4th Windows failure — a hardcoded `/tmp/media-root`
            assertion — was a real path-portability assumption and is fixed in
            the same commit (`path.resolve('/tmp/media-root')`).
        - [x] **SF-UI Phase 2A — cart drawer only.** **COMPLETE (local/offline)
              2026-11-14; committed and pushed, owner visual review PENDING**
              (Phase 1 shipped as `7bf6e34`).
              The drawer renders in a `surface="storefront"` Modal chrome: ivory
              surface, warm ink, hairlines, display-face heading, 2px ink focus
              ring and storefront buttons. Radix still owns the focus trap,
              Escape handling, heading level and the «بستن» accessible name; the
              quantity live region and every labelled stepper/remove control are
              unchanged. Checkout, cart logic and quantity rules were not
              touched. `storefront-theme.test.ts` now fails if the drawer regains
              an admin token, loses its a11y contract, or the admin dialog's
              default chrome shifts. Two drawer defects found during that review
              were fixed in the same Phase 2A set: the populated header
              (`سبد خرید (۱)`) overflowed the 390/320 viewport, and a full basket
              could exceed the viewport because the fixed dialog had no height
              cap. **Focus restoration added 2026-11-14:** the drawer remembers
              its opener in Radix's `onOpenAutoFocus` and restores it from
              `onCloseAutoFocus` (preventDefault + `resolveFocusReturn` in
              `src/lib/focus-return.ts`), falling back to the `[data-cart-trigger]`
              header button when the opener is gone, disabled or unfocusable.
              `scripts/check-cart-focus.mjs` proves it with real Chrome
              interaction (**18/18**: keyboard open, Tab/Shift+Tab trap, Escape
              and the close control return to the trigger, PDP add returns to the
              add button, a removed opener falls back, visible ink ring, 320px
              overflow, and — with the opener AND the header trigger both
              removed — focus lands on the visible `#main-content` heading via
              `focusStorefrontLandmark`, which grants `tabindex="-1"` only while
              needed and drops it on blur). Native screenshots at 390x844 and
              1440x900 (plus a fallback-focus frame) were regenerated for owner
              review and are preserved in `review/`; **the owner has not yet
              reviewed them**, and no approval is claimed. The check script stays
              tracked.
              Verification:
              typecheck, lint and build exit 0; **588 tests, 585 pass**, and only
              the three Windows symlink `EPERM` tests fail.
        - [x] **SF-UI Phase 2B — catalog editorial redesign and mobile
              ergonomics. COMPLETE, verified and owner-approved 2026-11-14.**
              The catalog page header (eyebrow, display-face `h1`, hairline rule)
              and every filter control moved onto `--sf-*`: ivory `#FFFDF9` rail,
              `#E2D8C9` hairlines, 2px radius, ink `sfChip` when pressed, hairline
              `sfField`, ink-accent ranges and checkbox. Mobile filters are a
              collapsed `aria-expanded`/`aria-controls` disclosure (desktop rail
              always open) and the grid is two-up at 390 / three-up at 1440, so a
              product title and price are in the first viewport. The skeleton now
              mirrors the 3:4 card (warm `--sf-surface-muted`, same widths and
              column gaps — verified equal within 2px at both widths); the
              no-results block and the unavailable notice are editorial, not
              admin banners. `aria-pressed`, `role="status"`, labels and the
              storefront focus ring are preserved. `scripts/check-catalog-visual.mjs`
              passes **22/22** in real Chrome (disclosure, instant filtering,
              clear, token colors, no overflow, native captures); the temporary
              unavailable/skeleton harness passed 19/19 and was removed. Gates:
              typecheck, lint and build exit 0; **592 tests, 589 pass**, only the
              three Windows symlink `EPERM` tests fail. **The owner manually
              inspected and approved all seven native catalog screenshots.**
        - [x] **SF-UI Phase 2C — PDP editorial redesign + size-chart integration.
              COMPLETE, verified and owner-approved 2026-11-14.** The PDP shell
              is editorial (breadcrumb, eyebrow, display heading, hairline rules,
              prose + hairline specs); the gallery is a 3:4 frame matching the
              catalog crop with ink controls, an ink/`aria-current` selected
              thumbnail and an editorial missing-image placeholder; the buy box
              uses `sfChip` colour/size facets, an ink CTA, `sfField` quantity and
              a LEVEL-only indicator (dot + Persian label + `IN`/`LOW`/`OUT` code,
              never a quantity). Out-of-stock size cells stay visible but
              disabled; the size-chart modal is the ONLY storefront-surface Modal
              and restores focus to its trigger through `onCloseAutoFocus` (no
              Radix Trigger on that button, no timeout). 390 is one column with
              the buy box before the description; 1440 is a 7fr/5fr
              gallery/buy-box grid. All selection rules remain in
              `variant-selection.ts`; colour reset, cap, cart-open and the Phase
              2A focus return are unchanged. `check-pdp-visual.mjs` passes
              **23/23** and the Phase 2A cart-focus regression **18/18** in real
              Chrome; the temporary missing-image harness passed 3/3 and was
              removed. Gates: typecheck, lint and build exit 0; **593 tests, 590
              pass**, only the three Windows symlink `EPERM` tests fail. **The
              owner manually inspected and approved all five native PDP
              screenshots.** The checkout shell and order-success state remain on
              `--cp-*` for Phase 2D.
        - [x] **SF-UI Phase 2D — checkout shell and order-result experience.
              COMPLETE, verified and owner-approved 2026-11-14.**
              Presentation-only: `checkout/page.tsx` and `checkout-form.tsx` now
              use the editorial shell (`SectionEyebrow`, display face, hairlines,
              `sfField`, `sfButton`, editorial notices) while submission order,
              validation, cart preflight, idempotency, shipping, server totals,
              payment status, cart clearing and redirects are unchanged. Empty,
              loading, validation, refusal and transport-error states are
              restyled; the inline sandbox result keeps «سفارش ثبت شد», reports
              `UNAVAILABLE`/«در انتظار پرداخت», says no online payment was taken,
              and replaces the now-cleared form and zero-total summary instead of
              sitting beside them. Field `role="alert"`/`aria-invalid`/
              `aria-describedby`, notice `role="status"`, keyboard order and the
              storefront ink focus ring are preserved. No admin token or shared
              admin primitive is used.
              Verification: `npm run typecheck`, `npm run lint` and `npm run
              build` exit 0; **594 tests, 594 pass, 0 fail, 0 skipped** on this
              macOS host (Windows symlink `EPERM` tests not exercised);
              `node scripts/check-checkout-visual.mjs` **41/41** real-Chrome
              checks against a disposable loopback PostgreSQL fixture with
              payment deliberately unconfigured. Native captures produced for
              approval (temporary; removed after approval):
              `review/phase-2d-checkout-390.png`, `-1440.png`, `-empty-390.png`,
              `-errors-390.png`, `-success-390.png`, `-success-1440.png`.
              **The owner inspected and approved all six captures on 2026-11-14;
              commit and fast-forward push are authorized.**
              No deployment, credential, live payment/SMS/carrier/AI provider or
              production change was made (D-045/D-139 unchanged).
        - [x] **SF-UI Phase 3 — stability, UI/UX audit and full E2E.**
              **COMPLETE 2026-11-15 — committed and fast-forward pushed.**
              Full E2E **68/68**, fail-closed **13/13**, checkout visual
              **42/42**, catalog visual **22/22**, PDP visual **24/24**, cart
              focus **19/19 three consecutive runs**, `npm run verify`
              **594/594**, build exit 0. CLS is **0.0000** on initial home,
              catalog, PDP and checkout, and on home→catalog navigation at
              390/1440 with the skeleton observed; reduced motion disables the
              skeleton animation (`animationName: none`).
              Increment 2 fixes: client validation focuses the first invalid
              checkout field before the shipping pre-check; the catalog
              `loading.tsx` uses the shared header, reserved filter geometry and
              `ProductGridSkeleton`; PDP visual checks handle the zero-image seed;
              E2E covers decrement, removal, maximum quantity, coupon refusal and
              validation focus. No deployment, provider credential or production
              change was made.
      - [ ] **G1 — provider selections (2 of 3 CLOSED 2026-10-23)**
            - [x] **O** Payment provider — decision-register row 10 —
                  **SELECTED 2026-10-23: ZarinPal (primary)**; stays swappable
                  behind the same `PaymentGateway` seam, no new dispatch path
            - [ ] **O** Shipping provider — decision-register row 11 —
                  **local/mock three-carrier layer SELECTED 2026-11-12
                  (D-175: Iran Post, Tipax, local courier)**; real credentials,
                  API calls and go-live remain OPEN and owner-gated
            - [x] **O** SMS provider — decision-register row 74 —
                  **SELECTED 2026-10-23: Kavenegar (primary)**; stays swappable
                  behind the same `ChannelAdapter` seam, no second dispatch path
      - [ ] **G2 — roadmap §6.1 payment (starts after row 10)**
            - [ ] **B** Iranian payment gateway adapter (ZarinPal / Shaparak
                  IPG) with callback verification and idempotent order updating
                  — **IN PROGRESS (2026-10-23): the ADAPTER is built and its
                  authority store is now DURABLE; the browser-return route and
                  the env binding are what still stops this box closing.**
                  (1) **The seam is unchanged.** `commerce/src/server/payments/
                  zarinpal.ts` implements the existing `PaymentGateway`
                  (`authorize()` = request step, `verifyCallback()` = verify
                  step) behind the injected `ZarinPalTransport`; it adds no
                  route and no second dispatch path, and every refusal is a
                  static Persian message that never echoes a credential.
                  (2) **The authority is stored, not remembered.** The previous
                  in-process `authority → amount` LRU cache was removed. The
                  pair now lives on the ORDER ROW (G-1): new columns
                  `payment_provider` / `payment_authority` / `payment_amount`
                  on `commerce.orders` (migration
                  `commerce/drizzle/0003_sturdy_machine_man.sql`) with
                  `orders_payment_authority_unique`,
                  `orders_payment_authorization_complete` (all three or none)
                  and `orders_payment_amount_positive`. New port
                  `commerce/src/server/payments/authority-store.ts`
                  (`PaymentAuthorizationStore`, production binding
                  `createRepositoryPaymentAuthorizationStore(resolve)`), backed
                  by two repository methods — `recordPaymentAuthorization`
                  (PENDING-guarded update) and `findPaymentAuthorization`
                  (field-narrowed read). The adapter is now stateless: a
                  callback verifies in a process that never issued the request,
                  which is the whole reason a cache was the wrong shape.
                  (3) **Request ≠ paid, still.** `recordPaymentAuthorization`
                  never touches `status` or `payment_ref_id`; an unknown or
                  non-`PENDING` order answers `false`, and the adapter then
                  REFUSES to redirect (no payment page for an order that cannot
                  be paid). A save failure is `ZARINPAL_STORE_ERROR` →
                  `UNAVAILABLE`; an authority already bound to a different
                  order violates the unique index and throws rather than
                  guessing which order the money belongs to. `paymentAmount` is
                  the REQUESTED amount (kept apart from `total_amount`), stored
                  in Toman and converted to Rial exactly once via
                  `tomanToRial`.
                  (4) **Verify reads the store.** A store read error is
                  `UNAVAILABLE`; a missing/invalid record is `DECLINED`; a
                  matching record is confirmed with the provider for its
                  amount. A REPLAY re-asks the provider (code 101) instead of
                  replaying a cached verdict, and idempotent order updating
                  stays where it already was — the provider's 101 plus the
                  `order_status_history` unique `(order_id, to_status)` guard on
                  the webhook pipeline. There is no verdict cache to go stale.
                  Evidence: `npm test` **221 tests / 54 suites, 0 fail**
                  (including the new `src/server/repository-memory.test.ts`,
                  6 tests, which drives the STORAGE contract through the real
                  checkout path: persist-and-read-back with `status` /
                  `payment_ref_id` untouched, wrong-provider miss, unknown
                  order, post-`CANCELLED` refusal, retry supersede and the
                  one-authority-two-orders refusal); `npm run typecheck` exit 0;
                  `npm run lint`
                  0 problems; `npm run db:check` "Everything's fine".
                  **Wiring (same session, G2 remainder):** (a) and (b) are now
                  CLOSED. `GET /api/payments/zarinpal/callback`
                  (`src/app/api/payments/zarinpal/callback/route.ts`, a shim over
                  `@/server/services/payment-callback`) reads `Authority` /
                  `Status`, refuses `NOK` or a missing `Status` WITHOUT verifying
                  or writing, resolves the order through the durable store (so an
                  authority recorded for another provider is a miss, never a
                  verify), asks `verifyCallback`, and applies the move through
                  `applyPaymentCallback` — the pipeline extracted from
                  `payment-webhook.ts`, so the signed webhook and the browser
                  return share ONE transition/idempotency implementation. The
                  checkout action binds the real adapter (`getPaymentGateway()` →
                  `createZarinPalGatewayFromEnv` +
                  `createRepositoryPaymentAuthorizationStore(getRepository)`),
                  the form follows `redirectUrl`, and `payment_ref_id` is still
                  written only by the verified `PAID` transition. Evidence:
                  `src/server/services/payment-callback.test.ts` (18 cases: `NOK`,
                  a missing or unrecognised `Status` never verify; `OK` transitions
                  once; a refresh AND a CONCURRENT duplicate both converge as
                  duplicates; unknown authority and provider mismatch are 404
                  without a verify; a missing authority is 400; a declined verify
                  stays `PENDING`; an unreachable provider, a throwing adapter and
                  an unreadable store are retryable 503s; a late `PAID` on a
                  `SHIPPED` order is 409 with no write; a dangling authority is
                  404; every response is `no-store`; the real route shim is driven
                  directly; and one case walks checkout → redirect → verify →
                  `PAID` end to end). `src/__tests__/live-db/
                  phase4-audit-live.test.ts` adds two **real-PostgreSQL** cases —
                  four CONCURRENT signed deliveries converge to one `PAID` row and
                  one reference, and the ZarinPal browser return verifies its
                  amount from the ORDER ROW and replays as a duplicate —
                  `npm run smoke:db` **56 tests / 0 fail** (loopback disposable
                  harness, schema reset + committed migrations). `npm test`
                  **247 tests / 56 suites, 0 fail**; `typecheck` exit 0; `lint` 0
                  problems; `db:check` "Everything's fine".
                  **Race hardening (same session):** `applyPaymentCallback` used
                  to answer `ILLEGAL_TRANSITION` (409) to a genuinely concurrent
                  duplicate, because its idempotency guard is a read taken BEFORE
                  the provider call. It now re-reads on that code and converges
                  ONLY when the order is already exactly where the verdict asked
                  for; a forbidden edge (late `PAID` on `SHIPPED`) still refuses
                  unchanged. Proven by reverting the block: the concurrent case
                  fails (17/18), restoring it passes 18/18.
                  **Still open, and why the box is NOT ticked:** (c) no
                  credential exists (D-045) and no sandbox round-trip has been
                  run — nothing was sent to ZarinPal. The live evidence above is
                  the DISPOSABLE loopback harness (`commerce-db-harness`, port
                  55432), which the suite resets and migrates itself; no staging or
                  production instance was touched.
                  Ordering note: **G0** (owner review of the fashion Phase 5
                  closure records) was OUTSTANDING at that date; it was ACCEPTED
                  / RESOLVED on 2026-11-12 (D-173). The adapter work above
                  was carried out on DIRECT owner instruction in-session and is
                  build-only — nothing was provisioned, migrated against a live
                  database, connected or credentialed, so no gate below G0 was
                  silently crossed.
                  **Local demo Mock Payment Sandbox (2026-10-24, append-only —
                  implementation-level; no gate moved, this box stays
                  UNTICKED).** `PAYMENT_MODE=mock` (exact, case-folded)
                  selects the offline mock adapter: `authorize()` answers
                  `AUTHORIZED` with a `MOCK-` reference and redirects to
                  `/api/payments/mock/callback?reference=MOCK-<orderId>`. That
                  route is 404 unless the same mode is on AND the build is not
                  production (`NODE_ENV=production` refuses both the selection
                  and the route — AC-8, D-139). Confirmation runs through the
                  SAME `applyPaymentCallback` as the webhook and the ZarinPal
                  return: `PENDING → PAID` once, a replay is `duplicate` with
                  no second audit row, no stock movement (checkout already
                  reserved it) and no second SMS job; the confirmation is only
                  QUEUED in `commerce.notification_outbox`, where the default
                  `MockSmsChannel` records it and sends nothing (D-045). A
                  `MOCK-` reference cannot be honoured by the ZarinPal return
                  (no durable `(zarinpal, authority)` record → 404 without a
                  provider call), and the demo route refuses any reference
                  without the prefix. Evidence: `npm test` 324/324 across 79
                  suites, `typecheck` exit 0, `lint` 0 problems, `build` exit 0
                  with the new dynamic route. **This is a local/demo sandbox,
                  NOT a live ZarinPal integration**, and nothing above changes:
                  (c) remains true — no credential exists and no sandbox
                  round-trip has been run.
      - [ ] **G3 — roadmap §6.2 SMS (starts after row 74)**
            - [ ] **B** SMS provider adapter (Kavenegar / MelliSMS) for OTP
                  login, order confirmation and postal tracking notifications
                  — **IN PROGRESS (2026-10-23): the ADAPTER is built behind
                  the existing seam; the owner-supplied credential, sender
                  line and provider template registration (D-045) are what
                  still stop this box closing.** (1) **The seam is
                  unchanged.** `local/canonical/sms_adapter.py` adds
                  `SmsAdapter` (the canonical `ChannelAdapter` narrowed to
                  `CH_SMS`) with two implementations — `MockSmsAdapter`
                  (DEFAULT, records and sends nothing) and
                  `KavenegarSmsAdapter` (live, construction-gated, INJECTED
                  transport, no socket in canonical code) — plus
                  `sms_channel_binding()` as the single binding a
                  composition root hands to the existing
                  `NotificationWorker`. No new queue, no second dispatch
                  path, and the order write path is untouched (row 74;
                  D-089–D-092). (2) **Configuration is env-only, read at
                  construction time:** `SMS_LIVE_ENABLED`,
                  `KAVENEGAR_API_KEY`, `KAVENEGAR_SENDER`,
                  `KAVENEGAR_TEMPLATE_MAP` (documented in `.env.example`).
                  Live mode requires the flag AND the key; the flag without
                  a key is a Class-B refusal, never a silent mock. (3) **Two
                  routes, never a guess:** OTP rides `verify/lookup.json`
                  with the code as a provider-side template token (an OTP is
                  never rendered as free text), while order
                  confirmation/tracking ride `sms/send.json` with a locally
                  rendered Persian body and the sender line. Missing
                  template, missing sender line, unusable `phone_ref` and
                  every unmapped template fail closed as permanent Class-B
                  outcomes (`template_not_registered` /
                  `sender_line_not_configured` / `invalid_recipient` /
                  `body_unavailable`) and land in the DLQ, never silently.
                  (4) **The sealed contract registry was NOT touched.** The
                  three §6.2 message kinds (`checkout.otp.v1`,
                  `order.confirmed.v1`, `order.tracking.v1`) are declared in
                  `PENDING_REGISTRY_ADMISSION` but deliberately NOT added to
                  `notification_contracts.TEMPLATES`: the Phase-17 attestation
                  hashes the template count, so admitting them moves the
                  **sealed D-168 phase-18 chain digest** recorded in
                  `DECISIONS.md` — an owner re-attestation, not a code change.
                  Verified in a pristine worktree: the new module alone leaves
                  the digest byte-identical, the registry change breaks
                  `test_007_real_chain_final_digest_matches_d168`. Today's
                  registry already carries `order.shipped.v1` on the SMS
                  channel, and the adapter appends the tracking code to that
                  body whenever the producer supplies it, so postal tracking is
                  deliverable now; OTP and order confirmation are wired and
                  unit-tested at the adapter boundary but cannot be ENQUEUED
                  until the owner admits their templates. (5)
                  **Verification:** `local/tests/test_fashion_phase6_sms_adapter.py`
                  — 35 offline tests (contracts incl. the sealed-registry
                  state, mock, gate, both provider routes, the Kavenegar code
                  table, transport failures, API-key redaction, and the
                  drop-in proof where the same worker drains SMS through the
                  mock and through the live adapter with only the adapter
                  swapped); full `local/tests` sweep green; zero network, zero
                  credentials.
                  **Still open, and why the box is NOT ticked:** (a) no
                  credential, sender line or registered provider template
                  exists (D-045) — nothing was sent and no sandbox
                  round-trip was run; the delivery-report contract is still
                  owner-supplied and unimplemented; (b) **owner
                  re-attestation of the D-168 chain digest is required to
                  admit the three §6.2 templates** — until then OTP and
                  order-confirmation events are rejected as unknown templates
                  before queueing; (c) the storefront OTP step (roadmap §3.4)
                  and the §2.3 buyer SMS trigger are still **not built** — the
                  phone number is stored as the identity only, so no producer
                  emits these events yet.
                  Ordering note: **G0** (owner review of the fashion Phase 5
                  closure records) was OUTSTANDING at that date; it was ACCEPTED
                  / RESOLVED on 2026-11-12 (D-173). This work is build-only and
                  crossed no gate.
            - [ ] **B** §2.3 buyer SMS trigger + order-confirmation outbox —
                  **BUILT & VERIFIED (2026-10-24, `commerce/`); the box stays
                  unticked for the credential reason above, not for missing
                  code.** This closes item (c) of the adapter record **for the
                  app path**: the `PAID` transition now emits the buyer SMS.
                  (1) **Outbox, not an inline send.** The same transaction that
                  moves an order to `PAID` (shared by the signed webhook, the
                  ZarinPal browser return and the merchant panel) inserts one
                  `commerce.notification_outbox` row — migration
                  `commerce/drizzle/0004_order_notification_outbox.sql`
                  (`notification_outbox`, enums `notification_channel` /
                  `notification_status`, UNIQUE `(order_id, kind, channel)`,
                  due-scan index, CHECKs for known kind / non-negative attempts /
                  `SENT ⇔ sent_at` / object payload, cascading FK).
                  `CANCELLED` announces nothing.
                  (2) **Exactly-once is structural.** Enqueue is
                  `ON CONFLICT DO NOTHING`; the claim is `PENDING → SENDING`
                  under `FOR UPDATE SKIP LOCKED` with an attempt bump, so one
                  dispatcher owns a row; a `SENT` row is never claimable; a
                  crashed claimant's `SENDING` lease expires and the row is
                  retried (at-least-once in that window, stated rather than
                  hidden).
                  (3) **No PII in the queue.** No phone, no body, no credential:
                  the recipient is resolved from `commerce.customers` and the
                  body is rendered at dispatch, so a corrected number is not
                  shadowed and a body edit is a code change.
                  (4) **Seam unchanged.** `SmsChannel` port with
                  `MockSmsChannel` as DEFAULT (D-045: records, sends nothing) and
                  `KavenegarSmsChannel` live only behind `SMS_LIVE_ENABLED=true`
                  + key + sender over an INJECTED transport; the flag without
                  credentials is a REFUSAL that claims nothing, never a silent
                  mock. Retry classification mirrors `classifyKavenegarStatus`
                  (including `retryAfterSeconds`), bounded by
                  `MAX_SMS_ATTEMPTS`.
                  (5) **Trigger.** `POST /api/internal/notifications/dispatch`
                  (bearer `NOTIFICATIONS_DISPATCH_TOKEN`, constant-time over
                  digests, `no-store`, report-only body). Unset token → 503 with
                  nothing claimed. **No scheduler is invented** — a cron/operator
                  call is the trigger, and not calling it is safe.
                  (6) **The sealed registry was NOT touched:**
                  `order.confirmed.v1` is still absent from
                  `notification_contracts.TEMPLATES`, so the D-168 phase-18 chain
                  digest is byte-identical; the app queue carries its own body
                  table (G-1/G-2). The O package below is therefore still the
                  gate for the canonical worker and OTP.
                  (7) **Evidence.** `npm test` **298 tests / 73 suites, 0 fail**;
                  `commerce/src/__tests__/live-db/phase6-notifications-live.test.ts`
                  **13 real-PostgreSQL cases** against the disposable loopback
                  harness (migration 0004 objects, `23505` on a duplicate
                  enqueue, two CONCURRENT `PAID` writes → one row + one trail
                  entry, no phone/body in the row, two racing claimants get
                  DISJOINT batches, fresh lease respected / stale reclaimed,
                  spent row never claimed, one message per order, transient × 3
                  → `FAILED`, endpoint drains the queue while a tokenless caller
                  claims nothing); `npm run smoke:db` **68 tests / 0 fail**
                  (migrations 0000–0004); `typecheck` exit 0; `lint` 0 problems;
                  `db:check` “Everything's fine”. Nothing was sent to Kavenegar.
                  **Still open:** the live round-trip needs the owner credential
                  (D-045); the storefront OTP step (§3.4) is unbuilt; and no
                  scheduler exists, so delivery depends on an operator or cron
                  calling the endpoint.
                  (8) **Clock-skew repair (2026-11-03, append-only — commit
                  `5753bfa`).** The claim compared `next_attempt_at` (stamped by
                  the database `now()` at enqueue) against the application
                  host's clock alone, so a host running a few milliseconds
                  behind the server saw freshly queued rows as future-dated. The
                  claim now evaluates due-ness against the later of the two
                  clocks (`greatest(now(), $now)`) and stamps `updated_at` with
                  that SAME reference instant — the half that keeps a lagging
                  claimant's fresh lease from reading as expired, which was a
                  duplicate-send window. `now()` is kept (transaction-start) so
                  the pending predicate, the lease floor and the written lease
                  read one identical value; no grace period, no schema or
                  migration change, no weakened assertion, and injected clocks
                  still advance time. Evidence: focused live file **15 tests, 15
                  pass, 0 fail, 0 skip**; `npm run smoke:db` **71 tests, 71 pass,
                  0 fail, 0 skip**; `npm test` **350 tests, 350 pass, 0 fail, 0
                  skip**; `typecheck` / `lint` / `db:check` exit 0. The
                  lagging-claimant case fails on `HEAD` and the lease case fails
                  on the intermediate fix, so both are demonstrated regressions.
                  Nothing was sent, no credential exists (D-045), and no staging
                  or production database was touched.
            - [ ] **O — registry admission of the three §6.2 buyer
                  templates (owner decision package, recorded 2026-10-23;
                  audit-only — nothing was admitted and no sealed value
                  was touched).** `checkout.otp.v1`, `order.confirmed.v1`
                  and `order.tracking.v1` remain OUT of
                  `notification_contracts.TEMPLATES`; the adapter that
                  serves them exists and is offline-verified
                  (`PENDING_REGISTRY_ADMISSION`). The gate is mechanical,
                  and it was MEASURED this session, not quoted:
                  (1) **What moves.** `live_wiring_phase17_igniter.py:521`
                  puts `len(TEMPLATES)` in NTF-03's summary; `run()`
                  (`:997`) feeds it to `_emit` as `contracts=`
                  (`:320`, `:1021`), and `Phase17Attestation.to_dict()`
                  (`:237`) is the hashed payload — so the phase-17 digest
                  moves. The phase-18 attestation carries that value as
                  `phase17_digest` (`live_wiring_phase18_igniter.py:258`,
                  `:274`), so its digest moves too, and
                  `test_007_real_chain_final_digest_matches_d168`
                  (`test_live_wiring_completion.py:212-213`) pins the
                  phase-18 digest to `0026f4c94a11872a…` — the value in
                  `DECISIONS.md` row 71 (D-169),
                  `docs/deployment/phase-18-live-wiring-report.md:107`
                  and `phase-19-reconciliation-report.md:54`.
                  (2) **Measured in a discarded pristine worktree at
                  `f1ebc4e`** (templates added exactly as proposed in (3),
                  then removed): phase-17 `048952dc580d9add…` →
                  `f23a69807b79f7a8739671d3d3f4dd00823124f8394f67d2f8b3781b230c1e03`,
                  phase-18 `0026f4c94a11872a…` →
                  `643b68799b5edde3a432ac54f34e326c8b1902cefd0e74050617c929a284b3dd`,
                  and `test_007` FAILS as designed. Unmodified `f1ebc4e`
                  keeps both digests byte-identical (94/94 OK across
                  `test_live_wiring_completion` + `test_live_wiring_phase18`).
                  (3) **The exact admission delta the owner is asked to
                  approve:** `checkout.otp.v1` — channels `(CH_SMS,)`,
                  `min_priority PR_HIGH`, `required_vars ("phone_ref",
                  "otp_code")`; `order.confirmed.v1` — `(CH_SMS,)`,
                  `PR_NORMAL`, `("phone_ref", "order_ref")`;
                  `order.tracking.v1` — `(CH_SMS,)`, `PR_NORMAL`,
                  `("phone_ref", "order_ref", "tracking_code")`.
                  (4) **Two findings the same ruling has to cover, because
                  admission makes them REACHABLE** (both live on the
                  SEALED D-089/D-092 surface, so they are recorded for the
                  owner, not changed here): (a) `NotificationEngine.enqueue`
                  persists `event["variables"]` verbatim in the durable
                  outbox ref (`notification_engine.py:281-295`) and the
                  default redactor is the identity function (`:187`), so
                  an admitted `checkout.otp.v1` would store a LIVE
                  one-time code in `events.event_record` for as long as
                  the retry ladder can read it — the adapter's OTP route
                  needs that value at dispatch; (b) `normalize_recipient`
                  accepts only a literal Iranian MSISDN, so every admitted
                  SMS template makes `variables.phone_ref` durable
                  customer PII in that same store — a symbolic `phone_ref`
                  can never be sent.
                  (5) **Affected artifacts on approval:**
                  `notification_contracts.TEMPLATES` (3 entries),
                  `sms_adapter.PENDING_REGISTRY_ADMISSION` (emptied), the
                  roadmap §6.2 record, this entry, `docs/phases/
                  phase-14-notifications.md` (row 30's SMS template note),
                  and a NEW dated re-attestation — the historical
                  `0026f4c94a11872a…` record is preserved, never edited
                  (§2.1).
                  (6) **Verification an approval must re-run, in order:**
                  `python3 -m unittest local.tests.test_live_wiring_phase17
                  local.tests.test_live_wiring_phase18
                  local.tests.test_live_wiring_completion` (the phase-18
                  pin is RE-BASED deliberately, never loosened);
                  `python3 -m unittest
                  local.tests.test_fashion_phase6_sms_adapter` (its
                  `PENDING_REGISTRY_ADMISSION` assertion flips);
                  `python3 -m unittest discover -s local/tests -p
                  "test_*.py"`.
                  (7) **Rollback:** revert the registry delta and the
                  re-based pin; the adapter, the Persian bodies and the OTP
                  route are untouched by either state.
                  (8) **Authorization required, exactly:** an owner ruling
                  that admits these three ids with the contracts in (3),
                  rules on (4)(a)/(b), and accepts a NEW phase-17/18
                  re-attestation as the SUCCESSOR to the sealed digest.
                  Nothing less admits them; a side-registry, a renamed
                  count or a loosened pin is not an alternative
                  (`sms_adapter.py:42-52` states the same boundary).
      - [ ] **G4 — roadmap §6.3 hardening**
            - [x] **B5 — local notification dispatch scheduler (2026-11-03,
                  LOCAL/MOCK ONLY).** `commerce/scripts/dispatch-scheduler.mjs`
                  (`npm run scheduler:notifications`, `-- --once` for cron)
                  calls `POST /api/internal/notifications/dispatch` on an
                  interval. Fail-closed: no `NOTIFICATIONS_DISPATCH_TOKEN` →
                  exit 2 before any request; a non-loopback
                  `NOTIFICATIONS_DISPATCH_URL` → exit 2 with no override; 401/403
                  or an endpoint configuration code → exit 3 without retrying;
                  network/5xx → 250 ms–2 s backoff, then exit 4. Empty batches
                  sleep a full interval; a drained batch continues immediately
                  (bounded per tick); the token is never logged. Evidence:
                  `src/server/notifications/dispatch-scheduler.test.ts` spawns
                  the real runner against a loopback server wrapping the REAL
                  endpoint and queue (auth, drain+settle, second-pass no-op,
                  empty run, no-token, non-loopback, wrong-token, 503 retry).
                  Nothing deployed, no credential, no live SMS; the deployed
                  environment's scheduler remains part of B3's cutover.
            - [x] **B** Containerized build verification on the local stack
                  *(2026-10-23: DONE — the image was built from the pinned
                  base, the compose stack came up `healthy`, the probe and
                  the runtime constraint inspection all PASSED; see the
                  container verification record appended below)*
            - **[§6.3 hardening — implementation record 2026-10-23
              (append-only; artifacts only, nothing deployed)]** The
              container artifacts and the readiness contract now EXIST
              under `commerce/`. No stage, registry, digest, credential
              or deployment manifest was touched, no image was built and
              nothing was staged/committed *(both superseded by the
              container verification record appended at the end of this
              block: commit `e5515dc`, image built, stack verified)*. Gap
              states (numbering from
              the 2026-10-23 §6.3 inventory draft):
              - **G-1 — container artifacts: IMPLEMENTED → VERIFIED
                (2026-10-23 build + run evidence below).**
                `commerce/Dockerfile` (multi-stage, digest-pinned
                `node:20-alpine@sha256:fb4cd12c…`, `standalone` runner,
                `USER node`, `node -e` probe) and
                `commerce/.dockerignore` (env/build/test context
                excluded, `.env.example` kept), both materialized from
                the ratified `docs/deployment/control-plane-container-
                spec.md` §3/§4 so the repository has ONE Next image
                shape instead of two dialects. The image was **not** built
                while this record was written (no external request was
                made then), so the status was IMPLEMENTED; it was
                subsequently built and run under explicit owner
                authorization — the container verification record appended
                at the end of this block is that evidence.
              - **G-2 — readiness endpoint: IMPLEMENTED + VERIFIED
                live.** `GET /healthz` (`commerce/src/app/healthz/
                route.ts`, a three-line shim) → `src/server/services/
                health.ts` → `probeCanonicalDatabase()` in
                `src/server/db-context.ts` (same cached pool, `SELECT 1`
                with a 2 s budget). Fail-closed matrix: absent/blank
                `DATABASE_URL` → `503 db_unconfigured` with no probe;
                configured but failing/timing out → `503 db_unreachable`
                with the driver message swallowed (it can carry a
                connection string, D-114/D-124); only a resolving probe
                yields `200 {"status":"ok"}`. Every answer carries
                `cache-control: no-store`, and `force-dynamic` keeps a
                build-time `503` from being baked into the image. Proven
                against `next start` on loopback: **200** with the
                harness, **503 db_unconfigured** without the variable,
                **503 db_unreachable** against a closed port; 8 offline
                unit tests (`health.test.ts`) pin the refusal matrix.
                Deliberate divergence from spec §5's "dependency-free"
                option, recorded here: this surface owns a DB
                credential, so a dependency-free ping would report
                healthy while serving nothing — the false pass D-171
                §2.2 forbids.
              - **G-3 — compose wiring: IMPLEMENTED → VERIFIED for LOCAL
                verification only.** `commerce/docker-compose.local.yml`
                adds `commerce-web` (loopback `127.0.0.1:13000`→3000,
                `read_only`, `tmpfs` for `/tmp` + `/app/.next/cache`,
                `cap_drop: [ALL]`, `no-new-privileges`, 512 m / 1.0 cpu,
                explicit healthcheck, `restart: "no"`). **Staging,
                production and the Dokploy template still declare no
                commerce service** — that stays owner-gated (the `B`
                bullet below; C-1/C-2/C-8).
              - **G-4 — payment variables: IMPLEMENTED at the local
                boundary only.** The compose file maps
                `COMMERCE_PAYMENT_WEBHOOK_SECRET`, `ZARINPAL_MERCHANT_ID`,
                `ZARINPAL_CALLBACK_URL` and `ZARINPAL_SANDBOX` from the
                host with empty defaults (`${VAR:-}`), so an unset
                variable reaches the container as an EMPTY STRING and
                the app refuses (webhook `503`, payments `UNAVAILABLE`,
                order stays `PENDING`) rather than degrading. **SMS
                variables are deliberately NOT mapped:** no module under
                `commerce/src` reads `KAVENEGAR_*` or `SMS_LIVE_ENABLED`
                (grep-verified), the channel lives behind the Python
                notification seam, and a dead switch there would
                misrepresent the wiring as real. The deployment
                envelopes (`local/infra/.env.staging`, `compose.staging
                .yml`, `compose.prod.yml`, Dokploy `REQUIRED_SECRETS`)
                are unchanged and still carry none of these keys.
              - **G-5 — Dokploy placeholder digests: UNCHANGED
                (owner-gated).** `docker-compose.dokploy.yaml` still
                carries the `@sha256:aaaa…`/`bbbb…` placeholders and is
                still rendered by `stage_d_compose_generator.py`.
                Registering a real image remains C-8.
              - **§6.3 hardening — container verification record 2026-10-23
                (append-only; run under explicit owner authorization to
                pull the pinned base and execute the stack; local only,
                nothing pushed to any registry, stack torn down after).**
                Artifacts under test are commit `e5515dc`. Sequence:
                `docker build -f commerce/Dockerfile -t commerce:local
                commerce` → `docker compose -f
                commerce/docker-compose.local.yml up --wait` → host probe
                → `docker inspect` + `docker exec` constraint checks → two
                in-container negative probes → `down`. The DB was the
                pre-existing local harness, reached from inside the
                container as `host.docker.internal:55432` with the
                documented harness credential (no new credential minted).
                - **Build: PASS (rc=0).** The first attempt failed for a
                  PATH reason, not a manifest defect: `#2 ERROR: error
                  getting credentials - exec: "docker-credential-desktop":
                  executable file not found in $PATH` while resolving the
                  `docker/dockerfile:1.7` frontend. Re-run with
                  `$HOME/.docker/bin` on PATH → rc=0. **No repository file
                  was edited to make the build pass.**
                - **Image:** `commerce:local`, 291 MB,
                  `sha256:c9ddfb9b1dd4…`; the `deps` stage resolved
                  `FROM docker.io/library/node:20-alpine@sha256:fb4cd12c85ee03686f6af5362a0b0d56d50c58a04632e6c0fb8363f609372293`
                  — the pinned digest, not a floating tag.
                - **Runner payload:** `/app` contains exactly `.next`,
                  `node_modules`, `package.json`, `server.js`. No `src/`,
                  no `.env*`, no `tsconfig`, no test or build context
                  reached the runner stage; the process runs as uid 1000
                  with no user override.
                - **Route compiled into the artifact:** the in-image
                  builder printed `ƒ /healthz` in the route table
                  alongside `ƒ /api/webhooks/payment` — the readiness route
                  exists in the shipped build, not only under `next start`
                  on the host.
                - **Compose up: PASS** — `up --wait --wait-timeout 180`
                  exited 0 with `Container aobe-commerce-local Healthy`,
                  `health=healthy`, `failingstreak=0`, last healthcheck
                  `rc=0`. Port mapping is `3000/tcp ->
                  127.0.0.1:13000` (loopback only).
                - **Host probe:** `GET http://127.0.0.1:13000/healthz` →
                  **200**, `cache-control: no-store`, body
                  `{"status":"ok"}`.
                - **Structural constraints (`docker inspect`):**
                  `ReadonlyRootfs=true`, `CapDrop=[ALL]`,
                  `SecurityOpt=[no-new-privileges:true]`,
                  `Tmpfs={/app/.next/cache, /tmp}`,
                  `Memory=536870912` (512 MiB), `NanoCpus=1000000000`
                  (1.0 CPU), `User=node`, `Privileged=false`.
                - **Runtime constraints (inside the container):** `id` →
                  `uid=1000(node) gid=1000(node) groups=1000(node)`;
                  `CapPrm`/`CapEff`/`CapBnd` all
                  `0000000000000000` (every capability dropped, bounding
                  set included); `touch /probe-write` → `Read-only file
                  system`; `touch /app/.next/cache/probe` → `TMPFS_OK`, so
                  the single writable path is the mounted tmpfs.
                - **Fail-closed matrix reproduced INSIDE the image** (same
                  artifact, one-off containers): harness URL → **200**;
                  no `DATABASE_URL` → **503**
                  `{"status":"unavailable","reason":"db_unconfigured"}`;
                  `host.docker.internal:55999` → **503**
                  `{"reason":"db_unreachable"}`. This is what proves the
                  200 is caused by a resolving DB probe rather than a
                  static answer (D-171 §2.2).
                - **No credential leak:** the container log holds
                  `▲ Next.js 16.3.8` and `✓ Ready in 0ms` only — no
                  connection string, no driver error text.
                - **Teardown: clean** — `docker compose … down` rc=0,
                  container and the `commerce_default` network removed,
                  port 13000 free, zero `aobe-commerce-local`/`aobe-neg-*`
                  residue, no volume created; the pre-existing harness
                  container was left running and untouched. `git status`
                  before and after the run is identical.
                - **States after verification:** G-1 **VERIFIED** (local
                  image build), G-2 **VERIFIED** (host and in-container),
                  G-3 **VERIFIED for LOCAL mode only**. G-5 and every
                  staging/production/Dokploy entry stay **unchanged and
                  owner-gated** (C-1/C-2/C-8); no image was pushed and no
                  digest placeholder was replaced. Containerization of the
                  D-171 control plane is a different surface (already
                  Route-A verified) and was not touched here.
              - [x] **B** Staging deployment readiness and the production cutover
                    checklist — **DONE 2026-10-24 (Phase 6 Step 5): the
                    checklist is now a TRACKED artifact and the readiness
                    assessment has been executed, not asserted.**
                    `docs/deployment/phase-6-cutover-checklist.md` carries
                    11 deliverables, the 9-variable env contract with each
                    unset behaviour, **33 clauses** (24 `[AUTO]` executed
                    and passed, 9 `[BLOCKED]` on owner acts), the verdict
                    (**build/artifact GO · production activation NO-GO**),
                    the ordered operator sequence, post-cutover checks and
                    the evidence table. The earlier draft lived in `/tmp`
                    and was LOST when the host restarted; it was
                    reconstructed from repository evidence, and promoting
                    it was done here on direct owner instruction (the
                    previous record reserved that edit for the owner — the
                    instruction supersedes it; no gate moved).
                    Re-verification on this tree: `npm run verify` →
                    **298 tests / 74 suites, 0 fail**, lint 0, typecheck
                    exit 0, `db:check` “Everything's fine” (run with
                    `COMMERCE_DATABASE_URL` UNSET: `npm test` also executes
                    the compiled live suites when that variable is
                    exported, so with it set and the harness down the gate
                    fails loudly `ECONNREFUSED 127.0.0.1:55432` — correct
                    fail-closed behaviour, recorded as an environment
                    caveat in the checklist §6, not a defect); `npm run
                    smoke:db` → **68 / 0**; `docker build` → **rc=0**,
                    `commerce:local` 292 MB `sha256:71cecbc07197…`;
                    `compose build` → `aobe-commerce-local:verify`
                    `sha256:920a115e8acd…`; `compose up --wait` → healthy
                    under `read_only`/`cap_drop:[ALL]`/`no-new-privileges`/
                    tmpfs/512 MiB/1.0 CPU/`USER node`. **New evidence this
                    step:** `/healthz` **200** on the host and the SAME
                    fail-closed matrix **inside the image** (no
                    `DATABASE_URL` → 503 `db_unconfigured`; closed port →
                    503 `db_unreachable`); the dispatch endpoint **in the
                    shipped artifact** answering 503 unset-token /
                    401 no-bearer / 401 wrong-bearer / 405 on `GET`;
                    `SMS_LIVE_ENABLED=true` without a key → 503
                    `SMS_LIVE_MODE_MISSING_CREDENTIAL` with the queued row
                    left `PENDING` at attempts 0; then a real drain
                    `claimed 1 / sent 1` (row `SENT` with a provider id)
                    and a second call `claimed 0`. **One real packaging
                    defect found and recorded (P6-C4):** `compose up`
                    silently reused a pre-§6.2 image tag, so the dispatch
                    route answered **404** until `compose build` ran —
                    cutover must build or pin a digest, never trust a tag.
                    **Correction to the §6.3 G-4 gap above, dated:** that
                    entry says SMS variables are “deliberately NOT mapped”
                    because no module reads them; §6.2 step 4 made that
                    false (`sms.ts`, `dispatch-endpoint.ts` read
                    `SMS_LIVE_ENABLED`, `KAVENEGAR_API_KEY`,
                    `KAVENEGAR_SENDER`, `NOTIFICATIONS_DISPATCH_TOKEN`), so
                    `commerce/docker-compose.local.yml` now maps all four
                    with `${VAR:-}` empty defaults — empty means mock
                    (sends nothing), and the staging/production/Dokploy
                    envelopes still carry none of them (owner act).
                    **Nothing deployed, provisioned, migrated outside the
                    disposable harness, pushed to a registry, or
                    credentialed (D-045/D-139).** Remaining owner-gated
                    production blockers, exactly as tabled in the
                    checklist §4: **B1** D-045 credentials (ZarinPal
                    merchant id + callback URL, Kavenegar key + sender,
                    dispatch token, webhook secret) · **B2** D-168 sealed
                    template re-attestation (canonical worker + OTP only —
                    the app path renders its own bodies) · **B3** D-139
                    deployment authorization + manifest/probe wiring
                    (C-1/C-2) · **B4** G-5/C-8 digest pinning · **B5** a
                    scheduler that calls the dispatch endpoint · **B6**
                    MON-001 observability and a rollback drill.
    - [x] **Phase 2 audit-record gap — CLOSED 2026-10-13 by the Phase 4
          transition work (above):** the merchant-panel requirement that
          an irreversible action be auditable is now met — every order
          status change appends `commerce.order_status_history` (previous
          status, new status, actor, metadata, timestamp) in the same
          transaction as the move, so the "no auditable record is
          written" half of this gap no longer holds. The trail is a
          track-local record inside the `commerce` namespace; enrolling
          the track in the engine's canonical provenance is still an
          owner schema decision, and this work neither made nor implied
          it.
    - [ ] **Phase 2 open gaps (still recorded, not silently resolved):**
          the low-stock threshold is a constant + override seam, not yet
          merchant-configurable; and the media-storage (G-5) and SMS
          (G-4) seams stay open, with the panel refusing/stating each
          rather than faking them
    - [ ] Standing gates unchanged: no deployment, provisioning,
          connection or live credential is authorized by D-172
          (D-045/D-139); owner review of each phase completion record
          before the next phase starts

## Blocked / do-not-start

Forbidden until their phase begins (MASTER_PLAN §16). Do not start
these even if they seem helpful:

- [x] ~~Phase 3 — WooCommerce foundation~~ — **unblocked (2026-09-12,
      owner opened Phase 3)**; Batch 1 design recorded via
      D-034–D-045 (see below)
- [ ] Phase 4 — Infrastructure (no hosting, DNS, backups setup)
- [x] ~~Phase 5 — n8n foundation~~ — **unblocked and CLOSED at
      foundation level (2026-09-14, D-059 Option A; M1–M4 shipped,
      gate report passed)** — local-only (D-053); owner activation
      steps (credential + error-workflow designation) pending per the
      gate report §5; production n8n and real credentials remain
      forbidden (D-045)
- [x] ~~Phase 6 — Notion Business OS~~ — **CLOSED at foundation level
      (2026-09-15, M1–M4 shipped; final commit `9ab29e5`; gate:
      conformance matrix A–H green against both D-027 stores)** —
      kickoff recorded 2026-09-15 (`docs/reports/
      phase-6-kickoff-and-roadmap.md`): design/contract-first roadmap
      (M1–M4), D-027-corrected Notion idempotency, D-050 authority
      matrix; **D-060 Approved — Option A, amended 2026-09-15**
      (canonical PostgreSQL = HITL/incident SSOT, Notion mirrors;
      lifecycle extended with Scheduled/Rejected/Archived;
      idempotency key refined with revision_marker — marker source
      owner-gated pending Notion API verification) — M1 blueprint
      scaffolded at
      `docs/phases/phase-06-notion-business-os.md`; **D-061 Accepted**
      (undefined_table stays Class E, no logic change); **M2 contracts
      + D-027 ingestion path implemented** (`local/canonical/
      notion_contracts.py`, `local/canonical/notion_ingest.py`: 9-state
      machine, revision-marker key, live-PostgreSQL event store with
      dedupe/conflict/HITL semantics, D-026 provenance; 16 live
      integration tests, 0 skips); **M3 adapter + polling engine
      implemented** (`local/services/notion_adapter.py`:
      NotionProvider boundary, MockNotionAdapter, PollingEngine with
      per-page cursor — unchanged pages emit nothing, changed markers
      yield new D-027 events; error boundary captures malformed
      adapter output without crashing; 17 adapter/engine tests,
      live + offline); **M4 integrity audit + conformance proof
      complete** (frozen matrix `local/tests/fixtures/notion/
      conformance_matrix.json` rows A–H executed against BOTH stores;
      fixes: failed-marker suppression stops D-052 auto-retry loops,
      provenance on failed deliveries, wall-clock excluded from
      pre-key identity, store-neutral conflict re-raise, psql
      trailing-field sentinel; **Notion connectivity explicitly
      deferred, owner-gated — no credentials used or created**).
      Standing owner gate: no Notion workspace automation; live
      connectivity verification = separate owner-gated milestone.
      **Live wiring shipped 2026-09-21 (outbound client contracts on
      the D-060 seam):** `local/canonical/notion_live.py` —
      `LiveNotionClient` (construction-gated under D-045:
      `NOTION_LIVE_ENABLED=true` + `NOTION_API_KEY` both required,
      injected transport mandatory — direct HTTP forbidden; token
      redacted from every escaping error), safe block/page mapping
      (`to_notion_blocks`/`from_notion_page`: content model ⇄ Notion
      children byte-equal, local Class-B rejections BEFORE any
      request build, unknown block types skipped forward-safely),
      deterministic `NotionPacer` at Notion's documented 3 req/sec
      average (1-second sliding window; waits returned as verdicts,
      caller owns sleeping), jitter-free exponential backoff PLANS
      with Retry-After floor (deterministic, D-126 precedent; no
      sleeps in the pure module), D-052-aligned classification
      (429→C carrying retry_after, 401/403→E human-gated,
      5xx→A transient, 400 validation→B terminal), and
      `redact_notion` stripping token material AND object ids
      (D-124 zero-leak). Health/contract drill
      `local/scripts/validate_notion_live.py`: offline synthetic
      round-trip (gate matrix, mapping, limiter, taxonomy,
      redaction) + opt-in read-only `/v1/users/me` live probe behind
      the same gate (exit 2 without — none exist). Suite 31/31 ×2;
      battery 1013/1013 ×2, zero skips. Standing owner gate: no
      Notion credentials exist, none requested (D-045) — live
      workspace automation remains the owner-gated milestone.
- [x] Phase 12 — Order Management System — **CLOSED at foundation
      level (2026-09-16), D-081–D-084 all owner-approved**:
      D-081 order contract (`local/canonical/oms_contracts.py`:
      canonical Order with line items bound to Product ID / Variant
      ID / SKU — identities never derived from each other; money as
      strict integer minor units with float rejection; lifecycle
      `PLACED → VALIDATED → FULFILLING → COMPLETED` + CANCELLED from
      any pre-COMPLETED state + REFUNDED from COMPLETED only;
      CANCELLED/REFUNDED absolute terminals; `client_order_id`
      SHA-256 idempotency — replay = skipped_duplicate, conflicting
      payload = integrity error); D-082 inventory
      (`oms_engine.py` + `oms.inventory`/`oms.reservation` schema:
      provider-neutral InventoryStore; live PgInventory guarded
      conditional UPDATE — the row lock — no read-modify-write
      anywhere; deterministic insufficient_stock; in-call rollback on
      multi-line partial failure; JSON parity store; reservation
      ledger drives release on CANCELLED/REFUNDED/TTL-expiry);
      D-083 payment-neutral boundary (markers pending/unpaid only,
      no gateway module, no credentials) + fulfillment notifications
      through the Phase 11 FanOutEngine with caller-configured
      targets (the OMS never invents destinations; notification
      failure never blocks the order — D-077 isolation proven);
      D-084 audit + reconciliation (every transition a D-027 event
      with D-026 provenance; OmsReconciliationWorker auto-cancels
      orphaned FULFILLING orders past configurable TTL with reason
      `fulfillment_ttl_expired`, returns reserved stock, never
      touches COMPLETED, dry-audit mode).
      Phase 12 suite 37/37 (incl. live-PG E2E: full lifecycle, real
      row-lock oversell — single winner of 10 concurrent buyers —,
      TTL reconciliation with stock return, restart-safety,
      notification isolation); battery 498/498 zero-skip; ladder
      46/46; AST audit clean (zero network imports, zero platform/
      price/publication refs, zero payment-gateway paths, zero
      os.environ access); secret scan clean; diff-check PASS.
      Suite-found defects fixed in-batch: silent float truncation of
      money (strict integer coercion), dead notification bridge
      (targets now caller-configured), partial-reservation rollback
      hole (in-call tracking), PG integer cast at boundary,
      provenance-surface mismatch. Standing owner gate: payment
      gateway and live store credentials (D-045) — none exist, none
      requested.
- [ ] Work item — **Portable multi-agent shared-memory layer (MemWal)**
      — **FOUNDATION IMPLEMENTED (2026-09-22; D-142 Approved)**:
      local-first memory layer shipped behind the injected,
      provider-neutral seam — `local/src/memory/vector_store.py`
      (pgvector-compatible SSOT store: pinned DDL, HNSW hook,
      deterministic summarization pruning, deep zero-leak redaction
      on write AND read) and `local/src/memory/memwal_adapter.py`
      (portable hash-chained `memwal.wal.v1` artifacts, offline-first
      sync with transparent local-SSOT fallback, D-125      snapshot composition). Remaining: Walrus/relayer connectivity at
      live-AI-integration time — external connectivity and
      credentials remain owner-gated (D-045); **nothing installed,
      connected, or integrated** on the external side; memory writes
      stay non-authoritative (D-026/D-027); zero-leak redaction
      enforced (D-114/D-124). **Consumers wired (2026-09-22):**
      `local/src/ai/memory_interceptor.py` — Phase 7/8 pipelines get
      memory context via `prompt_payload["memory_context"]`
      (guidelines / similar interactions / session summary) and
      completed interactions + evaluation summaries are written back
      behind a new D-127 `memory_ops` budget resource; EVERY memory
      hop degrades gracefully (store failure, budget refusal, missing
      store ⇒ zero-shot continuation, honest per-op reports) and the
      canonical AI boundary is untouched. Stage D smoke gains S-07
      (Stage H export→dry-run-import parity proof inside every smoke
      run; 11/11). `test_memory_ai_integration.py` 17/17 ×2.
      **Publishing feedback loop (2026-09-22):**
      `local/src/publishing/` — context-aware orchestrator over the
      canonical Phase 10 calendar + Phase 11 outbox publishers
      (schedule → DUE → per-target dispatch → deterministic retry
      ladder → durable DLQ rows in the SSOT → budget-gated engagement
      feedback into VectorStore + WAL export). At-most-once preserved
      end-to-end (terminal-post skip + canonical vault guard);
      receipts/deep-redacted everywhere; `memory_interceptor` reused
      for budget gating. `test_publishing_pipeline_e2e.py` 10/10 ×2.
      **Commerce & workspace sync (2026-09-22, Phase 13–16 facades):**
      `local/src/commerce/sync_orchestrator.py` — bidirectional
      WooCommerce ⇄ SSOT: HMAC-SHA256 fail-closed webhook intake →
      canonical OMS lifecycle (fingerprint-addressed at-most-once;
      replay ⇒ duplicate, conflicting payload ⇒ conflict verdict),
      SSOT-first outbound transitions with D-052-classified sync
      results, refunds routed through the canonical lifecycle;
      `local/src/integrations/notion_adapter.py` — replication facade
      over the shipped Notion boundary (injected provider D-045,
      canonical ingest idempotency, backpressure fails closed,
      D-124-redacted payload builders); `local/src/commerce/
      support_memory_bridge.py` — Phase 16 support agent reads the
      D-142 vector store (FAQ/product/policy knowledge, budget-gated,
      redacted before embedding) plus an injected SSOT order lookup
      (PII-safe refs only), zero-blockage template fallback on any
      failure, memory never order-authority.
      `test_commerce_and_workspace_e2e.py` 24/24 ×2.
      **Analytics & strategy (2026-09-22, Phase 17/18 facades):**
      `local/src/analytics/campaign_correlator.py` — deterministic
      ROAS / funnel / engagement-to-revenue attribution over the
      canonical D-087 correlator (48h window, latest-publication
      join, unattributed orders preserved); winning-campaign
      summaries deep-redacted BEFORE embedding and persisted through
      the D-142 memory write path (D-127 `memory_ops` gated) plus
      portable `memwal.wal.v1` WAL export; `local/src/analytics/
      strategy_optimizer.py` — deterministic heuristic floor for
      posting-bucket / product-category / content-theme
      recommendations, and a fail-closed telemetry circuit
      (publish-failure / webhook-drop / cart-abandonment thresholds;
      missing or malformed telemetry alerts rather than passing;
      sink failure latches the      circuit OPEN until operator reset).
      `test_analytics_and_strategy_e2e.py` 25/25 ×2.
      **Alerting & learning loop closed (2026-09-22):**
      `local/src/analytics/telemetry_notification_bridge.py` —
      `TelemetryCircuit` sink mapping onto the canonical D-089
      boundary (validate → policy → D-090 vault → durable QUEUED):
      missing/malformed telemetry pages CRITICAL (bypasses quiet
      hours), breaches page HIGH; epoch-keyed `event_key` coalesces
      repeated breaches while the circuit is latched (D-090
      DUPLICATE_BLOCKED), operator `reset()` + `on_circuit_reset()`
      opens a new epoch; deep-redacted variables only; transport
      failure ⇒ structured `BridgeReport` (rejected/transport_error)
      — never silently marked delivered.
      `local/src/ai/campaign_winner_context.py` — Phase 7/8 prompt
      adapter over the persisted `campaign-winners` session:
      bounded retrieval (`max_winners`, `max_chars`), seq-desc
      deterministic total order, defensive parser (redacted themes
      dropped), D-127 `memory_ops` pre-dispatch gate, non-mutating
      payload merge under `memory_context.winners_block`, zero-shot
      degradation on any store/budget failure.
      `test_notification_and_winner_context_e2e.py` 20/20 ×2.
      **Authorization request recorded (2026-10-24):**
      `docs/deployment/phase-7-memory-authorization-request.md` —
      five-link owner chain (row 8 → D-058/G1 → D-141 C+ → dedicated
      D-142 work authorization → D-045 connectivity); nothing
      connected, nothing credentialled.
- [ ] Work package — **Dokploy Deployment Integration** — **ACTIVE
      (2026-09-20; D-141 Approved — planning + Stages A–B only)**:
      optional, replaceable deployment-management layer for
      Staging/Production, anchored architecturally to the open
      Phase 4 G1 hosting gate (D-058 deferral stands). Plan +
      runbooks written (`docs/deployment/dokploy-plan.md`,
      `docs/runbooks/dokploy-{deployment,disaster-recovery,exit-plan}.md`):
      stages A–H, per-stage owner authorizations, release governance
      (GitHub push ≠ production authorization; approval stays in the
      Phase 19 chain + D-139 burn tokens), backups as supplement to
      D-125/drills (never replacement), mandatory exit drill
      (Phase 24 lock-in goals preserved). **Stage A VERIFIED** —
      architecture & repository assessment committed (plan §20).
      **Stage B VERIFIED** — secret-free staging manifest
      (`local/infra/compose.staging.yml`: digest-pinned images,
      exposure remodel, hosted restart policies, fail-closed secret
      variables), env contract 23+6 (battery-tested), synthetic-data
      policy, volume backup/retention template
      (`docs/deployment/staging-volume-backup-policy.md`); suite
      15/15 ×2 green. **Stage B amendment (same day):** explicit
      isolated network topology (data internal + frontend,
      wordpress-only), `.env.staging.example` (30-var contract,
      secrets placeholder-only), pre-deploy validator
      `local/scripts/validate_staging_compose.py` (VALID rc=0);
      battery extended to 25 tests ×2 green; directive
      reconciliation recorded (plan §21.7 — no Redis/API/Workers
      invented). **Stage C READY (2026-09-20, not executed):**
      provisioning runbook `docs/runbooks/dokploy-vps-provisioning.md`
      (G1–G6 owner gates, requirements per official floors, UFW/SSH
      hardening, pinned installer, initial security config, rollback,
      empty verification log) + read-only VPS readiness probe
      `local/scripts/validate_vps_readiness.py` (battery-pinned
      read-only guarantee; exit 0/1/2); suite 14/14 ×2 green.
      **Nothing installed, provisioned, connected, or deployed.**
      Next: execution requires the per-item owner authorizations in
      plan §21.6 (VPS, installer, firewall, GitHub connect, staging
      DNS, backup credentials, RPO/RTO approval, operator-access and
      webhook decisions, edition pinning) — run the grant gate, then
      the probe, then the runbook, under those grants. The signable
      checklist `docs/deployment/stage-c-owner-grants.md`
      (SC-1..SC-12; SC-7/8/9/11/12 pre-filled ratification-ready,
      2026-09-29) is machine-verified by
      `local/scripts/verify_stage_c_grants.py` (fail-closed exit
      0/1/2; battery `test_stage_c_grants.py` 17/17 ×2). The gate is
      chained into the deployment pipeline: `launch_attestation.py
      --check-stage-c` folds an unsigned checklist into the verdict as
      an explicit SC-GRANTS blocker, both VPS probes refuse under
      `--require-grants` before any probe work (exit 2), and
      `docs/deployment/stage-c-runbook.md` orchestrates the stage end
      to end under the authoritative G1–G6 taxonomy (battery
      `test_stage_c_gate_integration.py` 15/15 ×2). The Stage C dry-run
      harness `local/scripts/stage_c_dry_run.py` simulates G1–G6 over
      the grants checklist, `compose.staging.yml`, and the fill-in
      `.env.staging.template` (30-var contract, strict D-045
      placeholders, grant annotations; parse-only, zero mutation;
      battery `test_stage_c_dry_run.py` 18/18 ×2). The acceptance
      suite `local/scripts/stage_c_acceptance.py` probes all five
      planes on the engine-local rehearsal stack (synthetic data only,
      stack-identity guarded; MediaStoreContract round-trip zero
      residue; tunnel-only n8n; ledger consistency-only —
      `stage_c.acceptance_run.v1`, live run 10/10 ACCEPTED; battery
      `test_stage_c_acceptance.py` 31/31 ×2). The gate runner
      `local/scripts/stage_c_runbook.py` orchestrates G1–G6
      sequentially (env lint → preflight clearance → network boundary
      → stack ping → acceptance → attestation token
      `docs/deployment/stage-c-attestation.json` on unanimous pass
      only; `stage_c.runbook_attestation.v1`; battery
      `test_stage_c_runbook.py` 19/19 ×2). **Stage C Layer 2 —
      attestation ingestion & backup-policy clearance (2026-09-30,
      plan §23/§24 — tooling VALIDATED LOCALLY, execution still
      owner-gated):** `local/scripts/stage_c_token.py` (fail-closed
      verification of the emitted token — schema, digest integrity
      re-proving the G6 emission algorithm, SHA-256 artifact
      bindings, CURRENT/ANCESTOR commit provenance via
      `git merge-base --is-ancestor`, G1–G5 gate ledger, acceptance
      payload integrity: 10-probe census, stack 5/5, media
      zero-residue marker, event ledger non-zero; missing/corrupted/
      schema-invalid/integrity-failing refuse with exit 2;
      `stage_c.token_verification.v1`, live run VERIFIED against the
      committed bc39efb token) wired as the second leg of
      `launch_attestation.py --check-stage-c` (a findings-bearing
      token appends the SC-RUNBOOK blocker under the same
      never-upgrade-a-NO_GO rule as SC-GRANTS; unreadable or
      corrupted token refuses exit 2 before the report prints;
      SC_TOKEN/SC_TOKEN_ENV/SC_TOKEN_MANIFEST/SC_TOKEN_GRANTS
      override the artifact paths);
      `local/scripts/stage_c_backup_checks.py`
      (`stage_c.backup_clearance.v1`, parse-only V1–V7 per
      `staging-volume-backup-policy.md` §2: six-volume census,
      schedule coverage + RPO floors canonical 6 h / media 24 h,
      retention 30/8/6 + 14 d, off-host S3-compatible mandate,
      separate minimum-permission backup credentials with the
      commented BACKUP_* placeholder block (D-045), restore
      preconditions, supplement-only / upload ≠ restoration evidence
      (D-137); live      CLEAR 14/14). Battery
      `test_stage_c_attestation_ingest.py` 48/48 ×2; full regression
      2374/2374 ×2 green (2326 + 48, expected honest skip).
      **Stage C milestone closure & grants readiness (2026-09-30,
      plan §24/§25 closeout — documentation + audit only, nothing
      provisioned):** `local/scripts/stage_c_grants_audit.py`
      (`stage_c.grants_readiness_audit.v1`): all 12 SC-1..SC-12
      slots audited structurally READY for sign-off (A1 anchors,
      A2 census in both tables, A3 matrix completeness, A4 §3 rows
      5-cell and EMPTY — nothing pre-signed, A5 the 5 pre-filled
      decisions SC-7/8/9/11/12 match their RATIFICATION-PENDING
      notes, A6 the REAL verifier's standing verdict is the required
      fail-closed one: NOT_AUTHORIZED 0/12); `--simulate-sign`
      proves the AUTHORIZED side offline over a synthetic fully-
      signed copy (12/12, zero mutation of the real artifact).
      Fail-closed re-probe: grants verifier rc 1, dry-run rc 1, both
      VPS probes rc 2 under `--require-grants` (refusal BEFORE any
      probe/SSH work), composite `--check-stage-c` rc 1 with the
      SC-GRANTS blocker. Plan §54 appended (the Layer 1 + Layer 2
      milestone record with `--check-stage-c` operational guidance
      and the token-regeneration remediation path); stage-c-runbook
      §2 gained the composite gate as pre-execution step 6 plus the
      remediation paragraph. The committed token was REGENERATED via
      `stage_c_runbook.py` (live G1–G6 READY, live run 10/10
      ACCEPTED): now bound to candidate `743c9c6`, digest
      `54e2b93a…`, live ledger 76183, bindings unchanged — the
      documented remediation path, re-verified by `stage_c_token.py`
      VERIFIED. **Stage D preparation entry (2026-09-30, plan §26/§37
      — SCAFFOLD ONLY, nothing deployed, remote execution still
      owner-gated with SC-1..SC-12 at 0/12):**
      `docs/deployment/stage-d-runbook.md` (the Stage D deployment
      flow as ONE fail-closed sequence: template integrity → D-144
      generation → manifest contract verification → local lineage
      rehearsal via `bootstrap_staging.py --check` +
      `run_staging_smoke_tests.py` 21/21 — the staging lineage is the
      rehearsal surface, the rendered Dokploy manifest has no local
      stack behind it until an owner-gated deployment → the standing
      Stage C composite gate; topology, secret-envelope boundaries,
      recovery/rollback, and the Stage E handoff package pinned);
      `local/scripts/stage_d_preflight.py` (`stage_d.verdict.v1`,
      parse-only AST-pure, exit 0/1/2): two modes over the D-144
      contract — template mode (canonical template HOLDS 7/7: four
      services, backend internal, zero published ports on the three
      data services, V-09 probe parity, strict ${VAR:?} refs, named
      volumes) and manifest mode (the same checks against any
      candidate manifest — drift refuses with named findings before
      a deployment layer ever sees it); battery
      `test_stage_d_preflight.py` 20/20 ×2 (every refusal class,
      multi-violation accumulation, cannot-assess, JSON contract,
      zero-leak, AST purity); plan §55 appended; full regression
      2409/2409 ×2 green (2389 + 20, expected honest skip); D-045
      scan clean. **Stage D codified rehearsal entry (2026-09-30,
      plan §56 — offline evidence machinery only, deployment still
      owner-gated with SC-1..SC-12 at 0/12):**
      `local/scripts/stage_d_rehearsal.py` (`stage_d.rehearsal.v1`,
      exit 0/2): runbook §3 steps 2–3 as ONE fail-closed command —
      D-144 render over four synthetic digest-pinned slots + the
      committed names-only envelope, byte-identical re-render proof,
      `stage_d_preflight.py --mode manifest` HOLDS 7/7 — temp-only
      artifacts, AST-pure, masked key names on every refusal;
      `local/infra/dokploy/stage_d_mock.env.example` (`__MOCK__`
      placeholders, never real credentials); battery
      `test_stage_d_rehearsal.py` 19/19 (determinism, every refusal
      class, zero-leak redaction, D-045 clean, purity, zero repo
      artifacts); plan §56 appended;      full regression green ×2. **Stage D steps 4–5 executed entry
      (2026-09-30, plan §57 — verification COMPLETE pending final
      owner sign-off, SC-1..SC-12 NOT_AUTHORIZED 0/12, nothing
      deployed):** generator hardened to strict immutable digest pins
      (floating tags / short / uppercase digests REFUSED exit 2;
      battery 18→21); digest propagation proven across simulated
      staging→production transitions (identical pins ⇒ byte-identical
      manifests, envelope scoping isolated to env_fingerprint, 4/4
      pin census; daemon leg re-resolves postgres/mysql digests
      identically); step 4 live: `bootstrap_staging.py --check` exit 0
      (preflight 9/9 keys resolved values-withheld — in-process from
      the running containers, since corrected to the documented
      operator-export workflow (`local/infra/.env.staging`, gitignored;
      runbook §3 Step 4); 13/13 schemas) +
      `run_staging_smoke_tests.py --stack` 22/22; step 5 composite:
      grants READY 6/6 + verifier NOT_AUTHORIZED 0/12 + rehearsal
      REHEARSAL_PASS + `--check-stage-c` NO_GO sole blocker SC-GRANTS
      — readiness does not breach the Stage C fail-closed
      authorization state; plan §57 appended; full regression green
      ×2; D-045 clean.
      **Stage D Step 4 governance tightening (2026-10-01, doc-only):**
      runbook §3 Step 4 now documents the operator export explicitly
      (gitignored `local/infra/.env.staging` sourced with
      `set -a; . …; set +a` before `bootstrap_staging.py --check`);
      §57/TODO wording corrected — the 2026-09-30 run resolved the 9
      keys in-process from the running containers (values never
      printed; no committed code reads secrets from containers), and
      the operator-export path is the required documented workflow
      going forward; no code change, battery untouched; D-045 clean.
      **Stage D Step 4 evidence re-run via operator export
      (2026-10-01, doc-only):** `bootstrap_staging.py --check`
      executed through exactly the runbook workflow (`set -a; .
      local/infra/.env.staging; set +a`; gitignored operator file,
      mode 600, values never printed): exit 0, preflight 9/9 keys
      resolved from the operator-exported env, 13/13 schemas, no
      container reads, running stack untouched; §57 evidence updated.
      Incidental findings flagged for follow-up (not fixed here):
      committed HEAD carries a 6-char throwaway literal where D-141
      had committed a strict `${CANONICAL_DB_PASSWORD:?}` ref
      (compose.staging.yml postgres+minio) and the committed
      `.env.staging.example`/`.template` envelopes are not directly
      source-able; D-045 clean.
      **Stage D integrity: stack-consistent credential + finding
      retraction (2026-10-02, battery +1):** the 2026-10-01 claim of
      a committed 6-char literal replacing the D-141 strict
      `${CANONICAL_DB_PASSWORD:?}` ref was RETRACTED — probe parsing
      artifact (awk third field captured the word `secret` from the
      ref error message; `git log -L` numbers reflect the older file
      layout); `git log -S` proves the strict refs were added once
      (ffd8663) and never removed — the compose contract was never
      relaxed. The staging DB role credential was rotated to a
generated ≥8 value stored only in the gitignored operator file
      (socket-side ALTER over stdin, value never displayed, D-124);
      real-TCP auth proof on the staging data network: exported
      credential authenticates (positive control), wrong password
      rejected (negative control) — the exported env authenticates
      the RUNNING database, no trust-only bypass remains, no
      container env reads; fresh `bootstrap_staging.py --check` via
      the documented export: exit 0, preflight 9/9, 13/13 schemas,
      stack untouched; new per-line strict-ref test pins BOTH
      staging `${VAR:?}` credential refs against literal drift
      (test_deployment_staging_manifest 25→26); full battery ×2;
      stage-e 16/16 clean-tree pin; D-045 clean.
      **Stage E baseline verification + Stage F owner review package
      (2026-10-02, doc-only):** Stage E entry points mapped
      (MASTER_PLAN L488/L1323; dokploy-plan §27/§38; cutover runbook
      §0–§7; Stage F gate) and the minimal G0–G6 go/no-go ladder
      accepted with zero new machinery; machine-verified baseline:
      offline readiness V-01..V-09 ALL PASS (attestation GO
      d95f2d96…, D-144 binding 7ca49705… holds) with SOLE blocker
      V-10 Stage F authorization absent — required fail-closed
      answer (offline exit 1); `--stage-f` exit 1 with F-2 map PASS
      and F-3 honest unsigned default SF-1..SF-7; §58 appended;
      Stage F sign-off template + commit-bound token workflow added
      to stage-f-authorization.md §7 for owner review — no signature
      minted, no host touched; D-045 clean; stage-e 16/16 clean-tree
      pin.
      **Phase 5 igniter live rehearsal (2026-10-02, dry-run only):**
      battery-pattern harness with live transports — ephemeral
      redis:7-alpine drill container (noeviction, maxmemory 256mb,
      removed at teardown) on the local engine network + real
      ArgvPsqlTransport against engine-local-postgres + the
      documented in-process D-053 webhook precedent; IGN-01..IGN-05
      ALL GREEN (14/14 checks): D-154 certificate
      INFRASTRUCTURE_COMPLETE rooted in the D-112 chain (7 rows, zero
      breaks); PG pooling headroom (max_connections 100 over 3+12),
      read roundtrip, SSOT schema ready (seed.size_term, 28 rows);
      Redis PING 37.2 ms < 50 ms, noeviction, drill-namespace
      set/get/delete roundtrip; D-053 parse_event + HMAC verified
      over raw bytes + redelivery skipped (handler once, D-027 store
      roundtrip); single emission of
      phase5.live_wiring_attestation.v1 (digest cca91ed9…, cert
      27d6c43e…, manifest 7ca49705…); canonical battery module 38/38;
      zero repo artifacts, zero dangling containers, stack 10/10
      healthy after teardown; stage-e 16/16 clean-tree re-run;
      Phase 6 handoff verified; next gates unchanged (owner-side
      SC-1..SC-12 + SF-1..SF-7, then cutover).
      **Stages
      D–H READY (2026-09-20, not executed, plan §23):** health/E2E validation script
      (`local/scripts/validate_staging_health.py`: manifest +
      read-only live modes, deployed-side isolation invariants),
      staging DR/backup drill runbook
      (`docs/runbooks/staging-disaster-recovery.md`: per-store
      backup/restore, integrity acceptance, RPO/RTO checklist),
      exit-drill runbook (`docs/runbooks/dokploy-exit-drill.md`:
      I1–I5 zero-lock-in invariants, empty verification log);
      battery suite 13/13 ×2 green. Execution follows the Stage C
      gates. **Production runtime hardening (2026-09-21, plan §24,
      VALIDATED LOCALLY — deployment still owner-gated):**
      `local/infra/compose.prod.yml` (hardened runtime manifest:
      no-new-privileges everywhere, read-only rootfs + tmpfs seams on
      the four data services, non-root n8n uid 1000, CPU/mem limits,
      ZERO published ports, internal data network — all verified
      RUNNING in the isolated prodcheck project, not just declared);
      fail-closed startup pre-flight
      (`local/canonical/runtime_preflight.py`: mandatory-key matrix,
      prohibited production keys, secret values never echoed);
      `local/scripts/validate_dokploy_runtime.py` (MANIFEST/RUNTIME/
      GATE modes, exit 0/1/2); SSOT `schema.sql` ordering defect fixed
      (hitl/admin tables preceded their CREATE SCHEMA — fatal on a
      fresh database, guarded by battery);
      `test_dokploy_runtime.py` 13/13 ×2, full battery 1125/1125 ×2
      zero-skip. **Stage C sizing & target validation (2026-09-22,
      plan §25 — PLANNED artifacts, execution owner-gated):**
      `docs/deployment/stage-c-readiness.md` (host baseline derived
      from the validated manifest: 3328 MiB / 4.0 CPU ceilings ⇒ 6 GiB
      RAM floor, 2 vCPU floor, 40 GB disk floor, cgroup v2 + Docker
      ≥ 24 required; UFW/SSH baselines; 9-key credential inventory;
      exit criteria) + `local/scripts/validate_vps_target.py` (offline
      plan verification incl. D-045 fail-closed secret-in-planning-env
      refusal + opt-in READ-ONLY SSH target probe behind a pinned
      command allowlist) + `test_stage_c_readiness.py` 21/21 ×2.
      **Stage D staging verification (2026-09-22, plan §26 — runbook
      + harnesses EXECUTED on a live local staging project, external
      deployment owner-gated):** `stage-d-staging-runbook.md`
      (health-gated per-tier launch, recovery procedures, abort
      gates); `bootstrap_staging.py` (fail-closed preflight, idempotent
      13-schema apply + O/I/L seed, transport guard refusing any DB
      target outside engine-staging-* — kills the staging→local SSOT
      cross-environment defect class); `run_staging_smoke_tests.py`
      21/21 (10 synthetic canonical-engine checks + 11 stack checks,
      label-based so verification needs no secret env);
      `test_stage_d_smoke.py` 10/10 zero-skip. **Stage E cutover
      readiness (2026-09-22, plan §27 — runbook + harness PLANNED,
      execution owner-gated under D-139):**
      `stage-e-cutover-runbook.md` (preflight → backup → transition →
      post-cutover smoke; RB-1..RB-6 rollback matrix with the
      stop→compensate→reconcile ordering; edge header policy; D-045
      credential-handoff sign-off; D-139 promotion gate);
      `verify_cutover_readiness.py` (OFFLINE V-01..V-07 fail-closed
      incl. D-045 planning-shell secret refusal and D-138 attestation
      composition — DIRTY tree fails closed; `--snapshot` D-125
      tamper-evidence proof; opt-in `--edge` live header/redirect
      probe, unreachable ⇒ exit 2); `test_stage_e_cutover.py` 15/15
      ×2 zero-skip. **Stage F authorization gate + Stage G
      acceptance spec (2026-09-22, plan §28 — PLANNED artifacts,
      execution owner-gated under D-139):**
      `stage-f-authorization.md` (SF-1..SF-7 blocking authorizations,
      single-use commit-bound token rotation procedure, gate-exit
      criteria) machine-verified by `verify_cutover_readiness.py
      --stage-f` (F-1..F-4 fail-closed; honest default = unsigned ⇒
      rc 1); Stage E `--edge` probe folded into D-138 MON-001 as
      monitoring evidence (findings/unassessable ⇒ negative,
      backward-compatible); `stage-g-acceptance.md` (GA-1..GA-7
      probes, two-cycle ACCEPTED/REJECTED protocol, rollback
      interlock); `test_stage_f_authorization.py` 23/23 ×2
      zero-skip. **Stage H vendor-exit harness + D-142 memory
      foundation (2026-09-22, plan §29 — procedure PLANNED,
      harness OFFLINE-PROVEN):** `stage-h-vendor-exit.md`
      (data-plane exit procedure; prove-before-teardown);
      `verify_vendor_exit.py` (check/export/dry-run-import, exit
      0/1/2, D-045 hygiene, D-124 redaction, fold parity, tamper
      detection, PBKDF2+HMAC_DRBG armoring);
      `local/src/memory/` pgvector-compatible store + MemWal-pattern
      portable WAL adapter with offline-first fallback (Walrus NOT
      connected, D-045); `test_stage_h_and_memwal.py` 27/27 ×2
      zero-skip. **Infrastructure Stage B–H provisioning artifacts
      (2026-09-22, plan §35 — readiness only, execution owner-gated):**
      `local/infra/dokploy/` (README stage map + authority boundaries,
      `postgres-ssot.env.example` Stage B SSOT contract with D-125
      WAL-archiving parameters, `redis.env.example` Stage C
      AUTH/noeviction/AOF contract, `deploy_orchestrator.sh` Stage H
      fail-closed shell skeleton with `--dry-run` and per-stage health
      gates) + `local/src/infra/infra_health_probe.py` (Part B
      verification bridge: injected-connector probes over SSOT,
      broker, worker heartbeat, telemetry circuit; deep-redacted
      diagnostics per D-124; fail-closed halt on any core failure);
      `test_dokploy_infrastructure.py` 24/24 ×2, full battery
      1341/1341 ×2 zero-skip. **Stage C validation gate (2026-09-24,
      plan §36 — D-143 Approved, hermetic validator only):**
      `local/infra/dokploy/stage_c_runbook_validator.py` (VC-01..VC-14
      over an injected host-adapter/facts-file interface: OS/kernel/
      Docker/cgroup floors, 80/443 gateway-collision + 3000/5432/6379
      public-binding refusals, UFW profile contract, planning-env
      NAMES with sha256 fingerprint binding (values never read out),
      pinned installer ref, domain shape, G1–G5 owner attestations;
      READY/NOT_READY/CANNOT_ASSESS fail-closed) + host-prerequisites
      spec `docs/deployment/stage-c-host-prerequisites.md` (sizing,
      UFW boundaries, installer isolation, TLS termination, sign-off
      procedure, evidence validity); SSH probe stays in
      `validate_vps_target.py` (single probing surface, battery-
      asserted);      `test_dokploy_stage_c_validator.py` 18/18 ×2, full
      battery 1359/1359 ×2 zero-skip. **Nothing provisioned — Stage C
      execution still requires the §17/§21.6 owner authorizations
      (VPS, installer, firewall, DNS, credentials).** **Stage D
      configuration engine (2026-09-24, plan §37 — D-144 Approved,
      hermetic generator only):**
      `local/infra/dokploy/dokploy_compose_template.yaml` (canonical
      template: postgres-ssot/redis/app-orchestrator/telemetry-circuit,
      internal backend network, probe-parity healthchecks, resource
      ceilings) + `local/infra/dokploy/stage_d_compose_generator.py`
      (deterministic byte-identical render; strict `${VAR:?}` secret
      contract with masked-key fail-closed and sha256 fingerprint
      binding; zero ports on backend services; app sole edge surface;
      digest-pin enforcement; AST-pinned no-socket/no-subprocess/
      no-environ) + `docs/deployment/stage-d-compose-architecture.md`
      (topology, isolation matrix, injection sequence, rollback);
      `test_dokploy_stage_d_generator.py` 18/18 ×2, full battery
      1377/1377 ×2 zero-skip. **Generation is a local configuration
      act — real deployment remains owner-gated (D-139).**
- [x] Dokploy Stage E — cutover readiness wire & manifest fingerprint
      binding — **COMPLETE (2026-09-24; D-145 Approved, owner-directed)**:
      `verify_cutover_readiness.py` extended with V-08 (Stage D manifest
      SHA-256 fingerprint + envelope binding — VERIFY / NO_MANIFEST /
      NO_ENVELOPE / MISMATCH / MALFORMED, everything but VERIFY blocks,
      network isolation re-asserted on the bound bytes) and V-09
      (health-probe contract parity — every generated container
      healthcheck must map onto an `infra_health_probe.py` semantic,
      fail-closed otherwise); `docs/deployment/stage-e-cutover-fingerprint-binding.md`
      (V-01..V-09 cutover verification matrix, evidence-validity model,
      Stage F handoff); `test_dokploy_stage_e_cutover_wire.py` 15/15 ×2,
      full battery 1392/1392 ×2 zero-skip. **V-01..V-09 is technical
      clearance only — cutover/activation authority stays with the
      Stage F owner sign-offs and D-139.**
- [x] Dokploy Stage F — context-bound owner authorization engine —
      **COMPLETE (2026-09-24; D-146 Approved, owner-directed)**:
      `local/src/security/owner_approval_gate.py` (HMAC-SHA256 token
      binding manifest fingerprint + session + target env + logical
      TTL window + owner nonce; `<token_id>.<sig>` wire format with
      recomputed commitment; fail-closed rejection taxonomy incl.
      replay burn through an injected durable store; injected logical
      clock — no wall clock; every GO/NO_GO audited to an injected
      sink with deep redaction, key/sig never surfaced; AST-pinned
      zero-I/O core) + `docs/deployment/stage-f-owner-authorization.md`
      (token lifecycle, owner↔orchestrator handoff, rejection
      taxonomy, revocation model, evidence validity) +
      `test_owner_approval_gate.py` 19/19 ×2, full battery
      1411/1411 ×2 zero-skip. **Nothing authorized or deployed — the
      gate is a necessary input to activation; D-139 remains the sole
      cutover authority.**
- [x] Dokploy Stage F attestation integration & cutover orchestration
      wire — **COMPLETE (2026-09-24; D-147 Approved, owner-directed)**:
      cutover matrix extended to V-01..V-10 (the Stage F verdict
      record is a fail-closed prerequisite bound to the V-08 manifest
      fingerprint; forbidden-material/expiry/mismatch all refuse);
      `local/scripts/cutover_orchestrator.py` (ordered transaction
      Stage C → D/E → Stage F → immutable `cutover.bundle.v1` with
      SHA-256 bundle_hash; abort-before-burn on technical failure;
      replay refusal; one audited bundle per call; AST-pinned zero
      I/O) + `docs/deployment/stage-f-attestation-orchestration.md`
      (V-10 spec, lifecycle, Stage G handoff via D-112 bundle-hash
      recording) + `test_cutover_orchestrator_stage_f.py` 20/20 ×2,
      full battery 1431/1431 ×2 zero-skip. **Nothing authorized or
      deployed — Stage G requires a READY bundle plus an explicit
      owner command; D-139 remains the sole activation authority.**
- [x] Stage F/G durable replay store & provisioning pre-flight —
      **COMPLETE (2026-09-24; D-148 Approved, owner-directed)**:
      `local/src/security/pg_replay_store.py` (crash-resilient nonce
      burn on the D-055 SSOT — `security.consumed_owner_nonces` with
      idempotent DDL and atomic `ON CONFLICT DO NOTHING RETURNING`
      adjudication, live-proven 1 winner/5 losers under a 6-thread
      race; injected transport + UTC stamp; transport failure ⇒
      `ReplayStoreError`, a lost DB is never an approval; burns
      survive restarts and gate re-instantiation) +
      `local/scripts/stage_g_preflight_validator.py` (G-01..G-04:
      bundle schema+hash integrity, strictly-READY unexpired,
      owner-command hash identity, D-112 audit-chain join — all
      fail-closed to `PREFLIGHT_CLEARED`/`PREFLIGHT_BLOCKED`) +
      `docs/deployment/stage-g-preflight-contract.md` (schema,
      failure modes, owner runbook) +
      `test_stage_g_preflight_and_pg_replay.py` 20/20 ×2 (offline +
      live-PG tier), full battery 1451/1451 ×2 zero-skip. **Nothing
      provisioned or deployed; D-139 remains the sole activation
      authority.**
- [x] Stage G acceptance executor & cutover readiness verification —
      **COMPLETE (2026-09-24; D-149 Approved, owner-directed)**:
      `local/scripts/run_stage_g_acceptance.py` (fail-closed
      PREFLIGHT_CLEARED entry gate incl. tampered-bundle refusal;
      ACC-01 manifest conformance vs the bound Stage D template,
      ACC-02 strict env-contract + secret-literal refusal, ACC-03
      hardening baseline at template parity, ACC-04 canonical
      `stage_g_acceptance_report.v1` with deterministic SHA-256
      acceptance fingerprint binding manifest+template+bundle; one
      audited report per run; AST-pinned zero-I/O pure core) +
      `docs/deployment/stage-g-acceptance-execution.md` (lifecycle,
      remediation matrix, D-112 fingerprint handoff, D-139 owner
      activation) + `test_stage_g_acceptance.py` 20/20 ×2, full
      battery 1471/1471 ×2 zero-skip. **Nothing provisioned or
      deployed — the fingerprint is evidence for the owner's final
      activation decision; D-139 remains the sole activation
      authority.**
- [x] Stage G post-provisioning live probe engine — **COMPLETE
      (2026-09-24; D-150 Approved, owner-directed)**:
      `local/scripts/verify_stage_g_live_probes.py` (fail-closed
      entry gate on a valid ACCEPTED untampered D-149 report with
      matching manifest fingerprint; GA-1..GA-7 — container lifecycle,
      SSOT read/write roundtrip, broker PONG+auth+TTL with exposure
      refusal, app loopback, worker heartbeat freshness, zero
      published ports, zero secret material in output streams —
      through INJECTED executors, absent executor ⇒ FAIL, transport
      exceptions type-only; leak detection on raw text before
      redaction, any leak flips the run; canonical
      `stage_g_live_probe_report.v1` with SHA-256 probe digest; one
      audited report per run; AST-pinned zero-I/O core) +
      `docs/deployment/stage-g-live-probes.md` (probe mechanics,
      executor interface, timeout discipline, D-112 handoff) +
      `test_stage_g_live_probes.py` 20/20 ×2, full battery
      1491/1491 ×2 zero-skip. **Nothing provisioned or probed live;
      D-139 remains the sole activation authority.**
- [x] Stage G production probe adapters & launch attestation triad
      binding — **COMPLETE (2026-09-25; D-151 Approved,
      owner-directed)**: `local/scripts/stage_g_probe_adapters.py`
      (concrete D-150 executors — DockerInspectExecutor GA-1/GA-6,
      ContainerExecExecutor GA-2..GA-5 inside container namespaces,
      LogStreamScrubberExecutor GA-7 — direct argv only, zero
      `shell=True`, single AST-pinned spawning seam, allow-list
      validated parameters, 15s hard timeouts, fail-closed exit
      codes, deep redaction before return, secret-shaped raw
      payloads never echoed) +
      `local/src/security/launch_attestation_verifier.py`
      (`TripleEvidenceGate` TRIAD-01..04 — hash integrity,
      correlation, D-112 rooting with end-to-end chain verify,
      verdict chain; `wire_into_registry` installs the mandatory
      `stage_g_triple_evidence` probe in every `qa.health_report.v1`,
      a blocked triad is probe FAIL) +
      `docs/deployment/stage-g-probe-adapters.md` (adapter
      interfaces, safety boundaries, timeout parameters, integration
      flow) + `test_stage_g_adapters_and_launch_attestation.py`
      29/29 ×2, full battery 1520/1520 ×2 zero-skip. **Nothing
      provisioned or probed live; D-139 remains the sole activation
      authority.**
- [x] Stage G formal closure & Stage H handoff seal — **COMPLETE
      (2026-09-25; D-152 Approved, owner-directed)**:
      `local/scripts/stage_g_closure_and_handoff.py`
      (CLS-01..CLS-05 over the complete C→G artifact chain — host
      readiness, Stage D manifest⇔envelope binding, Stage E
      contract, Stage F bundle+token, Stage G acceptance+probes;
      zero-drift fingerprint assertion; D-151 triad with zero
      bypasses; RB-1..RB-6 rollback matrix + ordering invariant +
      health-fallback trigger parsing; canonical
      `stage_g_closure_seal.v1` with the SHA-256 `closure_digest` as
      the Stage H entry root; one audited seal per run; AST-pinned
      pure core) + `docs/deployment/stage-g-closure-and-handoff.md`
      (closure report + Stage H owner runbook: handoff steps, D-112
      seal-row verification, manifest-bound provisioning, rollback
      thresholds, post-activation monitoring) +
      `test_stage_g_closure_and_handoff.py` 23/23 ×2, full battery
      1543/1543 ×2 zero-skip. **The seal authorizes a handoff
      candidate only — nothing provisioned, nothing activated; D-139
      remains the sole activation authority.**
- [x] Stage H live cutover orchestration & owner activation record —
      **COMPLETE (2026-09-25; D-153 Approved, owner-directed)**:
      `local/scripts/stage_h_cutover_executor.py` (H-01..H-05 —
      D-152 seal verification + D-112 rooting, fresh unspent Stage F
      owner token with activation-tick window binding and divergent-
      fingerprint refusal, Dokploy target-state assertions via the
      direct-argv adapter, ACTIVE transition + immutable
      `stage_h_activation_record.v1` with `activation_digest`,
      critical-window watch arming the RB-1 rollback payload; ANY
      refusal aborts with ZERO side-effects) +
      `docs/deployment/stage-h-cutover-runbook.md` (owner token
      minting/injection, cutover steps, edge-only traffic routing,
      rollback execution, post-activation monitoring) +
      `test_stage_h_cutover_executor.py` 25/25 ×2 through the real
      D-152 closure runner and real Stage F gate, full battery
      1568/1568 ×2 zero-skip. **Nothing provisioned, nothing
      activated — the engine never mutates the live stack on its own
      authority; D-139 remains the sole activation authority.**
- [x] Stage H — Dokploy Final Deployment Completion Attestation &
      Transition to Live Wiring — **COMPLETE (2026-09-25; D-154
      Approved, owner-directed)**:
      `local/scripts/dokploy_completion_attestation.py`
      (DEP-01..DEP-05 — the entire Stages B–H lifecycle re-verified
      as ONE unbroken cryptographic continuum: every link re-checked
      against its own engine's rules, ONE manifest SHA-256 with the
      configuration-digest chain recomputed byte-exactly, ALL FIVE
      stage commitments anchored in the D-112 ledger with zero chain
      breaks, every Phase 5–18 Live-Wiring entry point
      present+verified+wired against the verified runtime profile,
      and the canonical `dokploy.completion_attestation.v1` emitted
      with the SHA-256 `attestation_digest` declaring
      INFRASTRUCTURE_COMPLETE ready for service ignition; refusals
      name their stage and still emit the certificate as
      INFRASTRUCTURE_INCOMPLETE) +
      `docs/deployment/dokploy-final-completion-report.md` (B→H
      closure report + the architectural transition guide into Live
      Wiring Phases 5–18) + `test_dokploy_completion_attestation.py`
      38/38 ×2 over the authentic Stage C→H chain (real Stage F
      gate, real D-149/D-150/D-151/D-152/D-153 producers), full
      battery 1606/1606 ×2 zero-skip across 70 modules. **The
      certificate is evidence, not authority — ignition and external
      connectivity remain owner-gated (D-045/D-139, plan §17/§21.6);
      nothing provisioned, nothing activated, nothing ignited.**
- [x] Phase 5 (Live Wiring) — Ignition & Service Connectivity
      Verification — **COMPLETE (2026-09-26; D-155 Approved,
      owner-directed)**:
      `local/scripts/live_wiring_phase5_igniter.py`
      (IGN-01..IGN-05 fail-closed — the D-154
      `dokploy.completion_attestation.v1` verified and D-112-rooted
      BEFORE any probe runs; PostgreSQL SSOT authenticated
      connectivity + schema readiness + pooling invariants through
      the argv-only `ArgvPsqlTransport`; Redis PING < 50 ms,
      noeviction, isolated namespace drill; n8n dispatcher
      readiness through the REAL D-053 contracts with HMAC sha256=
      and the D-027 idempotency drill — the engine's only write;
      canonical `phase5.live_wiring_attestation.v1` emitted exactly
      once per run INCLUDING aborts) +
      `docs/deployment/phase-5-live-wiring-report.md` (topology,
      latency benchmarks, live-evidence provenance, Phase 6
      handover) + `test_live_wiring_phase5.py` 38/38 ×2 over the
      authentic Stage C→H chain, full battery 1644/1644 ×2
      zero-skip across 71 modules. Live run PHASE5_IGNITED against
      the engine-local stack (Redis PING 28.6 ms; 33-table SSOT
      schema; pool headroom proven). **Ignition evidence is not
      authority — Phases 6–18 and external connectivity remain
      owner-gated (D-045/D-139, plan §17/§21.6); no secrets created
      or transmitted; the drill wrote exactly one audited event.**
- [x] Phase 6 (Live Wiring) — Ignition & Notion Workspace Sync
      Verification — **COMPLETE (2026-09-26; D-156 Approved,
      owner-directed)**:
      `local/scripts/live_wiring_phase6_igniter.py`
      (NOT-01..NOT-05 fail-closed — the phase5 attestation
      digest-recomputed AND matched against its D-112 rooting row
      BEFORE any Notion call; authentication + 3/s token-bucket
      pacing through the REAL canonical contract layer; the four
      canonical databases schema-verified (properties, types,
      select options, relations); the non-destructive
      create/replay/read/archive probe with deterministic D-027
      idempotency keys and collision refusal; canonical
      `phase6.live_wiring_attestation.v1` emitted exactly once per
      run INCLUDING aborts) +
      `docs/deployment/phase-6-live-wiring-report.md` (schema map,
      topology, latency metrics, Phase 7 handover) +
      `test_live_wiring_phase6.py` 42/42 ×2 with the phase5
      attestation built by the REAL D-155 igniter over the
      authentic chain, full battery 1686/1686 ×2 zero-skip across
      72 modules. **The workspace is verified, not migrated — live
      credentials and Phases 7–18 remain owner-gated (D-045/D-139,
      plan §17/§21.6); the only write is the archived synthetic
      probe.**
- [x] Phase 7 (Live Wiring) — Ignition & AI Runtime + Product
      Manager Verification — **COMPLETE (2026-09-26; D-157
      Approved, owner-directed)**:
      `local/scripts/live_wiring_phase7_igniter.py`
      (AIR-01..AIR-05 fail-closed — the phase6 attestation
      digest-recomputed AND matched against its D-112 rooting row
      BEFORE any provider call (zero-provider-call proof across
      four failure classes); verified runtime profile + repo-real
      seams consistent with the D-154 ENTRY_POINTS registry;
      deterministic allowlisted bounded routing (token/budget/tool/
      retry/timeout caps); the non-destructive synthetic PM cycle
      through the REAL ModelRouter + ai_contracts with owner-
      approved vocabulary alignment, namespace-scoped scratch-only
      persistence, per-step telemetry, deterministic summary hash,
      optional strictly probe-only Notion write and mandatory
      cleanup; canonical `phase7.live_wiring_attestation.v1`
      emitted exactly once per run INCLUDING aborts) +
      `docs/deployment/phase-7-live-wiring-report.md` (constraints
      table, measured cycle trace, guardrails, Phase 8 handover) +
      `test_live_wiring_phase7.py` 45/45 ×2 with the phase6
      attestation built by the REAL D-156 → D-155 → D-154 chain,
      full battery 1731/1731 ×2 zero-skip across 73 modules.
      **The runtime is proven, not deployed — real AI provider
      credentials (D-045 owner gate), publishing and lifecycle
      promotion remain owner-gated (D-045/D-139, plan §17/§21.6);
      cycle cost $0.00, the only writes are the deleted scratch
      artifact and the archived probe.**
- [x] Phase 8 (Live Wiring) — Ignition & Instagram Graph API
      Verification — **COMPLETE (2026-09-26; D-158 Approved,
      owner-directed)**:
      `local/scripts/live_wiring_phase8_igniter.py`
      (IG-01..IG-05 fail-closed, STRICT PROBE-ONLY — the phase7
      attestation digest-recomputed AND matched against its D-112
      rooting row BEFORE any adapter call (zero-adapter-call
      proof); census Phases 5+6+7 VERIFIED/WIRED + the five
      repo-real Instagram seams consistent with the D-154
      ENTRY_POINTS registry; capability profile with required
      scopes, token expiry margin, and the REAL GraphUsageTracker
      rate envelope; the non-destructive media workflow: caption
      from the REAL Phase 7 ModelRouter → local Class-B
      validate_publish_payload → synthetic container
      IN_PROGRESS→FINISHED via the REAL bounded poll_until_ready →
      publish-call audit (ANY publish = SAFETY VIOLATION refusal)
      → probe archive; canonical
      `phase8.live_wiring_attestation.v1` emitted exactly once per
      run INCLUDING aborts) +
      `docs/deployment/phase-8-live-wiring-report.md` (scope
      matrix, probe trace, rate benchmarks, Phase 9 handover) +
      `test_live_wiring_phase8.py` 45/45 ×2 with the phase7
      attestation built by the REAL D-157→D-156→D-155→D-154 chain,
      full battery 1776/1776 ×2 zero-skip across 74 modules.      **The channel is verified, not opened — zero public
      publishing ever (structurally refused), no live Instagram
      credentials exist or are requested (D-045/D-071 owner gate);
      the only mutation is the archived synthetic probe
      container.**
- [x] Phase 9 (Live Wiring) — Ignition & Telegram Sales/Ingress
      Verification — **COMPLETE (2026-09-26; D-159 Approved,
      owner-directed)**:
      `local/scripts/live_wiring_phase9_igniter.py`
      (TG-01..TG-05 fail-closed, STRICT SANDBOX-INGRESS — the
      phase8 attestation digest-recomputed AND matched against its
      D-112 rooting row BEFORE any adapter call (zero-adapter-call
      proof); census Phases 5+6+7+8 VERIFIED/WIRED + the four
      repo-real Telegram seams consistent with the D-154
      ENTRY_POINTS registry; security profile with bot-token
      format validation, the webhook shared-secret mechanism
      PROVEN both directions through the REAL constant-time
      verifier, and the REAL D-074 RatePacer pacing a per-chat
      burst; the sandbox conversational sales cycle through the
      REAL webhook path (parse_update dropping profile metadata,
      TelegramIngress D-027 dedup) with deterministic intent
      extraction, the reply from the REAL Phase 7 ModelRouter
      CONSTRUCTED but NEVER dispatched, namespaced
      collision-refusing session persistence, adapter-log audit
      (ANY send = SAFETY VIOLATION refusal) and mandatory cleanup;
      canonical `phase9.live_wiring_attestation.v1` emitted
      exactly once per run INCLUDING aborts) +
      `docs/deployment/phase-9-live-wiring-report.md` (security
      matrix, sales-flow trace, guardrails, Phase 10 handover) +
      `test_live_wiring_phase9.py` 46/46 ×2 with the phase8
      attestation built by the REAL D-158→D-157→D-156→D-155→D-154
      chain, full battery 1822/1822 ×2 zero-skip across 75
      modules. **The conversational channel is verified, not
      opened — zero outbound dispatch ever (structurally refused),
      no live Telegram credentials exist or are requested
      (D-045/D-075 owner gate); the only state change is the
      session store entry (deleted before return).**
- [x] Phase 10 (Live Wiring) — Ignition & Multi-channel Order
      Orchestration Verification — **COMPLETE (2026-09-26; D-160
      Approved, owner-directed)**:
      `local/scripts/live_wiring_phase10_igniter.py`
      (ORD-01..ORD-05 fail-closed, STRICT SANDBOX/DRY-RUN — the
      phase9 attestation digest-recomputed AND matched against its
      D-112 rooting row BEFORE any order processing (zero-OMS-call
      proof); census Phases 5+6+7+8+9 VERIFIED/WIRED + the four
      repo-real order seams consistent with the D-154 ENTRY_POINTS
      registry; contracts proven through the REAL validator:
      channel origin tagging, deterministic D-081 idempotency keys,
      IRR/IRT whitelist, strict-integer money with D-114 ceiling,
      allowlist-gated discounts, Class-A-only retries ≤ 2, the
      state machine refusing out-of-order edges; the synthetic
      multi-item lifecycle through the REAL offline OMS stack
      (place → replay-dedup → validate → reserve →
      PLACED→VALIDATED→CANCELLED with full reservation release)
      and the REAL D-083 fan-out boundary driven with durable
      receipts (publisher-less binds — structurally incapable of
      egress) under an EPHEMERAL process-local D-079 lock (the
      default lock claims keys permanently in live PG / the shared
      JSON file — 2 recon-claimed rows purged before commit);
      payment-boundary audit over the LIVE D-027 records (any
      gateway marker = refusal); cleanup deletes the data-minimized
      scratch artifact (zero residue); canonical
      `phase10.live_wiring_attestation.v1` emitted exactly once per
      run INCLUDING aborts) +
      `docs/deployment/phase-10-live-wiring-report.md` (locking
      matrix, lifecycle trace, guardrails, Phase 11 handover) +
      `test_live_wiring_phase10.py` 48/48 ×2 with the phase9
      attestation built by the REAL D-159→D-158→D-157→D-156→D-155→
      D-154 chain, full battery 1870/1870 ×2 zero-skip across 76
      modules. **The order pipeline is verified, not opened — zero
      payment boundaries crossed (markers-only payment_status, no
      gateway field anywhere), no production inventory touched
      (scratch reservations released before return), no live
      credentials exist or are requested (D-045/D-139 owner gate);
      the only state change is the scratch artifact (deleted
      before return).**
- [x] Live Wiring Phase 11 — Ignition & Payment Gateway/Settlement
      Verification — **COMPLETE (2026-09-27; D-161 Approved,
      owner-directed)**:
      `local/scripts/live_wiring_phase11_igniter.py`
      (SET-01..SET-05 fail-closed, STRICT DRY-RUN — the phase10
      attestation digest-recomputed AND matched against its D-112
      rooting row BEFORE any gateway call (zero-gateway-call proof);
      census Phases 5–10 VERIFIED/WIRED + the four repo-real seams
      (`canonical.oms_engine` = ENTRY_POINTS[11],
      `canonical.oms_contracts` = ENTRY_POINTS[12],
      `canonical.orchestration_engine` = ENTRY_POINTS[13],
      `services.sync_engine`) consistent with the D-154 registry;
      gateway capability cap `("sandbox","dry_run","status_query")` —
      live_charge/unknown caps refused, the charge path structurally
      unreachable in probe mode; deterministic SHA-256
      `settlement_key(client_order_id, gateway, amount)`;
      strict-integer money ≥ 1 under the D-114 ceiling; injected
      timeout/partition/decline faults fail CLOSED; the dry-run
      settlement cycle through the REAL OMS stack — sandbox charge
      exactly once, D-027 settlement idempotency both directions,
      PLACED→VALIDATED→FULFILLING→COMPLETED with the D-084
      fulfillment receipt INSIDE the COMPLETED transition ref
      (receipt-once proven over the succeeded refs; a second
      COMPLETED is refused), the settlement event through the REAL
      FanOutEngine with publisher-less binds under an EPHEMERAL
      D-079 lock, the money-marker sweep over the LIVE store records
      plus charge_calls == 1, zero-residue cleanup; canonical
      `phase11.payment_wiring_attestation.v1` emitted exactly once
      per run INCLUDING aborts; suite-found fix: the upstream kwarg
      renamed `phase10_provider` → `upstream_provider` to stay clear
      of the phase-20 entropy sweep) +
      `docs/deployment/phase-11-live-wiring-report.md` (capability/
      money matrix, settlement trace, guardrails, Phase 12 handover) +
      `test_live_wiring_phase11.py` 42/42 ×2 with the phase10
      attestation built by the REAL D-160→…→D-154 chain, full
      battery 1912/1912 ×2 zero-skip across 77 modules. **The
      settlement surface is verified, not opened — zero real money
      movement, no payment provider selected or contacted (owner
      decisions 10/11 open), no live credentials exist or are
      requested (D-045/D-139 owner gate); the only state change is
      the scratch artifact (deleted before return).**
- [x] Live Wiring Phase 12 — Ignition & Shipping/Orchestration
      Verification — **COMPLETE (2026-09-27; D-162 Approved,
      owner-directed)**:
      `local/scripts/live_wiring_phase12_igniter.py`
      (SHP-01..SHP-05 fail-closed, STRICT DRY-RUN — the phase11
      attestation digest-recomputed AND matched against its D-112
      rooting row BEFORE any carrier call (zero-carrier-call proof);
      census Phases 5–11 VERIFIED/WIRED + the four repo-real seams
      (`canonical.orchestration_engine` = ENTRY_POINTS[13]
      "Shipping" per the D-154 cross-walk,
      `canonical.oms_engine` = ENTRY_POINTS[11],
      `canonical.oms_contracts` = ENTRY_POINTS[12],
      `services.sync_engine`) consistent with the D-154 registry
      (slot-13 cross-walk binding re-asserted defense-in-depth);
      carrier capability cap `("sandbox","dry_run","tracking_query")`
      — live_ship/unknown caps refused, the booking path structurally
      unreachable in probe mode, the provider UNSELECTED per open
      decision 11; deterministic SHA-256
      `shipment_key(client_order_id, carrier_id, parcel_hash)` with
      `parcel_hash` over weight/dimensions/declared value ONLY —
      addresses never part of parcel identity; strict-integer parcel
      invariants under the D-114 ceiling; injected
      timeout/partition/refuse/live_ship faults fail CLOSED; the
      dry-run shipping cycle through the REAL OMS stack — sandbox
      label created exactly once with a deterministic derived
      tracking number, D-027 shipment idempotency both directions,
      PLACED→VALIDATED→FULFILLING→COMPLETED with the D-084
      fulfillment receipt carrying the shipment id INSIDE the
      COMPLETED transition ref (receipt-once proven over the
      succeeded refs; a second COMPLETED is refused), the tracking
      event through the REAL FanOutEngine with publisher-less binds
      under an EPHEMERAL D-079 lock, the shipping-marker sweep over
      the LIVE store records plus create_calls == 1, zero-residue
      cleanup; canonical `phase12.shipping_wiring_attestation.v1`
      emitted exactly once per run INCLUDING aborts) +
      `docs/deployment/phase-12-live-wiring-report.md` (capability/
      parcel matrix, shipping trace, guardrails, Phase 13 handover) +
      `test_live_wiring_phase12.py` 43/43 ×2 with the phase11
      attestation built by the REAL D-161→…→D-154 chain, full
      battery 1955/1955 ×2 zero-skip across 78 modules. **The
      shipping surface is verified, not opened — zero carrier
      bookings, no shipping provider selected or contacted (owner
      decision 11 open),      no addresses anywhere in the probe surface,
      no live credentials exist or are requested (D-045/D-139 owner
      gate); the only state change is the scratch artifact (deleted
      before return).**
- [x] Governance D-163 — CRM-not-needed confirmed; registry slot 14
      disposition — **RESOLVED (2026-09-27; D-163 Approved,
      owner-directed)**: the MASTER_PLAN §13 conditional ("a separate
      CRM only if WooCommerce + Notion + n8n are insufficient")
      formally resolved NEGATIVE — the three pillars are shipped AND
      live-wiring verified (WooCommerce D-034–D-045 + the HMAC
      fail-closed `commerce.sync_orchestrator` facade per dokploy-plan
      §32, Notion D-156, n8n D-155) and no governance document records
      any CRM capability gap; registry slot 14 resolves to the
      EXISTING facade, no separate CRM is built or ignited, no
      further build phase for slot 14; the D-154 certificate is
      unaffected (DEP-04 census already reported slot 14 structurally
      ready); the program proceeds directly to slot 15 (D-045/D-139
      preserved — no credentials, no vendor selection, no new
      infrastructure)
- [x] Live Wiring Phase 14 — Ignition & Scheduling Engine
      Verification (registry slot 15) — **COMPLETE (2026-09-27;
      D-164 Approved, owner-directed)**:
      `local/scripts/live_wiring_phase14_igniter.py`
      (SCH-01..SCH-05 fail-closed, STRICT DRY-RUN — the phase12
      attestation digest-recomputed AND matched against its D-112
      rooting row BEFORE any calendar call (zero-engine-call proof);
      census Phases 5–12 VERIFIED/WIRED (slot 14 NOT required —
      D-163) + the five repo-real seams
      (`canonical.scheduling_engine` = ENTRY_POINTS[15] "Marketing
      Automation" per the D-154 cross-walk, `scheduling_contracts`,
      `scheduling_worker`, `canonical.orchestration_engine` =
      ENTRY_POINTS[13], `services.sync_engine`) consistent with the
      D-154 registry (slot-15 cross-walk binding re-asserted
      defense-in-depth); the scheduling contracts enforced through
      the REAL validator (7 post-rejection classes with named
      reasons, deterministic SHA-256 idempotency keys over
      (content_ref, sorted targets, scheduled_for), pure 15-minute
      slot-bucket arithmetic — same-bucket keys collide cross-post
      never cross-platform — and pure due semantics, clock-free);
      the dry-run scheduling cycle over the REAL SchedulingEngine on
      the REAL D-027 parity store — identical re-schedule →
      `retried`, conflicting payload under the same post_id →
      `IntegrityError`, a same-(platform,bucket) post is a durable
      SLOT_CONFLICT rejection, reschedule claims NEW slots first +
      supersedes old with the ledger keeping the row + the freed
      slot re-claimable, SCHEDULED→DUE→CANCELLED with terminal
      immutability (cancel AND reschedule on CANCELLED refuse), the
      due-notification event through the REAL FanOutEngine with
      publisher-less binds under an EPHEMERAL D-079 lock, the
      calendar view rebuilt from DURABLE events alone matching the
      driven lifecycle exactly (zero drift), the publish-marker
      sweep over the LIVE store records plus a refusal of any
      non-ephemeral slot backend, zero-residue cleanup;
      `_EphemeralSlotLocks` = claim/supersede/history parity with
      `_JsonSlotLocks` at ZERO durable footprint (no
      `scheduling.slot_lock` PG rows, no shared-file writes);
      canonical `phase14.scheduling_wiring_attestation.v1` emitted
      exactly once per run INCLUDING aborts) +
      `docs/deployment/phase-14-live-wiring-report.md` (contracts/
      slot matrix, scheduling trace, guardrails, Phase 15 handover) +
      `test_live_wiring_phase14.py` 44/44 ×2 with the phase12
      attestation built by the REAL D-162→…→D-154 chain (plus direct
      contract probes: due boundary, terminal edges, standalone
      engine lifecycle, key determinism), full battery 1999/1999 ×2
      zero-skip across 79 modules. **The scheduling surface is
      verified, not opened — the probe envelope is
      plan/slot_query/calendar_view with NO dispatch capability,
      zero dispatches, zero durable lock claims, no channel egress,
      no wall-clock reads, no live credentials exist or are
      requested (D-045/D-139 owner gate); the only state change is
      the scratch artifact (deleted before return).**
- [x] Live Wiring Phase 15 — Ignition & Analytics Engine
      Verification (registry slot 16) — **COMPLETE (2026-09-27;
      D-165 Approved, owner-directed)**:
      `local/scripts/live_wiring_phase15_igniter.py`
      (ANA-01..ANA-05 fail-closed, STRICT EPHEMERAL DRY-RUN — the
      phase14 attestation digest-recomputed AND matched against its
      D-112 rooting row BEFORE any engine call (zero-engine-call
      proof: the event stream is never read on refusal); census
      Phases 5–12 + 14 VERIFIED/WIRED (slot 14/CRM not a census row
      — D-163) + six repo-real seams (`canonical.analytics_engine` =
      ENTRY_POINTS[16] "Analytics" per the D-154 cross-walk,
      `analytics_contracts`, `analytics_worker`, `scheduling_engine`
      = ENTRY_POINTS[15], `orchestration_engine` = ENTRY_POINTS[13],
      `services.sync_engine`) consistent with the D-154 registry
      (slot-16 cross-walk binding re-asserted defense-in-depth); the
      analytics contracts enforced through the REAL contracts module
      (windowing from the EVENT's own instant — never the clock,
      D-085; the 64-char D-114 bound; classifier purity over the
      durable ref payload only — D-087, with dual-metric COMPLETED
      transitions and in-flight outcomes classifying to None; rollup
      math with counts accumulating and revenue summing; the D-088
      `window_hash` report identity); the synthetic six-event cycle
      over the REAL ProjectionEngine — incremental fold with cursor
      0→16, exactly-once re-consume, a malformed metric payload
      QUARANTINED with the cursor HELD (D-085 flag-never-guess),
      rebuild-from-zero byte-matching the incremental rollups
      (incremental == full replay, zero drift, D-086), the D-088
      idempotent report hash, the egress-marker sweep, zero-residue
      cleanup; `_EphemeralCursorStore` injected with a FAIL-CLOSED
      ENTRY GATE refusing any non-ephemeral cursor backend before
      any engine work (zero files, zero PG rows); canonical
      `phase15.analytics_wiring_attestation.v1` emitted exactly once
      per run INCLUDING aborts) +
      `docs/deployment/phase-15-live-wiring-report.md` (contracts/
      aggregate matrix, analytics trace, guardrails, Phase 16
      handover) + `test_live_wiring_phase15.py` 44/44 ×2 with the
      phase14 attestation built by the REAL D-164→…→D-154 chain,
      full battery 2043/2043 ×2 zero-skip across 80 modules. **The
      analytics read-side is verified, not opened — read-only,
      in-process, ephemeral: no warehouse, no external analytics
      platform, no vendor imports, no wall clock, no durable
      footprint (D-045/D-085/D-087/D-139 owner gates); the only
      state change is the scratch artifact (deleted before
      return).**
- [x] Live Wiring Phase 17 — Notification Engine Verification
      (registry slot 18 NOT taken — D-160 precedent) — **COMPLETE
      (2026-09-27; D-167)**:
      `local/scripts/live_wiring_phase17_igniter.py`
      (NTF-01..NTF-05 fail-closed, STRICT DRY-RUN — the phase16
      attestation digest-recomputed AND matched against its D-112
      rooting row BEFORE any engine call (zero-engine-call proof);
      census Phases 5–12 + 14 + 15 + 16 VERIFIED/WIRED (slot 14/CRM
      not a census row — D-163) + four repo-real seams
      (`canonical.notification_engine`, `canonical.notification_contracts`,
      `canonical.notification_worker`, `services.sync_engine`)
      importable and consistent with the D-154 registry; the slot-18
      registry FACT asserted (`canonical.ai_hitl_service` — no slot
      reassignment; a drifted/absent/reassigned slot 18 refuses);
      the notification contracts enforced through the REAL validator
      (contact-metadata gate fail-closed — EMAIL w/o `subject`, SMS
      w/o `phone_ref`, WEBHOOK w/o `endpoint_ref` refuse Class-B
      before any queueing; 7 templates × 4 channels; deterministic
      SHA-256 dedup identity over (recipient, channel, template,
      logical event_key); pure priority policy — quiet hours defer,
      CRITICAL bypass, frequency caps from the durable ledger; D-092
      outcome vocabulary stable); the synthetic six-notification
      cycle over the REAL NotificationEngine on the REAL D-027 store
      with the EPHEMERAL in-process claim backend and NO dispatch
      transport bound — enqueue → durable QUEUED (exactly-once vault
      claim) → dispatch idempotency (same-alert retry durably
      DUPLICATE_BLOCKED; the loser never dispatches) → priority
      queuing (NORMAL in the quiet window durably POLICY_DEFERRED;
      CRITICAL `hitl.review_required.v1` bypasses quiet hours) →
      intercepted receipts (delivered; late-transient terminal
      stickiness holds DELIVERED) → durable status view rebuilt from
      store data alone (zero drift) → 6 invalid notifications refused
      with ZERO durable rows → the DLQ trigger at contract level
      (permanent_failure → FAILED; `dlq.item_admitted.v1` itself
      enqueued through the same gates) → egress-marker sweep clean;
      zero-residue cleanup; `_EphemeralNotificationLocks` injected
      (the D-079 hazard — the default backend claims keys in live PG
      or the shared `delivery_locks.json` — bypassed) with a
      by-class FAIL-CLOSED refusal of any durable backend at VERIFY
      (battery-proven with a fully functional file-backed backend);
      canonical `phase17.notification_wiring_attestation.v1` emitted
      exactly once per run INCLUDING aborts; digest
      `048952dc580d9add…` byte-stable, phase16 digest `a74345de…`
      bound) + `docs/deployment/phase-17-live-wiring-report.md`
      (contracts/policy matrix, cycle trace, registry-deviation
      record, Phase 18 handover) + `test_live_wiring_phase17.py`
      44/44 ×2 with the phase16 attestation built by the REAL
      D-166→…→D-154 chain, full battery 2131/2131 ×2 zero-skip
      across 82 modules. **The notification surface is verified, not
      opened — alerts are enqueued, policy-gated, dedup-protected and
      receipted in dry-run; no channel adapter is bound and none may
      be until a wiring phase explicitly injects one behind the
      D-091 provider-neutral boundary; zero email/SMS/push/webhook
      egress, zero durable footprint (D-045/D-079/D-089–D-092 owner
      gates); the only state change is the scratch artifact (deleted
      before return).**
- [x] Live Wiring Phase 18 — HITL Service Ignition (registry
      slot 18 TAKEN — the final ignition) — **COMPLETE (2026-09-27;
      D-168)**:
      `local/scripts/live_wiring_phase18_igniter.py`
      (HIT-01..HIT-05 fail-closed, STRICT DRY-RUN — the phase17
      attestation digest-recomputed AND matched against its D-112
      rooting row BEFORE any engine call (zero-engine-call proof);
      census Phases 5–12 + 14 + 15 + 16 + 17 VERIFIED/WIRED (slot
      14/CRM not a census row — D-163) + four repo-real seams with
      THE LOAD-BEARING SLOT-18 PIN
      (`canonical.ai_hitl_service` = ENTRY_POINTS[18] per the D-154
      cross-walk — the binding Phase 17 asserted, now taken; drift,
      absence or reassignment refuses); the HITL contracts enforced
      through the REAL validators (D-105/D-108: ticket-shape gate
      fail-closed — missing fields, illegal queue/role vocabularies,
      CLAIMED-without-reviewer, PENDING-with-reviewer, D-114 bounds;
      ReviewAction gate fail-closed — EXPIRED is NEVER a reviewer
      action (sweep-only), MODIFIED requires a payload_override
      dict, payload_override invalid otherwise, role:/agent: mock
      actor refs only, D-114 feedback bounds; the lifecycle edge
      matrix closed with terminals exitless; the deterministic
      escalation ladder any→ops→owner→escalation); the synthetic
      five-ticket review cycle over the REAL HitlEngine
      (D-105/D-106/D-108) on the REAL D-027 store with the EPHEMERAL
      in-process vault and NO reviewer-notification channel bound —
      analyst-boundary ingestion (the D-166/D-167 handover edge:
      DISPATCHED_TO_HITL insights → INSIGHT_REVIEW, idempotent via
      `analyst:{insight_key}`) → atomic claim discipline (wrong role
      refused, exactly one claimant wins, second claimant loses) →
      human-only resolutions (APPROVED; MODIFIED with durable
      payload_override; a re-resolve refuses; an EXPIRED reviewer
      action is Class-B) → the escalation LOOP (ESCALATED with the
      deterministic role elevation, a fresh elevated PENDING child
      re-queued idempotently, resolved under the elevated role) →
      the deterministic expiration sweep (EXPIRED reachable ONLY
      from the injected logical-clock sweep) → 5 malformed payloads
      refused Class-B with ZERO durable rows and the open-ticket
      registry unchanged → the D-108 tamper-evident chains verified
      per ticket (4 resolutions + 1 expiry) → egress-marker sweep
      clean, the store carrying ONLY `hitl::` rows; zero-residue
      cleanup; `_EphemeralHitlVault` injected (the D-079 hazard —
      the default vault claims rows in live PG or the shared
      `local/volumes/hitl` — bypassed) with a by-class FAIL-CLOSED
      refusal of any durable vault at VERIFY (battery-proven with a
      fully functional file-backed vault); canonical
      `phase18.hitl_wiring_attestation.v1` emitted exactly once per
      run INCLUDING aborts; digest `0026f4c94a11872a…` byte-stable,
      phase17 digest `048952dc…` bound) +
      `docs/deployment/phase-18-live-wiring-report.md` (contracts/
      policy matrix, review trace, program-completion boundary) +
      `test_live_wiring_phase18.py` 44/44 ×2 with the phase17
      attestation built by the REAL D-167→…→D-154 chain, full
      battery 2175/2175 ×2 zero-skip across 83 modules. **The HITL
      surface is ignited, not opened — tickets, claims, decisions
      and the tamper-evident ledger are durable in dry-run; no
      human-notification or dashboard emitter exists and none may be
      bound until an owner-gated phase explicitly injects one; zero
      reviewer signals, zero durable footprint (D-045/D-079/
      D-105–D-108 owner gates); the only state change is the scratch
      artifact (deleted before return).**
- [x] Live Wiring Phase 16 — Ignition & Analyst Service
      Verification (registry slot 17) — **COMPLETE (2026-09-27;
      D-166 Approved, owner-directed)**:
      `local/scripts/live_wiring_phase16_igniter.py`
      (ANL-01..ANL-05 fail-closed, STRICT DRY-RUN — the phase15
      attestation digest-recomputed AND matched against its D-112
      rooting row BEFORE any engine call (zero-engine-call proof);
      census Phases 5–12 + 14 + 15 VERIFIED/WIRED (slot 14/CRM not a
      census row — D-163) + five repo-real seams
      (`canonical.analyst_engine` = ENTRY_POINTS[17] "AI Business
      Analyst" per the D-154 cross-walk, `analyst_contracts`,
      `analyst_worker`, `analytics_engine` = ENTRY_POINTS[16],
      `services.sync_engine`) consistent with the D-154 registry
      (slot-17 cross-walk binding re-asserted defense-in-depth); the
      analyst contracts enforced through the REAL validator (10
      invalid-request classes with named reasons — D-102/D-114;
      deterministic SHA-256 insight identity over (category, sorted
      correlation_keys, sorted metric_refs); the lifecycle edge
      matrix closed with terminals exitless; the D-104 HITL boundary
      structural — HIGH/CRITICAL severity or a state-mutating
      payload is non-auto-acceptable BY CONSTRUCTION); the synthetic
      four-insight cycle over the REAL AnalystEngine on the REAL
      D-027 store with an INJECTED PURE evaluator (no LLM SDK, no
      data lake, mock D-142-shaped fixtures) — evidence-keyed dedup
      (identical evidence ⇒ durable DUPLICATE with a dedup audit row
      regardless of the incidental insight_id), pure evaluation
      applied durably (double evaluation refuses), the D-104
      boundary driven both ways (HIGH auto-accept structurally
      refused → HITL dispatch; LOW auto-accepted; state-mutating LOW
      refused), supersede from the HITL queue with terminal
      exitless, the durable rationale rebuilt from D-027 events
      alone (generated → evaluated → dispatched → superseded), 4
      invalid requests refused with ZERO durable rows added,
      sandbox-marker sweep, zero-residue cleanup; `_EphemeralVault`
      injected with a by-class refusal of any non-ephemeral vault at
      VERIFY; canonical `phase16.analyst_wiring_attestation.v1`
      emitted exactly once per run INCLUDING aborts) +
      `docs/deployment/phase-16-live-wiring-report.md` (contracts/
      boundary matrix, analyst trace, guardrails, Phase 17 handover)
      + `test_live_wiring_phase16.py` 44/44 ×2 with the phase15
      attestation built by the REAL D-165→…→D-154 chain, full
      battery 2087/2087 ×2 zero-skip across 81 modules. **The
      analyst surface is verified, not opened — insights reach
      DISPATCHED_TO_HITL but no HITL service is wired yet (Phase 17
      ignites exactly that edge); zero LLM/lake contact, zero
      durable footprint (D-045/D-101–D-104/D-139 owner gates); the
      only state change is the scratch artifact (deleted before
      return).**
- [x] Live Wiring Program-Level Completion Reconciliation (registry
      closeout) — **COMPLETE (2026-09-28; D-169)**:
      `local/scripts/live_wiring_completion_reconciliation.py`
      (REC-01..REC-05 fail-closed — the program-level boundary after
      D-168 took the final slot): REC-01 re-ran the REAL phase 5–18
      battery chain-builders IN ORDER over the REAL Stage C→H chain
      — the UNBROKEN chain D-154 → … → D-168 re-verified (14
      attestation digests recomputed byte-exactly, MATCHED their
      D-112 rooting commitments anchored by the D-154 certificate
      row `dokploy_completion_attestation`, each attestation binding
      its predecessor's digest — no fork, no gap, no reassignment;
      byte-stable with the governance record: D-165 `4f807900…`,
      D-166 `a74345de…`, D-167 `048952dc580d9add…`, D-168
      `0026f4c94a11872a…`; chain digest `97d88f42…`; verifier zero
      breaks over 20 ledger rows); REC-02 reconciled the FULL-SUITE
      slot census against the LIVE D-154 `ENTRY_POINTS` registry
      (slots 5–18, 14 seams, re-read at run time — 12 census rows
      5–12+15–18 present+VERIFIED+WIRED with byte-exact seam
      matches; slot 14 SEALED CRM-not-needed per D-163 —
      registry-visible as seal evidence, ABSENT from the census
      rows, a rebuilt CRM row refuses; slot 18 LOCKED to
      `canonical.ai_hitl_service` — drift/absence/reassignment
      refuses); REC-03 held the fail-closed invariants END TO END
      (zero durable footprint; the REAL D-027 parity store carrying
      ONLY `hitl::` rows — zero cross-surface leakage; ZERO
      human-surface egress — zero reviewer signals, ephemeral vault,
      no notification channel bound; egress-marker sweep clean; AST
      purity — no sockets/network transports anywhere, no
      process/spawn in the D-168-standard engines); REC-04/REC-05
      emitted exactly ONE canonical
      `live_wiring.completion_reconciliation.v1` (aborts included,
      deep-redacted D-124) — verdict `PROGRAM_RECONCILED`,
      attestation digest `c30d3047d28d6c69…` (byte-stable), 17/17
      rule checks PASS + `docs/deployment/phase-19-reconciliation-report.md`
      (the re-run digest table, the all-slot census cross-walk, the
      invariant matrix, the program completion boundary) +
      `test_live_wiring_completion.py` 50/50 ×2 (PASS over the REAL
      chain re-run; every refusal class; redaction audits; AST
      purity audits), full battery 2225/2225 ×2 zero-skip across 84
      modules. **The reconciliation is a VERIFICATION-ONLY closeout
      — nothing ignited, nothing opened, zero durable footprint; the
      Live Wiring program (Phases 5–18) is COMPLETE and the track is
      CLOSED; the engine remains a VERIFIED Launch Candidate;
      production activation stays owner-gated (D-139); the only
      state change is the scratch artifact (deleted before
      return).**
- [x] Phase 26 — Launch Readiness, Go/No-Go Attestation & Controlled
      Activation — **COMPLETE (2026-09-19; D-137–D-140 APPROVED,
      M1–M4 shipped)**:
      canonical launch-readiness control matrix over the nine
      MASTER_PLAN domains (D-137), deterministic fail-closed Go/No-Go
      evaluator with commit+config-bound attestation (D-138),
      controlled activation state machine with one-time owner
      approval, canary ceilings, kill-switch and reconciliation-
      preserving rollback (D-139), launch verification battery +
      canonical evidence pack (D-140). Grounded surfaces: Phase 20
      sweeps/D-114, D-121 ledger, D-123 probes, D-124 redaction,
      D-125 compaction, D-127/D-128 budgets, Phase 19 RBAC +
      confirmation-key + control-audit chain, Phase 24 portability,
      Phase 25 conductor/fault-ladder/recovery. **Shipped: suite 46/46
      zero-skip (43 offline + 3 live-PG) ×3 consecutive green;
      battery 860/860 ×2 green, zero warnings; ladder 46/46; census
      reconciles exactly (T1=710 · T2=46 · T3=56 · T4=13, 33 modules);
      AST/entropy/channel sweeps CLEAN; stack 5/5 healthy. Live-leg
      defects fixed in-batch: explicit-audit_seq insert (hash/row
      divergence after retention deletes) + bigint cast + None
      sentinel parity (PG vs JSON vault). Suite-found defects fixed:
      fail-open missing-evidence aggregation, DRY_RUN/OBSERVING token
      scope, replay-deadlocked approval context, OBSERVING rollback
      reachability. Completion produces a launch CANDIDATE + verdict
      — NOT a launch; live activation requires a separate explicit
      one-time owner authorization.** Spec:
      `docs/phases/phase-26-launch.md`. **Extension (2026-09-19):**
      resilience drill — catastrophic recovery (destroy → restore →
      verify over the live D-027 store via the D-125 verified-freeze
      primitives; forged/missing archives fail closed) — shipped and
      PASSED, then OPERATIONALIZED as the `resilience_drill.py`
      operator command (six-stage lifecycle, CLI/JSON dashboard,
      run-scoped, fail-closed on every fault path) with drill
      evidence wired into the launch matrix (`canonical_matrix(
      drill_result=…)` → BAC-001 → D-138 bundle). Suite 10/10 ×2;
      battery 870/870 ×2 green; census T1=754 · T2=44 · T3=62 ·
      T4=10 = 870 (34 modules); sweeps CLEAN; stack 5/5.
      **Extension 2 (2026-09-19):** decision-ledger resilience — the
      Phase 19 hash-chained human decision chain is now disaster-
      proof: `compact()` refuses it for teardown (D-125 governance);
      `decision_ledger_drill.py` operator command (full-chain
      verified-freeze archive → atomic catastrophe → tamper-evident
      rehydration → decided-vs-happened consistency vs the D-027
      store). Suite-found defect fixed:
      `PgEventStore.get_record` dropped its explicit source (read-
      path twin of the Phase 9 finding). Suite 7/7 ×2; battery
      877/877 ×2 green; census T1=758 · T2=44 · T3=65 · T4=10 =
      877 (35 modules); sweeps CLEAN; stack 5/5.
      **Extension 3 (2026-09-19) — DR closeout:** the decision-
      ledger archive now replicates OFF-HOST via the Phase 24
      `MediaStoreContract` (re-downloaded + re-attested; forged/
      missing copies fail attestation — drill = 7 stages); D-138
      binding fail-closed on BOTH legs (production GO requires a
      fresh green transactional drill AND a fresh green ledger
      consistency pass; five negative paths pinned NO_GO/BLOCKED);
      unified `launch_attestation.py` emits `qa.health_report.v1` +
      `qa.launch_attestation.v1` with deterministic hash — live run
      **GO** (both DR legs RECOVERED, 533 decisions reconciled).
      Suite 14/14 ×2; battery **891/891 ×2 green, zero warnings**;
      census (D-120 toolkit) T1=769 · T2=44 · T3=68 · T4=10 = 891
      (36 modules); ladder 46/46; AST/entropy CLEAN; stack 5/5.
      Launch candidate GO — live activation remains owner-gated
      (D-139).
- [x] Phase 25 — Full System Test & E2E Failure/Recovery Ladder — **CLOSED
      (2026-09-18), D-133–D-136 all owner-approved same-day**:
      D-133 conductor (`canonical/e2e_contracts.py` +
      `e2e_conductor.py`: pure ten-stage flow — lead → conversation →
      discovery → cart/order → payment intent → verification →
      inventory → shipping → notification → analytics — over declared
      stage envelopes, zero schema mutation, ONE unbroken D-121 root
      trace with per-stage causal ids; D-052 class classified AT the
      stage boundary — the audited class is what recovery routes on);
      D-134 fault ladder over the REAL engines (Class-A outage
      recovers by replay with jitter-free backoff and a byte-equal
      end state; D-127 exhaustion refuses pre-dispatch with zero
      provider invocation and NO auto-retry; media fault fails
      closed; lock contention yields a byte-untouched claim;
      payment failure → CANCELLED, inventory RESTORED 8→10, failure
      notice via the real D-089 registry); D-135 reconciliation
      (idempotent stranded-lock sweep with zero phantoms and no
      resurrection; durable-only rebuild; exactly-once outbox replay
      on JSON AND live PG; conflicting duplicate → IntegrityError);
      D-136 battery (`test_phase25_full_system.py`: 15 offline +
      3 live-PG E2E — the full flow persisted through the real
      PgEventStore). FULL battery **814/814 zero-skip, two
      consecutive green runs + census run, zero warnings**; ladder
      46/46; census reconciles exactly (T1=706 · T2=44 · T3=54 ·
      T4=10 = 814, 32 modules); AST CLEAN (68 files) / entropy CLEAN
      (112 files); `git diff --check` PASS; stack 5/5 healthy.
      Details: `docs/phases/phase-25-full-system-test.md` §7.
- [x] Phase 24 — Vendor Lock-in & Neutral Portability Layer — **CLOSED
      (2026-09-18), D-129–D-132 all owner-approved same-day**:
      D-129 neutrality (`canonical/portability.py` `ProviderContract`;
      conformance proven for Mock + live-compatible adapters +
      FallbackProvider under the declared composite-members rule;
      mock usage-envelope conformance gap found & fixed; D-127 token
      write-through proven to exact metering + 100% hard refusal);
      D-130 storage abstraction (`BackendPair` +
      `assert_backend_parity` — all four declared pairs (event store,
      slot locks, notification locks, media) mode=both ZERO
      divergences incl. live PG; JSON slot-lock `claim` envelope
      divergence caught & conformed (consumers read `post_id` only);
      `LocalObjectStore` gained `list()`; media conformance PASS);
      D-131 channel adapters (`ChannelAdapterContract`; hot-swap
      registry with deterministic verdict rows through the SHIPPED
      D-121 `LogLedger` emitter + D-124 redaction gate;
      channel-confinement AST rule joined to the D-116 extended
      sweep as a declared-homes allowlist; planted violations
      caught; analytics literals relocated to single contracts home,
      Phase 13 battery re-verified 28/28); D-132 battery
      (`test_phase24_portability.py` 26/26 zero-skip incl. live-PG
      E2E: parity mode=both, lockout ⇒ D-066 fallback with exact
      ledger metering, hot-swap audit rows). FULL battery
      **796/796 zero-skip, two consecutive green runs + census run,
      zero warnings**; ladder 46/46; census reconciles exactly
      (T1=694 · T2=44 · T3=51 · T4=7 = 796, 31 modules); entropy
      CLEAN (122 files); canonical AST gate green; stack 5/5
      healthy; `git diff --check` PASS.
      Details: `docs/phases/phase-24-vendor-lockin.md` §6.
- [x] Phase 23 — Resilience & Cost Optimization — **CLOSED
      (2026-09-18), D-125–D-128 all owner-approved same-day**:
      D-125 compaction (`local/canonical/compaction.py`: state-based
      eligibility, verified-freeze JSONL archives + attestation
      folds, fail-closed teardown with count checks, manifest rows
      in `security.hardening_audit` (`compaction_manifest` kind
      added), `COMPACT_RETIREABLE` admin command (admin-only,
      Phase 19 control plane), declared idempotent indexes
      (pending-status partial, slot-lock platform+active, breaker
      state+horizon) + keyset `keyset_scan_events`);
      D-126 resilience (`local/canonical/resilience.py`:
      D-052-bound RetryPolicy — jitter-free logical backoff,
      A retry / B,C,E terminal / D quarantine; BudgetedExecutor;
      psql transport ceiling with bounded queue + deterministic
      `TransportSaturation` Class-A fast-fail);
      D-127 budgets (`budget_contracts.py` + `budget_engine.py`:
      5 resources × green/yellow, env-configurable via
      `PHASE23_BUDGET_*`, ≥80% warn / 100% pre-dispatch refusal,
      exact-boundary allowed, D-063 write-through, batch
      stop-at-refusal); D-128 battery (forgery detection,
      fail-closed compaction, saturation chaos, quota exhaustion).
      Suite 20/20 zero-skip incl. 3 live-PG E2E (active lock
      survives, chain attestation unchanged after compaction).
      Battery **770/770 zero-skip, two consecutive green runs**;
      ladder 46/46; census reconciles 770/770 across 30 modules
      (T1=666 · T2=46 · T3=51 · T4=7); AST (93) / entropy (103)
      CLEAN. In-batch catch: slot-lock boolean-parse defect
      (archive preserved evidence; parser fixed, re-proven, pinned).
      Standing gate: bounds are local/env-config; production sizing
      stays owner-gated. Next: Phase 24 per MASTER_PLAN.
- [x] Phase 23 — Resilience & Cost Optimization — **M0 SPEC
      REGISTERED (2026-09-18), awaiting owner approval of
      D-125–D-128**:
      Spec: `docs/phases/phase-23-resilience-cost.md` (governance
      reconciliation vs MASTER_PLAN §13 "Cost Control", live
      growth evidence: event_record 20,561 rows, breaker residue
      82/82 non-CLOSED). PROPOSED decisions: **D-125**
      deterministic retention/compaction via verified-freeze
      archives (state-based eligibility, attestation-verified
      snapshots, fail-closed teardown, hardening_audit manifests,
      declared indexes + keyset reads — tamper-evidence NEVER
      weakened); **D-126** resilience envelope (D-052-bound
      RetryPolicy with logical backoff, BudgetedExecutor, psql
      transport concurrency ceiling with deterministic fast-fail,
      breaker-hygiene compaction); **D-127** platform
      resource-budget envelopes (D-063-identical ≥80% warn / 100%
      pre-dispatch refusal, per_run/per_logical_day windows,
      green/yellow scopes, single consumption ledger with AI
      write-through); **D-128** chaos × compaction × quota battery.
      Owner items: approve/amend D-125..D-128; compaction cadence
      (per-run automatic vs control-plane `COMPACT_RETIREABLE`
      command); default budget numbers. Implementation M1–M4
      starts ONLY after approval.
- [x] Phase 22 — Observability & Health Telemetry — **CLOSED
      (2026-09-18), D-121–D-124 all owner-approved**:
      D-121 log ledger (`local/canonical/obs_contracts.py`:
      engine.log.v1 — 8 required fields, 7 domains, deterministic
      SHA-256 trace/causal ids over causal inputs via
      TraceContext root/child, JSONL append-only sink + PgLogVault
      over the D-027 transport with `log|<trace>|<causal>` keys —
      re-emission dedupes, trace-scoped counts exact);
      D-122 metrics (`local/canonical/obs_metrics.py`: monotone
      counters (positive-int only), gauges, fixed-bucket
      histograms, declared bounded cardinality (≤8 labels, ≤64
      sets), byte-identical Prometheus text exposition;
      `local/services/metrics_exporter.py`: stdlib HTTP bound
      HARDCODED to 127.0.0.1, serves exactly the exposition, 404
      off-path); D-123 health (`local/canonical/obs_health.py`:
      PASS/DEGRADED/FAIL probes — degraded explicit, threshold
      ordering guarded — rendering qa.health_report.v1 with an
      operator CLI; shipped probes: pg schema presence, D-115
      ledger fold over the Phase 19 chain, queue depth, breaker
      states); D-124 zero-leak telemetry (credential markers →
      `[REDACTED]` in details/payloads/LABELS, PII denylist,
      marked `…[TRUNC]` oversize, control chars Class-B, no engine
      imports from observability). Suite 26/26 zero-skip incl. 5
      live-PG E2E (vault dedupe + trace counts, live probes, CLI
      attestation over the real chain). Battery **750/750
      zero-skip, two consecutive green runs**; ladder 46/46;
      census reconciles 750/750 across 29 modules (T1=649 · T2=46
      · T3=48 · T4=7); AST (88) / entropy (98) / bounds (11/11)
      CLEAN. In-batch fixes: sanitize ordering (truncate before
      gate), vault key trace-embedding, exporter moved canonical →
      services (Phase 20 sweep caught `http.server` in canonical),
      run-scoped live-test ids. Standing owner gate: loopback
      only — no external collector/APM (D-045); Phase 22 passing
      does NOT prove compatibility with real observability
      infrastructure. Next: Phase 23 per MASTER_PLAN.
- [x] Phase 21 — Testing & Quality Engineering — **CLOSED
      (2026-09-18), D-117–D-120 all owner-approved**:
      D-120 tier taxonomy + toolkit (`local/canonical/qa_toolkit.py`:
      Unit → Subsystem Ladder → Local PG Integration → Full E2E,
      census derived from real discovery output and reconciled
      exactly 724/724); D-117 state-machine invariant battery over
      all five phase-17–20 edge matrices (each proven CLOSED by
      construction — undeclared transitions refused at the
      validator, not by exception); D-118 deterministic chaos
      (handler/dispatcher exception isolation, flaky-dispatch
      redelivery dedupe, mid-transaction PG aborts with
      clean-rollback + audit-truth + ledger-integrity invariants,
      8-thread ledger and live slot-lock contention — exactly-one
      winner each, zero wall-clock reads); D-119 seeded fuzz (585
      cases) over every D-114 entry point with frozen verdict
      fixtures. Net-found shipped defects, fixed + pinned +
      mutation-checked: DueScanner work-starvation on the
      accumulating durable store (D-095/D-096); Phase 15 race-key
      prefix collision vs the never-deleted `slot_lock` ledger
      (intermittent `0 != 1`); 5 unclosed test file handles
      polluting D-114 entry-point output. Battery **724/724
      zero-skip, two consecutive green runs**; ladder 46/46;
      AST sweep (84 files) + entropy scan (94 files) + bounds
      re-audit (11/11) all CLEAN; stack 5/5 healthy. Observation
      logged for a future batch: `time.time_ns()` row-ID components
      in Phases 9–11 publishers (IDs, not D-027 keys). Next:
      Phase 22 (Observability) per MASTER_PLAN.
- [x] Phase 20 — Security Hardening & Threat Model — **CLOSED
      (2026-09-17), D-113–D-116 all owner-approved**:
      D-113 contracts (`local/canonical/security_contracts.py`:
      six-category threat taxonomy mapped to phase surfaces —
      credential leakage, replay attacks, ledger tampering, race
      injection, oversized/malformed payloads, error-surface
      enumeration; battery-backed control registry where every
      control NAMES its test artifact (no untested claims);
      HardeningPolicy numeric bounds + HardeningAuditRecord
      validation); D-114 hardening (`security_engine.py`:
      system-wide InputHardeningGate — payload/string size caps,
      identifier charset, control-character, confusable-unicode and
      invisible-codepoint rejection, NFC canonicalization, JSON
      depth/width caps, duplicate-key rejection, uniform
      reason-code-only error surfaces; ALL prior-phase validators
      re-audited, six unbounded surfaces hardened with declared +
      enforced bounds); D-115 ledger/replay defense (chain-head
      attestation **v2** — position-weighted FULL-ROW SHA-256 fold
      over the Phase 18/19 chains: interior mutation, swap,
      truncation and append each detected, verified live-PG with
      byte-exact restore; durable `security.hardening_audit` PK-dedup
      vault + HardeningEngine facade; deterministic logical-clock
      rate limiter with lockout arming/expiry and chain-anchored
      replay-key burns); D-116 sweep worker (`security_worker.py`:
      extended AST detectors — dynamic exec, process escape, unsafe
      deserialization, network sockets, randomness, bare excepts —
      subprocess confined to test tooling; secret-entropy scanner
      with identifier discrimination + synthetic mock-token
      allowlist; 11/11 bounds re-audit clean).
      Phase 20 suite 33/33 zero-skip (28 offline + 5 live-PG E2E:
      durable hardening-audit with re-report dedup, live
      admin.control_audit attestation tamper detection + restore,
      HITL ledger attestation, deterministic 8-thread lockout race,
      8-thread audit-record dedup race → exactly one row); battery
      702/702 zero-skip; ladder 46/46; extended AST sweep clean
      (0 findings); entropy scan clean (0 flags / 92 files);
      diff-check PASS; containers 5/5 healthy.
      In-batch defects fixed: attestation v1 blind to interior-row
      payload mutation (hash-only fold → full-row fold v2);
      security.hardening_audit missing from schema (added + live);
      missing vault import (`_json`) crashing PG audit writes;
      `re.compile` flagged as dynamic compile; entropy scanner
      flagging UPPER_SNAKE constants; layered-defense scope
      clarified (validators = bounds, gate = charset/controls).
      Standing owner gate: all controls local + deterministic; no
      external security providers, auth backends, WAF/SIEM, or
      network (D-045/D-116) — Phase 20 passing does NOT prove
      compatibility with real security infrastructure.
- [x] Phase 19 — Internal Tools, Operator Console & Admin Control
      Plane — **CLOSED at foundation level (2026-09-17), D-109–D-112
      all owner-approved**:
      D-109 contracts (`local/canonical/admin_contracts.py`: closed
      six-command grammar — PAUSE_QUEUE, RESUME_QUEUE,
      RETRY_DLQ_ITEM, FORCE_SUPERSEDE_INSIGHT, MANUAL_SLOT_OVERRIDE,
      REPLAY_EVENTS; deterministic local-token RBAC
      (`actor:operator:*` queue ops, `actor:admin:*` all,
      `actor:system:*` engine-internal) with strict
      `actor:<role>:<non-empty id>` token parsing; OperatorAction /
      QueueControlCommand / SystemDiagnosticReport /
      AuditQueryFilter validators; circuit-breaker CLOSED → OPEN →
      HALF_OPEN state machine; replay DRY_RUN/APPLY decision);
      D-110 engine (`admin_engine.py` + `admin.operator_actions` /
      `admin.control_audit` / `admin.circuit_breakers` schema:
      action_id PK as the exactly-once application guard;
      REPLAY_EVENTS dry-run by default, APPLY only with a
      single-use per-KEY-VALUE confirmation key burned BEFORE
      dispatch and its burn recorded in the tamper-evident chain;
      handler envelopes carry the computed mode; multi-domain
      diagnostic report via injected read callables with reader-
      error isolation — queues/HITL/insights/assets, zero
      cross-module imports; filtered action queries); D-111 worker
      (`admin_worker.py`: durable queue control states (PAUSED/
      OPEN) with idempotent transitions; DLQ item retries through
      an injected dispatcher with attempt budgets (≥5 refused) and
      refusals audited; circuit breakers tripping manually or via
      injected threshold detectors with deterministic logical-clock
      cool-downs and HALF_OPEN probe close/re-open — every
      intervention an immutable D-027 event); D-112 audit (global
      SHA-256 hash-chained operator ledger, verify_chain tamper
      detection — Phase 18 standard; zero UI/frontend coupling —
      a callable facade only).
      Phase 19 suite 24/24 zero-skip (20 offline + 4 live-PG E2E:
      real PgEventStore + PG admin tables, 8-thread identical-action
      race with exactly one APPLIED, live replay-key burn,
      queue-control/breaker restart parity); battery 669/669
      zero-skip; ladder 46/46; AST audit clean (0 network imports,
      0 AI SDKs, 0 UI framework couplings, 0 cross-domain imports,
      0 time/datetime, 0 os.environ); secret scan clean;
      diff-check PASS.
      Suite-found defects fixed in-batch: failed report readers
      leaking None into the validated domain map; RBAC token
      parser accepting id-less actors; ambiguous REPLAY reason
      condition; replay handler envelopes missing the computed
      mode; per-action-id key burn allowing the same key to apply
      twice under a new action id (now per-KEY-VALUE via audited
      burns); an undefined-name crash on verify_chain's success
      path; and two live tests missing registered handlers.
      Standing owner gate: no auth providers, no real identities,
      no UI framework, no network (D-045) — operators are local
      token refs; Phase 19 passing does NOT prove live SSO/UI
      compatibility.
- [x] Phase 18 — HITL Approval Engine & Decision Ledger — **CLOSED at
      foundation level (2026-09-17), D-105–D-108 all owner-approved**:
      D-105 contracts (`local/canonical/hitl_contracts.py`: canonical
      HitlReviewTicket — ticket_id, queue_type INSIGHT_REVIEW /
      PUBLISH_GATE / ORDER_OVERRIDE / ASSET_FLAG, payload_ref,
      required_role, logical clock stamps (never wall clock); role
      discipline via mock local actor refs (role:*/agent:* — D-045);
      lifecycle PENDING_REVIEW → CLAIMED → APPROVED / REJECTED /
      MODIFIED / ESCALATED / EXPIRED with EXPIRED sweep-only (never
      a reviewer action), MODIFIED requiring payload_override,
      escalation a re-queuing LOOP with deterministic role elevation;
      strict ReviewAction/Resolution validation); D-106 engine
      (`hitl_engine.py` + `hitl.review_tickets` / `hitl.review_ledger`
      schema: ticket_id PK as the atomic claim lock — guarded UPDATE,
      exactly one CLAIMED winner under 8-thread races; append-only
      ledger hash-chained per ticket with verify_chain tamper
      detection; idempotent ingestion of Phase 17
      DISPATCHED_TO_HITL insights via unique ingest_key with
      SHA-256-digest deterministic ticket ids; JSON parity vault;
      deterministic expire_sweep on an injected logical-clock
      evaluator — zero wall-clock); D-107 dispatcher
      (`hitl_dispatcher.py`: HitlIngestionBridge over an injected
      insight source (filters non-HITL rows, re-ingest idempotent);
      resolution → downstream command through injected queue-type
      dispatchers (apply recommendation / unblock slot / OMS
      compensation / asset flag) with zero cross-module imports;
      exactly-once application gate — a duplicate approval/rejection
      signal produces zero duplicate side-effects; dispatcher
      failures recorded, never silent; command_for() pure downstream
      contract shape carrying the MODIFIED override); D-108 audit
      (full ledger parity: original proposal → claim → resolution →
      applied action, all D-027 events, ledger rows hash-chained —
      mutation of decision history is detectable).
      Phase 18 suite 22/22 zero-skip (18 offline + 4 live-PG E2E:
      real PgEventStore + PG vault/ledger, 8-thread multi-reviewer
      claim race with exactly one winner, claim→resolve→apply chain
      with on-PG chain verification, ingestion idempotency, expiry
      sweep + restart parity); battery 645/645 zero-skip; ladder
      46/46; AST audit clean (0 network imports, 0 AI SDKs, 0
      cross-domain imports, 0 time/datetime, 0 os.environ); secret
      scan clean; diff-check PASS.
      Suite-found defects fixed in-batch: psql transport rendering
      Python None as the invalid jsonb token (every live insert
      failed — optional jsonb now emits a literal SQL NULL keyword
      via control flow), builtin hash() in ingest ticket ids
      (process-randomized — SHA-256 digest, Phase 17 precedent),
      and a missing _JsonVault.max_ledger_seq parity method.
      Standing owner gate: no auth backends, no real identities, no
      network (D-045) — actors are mock local role references;
      Phase 18 passing does NOT prove live identity-provider
      compatibility.
- [x] Phase 17 — AI Business Analyst & Decision Engine — **CLOSED at
      foundation level (2026-09-17), D-101–D-104 all owner-approved**:
      D-101 contracts (`local/canonical/analyst_contracts.py`:
      canonical BusinessInsight/Recommendation — insight identity =
      SHA-256 over (category, sorted correlation keys, sorted metric
      refs), identical evidence ⇒ identical insight; lifecycle
      GENERATED → EVALUATED → DISPATCHED_TO_HITL / AUTO_ACCEPTED /
      DISMISSED with SUPERSEDED reachable from any non-terminal
      state incl. HITL-waiting; confidence_score ∈ [0,1]; Class-B
      validation of incomplete metric contexts before any durable
      write; D-104 boundary helpers requires_hitl/can_auto_accept);
      D-102 engine (`analyst_engine.py` + `analytics.business_insight`
      schema: strict evaluation/application separation — the injected
      evaluator sees the durable row and mutates nothing; evidence-
      only dedup audits (caller labels never create conflicting D-027
      duplicates); PG PK dedup + JSON parity vault; every transition
      an attempt-unique D-027 event; ledger() rebuilds the complete
      decision rationale from durable events alone); D-103 worker
      (`analyst_worker.py`: plain-data metric frame from D-085 rollup
      cells + Phase 15 scheduling observations — zero domain-module
      imports (AST-verified); four injected deterministic built-in
      detectors (publication failure, order cancellation, order
      drought, scheduling hotspot) with configurable thresholds;
      breaches proposed as insights via the engine = immutable D-027
      audit events only; HitlTriageBridge emits a Phase 14
      contract-shaped hitl.review_required.v1 event through an
      injected callable — never a direct notification call; re-scan
      idempotent via evidence dedup); D-104 enforcement (auto_accept
      structurally refuses HIGH/CRITICAL severity or state-mutating
      payloads — battery-asserted unreachable).
      Phase 17 suite 27/27 zero-skip (23 offline + 4 live-PG E2E:
      real PgEventStore + PG vault, propose/dedup/evaluate/dispatch,
      8-thread identical-proposal single-creator race, lifecycle +
      ledger + restart parity, live scan E2E); battery 623/623
      zero-skip; ladder 46/46; AST audit clean (0 network imports,
      0 AI SDKs, 0 domain-module imports from analyst modules, 0
      os.environ, 0 time/datetime imports in canonical modules);
      secret scan clean; diff-check PASS.
      Suite-found defects fixed in-batch: scan instant leaking into
      the insight key (re-scan created new insights — now evidence-
      only keys, instant is metadata), builtin hash() ids
      (process-randomized — SHA-256 evidence digest), cancellation
      ratio computed over the wrong denominator, build_frame
      accepting incomplete cells, DISPATCHED_TO_HITL fully terminal
      (SUPERSEDED unreachable from HITL — contradicted D-101), dedup
      audit embedding caller insight_id (conflicting D-027
      duplicates on identical evidence), and live fixtures not
      run-scoped at the evidence level (shared durable table —
      Phase 13–16 precedent).
      Standing owner gate: no external AI APIs, no credentials
      (D-045) — evaluators are injected deterministic functions;
      Phase 17 passing does NOT prove live AI-provider or
      notification compatibility.
- [x] Phase 16 — Content Versioning & Media Asset Management —
      **CLOSED at foundation level (2026-09-17), D-097–D-100 all
      owner-approved**:
      D-097 contracts (`local/canonical/asset_contracts.py`:
      canonical MediaAsset — checksum COMPUTED from the actual bytes
      via SHA-256, size cross-checked, mime allow-list + signature
      contradiction check, byte cap; ContentVersion — v1-root rule,
      parent links, monotonic numbers; single-chain graph validator;
      pure deterministic derivation keys over (checksum, kind, spec);
      durable reference vocabulary + ACTIVE/QUARANTINED/GC_ELIGIBLE
      and PENDING_DERIVATION/PROCESSING/READY/FAILED vocabularies);
      D-098 vault (`asset_engine.py` + `assets.media_asset` /
      `assets.content_version` schema: PG unique constraints as the
      atomicity — checksum PK + (content_id, version_number) unique —
      with a JSON parity backend; Class-B validation BEFORE any byte
      reaches storage; dedup by construction returns DEDUPLICATED
      with the existing asset_id; append-only chains with stale-head
      protection and durable version-number derivation — never a
      caller counter; binaries behind the injected Phase 3 MediaStore
      seam — references only, never deletes); D-099 variant bridge
      (`asset_worker.py`: idempotent derivation — same parent+spec
      yields the same derivation key and reference, reprocessing
      safe; unknown parent fails deterministically; cooldown-aware
      processing semantics); D-100 lifecycle + audit (quarantine
      scanner — referenced assets kept, orphans quarantined at the
      injected instant, configurable cooldown → GC-eligible,
      resurrection on reference; every upload/dedup/version/
      lifecycle/variant action a D-027 event; historical version
      reconstruction from durable rows alone — fresh-engine parity
      tested).
      Phase 16 suite 20/20 zero-skip (17 offline + live-PG E2E:
      real PgEventStore + PG vault, register→dedup→version chain,
      8-thread same-checksum single-creator race, quarantine scan on
      shared durable state, restart parity); battery 596/596
      zero-skip; ladder 46/46; AST audit clean (zero network
      imports, zero cloud SDKs, zero platform/pricing/notification
      imports in asset modules, zero os.environ; the two scan hits
      are the D-027 services.sync_engine EventStore dependency —
      the established Phase 13–15 precedent); secret scan clean;
      diff-check PASS.
      Suite-found defects fixed in-batch: concurrent same-checksum
      dedup losers colliding on ONE event id (terminal guard
      IntegrityError from worker threads) — _record now treats a
      lost exactly-once race as a clean loser; register_asset
      silently DROPPING a contradicting declared checksum instead
      of Class-B-rejecting (corrupt registration now rejected
      before storage); test-harness EPERM cascade (_JsonVault
      mkdir vs os.remove teardown) masking all M2/M3 results; and
      an invalid test premise (validate_variant_kind returns the
      SPEC dict, not a kind set).
      Standing owner gate: no storage endpoints or credentials
      (D-045) — none exist, none requested; binaries stay local
      behind the MediaStore seam; Phase 16 passing does NOT prove
      live cloud-storage compatibility.
- [x] Phase 15 — Content Calendar & Scheduling Engine — **CLOSED at
      foundation level (2026-09-17), D-093–D-096 all owner-approved**:
      D-093 contract (`local/canonical/scheduling_contracts.py`:
      canonical ScheduledPost — post_id, content_ref, targets =
      Phase 11 destination matrix, scheduled_for as the producer's
      own ISO instant, SHA-256 idempotency over (content_ref, sorted
      targets, scheduled_for); lifecycle SCHEDULED → DUE →
      DISPATCHED + CANCELLED (SCHEDULED/DUE) + RESCHEDULED as a
      SCHEDULED-only revision marker keeping the prior time; strict
      local Class-B validation; pure slot arithmetic flooring instants
      to configurable gap buckets that must divide 1440; due =
      scheduled_for <= injected now — the wall clock never enters any
      key or comparison); D-094 slot guard (`scheduling_engine.py` +
      `scheduling.slot_lock` schema: per-platform PK-as-lock claims,
      `active` flag keeps superseded rows as ledger history and makes
      freed slots re-claimable, conflicting plans record slot_conflict
      Class-B rejections that leave existing slots untouched, JSON
      parity backend); D-095 due scanner + bridge
      (`scheduling_worker.py`: durable-data-only reads in ingest_seq
      order, injected now_iso at exactly one boundary, bridge to
      FanOutEngine.route()+dispatch() via the provider-neutral
      FanOutBridge — the scheduler NEVER imports or re-implements
      publishing (AST-verified), receipts consumed and recorded,
      bridge failures recorded with the post left DUE for recovery,
      independent-post discipline, reconciliation from durable data
      only); D-096 mutability + audit (only pre-DISPATCHED posts
      mutable — dispatched/terminal mutations are recorded rejections;
      reschedule claims NEW slots first so a conflicting reschedule
      changes nothing and supersedes old slots into history on
      success; attempt-unique transition event ids from a durable
      count — conflicting duplicates surface as D-027 IntegrityError,
      never swallowed; calendar view rebuilt from durable events
      alone — fresh-engine parity tested).
      Phase 15 suite 24/24 zero-skip (21 offline + 3 live-PG E2E:
      real PgEventStore + PG slot_lock, schedule→conflict→
      reschedule→reclaim chain, 8-thread single-winner slot claim,
      due-scan → DISPATCHED with fresh-engine restart parity);
      battery 576/576 zero-skip; ladder 46/46; AST audit clean
      (zero network imports, zero publishing-module imports in
      scheduling modules — the D-095 boundary import-verified, zero
      decision verbs, zero os.environ); secret scan clean;
      diff-check PASS.
      Suite-found defects fixed in-batch: unreachable
      SCHEDULED→RESCHEDULED edge (key-guard ordering), superseded
      slots blocking re-claim + reschedule recording despite slot
      conflict (active-flag redesign + claims-new-first),
      reschedule event-id collision on retries (attempt-unique ids
      + IntegrityError never swallowed), and two invalid test
      premises (bucket flooring 09:20→09:15; fixed platforms on the
      shared live ledger — run-scoped platforms + delta assertions).
      Standing owner gate: no platform endpoints or credentials
      (D-045) — none exist, none requested; Phase 15 passing does
      NOT prove live platform compatibility.
- [x] Phase 14 — Notification System & User Alerts — **CLOSED at
      foundation level (2026-09-17), D-089–D-092 all owner-approved**:
      D-089 contract (`local/canonical/notification_contracts.py`:
      universal NotificationEvent — recipient, channel
      IN_APP/EMAIL/SMS/WEBHOOK, priority LOW..CRITICAL, versioned
      template registry with declared required variables + per-channel
      requirements, SHA-256 dedup over (recipient, channel, template,
      logical event_key) so reformatted retries collapse while
      distinct alerts differ; strict LOCAL Class-B validation before
      anything is queued — 15 rejection classes tested; quiet-hours
      and frequency caps as pure functions of the event's own
      timestamp + the durable ledger, CRITICAL bypass, no wall clock);
      D-090 vault + engine (`notification_engine.py` +
      `notifications.delivery_lock` schema: PK-as-lock exactly-once-
      per-channel claims — losers record duplicate_blocked and never
      dispatch; PG + JSON-parity backends; independent per-channel
      fan-out; durable status view rebuilt from store data only);
      D-091 outbox worker (`notification_worker.py` +
      `notifications.dead_letter` schema: drain from the durable
      queue view, exponential backoff = f(attempt_no) — 2/4/8/16/32/60
      cap, deterministic, no clock; transient retries return to
      QUEUED with every outcome advancing the lock row's attempt_no
      (restart-safe ladder); attempts-exhausted and Class-B go to the
      DLQ; rate-limit waits honored without consuming retry budget;
      no-adapter-bound and adapter-exception carriers recorded, never
      silent; reconciliation from durable data only);
      D-092 audit (every attempt/receipt/failure a D-027 event with
      redacted strings; status lifecycle PENDING → QUEUED →
      DISPATCHED → DELIVERED | FAILED | POLICY_DEFERRED |
      DUPLICATE_BLOCKED with terminal stickiness — late transient
      receipts never demote DELIVERED/FAILED).
      Phase 14 suite 26/26 zero-skip (22 offline + 4 live-PG E2E:
      real PgEventStore + PG delivery_lock + PG dead_letter,
      independent fan-out + delivery, same-key duplicate-block,
      retry ladder → DLQ → restart parity, Class-B DLQ row = HITL
      review material); battery 552/552 zero-skip; ladder 46/46;
      AST audit clean (zero network imports in canonical modules,
      zero decision verbs, zero os.environ — only the test-only
      stack guard and a docstring hit); secret scan clean;
      diff-check PASS.
      Suite-found defects fixed in-batch: PG DLQ read-shape bug
      (items() demanded 7 segments for 6-field rows — DLQ reads came
      back empty while admits accumulated), retry-ladder stall
      (transient outcomes parked at DISPATCHED, attempt counter
      never advanced), terminal-stickiness hole (late transient
      receipt demoted DELIVERED/FAILED), missing SMS-capable
      template (added order.shipped.v1), register row 30 repair
      (initial str_replace overwrote row 29's prefix — restored
      byte-identical from git, then inserted properly).
      Standing owner gate: no EMAIL/SMS/WEBHOOK endpoints or
      provider credentials (D-045) — none exist, none requested;
      nothing ever leaves the local stack; Phase 14 passing does
      NOT prove live provider compatibility.
- [x] Phase 13 — Analytics, Reporting & Metrics Engine — **CLOSED at
      foundation level (2026-09-17), D-085–D-088 all owner-approved**:
      D-085 canonical analytics model (`local/canonical/analytics_contracts.py`:
      metric vocabulary `publication_published` / `publication_failed` /
      `order_placed` / `order_completed` / `order_cancelled` /
      `revenue_minor`, deterministic hourly/daily/monthly windowing
      from each event's own `occurred_at` — no wall-clock; rollup math
      count-vs-sum per kind; merge = raw accumulator, finalize = the
      single serialization edge); D-086 projection engine
      (`analytics_engine.py` + `analytics` schema: ingest_seq cursor
      with exactly-once consumption, atomic advance of cursor +
      per-grain snapshots + metric_rollup cells in ONE statement,
      JSON parity store, deterministic rebuild);
      D-087 CampaignCorrelator (`analytics_worker.py`: publication ⟕
      order join on source campaign id within an hours-after-
      publication window, unattributed orders preserved — read-model
      join, zero hard cross-domain dependency); D-088 exporter +
      audit vault (JSON/CSV projections, SHA-256 window_hash
      idempotent generation — same inputs ⇒ same hash ⇒
      idempotent_hit, PgReportVault PK-as-hash on
      `analytics.report_audit` + JSON parity, audit trail of every
      request).
      Phase 13 suite 28/28 zero-skip (24 offline + 4 live-PG E2E:
      real PgEventStore → _PgCursorStore → PgReportVault, cursor
      advance + exactly-once, revenue delta attribution, rebuild
      byte-determinism over the full live history, fresh-engine
      cursor parity); battery 526/526 zero-skip; ladder 46/46;
      AST audit clean (zero network imports, zero platform/price/
      publication module refs — `publication_*` is the D-085 metric
      vocabulary, zero decision verbs, zero os.environ in canonical
      modules); secret scan clean; diff-check PASS.
      Suite-found defects fixed in-batch: PG snapshot shape bug
      (whole 3-grain dict written into every per-grain row ⇒ live
      incremental passes silently wiped rollups — live-only, JSON
      store unaffected; now per-grain rows + stale rows cleared +
      full live rebuild verified), CQRS write-orphan
      (`analytics.metric_rollup` written by nobody — now upserted
      inside the atomic advance), merge_rollups double-finalize +
      lost last_seq, PgReportVault missing `import sys`, and two
      live tests with invalid shared-store premises (rewritten to
      rebuild↔rebuild determinism and per-run revenue delta).
      Standing owner gate: live store credentials (D-045) — none
      exist, none requested; analytics never leaves the local stack.
- [x] Phase 11 — Cross-Platform Orchestration & Publication Fan-Out —
      **CLOSED at foundation level (2026-09-16), D-077–D-080 all
      owner-approved**:
      D-077 fan-out contract (`local/canonical/orchestration_contracts.py`:
      universal dispatch payload + strict local validation — job_id
      regex, sha-256 media hash, aspect-ratio whitelist — Class-B
      before any dispatch; destination matrix `KNOWN_TARGETS →
      transform_for_{instagram,telegram}` delegating final authority
      to the D-069/D-073 validators; deterministic truncation with
      recorded warnings; independent fan-out — no cross-target
      rollback anywhere); D-078 lifecycle + partial success
      (`orchestration_engine.py`: ROUTED → DISPATCHING →
      SUCCESS | PARTIAL_SUCCESS | FAILED, deterministic aggregation
      from DURABLE per-target outcomes — duplicate_publish_blocked
      counts as served, cancelled counts terminal; per-target receipt
      events + sequenced aggregate events on the D-027 store);
      D-079 coordinated schedule + anti-race (release_plan base +
      per-target stagger arithmetic, no wall-clock reads;
      `orchestration.fanout_lock` PG PK-as-lock — live-migrated + in
      schema.sql — proven single-winner under 10 threads, losers get
      already_claimed); D-080 resiliency (`orchestration_worker.py`:
      reconciliation scan from durable data only — repairs missing
      aggregates, re-dispatches ONLY failing targets, published
      targets never re-triggered; HITL cancel never reverts published
      platforms, rejected/unstarted targets abortable).
      Phase 11 suite 50/50 (incl. live-PG E2E through the REAL
      Phase 9/10 publishers + vaults, thread anti-race proof,
      restart-safety reconstruction); battery 461/461 zero-skip;
      ladder 46/46; AST audit clean (zero network imports, zero
      Woo/price/publication refs, zero decision verbs, zero
      os.environ access); secret scan clean; diff-check PASS.
      Suite-found defects fixed in-batch: lowercase-stage vs
      uppercase-vocabulary reconstruction bug (restart state wrongly
      DISPATCHING/None), aggregate event id collision vs D-027
      conflicting-duplicate (now sequenced per job, restart-safe),
      lost no-publisher-bound receipt (continue before persist),
      cancel semantics (terminal_reject targets are abortable).
      Standing owner gate: live platform credentials (D-045) — none
      exist, none requested.
      **Live pipeline hardening (2026-09-21)**: content-to-channel
      pipeline (`local/canonical/content_pipeline.py`) composes the
      shipped engines — AI generation (Phase 7/8 router) → HUMAN
      review gate (D-050: PROPOSED/IN_REVIEW/REJECTED proposals
      refused before any dispatch; missing lifecycle fails closed) →
      product staging (Phase 4 SyncEngine, RED-tier proposal-gated,
      defense in depth) → channel fan-out (D-077/D-078) → REAL D-070/
      D-074 outbox publishers (duplicate content across jobs blocked
      by terminal guards — no double posts; Class-C cooldown vs
      Class-E freeze+DLQ boundaries verified end-to-end); crash
      isolation per target; compensation = durable APPEND-ONLY
      COMPENSATED marker + deterministic per-target verdicts
      (COMPLETED / RETRY_SCHEDULED / REFUNDED) — no ledger mutation;
      drill `local/scripts/validate_orchestration_live.py`
      (offline 15/15 + opt-in read-only ORCH_LIVE_ENABLED probe,
      exit 2 gated); battery `test_phase11_orchestration_e2e.py`
      28/28 (incl. drill fail-closed regression proof).
- [x] Phase 10 — Telegram Platform Integration — **CLOSED at
      foundation level (2026-09-16), D-073–D-076 all owner-approved**:
      D-073 contracts (`local/canonical/telegram_contracts.py`:
      Text/Photo/Video/Document/MediaGroup schemas, strict local
      MarkdownV2/HTML parsing — escape_markdownv2/escape_html +
      validators, constraints: caption ≤ 1024, text ≤ 4096, album
      2..10 photo|video, file ≤ 50 MB, chat_id int|@channel,
      parse_mode ∈ {"", MarkdownV2, HTML}); D-074 vault + pacer
      (`telegram_publisher.py` + `telegram_adapter.py`:
      SHA-256 key over (chat_id, content_id, media_hash, text_hash,
      scheduled_slot), `telegram.publish_lock` PK-as-lock on live
      PostgreSQL, durable terminal guard, token-bucket pacer 30/s
      global + 1/s per-chat, reservations never drop); D-075 adapter
      (`telegram_adapter.py`: MockTelegramAdapter deterministic
      controls — 429+retry_after, blocked 403, chat-not-found 400,
      migrate-to-supergroup, timeout, 5xx — plus LiveTelegramAdapter
      with injectable transport behind TELEGRAM_LIVE_ENABLED + token
      gate; redact() strips bot<token> URL patterns and bare tokens
      from every error/DLQ/provenance string); D-076 outbox + DLQ
      (transactional outbox on the D-027 store, D-052-aligned
      classifier: A backoff / B terminal reject→DLQ / C
      retry_after-honoring cooldown / E queue freeze + HITL alert,
      D-026 provenance on every outcome).
      **Live wiring shipped 2026-09-21 (ingress contracts on the
      D-075 seam + egress completion):** `local/canonical/telegram_ingress.py` —
      webhook secret-token verification (constant-time compare over
      the exact raw header, fail-closed: unset `TELEGRAM_WEBHOOK_SECRET`
      ⇒ refuse; Telegram-documented charset/length validated on the
      effective secret regardless of source), strict update parsing
      (UTF-8 JSON, bounded, exact keys, Class-B on violation), and
      long-poll ingress contracts (monotonic `update_id` offset,
      dedup via the durable seen-set — same discipline as the D-070
      idempotency vault). Egress dispatcher wiring reuses the shipped
      D-074 vault/pacer + D-076 retry taxonomy — no new retry logic.
      Health/contract drill `local/scripts/validate_telegram_live.py`:
      offline synthetic round-trip (ingress verify/tamper/refuse,
      egress publish→duplicate-block→invalid-payload, redaction
      active) + opt-in live Bot API probe behind
      `TELEGRAM_LIVE_ENABLED=true` + token (exit 2 without — none
      exist). Suite 21/21 ×2; battery 982/982 ×2, zero skips.
      Standing owner gate: live Telegram Bot API credentials (D-045)
      — none exist, none requested.
      Phase 10 suite 51/51 (incl. 10-thread single-winner concurrency,
      live-PG E2E with restart safety, durable audit reconstruction);
      battery 411/411 zero-skip; ladder 46/46; AST audit clean (no
      Woo/price/publication path; env access only in the D-075 gate);
      secret scan clean; diff-check PASS. Suite-found defects fixed
      in-batch: unique blocked-dispatch event ids (concurrent loser
      collision), durable terminal guard before dispatch, pacer
      reservation only after vault claim. Standing owner gate: live
      Telegram Bot API credentials (D-045) — none exist, none
      requested.
- [x] Phase 9 — Instagram Integration — **CLOSED at foundation level
      (2026-09-16), D-069–D-072 all owner-approved**:
      D-069 contracts (`local/canonical/instagram_contracts.py`:
      PENDING → MEDIA_CREATE → CONTAINER_STATUS → MEDIA_PUBLISH →
      PUBLISHED state machine, FAILED terminal; local Class-B
      pre-dispatch validators — aspect ratio 1:1/4:5/16:9, caption
      ≤ 2,200 chars, ≤ 30 hashtags — invalid payloads rejected with
      ZERO network calls); D-070 idempotency vault
      (`instagram_publisher.py`: deterministic SHA-256 key over
      (content_id, media_hash, caption_hash, scheduled_slot),
      exclusive `instagram.publish_lock` PK lock on live PostgreSQL,
      absolute double-publish protection across restarts and
      concurrent dispatchers — 10-thread proof); D-071 adapter
      (`instagram_adapter.py`: MockInstagramAdapter zero-network +
      LiveInstagramAdapter with injectable transport,
      INSTAGRAM_LIVE_ENABLED + token construction gate, bounded
      container-status poller, redact() strips access tokens from
      every error/log/observability record); D-072 outbox + DLQ
      (transactional outbox on the D-027 store, classifier aligned
      with D-052: Class-A backoff retry / Class-B terminal reject /
      Class-C cooldown / Class-E queue freeze + HITL alert,
      dead-letter entries redacted + D-026 provenance-linked).
      Phase 9 suite 24/24 (incl. live-PG E2E, concurrency, restart
      safety); battery zero-skip; AST audit clean (no Woo/price/
      publication path; env access only in the D-071 gate).
      **M4 cross-batch fix:** PgEventStore pinned its constructor
      `source_system` and silently re-keyed every operation, ignoring
      the method-level argument — per-source isolation broke (rows
      landed under `notion`, `succeeded_references("instagram")`
      empty, event ids collided across sources). Fixed by threading
      the method-level `source_system` through all store operations
      (constructor value demoted to fallback); Phase 6/7 suites
      re-verified green (122 tests). Standing owner gate: live
      Instagram Graph API credentials (D-045) — none exist, none
      requested.
      **Live wiring shipped 2026-09-21 (classified graph layer on the
      D-071 adapter):** `local/canonical/instagram_live.py` —
      `classify_graph_error` maps documented Graph error bodies
      (rate codes 4/17/32/613 and `is_transient` → Class-C cooldown
      carrier; permission/OAuth codes 10/190/200/2500 → Class-E
      freeze carrier; unknown codes → Class-B terminal) onto the
      D-070 PUBLISHER's existing exception carriers, so live failures
      flow through the shipped cooldown/freeze/backoff/DLQ machinery
      with ZERO publisher changes (fail-closed: malformed bodies are
      Class-B, never silently retried); `GraphUsageTracker` records
      documented X-App-Usage / X-Business-Use-Case-Usage percentages
      with a deterministic ≥75% warn signal (no wall clock);
      `ClassifiedGraphAdapter` (D-071 subclass, same D-045 gate and
      redaction) pins GRAPH_API_VERSION v26.0 per the official
      changelog (reviewed 2026-09-21) and tracks usage on every
      dispatch. Health/contract drill
      `local/scripts/validate_instagram_live.py`: offline synthetic
      publishing-graph drill (gate matrix, local Class-B validators,
      mock two-step workflow, taxonomy matrix, usage tracker,
      redaction) + opt-in READ-ONLY business-fields probe behind the
      full gate (exit 2 without — none exist). Suite 42/42 ×2 (joint
      Woo+Instagram battery); battery 1055/1055 ×2, zero skips.
- [x] Phase 8 — AI Product Manager & Operational Observability
      — **COMPLETE (2026-09-16), D-065–D-068 all owner-approved**:
      **Multi-provider live wiring shipped 2026-09-21**
      (`local/canonical/ai_providers_multi.py`, on the D-062/D-066
      seam — nothing shipped was touched): `DeepSeekProvider`
      (OpenAI-schema-compatible HTTPS adapter, official docs reviewed
      2026-09-21) and `OllamaProvider` (LOCAL loopback daemon,
      air-gapped by construction; the model name is the enablement
      gate — no key exists, none requested, D-045) join OpenAI/
      Anthropic as drop-in `AiProvider` adapters;
      `ProviderChain` generalizes the D-066 fallback to N providers
      with a deterministic terminal mock (Class-A/C advance
      provider-by-provider, Class-B/D surface and are NEVER masked,
      every step emits a D-065 `stage=fallback` record);
      `ProviderCircuitBreaker` (call-count based, no wall clock)
      opens after K consecutive retry-class failures, skips the
      provider for a cooldown window, and closes on success;
      `classify_provider_error` maps wire responses onto the D-052
      taxonomy with the five named categories (Auth→C, RateLimit→A,
      ContextLength→D, ProviderOutage→A, SchemaViolation→B — D never
      falls back because shrinking the prompt is the fix);
      `redact_ai` strips `sk-…`/Bearer key shapes (D-124).
      Validation drill `local/scripts/validate_ai_engine_live.py`:
      offline synthetic drill (gate matrix, taxonomy matrix, chain
      fallthrough, breaker, D-063 hard refusal, redaction) + opt-in
      READ-ONLY probes (`models` listing / local `/api/tags`) behind
      the D-045 gates (exit 2 without — none exist). Suite 29/29 ×2;
      battery 1084/1084 ×2, zero skips; Phase 20 AST sweep clean.
      Standing owner gate: AI provider selection + credentials
      (register row 9, D-045) — none exist, none requested.
      D-065 unified observability (`local/canonical/`
      `ai_observability.py`, schema `ai.observe.v1`, correlation_id
      end-to-end, cost report by task/provider/day, D-045 redaction
      guard); D-066 live OpenAI/Anthropic adapters
      (`ai_providers_live.py`, injectable transport = zero network in
      tests, AI_LIVE_ENABLED + API-key construction gate, graceful
      fallback to MockAiProvider with observable D-065 record,
      BUDGET_EXCEEDED_HALT pre-dispatch quarantine); D-067 template
      registry (`ai_templates.py` + `local/templates/*/v1.0.0.json`,
      strict contract validation, monotonic semver, hash-pinned,
      drift fails loudly); D-068 HITL review inbox
      (`ai_hitl_service.py`: deterministic inbox, single + bulk
      approve/reject/edit, per-item independence, idempotent
      re-decisions, contract-validated human edits, D-065
      hitl_decision records). Phase 8 suite 42/42; battery 336/336
      zero-skip; AST audit clean (no Woo/price/publication path);
      E2E proven on live PostgreSQL. Standing owner gate: live AI
      credentials (D-045, register row 9) — none exist, none
      requested.
- [x] Phase 7 — AI Runtime (model routing, structured outputs,
      validation, cost control, provenance, logging, approval gates)
      — **CLOSED at foundation level (2026-09-16), M1–M4 complete**
      — **M1 done (2026-09-15)**: blueprint
      `docs/phases/phase-07-ai-runtime.md`; strict v1 output contracts
      + validator (`local/canonical/ai_contracts.py`, fixture-pinned);
      provider-neutral router + MockAiProvider + budget/rate
      guardrails + usage ledger (`local/canonical/ai_runtime.py`);
      D-050 boundary test-enforced (import-graph no-Red-path);
      **D-062/D-063/D-064 APPROVED (2026-09-15)**; no credentials
      exist or requested (D-045).
      **M2 done (2026-09-15)**: proposal lifecycle & HITL round-trip
      (`local/canonical/ai_proposal_lifecycle.py`) — PROPOSED →
      IN_REVIEW → ACCEPTED/REJECTED/MODIFIED_BY_HUMAN, every
      transition a D-027 event on the live PostgreSQL store,
      D-026 provenance per human decision + AI record advanced once
      at terminal decision, terminal decisions immutable (identical
      re-decision idempotent, changed re-decision refused),
      submit() refuses non-AiProposal envelopes, `|applied`
      bookkeeping excluded from lifecycle history, no-auto-advance
      API-shape tests.
      **M3 done (2026-09-15)**: concrete task implementations + batch
      execution (`local/canonical/ai_tasks.py`) — ContentIdeaTask /
      CaptionTask / DescriptionTask on the M1 contracts via the
      provider-neutral router (MockAiProvider, D-053); deterministic
      divergence detection vs approved vocabulary (D-029/D-031/D-032
      near-miss hashtags = Class B) and canonical records (unknown
      product_id, scope widening); dry-run mode (zero pipeline
      persistence; router metering stays ON so dry-runs cannot evade
      D-063); batch processing with hard-budget stop before dispatch;
      persist mode lands PROPOSED only via the M2 lifecycle (idempotent
      by deterministic tag; divergent output persists nothing).
      **M4 done (2026-09-16) — Phase 7 CLOSED at foundation level**:
      gate report `docs/reports/PHASE_7_GATE_REPORT.md`; M4 audit
      suite `local/tests/test_phase7_ai_runtime_m4.py` (23 tests:
      static AST path audit, dynamic conformance incl. conflicting
      re-delivery refused offline+live, cost-ledger audit, D-045
      provider-boundary audit, live-PG restart durability);
      hardening: AiProposal frozen (tamper-evident envelope); M4 audit
      also found + fixed a cross-cutting store defect (wall-clock
      received_at not a safe ordering key on VMs — monotonic
      ingest_seq/receive_seq ordering now, Phase 6 doc §7.1.6).
      Phase 7 total 100/100, battery 294/294 zero-skip.
      Standing owner gate: real **paid** AI provider selection + credentials
      (register row 9, D-045) — none exist, none requested; live
      provider compatibility NOT proven by Phase 7. **D-176 (2026-11-12)
      selects local Ollama as the development default; local implementation is
      COMPLETE and leaves this historical gate for paid providers intact.**
- [x] **D-176 — default local Ollama AI runtime (COMPLETE local/offline,
      2026-11-12).** Development uses a locally hosted Ollama model; no paid
      AI API or credential is required. The provider-neutral
      `AiProvider`/`ModelRouter` boundary is unchanged, so a paid provider
      remains a configuration-only later addition. `MockAiProvider` is the
      deterministic test/air-gapped fallback only. Evidence: D-176 verification
      block; 279 focused tests / 0 fail / 12 skips, 590 broader AI/fashion
      tests / 0 fail, conformance suite green, live-drill 15/15, and a real
      no-daemon call returned Class-A with the `ollama serve` message.
      - [x] Default routing policy targets loopback Ollama;
            `OLLAMA_MODEL` selects the model and
            `OLLAMA_BASE_URL=http://127.0.0.1:11434` is the default endpoint.
      - [x] The local path requires no paid API key; a non-loopback host is
            refused by the provider before construction completes.
      - [x] Missing daemon/model fails closed with a clear Class-A/B error;
            no paid or mock fallback exists in the default factory.
      - [x] D-129 conformance includes an injected-transport Ollama case; the
            paid adapters stay optional and owner-gated (D-045/D-066).
      - [x] `.env.example` documents the Ollama defaults and preserves
            `AI_LIVE_ENABLED=false` for paid providers; no credential added.
- [ ] Phase 7+ — Instagram, payment, shipping integrations

---

## Handoff — local demo admin login hardening (2026-11-16)

- **Code commits:** `b002903` — login form now submits with POST before
  hydration, with a focused rendered-fallback test; `9c44238` — the local-demo
  setup path accepts a short temporary password only through the explicit
  `--local-demo` flag, with a warning and a `NODE_ENV=production` refusal; the
  local runbook records that guarded path. Shared password verification was not
  weakened.
- **Checks passed:** focused login-form tests, lint and typecheck; the loopback
  demo `/healthz` returned 200 and a fresh incognito sign-in reached `/admin`.
- **Boundary:** the local demo remains loopback-only (`127.0.0.1`), and no
  credential, password hash, session secret, local env file or generated file was
  committed. No deployment, production activation, paid/live provider or
  credential work was performed.
- **Still open:** D-177 Phase 2A awaits owner visual review (no approval claimed);
  G-4 / decision 9 remains the owner's AI-provider decision.

---

## B7 — Local copy-preview pipeline (Steps 1–3) — **COMPLETE (local/offline), 2026-11-28**

> **Status:** IMPLEMENTED and VERIFIED locally/offline; **UNCOMMITTED** (nothing
> staged, committed or pushed). Appendix record: **D-178**.
>
> **Scope discipline:** B7 was not previously registered in this file; that gap
> was reported before the work and is recorded here after the fact. This entry is
> append-only and **does not reopen, re-scope or change any completed phase**
> (Phase 1–27, D-172 Phase 6, D-173 G0, LSE, MCS, SF-UI phases, D-176, D-177).

- [x] **B7 Step 1 — local dry-run copy-preview CLI.**
      `local/scripts/fashion_copy_preview.py` reads product-attribute briefs on
      stdin (single object, JSON array or NDJSON) and generates the three
      approved channels — Website/SEO (`seo_copy.v1`), Instagram
      (`caption_proposal.v1`) and Telegram (`telegram_announcement.v1`) — through
      `FashionCopywritingEngine` on the deterministic `MockAiProvider` with
      `MOCK_ROUTING_POLICY`, printing ONE JSON document. The process seals sockets
      (no network), imports no database/credential/shell path, writes nothing to
      disk, and exits 0 (ok), 1 (generation/contract failure, stderr description)
      or 2 (input/usage error). Verified with the focused suite
      `local/tests/test_phase4_fashion_copy.py` (**52/52 pass**) and against three
      briefs: `مانتو پاییزی`, `شلوار جین`, `پیراهن نخی`.
- [x] **B7 Step 2 — authenticated admin bridge.**
      `commerce/src/server/ai/copy-preview.ts` spawns that CLI with a **fixed
      absolute script path** and argv only (`shell: false`) under a minimal,
      secret-free environment; `copy-brief-session.ts` holds the current brief
      server-side for the verified operator; `server/actions/copy-preview.ts` is a
      **parameterless** `'use server'` action that re-checks `getAdminSession()`
      and reads the brief from the session, never from the request. Limits: 20 s
      timeout, 256 KiB stdout, 8 KiB stderr, SIGKILL on breach, then an
      independent re-check of the document (mock-only, `network: sealed`,
      `mode: dry-run`, `persisted: false`, exactly three contract-valid channels).
      No repository or database import exists in the bridge. Tests
      `commerce/src/server/ai/copy-preview.test.ts` (**13/13 pass**), including one
      run against the real CLI subprocess.
- [x] **B7 Step 3 — admin preview UI.**
      The product edit page renders `CopyPreviewPanel` (from
      `components/admin/product-edit-form.tsx`) **outside** its `<form>`: separate
      sections for Website/SEO, Instagram and Telegram; **11 copy buttons**, one
      per generated text field; exactly **one** «استفاده در فرم محصول» button, for
      `seo_copy.web_copy_fa` → the form's `descriptionRaw`, which writes React
      form state only on a direct click and focuses the raw textarea. Explicit
      Persian states for loading, success, timeout, missing brief, invalid output
      and unauthorized access; repeated clicks blocked while running (`disabled`,
      `aria-busy`, in-flight ref, reducer no-op). The panel contains no `<form>`
      and no submit control. Tests
      `commerce/src/components/admin/copy-preview-panel.test.ts` (**14/14 pass**):
      each channel's rendering, copy buttons, transfer into form state, no
      automatic update, no automatic save/submit, error states, repeat protection.
- [x] **Verification (2026-11-28).** Step 1 **52/52**; Step 2 **13/13**; Step 3
      **14/14**; `npm run test:build` exit 0; focused `eslint` exit 0 on every
      touched file. Browser flow verified end-to-end on a disposable loopback
      PostgreSQL + throwaway app copy (your `commerce-dev-*` stack untouched):
      3 sections, 11 copy buttons, 1 apply button, clipboard text exact, the form
      textarea filled **only after** the click, no save banner, and
      `md5(description_raw)` identical before and after.

**Restrictions recorded and preserved (no exception taken in any step):**

- Mock provider only.
- No external or paid AI.
- No production deployment.
- No automatic save or publish.
- No database persistence from preview.
- No payment or SMS changes.
- No Docker-to-host Ollama connection.
- The existing product form remains the source of truth.
- B7 does not reopen completed phases.

**Known limitations:**

- Mock drafts are canned (keyed by schema, not by brief) and therefore **not
  product-specific**.
- Brief session storage is **in-memory** per process with a **30-minute TTL**;
  after expiry or restart the action answers `NO_BRIEF` (never a guessed brief).
- **Only SEO body text** (`seo_copy.web_copy_fa`) maps to an existing product
  form field (`descriptionRaw`); meta description, Instagram caption/alt/hashtags
  and Telegram announcement/CTA/hashtags are copy-only.
- The bridge uses a **machine-specific absolute script path**
  (`/Users/sh/Documents/AI-Online-Business-Engine/local/scripts/fashion_copy_preview.py`);
  moving the repository requires editing that constant.
- The **existing unrelated typecheck error** in
  `commerce/src/app/admin/layout.tsx` (Next typed-route `LinkProps` for
  `/admin/assistant`) **remains unresolved**; B7 did not touch that file, and the
  B7 files themselves typecheck clean. `npm run typecheck` therefore still exits
  non-zero for that pre-existing reason.

**Next step:** no further B7 or local build step is authorized by this entry.
Production activation stays owner-gated (D-045/D-139); the roadmap's next open
items are B2/B4/B6 and remain owner-gated.

## P4.1 — Instagram copy-quality hardening (template v1.1.0 + hygiene guard) — **COMPLETE (local/offline), 2026-11-28**

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Appendix record: **D-179**.
>
> **Scope discipline:** append-only (`PROJECT_RULES.md` §2.1). This entry does not
> reopen, re-scope or change any completed phase, and **B7 remains complete,
> unchanged and mock-only** (D-178): the B7 CLI, its bridge, its session store and
> its admin preview UI were not modified, and its isolation contract
> (`mock` provider, sealed network, `dry-run`, `persisted:false`) is unchanged.

- [x] **New immutable template `local/templates/fashion_instagram_caption/v1.1.0.json`.**
      A NEW version rather than an edit (D-067: a shipped version is immutable;
      `TemplateRegistry.get()` deterministically selects the highest shipped
      semver, so no activation code changed). `v1.0.0` is still shipped and
      byte-identical. The prompt keeps the tone contract
      (`کد لحن: {tone} — {tone_label}`, `راهنمای لحن: {tone_guidance}`) and adds:
      Persian-only output (no Latin/Cyrillic), no HTML/markdown, at most two
      lines, facts restricted to title/fabric/season/seller notes, a required
      closing CTA, approved-vocabulary hashtags only, and an empty `media_ref`
      (no `None`/`IMAGE` placeholders). `response_contract` is byte-equal to
      `caption_proposal.v1` — **no contract, schema or routing change**.
- [x] **Caption hygiene guard in `local/canonical/fashion_copy.py`.**
      `caption_text_problems()` + `check_caption_hygiene()` are deterministic,
      offline, and **Class B (divergence), never repair** (D-052): Latin/foreign
      script (Cyrillic, Devanagari, CJK), HTML/markup, a missing call to action,
      an invented colour (approved vocabulary **or** a `رنگ X` claim absent from
      the brief), an invented numeric size, and a placeholder `media_ref`.
      Wired into `FashionInstagramCaptionTask._check_divergence` **only** — the
      Telegram and SEO channels keep their own guards unchanged.
- [x] **Local evaluation model `qwen2.5:7b` selected through `OLLAMA_MODEL`.**
      The model is chosen at the loopback factory
      (`resolve_ollama_settings` → `build_default_ai_router`), so switching it
      needed **no code change**; `OLLAMA_BASE_URL` stayed
      `http://127.0.0.1:11434` (non-loopback hosts are refused). The repository
      hard-codes no model name: `llama3.2` (baseline) and `qwen2.5:7b` (stronger
      comparison) were both run in dry-run mode through the same engine path.
      Dry-run only — no persistence, no external or paid AI, zero cost.
- [x] **Verification (2026-11-28).** `local/tests/test_ai_guard_v1_1_0.py`
      **22/22**; `local/tests/test_phase4_fashion_copy.py` **52/52**;
      `local/tests/test_ai_bridge.py` **16/16**; adjacent suites
      `test_phase4_fashion_trends` 52/52, `test_phase5_social_bundler` 85/85,
      `test_phase4_provider_gate` 58/58, `test_phase24_portability` 28/28,
      `test_phase7_ai_runtime_m2` 25/25, `m3` 20/20,
      `test_fashion_template_renderer` 17/17; commerce
      `copy-preview.test.ts` **13/13** (`npm run test:build` exit 0); the B7 CLI
      `local/scripts/fashion_copy_preview.py` still exits 0 with
      `provider=mock`, `network=sealed`, `persisted:false`.

**Known limitations (stated, not implied done):**

- CTA and hygiene are **hard divergences**: with the current local models the
  acceptance rate is expected to be near zero until the model obeys v1.1.0
  (the 10-brief evaluation produced 0/10 captions with a CTA). Fail-closed is
  the intended behaviour, not a regression.
- A colour asserted **without** the word «رنگ» and outside the approved
  vocabulary (e.g. «پیراهن سرخ») is not detected;
  `test_colour_without_the_word_rang_is_the_known_gap` pins that gap.
- No live-model or provider selection is made or implied: register row 9
  (AI provider) and G-4 remain **OPEN**; the local model name is environment
  configuration, not an approved provider choice.
- No merchant-panel or storefront caller of the hardened path; publishing stays
  Phase 5 and owner-gated (D-045/D-139).

**Next step:** no further Phase 4 §4.1 step is authorized by this entry; B2/B4/B6
remain owner-gated, and production activation stays the owner's act.

## B7 — commit record (2026-11-28)

> **Append-only status note** (`PROJECT_RULES.md` §2.1). The B7 entry above and
> D-178 stay exactly as written; their **"UNCOMMITTED"** line records the state at
> the time they were authored and is superseded here as a *state* note only.

- [x] **B7 Steps 1–3 committed** as **`b6de86d`** — `feat(commerce): add the B7
      local copy-preview pipeline` (10 files): the CLI
      `local/scripts/fashion_copy_preview.py`, the authenticated bridge
      (`copy-preview.ts`, `copy-brief-session.ts`, `actions/copy-preview.ts`),
      the preview model/panel plus its test, the product-edit-page wiring and the
      bridge test. Nothing was amended, reset or rebased; D-178's scope,
      restrictions and known limitations are unchanged and still binding
      (mock provider only, no external/paid AI, no auto-save or publish, no DB
      persistence from preview, product form is the source of truth).
- [x] **Local stack launcher fixed and committed** as **`d595e9c`** —
      `fix(local): resolve the repo root and compose project correctly`.
      `local/scripts/local_env.py` resolved `ROOT` one directory short
      (`local/local/infra/docker-compose.yml`) and targeted compose project
      `engine-local` while the running stack belongs to `infra`. Verified on this
      machine against the live container label and the declared volume set; no
      container was recreated and no volume was deleted.
- [x] **Verification for those commits.** Local `test_phase4_fashion_copy`
      52/52 + `test_ai_bridge` 16/16 (68/68 together); CLI smoke over three
      briefs exits 0 with `provider=mock`, `network=sealed`, `persisted:false`;
      commerce `npm test` **635/635** including the copy-preview bridge, panel and
      transfer suites. The six failures in the full `local` discovery run
      (ai_bridge root-discovery import, two security-sweep findings in the
      committed `test_ai_bridge.py`, the pinned D-168 chain digest, the live-PG
      analytics cursor, and the Docker-image pull in the dokploy runtime drill)
      reproduce identically on untouched `HEAD` `94072f9` and are **not** caused
      by these commits.

**Deliberately left uncommitted (not part of any completed, authorized unit):**

- `local/canonical/fashion_template_renderer.py` + `local/tests/test_fashion_template_renderer.py`
  — a deterministic non-AI renderer with its own 17 passing tests, but **no
  caller anywhere** and no decision entry, so it is neither wired nor scoped:
  committing it would add an unreferenced code path.
- `local/scripts/prototype_narrow_ai_preview.py` — a bounded, write-nothing
  diagnostic prototype used for the copy-quality evaluation; it is a throwaway
  experiment, not a supported entry point.

**Next step:** no further B7 or local build step is authorized by this note;
B2/B4/B6 remain owner-gated and production activation stays the owner's act.

---

## B7 — acceptance walkthrough record (2026-11-29)

> **Append-only state note** (`PROJECT_RULES.md` §2.1). The B7 entry above and its
> 2026-11-28 commit record stay exactly as written; this records later verified
> behavior and one environment limitation as *state*, and authorizes no new work.

- [x] **Criteria 1–7 verified (2026-11-29).** All seven acceptance criteria
      passed — 1, 2 and 4–7 in a browser, criterion 3 by an anonymous HTTP action
      POST — against a local demo fixture served by a **temporary
      host-run `next dev` bound to `127.0.0.1`** (port 13002) and backed by the
      local demo database on `127.0.0.1:55433`: the edit page rendered for an
      existing product; the panel showed **3 channel sections, 11 copy buttons and
      one** «استفاده در فرم محصول»; the preview reported `mock-1`,
      `mock-only`, `sealed`, `not-connected`, `writes: none`, `mode: dry-run`;
      an anonymous POST carrying the real `Next-Action` id of
      `generateCopyPreviewAction` answered **307** to `/admin/login` with no
      preview payload; and `md5(description_raw)` was **identical** before and
      after both the preview and the apply click.
- [x] **Explicit apply only.** The raw-description textarea kept its seeded text
      (75 characters) through the preview and changed to the generated SEO body
      (142 characters) **only after** the operator clicked «استفاده در فرم
      محصول»; the button then read «در فرم قرار گرفت». Nothing was saved,
      published or dispatched, and the product form stayed the source of truth.
- [x] **Container limitation recorded (not fixed).** Served from
      **`commerce-dev-web`** on `127.0.0.1:13001`, the same panel answers
      `PREVIEW_UNAVAILABLE` («پل محلی در دسترس نیست») with the documented error
      state and no write: that service runs `node:20-alpine` **without
      `python3`**, while the bridge spawns `python3` on a fixed absolute script
      path, so the spawn fails `ENOENT` and the bridge fails closed. The container
      was not repaired here (no package mirror reachable from it, image registry
      refused with 403, no local Python image), so **no compose, image or code
      change was made or claimed**.
- [x] **Local fixture loading.** The demo database was populated in place with the
      committed, insert-only `commerce/scripts/seed-catalog.sql` (3 categories / 3
      products / 15 variants); `npm run db:seed` refuses that database by design
      (harness-only target guard). Method recorded in
      `docs/runbooks/local-commerce-demo.md` §7. No schema, migration, product
      edit or other record changed.
- [ ] **Open (owner-gated).** B7 preview inside `commerce-dev-web` requires
      `python3` in an image built with registry/network access; until then the
      container path is expected to answer `PREVIEW_UNAVAILABLE`.

**Next step:** no B7 code, compose, image or provider change is authorized by this
note; B2/B4/B6 remain owner-gated and production activation stays the owner's act.

**Update (2026-11-29, same day) — the container limitation above is resolved.**
`commerce-dev-web` now runs a **locally built** `commerce-dev-web:node20-python3`
image (`node:20-alpine` + a vendored musl/aarch64 CPython 3.13.18, built offline)
with the repository's `local/` tree mounted read-only at the bridge's fixed
absolute path. Inside the container `python3 -V` answers (3.13.18), the bridge CLI
returns `mode: dry-run` / `persisted: false` / `provider: mock`, and the
authenticated panel on `127.0.0.1:13001` returns a **valid preview** (`ready`,
3 channels, 11 copy buttons, 1 apply button, `mock-1` · `mock-only` · `sealed` ·
`not-connected` · `writes: none`) instead of `PREVIEW_UNAVAILABLE`, with
`md5(description_raw)` unchanged and the apply click still writing form state
only. Rebuild recipe: `docs/runbooks/local-commerce-demo.md` §7.3. The image tag
is local-only and no production configuration changed; D-181's limitation text
stays as written (append-only) — its condition ("until an image carries
`python3`") is now satisfied.

**Portability update (2026-11-29, same day).** The bridge's machine-specific
script path is no longer part of the dev setup: `commerce-web` mounts `../local`
read-only at the stable path `/opt/b7/local` and sets
`COMMERCE_COPY_PREVIEW_SCRIPT=/opt/b7/local/scripts/fashion_copy_preview.py`.
`resolveCopyPreviewScriptPath()` accepts **only** an absolute path ending in
`fashion_copy_preview.py` (no relative path, no other file name, no suffixed
value) and otherwise falls back to the checkout default, so a host-run dev server
keeps working while the container stops depending on where the repository lives.
Spawn semantics are unchanged: argv only, `shell: false`, minimal secret-free
environment, same timeout/output caps, same mock/sealed/dry-run re-validation.
Verified: `npm run test:build` exit 0 with the bridge suite **16/16** (3 new path
cases), focused `eslint` exit 0, the image rebuilt from runbook §7.3, and a single
`commerce-web` recreate restored `state: ready` (3 channels, 11 copy buttons,
1 apply button, `mock-1` · `mock-only` · `sealed` · `not-connected` · `none`) with
`md5(description_raw)` unchanged and the apply click still writing form state
only. D-178's note that moving the repository requires editing the constant now
applies to the host-run default only.

## B7 — finalization: Arm A deterministic renderer, local LLMs dropped (2026-12-05)

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Decision record: **D-182**
> (append-only; supersedes nothing, narrows B7's engine choice).
>
> This entry does not reopen completed phases and does not change D-176 for
> non-B7 AI tasks. Production activation remains owner-gated (D-045/D-139).

- [x] **Drop local LLMs for B7.** `partai/dorna-llama3:8b-instruct-q4_0` was
      removed from the local Ollama store with `ollama rm` (temporary loopback
      daemon started for the removal only, then stopped). Verified: the tag is
      absent from `ollama list`, no manifest references `dorna` remain, the
      4,661,211,712-byte model layer and the tag's other layers are gone.
      Available disk rose **18,424,652 KiB → 22,976,604 KiB** (+4,551,952 KiB
      ≈ **4.34 GiB**). No other model was deleted (`qwen2.5:7b`,
      `llama3.2:latest` and the unrelated HF GGUF remain).
- [x] **Finalize Arm A.** The deterministic template renderer
      (`local/canonical/fashion_template_renderer.py`) is the permanent
      production copy engine for merchant preview. No model, Ollama daemon,
      provider selection or environment variable participates in the B7 path.
- [x] **Verify the wiring end to end (renderer-only, fail-closed).**
      `local/scripts/fashion_copy_preview.py` renders the three channels from
      the brief's verified fields and validates each against its registered
      contract (`seo_copy.v1`, `caption_proposal.v1`,
      `telegram_announcement.v1`), the shared vocabulary guard and the Telegram
      cap; any failure exits 1 with no drafts. Two runs over the same brief were
      **byte-identical** (SHA-256 `185807a6b877b829fcf0f35e2b2cb2c4c343245ee59b07d5cbc989f2363f692f`),
      `mode: dry-run`, `persisted: false`, `provider: mock`,
      `routing_policy: mock-only`, `network: sealed`, `database: not-connected`.
      `commerce/src/server/ai/copy-preview.ts` still spawns only that fixed
      script with argv and `shell: false`, under the same timeout/output caps,
      and independently rejects a non-mock provider, a missing channel, a
      falsified `schema_valid`, a persisted run or an over-cap Telegram draft.
      The Server Action remains parameterless and re-checks
      `getAdminSession()`; the panel only calls that action.
- [x] **Clean up benchmark scratch.** `/tmp/b7-copy-benchmark` (arm manifests,
      logs, blind bundle/key, probe, RESULTS) and the temporary removal-daemon
      log were deleted. The reproducible benchmark harness, fixture and tests
      are retained in-repo and committed as evidence for D-182.
- [x] **Tests.** `local/tests/test_fashion_template_renderer.py` **32/32** and
      `local/tests/test_copy_quality_benchmark.py` **32/32** pass
      (`PYTHONPATH=local python3 -m unittest ...`, 64 tests together).
      `commerce` bridge suite compiles with `npm run test:build` exit 0.

**Restrictions preserved:** renderer/mock only · no local or external LLM in B7 ·
no automatic save or publish · no database persistence from preview · no
payment/SMS change · no Docker-to-host Ollama connection · product form remains
the source of truth · B7 does not reopen completed phases.

## B7 — copy variety batch (stable-hash banks + tone-aware SEO) — 2026-12-05

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Decision record: **D-183**
> (append-only; engine choice and restrictions from D-182 unchanged).
> **Blocked:** optional colour/fit propagation — no verified product-level fact
> exists; see D-183 and the note below.

- [x] **Deterministic variant banks.** `fashion_template_renderer.py` now holds
      three Instagram hooks, bodies and CTAs per tone, three Telegram leads and
      CTAs per tone, and graduated SEO meta frames plus tone-specific web leads.
      Selection is `sha256(title|fabric|season|color|fit|tone|channel|slot)` —
      no randomness or clock, so one brief is byte-identical on replay.
- [x] **SEO responds to tone** through the web-copy lead and tone-specific meta
      frames; all contract lengths (meta 50–160, web body 40–3000) still hold.
- [x] **Claim hygiene.** New and touched copy keeps every CTA to a destination
      the preview already supports (product page, DM, channel ID). Removed the
      touched frames' «مشاورهٔ سایز» service claim and «رنگ‌های موجود»
      availability claim; no link, price, discount, delivery, availability or
      service was added.
- [x] **Tests.** `test_fashion_template_renderer` **36/36** (4 new tests:
      representative-product variety, deterministic replay, tone-aware SEO,
      per-entry fact-safety and CTA destinations); `test_copy_quality_benchmark`
      **32/32**; commerce `npm run test:build` exit 0 with `copy-preview.test.ts`
      **16/16** and `copy-preview-panel.test.ts` **14/14**.
- [x] **Replay check.** A 3-brief, 3-tone CLI document produced identical
      SHA-256 output twice (`5246a1a8…`), `mode: dry-run`, `persisted: false`,
      meta descriptions 147–148 chars.

**Blocked — optional colour/fit.** The `products` row has no colour or fit
column. Colour and size live only in the multi-row `product_variants` matrix
(`color_name`, `size`), which `getProductForEdit` does not load; there is no fit
field at all. Carrying either field would need a new multi-row fact source or a
migration, so it was **not** implemented. `ProductFacts.color`/`fit` and their
existing when-supplied/when-absent guards are unchanged, and the CLI still
rejects `color`/`fit` as unknown brief fields (exit 2).

**Unchanged:** three channels only (no SMS) · three tones · no category/occasion
fields · raw `notes` never rendered · bridge, action, panel, session store,
contracts and safety boundaries untouched · no commit, push or deployment.

## B7 — second copy-quality batch (editorial, SEO metas, intent CTAs) — 2026-12-05

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Decision record: **D-184**
> (append-only; D-182/D-183 restrictions unchanged). No stage/commit/push.

- [x] **Editorial review of every Instagram/Telegram entry.** Removed
      «ساده بمان», «پارچه را امتحان کن», «کار را تمام کن», «… رسید»,
      «راحت و بی‌دردسر», «آمادهٔ ست شدن» and the readiness-flavoured Telegram
      lead; wording is now factual styling/fact statements only.
- [x] **CTA variants by intent.** Details, order and general product question
      per tone, using only Instagram DM and the Telegram channel ID; no URL,
      sizing/colour consultation or unsupported service.
- [x] **Reachable tone-aware SEO meta bank.** Composed from a tone opener +
      shared workflow closer with a graduated empty-opener frame for long
      titles; over-length frames are dropped (never cut) and every emitted
      candidate is 50–160. Matrix check: 3–8 eligible 140–160 frames per tone,
      3 distinct selected metas per title across tones.
- [x] **Tests.** `test_fashion_template_renderer` **38/38** (new: full bank
      claim/character/contract audit incl. SEO frames; fixed 20-title corpus
      proving every IG/TG variant reachable; SEO short/medium/long eligibility
      and tone variation); `test_copy_quality_benchmark` **32/32**; commerce
      build exit 0, bridge **16/16**, panel **14/14**.
- [x] **Determinism preserved.** Stable-hash selection unchanged; CLI replay
      byte-identical; sample metas 143–157 chars.

**Unchanged:** three channels, three tones, contracts, hard caps, fail-closed
behaviour, CLI/bridge/action/panel/session, no colour/fit/variants/hashtags/
SMS/category/notes/persistence change.

## B7 — SEO order CTA accuracy (product page, not messaging) — 2026-12-05

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Decision record: **D-185**.
> No stage/commit/push/deploy.

- [x] **SEO meta closers.** Ordering frames now say «… سفارش را از همان‌جا ثبت
      کنید» with «صفحهٔ محصول»; the details intent still points there. No SEO
      frame contains «پیام» and no new payment/delivery/pricing/availability
      claim was introduced.
- [x] **Web copy.** `seo_copy.web_copy_fa` orders through the product page:
      «… و سفارش را از همان صفحه ثبت کنید».
- [x] **Tests.** No-SEO-message and product-page-order assertions added to the
      bank audit; selected meta must be a member of its candidate set. Matrix:
      short/medium/long keep 140–160 metas, 3 distinct tone metas, and 3–8
      eligible frames per tone; titles 2–40 with long fabric/season keep ≥3
      eligible frames. `test_fashion_template_renderer` **38/38**;
      `test_copy_quality_benchmark` **32/32**; commerce build exit 0, bridge
      **16/16**, panel **14/14**.
- [x] **Fallback retained.** Titles that cannot fit 140–160 still use the
      documented 50–160 clipped fallback.

**Unchanged:** three channels/tones, contracts, Instagram/Telegram CTAs,
colour/fit, hashtags, SMS, category, raw notes, persistence, deployment.

## B7 — contract-valid SEO fallback for extreme valid briefs — 2026-12-05

> **Status:** IMPLEMENTED and VERIFIED locally/offline after the B7 quality
> review. Decision record: **D-186**. No stage/commit/push/deploy.

- [x] **Defect.** A brief at the declared maxima (`title` 200, `fabric_type` 60,
      `season` 40) failed closed: every SEO frame, including the clipped-title
      fallback, exceeded 160 characters.
- [x] **Fix.** Added an SEO fallback ladder used only when no candidate is
      50–160: clipped title, then omit colour/season instead of inventing or
      cutting facts. Ordinary candidate sets and byte-identical output unchanged.
- [x] **Regression coverage.** `test_seo_meta_description_stays_in_contract_for
      _extreme_titles` now covers max title alone, max title + fabric + season,
      and short title + max fabric + season; asserts 50–160, product-page
      pointer and no «پیام».
- [x] **Tests.** `test_fashion_template_renderer` **38/38**; benchmark
      **32/32**; commerce build exit 0, bridge **16/16**, panel **14/14**; CLI
      replay byte-identical.
- [x] **Runtime.** Three-channel pack median **0.4228 ms** vs **0.4236 ms** at
      HEAD (same host, 9 rounds × 200 warm iterations) — no measurable
      regression; difference is within noise, no baseline claim beyond this.

**Remaining limitation (separate, not fixed):** a 60-character `fabric_type`
is still refused by the pre-existing 60-character hashtag cap.

**Unchanged:** three channels/tones, contracts, SEO CTAs, colour/fit, SMS,
category, notes, persistence, deployment.

## B7 — max-length fabric no longer fails in the hashtag stage — 2026-12-05

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Decision: **D-187**.
> Resolves the limitation recorded in D-186. No stage/commit/push/deploy.

- [x] **Defect.** `fabric_type` 60 (declared valid) produced a 61-character tag
      and failed closed in IG/TG before the SEO fallback; CLI exited 1 with no
      stdout.
- [x] **Fix.** `_bounded_tags` omits only over-long tag tokens (never truncates
      a fact) and keeps the remaining tags; the SEO fallback keeps the first,
      most informative fitting frame.
- [x] **Coverage.** New three-channel regression at 60-char fabric + 40-char
      season; existing extreme-SEO test retained.
- [x] **Tests.** renderer **39/39**; benchmark **32/32**; commerce build exit 0,
      bridge **16/16**, panel **14/14**; normal 18-case corpus byte-identical to
      HEAD; CLI boundary exit 0, replay byte-identical.

**Remaining:** no known B7 boundary refusal. Truly invalid input still fails
closed; colour/fit, SMS, integrations, deployment unchanged.

## B7 — taxonomy-aware template matrix (formal / casual / seasonal) — 2026-12-09

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Decision: **D-188**.
> No stage/commit/push/deploy.

- [x] **Defect.** One neutral bank gave an evening dress everyday styling
      («برای ست‌های روزمره»), repeated a fabric already in the title, and
      claimed a size guide in `seo_keywords`.
- [x] **Fix.** Deterministic whole-token garment matcher (formal > seasonal >
      casual > neutral) plus category × tone override banks for hooks, bodies,
      Telegram leads, SEO web leads and meta openers. Fabric-naming sentences
      are filtered when the title already names the fabric; `{fabric_part}`
      keeps the sentence grammatical. «راهنمای سایز» removed from intent
      keywords with no replacement service claim.
- [x] **Coverage.** `CategoryMatrixTests` in the renderer suite and
      `CategoryCopyQualityTests` in the benchmark suite: inference, formal
      zero-casual wording, casual/seasonal framing, redundancy, meta 50–160,
      tone divergence, all fixture briefs free of the size-guide keyword.
- [x] **Tests.** renderer **50/50**; benchmark **38/38**; commerce build exit 0,
      bridge **16/16**, panel **14/14**.
- [x] **Unchanged.** CLI schema, env vars, input fields, contracts, three
      channels/tones, colour/fit handling, hashtag guard, SMS, persistence,
      deployment. `ARCHITECTURE.md` untouched.

**Known limitation:** keyword-based classification; unknown garment words get
neutral framing.

## B7 — five tones in the merchant panel + compound-season guard — 2026-12-09

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Decision: **D-189**.
> No stage/commit/push/deploy. D-182/D-188 restrictions unchanged.

- [x] **Expose the two new tones in the admin panel.** The renderer already had
      `promo` and `minimal`, but the panel offered only three. The product edit
      page now renders a «لحن نوشته» selector with exactly five options:
      لوکس، روزمره، مدروز، پیشنهاد ویژه، مینیمال (`COPY_PREVIEW_TONES` in
      `commerce/src/server/ai/copy-preview.ts`, rendered from
      `COPY_PREVIEW_TONE_OPTIONS` in `copy-preview-model.ts`).
- [x] **Tone-only server action.** `selectCopyPreviewToneAction(tone)` checks the
      session, accepts only an allowlisted tone, and changes only the tone of the
      session brief. `generateCopyPreviewAction` stays parameterless, so product
      facts still come from the server render, never from the browser. The action
      refuses `UNAUTHORIZED`, `INVALID_TONE` and `NO_BRIEF`.
- [x] **Compound-season allowance, limited to stated facts.** A season such as
      «بهار و تابستان» is published as one tag token, so the vocabulary guard now
      allows the raw fabric/season, their `_`-joined token form, and the derived
      `استایل_<season>` tag — and nothing else. Title and `notes` stay outside the
      allowance. Applied in the renderer's allow list and in
      `fashion_copy._merchant_terms` (the CLI/engine's second guard).
- [x] **Review defect fixed: stale preview under a new tone.** After a preview was
      ready, choosing another tone left the old tone's copy on screen. A
      `tone-changed` reducer action now clears the preview (a running request keeps
      its busy state); the merchant regenerates under the new selection.
- [x] **Apply boundary unchanged.** Still exactly one «استفاده در فرم محصول»
      button for `seo_copy.web_copy_fa` → the form's `descriptionRaw`; it writes
      React state only, and saving stays with the existing product form.

**Verification (2026-12-09).**

- Python: `PYTHONPATH=. python3 -m unittest tests.test_fashion_template_renderer
  tests.test_copy_quality_benchmark tests.test_phase4_fashion_copy
  tests.test_ai_bridge` → **168 tests, OK**.
- Commerce: `npm run typecheck` exit 0; `npm run test:build` exit 0; bridge +
  panel suites → **41 tests, 41 pass, 0 fail** (40 before the new reset test).
- Browser (real Chrome, existing demo stack, mock payment/SMS, no Ollama):
  **18/18 checks** at
  `http://127.0.0.1:13001/admin/products/d1f47085-976c-4227-b915-0250fa75d0ba/edit`
  — five-tone selector; promo and minimal each generated three sections (SEO,
  Instagram, Telegram) with no `PREVIEW_FAILED`; the visible caption changed with
  the tone; promo copy invented no discount, percent, price or code (a price is
  only announced in a message, with no number); changing the tone cleared the old
  preview and a regenerate succeeded; apply filled only «توضیح خام»; after reload
  every saved value returned (`description_raw` md5 unchanged, `updated_at`
  unchanged).
- `git diff --check` exit 0.

**Known limitations.** The tone is stored per operator session brief (30-minute
TTL); after expiry the panel asks for the page to be reopened (`NO_BRIEF`). The
separate AI assistant panel (`assistant-console.tsx`, D-176) keeps its own three
tones; it is not the B7 copy preview and was not changed.

**Unchanged:** database schema and migrations; three channels and their
contracts; CLI input fields; bridge spawn/isolation rules; colour/fit handling;
hashtag guard; payment and SMS remain mock; no Ollama or live provider; no
deployment.

## B7 deterministic assistant mode (`/admin/assistant`) — 2026-12-11

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Decision: **D-190**.
> No stage/commit/push/deploy. D-176 and D-189 restrictions unchanged.

- [x] **Deterministic three-channel mode on the assistant page.** The five-tone
      selector (`COPY_PREVIEW_TONE_OPTIONS`) and the three-channel panel now
      render in `/admin/assistant`, generated by the same B7 CLI the product
      page uses. The default mode works with Ollama stopped.
- [x] **Product pick or manual brief.** `loadAssistantProductBriefAction(id)`
      reads only title/fabric/season after a session and UUID check;
      `generateDeterministicAssistantCopyAction` accepts
      `productId, title, fabricType, season, notes, tone` and nothing else.
- [x] **Narrow fallback in the bridge action.** `AI_UNAVAILABLE`, `AI_TIMEOUT`
      and `AI_NOT_CONFIGURED` re-render the requested channel with the
      deterministic engine; auth, refusal and invalid-response codes are still
      returned unchanged. `AI_UNAVAILABLE` is no longer the dead end it was.
- [x] **Five tones on the bridge path too.** `assistant.ts` now allowlists
      `luxury | casual | trendy | promo | minimal`, matching the bridge.
- [x] **No write path added.** Nothing is saved, published, or sent; the
      response is the only output.

**Verification (2026-12-11).**

- `npm run typecheck` exit 0; `npm run test:build` exit 0; `npm test`
  **659/659 pass**.
- Real Chrome at `http://127.0.0.1:13001/admin/assistant` with host Ollama
  stopped: five tones, product pick, three sections per tone, no error code,
  caption differs per tone; bridge button falls back to `b7-deterministic`.
- `git diff --check` exit 0.

**Known limitations.** Template-based output only; a hung bridge is reached
through its timeout before the fallback runs. The product-page panel (D-189) is
unchanged and needs no change.

**Unchanged:** database schema and migrations; channel contracts; CLI input
fields; bridge spawn/isolation rules; payment and SMS remain mock; no live AI
provider; no deployment.

## B7 "Apply to Product" (D-191) — 2026-12-11

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Decision: **D-191**.
> No stage/commit/push/deploy. Payments mock, SMS off, no external calls.

- [x] **Explicit apply button.** «اعمال روی محصول» on the product edit preview
      panel and in the assistant console when a product is selected. It is the
      only trigger for a write.
- [x] **Persist description and SEO meta description.** Migration `0009` adds
      nullable `commerce.products.meta_description`; the action writes
      `description_raw`, `description_html`, `meta_description` and `updated_at`.
      The storefront metadata prefers the stored value.
- [x] **Guardrails.** `applyProductCopyAction` uses `withAdminRepository`
      (session first), re-checks the product UUID, refuses empty copy, caps
      lengths, strips control characters and re-derives the HTML with the
      create path's escaping. Price, discount, status, title, category, variants,
      stock and media are not in the write type.
- [x] **Feedback.** Success, refusal and network-failure banners; revalidation of
      the edit page, product list, inventory, catalog and storefront page.
- [x] **Tests.** `product-copy.test.ts` (5) and `copy-apply-action.test.ts` (3)
      plus the panel render tests for the button, busy state, done and error.

**Verification (2026-12-11).**

- `npm run typecheck` exit 0; `npm test` **669/669 pass**.
- Real Chrome: apply on the edit panel and apply on the assistant console both
  showed the success banner. Database after: price, discount, status, 5
  variants and stock total 16 unchanged; description and meta description hold
  the generated copy; `updated_at` moved.
- `git diff --check` exit 0.

**Known limitations.** Apply replaces the whole stored description, so an
unsaved manual edit in the form is lost. The meta description has no field in
the edit form yet.

**Unchanged:** channel contracts, copy engine and CLI, bridge spawn rules,
payment mock, SMS off, no live AI provider, no deployment.

## Product edit form — editable SEO meta description (D-192) — 2026-12-11

> **Status:** IMPLEMENTED, VERIFIED locally/offline and committed. Decision:
> **D-192**. No deploy. Payments mock, SMS off, no external calls.

- [x] **Field.** «توضیح متا (SEO)» textarea on the product edit page, filled
      from the stored `meta_description`, empty for null, with an `n / 320`
      counter and the first-160-characters fallback hint.
- [x] **Same save path.** `ProductUpdatePayload.metaDescription?: string | null`
      flows through the existing `updateProductAction`; the admin session guard
      still runs first. Omitted = keep, null/blank = clear.
- [x] **One text rule.** D-191 normalisation moved to
      `commerce/src/lib/copy-text.ts`; both the validator and the copy-apply
      path use it (CRLF → LF, control characters stripped, trimmed, blank →
      null, 320-character cap counted on the normalised text).
- [x] **Narrow write.** A meta-only save keeps every other product field, the
      variants, stock and images as they were (service test).
- [x] **Tests.** 5 new service tests and 1 new action test; `npm test`
      **675/675 pass**, `npm run typecheck` exit 0.
- [x] **Browser.** Real Chrome on the demo stack: over-limit refusal next to
      the field, valid save and reload, published `<meta name="description">`
      for the saved value, null after clearing, and the description fallback
      on the published page.

**Known limitations.** The counter counts UTF-16 code units, like D-191. No
rich text and no live snippet preview.

**Unchanged:** schema and migrations, channel contracts, copy engine and CLI,
bridge spawn rules, payment mock, SMS off, no live AI provider, no deployment.

## B7 apply — confirm before overwriting unsaved edits (D-193) — 2026-12-11

> **Status:** IMPLEMENTED, VERIFIED locally/offline and committed. Decision:
> **D-193**. No deploy. Payments mock, SMS off, no external calls.

- [x] **Saved baseline in the form.** The edit form keeps the two copy values
      as last saved; it moves on a successful save (to the normalised text)
      and after a successful apply.
- [x] **One conflict rule.** `conflictingApplyFields` reports a field only when
      the form differs from the baseline AND the generated text differs from
      the form. Otherwise the apply stays direct.
- [x] **Persian confirmation.** An `alertdialog` names «توضیح محصول» and/or
      «توضیح متا (SEO)». «انصراف» closes it and keeps the draft and preview; no
      action call is made. The apply button is disabled while it waits.
- [x] **Applied fields only.** On success the form sets only the two copy fields
      and their baseline; other unsaved edits stay. On failure the draft and
      preview stay and the existing error banner shows.
- [x] **Tests.** 5 new tests in `copy-preview-panel.test.ts` (direct apply, each
      field named alone, both named, no warning when the text already matches,
      rendered dialog). `npm test` **680/680 pass**, `npm run typecheck` exit 0.
- [x] **Browser.** Real Chrome: direct apply, cancel, confirm, and a meta-only
      confirmation; an unrelated unsaved care edit survived a successful apply
      in the form while the database kept its old value.

**Known limitations.** Exact string comparison, so a trailing-space-only change
asks once. The dialog is scoped to the two fields the apply writes.

**Unchanged:** schema and migrations, server action, channel contracts, copy
engine and CLI, assistant console, payment mock, SMS off, no live AI provider,
no deployment.

## B7 social preview — exact Instagram and Telegram text per tone (D-194) — 2026-12-12

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Decision: **D-194**.
> Nothing committed or pushed. No deploy. Payments mock, SMS off, no external
> calls.

- [x] **Exact text from the formatter.** `socialPostTexts` calls
      `buildSocialPosts` from `@/lib/social-copy` on the preview's channels, so
      the Instagram block is the caption plus its missing hashtags and the
      Telegram block is the engine's rendered body (or announcement + CTA +
      hashtags). No joining rule is duplicated in the component.
- [x] **One block per social channel.** Each section shows the ready text with
      its own «کپی متن آماده» button and a Persian success or failure line for
      that channel only. The raw draft fields stay below.
- [x] **Copy-only.** The post ids are not apply targets, so neither a preview
      nor a copy writes the product or the outbox. The apply flow and D-193's
      unsaved-edit guard are untouched.
- [x] **Empty and loading states.** A channel with no formatter text shows no
      post block; the existing idle and loading states are reused.
- [x] **Tests.** 5 new tests in `copy-preview-panel.test.ts`. `npm test`
      **704/704 pass**, `npm run typecheck` exit 0, `git diff --check` exit 0.
- [x] **Browser.** Real Chrome on the local demo stack with the `promo` tone:
      both ready blocks rendered, each copy button showed its own Persian
      success line, the clipboard text equalled the displayed text for both
      channels, and the Telegram block equalled the engine's `rendered_text`.
      The edit page reloaded with the same description and meta description,
      and the database row was unchanged.
- [ ] **Remaining G-6 decision (owner).** Channel publishing on the canonical
      seams is still OPEN. The uncommitted `social_post_outbox` schema and
      migration are untouched and unapplied, and no queue or mock-delivery
      action is wired. Before any publisher is connected, the owner must rule
      how this preview relates to the canonical D-069–D-076 outboxes and
      confirm exactly one dispatch path per channel.

**Known limitations.** Copy feedback is transient; the next copy replaces it.
An empty channel is absent instead of showing an empty block.

**Unchanged:** schema, migrations, server actions, queue and mock delivery,
channel contracts, copy engine and CLI, apply flow, payment mock, SMS off, no
live provider, no deployment.

## B7 first local mock publication — approved D-194 snapshot through the canonical publishers (D-195) — 2026-12-12

> **Status:** IMPLEMENTED and VERIFIED locally/offline. Decision: **D-195**.
> G-6 approved by the owner for this scope. Nothing committed or pushed. No
> deploy, no migration. Payments mock, SMS off, no live provider call.

- [x] **One handoff.** `social_publish_local.py` stages, approves and dispatches
      through `hand_off_to_outbox` and the existing
      `InstagramOutboxPublisher` / `TelegramOutboxPublisher` with mock adapters.
      No Commerce queue and no parallel dispatcher.
- [x] **Exact approved text.** The snapshot carries the D-194 Instagram and
      Telegram strings verbatim; only the canonical channel contracts are
      checked. Verified byte-for-byte against the panel in Chrome.
- [x] **Hash-pinned snapshot.** `social_bundle_proposal.v1` in the D-027 store;
      approval is the M2 lifecycle (PROPOSED → IN_REVIEW → ACCEPTED) with the
      reviewer recorded.
- [x] **Idempotent retry, new publication per new post.** Same bundle and publish
      keys on retry (vaults block a second send); a new slot or changed product
      gives a new `bundle_key` and keeps earlier history.
- [x] **Read-only status.** Reload and repeated dispatch return the same
      per-channel state and receipts from the ledger.
- [x] **Fail-closed.** Stale approval, snapshot drift, passed slot, invalid
      media, invalid channel payload, missing configuration and live flags are
      refused with nothing queued.
- [x] **Commerce product data untouched.** Verified: same description, meta and
      `updated_at`; image count unchanged; no `social%` table in the database.
- [x] **Checks.** Python `test_social_publish_local` 18/18 OK (103 with the
      Phase 5 bundler suite); `npm run typecheck` exit 0; `npm test` 714/714
      pass, 169 suites; `git diff --check` exit 0.
- [ ] **Open limits (no owner action yet).** The staged record is in server
      memory (30-minute TTL), so a restart needs a re-stage. A container run
      needs a writable `SOCIAL_PUBLISH_STATE_DIR` because `local/` is mounted
      read-only. No scheduler, calendar, retry worker or DLQ operator surface.
      The freshness check trusts the local Commerce caller by design.

**Unchanged:** migration 0010 and the uncommitted outbox code (untouched,
unapplied), D-194's panel and apply flow, schema, channel contracts, the Phase 5
bundler, payment mock, SMS off, no live credential, no deployment.

### D-195 correction — per-channel recovery (2026-12-12)

- [x] A link event is no longer read as "both channels done"; each channel is
      judged on its own durable publisher state and receipt.
- [x] `PUBLISHED` returns its original receipt; `FAILED` is never auto-resent.
- [x] `NOT_STARTED` is resumable only with evidence (Instagram: before
      `MEDIA_PUBLISH`; Telegram: no vault claim) using the canonical queued
      payload stored in the link event.
- [x] `UNKNOWN` is never resent, does not block the other channel, is shown in
      red in the panel with an explanation, and `status` stays read-only.
- [x] Regression tests A/B/C, the Telegram ambiguous window and overlapping
      in-process retries → `test_social_publish_local` **23/23 OK**.
- [ ] **Unverified:** cross-process overlap on the JSON parity vault (the real
      lock is PostgreSQL, not constructed offline), and any send that crashed
      inside the adapter after a claim — that stays `UNKNOWN` by design.

### D-195 correction — cross-process overlap (2026-12-12)

- [x] Two real CLI processes, barrier-released, same approved bundle, one
      writable JSON ledger: 1 Instagram send, 1 Telegram send, both exit 0.
- [x] Durable state after overlap: one receipt per channel, 1 attempt,
      `dispatched: true`, readable history from a fresh CLI process.
- [x] Retry returns `MOCK_PUB_2` / `1001` with `already_dispatched: true` and
      zero additional sends.
- [x] Fixed the lost-write defect found here: per-publication `fcntl.flock` plus
      a store reload inside the lock (no new dispatch path; G-6 unchanged).
      Regression test added and shown to fail without the lock.
- [ ] **Unverified:** Windows (no `fcntl`, overlap unsupported) and the
      PostgreSQL vault path, which this offline check does not construct.

### D-196 — Live Social Publishing Pipeline (Telegram & Instagram via Admin UI) — implemented, 2026-12-12/13

Status: **ACCEPTED (Implemented, Phases 1–3)**. Decision record: `DECISIONS.md` D-196.
Credentials remain owner-gated (D-045); no migration and no deploy in any phase.

**Phase 1 — Environment variables and credentials contract**
- [x] Document every new variable in `.env.example` with a safe placeholder:
      `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `INSTAGRAM_ACCESS_TOKEN`,
      `INSTAGRAM_ACCOUNT_ID` (legacy `INSTAGRAM_BUSINESS_ID` also read),
      `INSTAGRAM_GRAPH_VERSION`, `INSTAGRAM_LIVE_ENABLED`,
      `TELEGRAM_LIVE_ENABLED`.
- [x] State each variable's scope, format and that no value is committed
      (`SECURITY.md`); credentials stay in gitignored `local/.env` /
      `commerce/.env`.
- [x] Refusal contract: a true flag with a missing key fails closed
      (`TELEGRAM_NOT_CONFIGURED` / `INSTAGRAM_NOT_CONFIGURED`) with no mock
      fallback; live flags default off.
- [x] Local/mock mode keeps working with no variable set.

**Phase 2 — Live Telegram publisher adapter with durable receipts**
- [x] `TelegramAdapter` wired behind `TELEGRAM_LIVE_ENABLED`; the
      `TelegramOutboxPublisher` and D-074 publish key are unchanged.
- [x] The Telegram `message_id` and chat are the durable receipt.
- [x] Ambiguous window: a send with no response stays `UNKNOWN` and is never
      resent automatically.
- [x] Tests for success, API error, timeout and duplicate-claim behaviour;
      real sends done in the owner-approved live window.

**Phase 3 — Meta Graph API for Instagram and Admin UI end-to-end check**
- [x] `LiveInstagramGraphAdapter` behind `INSTAGRAM_LIVE_ENABLED` through the
      container create → status poll → publish path.
- [x] Absolute publish lock, usage guard and D-072 error classification kept;
      the media id is the durable receipt.
- [ ] **Unverified:** a real Instagram publish and a live Admin UI click-through
      (no Meta credential; Meta needs a public `image_url`). With the flag off
      the channel runs through the mock adapter, and one dispatch returns both
      receipts (`PUBLISHED` / `PUBLISHED`).
- [x] Evidence and unverified items recorded in `DECISIONS.md` D-196.

**Enhanced Telegram formatting and inline keyboard (2026-12-13)**
- [x] Clean caption layout: title, body, price in Tomans with thousand
      separators, feature lines and hashtag line
      (`format_telegram_caption`, `enhancedTelegramText`, `formatToman`).
- [x] URL-only inline keyboard (`مشاهده و خرید محصول` → product URL), built
      from `purchase_url` or explicit rows, pinned to that exact URL; public
      development domains such as `https://shoplifske.ir` accepted, IP and
      localhost refused.
- [x] Commerce stage request carries the effective price, feature lines and
      `SOCIAL_STORE_BASE_URL` product URL.
- [x] Live send: `message_id=6`, `chat_id=-1005868821741` (`@shoplifske`),
      exit 0, keyboard attached, token not printed.
- [x] Tests: `test_d196_telegram_format.py` (format, button structure, live
      refs) plus Commerce `social-publish.test.ts`; 121 targeted Python tests,
      718 Commerce tests, typecheck exit 0.
- [ ] **Unverified:** a live Admin UI click-through after the format change.

**Review follow-up (2026-12-13)** — both audit gaps fixed and covered by tests:
- [x] Multipart `reply_markup` is JSON: `_multipart` uses `json.dumps` for dict
      and list values instead of Python `repr`; `MultipartKeyboardTests`
      extracts and parses the field.
- [x] Admin UI clarity: neutral wording (`SOCIAL_PUBLISH_NOTICES`), the staged
      view shows the Telegram button label and URL beside the caption with a
      note that the button is not part of the text, and a clear no-button state.
      `social-publish-preview.test.ts` covers the wording, button display,
      no-button state and Instagram exclusion.
- [x] Re-ran the focused suites: Python (`test_d196_telegram_format`,
      `test_social_publish_local`, `test_phase10_telegram`,
      `test_phase5_telegram_keyboard`, `test_d196_instagram_live`), Commerce
      `npm run typecheck` and focused UI/server tests. All pass.

### D-197 — Social Publication Scheduling, Recurrence, and Queue Engine — implemented, 2026-12-14

Status: **IMPLEMENTED (all four phases)**. Decision record: `DECISIONS.md`
D-197. Schema, migration, worker, UI and the offline end-to-end suite exist.
The migration is generated but not applied, and no live send was made or is
authorized. Depends on D-196 (approved stage, live/mock dispatch, `fcntl` lock).

**Phase 1 — Schema, migration and server actions** — **DONE, 2026-12-13**

Delivered: `social_publish_job_status` enum and `social_publish_jobs` in
`commerce/src/db/schema/` (the project's schema home; `src/server/db` does not
exist), migration `drizzle/0011_secret_komodo.sql` generated, repository
methods in Postgres and memory, three admin actions, and 27 new tests. The
failure-code names were mapped to the existing action codes: a bad schedule is
`VALIDATION_ERROR` (with per-field `issues`), a job that cannot be cancelled is
`ILLEGAL_STATE`.

- [x] Add the `social_publish_job_status` enum: `PENDING`, `RUNNING`,
      `COMPLETED`, `FAILED`, `CANCELLED`, `SKIPPED_OUT_OF_STOCK`.
  - [x] Export it from `commerce/src/db/schema/index.ts` with its type alias.
  - [x] Reuse the existing `social_channel` enum; add no third value.
- [x] Add `commerce/src/db/schema/social-publish-jobs.ts` with the table
      `social_publish_jobs`.
  - [x] Columns exactly as in D-197 §1, including the `parent_job_id`
        self-reference.
  - [x] `uniqueIndex` on `idempotency_key`.
  - [x] `index` on `(status, scheduled_at)`, on
        `(product_id, channel, scheduled_at)` and on `parent_job_id`.
  - [x] `check` on `current_iteration between 1 and repeat_count`.
  - [x] `check` on `(repeat_count = 1) = (interval_hours is null)`.
  - [x] `check` on `interval_hours between 1 and 720` when present.
  - [x] `check` on `repeat_count between 1 and 30`.
  - [x] `check` on `status <> 'FAILED' or last_error is not null`.
- [x] Write the `idempotency_key` builder (job id + iteration + ISO-8601 UTC
      second-precision time) as one pure helper with unit tests
      (`src/lib/social-schedule.ts`).
- [x] Generate the Drizzle migration (number assigned at generation; do NOT
      run `db:migrate` against a live database in this phase).
  - [x] `npm run db:check` passes.
- [x] Repository contract additions: `createSocialPublishJob`,
      `listPendingSocialPublishJobs`, `cancelSocialPublishJob`.
  - [x] Implement in `repository.ts` (Postgres).
  - [x] Implement in `repository-memory.ts` with the same semantics.
  - [x] `cancelSocialPublishJob` is a conditional update on
        `status = 'PENDING'` and returns whether it changed a row.
- [x] Server actions in `commerce/src/server/actions/social-schedule.ts`.
  - [x] `scheduleSocialPublicationAction(productId, input)`.
  - [x] `cancelSocialPublicationAction(jobId)`.
  - [x] `listPendingSocialPublicationsAction(productId)`.
  - [x] Each action requires the admin session.
  - [x] Typed failures: `VALIDATION_ERROR`, `NOT_FOUND`, `ILLEGAL_STATE`.
- [x] Validation rules with tests.
  - [x] A past `scheduled_at` is refused.
  - [x] `repeat_count` outside `1..30` is refused.
  - [x] `repeat_count > 1` with no interval is refused.
  - [x] `interval_hours` outside `1..720` is refused.
  - [x] Non-UUID product or job id is refused.
- [x] Cancel race test: a cancel that arrives after the worker claims the row
      reports `ILLEGAL_STATE` and does not overwrite the send.
- [x] Phase 1 gate: `tsc --noEmit` exit 0, `drizzle-kit check` exit 0, full
      suite 751 pass, 0 fail.

**Phase 2 — Dispatcher worker, recurrence and guards** — **DONE, 2026-12-13**

Delivered: `src/server/services/social-job-worker.ts` (one bounded run),
`src/server/social-job-dispatch.ts` (the D-196 ledger mapping),
`src/server/social-jobs/dispatch-endpoint.ts` and its route
`/api/internal/social-jobs/dispatch`, and the loopback-only runner
`scripts/dispatch-social-jobs.mjs` (`npm run scheduler:social-jobs`). 21 new
tests; full suite 772 pass. Dispatching still needs an APPROVED publication in
the canonical ledger; without one the job is `FAILED` and nothing is sent.

- [x] Add `commerce/scripts/dispatch-social-jobs.mjs` following the existing
      `dispatch-scheduler.mjs` pattern; no new service, no cron system.
- [x] Claim query in one transaction:
      `PENDING` + `scheduled_at <= now()` + `ORDER BY scheduled_at` +
      `LIMIT n` + `FOR UPDATE SKIP LOCKED` → `RUNNING`.
  - [x] Test: two consecutive workers claim different rows, never the same one.
  - [x] Test: a claimed row is skipped on the next claim (`skipLocked`).
- [x] Approval resolution before dispatch (via the D-196 `status` read).
  - [x] Missing or unapproved stage → `FAILED` with a `last_error`, no send.
  - [x] A ledger refusal (expired/digest mismatch) → `FAILED`, no send.
  - [x] An already-`PUBLISHED` publication is not dispatched a second time.
- [x] Inventory guard.
  - [x] One shared `productHasStock` helper; no ad-hoc stock query.
  - [x] Stock zero → `SKIPPED_OUT_OF_STOCK`, no dispatch, chain stops.
  - [x] Test: stock becomes zero between approve and due time.
- [x] Recurrence handler.
  - [x] On `PUBLISHED` and `current_iteration < repeat_count`, insert the child
        row with `parent_job_id`, incremented iteration, `scheduled_at =
        now() + interval_hours` and a fresh `idempotency_key`.
  - [x] Last iteration inserts nothing.
  - [x] Test: the chain places the child at the completion time plus the
        interval, and the second iteration ends the series.
- [x] Lease rule.
  - [x] A `RUNNING` row older than 15 minutes is reclaimed and marked `FAILED`
        (`lease expired; no receipt`).
  - [x] A reclaimed row is never re-sent.
  - [x] The worker never resends an `UNKNOWN` receipt.
- [x] Dispatch integration.
  - [x] Call the existing D-196 ledger `status` and `dispatch` actions.
  - [x] Map the receipt: `PUBLISHED` → `COMPLETED`, `FAILED` → `FAILED`,
        `UNKNOWN` → keep `RUNNING` for the lease rule.
  - [x] Live flag on with a missing credential still fails closed (D-196).
- [x] Keep the D-074 publish key, the canonical ledger and the
      `fcntl.flock` path unchanged; a duplicate job yields one receipt.
- [x] Tests with fake clocks and an injected dispatcher only; no live send in
      any test.
- [x] Operator endpoint: 503 without `SOCIAL_JOBS_DISPATCH_TOKEN`, 401 on a
      wrong bearer, 503 without `DATABASE_URL`, counts-only response.
- [x] Phase 2 gate: `tsc --noEmit` exit 0, full suite 772 pass, 0 fail.

**Phase 3 — Admin UI** — **DONE, 2026-12-13**

Delivered: `social-publish-schedule.tsx` (mode toggle, date/time, recurrence,
preview, body builder), `social-publish-queue.tsx` (queue table, badges,
PENDING-only cancel), the panel wiring, `listSocialPublications` +
`listSocialPublicationJobsAction`, and `cancelSocialPublishJobAction`. 27 new
tests (25 component + 2 service); full suite 799 pass. The UI was rendered in
component tests, not clicked through in a browser.

- [x] Add the publish-mode control: `ارسال اکنون` / `زمان‌بندی`.
- [x] Add the date and time inputs; convert Tehran wall time to UTC with the
      fixed +03:30 offset; show the Tehran rendering.
- [x] Add recurrence inputs: repeat count `1..30`, interval value, unit
      (`ساعت` / `روز`) mapped to `interval_hours`.
- [x] Show the computed next occurrences before confirmation (capped at four
      later times).
- [x] Keep the existing approval checkbox; label the button
      `تأیید و زمان‌بندی` in scheduled mode.
- [x] Add `social-publish-queue.tsx`: channel, time, iteration, recurrence,
      status badge, `last_error` when set.
- [x] Add the `لغو` action with a confirmation question for `PENDING` rows only.
- [x] No cancel button for `RUNNING`, `COMPLETED`, `FAILED`,
      `SKIPPED_OUT_OF_STOCK`; `CANCELLED` stays visible as history.
- [x] Show a neutral notice that a schedule may send real messages (D-196).
- [x] Focused component tests: form validation, recurrence preview, badge
      states, cancel availability and the disabled state while cancelling.
- [x] `npm run typecheck` exit 0; full suite 799 pass, 0 fail.
- [x] **Verified headlessly against PostgreSQL (2026-12-14).** Evidence:
      `commerce/src/__tests__/live-db/d197-admin-ui-live.test.ts` renders the
      real panel, the schedule fields, the Tehran→UTC conversion and preview,
      and the queue from real Postgres rows, then runs
      `npm run scheduler:social-jobs -- --once` against the token-gated endpoint
      to move a due job `PENDING` → `COMPLETED`. 4/4 tests pass on the
      disposable harness (`COMMERCE_DATABASE_URL` on loopback:55431); without
      that variable the suite skips by name. No browser was opened.

**Phase 4 — Offline integration, resilience and closeout** — **DONE, 2026-12-14**

Delivered: `commerce/src/server/social-jobs/e2e-offline.test.ts` with 7 tests
(2 end-to-end, 5 resilience), the `DATA_MODEL.md` §14 physical-table record,
and the D-197 status update in `DECISIONS.md`. Full Commerce suite 806 pass,
0 fail; `npm run typecheck` exit 0. No test sends a message or uses a network
client: the dispatcher is injected and the repository is in-memory.

- [x] End-to-end offline test: schedule → due → guard → dispatch → child row.
  Evidence: `runs a three-iteration series from the scheduled row to the last
  child` (7 assertions on the chain, 3 distinct dispatches).
- [x] Mock timer suite that covers a multi-day chain without waiting.
  Evidence: `chains a multi-day series with an injected clock and no real
  waiting` — 5 iterations over 4 simulated days in under 5 s of real time.
- [x] Resilience checks.
  - [x] Worker crash mid-dispatch leaves `RUNNING` and later becomes `FAILED`.
    Evidence: `edge 2 — a stale RUNNING row is classified, never re-sent, and
    the queue continues`.
  - [x] Cancel during `RUNNING` is refused and changes nothing.
    Evidence: `edge 3 — a cancellation race never sends twice or overwrites a
    claim` (both orderings).
  - [x] Sold-out after approval skips the iteration and stops the chain.
    Evidence: `edge 1 — a sold-out product skips the iteration and stops the
    chain`.
  - [x] Two workers on one due row produce one receipt.
    Evidence: Phase 2 `two consecutive workers never claim the same row` and
    Phase 4 edge 3 (a second worker sends nothing for a live claim).
  - [x] Failure with a sanitized error.
    Evidence: `edge 4 — a noisy failure is stored as one short sanitized
    reason` (one line, capped at 500 characters plus `…`).
- [x] Verify no test sends a live message and no test touches a live database.
  Evidence: `sends nothing and makes no network call during a full offline
  run` patches `fetch` and observes 0 calls while the injected dispatcher is
  called once; every Phase 1–4 test uses `createMemoryRepository`.
- [x] Update `DATA_MODEL.md` with the table and its constraints.
  Evidence: new §14 and §14.1 `social_publish_jobs`.
- [x] Update `DECISIONS.md` D-197 from design-only to implemented, with
  evidence and the unverified items named. Evidence: D-197 header and closing
  "Status of the phases" paragraph.
- [x] Re-run the focused suites and record the counts here.
  Evidence: focused e2e 7 pass, 0 fail; full suite 806 pass, 0 fail;
  `tsc --noEmit` exit 0.
- [x] **Admin UI workflow verified headlessly** — same evidence as Phase 3:
      the real panel, schedule preview, queue display and the real runner over a
      real Postgres queue. Migration `0011_secret_komodo.sql` applied on the
      harness: 12 journal rows, `commerce.social_publish_jobs` with its enum,
      five CHECK constraints, three indexes and both foreign keys.
      - Note: the scheduler test injects the D-196 ledger (one APPROVED
        publication, `PUBLISHED` receipt), so no live message is sent.
- [ ] **Unverified:** a real live dispatch of an approved D-196 publication
      through `createLedgerSocialJobDispatcher` with live flags and
      credentials (owner-gated, D-045/D-196).



### D-198 — System Evolution Roadmap — Phase 1 implemented, 2026-12-14

Decision record: `DECISIONS.md` D-198. The track has four milestones, worked in
order; each is worked locally and headlessly, and no milestone authorizes a
credential, a live payment/SMS call, a production migration or a deploy
(D-045/D-139).

- [x] **Milestone 1 — Order & Checkout Integrity (Phase 1) — DONE, 2026-12-14;
      browser verification completed 2026-12-20** (implementation listed
      below; the COD receipt and `/orders/track` browser click-through is
      recorded in the Phase 1 evidence below).
- [x] **Milestone 2 — Operational Reliability — DONE, 2026-12-20**:
      deployable/observable schedulers, social publish retries, failure
      alerting, payment-verification checks, stock history/restock ledger and a
      dead-letter path. B1 (deployable worker with health and graceful
      shutdown), B2/A10 (retry, backoff, dead-letter, manual retry/dismiss), A7
      (media variants), the payment-verification policy (2026-12-20), failure
      alerting (2026-12-20) and the stock history/restock ledger (2026-12-20)
      are implemented locally; no live credential, production migration or
      deploy is claimed.
- [x] **Milestone 3 — Admin UX**: sales analytics, job/log view, paginated
      lists and gallery thumbnails in the merchant panel. **DONE, 2026-12-20** —
      A9 (revenue/status/low-stock/top-seller overview), C6 (server-side
      pagination for orders, products and inventory), C1 (structured
      province/city address), C5 (approved size/colour enforcement), the
      gallery-thumbnail display and the job/log view are all implemented. The
      columns named by C1/C5/C6 needed no migration.
      **Gallery thumbnails (2026-12-20):** `getProductImageEditor` now returns
      `thumbnailUrl`, the editor previews the stored 400 px WebP variant and
      falls back to the original for a pre-variant row (`galleryPreviewUrl` in
      `commerce/src/lib/product-images.ts`), each row links to the full-size
      file, and the preview is 64 px on a phone and 80 px from `sm` up. No schema
      change: `product_images.thumbnail_url` already existed from A7.
      **Job/log view (2026-12-20):** `/admin/jobs` reads the EXISTING
      `social_publish_jobs` queue — no general job table and no migration. It
      pages with the C6 helpers (10/20/50, default 20), filters by status
      (all seven enum values) and channel (four), joins the product title, shows
      the iteration, the attempt count and the `updated_at` lease stamp, and
      expands `last_error_stack` in a native `<details>` (12 lines, rest
      counted). Read-only: retry/dismiss/cancel stay on the product page that
      owns the job. No retention/purge job, as agreed. `listSocialJobLog` /
      `countSocialJobLog` are implemented in both repositories so the read
      cannot drift; `src/lib/social-job-log.ts` holds the filter parser and the
      stack formatter, and `src/server/services/social-job-log.ts` the page read.
      Verified on the loopback harness `127.0.0.1:55431` with four synthetic
      rows: 4/4 unfiltered, 1 FAILED, 2 TELEGRAM, 1 FAILED+TELEGRAM, pager
      «۱ تا ۴ از ۴», two expandable stacks, 0 axe WCAG 2.2 AA violations at
      1280×800 and 390×844, no document overflow, `dir="rtl"`. Gate: typecheck,
      lint, 982 tests pass / 0 fail.
- [ ] **Milestone 4 — Channel Expansion**: Bale and Eitaa channels,
      transactional email, then account/OTP checkout as separate owner-approved
      steps. **Partially DONE, 2026-12-14** — A6 (Bale and Eitaa payload
      builders, sandbox sender, queue routing) and C7 (deterministic caption
      variation across recurrence cycles, with admin preview) are implemented;
      transactional email and account/OTP checkout stay open as separate
      owner-approved steps.

**Milestone 3 — Admin UX audit roadmap (owner-approved planning, 2026-12-20) — STAGE A–F COMPLETED**

- [x] Execute the browser UX audit of `/admin/**` using
      [`docs/roadmap/ADMIN_UX_AUDIT_TRACK.md`](docs/roadmap/ADMIN_UX_AUDIT_TRACK.md).
      Only the planning roadmap is recorded; no browser review has run. Use
      loopback only, a synthetic admin identity and synthetic data, and the
      disposable harness on `127.0.0.1:55431`. Never use the demo database on
      port `55433` for write-capable checks. No code changes, installs, staging,
      commits, or pushes are part of the audit.
      **Completion note (2026-12-20, Stage F):** the Stage A–E audit ran on
      loopback with synthetic data; findings E-01–E-11 are dispositioned in the
      audit report. Batch 1 (`E-01`, `E-02`, `E-04`, `E-06` boundary doc,
      `E-09`, `E-11`, plus dev quick-login regression tests) is committed in
      `47f7dbc`; Batch 2 (`E-03`, `E-05`, `E-07`, `E-08`, `E-10`) is
      committed in `9477575`. `E-06` is accepted as the stateless signed-cookie
      boundary documented in `commerce/README.md`: 8-hour TTL, HttpOnly,
      SameSite=Lax, Secure in production, sign-out clears only the browser
      cookie; no server-side session store or schema change. Sanity gate:
      typecheck, lint, 964 tests pass / 0 fail. No schema, live SMS/payment/
      Telegram/AI provider call, deploy or push. At that earlier checkpoint
      D-198 Milestone 3 was still partial; the gallery-thumbnail display and
      the job/log view shipped later (see the Milestone 3 entry above and
      `DECISIONS.md` §11), completing Milestone 3 on 2026-12-20.

**Phase 1 deliverables — DONE, 2026-12-14**

- [x] A1 — cash-on-delivery checkout. `quoteShipping` exposes one
      `cashOnDelivery` flag (`isCashOnDeliveryCarrier` in
      `commerce/src/lib/shipping.ts`); `placeCheckoutOrder` skips
      `gateway.authorize()` for a COD carrier, records `payment_method`, and
      answers `payment.status = 'CASH_ON_DELIVERY'` with no reference or
      redirect. The order stays `PENDING` (no money arrived). The success panel
      says the amount is collected on delivery.
- [x] A3 — `order_status` extended with `DELIVERED`, `RETURNED`, `REFUNDED`;
      one-way map `PENDING → PAID → PROCESSING → SHIPPED → DELIVERED →
      RETURNED → REFUNDED` (plus `RETURNED` from `SHIPPED` and `CANCELLED` from
      `PENDING`/`PAID`/`PROCESSING`). `RESTOCKING_STATUSES` restocks a cancel
      and a return in the transition transaction. Labels, confirmations and
      tracking-code states updated (`commerce/src/lib/order-rules.ts`).
- [x] B8 — abandoned stock release.
      `CommerceRepository.releaseAbandonedOrders(cutoff)` (Postgres and memory)
      cancels `ONLINE` orders still `PENDING` past the cutoff, restocks them and
      writes a `SYSTEM` history row, all in one transaction; COD orders are
      excluded. `releaseAbandonedOrderStock()` owns the 60-minute timeout and
      refuses a non-positive value.
- [x] A4 — public tracking page at `/orders/track`. Requires order number AND
      phone; both are normalised and matched by
      `CommerceRepository.findOrderForTracking`; the page shows status, carrier,
      tracking code, total and item count only, with no authentication.
- [x] Migration `commerce/drizzle/0012_order_lifecycle_and_cod.sql` (new enum,
      three statuses, `payment_method` column defaulting to `ONLINE`); applied
      to the disposable loopback harness only.
- [x] Tests: `checkout-cod.test.ts` (4), `abandoned-orders.test.ts` (5),
      `order-tracking.test.ts` (3), extended `order-rules.test.ts`; live
      `__tests__/live-db/d198-phase1-live.test.ts` (4/4 on loopback).
      Full suite 822 pass, 0 fail; `tsc --noEmit` exit 0; `drizzle-kit check`
      clean.
- [x] **Browser verification (2026-12-20):** passed on loopback
      `http://127.0.0.1:13005` backed by the disposable harness PostgreSQL at
      `127.0.0.1:55431` (the loopback harness was the live-test target; audit
      note (2026-12-20): drizzle-kit loaded the gitignored `.env`, and the demo
      database `55433` also recorded migration `0016_operational_alerts` (journal
      id 18, 2026-12-20T16:35:32Z) and migration `0017_stock_movements`
      (journal id 19, 2026-12-20T16:55:36Z); both tables contain 0 rows).
      Synthetic data: product «مانتو کتان آزمون M1»
      (`m1-cod-verify-2026-12-20`, SKU `M1-COD-BLK-M`, stock 7), customer
      «مشتری آزمایشی M1» (`09120000198`), address «خیابان آزمایشی، کوچهٔ آزمون،
      پلاک ۱۲», postal code `1999999999`. Chrome selected size M, added to cart,
      chose `TIPAX_PAY_ON_DELIVERY` (payment route `CASH_ON_DELIVERY`), and
      submitted checkout. The receipt showed «سفارش ثبت شد», the COD collection
      copy, payment label «پرداخت هنگام تحویل» with code `CASH_ON_DELIVERY`, total
      `۱٬۲۵۰٬۰۰۰ تومان`, and no gateway redirect. Order
      `7585c970-4201-4455-9100-7530beb1cf36` persisted as `PENDING` /
      `CASH_ON_DELIVERY` with `carrier_id=TIPAX_PAY_ON_DELIVERY`; its history
      had one opening row (`from_status=NULL`, `to_status=PENDING`,
      `source=STOREFRONT`), stock moved 7→6 once, no payment reference or
      online authority existed, and no notification outbox row was written. The
      public `/orders/track` page, reached from the receipt and by direct GET
      form submission, showed reference `7585C970`, status «در انتظار پرداخت»,
      carrier «تیپاکس», payment route «پرداخت هنگام تحویل», «هنوز ثبت نشده» for
      tracking, and total «۱٬۲۵۰٬۰۰۰ تومان» without exposing the address or
      postal code; a wrong phone returned the single not-found message; the
      tracking page had no horizontal overflow at 390px. All browser assertions
      passed with no external requests beyond loopback. Commands:
      `npm test` → 1001 tests pass / 0 fail (264 suites);
      `npm run typecheck` exit 0; `npm run lint` exit 0; `npm run db:check`
      clean; `npm run db:up`; `COMMERCE_DATABASE_URL=... npm run db:migrate`;
      browser verification script exit 0.
- [ ] **Still unverified:** behaviour needing live credentials or deployment
      (owner-gated); no live payment, SMS, email or other provider call was
      made.

**Phase 2 deliverables — implemented, 2026-12-14**

- [x] B1 — the social job runner is a service: `GET /healthz` on the runner's
      loopback port (state, last run, failures; 503 while stopping), SIGINT/
      SIGTERM finish the current step and exit 0, and
      `commerce/docker-compose.worker.yml` runs it with `restart: unless-stopped`,
      a healthcheck, a stop grace period and a read-only, capability-free
      container.
- [x] B2/A10 — retry with exponential backoff (60 s, 120 s, capped at 30 min,
      `MAX_SOCIAL_JOB_ATTEMPTS = 3`), `attempts` + `last_error_stack` columns,
      `DEAD_LETTER` status and the terminal reason `… (after 3 attempts)`.
      `UNKNOWN` and a lease expiry still never resend.
- [x] A10 — manual recovery: `retrySocialPublication` / `dismissSocialPublication`
      (repository-conditional), the admin actions and the queue row's
      «اجرای دوباره» / «کنار گذاشتن» buttons, with `تلاش N از ۳`.
- [x] A7 — `sharp` pipeline (`server/media/optimize.ts`): 400×400 WebP thumbnail
      and a WebP frame inside 1600 px, original preserved and still stored first;
      `product_images.thumbnail_path/thumbnail_url`; the upload response returns
      both variants; the PDP image refs expose `thumbnailUrl`.
- [x] **Payment-verification policy (2026-12-20):** pure deterministic module
      `commerce/src/lib/payment-verification.ts` shared by the ZarinPal browser
      return and signed webhook through `applyPaymentCallback`; checks the
      provider result (`AUTHORIZED`/`DECLINED`/`UNAVAILABLE`), provider and
      authority identity/correlation, requested amount versus order total,
      online payment-route state, reference consistency, duplicate/replay
      behavior (including a missing-reference fill at most once), lifecycle
      legality and illegal state. The signed webhook accepts optional
      `provider`/`authority`/`amount` assertions while legacy payloads remain
      valid; `applyPaymentCallback` re-applies the same policy after a
      concurrent-transition race so only an already-target order converges as a
      duplicate. No migration or schema change; no operational alerting or
      stock ledger. Focused tests added: `lib/payment-verification.test.ts`
      (17: valid browser/webhook paths, determinism, amount mismatch, invalid
      amount, provider mismatch, authority/order mismatch, unknown authority,
      duplicate/replay, reference mismatch, late callback, unavailable/declined
      provider, cash-on-delivery illegal state), `payment-callback.test.ts` (+2:
      amount mismatch refusal and conflicting-reference replay),
      `payment-webhook.test.ts` (+2: asserted provider/authority/amount
      verification, unknown-authority/amount-mismatch/conflicting-reference
      refusals). The existing callback fixture records the persisted order
      total as its requested amount. Commands: `npm run typecheck` exit 0;
      `npm run lint` exit 0; `npm test` **1022 tests pass / 0 fail** (267
      top-level tests, 259 suites); `npm run db:check` clean. All payment
      seams remained offline/mock-only.
- [x] **Operational failure alerts (2026-12-20):** closed vocabulary
      `SOCIAL_JOB_DEAD_LETTER` / `NOTIFICATION_DELIVERY_FAILED` /
      `PAYMENT_VERIFICATION_FAILED`, severity `WARNING` / `ERROR` / `CRITICAL`,
      dedupe key, OPEN/RESOLVED state, timestamps, occurrences and safe
      allow-listed metadata; migration
      `commerce/drizzle/0016_operational_alerts.sql` creates the enums,
      `operational_alerts` table, partial unique index (one OPEN row per key)
      and CHECK constraints. `CommerceRepository` gained
      `recordOperationalAlert` / `listOpenOperationalAlerts` /
      `countOpenOperationalAlerts` / `resolveOperationalAlert` in PostgreSQL
      and the in-memory double. Hooks only three paths: social-job
      `DEAD_LETTER`, terminal notification-dispatch failures
      (`retryAt === null`, including pre-send permanent refusals) and payment
      verification/illegal-transition failures. The admin dashboard gained a
      read-only open-alert count/section; resolution is explicit only, never
      automatic. Focused tests added: 31 in total —
      `lib/operational-alert.test.ts` (6),
      `server/services/operational-alerts.test.ts` (8),
      `server/services/operational-alert-hooks.test.ts` (10),
      `components/admin/open-alerts-card.test.ts` (3) and live harness
      `__tests__/live-db/d198-operational-alerts-live.test.ts` (4). Commands:
      `npm run typecheck` exit 0; `npm run lint` exit 0; `npm test`
      **1049 tests pass / 0 fail** (274 top-level tests, 266 suites);
      `npm run db:check` clean; migration applied to the disposable loopback
      harness `127.0.0.1:55431`; `npm run smoke:db` **100 pass / 0 fail**
      (stale live-suite expectations for migrations 0012/0013 and fixture
      sizes were aligned). Audit note (2026-12-20): drizzle-kit loaded the
      gitignored `.env`, and the demo database `127.0.0.1:55433` also recorded
      migration `0016_operational_alerts` (journal id 18,
      2026-12-20T16:35:32Z) and migration `0017_stock_movements` (journal id
      19, 2026-12-20T16:55:36Z); both tables contain 0 rows, and the loopback
      harness `127.0.0.1:55431` remained the live-test target; system
      Chrome on loopback `127.0.0.1:13006` with synthetic open alerts showed
      RTL, no document overflow at 320/390/1440, 0 axe WCAG 2.2 AA
      violations at each width, read-only card (0 buttons/links) and a
      keyboard-focusable alert table region. No external pager/email/SMS
      delivery, live provider call, production migration or deploy.
- [x] **Stock history / restock ledger (2026-12-20):** append-only
      `commerce.stock_movements` table with closed `movement_kind`
      (`RESERVATION`, `CANCEL`, `RETURN`, `MANUAL_ADJUST`) and `source`
      (`STOREFRONT`, `MERCHANT_PANEL`, `PAYMENT_CALLBACK`, `SYSTEM`), optional
      `order_id`, signed `quantity_delta`, `resulting_stock`, `reason` and
      timestamp; migration `commerce/drizzle/0017_stock_movements.sql` adds
      the enums, table, CHECK constraints and partial unique index
      `stock_movements_order_driven_unique` on
      `(order_id, variant_id, movement_kind)` for `RESERVATION`/`CANCEL`/
      `RETURN` to prevent double-posting. Ledger writes live inside the same
      transaction as checkout reservation, order cancellation, return restock,
      abandoned-order sweep and manual inventory adjustment in PostgreSQL and
      the in-memory double; `listRecentStockMovements` /
      `listOrderStockMovements` read models back the read-only ledger sections
      on `/admin/inventory` and `/admin/orders/[id]/slip`. Focused tests added:
      19 in total — `lib/stock-ledger.test.ts` (3),
      `server/services/stock-ledger.test.ts` (7),
      `components/admin/stock-ledger-table.test.ts` (3) and live harness
      `__tests__/live-db/d198-stock-ledger-live.test.ts` (6, including an
      injected ledger-failure rollback and duplicate order-driven insert
      refusal). Commands: `npm run typecheck` exit 0; `npm run lint` exit 0;
      `npm test` **1062 tests pass / 0 fail** (281 top-level tests, 273
      suites); `npm run db:check` clean; `0017_stock_movements.sql` applied to
      the disposable loopback harness `127.0.0.1:55431`; `npm run smoke:db`
      **106 pass / 0 fail**. Audit note (2026-12-20): drizzle-kit loaded the
      gitignored `.env`, and the demo database `127.0.0.1:55433` also recorded
      migration `0016_operational_alerts` (journal id 18,
      2026-12-20T16:35:32Z) and migration `0017_stock_movements` (journal id
      19, 2026-12-20T16:55:36Z); both tables contain 0 rows, and the loopback
      harness `127.0.0.1:55431` remained the live-test target. System Chrome
      on loopback `127.0.0.1:13006` with
      synthetic data showed RTL and no document overflow at 320/390/1440, 0
      axe WCAG 2.2 AA violations at each width on both the inventory and order
      slip ledger sections, read-only cards (0 buttons/forms), a keyboard-focusable
      inventory ledger table region and the order ledger hidden in print. No
      production migration, deploy, live provider call or push.
- [x] Lint debt: `social-publish-panel.tsx` no longer triggers
      `react-hooks/set-state-in-effect`; `eslint .` reports no errors.
- [x] Migration `commerce/drizzle/0013_social_job_retry_and_media_variants.sql`
      (enum value, two job columns, two image columns, one check).
- [x] Tests: `optimize.test.ts` (3), `social-job-retry.test.ts` (10), two upload
      variant tests, two thumbnail persistence tests, one queue visibility test;
      retry contract added to the worker and offline e2e suites.
      841 tests pass, 0 fail; `tsc --noEmit` exit 0; `npm run lint` clean;
      `drizzle-kit check` clean. The runner's `/healthz` and SIGTERM exit were
      exercised against a local stub.
- [ ] **Unverified:** the 0013 migration was not applied to a database, the
      worker container was not built or started, and the admin queue buttons and
      thumbnail rendering were not opened in a browser.

**Phase 3 deliverables — implemented, 2026-12-14**

- [x] C1 — structured address. `commerce/src/lib/iran-address.ts` (31 provinces,
      curated cities, `composeShippingAddress`); optional `province`/`city` in
      `contracts/storefront.ts` (either key = both required and validated); the
      checkout form uses province/city selects; the idempotency fingerprint
      includes them; the stored `shipping_address` is composed
      `province، city، street`, so no schema change. Postal code is
      `/^[1-9]\d{9}$/` after Persian-digit normalisation.
- [x] C5 — approved fashion vocabulary. `commerce/src/lib/fashion-registry.ts`
      (25 D-031 colours + D-032 codes, three size families, case folding);
      enforced in `validateVariant` and in the matrix Zod contract (request and
      rows); existing rows are never re-validated. The admin matrix generator
      selects colours and sizes only from the registries, and
      `lib/color-palette.ts` derives its names from the registry.
- [x] A9 — admin analytics. `lib/analytics-rules.ts` + `server/services/analytics.ts`:
      revenue split ONLINE/COD over `PAID|PROCESSING|SHIPPED|DELIVERED`, total
      revenue, order count per lifecycle state, low-stock alerts on the
      inventory grid's own threshold, and the top five movers (SQL aggregate
      `listTopSellingProducts`). Rendered on `/admin`.
- [x] C6 — server-side pagination. `lib/pagination.ts` (digit-only parsing,
      10/20/50 allow-list, clamping, `pageHref`); repository windows
      (`limit`/`offset`) + `countProducts`/`countInventory`/`countOrders`;
      `listProductsPage`/`listOrdersPage`/`listInventoryPage`;
      `components/ui/pagination.tsx`; wired into `/admin`, `/admin/orders` and
      `/admin/inventory`.
- [x] Tests (38 new): `lib/iran-address.test.ts` (9), `lib/fashion-registry.test.ts`
      (6), `lib/pagination.test.ts` (9), `lib/analytics-rules.test.ts` (7),
      `server/services/admin-analytics.test.ts` (7). Full suite 879 pass, 0 fail;
      `tsc --noEmit` exit 0; `npm run lint` clean; no migration was added, so
      `drizzle-kit check` is unchanged and consistent.
- [ ] **Unverified:** no browser review of the new admin cards, pager, checkout
      selects or the matrix generator; no live-database run for this phase.

**Phase 4 deliverables — implemented, 2026-12-14**

- [x] A6 — Bale and Eitaa channels. `commerce/src/lib/social-copy.ts` (four
      channels + labels + caps), `commerce/src/db/schema/enums.ts`
      (`social_channel` = INSTAGRAM, TELEGRAM, BALE, EITAA), and the schedule
      form offers all four.
- [x] A6 — `commerce/src/lib/social-channel-api.ts`: per-channel specs and
      `buildChannelRequest` (pure request descriptor). Bale = Telegram-compatible
      (`tapi.bale.ai`, path token, `sendPhoto` + `reply_markup.inline_keyboard`);
      Eitaa = Eitaayar (`eitaayar.ir/api/app/...`, body token, `file` field, no
      inline keyboard → action links become a trailing text line). Caps:
      Telegram/Bale 4 096/1 024, Eitaa 2 000/1 000 (conservative, documented).
      Only `https:` button targets survive.
- [x] A6 — `commerce/src/server/social-channel-sandbox.ts`: deterministic
      `mock-<channel>-<hash>` receipt, no socket; a live flag fails closed with
      `live send is not enabled for this channel`.
- [x] A6 — `commerce/src/server/social-job-dispatch.ts` routes BALE/EITAA to the
      sandbox (product-based caption, primary image, buy link, chat id from
      `SOCIAL_BALE_CHAT_ID` / `SOCIAL_EITAA_CHAT_ID`); TELEGRAM/INSTAGRAM keep
      the D-196 ledger. Missing reader/product or a non-PUBLISHED product is a
      FAILED job. The dispatch endpoint passes its repository for the read.
      Retry, backoff, dead-letter and the stock guard apply unchanged.
- [x] C7 — `commerce/src/lib/caption-variants.ts`: FEATURE / STYLING / SCARCITY
      angles chosen by `(iteration - 1) mod 3`, deterministic, no randomness and
      no model call; neighbouring iterations never share an angle; a retry
      repeats its own text. `socialCaptionVariantsAction` plus the admin panel
      section show the three variants and the angle the next cycle posts.
- [x] Migration `commerce/drizzle/0014_bale_eitaa_channels.sql` — generated and
      inspected: exactly two `ALTER TYPE … ADD VALUE` statements, no duplicate
      `CREATE TYPE`; journal tag renamed; `drizzle-kit check` clean. NOT applied
      to any database.
- [x] Tests (27 new): `lib/social-channel-api.test.ts` (11),
      `lib/caption-variants.test.ts` (9), `server/social-job-sandbox.test.ts`
      (7, including a real worker run that completes a Bale job). Full suite 906
      pass, 0 fail; `tsc --noEmit` exit 0; `npm run lint` clean.
- [ ] **Unverified:** no browser review of the variant cards or the four-channel
      schedule list; no live Bale/Eitaa call (by design); 0014 not applied. The
      provider payloads follow the published API docs, not an observed live
      response. Transactional email and account/OTP checkout remain open.

### D-199 — 360° product spin viewer and merchant batch uploader — completed, 2026-12-18

Decision record: `DECISIONS.md` D-199. Local completion only; no deployment,
credential or production migration (D-045/D-139 unchanged).

- [x] **Storefront viewer.** `Product360Viewer` shows ordered frames with
drag/touch, inertia, wheel/keyboard stepping and a frame counter; the PDP
offers the 360° tab only when more than one frame exists. Seeded
`shomiz-abrishami-yaghe-gard` serves the 24-frame sample (`seed-media/spin/tshirt-aqua`).
- [x] **Schema and API contracts.** `products.spin_frames` (`jsonb`, nullable),
migration `commerce/drizzle/0015_product_spin_frames.sql`, repository
read/write support, and create-payload validation of contiguous
`/media/spin/<slug>/frame-NN.webp` URLs.
- [x] **Merchant batch uploader.** Admin create/edit forms accept 12–36
JPEG/WebP frames (max 5 MB each), order them by numeric-aware filename, require
4:5 within 2%, and store centre-cropped 1200×1500 WebP files as
`seed-media/spin/<slug>/frame-01…36.webp`.
- [x] **Atomic replacement and collision guard.** Frames are validated and
rendered before writing; storage uses a sibling staging folder and backup swap
so a failed replacement restores the previous sequence and leaves no partial
writes. Create-mode uploads return `409 SLUG_TAKEN` when the slug already
exists.
- [x] **Public edge and errors.** Admin upload requires a session (401 without
it); public `/media/spin/…` accepts only a safe slug and `frame-01…36.webp`
(404 otherwise). Rejections show clear Persian errors naming the file/count and
leave disk/DB unchanged.
- [x] **Browser verification.** System Chrome checks passed for desktop and
375 px mobile create/edit, 12- and 24-frame uploads, filename order, preview,
reload persistence, 24→12 replacement with stale-frame cleanup, storefront tab
and frame sequence, rejected 11/37 frames, PNG/text/corrupt/4:5-mismatch files,
401 unauthenticated upload, 409 slug collision and 404 public-edge cases.
- [x] **Tests and gates.** Focused unit tests added for ordering, contract,
staging/backup preservation, storage failure, collision and public edge. Final
local gates: 936 unit tests pass, 0 fail; typecheck, lint and db:check exit 0;
`scripts/check-storefront-e2e.mjs` 102 pass, 0 fail.
- [ ] **Unverified:** production migration/deployment and non-local media
storage remain owner-gated; no external payment, SMS or provider call was made.


### D-197 Phase 1 — exact bundle-bound single-shot scheduled Telegram/Instagram publishing — implemented, 2026-12-20

Decision record: `DECISIONS.md` D-197 Phase 1 amendment. Local implementation
only; no deployment, credential, live provider call or production migration.

- [x] **Exact bundle binding.** `commerce/src/db/schema/social-publish-jobs.ts`
      adds nullable `bundle_id`; migration
      `commerce/drizzle/0018_social_publish_job_bundle.sql` is generated for the
      column and `drizzle-kit check` passes offline. The migration is **not
      applied** to any database. Job records/views carry `bundleId` in both
      repositories.
- [x] **Stage → approve → enqueue.** `scheduleApprovedSocialPostAction` stages
      at the intended future slot, re-stages to verify the reviewed bundle,
      calls canonical `approve` without `dispatch`, and inserts the job with the
      exact bundle id. `approveScheduledSocialPublication` is covered by an
      offline fake runner that proves no dispatch action is sent.
- [x] **Channel-scoped dispatch.** `local/canonical/social_publish_local.py`
      accepts an optional `channel` (`telegram`/`instagram`) on dispatch; only
      that channel is sent while the other remains `NOT_STARTED` for its own
      job. Existing locking, receipts, slot grace, snapshot drift and
      two-channel default behavior are preserved.
- [x] **Scheduler inputs.** `commerce/src/server/social-publish-inputs.ts`
      rebuilds current product/media inputs by approved content hash and supplies
      local media paths; the dispatcher passes them to canonical dispatch so
      `SNAPSHOT_DRIFT` and local media handling are not skipped. Missing bundle,
      missing approval, missing image or missing current inputs fail closed.
- [x] **UI.** `SocialScheduleFields` exposes only Telegram/Instagram and hides
      recurrence for Phase 1; scheduling requires the exact staged snapshot and
      the approval checkbox, shows Tehran time/UTC and selected channel, and the
      misleading C7 next-cycle claim is removed. Immediate publish remains
      available through its existing approval gate.
- [x] **Focused verification (offline):** TypeScript focused suites **100 pass /
      0 fail** (dispatcher, inputs, schedule service/actions, worker, retry,
      sandbox, panel/schedule components, publish bridge); Python
      `local.tests.test_social_publish_local` **32 pass / 0 fail**; `npm run
      typecheck`, `npm run lint`, and offline `npm run db:check` exit 0; no broad
      suite, live-DB test or migration was run.
- [ ] **Unverified / deferred:** migration 0018 was not applied to the demo or
      harness database; no live Telegram/Instagram call was made; Telegram and
      Instagram recurrence remains disabled in the approved scheduling path
      (legacy recurrence rows and Bale/Eitaa behavior were not changed); social
      workspace, editable drafts and AI-path changes remain out of scope.

### D-197 Phase 2 — social workspace and revision-bound approval — implemented, 2026-12-21

Decision record: `DECISIONS.md` D-197 Phase 2 amendment. Local implementation
only; no deployment, credential, live provider call or production migration.

- [x] **Editable draft table.** `commerce/src/db/schema/social-drafts.ts` adds
      `commerce.social_drafts`; migration
      `commerce/drizzle/0019_colorful_carmella_uniscione.sql` is generated and
      `drizzle-kit check` passes offline. One draft per `(product_id, channel)`;
      staging and approval are all-or-nothing pairs, both checked against
      `revision`.
- [x] **Approval binding.** `revision` is the unit of approval. An edit bumps it
      and clears `staged_*`/`approved_*` in one statement
      (`updateSocialDraftContent`), and scheduling requires
      `approved_revision = revision` plus the slot the bundle was built for. An
      approval therefore cannot survive an edit.
- [x] **One channel per job, from the draft.** `scheduleSocialDraft` reads
      `draft.channel` and takes no channel from the request, so a Telegram draft
      cannot be scheduled onto Instagram. The job carries the exact
      `bundle_id`; `approveScheduledSocialPublication` still never dispatches.
- [x] **Duplicate guard.** One live publication per product/channel/instant,
      keyed on channel and instant rather than bundle id, so an edited version
      cannot be stacked on a queued minute and sent twice.
- [x] **Workspace UI.** `/admin/social` lists drafts with revision and approval
      state; `/admin/social/[id]` edits the text, previews the exact stored
      version, runs stage → approve → schedule, and shows the channel queue. The
      nav gains «انتشار شبکه‌های اجتماعی». The product page panel is unchanged.
- [x] **Publication history in the workspace.** Each row on `/admin/social`
      carries that draft's history, projected from the stored
      `social_publish_jobs` rows by `summariseJobHistory`
      (`commerce/src/lib/social-job-log.ts`): counts per lifecycle group
      (queued / completed / failed / stopped), the newest row's status and Tehran
      time, and the diagnostic of a failed one. It reads every draft's rows in
      ONE query (`listSocialPublishJobsForProducts`), renders through
      `SocialDraftHistoryLine`, and fabricates nothing: a draft with no rows says
      so. No worker, adapter or external call is involved.
- [x] **Deterministic seed.** A new draft is seeded from the existing B7 mock
      renderer (`runCopyPreview`, provider `mock`, sealed network); the text is
      then the merchant's own, sent verbatim with a merchant-authored `source`
      block. No [redacted] or paid provider is required.
- [x] **Focused verification (offline):** draft-rules, draft-service,
      draft-action and editor-markup suites **52 pass / 0 fail**; history rules
      and rendering **22 pass / 0 fail** (17 in `social-job-log`, 5 in the
      history component); repository-wide `npm test` **1143 pass / 0 fail**;
      Python
      `local.tests.test_social_publish_local` **32 pass / 0 fail**; `npm run
      typecheck`, `npm run lint` and offline `npm run db:check` exit 0.
- [x] **Local browser walk-through (harness only).** On `http://127.0.0.1:13002`
      using the existing development quick-login: created a draft, staged it at
      a future Tehran slot, approved it, scheduled it (one `PENDING` job with the
      exact bundle and channel), then edited the text and confirmed the approval
      cleared and scheduling disabled. The walk-through found and fixed a
      millisecond-format mismatch that made an approved draft un-schedulable. The
      workspace row now also renders that draft's history
      («تاریخچه (۱): ۱ در انتظار · آخرین: در انتظار»); a completed or failed row
      could not be produced live because that would require running the worker or
      fabricating a job, so those two states are covered by the component suite
      instead.
- [ ] **Unverified / deferred:** migration 0019 was applied ONLY to the isolated
      harness `127.0.0.1:55431` (and the schema-only `drizzle` journal there);
      the demo (`55433`), staging and production databases were not contacted.
      No live Telegram/Instagram call was made and no real adapter was invoked.
      Recurrence remains unavailable for Telegram/Instagram, and Bale/Eitaa keep
      their existing sandbox path. The workspace has no approval-revocation
      action beyond editing the text.

### D-197 Phase 3 — delivery honesty, operable queue, and scheduling wiring — implemented, 2026-12-22

Decision record: `DECISIONS.md` D-197 Phase 3 amendment. Local implementation
only; no deployment, credential, live provider call or production migration.

- [x] **Persisted delivery marker.** `commerce.social_publish_jobs` gains
      `delivery_mode` (`mock` | `live`, NULL = unknown) through
      `commerce/drizzle/0020_lethal_spitfire.sql`. The dispatcher reports the mode
      from the same gates the bridge reads (flag AND credential); the worker
      stores it on the completion. History is never re-derived from the current
      environment flag, so a later flag flip cannot rewrite what a past row means.
- [x] **Labels never claim a mock is a publication.** `socialJobStatusLabel` maps
      a mock completion to «ثبت آزمایشی», a live one to «منتشر شد», and a
      completion with no recorded mode to «ثبتشده (نامشخص)». The queue, the
      history line (`summariseJobHistory` now splits completions by delivery) and
      the operator job log all read it.
- [x] **Persistent delivery banner.** `DeliveryBanner` +
      `deliveryModeSummary()` render on both workspace pages from the server's own
      gates; it prints the mode only — no token, no chat id, no URL.
- [x] **Draft deletion is guarded.** `deleteSocialDraft` refuses while the same
      product/channel has a `PENDING` or `RUNNING` job, with a Persian message
      naming both ways forward, and never cancels the job as a side effect.
      Deletion stays hard for drafts without a live job.
- [x] **Queue actions are wired.** The draft editor passes cancel/retry/dismiss to
      `SocialPublishQueue`, re-reads the queue through `listSocialPublicationJobsAction`
      after each action and reports a Persian success or error. The component now
      renders a button ONLY when its handler exists, so an unavailable action is
      absent rather than dead.
- [x] **Approved drafts are schedulable after reload.** The schedule fields are
      hydrated from the stored staged slot on first render, and a slot that has
      simply passed is named as such instead of being reported as a mismatch.
- [x] **Scheduler wiring documented, not started.** The runner's default endpoint
      moves from port 3000 (the control plane) to the commerce dev port 13002;
      `SOCIAL_JOBS_DISPATCH_TOKEN` and `SOCIAL_JOBS_DISPATCH_URL` are documented in
      `.env.example` with no values. No token was set and the runner was not
      started.
- [x] **Raw codes become Persian sentences.** `describeJobFailure` maps the
      publishing path's codes (`SLOT_PASSED`, `SNAPSHOT_DRIFT`,
      `SOCIAL_DISPATCH_NOT_CONFIGURED`, …) to merchant sentences while keeping the
      code and the stored diagnostic as subordinate text. Longest code wins, so
      `SOCIAL_DISPATCH_NOT_CONFIGURED` is not read as `NOT_CONFIGURED`.
- [x] **UI and consistency.** The editor's hand-rolled state pill is the shared
      `Badge`; raw Latin enums leave the workspace rows; the queue uses
      `formatCountFa`; textareas carry `dir="auto"`; the scheduler is a responsive
      grid (channel/date/time stack cleanly at 393 px with no horizontal
      overflow); a disabled primary loses its fill; `/admin/social` gains a
      `loading.tsx`; the workspace drops «ارسال اکنون» (it had no such action);
      the approval card moves above the edit form (347 px instead of ~1,100 px
      from the top); the SEO/ratio block collapses into «تنظیمات تکمیلی»; the
      duplicated product title and the repeated product-status wording are gone.
- [x] **Selector marks existing drafts.** The create form receives
      `takenChannels`, labels a taken pair («— پیشنویس تلگرام دارد»), disables it,
      starts on the first free product and explains a blocked pair. The rule stays
      per (product, channel).
- [x] **Image ownership at save time.** `updateSocialDraft` checks that every
      selected image belongs to the product's gallery and refuses with a Persian
      message before anything is written; the revision model is unchanged, so an
      edit still invalidates the approval.
- [x] **Verification.** Repository-wide `npm test` **1194 pass / 0 fail**;
      `npm run typecheck`, `npm run lint`, `npm run db:check` and `npm run build`
      exit 0 (build warnings are pre-existing, in `instrumentation.ts` and
      `media/*`). Migration `0020` was applied ONLY to the harness
      `127.0.0.1:55431`; the three existing jobs (including the pending
      `f80e8dd5…`) are byte-identical afterwards with `delivery_mode` NULL.
      Browser walk-through of both pages on `13002` (desktop and 393 px) with no
      publishing action performed.
- [ ] **Unverified / deferred:** no real send (flags stay false, no credential
      used), the scheduler was not started, no queued job was dispatched, and the
      dispatch endpoint still refuses without a configured token. The product
      page's `SocialPublishPanel` remains a second, older approval surface.



### D-197 Phase 4 — workspace sole approval surface, legacy cleanup and controlled mock dispatch rehearsal — implemented, 2026-12-22

Decision record: `DECISIONS.md` D-197 Phase 4 amendment. Local implementation
only; no deployment, live provider call, production migration, commit or push.

- [x] **Single approval surface and dead-code removal.**
      `commerce/src/app/admin/products/[id]/edit/page.tsx` no longer imports or
      mounts `SocialPublishPanel` and no longer reads the product gallery for
      it. The legacy component, its preview helper, the panel-only server
      actions and the in-memory staged-publication session were removed
      (`social-publish-panel.tsx`, `social-publish-preview.tsx`,
      `server/actions/social-publish.ts`, `server/social-publish-session.ts`)
      together with their panel-only tests and the now-unused
      `buildStageRequest` helper. Shared draft, scheduling, approval, bundle,
      dispatcher, worker and adapter code used by `/admin/social` is retained.
      `ProductEditForm` and its `CopyPreviewPanel` remain; the copy-preview
      brief is still remembered for that panel. The workspace
      `/admin/social` is the sole normal approval and publishing path.
      `commerce/src/__tests__/product-edit-social-workspace.test.ts` pins the
      removal.
- [x] **Controlled mock dispatch rehearsal.** One disposable Instagram job
      (`908653d8-1cfc-42ea-bf2e-3482be655048`) was created through
      `createSocialDraft` → `updateSocialDraft` → `stageSocialDraft` →
      `approveSocialDraft` → `scheduleSocialDraft` at
      `2026-12-22T11:19:00Z` (14:49 Tehran), using the deterministic B7 seed
      and a clearly marked `LOCAL REHEARSAL — mock dispatch` draft. Both live
      flags stayed false. A throwaway token was injected into the server and the
      one-shot runner, `npm run scheduler:social-jobs -- --once` reported
      `claimed=1 completed=1`, and the job finished `COMPLETED` with
      `delivery_mode='mock'`; the canonical ledger recorded the Instagram mock
      receipt `MOCK_PUB_2` and left Telegram `NOT_STARTED`. The preserved job
      `f80e8dd5-3845-4b8b-8089-8755c98e5bd4` remained byte-identical (row hash
      `2cdadabe3af698202ef25c56690bab0d260af55cf50b4c4fb063a072d6dd0d85`).
      The one-shot runner exited, the server was restarted without the token,
      and the token file was removed. The rehearsal draft and job remain as
      evidence; the throwaway draft is `fc2447d1-db19-4348-95f8-5a2da15c705b`
      (product `7f84624a-bf7c-445c-80cb-24af597ff420`, Instagram revision 2).
- [x] **Verification.** Product edit page browser check showed no
      `data-testid="social-publish"` and no immediate-publish heading while the
      edit form and copy preview remained. Focused and repository-wide tests,
      typecheck, lint and build were run after the change (exact counts in the
      completion report). No scheduler was left running and no live external
      API was contacted.
- [ ] **Unverified / deferred:** no live Telegram/Instagram send; the `55433`
      demo database was not contacted; migration `0020` was already applied to
      the harness in Phase 3 and no new migration was added here. The preserved
      pending job `f80e8dd5-3845-4b8b-8089-8755c98e5bd4` remains intentionally
      `PENDING` at `2026-12-23T09:00:00Z` (12:30 Tehran), attempts 0,
      `delivery_mode` null, pending an explicit operator decision; it must not
      be treated as successfully scheduled live publishing. Dispatch after
      `2026-12-23T09:15:00Z` exceeds `SLOT_GRACE=15 minutes` and would be
      refused as `SLOT_PASSED`; no dispatch was performed here.



### D-200 — Owner-authorized Telegram live canary (three posts) — completed, 2026-12-22

Decision record: `DECISIONS.md` D-200. Runbook:
`docs/runbooks/social-telegram-manual-publishing.md`.

- [x] **Three real Telegram posts sent through the normal path.** Owner
      authorization covered exactly three posts at T0 `2026-12-22T13:37:00Z`
      (17:07 Tehran), slots 17:12 / 17:17 / 17:22 Tehran. Jobs
      `8490c8c0-ff11-4241-96fd-5a60000ddfe1` (rev 5, message_id 8),
      `38586e39-0d86-4d94-985c-1421797d9215` (rev 6, message_id 9) and
      `06687386-283c-4ffb-b066-b4e654b93185` (rev 7, message_id 10) finished
      `COMPLETED` with `delivery_mode='live'`; ledger records `PUBLISHED`.
      Instagram stayed disabled.
- [x] **Kill-switch completed.** Temporary token deleted, normal server
      restarted from `.env`, both live flags false, mock banner restored,
      tokenless dispatch returns 503 `SOCIAL_DISPATCH_NOT_CONFIGURED`, no
      scheduler running.
- [x] **Preserved Dec 23 job decision recorded.** `f80e8dd5-3845-4b8b-8089-8755c98e5bd4`
      remains intentionally `PENDING`, `attempts=0`, `delivery_mode` null,
      schedule/bundle/`updated_at` unchanged. It is not an approved product
      publication and must not be dispatched; let it expire (after 12:45
      Tehran dispatch would be refused as `SLOT_PASSED`). Any cleanup is a
      separate explicit owner action.
- [x] **Manual publishing runbook and checklist written**
      (`docs/runbooks/social-telegram-manual-publishing.md`): scope,
      pre-publish checklist, exact procedure, failure handling, evidence
      template, and the future persistent-scheduler design note.
- [ ] **Next owner gate:** approve or reject the first real-product manual
      pilot (product, exact copy, media, exact scheduled time) before any new
      post. No post was sent in this documentation task. Persistent scheduler
      is NOT implemented or enabled.



## PRODUCT_CATALOG_PILOT — 2026-12-22 (completed, D-201)

Six real-photo women's manteau products were created in `DRAFT` through the
normal catalog services in the local harness (`127.0.0.1:55431`). All images are
real downloaded Wikimedia Commons photographs (Museum Rotterdam collection,
CC BY-SA 3.0), stored in gitignored local media storage; none was AI-generated,
hotlinked or reused. Full source URLs, licenses, dimensions, SHA-256 values,
stock and variant details: `DECISIONS.md` D-201 `PRODUCT_CATALOG_PILOT`.

- [x] Category `manto` («مانتو») created.
- [x] `2f6e1cf2-ef6e-4230-a4d4-65916d67c453` — مانتو تابستانی نخی — DRAFT —
      1,680,000 — S:4/M:6/L:3.
- [x] `244a3313-405d-4ec5-909e-fdc15eb01266` — مانتو کمر بسته کتان — DRAFT —
      1,890,000 — S:3/M:5/L:2.
- [x] `df391018-ccc5-4380-aa8e-90fb88bc0cc7` — مانتو مجلسی مشکی — DRAFT —
      2,450,000 — S:2/M:4/L:2.
- [x] `a1ad48b9-5467-4d55-a722-54bc84c483c4` — مانتو بلند چهارخانه — DRAFT —
      2,290,000 — S:3/M:4/L:3.
- [x] `20b8574a-acec-41f8-9948-e9a09f613fb7` — مانتو کوتاه سرمه‌ای — DRAFT —
      1,950,000 — S:4/M:5/L:2.
- [x] `002e5049-1b36-4e35-b1fb-ecbce03fa380` — مانتو تویید قهوه‌ای — DRAFT —
      2,150,000 — S:3/M:6/L:4.
- [x] Existing product `7f84624a-bf7c-445c-80cb-24af597ff420` title corrected to
      «مانتو کتان» and test description replaced; price/stock/variants/slug/
      media unchanged.
- [x] No social draft, approval, schedule or post was created for any product.
- [ ] Owner review of the draft catalog and selection of the first pilot
      product (exact copy, media, scheduled time) before any further step.

## OLD_JOB_CLEANUP — 2026-12-22 (completed, D-201)

- [x] Pre-verified job `f80e8dd5-3845-4b8b-8089-8755c98e5bd4`: PENDING, TELEGRAM,
      attempts 0, delivery_mode null, scheduled `2026-12-23T09:00:00Z`, bundle
      `social-bundle|543d543ff79fdac0a9b79cef6e0269e4`.
- [x] Cancelled only that job through the guarded `cancelSocialPublication`
      service at `2026-12-22T15:02:34.028Z`; no dispatch.
- [x] Post-state verified: `CANCELLED`, attempts 0, delivery_mode null, zero
      ledger mentions, no new Telegram message_id, no outbox row.
- [x] Three canary jobs and all other historical jobs unchanged. Full evidence:
      `DECISIONS.md` D-201 `OLD_JOB_CLEANUP`.


### D-202 — Seven-product Telegram publishing batch — completed, 2026-12-22

Decision record: `DECISIONS.md` D-202. Runbook evidence:
`docs/runbooks/social-telegram-manual-publishing.md` §I.

- [x] **Owner-authorized batch: exactly 7 Telegram posts, one per product, at
      2-minute slots.** T0 `2026-12-22T15:38:00Z` (19:08 Tehran); slots
      19:10–19:22 Tehran. Existing product «مانتو کتان» remains PUBLISHED; all
      6 pilot products were published through the normal product-update flow
      before drafting. No price/stock/variant/image edits.
- [x] **Drafts and approvals.** «مانتو کتان» Telegram draft advanced to
      revision 9 (canary revision 7 not reused); each pilot got a new Telegram
      draft at revision 2; all 7 were staged and approved at the exact revision
      before scheduling.
- [x] **Seven live posts completed.** Jobs
      `955c8849-…`, `adb27943-…`, `a8ca2084-…`, `9d1096f0-…`, `9fd082f5-…`,
      `e3231f3c-…`, `90ed107e-…` are `COMPLETED`, `delivery_mode='live'`,
      `attempts=0`, with Telegram message IDs **11–17** (exactly seven; no
      eighth). All runner passes reported `claimed=1 completed=1`.
- [x] **Corrections recorded.** Post 1 copy uses visible blue colour «آبی» from
      its primary image instead of catalog colour «مشکی»; post 3 fabric bullet
      uses verified «نخ (پنبه)». Photo attributions were included for the six
      Wikimedia Commons pilot images; the existing image has no recorded
      attribution and was omitted.
- [x] **Kill-switch verified.** Normal mock server restored on
      `127.0.0.1:13002`; `/healthz` 200; mock banner active; both live flags
      false; token file deleted; tokenless dispatch 503; no scheduler; no
      active jobs; preserved Dec 23 job remains `CANCELLED`, `attempts=0`,
      `delivery_mode=null`; canary jobs remain live with message IDs 8–10;
      no Instagram job/message created.
- [ ] **Next owner gate:** no further post is authorized. Any next publication
      requires a separate owner-approved copy, media and slot.



### D-203 — Website and Telegram order buttons on social posts — implemented and verified, 2026-12-22

Decision record: `DECISIONS.md` D-203. Runbook:
`docs/runbooks/social-telegram-manual-publishing.md` §J. No real post was sent
in this task; both live flags stayed false and no scheduler was started.

- [x] **Two real Telegram inline buttons, never caption text URLs.**
      `🛍️ خرید از سایت` opens `${PUBLIC_SITE_URL}/products/<encoded slug>`;
      `💬 سفارش در تلگرام` opens
      `https://t.me/<TELEGRAM_ADMIN_USERNAME>`. One row, website first,
      Telegram order second. No `inline_keyboard` key when neither is valid.
- [x] **Clean environment configuration.**
      `PUBLIC_SITE_URL` requires HTTPS and a public domain; trailing slashes
      are normalized, path prefixes kept, and `localhost`, loopback/private
      IPs and IP literals refused. `TELEGRAM_ADMIN_USERNAME` normalizes a
      leading `@` and enforces a conservative 5–32 character username rule.
      Missing/invalid omits only its own button with a Persian warning; the
      post still succeeds. Legacy `SOCIAL_STORE_BASE_URL` is only a fallback
      when `PUBLIC_SITE_URL` is empty, validated by the same rule.
- [x] **Stage request and canonical payload.** TypeScript sends explicit
      `channels.telegram.inline_keyboard` plus top-level `purchase_url` and
      `telegram_admin_url`; Python `social_publish_local.build_payload` stores
      the keyboard in the bundle snapshot and pins/validates each button URL.
      No `social_bundle_proposal.v1` schema change was needed.
- [x] **Mock and live transport.** Mock adapter records
      `reply_markup.inline_keyboard`; live photo/text refs forward it and the
      live multipart transport sends it as JSON. Album follow-up CTA behavior
      is unchanged. Instagram payload is untouched and disabled.
- [x] **Admin preview and warnings.** Telegram draft preview shows both
      labels and exact URLs, warnings, restage requirement, and mock/live
      distinction; workspace shows configuration warnings. Instagram drafts
      render no Telegram preview.
- [x] **Restaging rule surfaced and tested.** Buttons are part of
      `bundle_key`; changing either config variable after staging changes the
      bundle id and scheduling refuses with `CONFLICT` until re-stage and
      re-approve.
- [x] **Historical bundles/jobs unchanged.** Button-less historical payloads
      remain schema-valid and `snapshot_view` returns `[]`; existing jobs with
      message IDs 8–17 and the preserved cancelled job were not touched. DB
      check: 14 jobs, 0 active; Telegram revision 9 and Instagram revision 2
      unchanged.
- [x] **Example env and docs.** `commerce/.env.example` documents
      `PUBLIC_SITE_URL`, `TELEGRAM_ADMIN_USERNAME`, and the legacy fallback;
      runbook updated with button checks and restaging rule.
- [x] **Checks.** TypeScript: 88 focused tests and 1217 full tests pass,
      typecheck and lint pass. Python: 220 tests pass (2 skipped; focused 49
      pass). Local harness `/healthz` 200; normal mock page shows mock banner
      and both missing-config warnings; invalid localhost/`-bad` config shows
      invalid warnings and no buttons; temporary test-only config shows both
      buttons with exact URLs and no warnings; restored server shows mock
      banner, warnings, tokenless dispatch 503, no scheduler.
- [ ] **Owner gate before any canary:** owner must confirm real
      `PUBLIC_SITE_URL`, real `TELEGRAM_ADMIN_USERNAME`, exact test product
      and exact scheduled time. No Telegram post was sent; do not send until
      confirmed in the manual runbook one-post procedure.



### D-204 — Visual Telegram buttons canary (3 posts) — completed and verified, 2026-12-22

Decision record: `DECISIONS.md` D-204. Runbook:
`docs/runbooks/social-telegram-manual-publishing.md` §K. Exactly 3 live test
posts were sent (Telegram message IDs 18, 19, 20), 2 minutes apart; no fourth
post, no deploy, Instagram disabled.

- [x] **Test-only placeholders (NOT production):** temporarily used
      `PUBLIC_SITE_URL=https://example.com` and
      `TELEGRAM_ADMIN_USERNAME=@shoplifske` in the live server window only.
      They were never written to `.env` or any tracked config, were absent
      after the kill-switch, and are not production configuration.
- [x] **New draft revisions:** existing drafts advanced 9→10, 2→3, 2→3;
      previous approved D-202 copy reused with «تست دکمه‌های خرید» inserted
      after the title; existing primary image used.
- [x] **Staging/approval/preview:** staged and approved exact revisions;
      workspace mock banner/no warnings and all three draft previews showed
      both exact buttons/URLs and no warnings with placeholders; staged
      proposal snapshots matched.
- [x] **Slots and jobs:** T0 `2026-12-22T16:45:00Z` (scheduling call recorded
      `16:44:59.977Z`); slots 16:47/16:49/16:51 UTC (20:17/20:19/20:21
      Tehran). Jobs `d01a6442-a0bd-447a-846c-81ce00ecc987`,
      `2bafe535-b2ff-4827-93d8-26f00d6807d7`,
      `0644eecc-7f54-4f82-8dc9-fddd9be28961` created PENDING with attempts
      0 and `delivery_mode=null`.
- [x] **3 live sends:** one-shot runner reported `claimed=1 completed=1` each
      time; message IDs **18, 19, 20**; all 3 jobs `COMPLETED`, `live`,
      attempts 0, no error; ledger `PUBLISHED` transitions succeeded.
- [x] **Buttons verified from ledger payloads:** each staged snapshot, link
      payload, and queued publish payload had `🛍️ خرید از سایت` →
      `https://example.com/products/<slug>` and `💬 سفارش در تلگرام` →
      `https://t.me/shoplifske` in the exact order. No direct Telegram API
      call was made; owner visual check is the final client-side confirmation.
- [x] **Kill-switch:** live server stopped; normal server restored from `.env`
      with mock banner; token file `/tmp/social_dispatch_token.txt` deleted;
      tokenless dispatch 503 `SOCIAL_DISPATCH_NOT_CONFIGURED`; both live flags
      false; placeholders/token absent from `.env`; no scheduler; DB only
      55431; 17 jobs / 0 active; preserved Dec 23 digest unchanged; historical
      message IDs 8–17 and Instagram untouched.
- [x] **Checks:** `git diff --check`, `npm run test:build`, focused social
      tests 89/89, `npm run typecheck`, `npm run lint`, full `npm test`
      1218/1218, Python relevant suites 220 OK (2 skipped) all passed.
- [ ] **Owner visual check:** open the 3 newest Telegram posts (message IDs
      18, 19, 20) and confirm both buttons render below each post and are
      clickable. No additional post is authorized.
- [ ] **Production gate:** deploy the real site publicly, replace the
      placeholders with the real `PUBLIC_SITE_URL` and real admin username,
      re-stage/re-approve affected drafts (buttons are in the bundle key),
      then run a new approved real-button canary.

### D-205 — Seller panel plan — phases 0–7 (phases 0–3 done; Phase 4 done; 5–7 planned), 2026-12-23

Decision record: `DECISIONS.md` D-205. Plan:
`docs/roadmap/SELLER_PANEL_PLAN.md`. Status: **Phases 0–2 DONE (2026-12-23);
Phase 3 UNBLOCKED SCOPE DONE (2026-12-23) — the OD-P3-1..4 parts remain open
and blocked; Phase 4 DONE (2026-12-24); Phases 5–7 NOT started.**

- [x] **Phase 0 — Role infrastructure** (2–3 days): `sellers` table +
      `seller_id` columns + `SELLER` role; seller login (mobile/password) +
      penetration test: Seller A must not see Seller B's products.
      Output: a test seller can log in and see only own data.
      **DONE 2026-12-23** — migration `0021_seller_panel_phase0.sql` applied to
      the loopback harness only (`127.0.0.1:55431`, never 55433); `/seller/login`
      + a minimal `/seller` landing, own cookie `commerce_seller_session` /
      7-day expiry / `SELLER_SESSION_SECRET`, separate guard re-reading the live
      seller row (ACTIVE `SELLER` only); harness-only helper
      `npm run seller:create`; isolation proved offline (27/27) and live
      PostgreSQL (5/5); full suite 1245/1245. Details: `DECISIONS.md` D-205
      Phase 0 amendment. No admin panel change; both live flags false; no post,
      no deploy.
- [x] **Phase 1 — Dashboard + profile** (3–4 days): readable `/seller`
      dashboard + `/seller/onboarding` + `/seller/settings`.
      Output: seller logs in, completes shop profile, sees today's sales.
      **DONE 2026-12-23** — migration `0022_seller_phase1_profile.sql`
      applied to the loopback harness without a reset; read-only dashboard
      cards (today's sales / new orders / out-of-stock, own data only),
      own-profile onboarding (name, address, description, optional image via
      `/api/seller/media`), settings + logout, 5-slot bottom nav at ≥48px;
      local-dev quick-login button «ورود سریع (فقط محیط توسعه)» behind all four
      gates (OFF by default). Focused tests 55/55, live Phase 1 4/4 (isolated
      DB), full suite 1273/1273. Details: `DECISIONS.md` D-205 Phase 1
      amendment. No Phase 2+ work; both live flags false; no post.
- [x] **Phase 2 — Products with admin approval** (1 week): seller product
      CRUD + photo upload from phone; `/admin/approvals` queue + rule:
      Draft → owner approval → published.
      Output: seller adds a product, owner approves it, it appears in the
      public storefront.
      **DONE 2026-12-23** — migration `0023_seller_phase2_approval.sql`
      applied to the harness without a reset (DELETE action + review/payload
      columns + one-pending index + rejection check); `/seller/products`,
      `/seller/products/new`, `/seller/products/[id]` (draft form, active
      details + price/stock/delete requests); `/admin/approvals` queue with
      approve/reject + reason; storefront hides unapproved and suspended
      products; focused D-205 tests 81/81, live Phase 2 8/8 (isolated DB),
      full suite 1299/1299, browser flows verified at phone width. Details:
      `DECISIONS.md` D-205 Phase 2 amendment. No Phase 3+ work; both live
      flags false; no post.
- [ ] **Phase 3 — Seller orders** (3–4 days): order list and details (own
      items only) + shipping status change; SMS notification to seller for
      new orders.
      Output: seller sees own order and prepares it for shipping.
      **UNBLOCKED SCOPE DONE 2026-12-23** (SMS still blocked, see below) —
      migration `0024_seller_phase3_item_status.sql` (the closed
      `order_item_seller_status` enum + `order_items.seller_status` NOT NULL
      DEFAULT `'NEW'`, additive, applied to the harness without a reset);
      `/seller/orders` (own-line orders, own quantities) and
      `/seller/orders/[id]` (own lines only; shared facts read-only;
      another seller's / store-owned / unknown order 404s); per-item status
      updates through `updateSellerOrderItemStatusAction` inside
      `withSellerRepository` (the seller id from the verified session;
      ownership in SQL; `NEW → PREPARING → SHIPPED`, one-way, adjacent step
      only; the write touches ONLY the line's status — no order status,
      history, tracking code or stock); bottom-nav «سفارش‌ها» is a real link.
      The Persian UI labels stay OD-P3-1 (open), so the pages show the
      approved canonical code. Details: `DECISIONS.md` D-205 Phase 3
      implementation amendment.
      **SCOPE RECORDED 2026-12-23 (docs only — implementation NOT started).**
      Details: `DECISIONS.md` D-205 Phase 3 amendment. Recorded decisions:
      seller order status is **per order item** (`NEW → PREPARING → SHIPPED`,
      one-way, adjacent step only; it never changes the shared order status,
      its history or tracking); a seller views/updates only own items;
      seller tracking-code editing is **deferred** (the shared
      `orders.tracking_code` must not be overwritten by one seller in a
      multi-seller order — OD-P3-2 chooses the model); seller new-order SMS
      stays **MOCK-only** (trigger: the order's PAID move in the payment
      callback; recipient: `sellers.phone` resolved at dispatch; key:
      `(order_id, seller_id, kind, channel)` — one row per seller); OTP is
      **deferred from Phase 2 and OUT of Phase 3**. **Still blocked until
      the owner decides (OD-P3-1..4):** per-item Persian labels,
      seller-scoped tracking model (tracking-code editing), seller-SMS kind
      id + Persian body (must mirror
      `local/canonical/sms_adapter.py::_BODY_TEMPLATES`, which has no seller
      template), and the OTP phase/provider. Both live flags false; no live
      SMS, payment, deployment or customer-data change.
- [x] **Phase 4 — Social publishing from seller panel** (3 days):
      `/seller/social`: post request → owner's approval queue in
      `/admin/social` (existing system).
      Output: seller submits request; the owner approves/rejects it in the
      existing queue and approval creates/reuses the Telegram draft for the
      existing publisher path (the seller never publishes directly).
      **DONE 2026-12-24 (Telegram-only request + approval hand-off scope)** —
      migration `0025_seller_social_requests.sql` (closed
      `seller_social_request_status` enum, `seller_social_requests` table,
      Telegram channel check, review/reason consistency checks, one-PENDING
      partial unique index); `/seller/social` (own PUBLISHED products with
      images, one Telegram request per product, derived read-only states,
      no withdrawal, no channel picker); dashboard + PUBLISHED-with-image
      product-detail entry points (OD-P4-5); `/admin/social` top pending
      seller-requests queue with approve/reject, 1–1000 character reason,
      safe preview and existing-draft indication; approval creates/reuses
      ONLY the TELEGRAM `social_drafts` row and writes NO
      `social_publish_jobs` row (no staging, ledger approval, scheduling,
      dispatch or provider call); OD-P4-1 labels implemented, OD-P4-2/3/4
      confirmed. **Not in Phase 4:** live publishing/scheduling/dispatch
      (existing `/admin/social` flow remains the sole publisher; both live
      flags false) and any Instagram seller path. Verified: focused Phase 4
      suites 146/146, full `npm test` 1418/1418, live isolated PostgreSQL
      Phase 4 7/7, browser/E2E submit → reject → approve at 360px; details
      `DECISIONS.md` D-205 Phase 4 amendment.
- [ ] **Phase 5 — Finance and settlement** (1 week): `/seller/finance` +
      `/admin/payouts` + automatic commission calculation.
      Output: seller sees net share and requests payout; owner approves it.
- [ ] **Phase 6 — PWA and notifications** (3–4 days): make panel installable
      + Web Push + mobile optimization.
      Output: seller installs the panel on phone like a real app.
- [ ] **Phase 7 — Prepare monthly subscription (after 10 active sellers):**
      plans (Basic / Pro / Pro + AI), feature limits per plan; subscription
      payment via payment gateway.
      Output: panel converted into a SaaS product.

Parallel prerequisite (already known): real public domain + real
`PUBLIC_SITE_URL` and `TELEGRAM_ADMIN_USERNAME`, so Telegram buttons become
real; to be done whenever deploying, unrelated to panel phases.

Test checklist for every phase:

- [ ] Seller A does not see Seller B's products/orders (automated test)
- [ ] Product does not appear in public storefront without admin approval
- [ ] Seller price change is not applied without approval
- [x] Seller publishing request appears in `/admin/social` queue —
      verified D-205 Phase 4 (2026-12-24; PENDING seller requests appear at
      the top of `/admin/social`; approval/rejection happens there and the
      existing draft flow remains the sole publisher)
- [ ] Commission and payout balance calculation is correct
- [ ] Login and photo upload work on a real phone (Android + iPhone)
- [ ] `typecheck`, `lint`, and existing project tests remain green
