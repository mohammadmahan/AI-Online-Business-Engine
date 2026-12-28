# DECISIONS

Decision log for the AI-First Online Business Engine.

Purpose: every architectural and business-relevant decision is recorded
here with its status and source, so that nothing is ever decided
silently (PROJECT_RULES §4). The human owner has final authority over
major decisions (PROJECT_RULES §3).

## Conventions

- IDs are sequential: `D-001`, `D-002`, …
- Status values: `Approved` | `Open` | `Superseded`.
- **Approved** = decided in/through the approved planning documents or
  by the human owner. **Open** = not yet decided; the placeholder does
  not count as a decision.
- Sources reference `MASTER_PLAN.md` / `PROJECT_RULES.md` sections.
- Major architecture changes follow STOP → EXPLAIN → APPROVAL and add a
  new row here.

## Decision index

| ID | Decision | Status |
| --- | --- | --- |
| D-001 | Reusable AI-first engine direction | Approved |
| D-002 | Initial business scope | Approved |
| D-003 | WooCommerce = ecommerce Source of Truth | Approved |
| D-004 | n8n = automation/orchestration layer | Approved |
| D-005 | Notion = Business Operating System (non-transactional) | Approved |
| D-006 | Excel = import/cleanup tool only | Approved |
| D-007 | Freebuff = development/custom-tool layer | Approved |
| D-008 | AI Runtime = provider-neutral AI services within autonomy tiers (D-176 sets local Ollama as the development default) | Approved |
| D-009 | Instagram = initial acquisition/communication channel | Approved |
| D-010 | Currency: numeric Iranian Toman | Approved |
| D-011 | Provenance and missing-data states | Approved |
| D-012 | Integration preference + provider boundaries | Approved |
| D-013 | Documentation set and environment direction | Approved |
| D-014 | Final SKU convention | **Approved** |
| D-015 | Product ID / Variant ID / SKU separation | Approved |
| D-016 | Phase 2 open-decision register | Open |
| D-017 | Product/Variant identifier policy | **Approved** |
| D-018 | Variant-defining attributes | **Approved** |
| D-019 | Controlled-vocabulary governance | **Approved** (registry v1 contents open) |
| D-020 | Size-system policy | **Approved** (size-code gate open) |
| D-021 | Required-field policy | **Approved** |
| D-022 | Product status state machine | **Approved** |
| D-023 | Publication status state machine | **Approved** |
| D-024 | Price model | **Approved** |
| D-025 | Discount model | **Approved** |
| D-026 | Provenance mechanism | **Approved** |
| D-027 | Event-level idempotency | **Approved** |
| D-028 | Excel import contract | **Approved** |
| D-029 | Controlled-vocabulary registry v1 (structure) | **Approved** (concrete values open) |
| D-030 | Size-code governance (O/I/L-safe) | **Approved** (concrete mappings open) |
| D-031 | Business data configuration — Batch 1 (store structure) | **Approved** (2026-09-12, owner) |
| D-032 | Business data configuration — Batch 2 (color/size SKU-code mappings) | **Approved** (2026-09-12, owner; incl. O/I/L-safe code corrections) |
| D-033 | Product Master Excel template — physical workbook contract | **Approved** (2026-09-12, owner) |
| D-034 | WooCommerce identity mapping & mapping registry | **Approved** (2026-09-12, owner) |
| D-035 | Simple vs variable product-type mapping | **Approved** (2026-09-12, owner) |
| D-036 | WooCommerce category mapping | **Approved** (2026-09-12, owner) |
| D-037 | WooCommerce attribute architecture & size-family strategy | **Approved** (2026-09-12, owner) |
| D-038 | WooCommerce price mapping | **Approved** (divergence sub-gate resolved via D-048) |
| D-039 | Lifecycle & publication projection | **Approved** (2026-09-12, owner) |
| D-040 | Media mapping | **Approved** (storage sub-decision open) |
| D-041 | Inventory boundary (Phase 3) | **Approved** (D-016.I remains open) |
| D-042 | Synchronization boundary & n8n responsibility split | **Approved** (2026-09-12, owner) |
| D-043 | WooCommerce API contract (conceptual) | **Approved** (implementation-time verification points) |
| D-044 | Sync idempotency & error handling | **Approved** (2026-09-12, owner) |
| D-045 | Security & credentials boundary | **Approved** (2026-09-12, owner) |
| D-046 | WooCommerce mapping registry (conceptual design) | **Approved** (2026-09-12, owner) |
| D-047 | Field-level sync contract & CRUD contract | **Approved** (2026-09-12, owner) |
| D-048 | Price-sync architecture — canonical-layer projection (D-038 sub-gate resolution) | **Approved** (2026-09-13, owner — Option A) |
| D-049 | Media storage direction | **Approved** (provider deferred to Phase 4) |
| D-050 | Green/Yellow/Red authority matrix for Woo operations | **Approved** (2026-09-12, owner) |
| D-051 | Non-registry attribute representation | **Approved** (2026-09-12, owner) |
| D-052 | Test/sandbox strategy | **Approved** (2026-09-12, owner; execution in Batch 3+) |
| D-053 | Local-first development environment + Local → Staging → Production promotion model | **Approved** (2026-09-13, owner directive) |
| D-054 | Local runtime technology — Docker Compose stack | **Approved** (2026-09-13, owner) |
| D-055 | Canonical project data storage — relational application database (PostgreSQL) | **Approved** (2026-09-13, owner) |
| D-056 | Local media — S3-compatible object-storage emulator (D-049 local equivalent) | **Approved** (2026-09-13, owner) |

## D-001 — Reusable AI-first engine direction

- **Status:** Approved
- **Decision:** Build a reusable, AI-first Online Business Engine:
  correctness, security, simplicity, low cost, modularity, portability,
  observability, automation. Build on existing mature technology; do
  not rebuild mature systems without a strong reason.
- **Rationale:** The goal is the most reliable business system that
  uses AI where AI provides real value — not the most complicated AI
  system.
- **Source:** MASTER_PLAN §1–§2, §17; PROJECT_RULES §1, §5, §44

## D-002 — Initial business scope

- **Status:** Approved
- **Decision:** First implementation is an Iranian online clothing
  business (women's and men's clothing). Market: Iran; language:
  Persian/Farsi; UI: RTL-first; currency: Iranian Toman; product count
  variable and scalable.
- **Rationale:** Concrete first business for the engine; architecture
  must be reusable for other businesses with minimal change.
- **Source:** MASTER_PLAN §1

## D-003 — WooCommerce = ecommerce Source of Truth

- **Status:** Approved
- **Decision:** WooCommerce is the transactional Source of Truth for
  products, variants, SKUs, prices, inventory, orders, customers,
  coupons, and store state. Notion and Excel must not replace it.
- **Rationale:** Mature ecommerce system; transactional integrity,
  inventory, orders, and payments are its core competence.
- **Source:** MASTER_PLAN §3–§4, §7–§8; PROJECT_RULES §5, §12–§13
- **Amendment — owner ruling 2026-10-10 (append-only; this row is NOT rewritten):**
  for the **Fashion E-Commerce track** (D-172) the source of truth is the
  fashion catalog schema defined in `docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md`,
  so this decision is **SUPERSEDED for that track only** — scoped, not erased.
  Every non-fashion surface remains governed by D-003 unchanged, no WooCommerce
  code path, mapping registry or sync contract is removed or disabled, and
  retiring the WooCommerce integration itself is a separate owner decision.
  See D-172 §4.1 (owner rulings G-1/G-2/G-3) and register row 73.

## D-004 — n8n = automation/orchestration layer

- **Status:** Approved
- **Decision:** n8n is the automation/orchestration layer: webhooks,
  scheduled jobs, API integration, transformations, AI orchestration,
  retries, idempotency, errors, notifications. Every workflow defines
  name, purpose, trigger, inputs, outputs, error handling, retry
  strategy, idempotency, logging, credentials, and required approvals.
  Prefer small, composable workflows without hidden side effects.
- **Rationale:** Mature orchestration tool; avoids custom glue code.
- **Source:** MASTER_PLAN §3–§4; PROJECT_RULES §5, §14

## D-005 — Notion = Business Operating System (non-transactional)

- **Status:** Approved
- **Decision:** Notion is the Business Operating System: dashboards,
  SOPs, documentation, knowledge, content calendar, ideas, review
  queues, reports. It is never the source of truth for inventory,
  payment, order state, stock, or critical product availability.
- **Rationale:** Knowledge/management strength; not a transactional
  database.
- **Source:** MASTER_PLAN §3–§4, §8; PROJECT_RULES §13

## D-006 — Excel = import/cleanup tool only

- **Status:** Approved
- **Decision:** Excel (incl. the Product Master Excel structure) is an
  import/management and cleanup tool, not the permanent production
  database and never a source of truth.
- **Rationale:** Practical for initial data entry and cleaning; wrong
  tool for transactional truth.
- **Source:** PROJECT_RULES §13; MASTER_PLAN §16

## D-007 — Freebuff = development/custom-tool layer

- **Status:** Approved
- **Decision:** Freebuff is the development and custom application
  layer: internal tools, dashboards, utilities, adapters, tests,
  refactoring, custom interfaces. It does not replace WooCommerce or
  n8n by default.
- **Rationale:** Custom development only with a clear reason (RULES
  §36); keeps the build focus on mature systems.
- **Source:** MASTER_PLAN §3–§4; PROJECT_RULES §17, §36

## D-008 — AI Runtime = API-based AI services within autonomy tiers

- **Status:** Approved
- **Decision:** Runtime AI uses API-based AI services for
  classification, extraction, content drafts, customer/sales
  assistance, analysis, and recommendations — restricted to the
  Green/Yellow/Red autonomy tiers, with schema validation of structured
  output before it affects business systems. AI never invents facts and
  never estimates actual stock.
- **Rationale:** AI value with hard integrity boundaries.
- **Source:** MASTER_PLAN §3–§5, §9; PROJECT_RULES §6–§7, §32–§33
- **Open sub-decision:** Which AI provider(s) — Phase 7.
- **Later amendment (2026-11-12, D-176):** the default development
  runtime is a **locally hosted Ollama model**, not a paid API. This
  changes only the default transport/provider; the autonomy tiers,
  validation, provenance and “AI never invents facts” constraints
  above remain in force. Paid API providers remain optional and
  owner-gated.

## D-009 — Instagram = initial acquisition/communication channel

- **Status:** Approved
- **Decision:** Instagram is the initial customer acquisition and
  communication channel. Official Meta/Instagram APIs and supported
  integrations are preferred; unofficial browser automation only when
  justified and reviewed.
- **Rationale:** Market reality of the target audience; official APIs
  are the reliable, sustainable path.
- **Source:** MASTER_PLAN §1, §3–§4; PROJECT_RULES §15, §29
- **Open sub-decision:** Exact API surface and account setup — Phase 9.

## D-010 — Currency: numeric Iranian Toman

- **Status:** Approved
- **Decision:** All prices stored numerically in Iranian Toman (e.g.
  `590000`). Formatted strings (`590,000 تومان`) never as the primary
  stored value; currency represented separately when necessary.
  Production prices never changed automatically without authorization;
  AI may only recommend.
- **Source:** MASTER_PLAN §6; PROJECT_RULES §11

## D-011 — Provenance and missing-data states

- **Status:** Approved
- **Decision:** Missing data is `UNKNOWN` or `NOT_PROVIDED`. AI output
  provenance is `AI_GENERATED` / `HUMAN_REVIEWED` / `HUMAN_VERIFIED`.
  AI inference is never presented as verified fact; product attributes
  are optional unless explicitly required; incomplete products are
  valid.
- **Source:** MASTER_PLAN §5; PROJECT_RULES §6–§8

## D-012 — Integration preference + provider boundaries

- **Status:** Approved
- **Decision:** Integration preference: official API → mature
  supported integration → reliable open-source adapter → custom adapter
  → browser automation (justified and reviewed only). Providers sit
  behind replaceable boundaries: `AIProvider`, `PaymentProvider`,
  `ShippingProvider`, `InstagramProvider`.
- **Source:** PROJECT_RULES §15, §34–§35

## D-013 — Documentation set and environment direction

- **Status:** Approved
- **Decision:** Project contains `MASTER_PLAN.md`, `PROJECT_RULES.md`,
  `README.md`, `ARCHITECTURE.md`, `DATA_MODEL.md`, `SECURITY.md`,
  `DECISIONS.md`, `TODO.md`, `docs/`. Environments follow Development →
  Testing/Staging → Production; high-risk changes additionally pass
  Review → Approval. Documentation is updated whenever architecture,
  data ownership, APIs, security, deployment, workflows, or business
  rules change.
- **Source:** MASTER_PLAN §11–§12; PROJECT_RULES §18, §37, §43

## D-014 — Final SKU convention

- **Status:** **Approved** (2026-09-11, human owner)
- **Decision:** Candidate 1 + safety valve, with these final rules:
  1. **SKU convention:** product code + canonical attribute suffix.
  2. **Product code:** five-digit numeric sequence from the beginning —
     `P00001`, `P00002`, `P00003`, … The four-digit `P0001` form is
     explicitly NOT the final standard.
  3. **Variant SKU:** product code + canonical attribute suffix,
     e.g. `P00001-BLK-M`.
  4. **Simple product without variants:** SKU = product code,
     e.g. `P00002`.
  5. **Character set:** uppercase Latin ASCII only.
  6. **Attribute codes:** color/size suffix codes come only from
     controlled vocabularies; humans and AI must not invent arbitrary
     attribute codes.
  7. **Confusable characters:** attribute-code registries avoid
     visually confusable letters such as O, I, L. Product numbering
     remains numeric (`P00001`, `P00002`, …).
  8. **Structured attributes remain authoritative:** color, size,
     category, brand, and all other attributes are stored as structured
     data outside the SKU; the suffix is only a compact human/warehouse
     readability aid.
  9. **Category and brand** are NEVER encoded into the SKU.
  10. **SKU immutability:** frozen at creation. If a SKU was created
      incorrectly: do NOT rename the existing SKU; deactivate the
      incorrect product/variant; create a new correct product/variant
      with a new identifier/SKU.
  11. **Duplicate variant combination:** the same color + size
      combination must not exist twice under one product; duplicates
      are data errors and must be rejected. A `-2` suffix may exist
      only as an emergency safety valve for an exceptional collision/
      disambiguation case — never as a normal variant-numbering
      mechanism.
  12. **SKU issuance:** product codes are assigned by humans or
      approved deterministic tooling. AI must NEVER autonomously assign
      or invent a SKU.
  13. **Barcode:** SKU and barcode/EAN are separate concepts; the SKU
      must NOT be used as the barcode; barcode/EAN has its own field
      and lifecycle.
  14. **Stability:** SKU remains stable and is never silently reused
      for another product/variant.
  15. **Width/scalability:** five-digit numbering is the initial
      standard; business logic must not depend on digit count —
      identifiers are opaque and must not be parsed for meaning.
- **Rationale:** Deterministic and typeable for humans (Excel entry,
  picking, support), automation-safe for n8n/WooCommerce/Excel,
  category-agnostic for reuse across businesses; structured attributes
  stay the single source of truth so the SKU never becomes a second
  one; the AI-invention risk is closed by the controlled-vocabulary
  rule (6) and the AI-never-assigns rule (12).
- **Source:** MASTER_PLAN §4; PROJECT_RULES §10; approved Phase 2
  Design Review (Candidate 1 + safety valve); human owner approval of
  the final convention (2026-09-11).
- **Approval gate:** Satisfied — this resolves the gate "must be
  approved before inventory automation."

## D-015 — Product ID / Variant ID / SKU separation

- **Status:** **Approved** (2026-09-11, human owner)
- **Decision:** Three separate concepts, never conflated:
  - **Product ID** — stable business-facing product identifier;
    human-readable (`P00001`); stable; category-agnostic; not derived
    from the product name.
  - **Variant ID** — separate stable internal identifier for a
    variant; must NOT be the SKU; opaque and system-safe. The exact
    physical representation/generation mechanism remains a later
    implementation decision (no UUID or database-specific ID format is
    chosen now).
  - **SKU** — business/inventory identifier; human-readable; used for
    WooCommerce/inventory/Excel/n8n references (e.g. `P00001-BLK-M`);
    immutable after creation (D-014).
  The SKU is NOT the internal database identity of a variant.
- **Rationale:** Decouples stable identity (which must never change)
  from the business-readable SKU (which encodes readability, not
  identity) and from technical IDs owned by WooCommerce; keeps the
  deactivate-and-recreate correction path (D-014 rule 10) safe.
- **Source:** Approved Phase 2 Design Review (identifier policy);
  MASTER_PLAN §4; PROJECT_RULES §9–§10; human owner approval
  (2026-09-11).

## D-016 — Phase 2 open-decision register

- **Status:** **Open** — this entry records; it approves nothing.
  Every item below remains open and must not be treated as decided.
- **Decision:** Record the Phase 2 decision surface explicitly:
  - A. **Variant-defining attributes** — RESOLVED: D-018 **Approved**
    (2026-09-11, exactly {Color, Size}, per-axis applicability).
  - B. **Minimum required product fields** — RESOLVED: D-021
    **Approved** (2026-09-11, creation/publication minimums).
  - C. **Controlled vocabularies** — PARTIALLY RESOLVED: governance
    architecture approved via D-019 (2026-09-11); concrete registry v1
    contents remain OPEN and owner-gated. Registries will eventually
    include at least colors, sizes, categories, and other controlled
    fields as needed; final values are not invented.
  - D. **Size system** — PARTIALLY RESOLVED: D-020 multi-family
    architecture approved (2026-09-11); the O/I/L-safe size-code
    convention and concrete family values remain OPEN (candidates:
    letter sizes, Iranian/numeric sizes, or other business-specific
    sizing; not chosen).
  - E. **Product status state machine** — RESOLVED: D-022 **Approved**
    (2026-09-12; `draft`/`active`/`archived`; no WooCommerce mapping
    yet — that is Phase 3 work).
  - F. **Publication status** — RESOLVED: D-023 **Approved**
    (2026-09-12; `unpublished`/`in_review`/`published`/`withdrawn`;
    no unnecessary states added).
  - G. **Price model** — RESOLVED: D-024 **Approved** (2026-09-12;
    list price + variant override + sale price; deterministic
    effective price; no pricing engine).
  - H. **Discount model** — RESOLVED: D-025 **Approved** (2026-09-12;
    sale-price-based; no engine; no coupons).
  - I. **Inventory** — OPEN for Phase 2 design. Already-approved
    constraints remain in force (D-003, RULES §12): WooCommerce is the
    transactional Source of Truth; inventory must be verified;
    mutations must be idempotent and auditable; AI must never estimate
    stock. No inventory implementation in Phase 2.
  - J. **Provenance mechanism** — RESOLVED: D-026 **Approved**
    (2026-09-12; per-value provenance tuple; append-only; physical
    storage mechanism not chosen yet — implementation-deferred).
  - K. **Import idempotency** — RESOLVED: D-027 **Approved**
    (2026-09-12; event-level) with D-017 (identifier-based) and D-028
    (import contract).
  - L. **Excel import scope** — RESOLVED: D-028 **Approved**
    (2026-09-12; specification + reusable template); physical
    sheet/column mapping resolved by D-033 (Batch 3).
  - M. **SEO slug language** — OPEN/deferred; no URL slug
    implementation now.
- **Rationale:** Prevents silent decisions (PROJECT_RULES §4) and gives
  Phase 2 an explicit, ordered decision backlog.
- **Source:** Approved Phase 2 Design Review; human owner instruction
  to record as open (2026-09-11).

## D-017 — Product/Variant identifier policy

- **Status:** **Approved** (2026-09-11, human owner)
- **Decision:** The identifier policy (IP), finalizing Phase 2 Task 1:
  1. **Product ID canonical name:** Product ID is the canonical name
     for the D-014 product code — one identifier, not two concepts.
  2. **Product ID format:** `P` + five-digit zero-padded sequence —
     `P00001`, `P00002`, … (uppercase Latin ASCII; width carries no
     meaning, D-014 rule 15).
  3. **Product ID issuance/immutability:** immutable, never reused;
     issued only by humans or approved deterministic tooling.
  4. **Variant ID separation:** a separate internal identity, distinct
     from Product ID and SKU (extends D-015).
  5. **Variant ID format:** opaque; **UUIDv4** in canonical lowercase
     hyphenated form.
  6. **Variant ID issuance/immutability:** immutable, never reused;
     issued only by approved deterministic tooling.
  7. **AI authority:** AI must never issue, assign, invent, or
     transform Product IDs, Variant IDs, or SKUs (extends D-014
     rule 12 to all identifiers).
  8. **SKU:** remains governed by all approved D-014 rules; the SKU is
     never the internal identity of a variant (D-015).
  9. **Permanently distinct concepts:** Product ID, Variant ID, and
     SKU remain separate forever.
  10. **Import idempotency:** identifier-based import idempotency is
      approved (products keyed by Product ID; variants by Variant ID,
      SKU fallback where Variant ID is absent; identical re-import =
      no-op; conflicting payload = flagged for human review, never a
      silent overwrite; new rows receive tool-issued IDs, written back
      and logged). Event-level idempotency (webhooks/retries/
      scheduled) remains open under D-016.K.
- **Complementary policy rules** (approved with the proposal):
  uniqueness domain — Product IDs and SKUs share one namespace
  (structurally collision-free: bare `P#####` vs suffixed variant
  SKUs); lifecycle — creation order Product ID → Variant ID → SKU,
  deactivate + recreate for suffix-invalidating corrections, no
  renaming/recycling, history retains original identifiers;
  duplicate color+size (and the final variant-defining set once
  D-016.A is approved) rejected as data errors; the `-2` valve is
  emergency-only with human approval; import batches are
  pre-validated as a whole.
- **Resolves:** DECISIONS register item 14 (Variant ID generation
  mechanism). Partially informs item 21 (D-016.K): identifier-based
  keying is settled; event-level idempotency remains open.
- **Alternatives considered:** sequential `V#####` Variant IDs
  (rejected — second quasi-readable code, central counter, violates
  opacity); UUIDv7/ULID (acceptable alternative — compatible swap at
  implementation); derived composite IDs (rejected — violates D-015,
  collides with deactivate+recreate); WooCommerce internal ID as
  Variant ID (rejected — platform-owned; mapping is Phase 3 work).
- **Rationale:** Zero-coordination issuance and universal library
  support for internal identity; readability stays where it belongs
  (SKU); closes the AI-invention surface for all identifiers; keeps
  the D-014 rule 10 correction path safe.
- **Source:** Approved Phase 2 Task 1 Identifier Policy proposal;
  D-014, D-015; MASTER_PLAN §4; PROJECT_RULES §9–§10, §25, §32;
  human owner approval (2026-09-11).

## D-018 — Variant-defining attributes

- **Status:** **Approved** (2026-09-11, human owner)
- **Decision:** The initial variant-defining set is exactly
  {Color, Size}, with per-axis applicability:
  1. **Variant-defining set:** Color and Size only. No other attribute
     defines variants in the initial clothing system.
  2. **Per-axis applicability:** an axis is **active** for a product
     only when it genuinely varies across sellable variants; a
     non-varying axis is omitted, never guessed (an axis that does not
     vary is simply inactive — `UNKNOWN`/`NOT_PROVIDED` values never
     define variants).
  3. **Simple product:** zero active axes; SKU = Product ID (D-014
     rule 4).
  4. **Separate products:** products differing only by product-level
     attributes (material, cut/fit, style, …) are separate products,
     never variants of one product.
  5. **Duplicate prevention:** the D-014 rule 11 duplicate check runs
     over the product's **active** axes only (a color-only product
     rejects duplicate colors; a color+size product rejects duplicate
     color+size combinations).
  6. **SKU axes (clarification of D-014 rules 3/11, approved):** the
     SKU suffix contains exactly the active variant-defining axes in
     canonical order **Color, then Size** — `P00001` (simple),
     `P00001-BLK` (color-only), `P00001-BLK-M` (color + size).
  7. **No new axes in Phase 2:** inseam/jeans length remains deferred;
     adding or removing an axis is a major decision (STOP → EXPLAIN →
     APPROVAL) because it changes SKU shape and duplicate rules.
     "Variant-defining" is a registry-level flag per vocabulary (see
     D-019).
- **Rationale:** Matches real clothing sellability (color and size are
  the only axes that create independently stocked/sold items), avoids
  artificial variants (RULES §9) and guessed values (RULES §8), keeps
  SKU suffixes short and duplicate checks well-defined.
- **Source:** Phase 2 Task 2 design; MASTER_PLAN §4; PROJECT_RULES
  §8–§9; D-014 rules 3/4/11; human owner approval (2026-09-11).

## D-019 — Controlled-vocabulary governance

- **Status:** **Approved** (governance architecture) — **registry v1
  concrete contents remain OPEN** and owner-gated.
- **Decision:** Each controlled attribute has a closed registry of
  **Attribute Terms**, governed as follows:
  1. **Term fields:** attribute (owning vocabulary); canonical code
     (only where applicable — variant-defining vocabularies bearing
     SKU codes); canonical value/slug; display label; aliases; status
     (active/deprecated); provenance (D-011 states); created/updated
     timestamps; notes.
  2. **Human authority:** the human owner or delegated staff create
     terms via approved tooling, logged and auditable. Terms for
     **variant-defining** vocabularies (SKU-code-bearing) additionally
     require owner approval.
  3. **No deletion:** terms are never deleted — deprecation only;
     deprecated terms remain resolvable (protects frozen SKUs, D-014
     rules 10/14).
  4. **AI authority:** AI may **propose** a term (with evidence) into
     a human review queue as `AI_GENERATED`; AI may never create,
     activate, modify, or delete a term. AI filling attribute values
     may reference only existing **active** terms.
  5. **Normalization:** exact alias matching after basic
     case/whitespace normalization. **No fuzzy matching; no
     similarity-based guessing.**
  6. **Unmapped values:** unmapped provided values are never discarded
     and never auto-mapped — the raw value is retained and sent for
     human review. The vocabulary never forces a guess; missing values
     remain `UNKNOWN`/`NOT_PROVIDED` (D-011).
  7. **No concrete lists:** no color/size/material/brand values are
     created by this decision. Registry v1 contents are owner-supplied
     and approved separately.
- **Resolves:** the governance architecture of D-016.C. The concrete
  registry v1 value lists remain **open** (see register item 3).
- **Source:** Phase 2 Task 4 design; MASTER_PLAN §4; PROJECT_RULES
  §6–§8, §32–§33; D-011, D-014 rule 6, D-017; human owner approval
  (2026-09-11).

## D-020 — Size-system policy

- **Status:** **Approved** (architecture) — **Size-code convention
  (O/I/L-safe) remains an explicit OPEN owner approval gate.**
- **Decision:** Multi-family size architecture:
  1. **Size is a controlled Attribute Term** (D-019 model) with a
     `size family` classification and optional sort order.
  2. **Families:** alpha/letter; numeric; pants/waist; shoe;
     future/brand-specific families when genuinely required. No single
     universal size system is forced.
  3. **Level split:** the size **family/system context belongs to the
     product-level configuration** (a product declares which family it
     uses); the **size term belongs to the variant**.
  4. **Canonical vs display:** the canonical size term (registry
     identity + SKU code) and the customer-facing display value remain
     distinguishable. Display labels may remain conventional (L, XL),
     regardless of the canonical code.
  5. **Measurements:** size measurements (cm/inch tables) are
     reference data attached to terms or products — never invented;
     `NOT_PROVIDED` when absent.
  6. **Brand-specific sizing:** uses product/brand measurement and
     display context rather than automatically creating a separate
     vocabulary per brand; a genuinely different sellable fit is a
     different product (D-018 rule 4).
  7. **Cross-family conversion:** human-curated equivalence only; AI
     must never invent conversions. Optional, owner-gated.
  8. **Canonicalization:** size inputs resolve through the Size
     registry's exact-match normalization (D-019 rule 5) to one active
     term within the product's declared family; values outside the
     family or unmapped are retained and human-reviewed, never
     auto-converted.
  9. **SKU codes must avoid O/I/L (D-014 rule 7):** no exception is
     created. Display labels stay conventional (L, XL), but SKU codes
     use a separate safe canonical code. A deterministic Size-code
     convention avoiding O/I/L is to be proposed and approved as a
     separate owner gate — mappings are NOT finalized in this
     decision.
- **Rationale:** Respects real-world clothing sizing diversity without
  forcing one system; keeps SKUs rule-compliant and unambiguous; keeps
  identity (term) separate from display.
- **Source:** Phase 2 Task 5 design; MASTER_PLAN §4; PROJECT_RULES
  §6, §8; D-014 rule 7, D-018, D-019; human owner approval
  (2026-09-11).
- **Open sub-gate:** ~~Size-code convention avoiding O/I/L~~ —
  resolved by D-032 (owner-approved concrete mappings, incl.
  O/I/L-safe alpha codes); size-equivalence mappings remain open.

## D-021 — Required-field policy

- **Status:** **Approved** (2026-09-11, human owner)
- **Decision:** Minimal creation minimums; a real publication minimum;
  verified-data-only inventory; strictly bounded AI enrichment.
  1. **Product creation minimum:** Product ID; Name; Product status
     (default `draft`); Created date. Nothing else is required to
     create a product.
  2. **Variant creation minimum:** Variant ID; Product ID (parent);
     SKU; all **active** variant-defining attributes (D-018); Variant
     status.
  3. **Publication minimum** (before public visibility): Name; Main
     category; resolvable price (mechanism per D-016.G, open); at
     least one media image; valid publication status (values per
     D-016.F, open); all variants satisfy the variant creation
     minimum. **Description and short description are NOT publication
     blockers.**
  4. **Inventory:** no inventory field is required at creation; stock
     is verified data only; missing stock remains `NOT_PROVIDED`; AI
     never estimates stock (RULES §12, D-016.I constraints).
  5. **UNKNOWN handling:** `UNKNOWN` does not automatically block
     publication — it is surfaced to human review. A future
     field-specific safety rule may explicitly block publication, but
     none is created now.
  6. **AI enrichment (Yellow tier, provenance-tagged):** AI may draft
     description, short description, SEO title, SEO description,
     keywords, and category/attribute suggestions (human review before
     customer/production exposure). AI may NOT create identifiers,
     prices, discounts, stock, vocabulary terms, shipping/payment/
     order facts, or guessed attribute values.
  7. **Missing required fields:** a required field missing at input
     blocks only the relevant lifecycle transition (e.g., publish);
     it never receives a guessed value (RULES §8).
- **Rationale:** A field being useful does not make it required;
  blocking capture over optional data creates junk data and guesses;
  data-quality burden is enforced at the moment it matters
  (publication), without inventing values.
- **Source:** Phase 2 Task 3 design; MASTER_PLAN §4–§5; PROJECT_RULES
  §6–§8, §12, §32–§33; D-011, D-017, D-018; human owner approval
  (2026-09-11).
- **Open dependencies (since resolved):** price mechanism (D-024),
  publication status values (D-023) — referenced here; resolved by
  later decisions.

## D-022 — Product status state machine

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** Minimal, deterministic product lifecycle state
  machine; **Product status is a separate concept from publication
  status (D-023) and is never replaced by it.**
  1. **States (exactly three):**
     - `draft` — exists, work-in-progress. Incomplete products are
       valid here (RULES §8); not structurally checked; never
       sellable; never published.
     - `active` — usable product. Entry = human approval of the
       draft + all D-021 publication checks passing. Not directly
       customer-visible/sellable by itself (that is publication,
       D-023).
     - `archived` — deactivated/no longer offered. Not sellable;
       nothing is deleted; history (identifiers, SKU, provenance) is
       fully preserved.
  2. **Allowed transitions (complete set):** `draft → active`;
     `active → archived`; `archived → draft`; `active → draft`.
  3. **Forbidden transitions:** `draft → archived` (no side-step —
     review/deactivate first via `active`); `archived → active`
     (never; no direct reactivation).
  4. **Transition authority:**
     - `draft → active`: human action, OR approved deterministic
       tooling only when all D-021 publication checks pass
       (deterministic, governed).
     - `active → draft`, `active → archived`: human action; approved
       deterministic tooling may execute only when explicitly
       instructed by a human for that specific product.
     - `archived → draft`: human-only (explicit restore decision).
  5. **AI authority:** AI may **suggest/prepare** a transition (e.g.
     mark a product ready for review) — suggestion only, logged with
     provenance; AI may **never execute** any lifecycle transition.
     AI may never move a product to or out of `archived`.
  6. **No new states:** no `deleted`, no `pending-review` state on the
     product (review is publication's `in_review`, D-023). Rejection
     of a review candidate = product returns to `draft` (via the
     `active → draft` transition) and publication returns to
     `unpublished`.
  7. **Variant behavior on product transitions:** the D-021 variant
     creation minimum stays intact. `draft → active`: every variant
     must satisfy the variant creation minimum (transition blocked
     otherwise). `active → archived`: the product's variants stop
     being sellable together with the product — no per-variant
     archival cascade is created. `archived → draft` / `active →
     draft` (edits): variant states mirror the product; variants are
     never left sellable while their product is `draft` or
     `archived`.
  8. **Audit/provenance:** every transition is logged (who/what,
     when, from → to, reason where given; RULES §27). AI-originated
     suggestions carry `AI_GENERATED` provenance; human decisions
     are `HUMAN_*`; provenance is never overwritten by a
     transition.
- **Resolves:** D-016.E / register item 16.
- **Rationale:** Smallest state set that covers the project's own
  lifecycle needs (draft/active/archived, per D-016.E candidates);
  keeps sellability where it belongs (publication, D-023); preserves
  human authority and auditability per RULES §3, §27, §32.
- **Source:** D-016.E candidates; D-021; MASTER_PLAN §4; PROJECT_RULES
  §3, §27, §32; human owner approval (2026-09-12).

## D-023 — Publication status state machine

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** Minimal publication-visibility state machine,
  **independent of product status (D-022); publication status is
  never a substitute for product status.**
  1. **States (exactly four):**
     - `unpublished` — default at creation; not visible.
     - `in_review` — being prepared/checked against the D-021
       publication minimum.
     - `published` — publicly visible/sellable.
     - `withdrawn` — intentionally unpublished after having been
       published.
  2. **Allowed transitions (complete set):** `unpublished →
     in_review`; `in_review → unpublished` (rejection/withdrawal
     from review); `in_review → published` (approval); `published →
     withdrawn` (intentional unpublish); `published → in_review`
     (re-review of a published product before a material change);
     `withdrawn → in_review` (re-publication preparation).
  3. **Forbidden transitions:** `unpublished → published` (no
     bypassing review); `withdrawn → published` (no direct
     re-publish — re-enter review).
  4. **Publication checks (gate for any `→ published` transition),
     exactly D-021:** Name; Main category; resolvable price; ≥1
     media image; valid publication status; all variants satisfy the
     variant creation minimum; product status must be `active`
     (D-022). **Description/short description are NOT blockers;
     `UNKNOWN` values are surfaced to human review and do not
     automatically block** (D-021); a future field-specific
     safety hard-block may be approved separately, none exists now.
     Inventory: verified-data-only; missing stock stays
     `NOT_PROVIDED`; AI never estimates stock.
  5. **Transition authority:**
     - `unpublished → in_review`: human action, OR approved
       deterministic tooling (checks-only, deterministic, governed).
     - `in_review → published`: **Red tier — explicit human
       approval**; approved deterministic tooling may execute only
       after that approval, with all checks passing.
     - `published → withdrawn`: **Red tier — explicit human
       approval** (deterministic tooling only on explicit human
       instruction).
     - `in_review → unpublished`, `published → in_review`,
       `withdrawn → in_review`: human action or approved
       deterministic tooling.
  6. **AI authority:** AI may prepare review submissions and
     suggest transitions (Yellow tier, provenance-tagged); AI may
     **never execute** publish or unpublish.
  7. **Audit/provenance:** every transition logged (RULES §27); AI
     suggestions carry `AI_GENERATED`; human approvals are `HUMAN_*`.
- **Resolves:** D-016.F / register item 17.
- **Rationale:** Smallest set covering not-published / being-reviewed
  / published / intentionally-unpublished without extra states;
  enforces D-021 minimums at the moment of visibility; keeps human
  authority over public exposure (Red tier per RULES §32).
- **Source:** D-016.F; D-021 publication minimum; D-022; MASTER_PLAN
  §4; PROJECT_RULES §32–§33; human owner approval (2026-09-12).

## D-024 — Price model

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** Minimal three-field price model, currency per D-010
  (numeric Iranian Toman):
  1. **List price** (required): numeric Toman, stored as a number
     (never a formatted string). The reference/base price of a
     product.
  2. **Variant override** (optional): numeric Toman; required when a
     variant's price differs from the product list price.
  3. **Sale price** (optional): numeric Toman, plus optional `sale
     price validity end` (timestamp). A sale price may also be set at
     the variant level (optional variant-level sale override).
  4. **Effective/resolvable price** (deterministic): the effective
     sale price — the variant-level sale if set and valid, else the
     product-level sale if set and valid (the same precedence as
     prices, D-025 rule 2); else `variant override` if set; else
     `list price`.
  5. **Missing/unresolved price:** if no base price exists (list
     price absent and no override), the effective price is
     **unresolved** — it is never guessed, never invented (RULES §6,
     D-021). An unresolved price is surfaced for human attention and
     blocks publication (resolvable price is a publication minimum,
     D-021).
  6. **Conflict semantics:** there is no true conflict — precedence is
     fixed (sale → override → list). A sale price must be lower than
     the effective base price (override, else list); a sale price ≥
     the base price is a validation error.
  7. **Authoritative price at publication:** the effective price (rule
     4) is what publication requires to be resolvable; the effective
     price is what the storefront would sell at.
  8. **AI authority:** AI may *recommend* a price change (Yellow
     tier, RULES §11); AI may never create or change a price.
     Production price changes are Red tier (RULES §32).
  9. **History:** historical price changes are represented by an
     immutable price-change log (when changed, by whom, old value →
     new value, provenance of the change); current price fields hold
     only current values. Log details are implementation-deferred.
  10. **Currency/unit semantics:** numeric Toman only (D-010); no
      currency conversion logic in this model.
- **Resolves:** D-016.G / register item 18.
- **Rationale:** Smallest deterministic model that answers
  default/override/missing/conflict/publication questions without a
  pricing engine; keeps discount separation (D-025) and publication
  resolvability (D-021) intact; respects the Red-tier rule for price
  changes (RULES §11, §32).
- **Source:** MASTER_PLAN §4, §6; PROJECT_RULES §6, §11, §32; D-010,
  D-021; human owner approval (2026-09-12).

## D-025 — Discount model

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** Sale-price-based discounts; no discount engine:
  1. **Representation:** a discount is *expressed* as an explicit
     **sale price** (D-024 field 3), never as a live percentage
     computed over the base price; the numeric base/list price field
     is never silently changed by a discount.
  2. **Scope:** discounts are set at product level or variant level,
     following the same precedence as prices (variant-level sale
     price overrides product-level).
  3. **Type:** fixed final price (Toman) only — no percentage field
     is required in the initial model (display percentages may be
     computed for presentation, never stored as the mechanism).
  4. **Validity:** optional `sale price validity end` (D-024); no
     start-date scheduling in the initial model (a future start
     timestamp may be added by owner approval if needed).
  5. **Active/inactive:** a sale price is active when set and valid;
     removing it (or expiry) falls back per rule 8's fixed order (the
     other sale level if valid, else the base price) — never a stored
     state change of the base price.
  6. **Invalid discounts:** a sale price that is ≥ the effective base
     price, or that would make the effective price zero or negative,
     is a validation error — rejected, never clamped.
  7. **Negative prices/over-100%:** impossible by construction (rule
     6); there is no percentage to exceed 100%.
  8. **Multiple discounts / precedence:** there is exactly one
     effective sale price per product/variant — the most specific
     valid one: variant-level sale if set and valid, else
     product-level sale if set and valid; when neither is set and
     valid, the item sells at its base price. No stacking; the
     precedence is exactly this fixed order.
  9. **AI authority:** AI may *suggest* a discount (Yellow tier); AI
     may never create, change, or execute a discount — production
     price-affecting changes are Red tier (RULES §6, §32).
  10. **Out of scope (future phases):** coupons, campaigns, loyalty,
      customer-specific pricing, promotional engines — not designed
      here.
- **Resolves:** D-016.H / register item 19 (sale-price direction now
  approved).
- **Rationale:** The preferred sale-price direction (D-016.H) made
  deterministic and minimal: one optional field + validity, fixed
  precedence, hard validation bounds; no engine, no coupons, no
  stacking; base price integrity preserved.
- **Source:** MASTER_PLAN §4, §6; PROJECT_RULES §6, §11, §32; D-010,
  D-024, D-021; human owner approval (2026-09-12).

## D-026 — Provenance mechanism

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** Per-value provenance metadata (mechanism for the
  D-011 states), kept conceptual and implementation-agnostic:
  1. **Scope:** provenance attaches to important product data values
     (attributes, price fields, media, descriptions/SEO drafts,
     taxonomy references) — wherever origin matters.
  2. **Recorded per value:**
     - **Source type** — exactly one of: `HUMAN_ENTERED`,
       `SYSTEM_GENERATED`, `AI_GENERATED`, `IMPORTED`,
       `EXTERNAL_SYNC`.
     - **Actor/source identity** — which human/tool/system produced
       the value (no secrets stored).
     - **Timestamp** — when the value was produced.
     - **Review state** — the D-011 verification states
       (`AI_GENERATED` / `HUMAN_REVIEWED` / `HUMAN_VERIFIED`),
       where relevant.
     - **Source reference** (optional) — where available (import
       file/batch, external record reference).
     - **Original/source value** (optional) — the pre-normalization
       value, where normalization was applied.
  3. **No confidence scores:** none is justified by existing project
     documents; not added.
  4. **Immutability/auditability:** provenance records are append-only
     and immutable — a new provenance entry supersedes (never
     overwrites) an old one; history remains answerable.
  5. **AI-generated values remain distinguishable:** an AI-originated
     value carries `AI_GENERATED` source/review state until a human
     changes the review state (D-011); human review never erases the
     origin (source type stays `AI_GENERATED` while the review state
     may rise).
  6. **Imported values retain source provenance:** `IMPORTED` values
     record their source reference (e.g., import batch); normalization
     keeps the original value where relevant.
  7. **No secrets in provenance:** actor identity never includes
     credentials or secrets (RULES §16, §27).
  8. **Provenance vs audit history:** provenance answers "where did
     this value come from"; the event/audit history (RULES §27) is a
     separate concern. This decision defines provenance only — no
     audit-log system is designed here.
- **Resolves:** D-016.J / register item 20 (mechanism now defined;
  physical storage stays implementation-deferred).
- **Rationale:** D-011 fixed the *states*; this decision fixes the
  *record shape and rules* minimally — five source types, review
  states per D-011, append-only immutability, and the human/AI
  distinction preserved — without designing an audit-log system or
  choosing storage.
- **Source:** MASTER_PLAN §5; PROJECT_RULES §6–§7, §16, §27; D-011;
  human owner approval (2026-09-12).

## D-027 — Event-level idempotency

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** Minimal event-idempotency model for repeated
  webhook/retry/scheduled events; **distinct from and complementary
  to the identifier-based import idempotency approved in D-017**:
  1. **Event/request identifier:** a stable source event ID; where
     the source supplies none, a deterministic hash of (operation
     type, target identifier, timestamp, payload) serves as the
     identifier.
  2. **Recorded per event:** source system; event ID; operation
     type; received timestamp; processing status; result/reference.
  3. **Duplicate detection:** the pair (source system, event ID) is
     the uniqueness key. A repeat with identical payload is skipped
     and logged (no repeated effect). A repeat with a conflicting
     payload is a data-integrity error — flagged for human review,
     never silently reprocessed (mirrors D-017's conflict rule).
  4. **Processing status:** `received` → `processing` → `succeeded` /
     `failed` / `skipped_duplicate`. Terminal states (`succeeded`,
     `skipped_duplicate`) are never re-entered.
  5. **Retry behavior:** retries are safe by design — a retry of a
     non-terminal event (`received`/`processing`) or after `failed`
     re-uses the same (source system, event ID) key; a
     terminal-succeeded event is never re-executed.
  6. **Failure handling:** a `failed` event is logged with its error
     (RULES §24 — never hidden), flagged for retry or human review;
     partial-failure reporting is honest (RULES §41).
  7. **Retention:** long enough to answer duplicate/success questions
     per RULES §27; the concrete retention period is an
     implementation decision, deferred.
  8. **No implementation specifics:** no database structures, no
     provider behavior, no distributed-systems machinery beyond this
     conceptual model.
- **Resolves:** D-016.K / register item 21 (event-level policy now
  defined; identifier-based keying was already approved via D-017).
- **Rationale:** RULES §25 requires that webhook/retry/scheduled
  events never create harmful duplicate effects; the (source, event
  ID) key + terminal-state model is the smallest deterministic design
  that satisfies it, stays consistent with D-017's identifier keying
  (which resolves *what* is written; this resolves *whether an event
  runs again*), and defers all implementation choices.
- **Source:** PROJECT_RULES §12, §24–§25, §27, §41; MASTER_PLAN §7;
  D-017; human owner approval (2026-09-12).

## D-028 — Excel import contract

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** The deterministic scope and rules for importing the
  existing Product Master Excel template into the product data
  system. Excel is an input/import surface, **never a Source of
  Truth** and never a transactional store (D-006, RULES §13).
  1. **Input surface:** exactly one workbook — the owner's existing
     Product Master Excel file. Physical sheet/column names are
     confirmed once against the owner's actual workbook at the
     Excel-import specification task (Phase 2 task 12); until that
     mapping is confirmed, this contract is stated over the semantic
     fields of the conceptual model (`DATA_MODEL.md` §3–§8) and
     invents no column names.
  2. **Accepted data:** product-level fields and variant-level fields
     of the conceptual model only — identifiers, name, category,
     attributes (Color/Size per D-018), size-family context (D-020),
     prices per D-024/D-025, media references, descriptions/SEO
     drafts. Not accepted: inventory/stock values (verified data
     only — never seeded from Excel), order/customer/payment/
     shipping data, coupons, credentials.
  3. **Product-level vs variant-level rows:** one product may occupy
     **one product row plus zero or more variant rows**. Simple
     products (zero active axes, D-018) need no variant rows. Variant
     rows carry all active variant-defining attribute values.
  4. **Product ID handling:** import **never issues** Product IDs.
     Accepted only as an explicit, human-supplied column value; rows
     without one are flagged for human assignment (by humans or
     approved deterministic tooling, D-017) before import completes.
  5. **Variant ID handling:** never present in Excel and never
     issued by import; Variant IDs (UUIDv4, D-017) are generated by
     approved deterministic tooling at import for genuinely new
     variant rows.
  6. **SKU handling:** never generated by Excel or import from
     parsed values. Either supplied per the D-014 convention (and
     validated: charset, suffix axes = active axes in Color → Size
     order, D-018 rule 6) or omitted — omitted SKUs are derived by
     approved deterministic tooling from the structured attributes
     after human confirmation. AI never generates a SKU.
  7. **Price handling:** numeric Toman per D-024/D-025 (D-010). List
     price / variant override / sale price (+ optional validity end)
     map 1:1 to the D-024 fields; the D-024 validation rules (sale <
     effective base; no zero/negative) run at validation time.
     Formatted price strings are rejected, not parsed.
  8. **Provenance:** every imported value records `IMPORTED`
     provenance per D-026 (source reference = workbook/batch; the
     original cell value is retained where normalization applied).
  9. **Vocabulary resolution (D-019):** color/size/attribute inputs
     resolve by exact alias matching after case/whitespace
     normalization, against active terms only. **No fuzzy matching;
     no similarity guessing.** Unmapped provided values are never
     discarded and never auto-added to any registry — the raw value
     is retained on the row and routed to the human review queue.
  10. **Size resolution (D-020):** size inputs resolve within the
      row's declared size family (product-level context); values
      outside the family or unmapped are retained and human-reviewed,
      never auto-converted.
  11. **Missing values:** absent optional cells are `NOT_PROVIDED`
      (never guessed, RULES §8). Missing required fields block only
      the affected record's import, never receive guessed values
      (D-021).
  12. **Unknown values:** explicit `UNKNOWN` is preserved as
      `UNKNOWN`; unknown values are surfaced to human review and do
      not automatically block (D-021 rule 5).
  13. **Invalid values:** malformed data (bad number format, wrong
      charset, price-rule violations) is rejected at validation with
      a row-level error — never auto-corrected, never clamped.
  14. **Duplicates:** duplicate Product IDs, duplicate Variant
      Identifiers/SKUs, and duplicate active variant-defining
      combinations (D-014 rule 11, D-018 rule 5) within a workbook or
      against existing data are data-integrity errors — the affected
      rows are rejected; nothing is silently merged.
  15. **Row-level validation:** every row is validated
      deterministically before any write; validation errors are
      reported per row with column, reason, and suggested human
      action. The invalid rows are excluded; valid rows are not
      blocked by unrelated invalid rows.
  16. **Idempotent re-import (D-017):** products keyed by Product ID;
      variants by Variant ID (SKU fallback). Identical re-import =
      no-op; conflicting payload = flagged for human review, never a
      silent overwrite; new rows receive tool-issued IDs, written
      back and logged.
  17. **Event idempotency (D-027):** each import run is itself an
      event under the D-027 model — one (source system, event ID) per
      run/batch; a repeated batch file with identical content is
      skipped and logged, not reprocessed.
  18. **Dry-run/preview:** imports run first in a **dry-run mode**
      that performs the full validation and reports the would-be
      result without writing. Only a human may promote a dry-run
      result to an actual import.
  19. **Human approval boundary:** the import run itself and every
      exception path (unmapped values, ID assignment, conflicting
      re-import, rejected rows) route to **human review**; AI may
      prepare/suggest but never executes an import or resolves an
      exception.
  20. **Partial failure:** a failed run writes nothing; failures are
      reported honestly per row (RULES §24, §41) with a re-runnable
      corrected batch — never partial silent commits.
  21. **Import provenance:** each run records its own provenance
      (workbook reference, timestamp, row counts, human approver).
  22. **Updates to existing records:** allowed only under the D-017
      re-import rules (identical = no-op; conflict = human review);
      bulk field updates outside that path are **not** an Excel
      import feature — they are a future, separately approved tool
      concern (Phase 19 class).
  23. **Explicitly NOT supported:** creating/modifying vocabulary
      terms (D-019); issuing any identifier (D-014 rule 12, D-017);
      writing inventory/stock; order/customer/payment/shipping data;
      fuzzy matching or AI-guessed values; becoming a persistent
      data store or second database; silent overwrites.
- **Resolves:** D-016.L / register item 22.
- **Rationale:** Turns the approved pieces (D-014/D-017 identifiers,
  D-019 resolution, D-020 size context, D-024/D-025 prices, D-026
  provenance, D-027 event idempotency) into one deterministic import
  contract — input-only Excel, human-approved exceptions, dry-run
  preview, honest partial-failure handling — without making Excel a
  store or inventing a parser, UI, or physical column names.
- **Source:** PROJECT_RULES §6–§8, §13, §23–§25, §41; MASTER_PLAN §4,
  §6; D-006, D-010, D-014, D-017–D-020, D-024–D-027; human owner
  approval (2026-09-12).

## D-029 — Controlled-vocabulary registry v1 (structure)

- **Status:** **Approved** (structure) — **concrete registry values
  remain OPEN and owner-gated** (colors, sizes, categories, other
  controlled fields).
- **Decision:** The minimum registry set and entry shape for Phase 2,
  finalizing the concrete-v1 layer on top of D-019's governance
  architecture:
  1. **Required vocabularies in v1:**
     - `color` — variant-defining (SKU-code-bearing; D-018).
     - `size` — variant-defining (SKU-code-bearing; D-018); entries
       additionally carry the D-020 `size family` classification.
     - `category` (main/subcategory) — product-level.
  2. **Deferred (not part of v1):** pattern, style, season, usage,
     collar, sleeve, length, closure, suitable-for, brand, material
     — remain free/product-level optional attributes until the owner
     promotes a vocabulary for consistency reasons; promotion is an
     owner decision (D-019 governance applies unchanged).
  3. **Entry fields (per D-019, confirmed):** attribute; canonical
     code (only for variant-defining vocabularies; O/I/L-safe per
     D-014 rule 7 / D-030); canonical value/slug; **Persian display
     label (required)**; English display label **optional** (only
     where operationally justified); aliases; status
     (active/deprecated — never deleted); provenance (D-011 states;
     D-026 record); created/updated timestamps; notes.
  4. **Code requirements:** uppercase Latin ASCII; O/I/L forbidden
     (D-014 rule 7, D-030); unique within their vocabulary; codes
     for variant-defining vocabularies require owner approval.
  5. **Canonical value/slug:** lowercase Latin slug, unique per
     vocabulary, stable once referenced.
  6. **Persian display label:** required for every term (the store
     is Persian/RTL-first, D-002).
  7. **English display label:** optional, only where genuinely
     justified (e.g., internal ops tooling); not auto-generated.
  8. **Aliases:** alternative spellings/transliterations for input
     normalization; exact-match only (D-019 rule 5); no fuzzy
     matching.
  9. **Status:** active/deprecated; deprecation preserves
     resolvability of historical SKUs/values (D-014 rule 14); never
     deleted.
  10. **Provenance/timestamps:** every term carries D-011 provenance
      (D-026 record shape) and created/updated timestamps.
  11. **Ownership:** humans (owner/delegated staff) create terms;
      variant-defining-vocabulary terms require owner approval; AI
      may propose into the review queue, never create/activate/
      modify/delete (D-019 rules 2–4, unchanged).
  12. **Normalization:** exact alias matching after basic
      case/whitespace normalization; no fuzzy matching; no
      similarity guessing; unmapped values retained and
      human-reviewed (D-019 rules 5–6, unchanged).
- **NOT included:** any concrete color/size/category value list.
  Concrete registry v1 **values remain OPEN and owner-gated** — the
  owner supplies/approves them; AI invents none.
- **Resolves:** the structure portion of D-016.C / register item 3;
  the concrete-value portion of item 3 remains **open**.
- **Rationale:** Separates registry architecture (now deterministic)
  from owner-owned values (never invented); keeps v1 minimal (three
  vocabularies the Phase 2 model actually requires) with explicit
  deferral of the rest; all governance rules carry over from D-019
  unchanged.
- **Source:** D-019; MASTER_PLAN §4; PROJECT_RULES §6–§8, §32–§33;
  D-002, D-014 rule 7, D-018, D-020, D-026; human owner approval
  (2026-09-12).

## D-030 — Size-code governance (O/I/L-safe)

- **Status:** **Approved** (governance) — **concrete size-code
  mappings remain OPEN and owner-gated** (no mapping is finalized or
  invented here).
- **Decision:** The generation/governance rule that guarantees size
  codes avoid O/I/L, closing D-020's open sub-gate at the governance
  level:
  1. **Forbidden characters:** size codes must never contain `O`,
     `I`, or `L` in any position (D-014 rule 7; no exception is
     created).
  2. **Charset:** uppercase Latin ASCII only (D-014 rule 5); no
     digits in size codes unless a future owner-approved mapping
     requires them.
  3. **Ownership/approval:** size codes are created and approved by
     the human owner (variant-defining vocabulary rule, D-019);
     deterministic tooling may derive/validate candidates; AI may
     **propose** codes into the review queue — AI never assigns a
     code (D-014 rule 12, D-017 rule 7).
  4. **Immutability:** a size code is frozen once referenced by an
     approved term/SKU (D-014 rule 10); corrections follow the
     deactivate + recreate path — an existing term never gets its
     code renamed in place.
  5. **New code for an existing term:** if a term needs a different
     code, the term is deprecated with its code preserved and a new
     term (with the new code) is created; historical SKUs remain
     resolvable via the deprecated term (D-014 rule 14, D-019 rule 3).
  6. **Aliases never share a code:** one canonical code per active
     term; aliases resolve to the term, not to a second code.
  7. **Family context:** the code namespace is scoped within the
     size family (D-020); the same code string may exist in two
     families only if the owner approves it explicitly, and SKUs
     remain unambiguous because the variant's term is unique within
     its product's declared family.
  8. **SKU interaction:** the size code occupies the size position of
     the D-018 suffix (Color, then Size); collision handling is the
     D-014 `-2` emergency valve only — never a numbering scheme.
  9. **Collision handling (registry):** a proposed code colliding
     with an active term in the same family is rejected at
     proposal/validation time; the human chooses a different code.
  10. **No concrete mappings:** no letter↔code value list is created
      by this decision. Concrete size-code mappings (e.g., for alpha
      sizes) remain **OPEN and owner-gated**; until approved, size
      codes simply cannot be issued for any term.
- **Resolves:** the governance portion of D-020's open sub-gate
  (size-code convention); the **concrete size-code mappings remain
  OPEN** as a separate owner sub-decision (register item 15).
- **Rationale:** D-014 rule 7 makes O/I/L avoidance mandatory; this
  decision fixes who may create codes, how collisions and
  corrections work, and how codes interact with SKUs — deterministically
  — while leaving every concrete mapping to the owner (nothing
  invented).
- **Source:** D-014 rules 5/7/10/12/14; D-017; D-018 rule 6; D-019,
  D-020; PROJECT_RULES §10, §32; human owner approval (2026-09-12).

## D-031 — Business data configuration — Batch 1 (store structure)

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** The owner-approved concrete business configuration,
  recorded in full in
  `docs/phases/phase-02-5-business-data-configuration.md`:
  1. **Category structure:** 2 primary categories (پوشاک زنانه،
      پوشاک مردانه) with 12 women's and 8 men's subcategories as
      listed in the Phase 2.5 document. Category is a controlled
      vocabulary (Registry v1) and is **NOT variant-defining**. No
      category may be added, removed, renamed, merged, or
      reorganized; future category changes require a new explicit
      owner decision.
  2. **Variant model unchanged:** variant-defining attributes remain
      exactly {Color, Size} (D-018); per-axis applicability; zero
      active axes = simple product; inseam remains deferred; no
      other attribute creates variants.
  3. **Registry v1 composition unchanged:** exactly `color`, `size`,
      `category` (D-029). Brand, material, pattern, style, season,
      usage, collar, sleeve, length, closure, and fit remain outside
      Registry v1; promotion is a separate owner decision each.
  4. **Color vocabulary:** 25 owner-approved canonical Persian terms
      (مشکی، سفید، طوسی، ذغالی، طوسی روشن، کرم، بژ، قهوه‌ای،
      نسکافه‌ای، سرمه‌ای، آبی، آبی روشن، آبی نفتی، سبز، سبز زیتونی،
      سبز تیره، قرمز، زرشکی، صورتی، صورتی روشن، بنفش، نارنجی، زرد،
      خاکی، شتری). No English labels invented; no aliases invented;
      **no SKU codes assigned** — the color-code mapping remains an
      explicit owner-gated task (D-030/D-014 rule 7).
  5. **Size families:** owner-approved terms in three families —
      Alpha (XS, S, M, L, XL, XXL, 3XL, 4XL); Numeric (34–54 step 2,
      11 values); Pants Waist (28–44 step 2, 9 values). Shoe size
      excluded (footwear outside initial scope). No size-code
      mappings; no equivalence links; no cross-family conversion.
      Family-scoped semantics per D-020/D-030.
  6. **Approved product attributes:** 8 general/product-level
      (برند/Brand, جنس/Material, رنگ/Color, سایز/Size, طرح/Pattern,
      مدل/Style, فصل/Season, کاربرد/Usage) and 5 garment-specific
      (نوع یقه/Collar, نوع آستین/Sleeve, قد لباس/Length,
      نوع بسته‌شدن/Closure, نوع فیت/Fit). Color and Size remain the
      only variant-defining axes; all others are product-level
      unless a future owner decision changes this. Fit is recorded
      as a product-level attribute, not promoted into Registry v1.
      The approved list covers attribute names only — no concrete
      value lists for non-registry attributes are approved or
      invented.
  7. **Data-entry principle:** the human seller enters human-readable
      values (e.g., مشکی، XL); the future deterministic system may
      resolve term → approved SKU code. The mapping is **not**
      implemented or invented now; AI must never assign or invent
      SKU codes; D-014/D-015 identifier rules are unchanged.
  8. **AI authority unchanged:** all Phase 2 restrictions preserved
      (propose/recommend/draft/enrich/summarize/suggest only —
      never create/activate/modify/delete terms, assign codes or
      identifiers, execute transitions, publish, import, or resolve
      exceptions).
- **Resolves:** the concrete **category values**, **color terms**
  (display values), and **size terms** portions of the Registry v1
  concrete-values gate (register items 3 and 15). The color/size
  **SKU-code mappings**, size equivalence mappings, color/size
  aliases, physical Excel mapping, general data-entry language,
  SEO slug, inventory constraints, and Phase 3+ decisions remain
  **OPEN**.
- **Rationale:** Owner-supplied configuration closes the value-gates
  that Phase 2 deliberately left owner-gated, without inventing any
  code mapping, alias, English label, or new rule; all D-014–D-030
  governance applies unchanged to the approved values.
- **Source:** Human owner approval of the Batch 1 Business Data
  Configuration proposal (2026-09-12); D-014–D-030;
  `docs/phases/phase-02-5-business-data-configuration.md`.

---

## D-032 — Business data configuration — Batch 2 (color/size SKU-code mappings)

- **Status:** **Approved** (2026-09-12, human owner) — a concrete,
  owner-approved **realization** of the D-014/D-030 governance rules;
  no governance rule is altered.
- **Decision:**
  1. **Color codes (25):** owner-approved one-to-one canonical color
     term → SKU code — BK, WHT, GRY, CHR, GY1, CRM, BEG, BRN, NCF,
     NVY, BU, BU1, PTB, GRN, VGR, DGN, RED, BRG, PNK, PK1, PRP, RNG,
     YW, KHK, CAM (order follows the D-031 color list).
  2. **Owner O/I/L correction:** the owner's initial proposal used
     `BLK`, `BLU`, `YLW` (each containing `L`, forbidden by D-014
     rule 7). The owner reviewed the conflict and approved the
     O/I/L-safe replacements `BK`, `BU`, `YW`. D-014 and D-030 remain
     fully intact — **no exception or deviation was created**.
  3. **Size codes (family-scoped):** Alpha — XS→XS, S→S, M→M,
     L→LG, XL→XG, XXL→XXG, 3XL→3XG, 4XL→4XG (separate O/I/L-safe
     codes per D-020 rule 9; display labels remain `L`, `XL`, per
     D-020 rule 4); Numeric — 34→34 … 54→54; Pants Waist — 28→28 …
     44→44 (canonical value = code; digits permitted via an
     owner-approved mapping, D-030 rule 2). Numeric 42 and Pants
     Waist 42 remain **distinct terms in distinct families**.
  4. **No aliases and no equivalence links** are created; the alias
     registry stays empty and cross-family conversion stays
     human-curated only (D-019 rule 5, D-020 rule 7).
  5. **SKU examples are illustrative only** (P00001-BK-M,
     P00001-WHT-XG, P00002-BRN-42, P00003-BK, P00004); no products,
     SKUs, or runtime generation are created.
  6. **Governance unchanged (D-014/D-030):** codes immutable once
     referenced; one code per active term; family-scoped namespace;
     collisions rejected; the D-014 `-2` valve is the only collision
     mechanism; AI may validate but never assign/create/change/delete
     an approved code; approved deterministic tooling may derive SKU
     strings from approved Product ID + approved codes and validate
     uniqueness.
- **Resolves:** the color and size **SKU-code mappings** portions of
  register items 3 and 15. **Remaining open:** color/size aliases,
  size-equivalence mappings, physical Excel mapping, general
  data-entry language, SEO slug, inventory constraints, promotion of
  non-v1 attributes, Phase 3+ decisions.
- **Rationale:** Closes the last value-gates of the product-data
  vocabulary with owner-approved, rule-compliant codes; the L
  conflicts in the initial proposal were caught by the batch's own
  validation and resolved by the owner rather than silently deviating
  from D-014/D-030.
- **Source:** Human owner approval of Batch 2 (2026-09-12), including
  the explicit O/I/L-safe replacement decision; D-014, D-020, D-030,
  D-031; `docs/phases/phase-02-5-business-data-configuration.md`.

---

## D-033 — Product Master Excel template (physical workbook contract)

- **Status:** **Approved** (2026-09-12, human owner) — the concrete
  physical realization of the D-028 semantic import contract; no
  semantic rule is altered.
- **Decision:** the Product Master workbook is `product-master.xlsx`
  with exactly four sheets — `محصولات` (one row per product),
  `تنوع‌ها` (one row per variant), `راهنما` (Persian seller guide,
  never imported), `گزینه‌ها` (approved controlled values + dropdown
  backing, never imported). The **normative column list, order, data
  types, required/optional status, canonical value mappings,
  validation behavior, import mapping, and provenance behavior are
  specified in full in
  `docs/phases/phase-02-5-excel-master-template.md`** (owner-approved
  via this decision) and summarized here:
  1. **Products sheet (28 columns):** Product ID (`P00001`, human
     input, required), name (required), optional name/brand/material/
     pattern/style/season/usage/collar/sleeve/length/closure/fit/
     descriptions/SEO (deferred optional), primary category + leaf
     category (both controlled, required — two columns because
     identical leaf names exist under both primaries as separate
     Batch 1 terms), D-024 product price fields (list price required-
     if, product sale price + validity optional), media references
     (`|`-separated; ≥1 required for publication), product status +
     publication status (exact Persian→canonical mapping), created
     date (required). **Color/Size are not product-level columns**
     (variant axes live on the variants sheet only).
  2. **Variants sheet (10 columns):** Variant ID (blank at input →
     approved deterministic tooling generates canonical UUIDv4 after
     human promotion; if present, validated, never reused), Product
     ID (required, must match a product row), SKU (blank → tooling
     derives per D-014/D-032; if present, validated, never
     auto-corrected), Color term, Size family + Size term (exact
     active-term matching; size must belong to the selected family),
     D-024 variant override + D-025 variant sale + validity, variant
     status (mirrors product lifecycle, D-022 rule 7).
  3. **Active axes are read from the rows deterministically** (D-018):
     an axis is active iff at least one variant row fills it, and then
     every row of the product must fill it consistently; zero variant
     rows = simple product; duplicate active-axis combinations are
     rejected (D-014 rule 11).
  4. **Blank = `NOT_PROVIDED`; exact `نامشخص` = `UNKNOWN`; invalid
     content = rejected** — the D-028/D-021 three-state semantics,
     preserved exactly.
  5. **Prices:** numeric Toman only (D-010); formatted strings
     rejected; sale < applicable base enforced; precedence per
     D-024/D-025 unchanged.
  6. **Statuses:** exact Persian↔canonical mapping (پیش‌نویس/فعال/
     بایگانی; منتشرنشده/در بررسی/منتشرشده/برداشته‌شده); no new
     statuses; publication honored only through the D-023 path with
     the human dry-run promotion as the human-approved transition.
  7. **Vocabularies:** exact Batch 1 values only (categories
     primary-scoped; 25 colors with D-032 codes; 3 size families with
     D-032 codes); no aliases, no equivalence mappings, no fuzzy
     matching, no automatic vocabulary creation.
  8. **No inventory/stock column exists.** D-016.I stays open.
  9. **Import:** one run = one D-027 event; per-row D-017 identifier
     idempotency (distinct mechanisms); every value gets `IMPORTED`
     provenance (D-026) with workbook/sheet/row/column reference;
     dry-run first; human promotion; partial failure writes nothing.
- **Resolves:** the **physical Excel sheet/column mapping** (the last
  open portion of D-016.L / register item 22; previously pending the
  owner workbook). **Not resolved:** aliases, size-equivalence
  mappings, SEO slug language, general data-entry language (the
  Persian workbook UI is batch-scoped, not a project-wide decision),
  inventory constraints, promotion of non-v1 attributes, Phase 3+
  decisions.
- **Rationale:** Makes the D-028 contract concretely implementable
  without inventing the owner's original column names: the owner
  approved this Persian/RTL-first physical layout as the authoritative
  template contract. The two-column category encoding is the faithful
  physical representation of the approved Batch 1 tree (separate terms
  per primary), not a new concept.
- **Source:** Human owner approval of Batch 3 (2026-09-12); D-028 and
  its import specification; D-010, D-014, D-015, D-017–D-022, D-024,
  D-025, D-031, D-032;
  `docs/phases/phase-02-5-excel-master-template.md`.

## D-034 — WooCommerce identity mapping & mapping registry

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** The five identifiers are mapped, never conflated
  (extends D-014/D-015/D-017 to the WooCommerce context; normative
  design in `docs/phases/phase-03-1-woocommerce-foundation.md` §2):
  1. **Product ID** (`P00001`) — ours, business-facing, immutable;
     stored in Woo for reference; **not** the Woo product ID.
  2. **Variant ID** (UUIDv4) — ours, internal identity, immutable;
     **not** the SKU and **not** the Woo variation ID.
  3. **SKU** — ours, business/inventory identifier; stored in Woo's
     `sku` field; never Woo's internal identity.
  4. **WooCommerce product ID** — platform-owned numeric, generated
     by Woo at creation.
  5. **WooCommerce variation ID** — platform-owned numeric, generated
     by Woo at creation.
  A conceptual **mapping registry** connects them one-to-one:
  Product ID ↔ Woo product ID; Variant ID ↔ Woo variation ID; color
  term ↔ `pa_color` term ID; family-scoped size term ↔
  `pa_size-{family}` term ID; category term (primary + leaf) ↔ Woo
  category ID. The registry is written only by approved deterministic
  tooling at first successful creation/read-back; conflicts route to
  human review; it is never hand-maintained, never fuzzy-matched, and
  **does not exist yet** — it is a Phase 3 implementation requirement.
  Woo numeric IDs are internal technical identifiers, never our
  business identity, never renumbered/reassigned; lost linkages are
  repaired by human decision, not silently.
- **Rationale:** Preserves D-015/D-017 identity separation at the
  WooCommerce boundary; the registry is the smallest deterministic
  mechanism that prevents duplicate creation and identity drift.
- **Source:** D-003, D-014, D-015, D-017; PROJECT_RULES §13, §25;
  human owner approval (2026-09-12).

## D-035 — Simple vs variable product-type mapping

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** Exactly two WooCommerce product types, mapped
  deterministically from the D-018 active axes (foundation doc §3):
  1. **Zero active axes** → Woo type `simple`; SKU = Product ID.
  2. **≥ 1 active axis** (Color only, Size only, or Color + Size) →
     Woo type `variable` with the corresponding attribute(s) and one
     variation per active-axis combination.
  A single-variation variable product stays `variable` (no demotion
  heuristic). Each of our variants maps 1:1 to a Woo variation,
  keyed through the D-034 registry. Product-level-only differences
  are separate products (D-018 rule 4) and separate Woo products. No
  third product type exists; non-Color/Size attributes never create
  variations.
- **Rationale:** Faithful, deterministic realization of D-018/D-031
  in WooCommerce's native model without new concepts.
- **Source:** D-018, D-031; MASTER_PLAN §4; human owner approval
  (2026-09-12).

## D-036 — WooCommerce category mapping

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** The exact Batch 1 tree (D-031) maps to a two-level
  WooCommerce product-category hierarchy (foundation doc §4): the two
  primaries (پوشاک زنانه، پوشاک مردانه) are top-level categories;
  each of the 12 women's and 8 men's leaves is a child category under
  its own primary. **Duplicate leaf names stay distinguishable**
  (تیشرت زنانه vs تیشرت مردانه) — separate child categories under
  separate parents; no leaf is merged or shared across primaries. The
  D-033 columns map 1:1 (دسته‌بندی اصلی → parent; زیردسته →
  primary-scoped child); a leaf under the wrong primary is INVALID.
  No extra categories; no runtime category creation (the seed is the
  owner-approved D-031 tree). Category is not a variant-defining axis
  and creates no Woo attribute.
- **Rationale:** The simplest faithful mapping that preserves the
  owner-approved term structure exactly.
- **Source:** D-031, D-018, D-033; human owner approval (2026-09-12).

## D-037 — WooCommerce attribute architecture & size-family strategy

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** WooCommerce attribute architecture (foundation doc
  §5):
  1. **Color:** one global attribute `pa_color` with the 25
     owner-approved terms (D-031); variation-defining; term display
     name = Persian canonical value; term slug = lowercase D-032
     code; the D-032 code remains our canonical code; the Woo term ID
     is a mapped technical id (registry).
  2. **Size:** **one global attribute per approved family** —
     `pa_size-alpha`, `pa_size-numeric`, `pa_size-waist` — because a
     single shared size attribute would collapse Numeric 42 and Pants
     Waist 42 into one term and destroy the D-020/D-032 family-scoped
     semantics. A product uses exactly the attribute of its declared
     family (product-level context, D-020 rule 3); Numeric 42 and
     Pants Waist 42 remain distinct Woo terms; no merge, no
     equivalence, no automatic conversion. Alpha slugs are the
     lowercase D-032 codes (`lg`, `xg`, …); display names stay
     conventional (`L`, `XL`) per D-020 rule 4.
  3. **Size Family** is **not** a customer-facing attribute — it
     remains internal mapping/context that selects which size
     attribute a product uses.
  4. **All other approved attributes** (Brand, Material, Pattern,
     Style, Season, Usage, Collar, Sleeve, Length, Closure, Fit) are
     **not** created as Woo global attributes now — their Woo
     representation is an **OPEN** decision, because promotion into
     controlled vocabularies is a separate owner decision (D-019/
     D-031); only Color and Size are variation attributes (D-018).
  5. Latin slugs are internal identifiers, **not** the SEO URL
     decision (D-016.M stays open). Runtime term creation does not
     exist; terms are seeded from the owner-approved registries
     (D-019: humans create, AI proposes only).
- **Rationale:** Preserves family-scoped size semantics in a platform
  whose attributes are flat; keeps variation-defining and
  informational attributes strictly separated; invents no vocabulary.
- **Source:** D-018, D-020, D-029, D-031, D-032; D-014 rule 7;
  human owner approval (2026-09-12).

## D-038 — WooCommerce price mapping

- **Status:** **Approved** — the price-divergence sub-gate is now
  **resolved via D-048** (Option A, owner-approved 2026-09-13);
  D-024/D-025 semantics are untouched.
- **Decision:** Field mapping (foundation doc §6; numeric Toman,
  D-010): our list price → Woo `regular_price` (product); variant
  override → variation `regular_price`; sale price (+ validity end) →
  `sale_price` (+ sale-end field; no start-date field is used —
  D-025 has no start scheduling). Pre-write validation: numeric
  integers only, formatted strings rejected; sale < applicable base;
  sale ≥ base rejected, never clamped; zero/negative effective price
  invalid; expired sales ignored; unresolved base price never written
  or guessed; AI never creates/changes a production price (Red tier).
  **Known divergence (documented, not hidden):** our D-024 effective
  precedence is *valid variant sale → valid product sale → variant
  override → product list price*; Woo's native fallback for a
  variation commonly does not cascade a parent-level sale onto
  variations carrying their own prices, so the case "product-level
  sale + variant override + no variant sale" can display differently.
  Candidate resolutions — ~~OPEN owner sub-gate~~ **resolved via
  D-048 (owner-approved 2026-09-13): A** — approved tooling
  materializes the canonical resolution into the displayed fields at
  each affected change (base fields never mutated); **B)** config
  constraint and **C)** accept Woo-native display were the
  alternatives, not chosen. The divergence case is now resolved
  deterministically per D-048. Exact Woo native behavior is an
  implementation-time verification point.
- **Rationale:** Maps D-024/D-025 1:1 without changing them; names
  the real platform conflict instead of hiding it.
- **Source:** D-010, D-024, D-025; PROJECT_RULES §11, §32; human
  owner approval (2026-09-12).

## D-039 — Lifecycle & publication projection

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** Our D-022/D-023 state machines **remain canonical**;
  WooCommerce's single post `status` field cannot represent both, so
  Woo receives a **projection** (foundation doc §7):
  `draft` → no Woo record yet (creation at entry to `active`);
  `active` + `unpublished`/`in_review` → hidden record;
  `active` + `published` → published (only after the Red-tier human
  approval, executed by approved tooling);
  `active` + `withdrawn` → hidden, preserved;
  `archived` (any publication) → hidden, preserved, **never
  deleted** (deletion is destructive, RULES §22). No new business
  state is invented; a native Woo status is never claimed equivalent
  to a D-022/D-023 state — it is a projection of one. Woo transitions
  execute only after the corresponding human-approved canonical
  transition; forbidden canonical transitions are impossible in the
  projection. AI never executes transitions. Field-level projection
  (status vs visibility fields per Woo version) is an
  implementation-time verification point; the contract above is
  normative.
- **Rationale:** Keeps the approved state machines authoritative
  while producing a deterministic, human-gated rendering into Woo.
- **Source:** D-022, D-023, D-021; PROJECT_RULES §22, §32; human
  owner approval (2026-09-12).

## D-040 — Media mapping

- **Status:** **Approved** — media **storage sub-decision OPEN**.
- **Decision:** D-033 media references map to WooCommerce product
  images (foundation doc §8): first reference → primary/featured
  image; remaining references → gallery in the given
  (`|`-separated) order. Alt text: deterministic default = product
  name; richer alt text may come from Media records/AI suggestions
  (Yellow tier, provenance-tagged); nothing invented. References
  stay **references, not binaries**: whether the implementation
  uploads binaries into the Woo media library or attaches external
  URLs is an **OPEN storage decision** (no provider chosen, nothing
  uploaded, no media infrastructure in this batch). Media sync runs
  via approved tooling after human promotion, like all writes. The
  D-021 publication minimum (≥ 1 image) is unaffected.
- **Rationale:** Completes the publication-minimum path to the
  storefront without choosing storage prematurely.
- **Source:** D-021, D-026, D-033; human owner approval (2026-09-12).

## D-041 — Inventory boundary (Phase 3)

- **Status:** **Approved** (the boundary) — **D-016.I remains OPEN**;
  no inventory architecture is designed here.
- **Decision:** Phase 3 establishes only (foundation doc §9):
  1. **Where inventory will eventually be read:** WooCommerce
     (transactional inventory Source of Truth, D-003, RULES §12).
  2. **What may eventually write it:** only approved deterministic
     tooling through idempotent, auditable flows (future phase);
     never AI; never Excel (the D-033 workbook has no stock columns).
  3. **What Phase 3 Batch 1 does NOT implement:** stock
     synchronization, stock fields at sync time, stock writes,
     order/stock event handling. No stock field is added to the Excel
     contract; D-016.I is not closed.
- **Rationale:** Fixes the boundary without pre-empting the still-
  open inventory design.
- **Source:** D-003, D-016.I, D-028, D-033; PROJECT_RULES §12; human
  owner approval (2026-09-12).

## D-042 — Synchronization boundary & n8n responsibility split

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** Responsibility split unchanged (D-003/D-004/D-005):
  Product Master = canonical business data; n8n = orchestration only
  (triggers, sequencing, retries, event records, error routing,
  notifications — never a data store, never a source of truth);
  WooCommerce = transactional execution; AI = proposal/enrichment
  (Yellow tier); Human = business-critical authority. Sync directions
  are **explicit per field — no default bidirectional field sync**
  (foundation doc §11):
  1. **Product Master → Woo:** identity, taxonomy, attributes,
     prices, descriptions/SEO, media refs, publication projection —
     authoritative source = Product Master; trigger = human-promoted
     sync run (D-027 event); full pre-write validation; Red tier for
     publish and price-affecting writes; conflicts → human review,
     never silent overwrite.
  2. **Woo → Product Master:** created Woo IDs only (registry
     write-back) — technical facts, automatic and logged; duplicates
     → human review.
  3. **Woo → operational views (future):** stock, orders, customers
     as read-only references (minimization, RULES §28).
  4. **Woo → Product Master field sync of PM-owned fields:** **not
     permitted**; Woo-side manual edits of PM-owned fields are
     divergences — detected on read-back comparison and routed to
     human review; no silent overwrite in either direction.
  Woo-owned transactional fields (stock, orders, customers, coupons)
  are never written by Product Master flows (D-041, D-016.I open).
- **Rationale:** Prevents silent bidirectional drift; keeps each
  system's authority exactly where the approved architecture put it.
- **Source:** D-003–D-007, D-017, D-027, D-041; PROJECT_RULES §13,
  §14, §25, §28; human owner approval (2026-09-12).

## D-043 — WooCommerce API contract (conceptual)

- **Status:** **Approved** as a conceptual contract — exact endpoint
  versions and field-level API details are **implementation-time
  verification points**; no API is called and no code is written in
  this batch.
- **Decision:** Required resource areas and their contracts (official
  WooCommerce REST API family, D-012 ladder; foundation doc §10):
  products (create/update/read), variations (batch create/update/
  read), product categories (one-time seed/read), product attributes
  (one-time seed/read), attribute terms (one-time seed/read), media
  (upload or reference per D-040). Every write is idempotent under
  D-027 (one event per operation) and keyed by the D-034 registry
  (create only if the registry shows no linkage, with deterministic
  lookup as second guard). Source-of-truth direction per D-042
  (business fields ours → Woo; Woo IDs back to the registry). Human
  approval: record creation follows human-promoted flows; **delete is
  Red tier / destructive (RULES §22)** — prefer hide/archive over
  delete. Error behavior per D-044. **No credentials exist and none
  are requested in this batch.**
- **Rationale:** Fixes the integration surface and its guarantees
  without writing code or inventing provider specifics.
- **Source:** D-012, D-017, D-027, D-034, D-042; PROJECT_RULES §15,
  §22, §25; human owner approval (2026-09-12).

## D-044 — Sync idempotency & error handling

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:**
  1. **Identifier-level (D-017):** Product ID / Variant ID / SKU stay
     the identity keys of our data; Woo identifiers are mapped via
     the D-034 registry; creates run only when the registry shows no
     existing linkage; duplicates are flagged, never merged; SKU is
     never Woo's internal identity and never a fuzzy-match key.
  2. **Event-level (D-027):** every sync operation is an event with a
     (source system, event ID) key; identical repeats skipped and
     logged; conflicting repeats are integrity errors → human review;
     terminal states never re-entered. The two mechanisms remain
     distinct and complementary.
  3. **Error classification (foundation doc §12):** retryable —
     Woo/network unavailability, timeout-before-response, ambiguous
     timeout (retry only after read-back reconciliation, never blind
     re-create), rate limiting (respect provider backoff), partial
     response; non-retryable — authentication failure (halt, human
     fixes credentials), our validation failure (human corrects the
     data), duplicate/conflicting resource (human review, no silent
     adoption), malformed response, immutable identifier mismatch
     (integrity error, never silently relinked). Retry counts/backoff
     are set per workflow at Phase 5 — no arbitrary numbers invented
     here. Human review exists for every data-integrity conflict;
     errors are never hidden (RULES §24, §41).
- **Rationale:** Extends the approved idempotency decisions to the
  WooCommerce boundary with deterministic, honest failure behavior.
- **Source:** D-017, D-027, D-034; PROJECT_RULES §24–§25, §41; human
  owner approval (2026-09-12).

## D-045 — Security & credentials boundary

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** The credential boundary for the WooCommerce/n8n
  integration (no secrets exist yet; none requested in this batch;
  RULES §16–§18, §27 restated for this context):
  1. Future secrets — WooCommerce API credentials, n8n credentials,
     hosting credentials (Phase 4), external API credentials — are
     **never** stored in Git, Markdown/docs, Excel, AI prompts, logs,
     or hard-coded workflow nodes.
  2. Stored only via environment/secret-management at implementation
     time; the secret-management tooling selection remains register
     row 8 (OPEN).
  3. **Least privilege:** read-only credentials where possible;
     write credentials only for approved flows; Freebuff and AI
     agents never receive unrestricted production credentials.
  4. Separate credentials per environment (development/staging/
     production; RULES §18); no experimental code against production.
  5. Exposure → STOP and report immediately; rotate when appropriate.
  No secret-management implementation happens in this batch.
- **Rationale:** Applies the project's standing security rules to the
  Phase 3 integration surface before any credential exists.
- **Source:** PROJECT_RULES §16–§18, §27; SECURITY.md §1–§3; human
  owner approval (2026-09-12).

## D-046 — WooCommerce mapping registry (conceptual design)

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** The complete conceptual design of the D-034 mapping
  registry (normative in
  `docs/phases/phase-03-2-woocommerce-sync-architecture.md` §2):
  1. **Entry types / authority:** Product (Product ID ↔ Woo product
     ID); Variation (Variant ID ↔ Woo variation ID); Category
     (primary+leaf term ↔ Woo category ID); Color term (↔ `pa_color`
     term ID); Size term (family-scoped pair ↔ `pa_size-{family}`
     term ID); Media reference (↔ Woo attachment ID). The canonical
     side is always authoritative; Woo IDs are technical facts
     written back after creation; entries are never derived by fuzzy
     name matching.
  2. **Uniqueness:** one active entry per canonical key, and a Woo ID
     in at most one active entry per type (both directions enforced;
     violations are MAPPING_CONFLICT integrity errors). The SKU is
     stored as **data, not identity** — the SKU→Variant ID
     association is derived and validated, never the lookup key
     (D-015/D-017 unchanged).
  3. **Field classes:** immutable (canonical key, creation
     timestamp); write-once (Woo ID/slug at creation — changed only
     through the stale-recovery flow); mutable metadata (status
     active/stale/orphaned, last-verified, notes).
  4. **Creation:** approved deterministic tooling only, inside a
     human-promoted sync flow; categories/terms pre-seeded from the
     owner-approved registries (D-031/D-032) by create-if-absent on
     exact keys; products/variations create only on registry miss;
     D-027 event per creation; D-026 provenance per entry.
  5. **Updates:** Woo IDs never updated in place — replacement goes
     through stale + human review + a new entry; metadata maintained
     by tooling, logged.
  6. **Lookup:** exact key → single active entry; no fuzzy matching,
     no name search, no confidence scoring; deterministic second
     guard (read Woo by stored external reference) before any create;
     a hit without a registry entry = duplicate-resource conflict →
     human review, never silent adoption.
  7. **Missing/stale/conflicting/orphaned states:** missing = normal
     pre-create path; stale = entry marked (never deleted), re-link
     after human review; conflicting = integrity error → human
     review, never silently re-linked; orphaned = flagged for human
     decision (hide/preserve by default; destructive cleanup needs
     explicit approval, RULES §22).
  8. **Provenance/idempotency:** entries carry D-026 provenance
     (append-only); the registry is the identifier-level (D-017) half
     of operational idempotency — distinct from D-027 event-level.
- **Rationale:** The complete deterministic linkage model that makes
  duplicate prevention and safe reconciliation possible; physical
  storage technology remains implementation-deferred.
- **Source:** D-014, D-015, D-017, D-026, D-027, D-034, D-042, D-044;
  PROJECT_RULES §10, §22, §25; human owner approval (2026-09-12).

## D-047 — Field-level sync contract & CRUD contract

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** The field-level synchronization contract and the
  product/variation CRUD contract, as specified in full in
  `docs/phases/phase-03-2-woocommerce-sync-architecture.md` §3–§4
  and §7:
  1. **Field-level rules** for every synced field group (identity,
     names, descriptions, categories, Color, Size, prices/sale
     prices, lifecycle, publication, media, inventory, SEO,
     non-registry attributes): canonical owner, Woo projection,
     direction (always PM → Woo; Woo IDs back to the registry),
     allowed write actor (approved deterministic tooling), Woo-side
     manual edits not allowed (divergence → review queue, canonical
     value preserved, optional human-authorized re-projection —
     never silent overwrite, never Woo-as-truth), UNKNOWN/
     NOT_PROVIDED behavior preserved per field, AI may
     propose/draft/suggest only (Yellow, provenance-tagged),
     deterministic tooling executes only within human-promoted flows,
     approval = run promotion (Red tier where the field is
     publication- or price-affecting). **No default bidirectional
     sync anywhere** (D-042). Inventory is Woo-owned; PM never
     writes stock (D-041). SEO slug stays unprojected while the
     language gate is open (D-016.M).
  2. **CRUD contract:** Create/Update/Read Product, Create/Update/
     Read Variation, hide/withdraw/archive behavior — each with
     preconditions, canonical validation, registry lookup, D-027
     idempotency key, payload validation, post-write read-back
     verification, failure handling per D-044, compensation concept
     (hide + flag; **no destructive delete by default**, RULES §22),
     and audit/provenance. `draft` products have no Woo record (D-039);
     reads are verification/reconciliation only — never a source of
     business truth.
- **Rationale:** One deterministic, per-field operational contract
  implementing D-042's direction rules without opening any
  bidirectional drift surface.
- **Source:** D-021–D-023, D-026, D-027, D-034–D-045; PROJECT_RULES
  §22, §24–§25, §32; human owner approval (2026-09-12).

## D-048 — Price-sync architecture (D-038 sub-gate resolution)

- **Status:** **Approved** (2026-09-13, human owner) — **Option A:
  canonical-layer projection.**
- **Decision:** Resolves the D-038 open sub-gate with
  **Option A — canonical-layer projection ("materialize at sync")**:
  approved deterministic tooling computes the D-024/D-025 effective
  price resolution and writes it into the WooCommerce fields Woo
  actually displays (variation `sale_price`/`regular_price`) at every
  affected change; base/list and override fields are never mutated;
  sale-expiry is handled by deterministic scheduled re-projection
  (surfaced, logged, bounded — never silent). Full problem analysis,
  candidate comparison (A/B/C), and consequences:
  `docs/phases/phase-03-2-woocommerce-sync-architecture.md` §1.
- **Why this is a technical consequence, not a new business rule**
  (stated explicitly per the batch instruction): D-003 + D-024/D-025
  already fix the canonical price resolution as ours, and D-042
  already fixes the direction (PM → Woo projection, never Woo → PM
  for PM-owned fields). Option A changes no price value, no
  precedence, and no approval tier — it only chooses *where* the
  approved resolution is rendered. Option B would invent a new
  business restriction (owner-gated); Option C would knowingly
  display a price contradicting D-024 (a hidden failure on a Red-tier
  value, RULES §24/§41). The owner gate is limited to confirming this
  architectural reading.
- **Consequences if approved:** Woo price fields for PM-owned
  products become projections (never canonical, never hand-edited as
  truth — Woo-side price edits are Red-tier divergences); canonical
  inputs unchanged; every price-affecting write stays Red tier inside
  human-promoted flows; AI never executes; D-038's pre-write
  validation unchanged; exact Woo sale-date field semantics verified
  at implementation.
- **Owner approval (2026-09-13):** Option A approved as recorded;
  alternatives B (config constraint) and C (accept Woo-native display
  with human review) were not chosen. D-024/D-025 remain untouched.
- **Source:** D-010, D-024, D-025, D-038, D-042, D-044; PROJECT_RULES
  §11, §24, §32, §41; batch design (2026-09-12); owner approval of
  Option A (2026-09-13).

## D-049 — Media storage direction

- **Status:** **Approved** (2026-09-12, human owner) — architectural
  direction approved; the concrete **provider/hosting decision remains
  OPEN** (Phase 4, register row 6).
- **Decision:** Architectural direction = **external/object storage +
  Woo references** (options and analysis:
  `docs/phases/phase-03-2-woocommerce-sync-architecture.md` §9).
  Media binaries live in dedicated object storage independent of the
  WordPress install; WooCommerce holds references (featured + gallery
  per D-040). Rationale: media stays portable across store
  migrations/rebuilds (D-001 reusability, RULES §35), the backup/
  restore story stays clean (MASTER_PLAN §10), and image-heavy
  catalogs do not burden WP-instance disk/bandwidth (relevant for
  Iranian hosting constraints). Woo Media Library was rejected as the
  primary store (media entangled with the WP instance; migration/
  restore burden), and the hybrid option was rejected (two sources of
  truth for media). No storage is set up in this batch; file identity
  and duplicate prevention (content-hash dedupe), alt text (D-040),
  and CDN choices are implementation-phase decisions under Phase 4.
- **Source:** D-001, D-040, D-033; MASTER_PLAN §10; PROJECT_RULES §35;
  human owner approval of the direction (2026-09-12).

## D-050 — Green/Yellow/Red authority matrix for WooCommerce operations

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** The operational tier classification for Woo
  operations (`docs/phases/phase-03-2-woocommerce-sync-architecture.md`
  §8):
  1. **Green (autonomous):** reads; deterministic validation;
     registry/safe lookups; dry-run computation; conflict/diff
     detection and reconciliation *reporting*.
  2. **Yellow (monitored):** reversible non-destructive projections
     (hidden-record creation/updates; category/attribute/metadata
     data on hidden records); low-risk metadata updates; alt-text and
     AI-proposed enrichments queued for human review.
  3. **Red (explicit human authorization):** publication projection
     (`published`); withdrawal; **any price-affecting write** (list/
     override/sale projections); inventory-changing operations
     (future); destructive delete; archive/reactivate execution; any
     operation resolving a critical conflict.
  Rules: media attachment to *hidden* records = Yellow; media changes
  affecting a `published` record = Red. When an operation spans
  tiers, the highest tier applies. AI remains propose/prepare-only;
  approved tooling executes Red operations only inside human-promoted
  flows.
- **Rationale:** Makes the abstract RULES §32 tiers concrete and
  checkable per WooCommerce operation without granting AI or tooling
  any new authority.
- **Source:** MASTER_PLAN §9; PROJECT_RULES §32–§33; D-022, D-023,
  D-039, D-042; human owner approval (2026-09-12).

## D-051 — Non-registry attribute representation

- **Status:** **Approved** (2026-09-12, human owner)
- **Decision:** The Woo representation of the product-level attributes
  outside Registry v1 — Brand, Material, Pattern, Style, Season,
  Usage, Collar, Sleeve, Length, Closure, Fit:
  1. **Canonical:** each remains a canonical structured product field
     (free text, outside Registry v1 — D-029/D-031 unchanged; **no
     new controlled vocabulary is created automatically**).
  2. **Woo representation: product meta** (meta/custom fields on the
     product record) — **not** global attributes (that would imply
     store-wide vocabularies and D-019 term governance the owner has
     not granted) and **not** per-product custom attributes (would
     scatter representation); one deterministic meta representation
     with provenance-tagged values.
  3. **Promotion path unchanged:** a future owner decision promoting
     an attribute into a controlled vocabulary can then move its Woo
     representation to a global attribute (D-019/D-029 governance
     applies).
  4. **Color and Size unchanged:** exactly the D-037 variation-
     defining global attributes; nothing here touches them.
  5. Values never invented: NOT_PROVIDED = field omitted; AI may
     suggest values (Yellow, provenance-tagged).
- **Rationale:** Closes the representation question without creating
  vocabularies or expanding variation semantics.
- **Source:** D-018, D-019, D-029, D-031, D-037; human owner approval
  (2026-09-12).

## D-052 — Test/sandbox strategy

- **Status:** **Approved** (2026-09-12, human owner) — the strategy is
  approved; **execution belongs to Batch 3+** and precedes any real
  connection.
- **Decision:** The safe testing strategy before any real Woo
  connection
  (`docs/phases/phase-03-2-woocommerce-sync-architecture.md` §11):
  1. Local/unit validation of canonical data and payload builders
     (D-021/D-024/D-025/D-033 rules) — no network.
  2. Deterministic mock Woo responses covering the D-043 resource
     areas with deliberate success/failure/duplicate/timeout/malformed
     cases per the D-044 classes.
  3. A separate isolated staging Woo instance (RULES §18) with
     throwaway credentials — never production.
  4. Clearly-named test fixtures inside staging only; never real
     business data.
  5. Failure simulation: unavailable, auth failure, validation
     failure, timeout-before-response, ambiguous timeout (read-back
     reconciliation), rate limiting, partial batch, malformed
     response.
  6. Duplicate-event simulation: identical (source, event ID) →
     skipped_duplicate; conflicting payload → integrity error;
     double-create attempts blocked by the registry.
  7. Conflict simulation across the D-044 classes (§6) → correct
     review-queue routing, no silent resolution.
  8. Price-divergence simulation: the D-048 case + expiry
     re-projection window.
  9. Rollback/compensation tests: hide-and-flag compensation;
     registry stale/recreate flows.
  10. **Production-readiness gate:** all of the above green + human
      review of the test report before any production credential
      exists (RULES §23, §43).
- **Source:** PROJECT_RULES §18, §23, §43; D-043, D-044; human owner
  approval (2026-09-12).

## D-053 — Local-first development environment & promotion model

- **Status:** **Approved** (2026-09-13, owner directive: the project is
  now explicitly LOCAL-FIRST).
- **Decision:** All Phase 3 implementation and testing happens first in
  a **local development environment** (macOS development machine:
  WordPress + WooCommerce, database, n8n, project services, mock/test
  services), then promotes along **Local → Staging → Production**
  without redesign ("change configuration, not business logic").
  Normative design: `docs/phases/phase-03-3-local-development-
environment.md`. Business rules, canonical schemas/contracts, sync/
  CRUD/idempotency/conflict contracts (incl. **D-048 Option A**
  projection behaviour), validation, authority tiers, adapter
  interfaces, and log format are **identical across environments**;
  URLs, credentials, storage provider, seed/test data, observability
  settings, and sizing are **per-environment**. A local development
  stack is development tooling (D-007, RULES §18/§43, MASTER_PLAN
  §11) — it does **not** open Phase 4: no hosting/VPS selection, no
  production infrastructure, and staging/production env files are
  created only in their own phases.
- **Rationale:** Directly implements the owner directive and the
  approved environment-separation ladder; makes promotion a
  configuration change rather than a redesign.
- **Source:** D-001, D-007, D-012, D-013, D-042, D-047, D-050, D-052;
  MASTER_PLAN §11/§16; PROJECT_RULES §18, §43; owner directive
  (2026-09-13).

## D-054 — Local runtime technology (Docker Compose)

- **Status:** **Approved** (2026-09-13, human owner).
- **Decision:** **Docker Compose** is the default local
  runtime: one declarative stack for `wordpress` (with WooCommerce),
  `woodb` (MySQL/MariaDB), `canonical-db` (per D-055), `n8n`, the
  media store (per D-056), and the `mock-woo` adapter; named volumes
  (`woo_data`, `canonical_data`, `n8n_data`, `media_data`); shared
  internal network; **localhost-only** published ports; documented
  destroy/recreate reset. Alternatives analyzed and rejected: native
  macOS installs (host drift, manual version pinning, poor reset/
  portability for 6+ cooperating services) and a remote dev VPS
  (Phase 4 hosting territory; violates local-first). Optimizes for
  reproducibility, easy reset, portability, similarity to future
  server deployment, and low operational complexity (RULES §44).
  The Compose stack and local scaffolding were implemented in Phase 3
  Batch 4 (`local/infra/docker-compose.yml`; `local/README.md`) after
  this approval.
- **Source:** D-007, D-013, D-053; PROJECT_RULES §18, §44; batch
  design (2026-09-13); owner approval (2026-09-13).

## D-055 — Canonical project data storage (relational application
 database)

- **Status:** **Approved** (2026-09-13, human owner; database
  architecture per RULES §4 approval flow).
- **Decision:** Canonical project data (Product Master
  entities, mapping registry, event/idempotency store, provenance)
  is stored in a **relational application database — PostgreSQL** —
  locally, as **logically separate schemas in one physical local
  instance** (staging/production may separate instances later without
  schema change). Rejected alternatives: structured local files
  (cannot enforce the approved D-046 bidirectional uniqueness, D-027
  atomic (source, event ID) keying, or D-026 append-only semantics
  without hand-building a database — RULES §5) and WooCommerce as
  canonical (**forbidden** — contradicts D-003/D-042: Woo is the
  projection target, never our canonical store). The approved
  uniqueness/idempotency/provenance constraints are enforced natively
  by the database. This choice changes no business rule — it only
  fixes the physical mechanism for the already-approved logical
  model (DATA_MODEL §13); the initial physical schema was implemented
  in Phase 3 Batch 4 (`local/db/schema.sql`).
- **Source:** D-015, D-017, D-026, D-027, D-034, D-046; DATA_MODEL
  §13; PROJECT_RULES §4, §5, §21; batch design (2026-09-13); owner
  approval (2026-09-13).

## D-056 — Local media storage (S3-compatible emulator)

- **Status:** **Approved** (2026-09-13, human owner).
- **Decision:** The local equivalent of the approved
  D-049 media direction is an **S3-compatible object-storage emulator
  (e.g. MinIO)** inside the local stack, behind the same adapter
  boundary the real Phase 4 provider will use — swapping emulator →
  real provider later changes only endpoint/credential configuration,
  never business logic (RULES §35). Woo holds references (featured +
  gallery per D-040); binaries never enter Git. Rejected: direct Woo
  media library even locally (would contradict the approved D-049
  direction and bake in a second pattern) and a plain filesystem
  (loses the object-API surface). Content-hash dedupe and file
  identity are implementation details (D-049 notes); the **real
  production media provider remains OPEN/Phase 4 (owner-gated)** —
  this decision covers the local emulator only.
- **Source:** D-033, D-040, D-049, D-053, D-054; PROJECT_RULES §35,
  §16; batch design (2026-09-13); owner approval (2026-09-13).

## D-057 — Size-code conflict resolution: Alpha L → `LRG`

- **Status:** **Approved** (2026-09-13, human owner) — formal
  resolution of the D-030 ↔ D-032 conflict tracked as register
  row 24; supersedes the D-032 Alpha-L **code only** (the display
  label stays `L` per D-020 rule 4; every other D-032 mapping is
  unchanged).
- **Decision:** The canonical SKU code for Alpha size **L** is
  **`LRG`** — uppercase Latin ASCII, one code per the active term,
  deprecate-and-replace per D-030 rule 5.
- **Owner rationale:** `LRG` eliminates the ambiguous single
  character `L` while avoiding collision with the `LG` brand prefix
  or variant tokens.
- **Honest governance note (recorded by implementation, 2026-09-13):**
  D-030 rule 1 forbids `O`, `I`, or `L` **in any position** ("no
  exception is created"), and `LRG` itself contains `L` in position
  1 — so under the rule's literal wording this code is **not**
  O/I/L-safe. It is implemented as an **explicit, auditable owner
  sanction** (`OWNER_SANCTIONED_CODES` in `local/canonical/vocab.py`,
  citing this decision) — the strict validator is untouched and
  nothing was silently rewritten. A **D-030 wording clarification**
  (e.g. the prohibition targeting the standalone confusable
  characters) is recommended as a non-blocking owner follow-up;
  until then D-057 and D-030 coexist exactly as recorded here.
- **Mechanism:** D-030 rule 5 (deprecate + replace). The superseded
  code `LG` was never referenced by any real product/SKU (no
  production data exists), so the replacement is clean — no
  migration, no alias, no equivalence link. The governance guard in
  `local/canonical/vocab.py` (`CODE_CONFLICTS`) is now empty and the
  O/I/L seed gate remains armed for any future conflict. The full
  **28/28 size vocabulary now seeds**; Alpha-L sync is unblocked.
- **Source:** D-014 rule 7, D-020 rule 4, D-030 rules 1 & 5, D-032;
  owner instruction (2026-09-13).

## D-058 — Phase 4 infrastructure gates: formal owner deferral

- **Status:** **Approved** (2026-09-14, human owner, via System
  Architecture Strategy instruction) — overall disposition
  **DEFERRED (local-first development strategy)**.
- **Decision:** All seven Phase 4 infrastructure gates (G1 hosting/VPS,
  G2 WP/Woo instance model, G3 media provider, G4 backups, G5
  domain/DNS/SSL, G6 observability, G7 environment promotion — as
  defined in `docs/phases/phase-04-infrastructure-brief.md`) are
  **deferred until product operational validation concludes**. No
  production infrastructure is provisioned; nothing local closes a
  production gate (D-053: the local stack is not staging).
- **Rationale (owner):** the core engine, live-DB integration, and the
  HITL verification loop with D-026 provenance are 100% operational
  locally; hosting procurement adds no value until the product is
  operationally validated.
- **Consequences:** register items 6 (hosting/VPS), the media-provider
  sub-gate of item 5, and item 8 (secret tooling) remain **Open** —
  deferral is scheduling, not resolution. Reopening trigger: owner
  concludes operational validation; the brief's suggested order then
  applies (G1+G2 → G5 → G3 → G4 → G6/G7). Each reopened gate still
  requires its own decision record.
- **Closure evidence:** `docs/reports/
  phase-4-infrastructure-gates-status.md` (exit criteria all PASSED
  2026-09-14: stack 5/5 healthy, smoke 12/12, 105+32 tests with 0
  skipped, queue 0 pending of 16 with attributed provenance).

## D-059 — Phase 5 naming & sequencing: n8n Foundation vs content platform

- **Status:** **Approved — Option A** (2026-09-14, human owner):
  execute the plan's **Phase 5 = n8n Foundation first**; Workstream B
  (content creation & posting automation) remains **deferred to its
  proper later phases** (Phase 15, with Phase 9 surfaces).
- **Situation:** MASTER_PLAN §13 defines **Phase 5 = n8n Foundation**.
  The kickoff instruction titled Phase 5 "Content Creation & Posting
  Automation Platform" — a real workstream that per the plan belongs
  to Phase 15 (Marketing Automation) with Phase 9 surfaces, and which
  **depends on the n8n foundation** (TODO: "n8n workflows — blocked,
  Phase 5").
- **Recorded:** kickoff roadmap at `docs/reports/
  phase-5-kickoff-and-roadmap.md` — Phase 5 (n8n foundation, M1–M4,
  design-first, local-only) plus the content platform as
  **Workstream B (PROPOSED)** with its five pillars and four
  milestones preserved verbatim in intent; M1 execution spec at
  `docs/reports/phase-5-m1-n8n-foundation-spec.md`.
- **Owner options:** ~~A (recommended)~~ **APPROVED** — plan's
  Phase 5 first, Workstream B opens Phase 15; B — run Workstream B's
  schema/template work in parallel, deferring its
  orchestration/adapters (not chosen); C — amend MASTER_PLAN §13
  renumbering (not chosen).
- **Constraints:** local-only, no credentials, no external
  connections; AI authority boundaries unchanged.

## D-060 — HITL/incident system of record & Notion integration boundaries

- **Status:** **Approved — Option A** (2026-09-15, human owner;
  amended same day — lifecycle extension + idempotency-key
  refinement): the canonical PostgreSQL layer remains the durable
  system of record for HITL/incidents and their D-026 provenance;
  Notion receives a mirror/view. The content-idea lifecycle is
  approved in its extended form (see Owner gates below).
- **Situation:** Phase 6 (Notion Business OS) kickoff draft proposed
  Notion as "the single source of truth for business state" and a
  `Notion Page ID + Last Updated Timestamp` idempotency key. Both
  conflict with approved architecture: canonical business data is
  PostgreSQL (D-055; D-048 Option A), and a last-updated timestamp in
  a D-027 key makes the key different on every edit — dedupe silently
  fails (same defect class fixed in the Phase 5 M1 review).
- **Disposition (Option A, APPROVED):** Notion = Business
  OS / knowledge layer (SOPs, ideas, calendar, dashboards, review
  *surfaces*); canonical PostgreSQL remains the durable system of
  record for HITL/incidents and their D-026 provenance; Notion
  receives a mirror/view. Idempotency key (refined 2026-09-15):
  `SHA256('notion' + page_id + event_type + revision_marker)` where
  `revision_marker` is the source-provided revision identifier
  carried in the event payload — NOT wall-clock time. The plain
  `(page_id, event_type)` key collapsed legitimate repeated
  transitions (Draft → Review → Draft → Review: the second Review
  event would be silently dropped); the marker keeps retry dedupe
  intact (a retry of the same delivery yields the same marker, while
  distinct revisions yield distinct keys). The marker's concrete
  source field is **owner-gated pending Notion API connectivity
  verification** and unverified until that check runs;
  `last_edited_time` remains change-detection metadata only, never
  key material. No n8n
  write-back to Notion by default — any future write-back carries its
  own D-050 tier classification and human-approval marker.
- **Option B (not chosen):** the Notion database itself is the
  HITL/incident record with sync-back into canonical tooling — weaker
  integrity guarantees, split provenance, added sync-conflict surface.
- **Recorded:** kickoff roadmap at `docs/reports/
  phase-6-kickoff-and-roadmap.md` (entity sketches, authority matrix,
  milestones M1–M4, corrected gates).
- **Owner gates:** ~~ruling on Option A vs B~~ **APPROVED (Option A,
  2026-09-15)**; ~~content-idea lifecycle~~ **APPROVED — extended
  form**: `Backlog → Researching → Draft → Review → Approved →
  Scheduled → Published`, plus terminal `Rejected` (reachable from
  any pre-Approved state) and terminal `Archived` (reachable from
  Published or Rejected). Rationale: Approved is not time-bound, so
  `Scheduled` is required before a publishing queue can act; without
  terminal Rejected/Archived, items accumulate in Review indefinitely
  and the HITL queue grows without bound. Revision-marker source
  field: owner-gated pending Notion API connectivity verification.
  Any future Notion workspace/credential creation remains
  owner-gated (D-045/D-053) — no workspace automation in this phase
  until explicitly opened.

## D-061 — Postgres undefined_table classification (D-052 taxonomy)

- **Status:** **Accepted — observation registered, no logic change**
  (2026-09-15, human owner via batch instruction).
- **Situation:** Phase 5/6 drill observation: Postgres
  `undefined_table` errors (e.g. `relation … does not exist`) carry
  no D-052 Class-B keywords, so the canonical classifier
  (`local/canonical/n8n_failure_taxonomy.js`) conservatively routes
  them to Class E (unknown/ambiguous → deterministic reconciliation
  → human review).
- **Decision:** keep `undefined_table` in **Class E (human review)**.
- **Rationale:** safe-by-default — Class E never blind-retries and
  always surfaces for human review; Class-B keywords stay reserved
  for genuine data-invariant violations. No change to the
  parity-embedded workflow logic (byte-identical embeds and their
  tests remain untouched).
- **Candidate extension (future batch only):** logged as a candidate
  Class-B extension for a future batch; no shipped-logic change now.
  If live-router telemetry later shows undefined_table volume that
  justifies Class-B routing, propose the classifier extension as a
  new decision record (with parity tests and embed regeneration).

## D-062 — AI runtime: provider-neutral router + strict output contracts

- **Status:** **Approved** (2026-09-15, owner-approved; drafted 2026-09-15
  Freebuff Phase 7 M1)
- **Situation:** Phase 7 needs a model/AI-provider integration layer
  (MASTER_PLAN §13). Without a boundary, vendor SDKs would leak into
  canonical code, model output would flow unvalidated into business
  flows, and credentials would sprawl.
- **Proposal:** adopt the RULES §35 provider-neutral pattern for AI:
  an `AiProvider` interface with `MockAiProvider` as the local
  implementation (D-053); a deterministic pure-data routing policy
  (task → provider/model/schema/budget); and strict, versioned JSON
  Schema contracts for every AI output that may enter a canonical flow
  (`additionalProperties:false` everywhere; unknown schema keywords
  are load-time errors — contract drift cannot silently widen).
  Initial contracts: `content_idea_proposal.v1`, `caption_proposal.v1`,
  `product_description_enrichment.v1` (frozen fixture parity-pinned).
  Validation failure of model output = D-052 Class B (never silently
  repaired). No credentials exist or are requested (D-045).
- **Consequences:** real OpenAI/Anthropic/local-model adapters become
  drop-in `AiProvider` implementations with zero structural rewrites;
  contract changes require fixture + amendment.

## D-063 — AI cost accounting and budget guardrails

- **Status:** **Approved** (2026-09-15, owner-approved; drafted 2026-09-15
  Freebuff Phase 7 M1)
- **Situation:** AI calls cost money and can runaway; the project has
  no mechanism yet to meter or cap them.
- **Proposal:** static tariff table per (provider, model); unknown
  tariff ⇒ cost 0 + explicit `unknown_tariff` flag (never guessed);
  append-only usage ledger (every call: tokens, cost estimate,
  latency, status, correlation id — local JSON now, PostgreSQL mirror
  later, D-055); per-task budgets with deterministic pre-dispatch
  enforcement: ≥80% soft ⇒ `budget_warning` on the response, 100% hard
  ⇒ refusal BEFORE the provider call (Class-B guardrail); local
  token-bucket rate limiter, refusals Class A (retryable) per D-052's
  429 mapping. Spend tracking is always active (tested), never
  ledger-gated.
- **Consequences:** overrun becomes structurally impossible without a
  budget change; tariff updates are config changes, not code.

## D-064 — AI proposals: authority pipeline and HITL integration

- **Status:** **Approved** (2026-09-15, owner-approved; drafted 2026-09-15
  Freebuff Phase 7 M1)
- **Situation:** D-050 defines tiers for actions; Phase 7 needs the
  concrete pipeline that keeps AI output proposal-only.
- **Proposal:** AI output leaves the runtime ONLY as an `AiProposal`
  envelope (schema id + validated payload + provider/model + usage +
  cost + D-026 `AI_GENERATED` provenance id + correlation id);
  proposals enqueue into the existing HITL VerificationQueue
  (D-028/D-060 surface); approval is a human review-state advance;
  no Red operation (Woo projection, price, publication, vocabulary
  mutation) is reachable from the AI runtime module — asserted by an
  import-graph test in `test_phase7_ai_runtime_m1.py` that fails the
  battery if the boundary erodes.
- **Consequences:** prompt injection / model misbehavior blast radius
  is one rejected HITL item; M2 wires the approve/reject round-trip.

## D-065 — Unified AI observability and audit trail

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** Phase 7 metered usage per call (D-063 ledger) but
  there is no unified, correlation-keyed view across the proposal
  lifecycle, and no cost reporting for HITL outcomes.
- **Decision:** structured JSON observability records (schema
  `ai.observe.v1`) keyed by one `correlation_id` end-to-end (provider
  call → validation → divergence → lifecycle transition → HITL
  decision → canonical apply); metrics: `prompt_tokens`,
  `completion_tokens`, `latency_ms`, `estimated_cost_usd`,
  `divergence_rate`, `hitl_decision` (approve / reject / edit / none);
  collector is append-only and persisted in the local observability
  store; a cost-report view aggregates per task/provider/day. The AI
  surface gains NO write path to publication or Woo resources — the
  collector is called BY the deterministic pipeline, never BY the
  model output.
- **Consequences:** every AI action is reconstructable and cost-
  attributable from logs alone; observability is read-only for the AI
  surface (battery-asserted); correlation ids ride inside AiProposal
  envelopes and lifecycle events, not invented by the model.

## D-066 — Owner-gated live provider connectivity and budget quarantine

- **Status:** **Approved** (2026-09-16, owner-approved; connectivity
  itself remains OFF until the owner supplies credentials)
- **Situation:** D-062 left live providers as drop-in interfaces; row 9
  of the register gates actual vendor selection. Phase 8 needs the
  concrete adapters and the safe-enablement path WITHOUT touching
  credentials (D-045: none exist, none requested).
- **Decision:** official OpenAI/Anthropic adapters under the D-062
  `AiProvider` interface; activation requires BOTH `AI_LIVE_ENABLED=true`
  AND a valid API key present in the environment — otherwise the
  adapter refuses to construct. Automatic isolation: missing key or a
  401/429-style provider error causes graceful fallback to the local
  MockAiProvider (observability records the fallback; tests never
  stop). Budget quarantine: when daily spend reaches the configured
  cap the router HALTS (BUDGET_EXCEEDED_HALT, Class-B guardrail
  refusal) BEFORE any dispatch — already the D-063 property, now the
  named production behavior. Network clients are injectable and are
  mocked in tests: zero network leakage in the battery (D-053).
- **Consequences:** enabling live AI is a configuration + owner
  action, never a code change; fallback is observable and idempotent;
  no secret ever enters Git, docs, prompts, or logs (D-045).

## D-067 — Prompt and template versioning registry

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** prompts currently live inside task code; quality
  regression and reproducibility need versioned, hashed templates
  separate from executable code.
- **Decision:** prompts/templates move to a versioned registry
  (`local/templates/`, semver-tagged `vX.Y.Z` directories); the
  registry enforces strict JSON-Schema templates (same D-062 subset),
  monotonic semver (no overwrite of a shipped version), and content
  hashes; every `AiRequest`/`AiProposal` carries `template_id` +
  `template_hash` so any proposal is reproducible and quality
  regressions are attributable to a template change. Template
  activation (which version a task routes to) is deterministic
  configuration, not model choice.
- **Consequences:** changing a prompt is a registry commit with a new
  version, never an edit to shipped logic; the router refuses
  unregistered template ids (Class-B); hash mismatches fail loudly.

## D-068 — HITL review inbox and bulk action orchestrator

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** M2–M3 Phase 7 decisions are one-at-a-time through
  `ProposalLifecycle.decide()`; at proposal volume the owner needs a
  review inbox with bulk operations that respect idempotency and the
  divergence guardrails.
- **Decision:** a centralized `HitlReviewService` over the existing
  lifecycle + VerificationQueue (no new authority surface): lists a
  deterministic review inbox; supports single AND bulk
  approve/reject/edit with per-item idempotency (identical re-decision
  = skipped_duplicate, conflicting re-decision refused — the M2
  semantics, unchanged); bulk operations are all-or-nothing per item
  (each item independently decided or left pending — never partially
  applied state); human edits are re-validated through the D-062
  contracts + divergence guardrails before acceptance; every decision
  records D-026 provenance with the acting reviewer. No auto-advance:
  the service can never decide without an explicit reviewer.
- **Consequences:** bulk review is auditable and replayable; the M2
  terminal-immutability guarantee is preserved verbatim; the service
  is the single entry point used by M4 end-to-end integration.

## D-073 — Telegram content & formatting contract

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** MASTER_PLAN Phase 10 calls for official Telegram
  Bot API integration; Telegram's formatting and payload rules are
  stricter and more heterogeneous than other channels (per-type
  caption/text limits, album batching, MarkdownV2 escaping), so the
  contract must be validated LOCALLY before dispatch.
- **Decision:** implement Telegram Bot API media payload schemas for
  Text, Photo, Video, Document, and MediaGroup (album ≤ 10 items);
  strict local parsing/escaping for MarkdownV2 and HTML before any
  network call; local constraint enforcement — caption ≤ 1024 chars
  for media, text ≤ 4096 chars, album ≤ 10 items, file size ≤ 50 MB
  (Bot API limit), chat_id and media required per type. Invalid
  payloads are rejected locally as Class-B prevention — a payload
  that cannot be valid never consumes Bot API quota.
- **Consequences:** formatting regressions surface as local Class-B
  errors instead of silent mojibake at Telegram; the contract is
  testable end-to-end on the mock adapter; no credential exists and
  none is requested (D-045).

## D-074 — Telegram idempotency vault and rate-limit engine

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** double-posting to a Telegram chat (owner channel /
  customer groups) is a public, visible failure; Telegram also
  enforces hard rate limits (global ~30 msgs/sec, per-chat ~1 msg/sec
  with 429 `retry_after`), so a dispatcher that ignores pacing gets
  throttled and drops posts.
- **Decision:** deterministic `telegram_publish_idempotency_key` =
  SHA-256 over (chat_id, content_id, media_hash, text_hash,
  scheduled_slot); atomic PostgreSQL-backed exclusive lock table
  `telegram.publish_lock` (PK-as-lock, same semantics as D-070)
  preventing double-dispatch under concurrency or dispatcher
  restart; built-in rate pacer enforcing global 30 msgs/sec and
  per-chat 1 msg/sec via token-bucket pacing BEFORE dispatch — the
  pacer schedules, it never drops.
- **Consequences:** absolute double-post protection across restarts
  and concurrent dispatchers; bot never exceeds Telegram pacing;
  retry dedup stays intact while deliberate re-publication remains
  possible via a distinct scheduled_slot.

## D-075 — Owner-gated Telegram Bot API adapter and token boundary

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** the Bot API token IS the credential and appears in
  every Bot API URL (`bot<token>/…`); naive logging leaks it, so the
  boundary must be structural, not advisory.
- **Decision:** `MockTelegramAdapter` with deterministic test
  controls (429 with retry_after, migrate-to-supergroup 400,
  bot-kicked/blocked 403, chat-not-found 400, timeout); \
  `LiveTelegramAdapter` behind `TELEGRAM_LIVE_ENABLED=true` + token
  presence, with injectable HTTP transport (zero network in tests);
  automatic redaction of `bot<token>` URL patterns, raw tokens, and
  `Authorization` material from every log, URL, error trace, and
  observability record (D-045/D-065).
- **Consequences:** live sending is impossible without owner action;
  all failure modes are reproducible locally; a token can never
  reach a log through an adapter error path.

## D-076 — Telegram publishing outbox and DLQ classifier

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** publishing must survive process restarts and
  Telegram-side transients without duplicating or dropping posts;
  Telegram's error taxonomy maps cleanly onto D-052.
- **Decision:** transactional outbox on the canonical D-027 event
  store (same pattern as D-072); error classification aligned with
  D-052 — Class-A (network timeout / 5xx) exponential backoff retry;
  Class-B (invalid parse mode, malformed payload, local contract
  violation) terminal reject to DLQ without retry; Class-C (429 /
  `retry_after`) dynamic pause honoring Telegram's exact value, then
  requeue; Class-E (bot blocked/kicked, token revoked, chat not
  found) queue freeze + HITL alert (D-026 provenance-linked). Every
  outcome is durably recorded; unrecoverable failures land in the
  DLQ with redacted audit entries.
- **Consequences:** no silent drops; retry storms impossible;
  Telegram pacing feedback (retry_after) is respected exactly;
  recovery from Class-E requires a human decision.

## D-101 — Canonical insight contract and analyst state machine

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** Phases 12/13 produce durable metrics (orders,
  revenue, publication outcomes) but nothing turns them into
  decision-grade business insight; ad-hoc conclusions would lack
  provenance and could bypass human authority.
- **Decision:** a canonical `BusinessInsight` — insight_id,
  category, severity, metric_refs, actionable_payload,
  confidence_score, correlation_keys, status — plus a `Recommendation`
  shape carried in the payload. Lifecycle GENERATED → EVALUATED →
  then DISPATCHED_TO_HITL | AUTO_ACCEPTED | DISMISSED, with
  SUPERSEDED as a marker reachable from any non-terminal state when
  a later insight covers the same correlation keys. Every transition
  is a D-027 event with full provenance. Derivation is deterministic:
  rule evaluation over DURABLE metrics and snapshots only, injected
  evaluators, zero wall-clock reads.
- **Consequences:** every recommendation traceable to the exact
  metric windows that produced it; the AI-analyst boundary stays
  inside D-050 (the analyst proposes, only humans or explicitly
  auto-accept-safe rules decide).

## D-102 — Analyst engine and rule evaluation vault

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** insight evaluation must never mutate business state
  in the same step that generates it, and duplicate insights over
  the same evidence must collapse deterministically.
- **Decision:** `AnalystEngine` with STRICT separation between rule
  evaluation (pure: metrics in, insight proposal out) and decision
  application (durable: dedup, status, audit). Insight idempotency =
  SHA-256 over (category, correlation_keys, metric window refs);
  atomic dedup via PostgreSQL `analytics.business_insight` unique
  constraint with a JSON parity backend. Incomplete metric contexts
  (missing refs, empty windows) and negative/over-unity confidence
  scores are Class-B rejections BEFORE any durable write.
- **Consequences:** evaluation is testable without storage;
  re-deriving the same insight is idempotent, not a new row.

## D-103 — Cross-domain correlator and anomaly detection worker

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** publishing engagement (Phase 9–11), scheduling
  density (Phase 15) and order velocity (Phase 12) live in separate
  event streams; anomalies spanning them need a reconciliation-style
  worker that cannot silently fire business actions.
- **Decision:** an `AnomalyScanner` aggregating durable multi-phase
  metrics with INJECTED deterministic detectors and configurable
  thresholds. A threshold breach is recorded STRICTLY as an immutable
  D-027 audit event (insight GENERATED) — the worker NEVER invokes
  notification or publishing modules; dispatch is delegated to the
  Phase 14 contracts at a separate boundary. No wall clock: the scan
  instant is injected; windows come from durable event data.
- **Consequences:** the analyst observes and proposes only;
  side-effectful channels stay behind their own contracts (AST-
  verified import boundary).

## D-105 — Canonical HITL contract and review state machine

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** Phase 17 routes insights to DISPATCHED_TO_HITL and
  Phases 11/12/15 need human gates, but there is no canonical review
  ticket: decisions live in chat threads and vanish.
- **Decision:** a canonical `HitlReviewTicket` — ticket_id,
  queue_type (INSIGHT_REVIEW | PUBLISH_GATE | ORDER_OVERRIDE |
  ASSET_FLAG), payload_ref, required_role, resolution_status,
  reviewer_actor_id, review decision data, feedback_notes — with
  the lifecycle PENDING_REVIEW → CLAIMED → APPROVED | REJECTED |
  MODIFIED | ESCALATED | EXPIRED. MODIFIED carries the reviewer's
  changed payload; ESCALATED re-queues as a fresh PENDING_REVIEW
  ticket with elevated role (an escalation LOOP, not a terminal);
  EXPIRED is decided by the deterministic sweep, never by a
  reviewer. Every transition is an immutable D-027 event.
- **Consequences:** every human decision becomes durable,
  attributable, and reconstructible; nothing is decided in a
  sidebar.

## D-106 — HITL ledger engine and claim lock vault

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** two reviewers must never apply resolutions to the
  same ticket concurrently; ticket rows need atomic claim locks
  like every other exactly-once boundary in this system.
- **Decision:** `HitlEngine` over PostgreSQL `hitl.review_tickets`
  (PK-as-lock claim: exactly one CLAIMED winner) and
  `hitl.review_ledger` (append-only decision history) with a JSON
  parity backend. Ingestion consumes Phase 17 DISPATCHED_TO_HITL
  insights (INSIGHT_REVIEW queue) plus PUBLISH_GATE / ORDER_OVERRIDE
  / ASSET_FLAG producers. Expiration and escalation sweeps run on an
  INJECTED logical clock evaluator — zero wall-clock reads.
- **Consequences:** multi-reviewer races resolve to exactly one
  claimant; sweeps are deterministic and testable.

## D-107 — Decision dispatcher and platform action bridge

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Decision:** on APPROVED/MODIFIED the `HitlDispatcher` emits
  downstream commands — apply the analyst recommendation (Phase 17
  insight), unblock a Phase 15 publishing slot, trigger a Phase 12
  OMS compensation — STRICTLY through injected command dispatchers
  keyed by queue_type; no direct cross-module imports. Resolution
  application is idempotent: a duplicate approval/rejection signal
  for an already-resolved ticket produces zero duplicate side-
  effects (the ledger already carries the decision).
- **Consequences:** a human approval executes the action exactly
  once, no matter how often the signal repeats.

## D-109 — Canonical admin contract and operator action protocol

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** operators currently intervene by editing volumes
  or running ad-hoc scripts — invisible, unaudited, and outside
  every governance boundary built since Phase 5.
- **Decision:** a canonical `OperatorAction` (action_id, command,
  target, actor, reason, logical timestamps, confirmation key) plus
  `SystemDiagnosticReport`, `AuditQueryFilter`, and
  `QueueControlCommand` shapes. The command grammar is a CLOSED
  vocabulary: PAUSE_QUEUE, RESUME_QUEUE, RETRY_DLQ_ITEM,
  FORCE_SUPERSEDE_INSIGHT, MANUAL_SLOT_OVERRIDE, REPLAY_EVENTS.
  RBAC is deterministic over local actor tokens
  (`actor:operator:*` < `actor:admin:*`; `actor:system:*` for the
  engine itself) — D-045 compliant, zero external auth providers,
  no network.
- **Consequences:** every intervention becomes a validated,
  permission-checked, durably-audited action instead of an
  invisible manual mutation.

## D-110 — Control plane engine and state observation vault

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Decision:** `ControlPlaneEngine` over PostgreSQL
  `admin.operator_actions` (PK-as-lock application guard) and
  `admin.control_audit` (hash-chained operator ledger) with a JSON
  parity backend. A consolidated read facade aggregates durable
  state across domains through INJECTED read callables — DLQ items
  (Phases 10/14), open HITL tickets (Phase 18), HITL-routed
  insights (Phase 17), asset registry counts (Phase 16) — with zero
  cross-module imports. REPLAY_EVENTS runs strictly in dry-run
  (read-only) mode unless an explicit atomic confirmation key is
  supplied; the key is single-use and recorded in the audit.
- **Consequences:** one observable dashboard of queue/HITL/insight/
  asset state from durable data only; replay cannot silently
  mutate history.

## D-111 — Queue management, DLQ intervention and circuit breakers

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Decision:** a `QueueInterventionWorker` providing safe DLQ item
  retries (attempt budget respected, retries recorded as D-027
  events) and deterministic PAUSE/RESUME queue control states.
  Circuit breakers trip manually (operator command) or
  automatically (threshold breach evaluated by an INJECTED detector
  over the durable state report) with deterministic cool-down
  periods on the injected logical clock — no wall-clock reads.
  Downstream interventions emit strictly as immutable D-027 events
  via injected dispatch callables; the worker imports no domain
  module.
- **Consequences:** a tripped breaker is a first-class durable
  state with deterministic recovery, not a silent config flip.

## D-113 — Canonical threat model and security control registry

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** nineteen phases of controls exist, but the threat
  assumptions behind them were implicit; controls without a mapped
  threat and a named test are claims, not guarantees.
- **Decision:** a canonical `ThreatModel` (threat_id, phase,
  category, description, controls) and `SecurityControl` registry
  mapping every threat category to the concrete module + test
  artifact that neutralizes it. The canonical taxonomy: credential
  leakage (D-045), replay attacks (Phase 19 confirmation keys),
  ledger tampering (Phases 18/19 hash chains), race-condition
  injection (Phases 12/15/17/18/19 exactly-once locks),
  oversized/malformed payloads (all contract layers), enumeration
  and probing via error surfaces. Rule: NO CONTROL WITHOUT A TEST —
  the registry is battery-verified.
- **Consequences:** security posture is a durable, inspectable,
  test-backed artifact rather than folklore.
- **Verification (M4, 2026-09-17):** registry battery-backed —
  every threat category carries ≥1 control, every control names its
  test artifact (asserted in the Phase 20 suite); threat→control→test
  mapping table in `docs/phases/phase-20-security-hardening.md` §3.

## D-114 — Input hardening and contract-level defense in depth

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** every contract layer validates shape and
  vocabulary, but none enforces size/depth/charset bounds uniformly,
  and JSON duplicate-key or unicode-confusable inputs could slip
  semantic validation.
- **Decision:** a system-wide `InputHardeningGate` applied at
  contract entry points: strict size limits (payload bytes, id/ref
  lengths), character-set and shape enforcement, JSON depth/width
  limits, duplicate-key rejection, and unicode-confusable
  (homoglyph) rejection with NFC canonicalization before validation.
  All prior contract validators (Phases 9–19) are re-audited
  against these bounds; discovered gaps are defects fixed in-batch
  and recorded.
- **Consequences:** malformed inputs are rejected deterministically
  at the gate, before semantic validation or storage.
- **Verification (M4, 2026-09-17):** re-audit found SIX unbounded
  validator surfaces (oms, analytics, scheduling, analyst, hitl,
  admin) — all hardened with declared + enforced bounds
  (11/11 modules clean). Gate battery: size/charset/control/
  confusable/depth/width/duplicate-key all proven; scope clarified —
  module validators guarantee BOUNDS, the gate rejects
  charset/controls at system entry points (layered defense).

## D-115 — Ledger and replay defense escalation

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Decision:** the Phase 18/19 hash chains gain deterministic
  chain-head ATTESTATIONS — a signed-style (hash) commitment over
  (chain head hash, length, logical stamp) recomputed incrementally
  and verifiable in O(1) against the full chain walk, readable
  through the Phase 19 facade. Replay-key burn records are
  chain-anchored (already burned keys cannot be forged unburned —
  the burn evidence lives in the tamper-evident ledger).
  Administrative rate limiting: deterministic budget counters on
  repeated DLQ retries and repeated failed RBAC attempts with
  configurable lockout thresholds and audited lockouts, all on the
  injected logical clock.
- **Consequences:** fast tamper detection, forge-proof burn
  evidence, and deterministic abuse containment.
- **Verification (M4, 2026-09-17):** attestation upgraded to **v2**
  during verification — the v1 (head/length) fold was blind to
  interior-row payload mutation (a vault edit keeps the stored
  row_hash). v2 folds the FULL ROW of every position:
  mutation/swap/truncate/append each detected, proven offline and
  on live PG (`admin.control_audit` tamper test with byte-exact
  restore). Burns chain-anchored (audited, forge-refusal tested);
  lockout counters deterministic on the logical clock
  (arming/expiry/race-tested).

## D-116 — Security audit sweep and boundary re-verification

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Decision:** the standing AST audit is extended into a full
  recursive sweep: every canonical module scanned for dynamic
  `eval`/`exec`, `subprocess`/`os.system`, `pickle`/`marshal`
  deserialization, `requests`/`urllib`/`socket` network imports,
  `random` non-determinism, and bare `except:` swallowing — with
  an explicit allowlist (test-only Docker guards, the established
  patterns). Secret scanning gains Shannon-entropy analysis over
  the full repository; D-045 re-verified: zero real credentials.
  All controls local, deterministic, test-proven.
- **Consequences:** the sweep is itself a test artifact — executed
  in the battery, not a manual ritual.
- **Verification (M4, 2026-09-17):** extended AST sweep CLEAN
  (0 findings in canonical modules; 20 subprocess uses confirmed
  confined to test harnesses); secret-entropy scan CLEAN (0 flags,
  92 files) after fixing two detector false positives (`re.compile`
  vs bare `compile`, UPPER_SNAKE identifiers) and allowlisting the
  Phase 9–11 synthetic mock-token prefixes; D-045 re-verified —
  zero real credentials.

## D-117 — Formal state-machine invariant auditing across phases

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** Phases 12/15/17/18/19 each test their own state
  machine in isolation; no artifact proves the edge matrices stay
  closed (every illegal edge rejected, every legal edge accepted)
  or that terminal states have no exits — a regression in any one
  matrix currently surfaces only if that phase's own tests change.
- **Decision:** a cross-phase invariant battery asserts, for EVERY
  state machine (OMS orders, scheduling posts, business insights,
  HITL tickets, scheduling circuit breakers):
  (1) the legal-edge matrix is exactly the declared set;
  (2) every undeclared (from, to) pair is rejected or refused;
  (3) terminal states have no outgoing edges;
  (4) state-affecting engine calls against the LIVE PG store leave
  the durable row count unchanged when refused (no partial writes);
  (5) crash between a durable write and its audit append is
  reconciled by the attestation (D-115) without operator action.
  The battery runs in every regression pass.
- **Consequences:** edge-matrix drift in any phase fails CI-style
  battery runs immediately; state machines can no longer regress
  silently.
- **Verification (Phase 21 closeout, 2026-09-18):** battery-proven
  — all five matrices asserted closed; live-PG refused-write
  row-count checks green; terminal states exit-less.

## D-118 — Deterministic fault injection & local chaos discipline

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** rollback, retry and recovery paths exist across
  the engines, but most are exercised only on the happy path; real
  failures arrive unannounced and must not corrupt durable state.
- **Decision:** a deterministic fault-injection toolkit (no
  monkeypatching of shippable modules, no randomness, no wall
  clock) injects failures at INJECTED seams only:
  handler/dispatcher exceptions (Phase 19 execute path),
  transient-then-success dispatch sequences (retry ladders),
  mid-transaction aborts on the live PG store (crash between
  begin and succeed leaves NO succeeded row), and concurrent
  reader/writer contention on the HITL ledger and control-audit
  chains. Every injection asserts three invariants: clean rollback
  (durable state unchanged or advanced atomically), audit truth
  (the failure is recorded, never silent), and ledger integrity
  (attestation + verify_chain still pass after recovery).
- **Consequences:** recovery paths are battery-proven; chaos runs
  are reproducible and CI-safe (fully local, deterministic).
- **Verification (Phase 21 closeout, 2026-09-18):** chaos battery
  green — handler/dispatcher exceptions isolated, transient
  dispatch retried-then-deduped, mid-transaction PG abort leaves
  no succeeded row (recovery completes, dedupe holds), 8-thread
  HITL-ledger contention and 8-thread live slot-lock race each
  exactly-one-winner with attestation/verify_chain intact.

## D-119 — Automated fuzz hardening of D-114 entry points

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** the D-114 gate and validators are hand-tested on
  curated bad inputs; a fuzzer can find the inputs humans miss
  (length-boundary off-by-ones, deep type confusion, absurdly
  nested JSON, multibyte confusables).
- **Decision:** a DETERMINISTIC mutational fuzzer (seeded corpus,
  fixed mutation ladder, no randomness) hammers all D-114 entry
  points — InputHardeningGate string/identifier/JSON, plus the six
  hardened prior-phase validators — with generated adversarial
  payloads. Invariants: ANY outcome is either a deterministic
  Class-B/InputRejected rejection or clean acceptance; never an
  unhandled exception type, a hang (each case executes under a
  step-budget), or observable state mutation. Corpus and expected
  verdicts are frozen as fixtures; the corpus grows only by
  owner-approved additions.
- **Verification (Phase 21 closeout, 2026-09-18):** 585
  deterministic cases run CLEAN after the fuzzer found and the
  engine fixed 2 real D-114 gaps (lone-surrogate
  `UnicodeEncodeError` leak; silent acceptance of `Cs` codepoints);
  corpus + verdicts frozen as fixtures.
- **Consequences:** entry points are adversarially exercised on
  every run; zero-skip discipline extends to negative-space
  coverage.

## D-121 — Local structured event log ledger (engine.log.v1)

- **Status:** **Approved** (2026-09-18, owner-approved)
- **Situation:** MASTER_PLAN Phase 22 requires structured logs,
  workflow monitoring and audit events; the Phase 8 `ai.observe.v1`
  collector covers only the AI surface, so operational subsystems
  (analytics, HITL, dispatch, security, scheduling) still log in
  ad-hoc shapes, and no cross-subsystem causal identifier exists.
- **Decision:** a canonical operational log record
  (`engine.log.v1`) — required fields: `schema_version`,
  `trace_id`, `causal_chain_id`, `logical_at`, `domain`, `event`,
  `level`, `status` — emitted as append-only JSONL with an optional
  durable vault reusing the D-027 event-store transport (deterministic
  row keys, no wall clock anywhere). `trace_id`/`causal_chain_id` are
  DETERMINISTIC identifiers derived from causal inputs (domain,
  entity ref, logical sequence) — never `time.time_ns()`; child
  events chain by carrying the parent causal id forward. Every
  payload passes D-114 sanitization at the log boundary (size caps,
  charset, credential-marker redaction, no raw PII/secrets). The
  Phase 8 AI surface remains `ai.observe.v1`, unchanged.
- **Consequences:** any subsystem event is traceable across engines
  without wall-clock correlation; log tampering is detectable via
  append-only storage; zero-leak logging is enforced structurally.
- **Verification (Phase 22 closeout, 2026-09-18):** battery-proven —
  deterministic ids (same inputs ⇒ same ids), chain propagation
  across sink re-instantiation, JSONL append-only round-trip,
  durable vault dedupe (`skipped_duplicate` on re-emission) with
  exact trace-scoped counts on live PG.

## D-122 — Deterministic metrics registry & localhost-only exposition

- **Status:** **Approved** (2026-09-18, owner-approved)
- **Situation:** state-machine throughput, slot-lock contention,
  ledger verification latency and circuit-breaker trips are today
  only observable as test counts; there is no live operational
  readout, and external APM agents are forbidden (D-045).
- **Decision:** a zero-dependency metrics registry — monotone
  counters, gauges, and histograms with FIXED logical bucket edges —
  updated deterministically via explicit `incr`/`observe` calls on
  the logical timeline (never wall-clock sampling). A stdlib
  `http.server` exporter bound strictly to 127.0.0.1 serves the
  Prometheus text exposition format; metric names and label sets
  are DECLARED in a bounded registry (no unbounded cardinality, no
  raw payload values or PII in labels). Nothing outside loopback
  can scrape it; no external telemetry endpoint exists.
- **Consequences:** counters/histograms are reproducible in tests
  (same logical inputs → same exposition); the local exporter is
  inspectable by the operator console without any network exposure.
- **Verification (Phase 22 closeout, 2026-09-18):** battery-proven —
  monotonicity enforced (negative/zero increments Class-B),
  byte-identical exposition across instances, fixed bucket edges,
  cardinality caps, exporter bound to 127.0.0.1 serving exactly
  `exposition()` with 404 off-path (loopback scrape via curl).

## D-123 — Composable health probes & the qa.health_report.v1 attestation

- **Status:** **Approved** (2026-09-18, owner-approved)
- **Situation:** stack health is checked ad hoc in shell one-liners;
  there is no deterministic, machine-readable readiness artifact an
  operator (or the Phase 19 control plane) can query.
- **Decision:** a probe is a deterministic callable returning
  `{name, ok, verdict, detail, checked_at_logical}` (verdict ∈
  PASS / DEGRADED / FAIL — degraded is an EXPLICIT verdict, never a
  silent pass); probes compose into a registry that renders
  `qa.health_report.v1` — a versioned, machine-readable JSON
  attestation. Shipped probes: live-PG reachability + schema
  presence, ledger attestation validity (D-115 fold over the
  Phase 18/19 chains), scheduled-post queue depth vs declared
  threshold, and circuit-breaker states (D-111). Probes receive
  everything injected (no engine imports); the CLI renders the
  report deterministically via the logical clock.
- **Consequences:** health is an artifact, not a claim; the report
  is auditable, diffable, and consumable by the control plane.
- **Verification (Phase 22 closeout, 2026-09-18):** battery-proven —
  PASS/DEGRADED/FAIL semantics (degraded explicit), threshold
  ordering guard, report shape validation, worst-of aggregation;
  live CLI renders a real attestation: pg_schema PASS,
  ledger_integrity PASS (D-115 fold over the Phase 19 chain),
  breaker_states DEGRADED on durable residue (honest reporting).

## D-124 — Zero-leak telemetry discipline (logs, metrics, probes)

- **Status:** **Approved** (2026-09-18, owner-approved)
- **Situation:** logs and metrics are the classic leak channels
  (connection strings, bearer tokens, customer references in
  labels); D-045 forbids any of them reaching storage or output.
- **Decision:** every string that reaches a log record, a metric
  label, or a probe detail passes the D-114 gate AND the telemetry
  redaction list (`postgres://`, `bearer `, `api_key`, `password=`,
  `authorization:`) plus an explicit PII denylist; non-conforming
  values are replaced with the fixed marker `[REDACTED]` — never
  silently truncated into ambiguity. Observability modules import
  NO engine modules — they observe via injected read callables,
  preserving the established import-level boundary discipline —
  and the leakage battery is part of every regression pass.
- **Consequences:** telemetry is safe by construction; any future
  leak channel must first defeat a battery-asserted gate.
- **Verification (Phase 22 closeout, 2026-09-18):** battery-proven —
  credential markers in details/payloads/metric labels all render
  as `[REDACTED]` (exposition text verified marker-free), PII
  payload keys redacted, control chars rejected Class-B, oversized
  fields marked `…[TRUNC]`, probe details pass the same gate.

## D-125 — Deterministic retention, compaction & verified-freeze archives

- **Status:** **Approved** (2026-09-18, owner-approved; drafted Phase 23 M0)
- **Situation:** durable tables grow unboundedly (event_record
  20,561 rows measured 2026-09-18; breaker residue 82/82 non-CLOSED
  and climbing with every battery run); growth is a cost and
  read-path performance liability, but naive deletion would break
  D-096/D-112/D-115 tamper-evidence.
- **Decision:** retention by STATE, not age — only terminal rows
  (terminal processing_status, resolved tickets, superseded slot
  locks) are eligible; verified-freeze snapshot (JSONL archive +
  full-set attestation fold — an archive that doesn't verify is
  refused Class-B and NOTHING is removed); one-batch teardown then
  live-chain re-verify (any mismatch halts the compactor fail-closed);
  every run appends a manifest to security.hardening_audit;
  compaction is never used to weaken evidence — it exists so the
  evidence stays affordable. Read-path cost: declared idempotent
  indexes + keyset-paginated reads (no OFFSET scans).
- **Consequences:** storage bounded, tamper-evidence intact, every
  compaction audited; read paths stop degrading with history size.
- **Owner directives (2026-09-18 approval):** compaction is
  OPERATOR-TRIGGERED via the Phase 19 control plane
  (`COMPACT_RETIREABLE`), with optional automated hooks during
  declared maintenance windows only.
- **Verification (Decision-ledger drill, 2026-09-19):** the
  hash-chained human decision ledger is declared NOT teardown-
  eligible (compact() refuses the surface — row removal would
  break the chain permanently); disaster treatment is full
  verified-freeze archive + atomic rehydration via the
  `decision_ledger_drill.py` operator command. Chain re-verifies
  with identical head hash after a full-chain loss; decided-vs-
  happened consistency reconciles every decision row against the
  D-027 store. Suite-found defect fixed: PgEventStore.get_record
  dropped its explicit source_system (read-path twin of the
  Phase 9 finding). Suite 7/7 ×2; battery 877/877 ×2 green.
- **Verification (Phase 23 closeout, 2026-09-18):** battery-proven —
  forgery detection (byte flip / dropped line / reordered row),
  fail-closed (write failure and count mismatch ⇒ zero deletes,
  parse failure ⇒ Class-B), live COMPACT_RETIREABLE run (active
  lock survives, inactive removed, manifests recorded, Phase 19
  chain attestation verified UNCHANGED after compaction); indexes
  applied live; keyset pages ordered + disjoint. In-batch catch:
  slot-lock boolean-parse defect (PG `true` vs `True`/`t`) — first
  live run archived-then-removed all 210 slot_lock rows including
  actives; archive preserved full evidence; parser fixed, re-proven
  live, pinned in the M4 suite.

## D-126 — Resilience envelope: breaker hygiene, bounded retries, deterministic backoff

- **Status:** **Approved** (2026-09-18, owner-approved; drafted Phase 23 M0)
- **Situation:** breaker rows accumulate (82/82 non-CLOSED residue);
  retry/backoff is ad hoc per engine; the psql transport has no
  declared concurrency ceiling, so upstream degradation can exhaust
  connections instead of failing deterministically.
- **Decision:** breaker rows tied to resolved incidents (or beyond a
  declared logical horizon) become D-125-compactable; a shared
  deterministic `RetryPolicy` (logical backoff `base*2^(attempt-1)`,
  jitter FORBIDDEN, classes bound to D-052: A retryable, B/C/E
  terminal, D quarantined) and `BudgetedExecutor` (refuses when the
  retry/failure budget is exhausted) unify engine behavior; the psql
  transport gains a semaphore ceiling with bounded-queue fast-fail
  (deterministic Class-A verdict, zero hangs — chaos-proven).
- **Consequences:** one retry semantic across engines; breaker
  residue governed; degradation is deterministic, never a cascade.
- **Verification (Phase 23 closeout, 2026-09-18):** battery-proven —
  backoff `base·2^(attempt−1)` jitter-free; D-052 routing (A
  retries-then-exhausts, B/C/E terminal, D quarantine, explicit
  `failure_class` wins); BudgetedExecutor refuses with zero
  attempts; transport ceiling drains 24 contenders via queueing and
  fast-fails saturated waits deterministically (Class-A, no hangs).

## D-127 — Platform resource-budget envelopes

- **Status:** **Approved** (2026-09-18, owner-approved; drafted Phase 23 M0)
- **Situation:** D-063 guards AI spend only; container CPU/memory,
  LLM token quotas per batch, and API-call budgets on green/yellow
  paths have no owner-approved bounds — "cost control" exists for
  exactly one resource class (MASTER_PLAN §13 Phase 23 mandate).
- **Decision:** canonical `ResourceBudget` (named resource, limit,
  window per_run/per_logical_day, scope green/yellow) + deterministic
  `BudgetLedger` (append-only consumption rows on the logical
  timeline) with D-063-identical enforcement: ≥80% ⇒
  `budget_warning`, 100% ⇒ refusal BEFORE the consuming call,
  always active, never ledger-gated. D-063's AI meter writes through
  to the same ledger — one consumption record for ALL resource
  classes; defaults are declared dummies (D-045-safe), real limits
  are owner config.
- **Consequences:** overrun of any budget structurally impossible
  without an owner-approved config change; AI + platform spend
  visible in one ledger.
- **Owner directives (2026-09-18 approval):** canonical suites use
  the declared dummy baselines; ALL resource bounds are
  environment-configurable (no hard-coded real limits).
- **Verification (Phase 23 closeout, 2026-09-18):** battery-proven —
  ≥80% warning, hard refusal BEFORE the consuming call with the
  ledger unchanged, exact-boundary consume allowed, env overrides
  (incl. negative ⇒ Class-B), D-063 write-through (one event ⇒
  tokens + calls), batch stop-at-first-refusal, scopes independent,
  red scope refuses to exist (D-050).

## D-128 — Phase 23 verification battery (chaos × compaction × quota)

- **Status:** **Approved** (2026-09-18, owner-approved; drafted Phase 23 M0)
- **Situation:** the new failure modes (mid-compaction crash,
  archive forgery, quota exhaustion mid-batch, pool saturation) need
  battery-proven closure.
- **Decision:** `local/tests/test_phase23_resilience.py` — offline +
  live-PG classes: compaction edges (empty set, active rows present,
  snapshot-verify failure ⇒ nothing removed, mid-teardown crash ⇒
  fail-closed + audited), archive forgery (flipped byte ⇒ verify
  fails), breaker hygiene, retry vectors, pool-saturation chaos
  (deterministic refusal, zero hangs), quota exhaustion (hard
  refusal pre-call, soft warning at 80%); full regression + census
  reconcile; two consecutive green runs.
- **Consequences:** the new surfaces close under the same
  zero-skip discipline as every prior phase.
- **Verification (Phase 23 closeout, 2026-09-18):** suite 20/20
  zero-skip (17 offline + 3 live-PG); battery 770/770 two
  consecutive green runs; census reconciles exactly (T1=666 ·
  T2=46 · T3=51 · T4=7, 30 modules).

## D-129 — Model & provider neutrality contract (AiProvider v2)

- **Status:** **Approved** (2026-09-18, owner-approved; drafted Phase 24 M0)
- **Situation:** the `AiProvider` boundary (Phases 7–8) is enforced
  by convention, not by a battery; provider conformance, identical
  token accounting, and zero provider-payload leakage into
  canonical state are unproven properties.
- **Decision:** `ProviderContract` in
  `canonical/portability.py` — deterministic `name`; schema-
  compatible `generate` for every declared schema id; token
  accounting always present and WRITE-THROUGH to the D-127 ledger
  via the D-063 collector path; failures carry D-052 classes, never
  bare SDK types; provider metadata only in observability records
  (D-124 extension). `assert_provider_conformance` battery-proves
  any implementation (mock live-tested; live adapters via owner-
  gated fixtures — conformance ≠ live compatibility).
- **Consequences:** adding a provider = one interface + one harness
  pass; non-conforming providers surface as battery failures —
  lock-in becomes structurally visible.
- **Verification (Phase 24 closeout, 2026-09-18):**
  `assert_provider_conformance` proven for the shipped set —
  MockAiProvider, the OpenAI/Anthropic-compatible adapters, and
  FallbackProvider under a DECLARED composite-members rule (a
  fallback honestly reports the responding engine; the composite
  name is declared, not checked against it). Write-through proven
  into the D-127 ledger: exact token/call metering and hard
  refusal at 100% before dispatch. Conformance gap in the mock's
  usage envelope (missing `estimated_cost`) found by the harness
  and fixed in the provider.

## D-130 — Storage & database abstraction boundaries

- **Status:** **Approved** (2026-09-18, owner-approved; drafted Phase 24 M0)
- **Situation:** JSON/PG parity is proven per-phase ad hoc; blob
  ops have an ABC but no conformance contract; ANSI-SQL portability
  is implied, never declared or enforced.
- **Decision:** `BackendPair` + `assert_backend_parity`
  — the SAME operation script runs against both factories of each
  declared pair (event store, slot locks, notification locks) and
  normalized verdicts must match; `MediaStoreContract` declares
  put/get/delete/list/stat semantics with deterministic addressing
  and zero wall-clock metadata (`LocalObjectStore` conforms; S3-
  compatible remotes are drop-in, owner-gated); SQL portability is
  AST-enforced — vendor idioms confined to the declared transport
  + schema files, domain modules pure.
- **Consequences:** backend/vendor swaps become parity-harness
  passes; hermetic memory backends remain the canonical offline
  tier.
- **Verification (Phase 24 closeout, 2026-09-18):** all four
  declared pairs (event store, slot locks, notification locks,
  media) run mode=both parity with ZERO divergences, live-PG
  included. The harness caught a real envelope divergence: JSON
  slot-lock `claim` returned the full internal row as `holder`
  while PG returned the declared shape — JSON conformed (consumers
  read `post_id` only; Phase 15 battery verified unaffected).
  `LocalObjectStore` gained `list()` per the standardized blob
  surface and passes media conformance.

## D-131 — Pluggable integration adapters (channels & tooling)

- **Status:** **Approved** (2026-09-18, owner-approved; drafted Phase 24 M0)
- **Situation:** Instagram/Telegram/mock adapters and notification
  channels are injectable but lack a declared interchange protocol
  (registry, health, hot-swap semantics) and an isolation guarantee
  against vendor literals leaking into canonical workflows.
- **Decision:** `ChannelAdapterContract` — deterministic
  `name`, mock/live variant pairs with IDENTICAL envelope shapes,
  D-052 failure classes, hot-swap = registry rebind with a
  deterministic verdict (`swapped_from`/`swapped_to`/
  `swapped_at_logical`) audited via the D-121 log ledger.
  Battery-asserted isolation: ZERO channel-name literals in
  canonical workflow modules (extended D-116 AST rule); external
  tooling consumes only canonical contracts/facades.
- **Consequences:** a new channel is one adapter + one registry
  entry + one conformance pass; vendor tentacles in canonical code
  are structurally impossible to merge unnoticed.
- **Verification (Phase 24 closeout, 2026-09-18):** hot-swap
  registry rebind emits deterministic verdict rows through the
  SHIPPED `LogLedger` emitter (D-121 `engine.log.v1` shape,
  D-124 redaction gate — no foreign row shape invented). The D-131
  confinement rule joined the D-116 extended sweep as an allowlist
  of declared homes (adapter modules, channel contracts, fuzz
  corpus, scanner table); planted violations in canonical workflow
  code are caught. Two analytics literals were relocated to their
  single contracts home with the publication-channel vs OMS-domain
  distinction preserved (Phase 13 battery re-verified 28/28).

## D-132 — Portability & port-swapping verification battery

- **Status:** **Approved** (2026-09-18, owner-approved; drafted Phase 24 M0)
- **Situation:** the neutrality claims of D-129..D-131 need the
  same zero-skip closure as every prior phase.
- **Decision:** `local/tests/test_phase24_portability.py`
  — provider conformance + token write-through into D-127, backend
  parity across all declared pairs (offline always, live-PG while
  the stack is up), media conformance, hot-swap verdicts, simulated
  provider lockout ⇒ deterministic D-066 fallback + observability,
  workflow-isolation AST rules, zero-secret boundary checks; full
  battery ×2 green, census reconcile, sweeps CLEAN.
- **Consequences:** replaceability becomes a tested, regression-
  pinned property of the platform.
- **Verification (Phase 24 closeout, 2026-09-18):**
  `test_phase24_portability.py` 26/26 zero-skip (offline + live-PG
  E2E: parity mode=both against the real store, lockout fallback
  with exact ledger metering, hot-swap audit rows). FULL battery
  **796/796, two consecutive green runs + one census run, zero
  warnings**; ladder 46/46; census reconciles exactly
  (T1=694 · T2=44 · T3=51 · T4=7 = 796, 31 modules); entropy CLEAN
  (122 files); canonical AST gate green; stack 5/5 healthy;
  `git diff --check` PASS.

## D-133 — End-to-end business flow orchestration conductor

- **Status:** **Approved** (2026-09-18, owner-approved same-day)
- **Situation:** every phase engine is battery-proven in isolation,
  but the MASTER_PLAN §13 Phase 25 flow — Instagram lead →
  conversation → discovery → cart/order → payment → verification →
  inventory → shipping → notification → analytics — has never been
  executed as ONE traced flow with failure/recovery at every step.
- **Decision:** `canonical/e2e_conductor.py` +
  `canonical/e2e_contracts.py` — a PURE 10-stage conductor (all
  adapters/stores injected, RULES §35) over declared stage
  envelopes; a D-121 `TraceContext` root created at lead capture
  traverses every stage unchanged; each stage emits
  `engine.log.v1` audit rows; cross-stage payloads never gain
  undeclared keys (harness-asserted zero schema mutation).
- **Consequences:** the platform's headline promise (lead-to-
  analytics) becomes a deterministic, auditable execution unit;
  any boundary regression surfaces as a stage-contract failure.
- **Verification (Phase 25 closeout, 2026-09-18):** conductor
  proven: ten stages under ONE unbroken root trace (ten distinct
  causal ids), zero-schema-mutation guard rejects rogue keys,
  strict stage binding (missing AND unknown stages rejected),
  audited FAILURE path. Harness-forced design fix: the D-052 class
  is classified AT the stage boundary (explicit `.failure_class`
  wins, else the canonical message classifier) — the audited class
  is what recovery routes on, never the exception type name; the
  root trace ids are injected into the flow context so the
  unbroken-trace guard is checkable in data.

## D-134 — Deterministic chaos & fault-injection ladder

- **Status:** **Approved** (2026-09-18, owner-approved same-day)
- **Situation:** phases proved fault handling locally (retry
  ladders, budget refusals, dead-letters, breaker rows), but never
  at every boundary of ONE end-to-end flow.
- **Decision:** structured, reproducible injections via
  the Phase 21 `FaultScript` at each lifecycle boundary — channel
  outage (Class-A retry recovery), AI budget refusal at 100%
  (pre-dispatch, zero provider calls), media-store fault at fan-out
  (fail-closed + HITL, no phantom publication), lock contention
  (deterministic refusal, no double-claim), payment-verify failure
  (order failed path, inventory RESTORED, failure notice,
  analytics outcome). Every scenario asserts the exact D-052
  class, breaker engagement observed by the D-123 probe, exact-
  ledger rollback, and recovery to completion via retry/replay —
  all clocks logical (D-085/D-093/D-121).
- **Consequences:** failure/recovery stops being per-phase lore
  and becomes a pinned, regression-proofed flow property.
- **Verification (Phase 25 closeout, 2026-09-18):** all five
  scenarios pinned with `FaultScript` reproducibility over the
  REAL engines: Class-A outage recovers by replay (attempt 2,
  jitter-free backoff, end state byte-equal to the happy path incl.
  inventory); D-127 exhaustion refuses pre-dispatch (zero provider
  invocation, flow stopped at the boundary, NOT replay-recoverable
  — terminal at flow level); media fault fails closed; delivery-
  lock contention leaves the original claim byte-untouched;
  payment-verification failure → CANCELLED, inventory RESTORED
  (8→10), failure notice via the real D-089 template registry.

## D-135 — Automated state reconciliation & self-healing

- **Status:** **Approved** (2026-09-18, owner-approved same-day)
- **Situation:** durable-only reconstruction is asserted per phase
  (Phase 6/17 idempotency, Phase 23 compaction); interrupted-
  process scenarios across the full flow are not yet exercised.
- **Decision:** outbox reconciliation (fault between
  durable event write and downstream effect → replay from D-027
  with exactly-once semantics via idempotency keys);
  stranded-lock sweeps (crashed holder reclaimed deterministically,
  zero phantom records); compaction recovery (cold start after
  interrupted compaction re-verifies archive attestation and
  re-runs idempotently); process-crash simulation at any stage
  boundary → restart from DURABLE stores only, zero data loss,
  exact ledger dedup.
- **Consequences:** crash-resilience becomes an executable
  guarantee, not a design note; recovery is always replay, never
  manual state surgery.
- **Verification (Phase 25 closeout, 2026-09-18):** stranded-lock
  sweep idempotent with zero phantom rows and no resurrection of
  vanished rows; state rebuilds from durable refs only (malformed
  rows skipped as evidence, parseable unknowns counted);
  exactly-once outbox replay proven on the JSON store AND the live
  PG store; conflicting duplicate → `IntegrityError` (human
  review, D-027).

## D-136 — Full-spectrum verification battery & acceptance gates

- **Status:** **Approved** (2026-09-18, owner-approved same-day)
- **Situation:** the T4 census tier exists (7 tests) but no
  multi-stage full-flow battery over offline-hermetic AND live-PG
  environments.
- **Decision:** `tests/test_phase25_full_system.py`
  with an offline-hermetic E2E class (full 10-stage flow on
  JSON/memory backends + mock adapters: happy path + every D-134
  fault + D-135 reconciliation scenario) and a live-PG E2E class
  (same scenarios against real PostgreSQL, runs while the stack is
  up, never skipped). Acceptance gates: zero skips; battery ×2
  consecutive green + census reconciles exactly; ladder green;
  AST/entropy/bounds CLEAN; `git diff --check` PASS; stack 5/5.
- **Consequences:** Phase 26 (Launch) inherits a machine-checked
  end-to-end acceptance surface instead of a manual checklist.
- **Verification (Phase 25 closeout, 2026-09-18):**
  `test_phase25_full_system.py` 18/18 zero-skip (15 offline + 3
  live-PG E2E: the FULL ten-stage flow persisted through the real
  `PgEventStore` — order VALIDATED, inventory 10→8; live outbox
  replay exactly-once; conflicting duplicate → IntegrityError).
  FULL battery **814/814, two consecutive green runs + one census
  run, zero warnings**; ladder 46/46; census reconciles exactly
  (T1=706 · T2=44 · T3=54 · T4=10 = 814, 32 modules); AST CLEAN
  (68 files); entropy CLEAN (112 files); `git diff --check` PASS;
  stack 5/5 healthy.

## D-137 — Launch readiness control matrix

- **Status:** **Approved** (2026-09-19, owner-approved same-day with all six rulings: no real production activation by implementation; missing operational evidence always NO_GO, never an assumed pass; activation sequence preflight→dry run→limited canary→observation→explicit promotion→rollback on breach approved; audit destinations D-121 engine.log.v1 for machine telemetry + Phase 19 admin.control_audit for human approvals/break-glass; final commit establishes a launch CANDIDATE only — live activation requires a separate explicit one-time owner authorization)
- **Situation:** MASTER_PLAN §13 gates Phase 26 (Launch) on nine
  check domains — security, backups, payment, inventory, shipping,
  monitoring, escalation, end-to-end, recovery — but no canonical,
  machine-verifiable control matrix exists; readiness today is
  implicit in scattered battery/sweep evidence.
- **Decision:** one canonical, versioned control matrix
  covering all nine domains. Every control: stable id (`SEC-*`,
  `BAK-*`, `PAY-*`, `INV-*`, `SHP-*`, `MON-*`, `ESC-*`, `E2E-*`),
  owner ROLE (configuration, never hard-coded identities), severity,
  mandatory flag, declared evidence kind + reference, remediation
  guidance. States: `PASS` / `FAIL` / `BLOCKED` / `NOT_APPLICABLE` —
  **missing, stale, malformed, or unknown evidence is never a pass**;
  it evaluates as `BLOCKED` and fails the verdict closed. Anchors
  (compose, never duplicate): Phase 20 sweeps + D-114 (security),
  D-125 verified-freeze + restore-rehearsal (backup — a backup is
  valid only after a successful restore), Phase 12 verify path +
  D-027 idempotent callbacks + Phase 25-proven negative verdicts
  (payments; capture disabled until owner activation), D-082/D-084
  (inventory), Phase 24 provider-neutral intent boundary (shipping;
  no purchase pre-approval), D-123/D-121/D-124 (monitoring), Phase 19
  RBAC + runbook refs + audited break-glass (escalation), Phase 25
  suite/census/ladder tied to the exact candidate commit (E2E +
  recovery). Evidence-validity model: commit-bound, configuration-
  bound, logically-expiring, and human-attested classes; staleness
  computed from declared logical horizons — never wall clock.
- **Verification (Decision-ledger drill, 2026-09-19):** the
  hash-chained human decision ledger is declared NOT teardown-
  eligible (compact() refuses the surface — row removal would
  break the chain permanently); disaster treatment is full
  verified-freeze archive + atomic rehydration via the
  `decision_ledger_drill.py` operator command. Chain re-verifies
  with identical head hash after a full-chain loss; decided-vs-
  happened consistency reconciles every decision row against the
  D-027 store. Suite-found defect fixed: PgEventStore.get_record
  dropped its explicit source_system (read-path twin of the
  Phase 9 finding). Suite 7/7 ×2; battery 877/877 ×2 green.
- **Verification (Phase 26 closeout, 2026-09-19):** shipped
  and battery-attested. Suite 46/46 zero-skip (43 offline +
  3 live-PG) x3 consecutive green; battery 860/860 x2 green,
  zero warnings; ladder 46/46; census reconciles exactly
  (T1=710 - T2=46 - T3=56 - T4=13 = 860, 33 modules); AST /
  entropy / channel sweeps CLEAN; stack 5/5 healthy. Live-leg
  defects fixed in-batch: explicit audit_seq insert with
  ::bigint cast, None-sentinel parity (PG vs JSON vault);
  rehearsal debris pruned, Phase 19-23 chain history intact
  (rows 1-432, verify_chain ok). Result: launch CANDIDATE
  only - no activation performed.
- **Verification (Operator drill, 2026-09-19):** the resilience
  drill is now the `resilience_drill.py` operator command
  (six-stage lifecycle, CLI/JSON status dashboard, run-scoped
  isolation, fail-closed on every fault path — verified by fault
  injection). Drill evidence feeds the D-137 matrix as real
  BAC-001 rehearsal evidence (a FAILED drill blocks BAC-001 ⇒
  NO_GO). Suite 10/10 ×2; battery 870/870 ×2 green.
- **Verification (Resilience drill, 2026-09-19):** catastrophic-
  recovery drill shipped and PASSED — a real D-027 store flow
  archived with the D-125 verified-freeze primitives, PROVEN
  destroyed, restored only after archive re-verification, then
  fold- and store-verified byte-equal; forged and missing
  archives fail closed with the Class-B CompactionError
  (4/4 x2 consecutive green, zero skips; `EV-BAC-001` evidence
  bound to the candidate commit + config fingerprint).

## D-138 — Deterministic Go/No-Go attestation

- **Status:** **Approved** (2026-09-19, owner-approved same-day with all six rulings: no real production activation by implementation; missing operational evidence always NO_GO, never an assumed pass; activation sequence preflight→dry run→limited canary→observation→explicit promotion→rollback on breach approved; audit destinations D-121 engine.log.v1 for machine telemetry + Phase 19 admin.control_audit for human approvals/break-glass; final commit establishes a launch CANDIDATE only — live activation requires a separate explicit one-time owner authorization)
- **Situation:** launch decisions need a deterministic, immutable,
  fail-closed verdict derived from the D-137 matrix, bound to the
  exact candidate commit and configuration, with no silent passes.
- **Decision:** a PURE canonical evaluator over the
  matrix producing `GO` (all mandatory controls PASS, no blockers),
  `CONDITIONAL_GO` (only for explicitly declared limited-scope /
  non-production activation — never silently full production), or
  `NO_GO` (any mandatory FAIL/BLOCKED/stale/unevaluable). Properties:
  fail closed; stable finding ordering; identical inputs ⇒
  byte-identical output; evidence bound to candidate commit +
  configuration fingerprint (secrets excluded, D-124); machine +
  human reports generated from ONE canonical result; durable
  attestation hash over (matrix version, candidate commit, config
  fingerprint, evidence references, findings, verdict, approval
  state); any source change, config change, expiry, or failed recheck
  invalidates a prior attestation. A technical GO is necessary but
  NOT sufficient — explicit owner approval remains mandatory.

- **Verification (Phase 26 closeout, 2026-09-19):** shipped
  and battery-attested. Suite 46/46 zero-skip (43 offline +
  3 live-PG) x3 consecutive green; battery 860/860 x2 green,
  zero warnings; ladder 46/46; census reconciles exactly
  (T1=710 - T2=46 - T3=56 - T4=13 = 860, 33 modules); AST /
  entropy / channel sweeps CLEAN; stack 5/5 healthy. Live-leg
  defects fixed in-batch: explicit audit_seq insert with
  ::bigint cast, None-sentinel parity (PG vs JSON vault);
  rehearsal debris pruned, Phase 19-23 chain history intact
  (rows 1-432, verify_chain ok). Result: launch CANDIDATE
  only - no activation performed.
- **Verification (Resilience drill, 2026-09-19):** catastrophic-
  recovery drill shipped and PASSED — a real D-027 store flow
  archived with the D-125 verified-freeze primitives, PROVEN
  destroyed, restored only after archive re-verification, then
  fold- and store-verified byte-equal; forged and missing
  archives fail closed with the Class-B CompactionError
  (4/4 x2 consecutive green, zero skips; `EV-BAC-001` evidence
  bound to the candidate commit + config fingerprint).

- **Verification (DR closeout, 2026-09-19):** binding made fail-closed
  on BOTH legs — a production GO requires a fresh green
  transactional restore drill AND a fresh green decision-ledger
  consistency pass. Five negative paths pinned by battery
  (`test_phase26_dr_closeout.py`): no drill → BLOCKED; consistency
  missing → NO_GO; consistency failed → NO_GO; drill failed →
  NO_GO; forged/missing off-host copy → attestation failure. The
  BAC-001 evidence record carries the combined verdict + drill
  provenance. First-cut fail-open holes (missing/failed consistency
  passing; stale restore_ok) caught and fixed.

## D-139 — Controlled activation, canary & rollback protocol

- **Status:** **Approved** (2026-09-19, owner-approved same-day with all six rulings: no real production activation by implementation; missing operational evidence always NO_GO, never an assumed pass; activation sequence preflight→dry run→limited canary→observation→explicit promotion→rollback on breach approved; audit destinations D-121 engine.log.v1 for machine telemetry + Phase 19 admin.control_audit for human approvals/break-glass; final commit establishes a launch CANDIDATE only — live activation requires a separate explicit one-time owner authorization)
- **Situation:** production activation must be a sequence of
  independently gated, reversible steps — never one global switch —
  with tested rollback at every side-effect-capable state.
- **Decision:** activation state machine `DRAFT →
  ASSESSED → (NO_GO | GO_ATTESTED) → OWNER_APPROVED → DRY_RUN →
  CANARY → OBSERVING → PROMOTED`, with `ROLLING_BACK → ROLLED_BACK`
  reachable from every side-effect-capable state and illegal
  transitions failing deterministically. Preflight (candidate
  identity, clean tree, attestation validity, restore evidence,
  monitoring/escalation) → dry run (config + reachability, ZERO
  public side effects) → limited canary (smallest owner-approved
  scope under D-127/D-128 ceilings, kill-switch available) →
  observation (declared thresholds) → promotion (explicit one-time
  owner approval token with Phase 19 confirmation-key semantics:
  replay/expiry/mismatch/consumed rejected; absence of failures
  never infers approval) → rollback (stop-new-work first, compensate
  second; forensic evidence preserved; outbox/lock/reservation
  reconciliation; post-rollback state report). Audit destinations:
  machine readiness/activation telemetry → D-121 `engine.log.v1`;
  human approval, break-glass, promotion → Phase 19
  `admin.control_audit` hash-chained chain. NO real activation in
  M0 or before explicit one-time owner authorization.

- **Verification (Phase 26 closeout, 2026-09-19):** shipped
  and battery-attested. Suite 46/46 zero-skip (43 offline +
  3 live-PG) x3 consecutive green; battery 860/860 x2 green,
  zero warnings; ladder 46/46; census reconciles exactly
  (T1=710 - T2=46 - T3=56 - T4=13 = 860, 33 modules); AST /
  entropy / channel sweeps CLEAN; stack 5/5 healthy. Live-leg
  defects fixed in-batch: explicit audit_seq insert with
  ::bigint cast, None-sentinel parity (PG vs JSON vault);
  rehearsal debris pruned, Phase 19-23 chain history intact
  (rows 1-432, verify_chain ok). Result: launch CANDIDATE
  only - no activation performed.
- **Verification (Resilience drill, 2026-09-19):** catastrophic-
  recovery drill shipped and PASSED — a real D-027 store flow
  archived with the D-125 verified-freeze primitives, PROVEN
  destroyed, restored only after archive re-verification, then
  fold- and store-verified byte-equal; forged and missing
  archives fail closed with the Class-B CompactionError
  (4/4 x2 consecutive green, zero skips; `EV-BAC-001` evidence
  bound to the candidate commit + config fingerprint).

## D-140 — Launch verification battery & operational evidence pack

- **Status:** **Approved** (2026-09-19, owner-approved same-day with all six rulings: no real production activation by implementation; missing operational evidence always NO_GO, never an assumed pass; activation sequence preflight→dry run→limited canary→observation→explicit promotion→rollback on breach approved; audit destinations D-121 engine.log.v1 for machine telemetry + Phase 19 admin.control_audit for human approvals/break-glass; final commit establishes a launch CANDIDATE only — live activation requires a separate explicit one-time owner authorization)
- **Verification (Phase 26 closeout, 2026-09-19):** shipped
  and battery-attested. Suite 46/46 zero-skip (43 offline +
  3 live-PG) x3 consecutive green; battery 860/860 x2 green,
  zero warnings; ladder 46/46; census reconciles exactly
  (T1=710 - T2=46 - T3=56 - T4=13 = 860, 33 modules); AST /
  entropy / channel sweeps CLEAN; stack 5/5 healthy. Live-leg
  defects fixed in-batch: explicit audit_seq insert with
  ::bigint cast, None-sentinel parity (PG vs JSON vault);
  rehearsal debris pruned, Phase 19-23 chain history intact
  (rows 1-432, verify_chain ok). Result: launch CANDIDATE
  only - no activation performed.
- **Verification (Operator drill, 2026-09-19):** the resilience
  drill is now the `resilience_drill.py` operator command
  (six-stage lifecycle, CLI/JSON status dashboard, run-scoped
  isolation, fail-closed on every fault path — verified by fault
  injection). Drill evidence feeds the D-137 matrix as real
  BAC-001 rehearsal evidence (a FAILED drill blocks BAC-001 ⇒
  NO_GO). Suite 10/10 ×2; battery 870/870 ×2 green.
- **Verification (Resilience drill, 2026-09-19):** catastrophic-
  recovery drill shipped and PASSED — a real D-027 store flow
  archived with the D-125 verified-freeze primitives, PROVEN
  destroyed, restored only after archive re-verification, then
  fold- and store-verified byte-equal; forged and missing
  archives fail closed with the Class-B CompactionError
  (4/4 x2 consecutive green, zero skips; `EV-BAC-001` evidence
  bound to the candidate commit + config fingerprint).
- **Situation:** the launch verdict itself needs a dedicated,
  zero-skip battery and a durable, machine-readable evidence pack
  generated from canonical results only.
- **Decision:** `tests/test_phase26_launch.py` covering:
  matrix schema/completeness; fail-closed handling of missing,
  stale, malformed, contradictory evidence; deterministic verdicts;
  exact commit + config-fingerprint binding; secret-redacted
  evidence; approval-token expiry/mismatch/one-time-use/replay
  rejection; dry-run side-effect prohibition; canary ceilings +
  kill-switch; rollback ordering + post-rollback reconciliation;
  backup-to-restore PROOF (not backup presence); alert-routing and
  escalation verification; offline-hermetic + live-PG coverage per
  repository conventions; full battery ×2 green, zero skips/warnings/
  flakes; exact census + ladder; clean AST/entropy/diff; healthy
  stack. The evidence pack (canonical-generated): candidate commit,
  secrets-free config fingerprint, matrix version, per-control
  verdicts + evidence refs, aggregate verdict, open blockers +
  remediation, backup/restore rehearsal result, monitoring/escalation
  readiness, canary/rollback rehearsal result, approval state,
  attestation hash, battery + census summary. Completion produces a
  LAUNCH CANDIDATE + readiness verdict — it does not launch; live
  activation requires a separate explicit one-time owner
  authorization.

- **Verification (DR closeout, 2026-09-19):** unified attestation
  shipped (`local/scripts/launch_attestation.py`) —
  `qa.launch_attestation.v1` + `qa.health_report.v1` probes
  (transactional drill, decision-ledger drill + consistency,
  AST/entropy, stack, worktree) with a deterministic attestation
  hash. Live run: GO — both DR legs RECOVERED, 533 decisions
  reconciled, sweeps CLEAN. Battery 891/891 ×2 green, zero
  warnings; census T1=769 · T2=44 · T3=68 · T4=10 = 891 (36
  modules); ladder 46/46.

## D-141 — Optional deployment-management layer (Dokploy): governed integration plan

- **Status:** **Approved** (2026-09-20, owner-approved for planning +
  Stage A only — analytical/repository assessment; no install,
  provisioning, server setup, DNS change, credential connection, or
  deployment authorized). Implementation stages B–H remain gated by
  separate per-stage owner authorizations (plan §17).
- **Situation:** MASTER_PLAN Phase 4 (Infrastructure) — hosting,
  deployment, backups — remains owner-deferred (D-058) while Phases
  0–26 are complete with a technical-GO launch candidate. Deployment
  tooling selection is the open G1-adjacent question; the local
  compose workflow (D-054) is the only deployment manifest today.
- **Decision (approved):** adopt **Dokploy** as an *optional,
  replaceable deployment-management layer* for Staging and
  Production, tracked as the post-baseline work package
  **“Dokploy Deployment Integration”** (`docs/deployment/dokploy-plan.md`
  + `docs/runbooks/dokploy-{deployment,disaster-recovery,exit-plan}.md`,
  stages A–H). Authority boundaries are non-negotiable: business
  rules, human approvals (Phase 19 control-audit chain + D-139
  burn tokens), transactional correctness (D-027), decision-ledger
  integrity (D-125 verified-freeze only — never tool-managed
  compaction of the append-only chain), launch readiness
  (D-137/D-138), and production authorization (D-139) stay OUTSIDE
  the deployment tool. Local-first compose workflow unchanged
  (D-053/D-054). Every deployment-fact claim is sourced from
  official Dokploy documentation (reviewed 2026-09-20, links in
  plan §18); zero-downtime is not promised for ordinary Compose
  deployments; no native human-approval gate is assumed.
- **Consequences:** per-stage owner authorizations gate all
  provisioning/install/connection actions (plan §17); GitHub pushes
  never auto-authorize Production; backups supplement — never
  replace — D-125 archives, the DR drills, and EV-BAC-001 evidence;
  a mandatory Stage-H exit drill keeps the layer replaceable
  (Phase 24 lock-in goals preserved); completed phases are not
  reopened. Adoption itself requires owner approval of this record
  before Stage A starts.
- **Verification (Stage A, 2026-09-20):** architecture & repository
  assessment executed and recorded in
  `docs/deployment/dokploy-plan.md` §20 — compose manifest,
  container/Dokploy alignment, env-var inventory, named-volume
  surfaces, and build contexts evaluated against official-doc
  constraints; findings (F-1..F-8) and Stage B gates recorded.
  Documentation-only: no operational change; no tooling installed.
- **Verification (Stage B, 2026-09-20):** staging preparation
  complete and battery-attested — secret-free staging manifest
  (`local/infra/compose.staging.yml`: digest-pinned images,
  exposure remodel per F-2, hosted restart policies, fail-closed
  `${VAR:?}` secrets with refusal battery-tested), env contract
  23+6, synthetic-data policy, volume backup/retention template
  (`docs/deployment/staging-volume-backup-policy.md`); structural
  suite 15/15 ×2 green. Stages C–H remain owner-gated.
- **Verification (Stage B amendment, 2026-09-20):** explicit
  isolated network topology (data internal:true + frontend,
  wordpress-only), `.env.staging.example` env contract (30 vars,
  secrets placeholder-only), and the pre-deploy validator
  `local/scripts/validate_staging_compose.py` (schema, fail-closed,
  topology, contract-drift checks — VALID rc=0); battery extended
  to 25 tests ×2 green. Directive reconciliation recorded (plan
  §21.7): the repository's actual core services are wired — no
  Redis/API/Workers invented. Stages C–H remain owner-gated.
- **Verification (Stage C readiness, 2026-09-20):** provisioning
  runbook (`docs/runbooks/dokploy-vps-provisioning.md`: G1–G6
  fail-closed owner gates, host requirements per official floors,
  firewall/SSH hardening, pinned installer with review + logging,
  initial security config, acceptance checklist, host-level
  rollback, EMPTY verification log) + read-only VPS readiness probe
  (`local/scripts/validate_vps_readiness.py`: batch-mode SSH,
  thresholds, idempotent port checks, battery-pinned read-only
  guarantee; exit 0/1/2 semantics exercised). Battery suite 14/14 ×2
  green. **Stage C is READY, not EXECUTED** — no host provisioned,
  no installer run, no firewall/DNS/credential change; per-item
  owner authorizations (§21.6) remain mandatory before execution.
- **Verification (Stages D–H readiness, 2026-09-20):** health &
  E2E validation script (manifest + read-only live modes, deployed-
  side isolation invariants), staging DR/backup drill runbook
  (per-store procedures, integrity acceptance, RPO/RTO checklist),
  exit-drill runbook (I1–I5 zero-lock-in invariants, scoped control-
  plane removal, empty verification log), and manifest self-
  sufficiency pinned in battery (13/13 ×2 green, plan §23).
  Stages D–H are READY, not EXECUTED — no live drill, backup,
  restore, or exit run has occurred.

- **Verification (Stage H artifacts, 2026-09-22):** exit harness
  implemented and offline-proven —
  `local/scripts/verify_vendor_exit.py` (`check`/`export`/
  `dry-run-import`; exit 0/1/2, D-045 shell hygiene, D-124 redaction
  of exported rows, fold parity, tamper  detection, PBKDF2+HMAC_DRBG armored round trip with wrong-passphrase
  refusal) + `docs/deployment/stage-h-vendor-exit.md` (data-plane
  exit procedure, §4, owner-gated). NO live export, teardown, or host
  action performed — no staging/production host exists.

- **Verification (Stage B–H infrastructure provisioning artifacts,
  2026-09-22, plan §35):** stage contracts implemented as readiness
  artifacts — `local/infra/dokploy/` (SSOT Postgres env template with
  D-125 WAL archiving parameters, Redis AUTH/noeviction/AOF template,
  fail-closed `deploy_orchestrator.sh` Stage H skeleton) +
  `local/src/infra/infra_health_probe.py` (injected-connector health
  bridge, D-124 redaction, fail-closed halt). Suite 24/24 ×2; full
  battery 1341/1341 ×2 zero-skip. NOTHING provisioned, installed, or
  deployed — Stage B–H execution remains owner-gated (§17/§21.6).

## D-142 — Portable multi-agent shared-memory layer (MemWal)

- **Status:** **Approved** (2026-09-20, owner-directed) — adoption
  approved for the live-AI-integration horizon; implementation is
  **PLANNED**, gated behind Dokploy staging/production stabilization
  (D-141 stages C+) and a dedicated future work authorization. Nothing
  installed, connected, or integrated in this registration.
- **Situation:** Phases 7–10 shipped the AI runtime strictly local —
  `AiProvider` boundary (D-062/D-129) with a deterministic
  `MockAiProvider` (D-053), proposal lifecycle (D-064), and
  observability — so agent context is siloed per process today. When
  agents go live, interactive context would be lost across sessions
  and apps (context siloing) without an external shared-memory layer.
- **Decision:** adopt **MystenLabs/MemWal** (Walrus Memory —
  https://github.com/MystenLabs/MemWal, owner-selected; repository
  existence and description verified 2026-09-20: portable, verifiable
  agent-memory layer storing encrypted memories on Walrus decentralized
  storage, SDK `@mysten-incubation/memwal` + relayer backend) as the
  external, encrypted, portable shared-memory layer for AI agents,
  integrated at live-AI-integration time per the repository's official
  guidance.
- **Consequences (boundaries carried into any future integration):**
  (1) D-045 — MemWal's Walrus/relayer services are EXTERNAL network
  dependencies; any connectivity requires explicit owner authorization
  and credentials (account/delegated key) never enter Git, logs, or
  docs; (2) provider-neutral seam (D-129/D-131 pattern) — the memory
  layer sits behind an injected interface with a local deterministic
  parity backend, so it stays replaceable (Phase 24 lock-in goals) and
  the battery remains air-gapped; (3) D-026/D-027 — memory writes are
  never authority: business truth and approvals stay in the canonical
  store and Phase 19 chain; (4) zero-leak redaction (D-114/D-124)
  applies before any context leaves the process; (5) owner-referenced
  future optimization workstreams "Phases 27–28" are recorded as the
  owner's stated scope — no such phase records exist in this register
  and none are invented here.
- **Verification:** none — planning registration only; the tool was
  not executed, downloaded, or connected. Reference review date
  2026-09-20 (public repository/description check only).

- **Verification (memory foundation, 2026-09-22):** local-first
  implementation shipped per the approved boundaries —
  `local/src/memory/vector_store.py` (pgvector DDL as pure text,
  injected-executor adapter, HNSW index hook, deterministic
  summarization pruning; zero-leak deep redaction on write AND read)
  and `local/src/memory/memwal_adapter.py` (portable hash-chained
  `memwal.wal.v1` artifacts, offline-first sync with transparent
  local-SSOT fallback that never raises to the agent, D-125 snapshot
  composition). Walrus/relayer NOT connected (D-045): the remote
  transport is injected-only and the battery is fully air-gapped.
  No external SDK installed; the MemWal side remains the portable
  artifact format + seam.

- **Verification (status surface, 2026-10-08 — D-171 §5.5 `/ai-engine`):** the
  control plane now RENDERS the layer's status instead of leaving it implicit:
  the steady state is `NOT_CONNECTED` with NO namespaces and NO vector/byte
  counts (never a fabricated zero), the mandated code travels beside its Persian
  label on the Business card, and every crossing control (`QUERY_MEMORY`,
  `CONNECT_MEMORY_LAYER`) is disabled with its own stated reason. The surface
  changes NOTHING on the remote side: Walrus/relayer is still NOT connected and
  no external SDK, credential or connection was added — the D-045 gate stands.

## D-120 — Test-suite taxonomy, deterministic reporting & no-skip gate

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** the battery has grown to 700+ tests across
  phases; without a declared tier taxonomy, reports cannot state
  what a green run actually covered.
- **Decision:** the suite is organized into four declared tiers —
  T1 Unit (pure contracts/validators), T2 Subsystem Ladder
  (cross-module local engines), T3 Local-PG Integration (live
  containers), T4 Full E2E (multi-engine flows) — and the QA
  toolkit emits a machine-readable tier report (counts per tier,
  skip census MUST be zero, wall-free runtime metrics). A run is
  green only if: zero skipped, zero failures, deterministic seeds
  verified (same seed = same verdicts), and the tier report
  reconciles with the discovery census. The report is a durable
  battery artifact, not a manual claim.
- **Consequences:** every green run carries an auditable coverage
  statement; skip-creep and flaky nondeterminism are structurally
  visible.
- **Verification (Phase 21 closeout, 2026-09-18):** census
  reconciles exactly (724/724 across 28 modules) — T1=629 ·
  T2=46 · T3=42 live-PG · T4=7; zero skips; TWO consecutive
  green battery runs after fixing the last nondeterminism source
  (test race-key collision vs the durable `slot_lock` ledger).

## D-143 — Stage C validation gate (runbook-prerequisites validator)

- **Status:** **Approved** (2026-09-24, owner-directed).
- **Situation:** Stage B–H readiness artifacts (commit `03b33c4`)
  made provisioning contracts machine-readable but left the Stage C
  runbook prerequisites (host floors, port boundaries, firewall
  profile, planning env, installer pin, owner attestations) checked
  only by human reading. Real provisioning must not start on
  hand-verified prerequisites.
- **Decision:** Stage C prerequisites are enforced by
  `local/infra/dokploy/stage_c_runbook_validator.py` — a hermetic
  validator over an INJECTED host-adapter / facts-file interface (zero
  sockets, zero subprocess, zero wall clock). Checks VC-01..VC-14:
  OS family (Debian/Ubuntu), kernel ≥ 5.10, Docker ≥ 24.0, compose v2,
  cgroup v2 (VC-01..05); gateway ports 80/443 free and management/
  SSOT/broker ports 3000/5432/6379 never publicly bound (loopback =
  warning only) (VC-06/07); UFW active + default-deny + ingress
  allowlist ⊆ {22, 80, 443}, unparseable UFW output fails closed
  (VC-08..10); required planning-env NAMES present (values never
  emitted; sha256 fingerprint binding only), installer ref pinned
  semver, domain shape, and G1–G5 owner attestations (VC-11..14).
  Verdicts READY (0) / NOT_READY (1) / CANNOT_ASSESS (2) — missing or
  unparseable host observations are CANNOT_ASSESS, never passes.
  Every finding detail is deep-redacted (D-124). The host-
  prerequisites contract is documented in
  `docs/deployment/stage-c-host-prerequisites.md` (sizing, UFW
  boundaries, installer isolation, TLS termination, sign-off
  procedure, evidence-validity model).
- **Boundaries preserved:** the opt-in SSH target probe remains in
  `local/scripts/validate_vps_target.py` (single probing surface —
  battery-asserted); this validator performs no live probing. Sizing
  numbers stay in sync with `stage-c-readiness.md`. Nothing is
  provisioned — execution remains owner-gated (D-141 §17/§21.6,
  D-139).
- **Verification (2026-09-24):** battery
  `local/tests/test_dokploy_stage_c_validator.py` 18/18 ×2 (valid
  config + determinism + fingerprint binding; port collisions;
  env/firewall schema failures; fail-closed CLI on malformed facts;
  canary redaction; AST no-network-import audit). Full regression
  1359/1359 ×2 consecutive green across 59 modules (1341 + 18, census
  machine-reconciled identical).

## D-144 — Stage D configuration & network isolation contract

- **Status:** **Approved** (2026-09-24, owner-directed).
- **Situation:** Stage C machine-verifies the HOST before provisioning,
  but the manifest a deployment layer will consume did not yet exist —
  hand-written compose files are where network-isolation mistakes and
  secret leakage historically enter.
- **Decision:** Stage D configuration is GENERATED, not hand-written.
  `local/infra/dokploy/stage_d_compose_generator.py` renders
  `docker-compose.dokploy.yaml` from the canonical template
  `dokploy_compose_template.yaml` with deterministic, byte-identical
  output. Contract (battery-pinned):
  - Network isolation — `backend` network is `internal: true` and the
    only network for `postgres-ssot`, `redis`, `telemetry-circuit`;
    those services declare ZERO `ports:` (database/cache can never be
    externally bound — VC-07 carried into the manifest layer);
    `app-orchestrator` is the SOLE `edge` attachment (80/443 terminate
    at the gateway, never on a container).
  - Secret contract — credentials appear ONLY as strict
    `${VAR:?reason}` references; any bare/`$(VAR)`/`${VAR}` form is a
    refusal (`$$VAR` healthcheck escapes are legitimate compose
    syntax); missing required variables (`CANONICAL_DB_NAME/USER/
    PASSWORD`, `REDIS_PASSWORD`) fail closed naming only MASKED keys;
    values never reach stdout, stderr, reports, or artifacts (D-124) —
    reports carry the sha256 env fingerprint only; secret-shaped
    literals are refused redacted.
  - Image slots are digest-pinned or warned; a missing slot never
    renders (no half-pinned manifest).
  - Healthchecks mirror `infra_health_probe.py` probe semantics
    (pg SELECT-1/PING-PONG/worker heartbeat/telemetry state) so the
    Stage D→E gate maps 1:1 onto container checks.
  Architecture documented in
  `docs/deployment/stage-d-compose-architecture.md` (topology,
  isolation matrix, injection sequence, rollback). The generator
  performs zero I/O beyond the explicit template/env-file inputs — no
  sockets, no subprocess, no `os.environ`.
- **Boundaries preserved:** generation is a local configuration act;
  real deployment remains owner-gated (D-139, plan §17/§21.6).
- **Verification (2026-09-24):** battery
  `local/tests/test_dokploy_stage_d_generator.py` 18/18 ×2
  (determinism, isolation refusals, masked-key failures, canary
  redaction across stdout/stderr/artifacts, AST no-network/no-environ
  audit). Full regression 1377/1377 ×2 consecutive green across 60
  modules (1359 + 18, census machine-reconciled identical).

## D-145 — Stage E manifest fingerprint & cutover verification binding

- **Status:** **Approved** (2026-09-24, owner-directed).
- **Situation:** Stage D made the cutover manifest deterministic and
  isolated, but nothing BOUND the exact reviewed bytes to the cutover
  decision — a manifest re-generated or edited after review would
  still pass the Stage E checks. "Reviewed ≠ deployed" drift was
  structurally invisible.
- **Decision:** the cutover verification matrix extends to V-01..V-09
  with the Stage D manifest cryptographically bound:
  - **V-08 fingerprint binding + isolation** —
    `stage_d_fingerprint.envelope` records the SHA-256 of the exact
    `docker-compose.dokploy.yaml` bytes cleared for cutover; the
    harness recomputes and compares (verdicts VERIFY / NO_MANIFEST /
    NO_ENVELOPE / MISMATCH / MALFORMED — everything but VERIFY
    blocks). Any one-byte drift, re-generation with different pins,
    or template/generator change voids the previous clearance and
    requires re-review + re-binding (the D-138 evidence-validity
    model at the manifest layer). The same check re-asserts the D-144
    network contract on the bound bytes: zero `ports:` on backend
    services, backend-only attachment, the app-orchestrator the sole
    `edge` surface, strict `${VAR:?…}` references only.
  - **V-09 probe-contract parity** — every declared container
    healthcheck must map onto an `infra_health_probe.py` semantic
    (pg_isready↔pg_ssot, ping→PONG↔redis_broker, /healthz/worker↔
    worker_heartbeat, /-/healthy↔telemetry_circuit); a declared
    service without a healthcheck or with an off-contract check is
    unverifiable ⇒ fail closed (mirroring the probe's own rule for
    unwired verifiers).
  - Composition: all of V-01..V-09 green is the TECHNICAL clearance;
    the Stage F owner sign-off gate (SF-1..SF-7) independently blocks
    cutover until signed, and D-139 remains the sole activation
    authority. The matrix spec lives in
    `docs/deployment/stage-e-cutover-fingerprint-binding.md`.
- **Boundaries preserved:** findings carry hash prefixes, service
  names, and masked keys — never secret values or manifest content
  (D-124); the offline path gains no network imports (AST-pinned; the
  opt-in --edge probe remains the only networked surface); nothing is
  deployed and no cutover has occurred.
- **Verification (2026-09-24):** battery
  `local/tests/test_dokploy_stage_e_cutover_wire.py` 15/15 ×2
  (committed-pair VERIFY, deterministic re-render reproduces the bound
  hash, single-byte tamper ⇒ MISMATCH, missing artifacts ⇒ fail
  closed, isolation/parity refusals, CLI wiring with the real files,
  canary redaction, AST module-level import audit). Full regression
  1392/1392 ×2 consecutive green across 61 modules (1377 + 15, census
  machine-reconciled identical; one unreproducible first-pass blip in
  `test_phase10_telegram` cleared across 30+ reruns and the full
  chunk re-run — zero persistent flake).

## D-146 — Stage F context-bound owner authorization engine

- **Status:** **Approved** (2026-09-24, owner-directed).
- **Situation:** D-145 made the cutover manifest bytes a technical
  prerequisite, but the final switch still needed a machine-enforced
  OWNER half: per plan §17/§21.6 and D-139, technical clearance
  (V-01..V-09) is necessary, never sufficient.
- **Decision:** cutover is armed only against an explicit,
  single-use, context-bound, time-bounded owner authorization token,
  validated by `local/src/security/owner_approval_gate.py`:
  - **Cryptographic binding** — HMAC-SHA256 over the canonical JSON
    of (manifest_sha256 from the D-144 envelope, cutover session id,
    target environment, issued/expires logical ticks, owner nonce);
    wire format `<token_id>.<sig>` where token_id is the sha256
    commitment of the binding (recomputed + constant-time compared
    before the signature is touched).
  - **Fail-closed taxonomy** — malformed token/draft/context,
    envelope invalid or drifted, draft minted for another manifest
    (`fingerprint_mismatch`), unknown binding, invalid signature,
    malformed/absurd TTL window, `token_expired`,
    `token_not_yet_valid`, malformed nonce, and `replay_rejected`
    all refuse; every unlisted failure is also a refusal. Absence of
    a gate or token is NEVER a pass.
  - **Single-use burn** — the nonce burns through an INJECTED replay
    store under the deterministic key sha256({burn, token_id,
    nonce}); durable semantics make replay refusal survive gate
    re-instantiation.
  - **Determinism & purity** — expiry judged against an INJECTED
    logical clock only (no wall clock); zero network/subprocess/file
    I/O in the engine (AST-pinned); every outcome — GO or NO_GO —
    emits exactly one deep-redacted report to the INJECTED audit
    sink (D-121 `engine.log.v1` in production); sink failure raises
    (no quiet evaluation). Key and signature material never appear
    in any report, error, or artifact (D-124).
  - **Revocation model** — manifest regeneration, session change,
    gate re-binding, TTL expiry, or prior consumption each void
    outstanding tokens; the D-139 kill switch remains the runtime
    halt path (tokens arm, never override).
  - Spec: `docs/deployment/stage-f-owner-authorization.md` (lifecycle,
    handoff protocol, rejection taxonomy, evidence validity).
- **Boundaries preserved:** nothing authorized, nothing deployed —
  the gate is a necessary input to activation; Stage F sign-offs and
  D-139 remain the sole cutover authority.
- **Verification (2026-09-24):** battery
  `local/tests/test_owner_approval_gate.py` 19/19 ×2 (GO + burn,
  determinism, tamper/wrong-key refusal, expiry/not-yet-valid/window
  bounds, manifest/session/context mismatches, cross-instance replay,
  replay audited, key+signature+canary absent from all reports and
  errors, AST no-I/O audit, report shape contract). Full regression
  1411/1411 ×2 consecutive green across 62 modules (1392 + 19, census
  machine-reconciled identical; the first RUN1 attempt failed honestly
  with 31 skips because the Docker daemon was down after a session
  restart — stack restored to 5/5 and both runs executed clean).

## D-147 — Stage F attestation integration & cutover orchestration wire

- **Status:** **Approved** (2026-09-24, owner-directed).
- **Situation:** D-146 made the owner token verifiable, but the
  cutover matrix stopped at V-09 and no artifact joined the technical
  and human halves into one decision record.
- **Decision:**
  - **V-10 (cutover matrix extends to V-01..V-10)** —
    `verify_cutover_readiness.py` consumes the gate's Stage F verdict
    record (runtime artifact `local/volumes/security/stage_f_verdict.json`,
    never committed) fail-closed: missing/unreadable/non-GO,
    forbidden material (signature/nonce/key fields), fingerprint
    mismatch against the V-08-bound manifest, malformed ticks/TTL,
    expired, or not-yet-valid all refuse. There is no path from a
    missing, stale, mismatched, or negative Stage F verdict to
    `CUTOVER READY`. Records carry token ids, public fingerprints,
    verdict words, and ticks only (D-124); the gate's redactor now
    preserves exactly the two public commitments (`token_id`,
    `manifest_sha256`) and scrubs everything else secret-shaped.
  - **Cutover transaction coordinator** —
    `local/scripts/cutover_orchestrator.py` runs the ordered pipeline
    Stage C (D-143 host prerequisites) → Stage D/E (V-01..V-10) →
    Stage F (D-146 gate evaluation; V-10) → an immutable
    `cutover.bundle.v1` attestation (SHA-256 `bundle_hash` over
    canonical bytes). **Abort-before-burn**: the token is evaluated —
    and its single-use nonce consumed — only AFTER Stages C and D/E
    are green, so a technical failure never wastes an owner
    authorization. Replayed tokens abort with `stage_f_not_authorized`
    (`replay_rejected`); replayed BUNDLES are inert by construction
    (the nonce burn is the only consumption); exactly one audited
    bundle per call to the injected D-121 sink; any gate exception
    surfaces as a BLOCKED bundle, never a silent pass or a crash with
    side effects. Pure core — injected clock/steps/sink, AST-pinned
    zero I/O.
  - **Stage G handoff** — provisioning may begin only on a
    `READY_FOR_CUTOVER` bundle whose `bundle_hash` is recorded in the
    D-112 control-audit chain AND an explicit owner command for THAT
    hash; manifest regeneration invalidates the bundle (V-08
    re-binding → new bundle); D-139 remains the sole activation
    authority.
  - Spec: `docs/deployment/stage-f-attestation-orchestration.md`.
- **Boundaries preserved:** nothing authorized, nothing deployed; the
  bundle is a necessary input to Stage G, never the activation itself.
- **Verification (2026-09-24):** battery
  `local/tests/test_cutover_orchestrator_stage_f.py` 20/20 ×2 (V-10
  rules incl. forbidden-material and expiry refusals with a REAL D-146
  gate; full-pipeline clearance with bundle hash determinism and
  drift sensitivity; Stage C/D failures abort before the burn;
  expired-gate refusal; replay abort; gate-exception BLOCKED;
  no key/signature/canary in bundles, persisted records, or audited
  copies; doc parity; AST no-I/O audit). Full regression 1431/1431 ×2
  consecutive green across 63 modules (1411 + 20, census
  machine-reconciled identical).

## D-148 — PostgreSQL durable replay store & Stage G pre-flight contract

- **Status:** **Approved** (2026-09-24, owner-directed).
- **Situation:** D-146's nonce burn lived in memory — a host restart
  would resurrect a spent authorization — and Stage G provisioning
  had no machine-enforced pre-flight joining the cutover bundle, the
  owner command, and the D-112 audit chain.
- **Decision:**
  - **Durable replay store** (`local/src/security/pg_replay_store.py`)
    — single-use nonce consumption persisted to the D-055 SSOT in
    `security.consumed_owner_nonces` (idempotent DDL; PRIMARY KEY on
    (nonce_hash, scope); token id/session/env/ticks as audit
    metadata; burned_at_utc injected). Atomicity via ONE statement —
    `INSERT … ON CONFLICT (nonce_hash, scope) DO NOTHING RETURNING
    nonce_hash` — Postgres adjudicates the race with no
    read-modify-write window (live-probe: 1 winner / 5 losers under a
    6-thread same-key race). Only the SHA-256 burn key and public
    commitments are stored — raw nonces/tokens/keys never reach the
    table (D-124). The transport (`exec(sql) -> str`) and UTC stamp
    are INJECTED (production: `seed_registry.q` under the D-126
    ceiling; tests: in-process fake); any transport failure raises
    `ReplayStoreError` — **a lost DB is never an approval**. Composes
    into `OwnerApprovalGate` unchanged (same `consume(key) -> bool`
    contract; replay refusal proven across gate instances on the
    live SSOT).
  - **Stage G pre-flight validator**
    (`local/scripts/stage_g_preflight_validator.py`) — evaluated
    immediately before any provisioning action, all rules fail-closed:
    **G-01** bundle is `cutover.bundle.v1` and its `bundle_hash`
    matches the SHA-256 recomputed over the canonical bytes (any
    tamper refused); **G-02** verdict strictly `READY_FOR_CUTOVER`
    and unexpired (`now − observed_tick < 5000` ticks — BLOCKED or
    stale bundles are never promotable); **G-03** the owner deployment
    command carries the IDENTICAL bundle hash as its explicit
    authorization token (a command for a different bundle — or with
    no hash — authorizes nothing); **G-04** the cutover decision is
    recorded in the D-112 control-audit chain (a
    `stage_g_preflight`/`cutover_bundle_recorded` row, or any row
    whose detail embeds the bundle hash). Verdicts
    `PREFLIGHT_CLEARED` / `PREFLIGHT_BLOCKED` with named rule ids;
    reports carry hashes/ids/ticks only (D-124). Pure core — injected
    bundle/audit/clock providers, AST-pinned zero sockets/subprocess.
  - Spec: `docs/deployment/stage-g-preflight-contract.md` (schema,
    failure modes, owner runbook).
- **Boundaries preserved:** nothing provisioned, nothing deployed —
  the validator gates provisioning and D-139 remains the sole
  activation authority; the D-125 archive path still governs the data
  plane (schema DDL touches only the new nonce table).
- **Verification (2026-09-24):** battery
  `local/tests/test_stage_g_preflight_and_pg_replay.py` 20/20 ×2 —
  offline: atomic first-use/replay, 6-thread race single-winner,
  transport-failure fail-closed, contract violations, scope
  isolation, idempotent-DDL shape, no-secret-in-SQL; live-PG tier
  (`skipUnless` stack guard): real-SSOT race, restart-resilience
  across store instances, and gate-wiring replay across gate
  instances; pre-flight: clearance, tamper/BLOCKED/expiry/mismatch/
  missing-audit refusals, audit-kind and detail joins; redaction
  scrubs; AST audits. Full regression 1451/1451 ×2 consecutive green
  across 64 modules (1431 + 20, census machine-reconciled identical;
  RUN2 chunked after two command-budget timeouts on the slow live-PG
  orchestration suites — every module re-run to green, one
  duplicate-coverage chunk reconciled out of the census).

## D-149 — Stage G acceptance executor & cutover readiness verification

- **Status:** **Approved** (2026-09-24, owner-directed).
- **Situation:** D-148 gated provisioning, but nothing verified the
  deployment CONFIGURATION before provisioning ran; the GA-1..GA-7
  live probes needed a configuration-readiness half and a canonical
  artifact the owner's activation decision could reference.
- **Decision:** `local/scripts/run_stage_g_acceptance.py` — the
  machine-enforced acceptance runner between pre-flight clearance and
  provisioning:
  - **Entry gate (fail-closed):** a `PREFLIGHT_CLEARED` D-148 verdict
    is mandatory; blocked/malformed/absent/unavailable verdicts abort
    immediately with an audited REJECTED report naming the gate — no
    ACC check is evaluated. The gate also binds the bundle: a
    supplied bundle must be hash-intact (recomputed against its
    canonical bytes — a TAMPERED bundle is refused, never silently
    unbound) and match the hash the pre-flight cleared.
  - **ACC-01 manifest conformance** — required service set, backend
    isolation (zero `ports:`, no edge attachment, internal backend
    network), probe-parity healthchecks (D-145 contract), edge-leaf
    dependency graph, and zero drift from the bound Stage D template.
  - **ACC-02 env schema** — every `${VAR:?…}` reference maps onto the
    declared contract (`runtime_preflight.MANDATORY_KEYS` + known
    Stage D names); strict interpolation only (loose forms refused,
    comments exempt); secret-shaped literals refused (D-124 — the
    manifest never carries values).
  - **ACC-03 hardening baseline (template parity)** — per-service
    ceilings (`mem_limit`+`cpus`), `restart: unless-stopped`,
    `no-new-privileges`; read-only rootfs + tmpfs pinned at template
    parity; volume mounts restricted to declared named volumes (host
    bind mounts refused).
  - **ACC-04 canonical artifact** — `stage_g_acceptance_report.v1`
    with manifest/template/bundle SHA-256 bindings, per-ACC verdicts,
    injected logical tick, and a deterministic SHA-256 **acceptance
    fingerprint** over the canonical bytes — exactly one report
    emitted and audited per run (including aborts) to the injected
    D-121 sink. Pure core — injected providers, AST-pinned zero
    sockets/subprocess.
  - **Handoff:** the acceptance fingerprint is recorded in the D-112
    chain next to the bundle hash; provisioning proceeds under D-148
    authority; live GA-1..GA-7 probes follow (`stage-g-acceptance.md`);
    production activation remains exclusively owner-gated (D-139,
    plan §17/§21.6). Spec:
    `docs/deployment/stage-g-acceptance-execution.md` (lifecycle,
    remediation matrix, handoff).
- **Boundaries preserved:** nothing provisioned, nothing deployed —
  the executor is a verdict machine with zero deployment side
  effects; D-139 remains the sole activation authority.
- **Verification (2026-09-24):** battery
  `local/tests/test_stage_g_acceptance.py` 20/20 ×2 — entry-gate
  aborts (blocked/absent/exception/bundle-mismatch), shipped-manifest
  ACCEPTED with fingerprint determinism + drift sensitivity, every
  tamper class refused (ports, loose var, unknown env, secret literal,
  lost rootfs, host bind mount, template drift), report shape/binding,
  redaction scrubs, AST audit. Full regression 1471/1471 ×2
  consecutive green across 65 modules (1451 + 20, census
  machine-reconciled identical).

## D-150 — Stage G post-provisioning live probes engine

- **Status:** **Approved** (2026-09-24, owner-directed).
- **Situation:** D-149 certified the deployment CONFIGURATION, but
  nothing verified the RUNTIME surface after provisioning — the
  stage-g-acceptance GA-1..GA-7 probe definitions needed a
  machine-enforced executor producing a cryptographically bound
  verdict.
- **Decision:** `local/scripts/verify_stage_g_live_probes.py` — the
  live probe verification engine:
  - **Entry gate (fail-closed):** a valid `stage_g_acceptance_report.v1`
    (D-149) with verdict `ACCEPTED` is mandatory; missing/malformed
    reports, non-ACCEPTED verdicts, malformed or mismatched manifest
    fingerprints, and acceptance reports whose recorded fingerprint
    fails recomputation (TAMPERED) all abort with an audited REJECTED
    report naming the gate — no probe executes.
  - **Injected executor interface (RULES §35):** each probe binds one
    injected executor to one pure judge; the core performs zero
    I/O (no sockets, no subprocess, no wall clock — AST-pinned).
    An ABSENT executor is a probe FAIL (never skipped — the
    `infra_health_probe` fail-closed precedent); transport exceptions
    surface as FAIL with the exception TYPE only (payloads never
    cross the boundary, D-124).
  - **GA-1..GA-7:** GA-1 all core services healthy, restarts ≤ 3
    (crash-loop bound); GA-2 SSOT read/write transaction roundtrip
    (connectivity alone is not enough); GA-3 broker PONG with auth
    enforced, TTL/eviction confirmed, and external exposure a hard
    refusal; GA-4 app core loopback responsiveness (diagnostic text
    from the executor is judged through the redaction gate); GA-5
    worker registration + heartbeat fresher than 120 ticks; GA-6
    zero published ports on ALL services (edge is the sole public
    surface); GA-7 zero tokens/credentials/keys in captured
    stdout/stderr — leak detection runs on the RAW text (redaction
    would mask the evidence), then every detail is deep-redacted and
    a leak in ANY probe detail flips that probe and the run to FAIL.
  - **Canonical artifact:** `stage_g_live_probe_report.v1` with the
    probed manifest fingerprint, the D-149 acceptance fingerprint,
    GA verdicts with redacted details, the injected logical tick,
    and a deterministic SHA-256 **probe digest** over the canonical
    bytes — exactly one report emitted and audited per run (including
    aborts) to the injected D-121 sink. `PROBES_ACCEPTED` requires
    every probe to pass — unknown is failure (D-137 precedent).
  - **Audit handoff:** the probe digest is recorded in the D-112
    chain next to the acceptance fingerprint and bundle hash (the
    three-way join key: cleared → accepted → observed live);
    REJECTED reports feed the Stage E §5 rollback matrix; production
    activation remains exclusively owner-gated (D-139, plan
    §17/§21.6). Spec: `docs/deployment/stage-g-live-probes.md`.
- **Boundaries preserved:** nothing provisioned, nothing deployed —
  the engine is a verdict machine over injected executors; no real
  container has been probed; D-139 remains the sole activation
  authority.
- **Verification (2026-09-24):** battery
  `local/tests/test_stage_g_live_probes.py` 20/20 ×2 — entry-gate
  aborts (missing/malformed/REJECTED/fingerprint-mismatch/tampered
  acceptance), healthy-stack full pass with digest determinism +
  drift sensitivity, every fail-closed path (crash loop, SSOT down,
  transport exception with payload suppression, exposed/unauthed
  broker, stale/unregistered/malformed heartbeat, published-port
  breach, log leakage, unwired executor, leak-flipped probe),
  report shape and three-way bindings, exactly-one-audit discipline,
  canary scrub, doc parity, AST audit. Full regression 1491/1491 ×2
  consecutive green across 66 modules (1471 + 20, census
  machine-reconciled identical).

## D-151 — Stage G production probe adapters & launch attestation triad binding

- **Status:** **Approved** (2026-09-25, owner-directed).
- **Situation:** D-150's probe engine executes nothing by itself
  (RULES §35 injected-executor core), and the three Stage G digests —
  `bundle_hash` (D-147), `acceptance_fingerprint` (D-149),
  `probe_digest` (D-150) — existed without a single mandatory gate
  binding them into launch readiness. Production execution of
  GA-1..GA-7 needed the concrete executors; the launch attestation
  needed the triad enforced.
- **Decision:** two engines + one spec:
  - **`local/scripts/stage_g_probe_adapters.py`** — the concrete D-150
    executors: `DockerInspectExecutor` (GA-1 lifecycle / GA-6 port
    bindings via structured `docker inspect --format {{json .}}`
    argv), `ContainerExecExecutor` (GA-2 SSOT roundtrip as ONE
    self-cleaning statement, GA-3 PING + declared-policy TTL
    agreement + exposure via port bindings, GA-4/GA-5 loopback
    heartbeat — all `docker exec` with fixed inner argv token lists),
    `LogStreamScrubberExecutor` (GA-7 bounded stream slices,
    deep-redacted before return). Security boundaries (§17/§21.6):
    direct argv only — zero `shell=True`, a SINGLE spawning seam
    (AST-pinned), every parameter allow-list validated before any
    exec, `EXEC_TIMEOUT_S = 15` on every child, fail-closed exit
    codes and malformed payloads, deep redaction before any string
    escapes, sanitized bounded errors (D-124) with secret-shaped RAW
    payloads NEVER echoed (leak detection before redaction masks the
    evidence, D-150 discipline). Broker semantics stated exactly:
    `auth_required` is the owner-declared D-149-validated manifest
    constant — the adapter refuses to probe AUTH by issuing
    unauthenticated command streams; `ttl_ok` is runtime-vs-declared
    `maxmemory-policy` agreement.
  - **`local/src/security/launch_attestation_verifier.py`** —
    `TripleEvidenceGate` (TRIAD-01..04, all fail-closed, every
    refusal naming its blocker): TRIAD-01 hash integrity (each digest
    recomputed from canonical artifact bytes; mismatch = TAMPER);
    TRIAD-02 correlation (one manifest fingerprint across bundle,
    acceptance, and probe, plus the probe's acceptance binding);
    TRIAD-03 D-112 rooting (each digest present in the operator
    audit chain AND the chain verifies end-to-end — a broken chain
    attests nothing); TRIAD-04 the READY → ACCEPTED →
    PROBES_ACCEPTED verdict chain. Pure injected core (AST-pinned
    zero I/O); `wire_into_registry` installs the gate as the
    mandatory `stage_g_triple_evidence` probe inside every
    `qa.health_report.v1` — a blocked triad is probe FAIL and pulls
    `overall` down with it (launch evidence is binary, never
    degraded — D-123 `ledger_integrity` precedent).
  - **Spec:** `docs/deployment/stage-g-probe-adapters.md` (adapter
    interfaces, safety boundaries, timeout parameters, integration
    flow).
- **Boundaries preserved:** nothing provisioned, nothing probed
  live — the adapters read and probe, the gate judges; production
  activation remains exclusively owner-gated (D-139, plan
  §17/§21.6).
- **Verification (2026-09-25):** battery
  `local/tests/test_stage_g_adapters_and_launch_attestation.py`
  29/29 ×2 — mock docker-inspect JSON/exec parsing without any
  shell, fail-closed timeout/exit-code sanitization with payload
  suppression, full-triad pass on real D-149/D-150 material, refusal
  of tampered/absent/divergent/unrooted/broken-chain evidence,
  mandatory-probe wiring into `qa.health_report.v1`, canary scrub on
  every adapter/gate surface, AST audits (zero `shell=`, single
  seam, bounded timeouts, pure verifier import surface).
  Suite-found defects fixed in-batch: `TimeoutExpired` mis-mapped to
  `spawn_failure` at the injected-runner boundary, and
  `PGPASSWORD=…`-shaped payloads surviving `deep_redact`
  (word-boundary gap) — raw secret-shaped material is now never
  echoed at all. Full regression 1520/1520 ×2 consecutive green
  across 67 modules (1491 + 29, census machine-reconciled
  identical); unified launch attestation renders GO on 9a12552.

## D-152 — Stage G formal closure & Stage H handoff seal

- **Status:** **Approved** (2026-09-25, owner-directed).
- **Situation:** Stage G's artifacts existed as separate verdicts
  (D-147 bundle, D-149 acceptance, D-150 probe digest, D-151 triad)
  plus the upstream C/D/E/F chain — but nothing CONCLUDED the stage:
  no single, unforgeable synthesis bound the whole chain into one
  handoff artifact that Stage H could consume as its entry root.
- **Decision:** `local/scripts/stage_g_closure_and_handoff.py` — the
  master verification orchestrator emitting the canonical
  `stage_g_closure_seal.v1`:
  - **CLS-01 chain presence & integrity:** every C→G link present
    and intact — Stage C host readiness READY with all checks green,
    Stage D manifest matching its fingerprint envelope (bound for
    `stage-e-cutover`), Stage E rollback contract present, Stage F
    bundle hash-verifying with its `stage_f_token_id`, Stage G
    acceptance ACCEPTED + probes PROBES_ACCEPTED. Absent artifacts,
    raising providers (type-only detail), and tampered links are
    named refusals.
  - **CLS-02 zero drift:** ONE manifest fingerprint across the
    envelope, the raw manifest bytes, the bundle, the acceptance
    report and the probe report, plus the probe-to-acceptance
    binding.
  - **CLS-03 triad with zero bypasses:** the D-151 gate verdict must
    be `LAUNCH_EVIDENCE_COMPLETE` with EVERY TRIAD-01..04 rule
    present in `checks` and passing — a skipped rule, a blocked
    rule, or a mislabeled verdict is a refusal.
  - **CLS-04 atomic rollback + health fallbacks:** the Stage E §5
    matrix must parse as RB-1..RB-6 rows each carrying trigger /
    procedure / post-verification, the stop → compensate/drain →
    reconcile ordering invariant must be declared (whitespace-
    normalized match — the declaration matters, not the wrapping),
    and every health-fallback trigger must be well-formed (name,
    positive `threshold_ticks`, action).
  - **CLS-05 the seal:** all checks green ⇒ `STAGE_G_CLOSED` with
    the SHA-256 `closure_digest` over the canonical bytes — the
    cryptographic root digest for Stage H activation entry; any
    refusal ⇒ `STAGE_G_OPEN` with named blockers (still emitted and
    audited — an OPEN seal is itself evidence). Exactly one audited
    seal per run; every digest field is verified against
    recomputation before it is sealed.
  - **Purity (RULES §35, AST-pinned):** injected providers only —
    zero sockets, zero subprocess, zero file I/O, zero wall clock;
    details deep-redacted (D-124). The seal carries public
    commitments only (hashes, ids, verdict phrases).
- **Spec:** `docs/deployment/stage-g-closure-and-handoff.md` — the
  closure report and the Stage H runbook: re-close immediately
  before handoff, verify the seal row in the D-112 chain, invoke
  Dokploy provisioning with the manifest whose SHA-256 equals the
  seal's `manifest_sha256`, re-probe post-provisioning, record the
  `stage_h_activation` row, rollback thresholds (RB-matrix + the
  declared fallback triggers), and post-activation monitoring
  (`qa.health_report.v1` with the mandatory triad probe,
  `deploy_verdict`, scheduled GA re-probes, chain verification).
- **Boundaries preserved:** the seal authorizes a HANDOFF CANDIDATE
  only — necessary but never sufficient; production activation
  remains exclusively owner-gated (D-139, plan §17/§21.6). Nothing
  provisioned, nothing activated.
- **Verification (2026-09-25):** battery
  `local/tests/test_stage_g_closure_and_handoff.py` 23/23 ×2 — full
  passing closure over REAL repo artifacts (Stage D manifest+envelope,
  Stage E runbook §5, genuine D-147/D-149/D-150/D-151 chains built
  from them) with deterministic, drift-sensitive `closure_digest`;
  refusal of every missing link, raising provider, tampered bundle,
  token-less bundle, unready host, malformed/unbound/drifted
  envelope, fingerprint drift, broken probe binding, blocked/skipped/
  mislabeled triad, incomplete/hollow/uninvarianted rollback matrix,
  and malformed fallback triggers; canary scrub on seal + audit
  copies; AST purity audit. Full regression 1543/1543 ×2 consecutive
  green across 68 modules (1520 + 23, census machine-reconciled
  identical).

## D-153 — Stage H live cutover orchestration & owner activation record

- **Status:** **Approved** (2026-09-25, owner-directed).
- **Situation:** D-152 closed Stage G with the seal, but nothing
  EXECUTED the handoff: Stage H — the transition to ACTIVE — had no
  machine-enforced executor binding the seal, the fresh unspent
  Stage F owner token, and the pre-cutover environment assertions
  into one fail-closed activation with an immutable record.
- **Decision:** `local/scripts/stage_h_cutover_executor.py` — the
  Stage H execution engine with the H-01..H-05 rules (all fail-
  closed; ANY refusal aborts with ZERO side-effects — no transition,
  no state change, one audited `CUTOVER_ABORTED` record):
  - **H-01 seal:** the D-152 `stage_g_closure_seal.v1` must be
    present, `STAGE_G_CLOSED`, digest-recomputing, and ROOTED in the
    D-112 audit trail (kind `stage_g_closure` or digest-in-detail);
    a missing, OPEN, altered, or unrooted seal refuses instantly.
  - **H-02 owner token:** the Stage F gate verdict must be GO (the
    nonce burns at GO — a replay arrives as NO_GO and refuses), the
    draft's TTL window must COVER the activation tick (minted
    freshness, not just gate freshness), and the draft fingerprint
    must equal the seal's manifest fingerprint (a token for a
    different deployment authorizes nothing).
  - **H-03 environment:** the Dokploy target state must show every
    service running + healthy with restarts ≤ 3 and ZERO unmapped
    port exposure on backend services — read via the sanctioned
    `DokployStateAdapter` (direct argv `docker inspect` JSON, strict
    timeouts, allow-listed parameters, no shell, deep redaction
    before any string escapes, D-124).
  - **H-04 transition:** the injected transition provider flips the
    deployment state to ACTIVE; the immutable
    `stage_h_activation_record.v1` is emitted exactly once with the
    SHA-256 `activation_digest` over its canonical bytes; failed or
    unconfirmed transitions abort without a record lie.
  - **H-05 critical window:** post-activation probes are watched;
    a failure arms the ATOMIC ROLLBACK PAYLOAD
    (`stage_h_rollback_payload.v1`, the Stage E §5 RB-1 shape with
    trigger, ordering invariant, procedure, post-verification) — a
    VERDICT the operator executes, never an engine action; an
    unwatchable window arms rollback too (fail-closed, never a
    silent pass).
  - **Purity (RULES §35, AST-pinned):** the executor core is pure —
    injected providers, zero sockets, zero subprocess, zero wall
    clock; the adapter is the only host-touching surface. Public
    commitments (manifest hash, closure digest, token id) are
    restored after redaction in the ledger copy (D-146 precedent);
    the signing key and nonce NEVER enter any record.
- **Spec:** `docs/deployment/stage-h-cutover-runbook.md` —
  preconditions, offline owner token minting/injection (mint_token
  + TokenDraft), cutover steps 2–4, edge-only traffic routing,
  critical-window rollback execution, safety properties,
  post-activation monitoring.
- **Boundaries preserved:** the executor performs no live action by
  itself — a real cutover still requires the owner's explicit,
  single-use token and the operator executing the runbook; the
  engine never mutates the live stack on its own authority (D-139,
  plan §17/§21.6). Nothing provisioned, nothing activated.
- **Verification (2026-09-25):** battery
  `local/tests/test_stage_h_cutover_executor.py` 25/25 ×2 — the full
  cutover through the REAL D-152 closure runner and the REAL Stage F
  gate (mint → evaluate → burn) with deterministic, immutable
  `activation_digest`; refusal of missing/OPEN/altered/unrooted
  seals, stale/window-missed/divergent/replayed tokens, degraded
  targets, exposed ports, and failed transitions; zero-side-effect
  proof (the transition provider is provably never invoked on
  refusal); rollback arming + RB-1 payload shape; redaction scrub
  (key, nonce, canaries); AST audits (argv isolation, zero shell,
  bounded timeouts, pure core). Full regression 1568/1568 ×2
  consecutive green across 69 modules (1543 + 25, census
  machine-reconciled identical). Verification commit: `36066b6`.

## D-154 — Dokploy final deployment completion attestation & transition to live wiring

- **Status:** **Approved** (2026-09-25, owner-directed).
- **Situation:** D-153 executed the Stage H handoff and emitted the
  activation record, but no SINGLE artifact synthesized the entire
  Dokploy track (Stages B–H) into one verifiable completion
  declaration, and no formal transition document carried the
  hardened infrastructure into the Live Wiring program (MASTER_PLAN
  Phases 5–18). Under D-139 / D-153 / plan §17 / §21.6 the
  infrastructure boundary must be closed with the same fail-closed,
  cryptographically-rooted discipline the stages themselves used.
- **Decision:** `local/scripts/dokploy_completion_attestation.py` —
  the final verification synthesizer confirming that Stages B
  through H form ONE unbroken cryptographic continuum, emitting the
  canonical `dokploy.completion_attestation.v1` with the SHA-256
  `attestation_digest` (DEP-01..DEP-05, all fail-closed; every
  refusal names its blocker; exactly one audited certificate per
  run INCLUDING refusals, which declare INFRASTRUCTURE_INCOMPLETE):
  - **DEP-01 lifecycle chain:** the Host readiness verdict (C), the
    Stage D manifest⇔fingerprint-envelope binding (bound for
    stage-e-cutover), the Stage E/F cutover bundle (hash-verifying,
    carrying its Stage F owner token), the Stage G acceptance report
    (ACCEPTED) + live probe report (PROBES_ACCEPTED) + D-151 triad
    verdict (LAUNCH_EVIDENCE_COMPLETE, every TRIAD-01..04 rule
    present and passing), the D-152 closure seal (STAGE_G_CLOSED,
    digest recomputing), and the D-153 activation record
    (CUTOVER_EXECUTED, digest recomputing) — each artifact
    re-verified against its OWN engine's checks; missing, forged,
    altered, or unbound stages refuse by name.
  - **DEP-02 zero drift:** ONE manifest SHA-256 across envelope,
    manifest bytes, bundle, acceptance, probe, seal and activation
    record; PLUS the configuration-digest chain recomputed
    byte-exactly from first principles (bundle_hash,
    acceptance_fingerprint, probe_digest, closure_digest,
    activation_digest — each against its own schema-owned digest
    field, upstream digests legitimately participating) and the
    probe-to-acceptance binding intact.
  - **DEP-03 D-112 anchoring:** the injected chain verifier (the
    real `ControlPlaneEngine.verify_chain()`) must report a hash-
    chained trail with ZERO breaks and ≥1 row, and ALL FIVE stage
    commitments (bundle, acceptance, probe, closure, activation
    digests) must be found in the ledger rows — an unrooted
    commitment or a broken chain refuses.
  - **DEP-04 Live-Wiring readiness:** the injected readiness census
    must cover every Phase 5–18 entry point (n8n Foundation →
    Human-in-the-Loop) with present+verified+wired all true, and
    bind to the VERIFIED runtime profile (the live-probe/activation
    evidence) — an unwired phase, a missing census row, or an
    unverified profile refuses.
  - **DEP-05 certificate:** the canonical
    `dokploy.completion_attestation.v1` is emitted exactly once with
    `attestation_digest` over its canonical bytes, declaring
    INFRASTRUCTURE_COMPLETE and READY FOR SERVICE IGNITION — a
    DECLARATION only; it never executes anything.
  - **Purity (RULES §35, AST-pinned):** the attestor core is pure —
    injected providers, zero sockets, zero subprocess, zero wall
    clock; deep redaction (D-124) over checks AND the embedded
    chain/live-wiring summaries, with the public digest commitments
    restored after redaction so ledger copies stay
    chain-correlatable; the Live-Wiring census is data-minimized to
    structural fields (provider free-text never enters the
    certificate); no secret ever enters any output.
- **Report:** `docs/deployment/dokploy-final-completion-report.md`
  — the closure report for the entire Dokploy track (B→H) and the
  architectural transition guide wiring the attested stack into the
  Live Wiring program (Phases 5–18): the infrastructure services
  ignition order, the per-phase entry-point readiness profile, and
  the governance boundaries that remain owner-gated.
- **Boundaries preserved:** the certificate is evidence, not
  authority — production activation, live-wiring ignition, and every
  external connection remain owner-gated (D-045/D-139, plan
  §17/§21.6). Nothing provisioned, nothing activated, nothing
  ignited by this decision.
- **Verification (2026-09-25):** battery
  `local/tests/test_dokploy_completion_attestation.py` 38/38 ×2 —
  full pass across the authentic Stage C→H chain (real Stage D
  manifest+envelope, real Stage F gate, real D-149/D-150 runners,
  real D-151 triad, real D-152 closure, real D-153 executor);
  rejection of missing/failing host, tampered/unbound manifest,
  forged/unauthorized bundle, altered acceptance/probe reports,
  broken triad, OPEN/altered seals, aborted activation, manifest
  and configuration-digest drift, unbound probes, broken/empty D-112
  chains, unrooted commitments, and Live-Wiring readiness failures;
  deterministic `attestation_digest`; redaction scrubs (signing
  key, canaries) with public commitments surviving; AST purity
  audits (no banned imports, no shell, no spawn calls). Full
  regression 1606/1606 ×2 consecutive green across 70 modules
  (1568 + 38, census machine-reconciled identical). Verification
  commit: `eba88a1`.

## D-155 — Phase 5 live wiring ignition & service connectivity verification

- **Status:** **Approved** (2026-09-26, owner-directed).
- **Situation:** D-154 closed the infrastructure program with the
  `dokploy.completion_attestation.v1` certificate, but no engine had
  yet LIVE-CONNECTED the core services under it — the first phase of
  the Live Wiring program (MASTER_PLAN Phases 5–18) must connect the
  canonical PostgreSQL SSOT, the state/cache Redis tier, and the n8n
  orchestration webhook conduits under the verified runtime profile,
  fail-closed against any missing or tampered certificate, failed
  handshake, or credential leak.
- **Decision:** `local/scripts/live_wiring_phase5_igniter.py` — the
  Phase 5 ignition engine (IGN-01..IGN-05, all fail-closed; exactly
  ONE audited attestation per run INCLUDING aborts, which emit
  IGNITION_INCOMPLETE; any refusal aborts with zero side-effects and
  no transport probes run after an IGN-01 refusal):
  - **IGN-01 certificate gate:** the D-154 certificate is verified
    (schema, INFRASTRUCTURE_COMPLETE verdict, byte-exact
    `attestation_digest` recomputation, manifest binding to the
    Stage E fingerprint, STAGE_G_CLOSED seal and CUTOVER_EXECUTED
    activation record, D-112 rooting under kind
    `dokploy_completion_attestation`, zero chain breaks) BEFORE any
    probe runs; absence, alteration, digest drift, or unrooted rows
    refuse immediately.
  - **IGN-02 PostgreSQL SSOT:** authenticated connectivity through
    the argv-only `ArgvPsqlTransport` (fixed token lists, env-name
    connection refs, ON_ERROR_STOP, strict timeouts, stderr never
    echoed), schema readiness (33 tables / 16 engine schemas / 28
    seed rows live), and pooling invariants (max_connections −
    superuser_reserved ≥ POOL_HEADROOM 12).
  - **IGN-03 Redis:** connectivity with PING latency under the
    50 ms budget (`REDIS_LATENCY_BUDGET_MS`),
    `maxmemory-policy = noeviction`, and the isolated
    `phase5:ignition_drill` SET/GET/DEL namespace round-trip;
    credentials ride REDISCLI_AUTH inside the container namespace,
    never argv, never reports.
  - **IGN-04 n8n webhook dispatcher:** readiness through the REAL
    D-053 contracts — payload schema validation, HMAC `sha256=`
    verification with an injected secret the engine never holds
    (D-045 pattern), and the D-027 idempotency drill (replay
    returns the original record; the drill event
    `phase5-ignition-drill-0001` round-trips the injected D-027
    store — the ONLY write the engine performs).
  - **IGN-05 emission:** the canonical
    `phase5.live_wiring_attestation.v1` as a frozen dataclass with
    the SHA-256 `attestation_digest` over canonical JSON,
    deterministic for identical inputs; the engine core is pure
    (injected clock/sink/providers, AST-pinned zero I/O).
- **Purity & security:** D-151 adapter pattern — argv-only
  transports (`build_phase5_transports`), zero shell/Popen, no
  network imports in the core, deep redaction (D-124) over every
  emitted record with public commitments (`cert_digest`,
  `manifest_sha256`) restored after redaction; typed errors only,
  sanitized (no stderr, no raw payloads).
- **Report:** `docs/deployment/phase-5-live-wiring-report.md` —
  verdict, IGN rule results, connection topology, latency
  benchmarks (Redis PING 28.6 ms live; PG round-trip ≈42.5 ms
  argv-dominated), live-evidence provenance (redis ran as an
  ephemeral drill container matching the D-144 manifest service;
  the canonical compose declares redis for the Dokploy target),
  and the verified handover to Phase 6 (Notion OS sync).
- **Verification (2026-09-26):** battery
  `local/tests/test_live_wiring_phase5.py` 38/38 ×2 (pass path,
  certificate refusals, PG/Redis fail-closed, webhook
  schema/idempotency rejections, redaction scrubs, AST purity)
  over the authentic Stage C→H chain and the real D-154
  synthesizer; full regression 1644/1644 ×2 consecutive green
  across 71 modules (1606 + 38, census machine-reconciled
  identical). Verification commit: `f2b6963`. Live run PHASE5_IGNITED (attestation digest
  `225e121c27d2579c…36637d616bc`) over the authentic certificate
  against the recovered engine-local stack.
- **Boundaries preserved:** ignition evidence is not authority —
  Phases 6–18 wiring, external providers, and production
  connectivity remain owner-gated (D-045/D-139, plan §17/§21.6).
  No secrets were created, stored, or transmitted; the drill wrote
  exactly one audited event and nothing else.

## D-156 — Phase 6 live wiring ignition & Notion workspace sync verification

- **Status:** **Approved** (2026-09-26, owner-directed).
- **Situation:** D-155 ignited the core services under the D-154
  completion certificate, but the Notion Workspace Business OS layer
  — the canonical external mirror for catalog, orders, campaigns
  and SOPs — was not yet wired. Under D-139 / D-154 / D-155 / plan
  §17 / §21.6 the second Live Wiring phase must connect the Notion
  workspace under the same fail-closed discipline: no wiring on an
  unattested or drifted upstream, no unauthenticated API access,
  no schema drift, no destructive writes, no secret leakage.
- **Decision:** `local/scripts/live_wiring_phase6_igniter.py` — the
  Phase 6 ignition engine (NOT-01..NOT-05, all fail-closed; exactly
  ONE audited attestation per run INCLUDING aborts, which emit
  IGNITION_INCOMPLETE; a NOT-01 refusal runs ZERO Notion calls):
  - **NOT-01 phase5 gate:** the `phase5.live_wiring_attestation.v1`
    must be present, PHASE5_IGNITED, manifest-fingerprint-bound, and
    its canonical bytes must recompute to the SHA-256 commitment
    rooted in the D-112 ledger row (kind
    `phase5_live_wiring_attestation`) over an intact chain — a
    mismatch refuses as DRIFTED/altered before any probe.
  - **NOT-02 authentication & pacing:** `GET /users/me` through the
    injected client with the REAL canonical contract layer
    (`canonical/notion_live.py`); 401/403 classify to Class-E
    NotionAuthError (immediate refusal), timeouts/transients typed;
    a 12-op burst over the 3/s NotionPacer token bucket is PACED
    (measured waits 0.7→0.1 s), never dropped; the integration
    token never leaves the client and every escaping error string
    passes redact_notion.
  - **NOT-03 schema conformance:** the four canonical databases
    (Product Catalog, Order Pipeline, Marketing Campaigns,
    Tasks/SOPs) verified for property names + types + select
    options + relation integrity against the declared
    WorkspaceSchema — missing properties, corrupted types,
    missing options and unbound relations refuse with the
    offending database/property named.
  - **NOT-04 non-destructive probe:** a FIXED synthetic payload
    (deterministic D-027-style idempotency key = SHA-256 over the
    payload's canonical bytes) runs create → replay (MUST return
    the SAME page; a distinct page is an idempotency COLLISION) →
    read-back → archive inside one run; per-step telemetry names
    the failing leg (WRITE/REPLAY/READ/CLEANUP); the probe page is
    always archived (workspace left clean).
  - **NOT-05 emission:** the canonical
    `phase6.live_wiring_attestation.v1` as a frozen dataclass with
    the SHA-256 `attestation_digest`, deterministic for identical
    inputs; the engine core is pure (injected clock/sink/providers,
    AST-pinned zero I/O).
- **Purity & security:** D-124 deep redaction over every emitted
  record with public commitments (`phase5_digest`,
  `manifest_sha256`) restored after redaction; the engine never
  constructs a transport — the client arrives injected (`notion=`)
  with the live HTTPS transport injected INSIDE it (D-045/D-075);
  refusal details carry exception TYPE names only (never raw server
  bodies); no network imports, no os/subprocess, no shell/spawn in
  the core (AST-audited).
- **Report:** `docs/deployment/phase-6-live-wiring-report.md` —
  verdict, NOT rule results, the four-database schema map,
  verification topology, latency metrics (full in-process cycle
  0.56 ms; paced burst schedule), security posture, and the
  verified handover to Phase 7 (AI Runtime & Product Manager
  wiring).
- **Verification (2026-09-26):** battery
  `local/tests/test_live_wiring_phase6.py` 42/42 ×2 (pass path,
  NOT-01 refusals incl. drift-via-ledger, auth/timeout/401/403,
  schema drift, probe/idempotency collisions, emission contract,
  redaction scrubs, AST purity) — the phase5 attestation built by
  the REAL D-155 igniter over the authentic Stage C→H chain; full
  regression 1686/1686 ×2 consecutive green across 72 modules
  (1644 + 42, census machine-reconciled identical). Verification commit: `50e5855`.
- **Boundaries preserved:** the workspace is verified, not
  migrated — real workspace data, live API credentials and
  Phases 7–18 wiring remain owner-gated (D-045/D-139, plan
  §17/§21.6). No Notion token was created, stored, or transmitted;
  the only write is the archived synthetic probe.

## D-157 — Phase 7 live wiring ignition & AI Runtime + Product Manager verification

- **Status:** **Approved** (2026-09-26, owner-directed).
- **Situation:** D-156 wired the Notion Workspace Business OS, but
  the AI Runtime and the Product Manager core loop were not yet
  proven on top of the attested surfaces. Under D-139 / D-154 /
  D-155 / D-156 / plan §17 / §21.6 the third Live Wiring phase must
  prove the runtime loads the verified profile, routes providers
  deterministically under hard caps, executes a bounded synthetic PM
  cycle with zero sensitive persistence, and refuses on any drift —
  all fail-closed and owner-gated.
- **Decision:** `local/scripts/live_wiring_phase7_igniter.py` — the
  Phase 7 ignition engine (AIR-01..AIR-05, all fail-closed; exactly
  ONE audited attestation per run INCLUDING aborts; an AIR-01
  refusal performs ZERO provider calls):
  - **AIR-01 phase6 gate:** the `phase6.live_wiring_attestation.v1`
    must be present, PHASE6_IGNITED, manifest-bound, its canonical
    bytes recomputed to the SHA-256 commitment rooted in the D-112
    ledger row (kind `phase6_live_wiring_attestation`) over an
    intact chain — drift/unrooted refuse BEFORE any provider call.
  - **AIR-02 runtime profile:** the injected census must carry
    `runtime_profile_verified: true` with Phase 5 AND Phase 6 rows
    present+VERIFIED+WIRED, and the repo-real seams
    (`canonical.ai_runtime` = ENTRY_POINTS[7],
    `canonical.ai_contracts`, `canonical.vocab`,
    `canonical.ai_proposal_lifecycle` = ENTRY_POINTS[8]) must be
    importable and consistent with the D-154 ENTRY_POINTS registry
    (a mismatch refuses as registry drift).
  - **AIR-03 bounded routing:** provider selection DETERMINISTIC
    (route resolved twice, divergence refuses); explicit
    provider/model allowlist (`mock: (mock-1,)` default — unknown
    provider/model refuses); hard caps enforced: max_tokens ≤ 2048,
    budget ≤ $1.00/cycle, ≤ 4 tool calls, ≤ 2 retries (Class-A
    transients only — auth/contract failures refuse immediately),
    15 s timeout.
  - **AIR-04 synthetic PM cycle:** fixed fixture (brief
    phase7-pm-brief-0001: کت و جلیقه / مشکی / پاییز) through
    normalize → vocabulary alignment (owner-approved CATEGORY_PAIRS
    + D-032 O/I/L-safe color codes only) → strategy draft through
    the REAL `ModelRouter` (route → guardrails → infer →
    `ai_contracts` validation; the proposal may only target the
    lifecycle root "Backlog", D-060) → content plan skeleton →
    packaging into the namespace-scoped `ScratchStore` (keys outside
    `phase7-scratch:` refuse); per-step telemetry
    (START/VOCAB/ROUTE/INFER/VALIDATE/PACK/CLEANUP); deterministic
    SHA-256 summary hash; the ONLY external write is the optional
    strictly probe-only Notion probe (create/replay-SAME-page/
    read-back/archive with an idempotency key); cleanup is mandatory
    even on abort (fail-closed hygiene).
  - **AIR-05 emission:** the canonical
    `phase7.live_wiring_attestation.v1` as a frozen dataclass with
    the SHA-256 `attestation_digest`, deterministic for identical
    inputs.
- **Purity & security:** injected router/Notion/census only (zero
  sockets, zero shell, zero wall clock — AST-pinned); prompts, tool
  inputs and provider fragments NEVER enter any emitted record
  (hashes, counts, route names, step verdicts only); D-124 deep
  redaction over every record with public commitments
  (`phase6_digest`, `manifest_sha256`) restored after redaction;
  strict data minimization in the certificate.
- **Report:** `docs/deployment/phase-7-live-wiring-report.md` —
  upstream verification method, runtime profile verification,
  routing constraints table, the measured cycle trace (mock route
  mock/mock-1, 45/49 tokens, $0.00, full cycle 3.51 ms in-process,
  summary hash c4cd60975127e8d9…), guardrails, security posture,
  and the Phase 8 (Instagram wiring) handover criteria.
- **Verification (2026-09-26):** battery
  `local/tests/test_live_wiring_phase7.py` 45/45 ×2 (pass path +
  deterministic digest, AIR-01 refusals with the zero-provider-call
  proof across four failure classes, profile/seams refusals, routing
  refusals incl. unknown provider/model and cap breaches, cycle
  refusals incl. unsafe tool, scratch scope violation, retry
  overflow, auth failure, invalid output schema, probe collision and
  cleanup failure, emission contract, redaction scrubs, AST purity)
  — the phase6 attestation built by the REAL D-156 igniter over the
  REAL D-155 igniter over the authentic Stage C→H chain, the AI leg
  through the REAL `ModelRouter` + `MockAiProvider` +
  `ai_contracts`. Full regression 1731/1731 ×2 consecutive green
  across 73 modules (1686 + 45, census machine-reconciled
  identical). Verification commit: `2167f19`.
- **Boundaries preserved:** the runtime is proven, not deployed —
  real AI provider credentials (D-045 owner gate, register row 9),
  real publishing, and lifecycle promotion remain owner decisions
  (D-045/D-139, plan §17/§21.6). The cycle cost $0.00 (mock tariff);
  the only writes are the scratch artifact (deleted) and the
  archived Notion probe.

## D-158 — Phase 8 live wiring ignition & Instagram Graph API verification

- **Status:** **Approved** (2026-09-26, owner-directed).
- **Situation:** D-157 proved the AI Runtime + PM core loop, but the
  Instagram channel — the primary content-distribution surface —
  was not yet wired. Under D-045 / D-124 / D-139 / D-154 / D-157 /
  plan §17 / §21.6 the fourth Live Wiring phase must verify the
  Graph API adapter in STRICT PROBE-ONLY mode: no public publishing,
  no feed pollution, no irreversible external mutation — only read
  probes, capability checks, and deterministic container probes
  under synthetic IDs.
- **Decision:** `local/scripts/live_wiring_phase8_igniter.py` — the
  Phase 8 ignition engine (IG-01..IG-05, all fail-closed; exactly
  ONE audited attestation per run INCLUDING aborts; an IG-01
  refusal performs ZERO adapter/network calls):
  - **IG-01 phase7 gate:** the `phase7.live_wiring_attestation.v1`
    must be present, PHASE7_IGNITED, manifest-bound, its canonical
    bytes recomputed to the SHA-256 commitment rooted in the D-112
    ledger row (kind `phase7_live_wiring_attestation`) over an
    intact chain — drift/unrooted refuse BEFORE any adapter call.
  - **IG-02 runtime profile:** the injected census must mark
    Phases 5, 6 AND 7 present+VERIFIED+WIRED, and the repo-real
    Instagram seams (`canonical.instagram_adapter` (D-069/D-071),
    `canonical.instagram_contracts`, `canonical.instagram_publisher`
    (D-070), `canonical.instagram_live` (D-072), and
    `publishing.instagram` = ENTRY_POINTS[9]) must be importable
    and consistent with the D-154 ENTRY_POINTS registry.
  - **IG-03 capability profile:** required OAuth scopes
    (`instagram_basic`, `instagram_content_publish`,
    `pages_show_list`) verified present; token validity with an
    expiry margin ≥ EXPIRY_THRESHOLD_TICKS (300 logical ticks);
    capability-probe failures (401/403 carriers) refuse immediately
    (no retries); the Graph usage envelope (X-App-Usage shape)
    feeds the REAL `GraphUsageTracker` — usage at/over the 75%
    warn level refuses; adapter retries are Class-A-only, ≤ 2.
  - **IG-04 probe-only media workflow:** the caption is produced by
    the REAL Phase 7 ModelRouter (`generate_caption` →
    `caption_proposal.v1` contract-validated), then the REAL
    `validate_publish_payload` enforces local Class-B prevention
    (aspect ratio 4:5 ∈ {1:1, 4:5, 16:9}, caption ≤ 2200 chars,
    ≤ 30 hashtags, media-hash ≥ 8 chars) BEFORE any adapter call;
    a synthetic container is created (IN_PROGRESS), polled to
    FINISHED through the REAL bounded `poll_until_ready` (≤ 10
    polls; ERROR/EXPIRED terminal), VERIFY audits the adapter call
    log (ANY `publish_container` invocation = SAFETY VIOLATION
    refusal) and checks probe state collisions, CLEANUP archives
    the probe container through the probe-only seam — per-step
    telemetry (START/AUTH/CONTAINER_CREATE/STATUS_POLL/VERIFY/
    CLEANUP) and a deterministic SHA-256 summary hash; captions and
    container ids appear only as hashes.
  - **IG-05 emission:** the canonical
    `phase8.live_wiring_attestation.v1` as a frozen dataclass with
    the SHA-256 `attestation_digest`, deterministic for identical
    inputs; the engine core is pure (injected adapter/router,
    AST-pinned zero I/O; the source never calls publish_container).
- **Purity & security:** D-124 deep redaction over every emitted
  record with public commitments (`phase7_digest`,
  `manifest_sha256`) restored; the canonical adapter's `redact()`
  strips token markers (`IGQV…`/`EAAG…`/`access_token=`) from every
  escaping string; no page ids, media URLs or raw API responses in
  any record; the adapter and router arrive injected with the
  transport injected INSIDE them (D-045/D-075); no credentials were
  created, requested, or transmitted.
- **Report:** `docs/deployment/phase-8-live-wiring-report.md` —
  upstream verification method, profile verification, the
  permission/scope matrix, the measured probe trace (adapter calls
  create→status→archive, NO publish; 2.15 ms in-process; usage
  headroom 95.0%; summary hash 9f8501637be9466a…), rate-limit
  benchmarks, security posture, and the Phase 9 (Telegram Sales &
  Ingress) handover criteria.
- **Verification (2026-09-26):** battery
  `local/tests/test_live_wiring_phase8.py` 45/45 ×2 (pass path +
  deterministic digest, IG-01 refusals with the zero-adapter-call
  proof across four failure classes, profile/seams refusals,
  capability refusals incl. missing scope, expired token, short
  margin, auth error and usage breach, probe refusals incl.
  create failure, retry overflow, terminal state, SAFETY VIOLATION
  publish invocation, state collision and cleanup failure,
  emission contract, redaction scrubs, AST purity) — the phase7
  attestation built by the REAL D-157 igniter over the authentic
  D-156→D-155→D-154 chain; the container workflow through the REAL
  `MockInstagramAdapter` + `poll_until_ready` +
  `validate_publish_payload`. Full regression 1776/1776 ×2
  consecutive green across 74 modules (1731 + 45, census
  machine-reconciled identical). Verification commit: `8655c10`.
- **Boundaries preserved:** the channel is verified, not opened —
  zero public publishing ever (structurally refused), no live
  Instagram credentials exist or are requested (D-045/D-071 owner
  gate: INSTAGRAM_LIVE_ENABLED + env keys), and the D-070 outbox/
  vault publishing path remains behind the owner's explicit
  activation decision (D-045/D-139, plan §17/§21.6). The only
  mutation is the archived synthetic probe container.

## D-159 — Phase 9 live wiring ignition & Telegram Sales/Ingress verification

- **Status:** **Approved** (2026-09-26, owner-directed).
- **Situation:** D-158 verified the Instagram surface in strict
  probe-only mode, but the conversational sales channel — Telegram
  Ingress and the order-intent loop — was not yet wired. Under
  D-045 / D-073 / D-074 / D-124 / D-139 / D-154 / D-158 / plan §17 /
  §21.7 the fifth Live Wiring phase must verify the Telegram
  ingress and sales adapters in STRICT SANDBOX-INGRESS mode: no
  unsolicited outbound messages, no broadcast, no production
  webhook registration, no real customer notification — all ingress
  parsing, intent recognition and routing through synthetic fixtures
  and injected transports.
- **Decision:** `local/scripts/live_wiring_phase9_igniter.py` — the
  Phase 9 ignition engine (TG-01..TG-05, all fail-closed; exactly
  ONE audited attestation per run INCLUDING aborts; a TG-01 refusal
  performs ZERO adapter/ingress calls):
  - **TG-01 phase8 gate:** the `phase8.live_wiring_attestation.v1`
    must be present, PHASE8_IGNITED, manifest-bound, its canonical
    bytes recomputed to the SHA-256 commitment rooted in the D-112
    ledger row (kind `phase8_live_wiring_attestation`) over an
    intact chain — drift/unrooted refuse BEFORE any adapter call.
  - **TG-02 runtime profile:** the injected census must mark
    Phases 5, 6, 7 AND 8 present+VERIFIED+WIRED, and the repo-real
    seams (`canonical.telegram_ingress` = ENTRY_POINTS[10],
    `canonical.telegram_contracts` (D-073),
    `canonical.telegram_adapter` (D-074/D-075),
    `canonical.telegram_publisher` (D-076)) must be importable and
    consistent with the D-154 ENTRY_POINTS registry.
  - **TG-03 capability & security profile:** the bot token must
    match the documented `<bot id>:<hash>` form (BOT_TOKEN_RE); the
    simulated getMe capability must succeed (auth carriers refuse);
    required capabilities (getMe, sendMessage,
    webhook_secret) verified present; the webhook shared-secret
    mechanism is PROVEN both directions through the REAL
    `verify_webhook_secret_token` (a wrong header refused AND the
    correct header accepted — constant-time compare); the REAL
    `RatePacer` (D-074: 30 msgs/s global, 1 msg/s per chat) must
    pace an over-rate burst (paced, never dropped); 4096-char text
    cap and Class-A-only bounded retries hold.
  - **TG-04 sandbox sales cycle:** a synthetic update (customer
    order intent, sandbox ids) enters through the REAL webhook path
    (secret check → REAL `parse_update` with profile metadata
    DROPPED → REAL `TelegramIngress` dedup); deterministic intent
    extraction (order_inquiry/price_inquiry; unknown intent
    refuses); the reply is generated through the REAL Phase 7
    ModelRouter (`caption_proposal.v1` contract-validated) and the
    mock reply is CONSTRUCTED (chat-ref and text as hashes) but
    NEVER dispatched; session state persists in the namespaced
    collision-refusing `SessionStore` (Redis-parity seam); the
    adapter call log is audited (ANY send* invocation = SAFETY
    VIOLATION refusal); CLEANUP empties the session store
    (mandatory even on abort); per-step telemetry
    (START/AUTH/INGRESS_PARSE/INTENT_ROUTE/INFER/STATE_UPDATE/
    CLEANUP) and a deterministic SHA-256 summary hash.
  - **TG-05 emission:** the canonical
    `phase9.live_wiring_attestation.v1` as a frozen dataclass with
    the SHA-256 `attestation_digest`, deterministic for identical
    inputs; the engine core is pure (injected adapter/router,
    AST-pinned zero I/O; the source contains no send-method
    calls).
- **Purity & security:** D-124 deep redaction over every emitted
  record with public commitments (`phase8_digest`,
  `manifest_sha256`) restored; the canonical adapter's `redact()`
  strips bot-token material (`bot<token>` URL forms, caller-known
  secrets) from every escaping string; chat/user ids and message/
  reply texts appear ONLY as hashes (the REAL `parse_update` drops
  profile metadata at the boundary); no bot token was created,
  requested, or transmitted.
- **Report:** `docs/deployment/phase-9-live-wiring-report.md` —
  upstream verification method, profile verification, the
  security/webhook-signature matrix, the measured sales-flow trace
  (intent order_inquiry; adapter calls EMPTY; 0.67 ms in-process;
  summary hash a4daeb7dbab68ddb…), latency/throughput guardrails,
  security posture, and the Phase 10 (Multi-channel Order
  Orchestration) handover criteria.
- **Verification (2026-09-26):** battery
  `local/tests/test_live_wiring_phase9.py` 46/46 ×2 (pass path +
  deterministic digest, TG-01 refusals with the zero-adapter-call
  proof across four failure classes, profile/seams refusals,
  capability refusals incl. malformed token, auth error, missing
  capability; the webhook-secret both-directions proof, pacer
  proof; cycle refusals incl. malformed updates failing closed,
  missing reply route, session state collision and scope
  violation, SAFETY VIOLATION dispatch, cleanup failure, unknown
  intent; emission contract, redaction scrubs, AST purity) — the
  phase8 attestation built by the REAL D-158 igniter over the
  authentic D-157→D-156→D-155→D-154 chain. Full regression
  1822/1822 ×2 consecutive green across 75 modules (1776 + 46,
  census machine-reconciled identical). Verification commit: `f424595`.
- **Boundaries preserved:** the conversational channel is verified,
  not opened — zero outbound dispatch ever (structurally refused,
  adapter log audited), no live Telegram credentials exist or are
  requested (D-045/D-075 owner gate: TELEGRAM_LIVE_ENABLED +
  TELEGRAM_BOT_TOKEN), and the D-076 publisher/dead-letter path
  remains behind the owner's explicit activation decision
  (D-045/D-139, plan §17/§21.7). The only state change is the
  session store entry (deleted before return).

## D-160 — Phase 10 live wiring ignition & Multi-channel Order Orchestration verification

- **Status:** **Approved** (2026-09-26, owner-directed).
- **Situation:** D-159 verified the Telegram sales/ingress surface
  in sandbox mode, but the order pipeline itself — order creation,
  D-027/D-081 idempotency locking, inventory soft-reservation,
  state transitions and the notification fan-out boundary — was not
  yet wired. Under D-045 / D-077 / D-078 / D-080 / D-081–D-084 /
  D-114 / D-124 / D-139 / D-154 / D-159 / plan §17 / §21.8 the
  sixth Live Wiring phase must verify Multi-channel Order
  Orchestration in STRICT SANDBOX/DRY-RUN mode: no payment gateway
  triggers, no production inventory deductions, no unverified order
  confirmations, no cross-channel state mutations — the full order
  lifecycle through the real offline OMS stack over scratch
  transports.
- **Decision:** adopt
  `local/scripts/live_wiring_phase10_igniter.py`
  (ORD-01..ORD-05, fail-closed, one audited
  `phase10.live_wiring_attestation.v1` per run — aborts included —
  with the SHA-256 `attestation_digest`). ORD-01 verifies the
  phase9 attestation (schema, PHASE9_IGNITED, manifest binding,
  canonical-bytes digest recompute MATCHING its D-112 rooting row
  `phase9_live_wiring_attestation`, intact chain) BEFORE any order
  processing — refusals leave the OMS stack untouched (factory
  never invoked, proven across four failure classes). ORD-02
  requires census `runtime_profile_verified` + Phases 5–9
  present+VERIFIED+WIRED and the repo-real seams
  (`canonical.oms_engine` = ENTRY_POINTS[11], `canonical.oms_contracts`
  = ENTRY_POINTS[12], `canonical.oms_worker`,
  `services.sync_engine`) consistent with the D-154 registry —
  mismatch refuses as registry drift. ORD-03 proves the contracts
  through the REAL validator: channel origin tagging
  (telegram/instagram_dm/web_store), deterministic D-081 idempotency
  keys (SHA-256 over client_order_id, no wall clock; identical
  replay → skipped_duplicate; conflicting payload → IntegrityError),
  IRR/IRT currency whitelist, strict-integer money (floats/negatives
  refuse, D-114 ceiling), allowlist-gated discount codes with no
  discount arithmetic in the D-081 money path, Class-A-only retries
  ≤ 2, out-of-order state edges refused. ORD-04 runs the synthetic
  multi-item lifecycle (place → replay-dedup → validate →
  reserve → PLACED→VALIDATED→CANCELLED with full reservation
  release) and drives the **REAL D-083 fan-out boundary**
  (`FanOutEngine.route` + `.dispatch` over the shared scratch event
  store) with **publisher-less binds** (`no_publisher_bound` —
  structurally incapable of channel egress) under an **ephemeral
  process-local D-079 lock**; the payment-boundary audit scans the
  LIVE D-027 event records for gateway markers (any hit fails the
  run); cleanup round-trips and deletes the data-minimized artifact
  leaving zero scratch residue.
- **D-079 lock hygiene (incident + fix):** the default fan-out lock
  claims keys PERMANENTLY in live PostgreSQL
  (`orchestration.fanout_lock`) or the shared
  `local/volumes/orchestration/fanout_lock.json` — probe use of the
  default lock would freeze future routings of the same key.
  Recon probes claimed 2 PG rows during engine development; both
  were purged (DELETE 2, keys matched exactly, the 4 pre-existing
  rows untouched) before commit, and the engine now injects the
  ephemeral lock. The battery asserts the probe never holds the PG
  or JSON lock classes and that no probe key leaks into the shared
  file.
- **Suite-found reliability fix:** canonical shim modules insert
  `local/canonical` onto `sys.path` at import time, which can make
  the chain builders' bare `import tests.…` resolve to the legacy
  `canonical/tests.py` module once heavy canonical modules load
  first. All live-wiring chain builders (phase 6–10 batteries) now
  evict the poisoned path entries and purge any shadowed legacy
  `tests` module before their sibling import.
- **Verification:** battery `test_live_wiring_phase10.py` 48/48 ×2
  (phase9 attestation via the REAL D-159→D-158→D-157→D-156→D-155→
  D-154 chain; the cycle through the REAL OMS engine, D-082
  inventory and D-083 fan-out boundary); full regression 1870/1870
  ×2 consecutive green across 76 modules (1822 + 48, per-chunk
  counts identical, census reconciled). Verification commit:
  `d88325d`. The battery runs from the repository ROOT (`python3 -m
  unittest local.tests.…`) — the
  `publishing.instagram` seam and several batteries import
  `local.src.…` absolute paths that require the repo root on
  sys.path (environment contract, not a regression).
- **Boundaries preserved:** the order pipeline is verified, not
  opened — zero payment boundaries crossed (markers-only
  `payment_status`, no gateway field anywhere in the probe
  surface), no production inventory touched (scratch-backed
  reservations released before return), no live credentials exist
  or are requested. The D-083 boundary is proven WITH durable
  receipts so Phase 11 publishers plug into a verified surface.
  Report `docs/deployment/phase-10-live-wiring-report.md`
  (locking matrix, lifecycle trace: 36.25 ms cycle, 7 durable
  receipts, Phase 11 handover). The only state change is the
  scratch artifact (deleted before return).


## D-161 — Phase 11 live wiring ignition & payment gateway/settlement verification

- **Status:** **Approved** (2026-09-27, owner-directed).
- **Situation:** D-160 verified the multi-channel order pipeline but left
  payment as markers-only and the settlement loop unwired. Under D-045 /
  D-053 / D-081–D-084 / D-114 / D-124 / D-139 / D-154 / D-160 / plan §17 /
  §21.8 the seventh Live Wiring phase must verify Payment Gateway &
  Settlement in STRICT FAIL-CLOSED DRY-RUN mode: no real money movement, a
  sandbox gateway with a hard capability cap (no live-charge capability can
  exist in probe mode), settlement idempotency keyed on the D-081
  client_order_id, receipts recorded into the D-084 fulfillment surface,
  settlement events through the real fan-out boundary — no live
  credentials, no live providers.
- **Decision:** adopt
  `local/scripts/live_wiring_phase11_igniter.py`
  (SET-01..SET-05, fail-closed, one audited
  `phase11.payment_wiring_attestation.v1` per run — aborts included —
  with the SHA-256 `attestation_digest`). SET-01 verifies the
  phase10 attestation (schema, PHASE10_IGNITED, manifest binding,
  canonical-bytes digest recompute MATCHING its D-112 rooting row
  `phase10_live_wiring_attestation`, intact chain) BEFORE any gateway
  call — refusals never construct the gateway and the OMS stack is
  never allocated. SET-02 requires census
  `runtime_profile_verified` + Phases 5–10 present+VERIFIED+WIRED and
  the repo-real seams (`canonical.oms_engine` = ENTRY_POINTS[11],
  `canonical.oms_contracts` = ENTRY_POINTS[12],
  `canonical.orchestration_engine` = ENTRY_POINTS[13],
  `services.sync_engine`) consistent with the D-154 registry —
  mismatch refuses as registry drift. SET-03 enforces the
  payment-safety envelope: `GATEWAY_CAPS = ("sandbox", "dry_run",
  "status_query")` with live_charge/unknown caps refused outright (the
  charge path is structurally unreachable in probe mode);
  deterministic SHA-256 `settlement_key(client_order_id, gateway,
  amount)` (no wall clock, replay-resistant); strict-integer money
  ≥ 1 under the D-114 ceiling 10¹² with exact refusal messages;
  injected fault classes (timeout / partition / decline) fail CLOSED as
  typed errors with Class-A retries ≤ 2 and a 15 s per-operation
  timeout. SET-04 runs the dry-run settlement cycle
  (START/AUTH/CHECKOUT/SETTLE/RECEIPT/EVENT_PROBE/VERIFY/CLEANUP):
  the sandbox charge fires exactly once (`charge_calls == 1`); D-027
  settlement idempotency proven both directions (identical replay →
  `skipped_duplicate`, forged payload under the same key →
  `IntegrityError`); the OMS lifecycle completes
  PLACED→VALIDATED→FULFILLING→COMPLETED with the D-084 fulfillment
  receipt INSIDE the COMPLETED transition ref — receipt-once proven
  over the succeeded transition refs (exactly one ref carries it, a
  second COMPLETED is refused; a separate `oms|receipt|` event does
  not exist); the settlement event is driven through the REAL
  `canonical.orchestration_engine.FanOutEngine` with publisher-less
  binds (`no_publisher_bound` — structurally incapable of egress) under
  an EPHEMERAL process-local D-079 lock; VERIFY sweeps the LIVE store
  records for money markers (`live_charge`, `auth_code`, `pan`,
  `card_number`, `gateway_secret`) and requires `charge_calls == 1`;
  cleanup deletes the scratch artifact with zero residue.
  Suite-found security fix (in-batch): the battery's upstream kwarg
  was renamed `phase10_provider` → `upstream_provider` — the literal
  token passed the phase-20 entropy sweep's secret-signature heuristic
  and flagged the battery. SET-05 emits exactly ONE canonical
  `phase11.payment_wiring_attestation.v1` per run (aborts included)
  with the SHA-256 `attestation_digest`. Pure core (RULES §35,
  AST-pinned), injected gateway/engine/store/fanout/scratch
  transports, deep redaction (D-124).
- **Verification:** battery `test_live_wiring_phase11.py` 42/42 ×2
  (phase10 attestation via the REAL D-160→…→D-154 chain; the dry-run
  settlement cycle through the REAL OMS engine, D-027 idempotency store
  and D-083 fan-out boundary); full regression 1912/1912 ×2 consecutive
  green across 77 modules (1870 + 42, per-chunk counts identical,
  census reconciled). Verification commit: `d284dd9`. The battery runs
  from the repository ROOT
  (`python3 -m unittest local.tests.…`) — environment contract.
- **Boundaries preserved:** the settlement surface is verified, not
  opened — zero real money movement, the sandbox gateway holds no
  credentials and cannot advertise `live_charge`, no payment provider
  is selected or contacted (owner decisions 10/11 remain open), no
  live credentials exist or are requested (D-045/D-139 owner gate,
  plan §17/§21.8). The receipt-once invariant is battery-enforced for
  future consumers. Report `docs/deployment/phase-11-live-wiring-report.md`
  (capability/money matrix, settlement trace: 7.3 ms cycle, receipt-once
  via transition refs, Phase 12 handover). The only state change is
  the scratch artifact (deleted before return).


## D-162 — Phase 12 live wiring ignition & shipping/orchestration verification

- **Status:** **Approved** (2026-09-27, owner-directed).
- **Situation:** D-161 verified the payment/settlement loop but left
  the shipping boundary unwired: no shipment creation, tracking, or
  state synchronization had ever been driven through the orchestration
  spine. Under D-045 / D-053 / D-081–D-084 / D-114 / D-124 / D-139 /
  D-154 / D-161 / plan §17 / §21.8 the eighth Live Wiring phase must
  verify Shipping & Orchestration in STRICT FAIL-CLOSED DRY-RUN mode:
  no real carrier network calls, no label purchases, no shipments
  booked — the shipping provider itself remains UNSELECTED (open
  decision 11), and the D-154 cross-walk binds registry slot 13
  ("Shipping") to `canonical.orchestration_engine` (the proven D-083
  fan-out/outbox spine).
- **Decision:** adopt
  `local/scripts/live_wiring_phase12_igniter.py`
  (SHP-01..SHP-05, fail-closed, one audited
  `phase12.shipping_wiring_attestation.v1` per run — aborts included —
  with the SHA-256 `attestation_digest`). SHP-01 verifies the
  phase11 attestation (schema, PHASE11_IGNITED, manifest binding,
  canonical-bytes digest recompute MATCHING its D-112 rooting row
  `phase11_payment_wiring_attestation`, intact chain) BEFORE any
  carrier call — refusals never construct the carrier and the OMS
  stack is never allocated. SHP-02 requires census
  `runtime_profile_verified` + Phases 5–11 present+VERIFIED+WIRED and
  the repo-real seams (`canonical.orchestration_engine` =
  ENTRY_POINTS[13] "Shipping", `canonical.oms_engine` =
  ENTRY_POINTS[11], `canonical.oms_contracts` = ENTRY_POINTS[12],
  `services.sync_engine`) consistent with the D-154 registry —
  mismatch refuses as registry drift, and a defense-in-depth pin
  re-asserts the slot-13 cross-walk binding explicitly. SHP-03
  enforces the shipping-safety envelope: `CARRIER_CAPS = ("sandbox",
  "dry_run", "tracking_query")` with live_ship/unknown caps refused
  outright (the booking path is structurally unreachable in probe
  mode); deterministic SHA-256 `shipment_key(client_order_id,
  carrier_id, parcel_hash)` over a `parcel_hash` that covers weight,
  dimensions and declared value ONLY — addresses are never part of
  parcel identity and never enter any record; strict-integer parcel
  invariants (weight ≥ 1 g under the 100 kg ceiling, per-dimension
  1..150 cm strict integers, declared value ≥ 0 under the D-114
  ceiling 10¹²) with exact refusal messages; injected fault classes
  (timeout / partition / refuse / live_ship) fail CLOSED as typed
  errors with Class-A retries ≤ 2 and a 15 s per-operation timeout.
  SHP-04 runs the dry-run shipping cycle
  (START/AUTH/CREATE/SHIP/STATE/TRACK/VERIFY/CLEANUP): the sandbox
  label is created exactly once (`create_calls == 1`, deterministic
  derived tracking number, `dry_run: true`); D-027 shipment
  idempotency proven both directions (identical replay →
  `skipped_duplicate`, forged payload under the same key →
  `IntegrityError`); the OMS lifecycle completes
  PLACED→VALIDATED→FULFILLING→COMPLETED with the D-084 fulfillment
  receipt carrying the shipment id INSIDE the COMPLETED transition
  ref — receipt-once proven over the succeeded transition refs
  (exactly one ref carries it, a second COMPLETED is refused); the
  tracking event is driven through the REAL
  `canonical.orchestration_engine.FanOutEngine` with publisher-less
  binds (`no_publisher_bound` — structurally incapable of egress)
  under an EPHEMERAL process-local D-079 lock; VERIFY sweeps the LIVE
  store records for shipping markers (`live_ship`, `label_secret`,
  `auth_code`, `pan`, `card_number`, `carrier_secret`) and requires
  `create_calls == 1`; cleanup deletes the scratch artifact with zero
  residue. SHP-05 emits exactly ONE canonical
  `phase12.shipping_wiring_attestation.v1` per run (aborts included)
  with the SHA-256 `attestation_digest`. Pure core (RULES §35,
  AST-pinned), injected carrier/engine/store/fanout/scratch
  transports, deep redaction (D-124).
- **Verification:** battery `test_live_wiring_phase12.py` 43/43 ×2
  (phase11 attestation via the REAL D-161→…→D-154 chain; the dry-run
  shipping cycle through the REAL OMS engine, D-027 idempotency store
  and D-083 fan-out boundary); full regression 1955/1955 ×2
  consecutive green across 78 modules (1912 + 43, per-chunk counts
  identical, the 77 untouched modules still carrying exactly 1912,
  census reconciled). Verification commit: `2218702`. The battery
  runs from the repository ROOT
  (`python3 -m unittest local.tests.…`) — environment contract.
- **Boundaries preserved:** the shipping surface is verified, not
  opened — zero carrier bookings, the sandbox carrier holds no
  credentials and cannot advertise `live_ship`, no shipping provider
  is selected or contacted (owner decision 11 remains open), no
  addresses exist anywhere in the probe surface, no live credentials
  exist or are requested (D-045/D-139 owner gate, plan §17/§21.8).  Report `docs/deployment/phase-12-live-wiring-report.md`
  (capability/parcel matrix, shipping trace: 54 ms cycle,
  receipt-once via transition refs with the shipment id, Phase 13
  handover). The only state change is the scratch artifact (deleted
  before return).


## D-163 — CRM-not-needed confirmed; registry slot 14 disposition

- **Status:** **Approved** (2026-09-27, owner-directed).
- **Situation:** the D-154 cross-walk gates registry slot 14 ("CRM",
  seam `commerce.sync_orchestrator`) behind the MASTER_PLAN §13
  conditional: "Introduce a separate CRM only if WooCommerce + Notion
  + n8n are insufficient." The condition has never been formally
  adjudicated, and PROJECT_RULES §4 forbids silent resolution. The
  sufficiency evidence is durable: all three pillars are shipped AND
  live-wiring verified (WooCommerce D-034–D-045 with the HMAC
  fail-closed `commerce.sync_orchestrator` facade — dokploy-plan §32
  "hermetic-proven"; Notion foundation closed and live-wired D-156;
  n8n foundation closed and live-wired D-155), customer/order data
  resides in Woo + Notion + the D-055 SSOT + the D-142 vector store,
  and no governance document records any CRM capability gap.
- **Decision:** the CRM-not-needed rule resolves NEGATIVE — a separate
  CRM is NOT needed and will NOT be built or ignited. Registry slot
  14 resolves to the EXISTING `commerce.sync_orchestrator` facade
  (already shipped, D-141/§32 verified hermetic). No further build
  phase is required for slot 14; the Live Wiring program proceeds
  directly to slot 15. The D-154 certificate is unaffected: its DEP-04
  census already reported slot 14 present+verified+wired
  (structural readiness), and per-phase ignitions are owner-directed
  deep verifications layered on top, not a certificate requirement.
- **Consequences:** the program labels advance accordingly — the next
  ignition ("Phase 14") verifies registry slot 15 (Marketing
  Automation, `canonical.scheduling_engine`); remaining slots are
  16–18 (Analytics, AI Business Analyst, HITL). No live credentials,
  no CRM vendor selection, no new infrastructure (D-045/D-139
  preserved).

## D-164 — Phase 14 live wiring ignition & scheduling engine verification

- **Status:** **Approved** (2026-09-27, owner-directed).
- **Situation:** D-162 verified the shipping/orchestration boundary;
  with slot 14 dispositioned CRM-not-needed (D-163), the next Live
  Wiring phase is registry slot 15 — "Marketing Automation" bound to
  `canonical.scheduling_engine` (the D-093/D-094/D-096 calendar
  spine). Under D-045 / D-093–D-096 / D-114 / D-124 / D-139 / D-154 /
  D-163 / D-162 / plan §17 / §21.8 this phase must verify Scheduling
  in STRICT DRY-RUN mode: the probe PLANS but NEVER dispatches —
  publishing/dispatch stay with the owner-gated D-070/D-076 publishers
  and the D-139 activation authority; no wall clock anywhere (D-093);
  and the slot-lock default backends claim keys in live PostgreSQL
  (`scheduling.slot_lock`) or the shared `local/volumes/scheduling/
  slot_locks.json`, so the probe must be lock-hygienic end to end.
- **Decision:** adopt
  `local/scripts/live_wiring_phase14_igniter.py`
  (SCH-01..SCH-05, fail-closed, one audited
  `phase14.scheduling_wiring_attestation.v1` per run — aborts
  included — with the SHA-256 `attestation_digest`). SCH-01 verifies
  the phase12 attestation (schema, PHASE12_IGNITED, manifest binding,
  canonical-bytes digest recompute MATCHING its D-112 rooting row
  `phase12_shipping_wiring_attestation`, intact chain) BEFORE any
  calendar call — refusals never construct the engine or the store.
  SCH-02 requires census `runtime_profile_verified` + Phases 5–12
  present+VERIFIED+WIRED (slot 14 deliberately NOT required — D-163)
  and the repo-real seams (`canonical.scheduling_engine` =
  ENTRY_POINTS[15] "Marketing Automation", `canonical.scheduling_contracts`,
  `canonical.scheduling_worker`, `canonical.orchestration_engine` =
  ENTRY_POINTS[13], `services.sync_engine`) consistent with the D-154
  registry — mismatch refuses as registry drift, with the slot-15
  cross-walk binding re-asserted defense-in-depth. SCH-03 enforces the
  scheduling contracts through the REAL validator: 7 post-rejection
  classes with named reasons (post_id/content_ref patterns, non-empty
  unique targets within the D-114 cap, ISO-8601 planner-supplied
  instants), deterministic SHA-256 idempotency keys over (content_ref,
  sorted targets, scheduled_for), pure 15-minute slot-bucket
  arithmetic (same-bucket keys collide cross-post, never cross-platform)
  and pure due semantics — clock-free throughout. SCH-04 runs the
  synthetic scheduling cycle (START/AUTH/SCHEDULE/SLOTS/TRANSITIONS/
  FANOUT/CALENDAR/VERIFY/CLEANUP) over the REAL `SchedulingEngine` on
  the REAL D-027 parity store: identical re-schedule → `retried` (same
  key), conflicting payload under the same post_id → `IntegrityError`;
  a same-(platform,bucket) post is a durable `SLOT_CONFLICT` rejection
  (the post is NOT scheduled); reschedule claims the NEW slots FIRST,
  supersedes the old (the ledger keeps the row), and the freed slot is
  re-claimable; SCHEDULED→DUE→CANCELLED with terminal immutability
  (cancel AND reschedule on CANCELLED refuse); the due-notification
  event through the REAL D-083 fan-out boundary with publisher-less
  binds (`no_publisher_bound`) under the EPHEMERAL process-local D-079
  lock; the calendar view rebuilt from DURABLE events alone matches
  the driven lifecycle exactly (zero drift); the VERIFY step sweeps
  the LIVE store records for publish markers (`live_dispatch`,
  `webhook_secret`, `auth_code`, `pan`, `card_number`,
  `carrier_secret`) and refuses any non-ephemeral slot backend;
  cleanup deletes the scratch artifact with zero residue. The probe
  injects `_EphemeralSlotLocks` — claim/supersede/history semantics
  identical to `_JsonSlotLocks`, ZERO durable lock claims (no PG rows,
  no shared-file writes). SCH-05 emits exactly ONE canonical
  `phase14.scheduling_wiring_attestation.v1` per run (aborts included)
  with the SHA-256 `attestation_digest`. Pure core (RULES §35,
  AST-pinned), injected store/lock/fanout transports, deep redaction
  (D-124).
- **Verification:** battery `test_live_wiring_phase14.py` 44/44 ×2
  (phase12 attestation via the REAL D-162→…→D-154 chain; the dry-run
  scheduling cycle through the REAL calendar engine, D-027 store and
  D-083 fan-out boundary; direct contract probes: due boundary,
  terminal edges, standalone engine lifecycle, key determinism); full
  regression 1999/1999 ×2 consecutive green across 79 modules
  (1955 + 44, per-chunk counts identical, the 78 untouched modules
  still carrying exactly 1955, census reconciled). Verification
  commit: `f46d8b6`. The battery runs from the repository ROOT
  (`python3 -m unittest local.tests.…`) —
  environment contract.
- **Boundaries preserved:** the scheduling surface is verified, not
  opened — the probe envelope is plan/slot_query/calendar_view with
  NO dispatch capability, zero dispatches and zero durable lock
  claims, no channel egress (publisher-less binds), no wall-clock
  reads, no live credentials exist or are requested (D-045/D-139
  owner gate, plan §17/§21.8). Report
  `docs/deployment/phase-14-live-wiring-report.md` (contracts/slot
  matrix, scheduling trace: 60 ms cycle, drift-free durable calendar,
  Phase 15 handover). The only state change is the scratch artifact
  (deleted before return).

## D-165 — Phase 15 live wiring ignition & analytics engine verification

- **Status:** **Approved** (2026-09-27, owner-directed).
- **Situation:** D-164 verified the scheduling calendar; the next
  Live Wiring phase is registry slot 16 — "Analytics" bound to
  `canonical.analytics_engine` (the D-085/D-086 CQRS read-side and
  the D-088 report identity). Under D-045 / D-085–D-088 / D-114 /
  D-124 / D-139 / D-154 / D-163 / D-164 / plan §17 / §21.8 this
  phase must verify Analytics in STRICT EPHEMERAL DRY-RUN mode: the
  read-side consumes durable events and produces aggregates ONLY —
  no external data warehouse, no external analytics platform, no
  vendor module import (D-087 boundary), no wall clock (D-085), and
  the cursor default backends persist to
  `local/volumes/analytics/projection.json` or live PG, so the probe
  must be ephemeral end to end.
- **Decision:** adopt
  `local/scripts/live_wiring_phase15_igniter.py`
  (ANA-01..ANA-05, fail-closed, one audited
  `phase15.analytics_wiring_attestation.v1` per run — aborts
  included — with the SHA-256 `attestation_digest`). ANA-01 verifies
  the phase14 attestation (schema, PHASE14_IGNITED, manifest
  binding, canonical-bytes digest recompute MATCHING its D-112
  rooting row `phase14_scheduling_wiring_attestation`, intact
  chain) BEFORE any engine call — refusals never read the event
  stream. ANA-02 requires census `runtime_profile_verified` +
  Phases 5–12 and 14 present+VERIFIED+WIRED (slot 14/CRM is NOT a
  census row — D-163) and the repo-real seams
  (`canonical.analytics_engine` = ENTRY_POINTS[16] "Analytics",
  `canonical.analytics_contracts`, `canonical.analytics_worker`,
  `canonical.scheduling_engine` = ENTRY_POINTS[15],
  `canonical.orchestration_engine` = ENTRY_POINTS[13],
  `services.sync_engine`) consistent with the D-154 registry —
  mismatch refuses as registry drift, with the slot-16 cross-walk
  binding re-asserted defense-in-depth. ANA-03 enforces the
  analytics contracts through the REAL contracts module: windowing
  from the EVENT's own recorded instant (never the clock, D-085)
  with the D-114 64-char bound and unknown-window refusals named;
  the D-087 classifier proven pure over the durable ref payload
  only (publication published/failed for the PUBLICATION_SOURCES,
  order placed, dual-metric COMPLETED transitions — completion +
  revenue_minor — CANCELLED orders, in-flight and metric-less refs
  to None); rollup math with counts accumulating and revenue
  summing through deterministic finalize/merge; and the D-088
  `window_hash` report identity (same inputs ⇒ same hash;
  a different cursor ⇒ a different hash). ANA-04 runs the synthetic
  six-event cycle over the REAL `ProjectionEngine` with the
  injected `events_source` adapter (START/AUTH/INGEST/IDEMPOTENT/
  FLAG/REBUILD/REPORT/VERIFY/CLEANUP): the incremental fold
  consumes 5 metrics and advances the cursor 0 → 16; daily/hourly/
  monthly buckets fold the same events (revenue 450,000 minor in
  the daily and monthly windows); re-consume after the advance is a
  no-op (exactly-once); a malformed metric payload (unparsable
  occurred_at) is QUARANTINED with a payload hash — the raw payload
  never stored — and NEVER advances the cursor (D-085 flag-never-
  guess, cursor held); `rebuild()` from zero BYTE-MATCHES the
  incremental rollups (incremental == full replay, zero drift,
  D-086); the D-088 idempotent report hash is generated; the
  egress-marker sweep runs over the aggregates; cleanup deletes the
  scratch artifact with zero residue. The probe injects
  `_EphemeralCursorStore` — get_cursor/advance/reset/rollups
  semantics identical to `_JsonCursorStore` plus the malformed-event
  register, ZERO durable footprint — behind a FAIL-CLOSED ENTRY
  GATE that refuses any non-ephemeral cursor backend BEFORE any
  engine work (battery-proven with a fully functional foreign
  store: every data check passes, the gate still refuses by class).
  ANA-05 emits exactly ONE canonical
  `phase15.analytics_wiring_attestation.v1` per run (aborts
  included) with the SHA-256 `attestation_digest`. Pure core (RULES
  §35, AST-pinned), injected source/store transports, deep
  redaction (D-124).
- **Verification:** battery `test_live_wiring_phase15.py` 44/44 ×2
  (phase14 attestation via the REAL D-164→…→D-154 chain; the
  ephemeral analytics cycle through the REAL ProjectionEngine,
  REAL contracts and D-088 report identity; direct contract probes:
  malformed timestamps, classifier purity, revenue sum/count folds,
  report identity); full regression 2043/2043 ×2 consecutive green
  across 80 modules (1999 + 44, per-chunk counts identical, the 79
  untouched modules still carrying exactly 1999, census
  reconciled). Verification commit: `90e2eb1`. The battery runs
  from the repository ROOT (`python3 -m unittest local.tests.…`)
  — environment contract.
- **Boundaries preserved:** the analytics read-side is verified,
  not opened — read-only, in-process, ephemeral: no warehouse, no
  external analytics platform, no vendor imports, no wall clock,
  zero durable footprint, campaign ids as hashes only, no live
  credentials exist or are requested (D-045/D-139 owner gate, plan
  §17/§21.8). Report
  `docs/deployment/phase-15-live-wiring-report.md` (contracts/
  aggregate matrix, analytics trace: 71 ms cycle, incremental ==
  replay with malformed quarantine, Phase 16 handover). The only
  state change is the scratch artifact (deleted before return).

## D-166 — Phase 16 live wiring ignition & analyst service verification

- **Status:** **Approved** (2026-09-27, owner-directed).
- **Situation:** D-165 verified the analytics read-side; the next
  Live Wiring phase is registry slot 17 — "AI Business Analyst"
  bound to `canonical.analyst_engine` (the D-101/D-102/D-104 insight
  lifecycle). Under D-045 / D-101–D-104 / D-114 / D-124 / D-139 /
  D-142 / D-154 / D-163 / D-165 / plan §17 / §21.8 this phase must
  verify the Analyst Service in STRICT DRY-RUN mode: an injected
  PURE evaluator (no LLM SDK, no AI provider), mock D-142-shaped
  data fixtures (no historical data lake), and the analyst vault
  default backends persisting to `local/volumes/analyst/insights.json`
  or live PG — so the probe must be ephemeral end to end.
- **Decision:** adopt
  `local/scripts/live_wiring_phase16_igniter.py`
  (ANL-01..ANL-05, fail-closed, one audited
  `phase16.analyst_wiring_attestation.v1` per run — aborts included
  — with the SHA-256 `attestation_digest`). ANL-01 verifies the
  phase15 attestation (schema, PHASE15_IGNITED, manifest binding,
  canonical-bytes digest recompute MATCHING its D-112 rooting row
  `phase15_analytics_wiring_attestation`, intact chain) BEFORE any
  engine call. ANL-02 requires census `runtime_profile_verified` +
  Phases 5–12, 14 and 15 present+VERIFIED+WIRED (slot 14/CRM is NOT
  a census row — D-163) and the repo-real seams
  (`canonical.analyst_engine` = ENTRY_POINTS[17] "AI Business
  Analyst", `canonical.analyst_contracts`, `canonical.analyst_worker`,
  `canonical.analytics_engine` = ENTRY_POINTS[16],
  `services.sync_engine`) consistent with the D-154 registry —
  mismatch refuses as registry drift, with the slot-17 cross-walk
  binding re-asserted defense-in-depth. ANL-03 enforces the analyst
  contracts through the REAL validator: 10 invalid-request classes
  refused Class-B with named reasons BEFORE any durable write
  (missing fields, unknown categories/severities, confidence outside
  [0, 1] with bools excluded, incomplete metric contexts, empty
  correlation keys, non-dict payloads, illegal entry statuses —
  D-102/D-114); the DETERMINISTIC insight identity (SHA-256 over
  (category, sorted correlation_keys, sorted metric_refs) —
  identical evidence in different order ⇒ the SAME key, a changed
  key ⇒ a DIFFERENT key); the lifecycle edge matrix closed (6 legal
  edges pass, 6 illegal refuse, terminals exitless, SUPERSEDED
  reachable from any non-terminal); and the D-104 HITL boundary
  proven structural (HIGH/CRITICAL severity or a state-mutating
  payload is non-auto-acceptable BY CONSTRUCTION). ANL-04 runs the
  synthetic four-insight cycle over the REAL `AnalystEngine` on the
  REAL D-027 parity store with the injected pure evaluator
  (START/AUTH/PROPOSE/EVALUATE/BOUNDARY/SUPERSEDE/LEDGER/INVALID/
  VERIFY/CLEANUP): evidence-keyed dedup (an identical-evidence
  re-propose under a different incidental insight_id is a durable
  DUPLICATE with exactly one dedup audit row — D-102); pure
  evaluation applied durably (a double evaluation refuses with
  not_evaluable); the D-104 boundary driven both ways (HIGH
  auto-accept structurally refused → dispatched to HITL; LOW
  auto-accepted; a state-mutating payload at LOW severity also
  refused); supersede from the HITL queue while a terminal
  (AUTO_ACCEPTED) insight refuses supersede; chain-of-thought
  integrity — the durable rationale for one insight rebuilds from
  D-027 events alone in order (generated → evaluated →
  dispatched_to_hitl → superseded); 4 invalid analysis requests
  refused with ZERO durable rows added (zero-partial-write); the
  sandbox-marker sweep over the durable event stream (api_key/
  llm_provider/openai/anthropic/data_lake/credential markers — any
  hit fails the run); cleanup deletes the scratch artifact with zero
  residue. The probe injects `_EphemeralVault` —
  insert/get/set_status/all_insights semantics identical to
  `_JsonVault`, ZERO durable footprint — and VERIFY refuses any
  non-ephemeral vault by class (battery-proven with a fully
  functional foreign vault). ANL-05 emits exactly ONE canonical
  `phase16.analyst_wiring_attestation.v1` per run (aborts included)
  with the SHA-256 `attestation_digest`. Pure core (RULES §35,
  AST-pinned), injected store/vault transports, deep redaction
  (D-124).
- **Verification:** battery `test_live_wiring_phase16.py` 44/44 ×2
  (phase15 attestation via the REAL D-165→…→D-154 chain; the
  ephemeral analyst cycle through the REAL AnalystEngine, REAL
  contracts and D-104 boundary; direct contract probes: insight
  identity, edge matrix, D-104 boundary, recommendation shape,
  confidence bounds, evaluator contract, durable audit kinds); full
  regression 2087/2087 ×2 consecutive green across 81 modules
  (2043 + 44, per-chunk counts identical, the 80 untouched modules
  still carrying exactly 2043, census reconciled). Verification
  commit: `2144df5`. The battery runs from the repository ROOT
  (`python3 -m unittest local.tests.…`) — environment contract.
- **Boundaries preserved:** the analyst surface is verified, not
  opened — insights reach DISPATCHED_TO_HITL but no HITL service is
  wired yet (Phase 17 ignites exactly that consumption edge); zero
  LLM/AI-provider contact (the evaluator is injected and pure), zero
  data-lake reads (mock D-142-shaped fixtures), zero durable
  footprint, no live credentials exist or are requested
  (D-045/D-139 owner gate, plan §17/§21.8). Report
  `docs/deployment/phase-16-live-wiring-report.md` (contracts/
  boundary matrix, analyst trace: 83 ms cycle, D-104 proven both
  ways, Phase 17 handover). The only state change is the scratch
  artifact (deleted before return).

## D-167 — Phase 17 live wiring ignition & notification engine verification

- **Status:** **Approved** (2026-09-27, owner-directed).
- **Situation:** D-166 verified the analyst surface; the next Live
  Wiring phase was tasked as "Registry Slot 18 Notification bound to
  `canonical.notification_engine`". But the D-154 cross-walk binds
  slot 18 to `canonical.ai_hitl_service` (HITL); the notification
  surface (Phase 14 build record, D-089–D-092) carries no dedicated
  registry slot. Following the D-160 precedent, the notification
  engine is verified exactly as asked while slot 18 is NOT reassigned
  — the registry fact is asserted and drift refuses. Under D-045 /
  D-052 / D-070 / D-079 / D-089–D-092 / D-124 / D-154 / D-163 /
  D-166 / plan §17 / §21.8 this phase must verify the notification
  engine in STRICT DRY-RUN mode: no channel adapter is bound (no
  email/SMS/push/webhook egress), dispatch intercepted at the harness
  boundary, and the notification lock default backends claiming keys
  in live PG (`notifications.delivery_lock`) or the shared
  `local/volumes/notifications/delivery_locks.json` — so the probe
  must be ephemeral end to end (the D-079 hazard, 4th application).
- **Decision:** adopt
  `local/scripts/live_wiring_phase17_igniter.py`
  (NTF-01..NTF-05, fail-closed, one audited
  `phase17.notification_wiring_attestation.v1` per run — aborts
  included — with the SHA-256 `attestation_digest`). NTF-01 verifies
  the phase16 attestation (schema, PHASE16_IGNITED, manifest
  binding, canonical-bytes digest recompute MATCHING its D-112
  rooting row `phase16_analyst_wiring_attestation`, intact chain)
  BEFORE any engine call (refusals never construct the engine or the
  store). NTF-02 requires census `runtime_profile_verified` + Phases
  5–12, 14, 15 and 16 present+VERIFIED+WIRED (slot 14/CRM is NOT a
  census row — D-163) and the four repo-real seams
  (`canonical.notification_engine`,
  `canonical.notification_contracts`,
  `canonical.notification_worker`, `services.sync_engine`)
  importable and consistent with the D-154 registry; the slot-18
  REGISTRY FACT is asserted (`canonical.ai_hitl_service`) — a
  drifted, absent or reassigned slot 18 refuses as cross-walk drift
  (battery-proven in both directions). NTF-03 enforces the
  notification contracts through the REAL validator: the
  contact-metadata gate fail-closed (EMAIL without `subject`, SMS
  without `phone_ref`, WEBHOOK without `endpoint_ref` refuse Class-B
  BEFORE any queueing — D-089/D-052); the invalid-class matrix (bad
  recipient charset/length, unknown channel/priority, unknown
  template, template↔channel mismatch (`order.cancelled.v1`×SMS),
  min-priority floor, missing `variables`, missing required template
  variable, non-ISO `occurred_at` — all named reasons, zero rows);
  the DETERMINISTIC D-090 dedup identity (SHA-256 over (recipient,
  channel, template, logical event_key) — retries of the SAME
  logical alert collapse, distinct alerts do not; no wall clock, no
  payload hash); the PURE priority policy (quiet hours 22–07 local
  defer LOW/NORMAL, CRITICAL bypass, frequency caps {LOW 20, NORMAL
  20, HIGH 10, CRITICAL 50}/24h from the DURABLE ledger); the D-092
  outcome vocabulary stable (delivered/permanent-failure terminal,
  transient/rate-limited return to QUEUED). NTF-04 runs the
  synthetic six-notification cycle over the REAL `NotificationEngine`
  on the REAL D-027 parity store with the EPHEMERAL in-process claim
  backend and NO dispatch transport bound (START/AUTH/ENQUEUE/DEDUP/
  PRIORITY/OUTCOMES/STATUS/INVALID/DLQ/VERIFY/CLEANUP): enqueue →
  durable QUEUED via the exactly-once vault claim; dispatch
  idempotency — a same-logical-alert retry is a durable
  DUPLICATE_BLOCKED (the `notifications|dup|…|0` ledger row is the
  evidence; the status view keeps the winner's terminal state — the
  loser NEVER dispatches); a distinct logical alert enqueues
  independently; priority queuing — a NORMAL alert inside the quiet
  window is durably POLICY_DEFERRED (`reason: quiet_hours`), a
  CRITICAL `hitl.review_required.v1` alert at the same timestamp
  bypasses to QUEUED; intercepted receipts — delivered → DELIVERED
  (terminal), a late transient receipt after DELIVERED HOLDS
  DELIVERED (terminal stickiness), transient → QUEUED → delivered
  retry ladder; the durable status view rebuilds dedup_key → status
  from store data alone (zero drift); 6 invalid notifications refuse
  Class-B with ZERO durable rows added (fail-closed gate asserted
  against the rebuilt view); the DLQ trigger at contract level — a
  permanent_failure maps to FAILED (the D-091 admission signal) and
  the canonical DLQ template `dlq.item_admitted.v1` itself enqueues
  through the same gates; the egress-marker sweep over the durable
  event stream (smtp/sendmail/api_key/twilio/webhook_url/auth_code/
  pan/card_number — any hit fails the run); cleanup deletes the
  scratch artifact with zero residue. The probe injects
  `_EphemeralNotificationLocks` — acquire/finalize/get semantics
  identical to `_JsonLocks`, ZERO durable footprint — and VERIFY
  refuses any non-ephemeral backend BY CLASS (battery-proven with a
  fully functional file-backed backend: every data check passes, the
  class check still refuses, fail-closed). NTF-05 emits exactly ONE
  canonical `phase17.notification_wiring_attestation.v1` per run
  (aborts included) with the SHA-256 `attestation_digest`. Pure core
  (RULES §35, AST-pinned), injected store/lock transports, deep
  redaction (D-124) with the public commitments (`phase16_digest`,
  `manifest_sha256`) restored after redaction.
- **Verification:** battery `test_live_wiring_phase17.py` 44/44 ×2
  (phase16 attestation via the REAL D-166→…→D-154 chain; refusal
  classes with the zero-engine-call proof; slot-18 registry-fact
  drift both directions; direct contract probes: contact metadata,
  dedup identity, policy matrix, quiet-hours window, template
  discipline; the direct engine cycle over the REAL store; emission,
  redaction and AST purity audits); full regression 2131/2131 ×2
  consecutive green across 82 modules (2087 + 44, per-chunk counts
  identical, the 81 untouched modules still carrying exactly 2087,
  census reconciled). Verification commit: backfilled after the
  feat commit lands (attestation digest `048952dc580d9add…` —
  phase16 digest `a74345de…` bound, ≈ 93 ms cycle, 7 templates ×
  4 channels, 11-step cycle, summary hash
  `5446c437ab596ef0…`). The battery runs from the repository ROOT
  (`python3 -m unittest local.tests.…`) — environment contract.
- **Boundaries preserved:** the notification surface is verified,
  not opened — alerts are enqueued, policy-gated, dedup-protected
  and receipted in dry-run; no channel adapter is bound and none may
  be until a wiring phase explicitly injects one behind the D-091
  provider-neutral boundary; zero email/SMS/push/webhook egress,
  zero durable footprint, no live credentials exist or are requested
  (D-045/D-139 owner gate, plan §17/§21.8). Registry slot 18 remains
  bound to `canonical.ai_hitl_service` — untouched; the HITL
  ignition is a future phase. Report
  `docs/deployment/phase-17-live-wiring-report.md` (contracts/policy
  matrix, cycle trace: 93 ms, registry-deviation record, Phase 18
  handover). The only state change is the scratch artifact (deleted
  before return).

## D-169 — Live Wiring program-level completion reconciliation (registry closeout, the program boundary)

- **Status:** **Approved** (2026-09-28, owner-directed).
- **Situation:** D-168 took registry slot 18 — the final ignition —
  so every Live Wiring slot is dispositioned and the program itself
  needed its formal boundary: the whole track re-verified in one
  place (chain, census, invariants) before any owner-gated
  activation decision. Under D-045 / D-050 / D-053 / D-112 / D-124 /
  D-154 / D-155–D-168 / plan §17 / §21.8 this phase must be a
  VERIFICATION-ONLY closeout: nothing ignited, nothing opened, zero
  durable footprint.
- **Decision:** adopt
  `local/scripts/live_wiring_completion_reconciliation.py`
  (REC-01..REC-05, fail-closed, one audited
  `live_wiring.completion_reconciliation.v1` per run — aborts
  included — with the SHA-256 `attestation_digest` and an
  exactly-once emission guard). REC-01 re-runs the REAL phase 5–18
  battery chain-builders IN ORDER over the REAL Stage C→H chain and
  verifies the UNBROKEN chain: 14 attestation digests recompute
  byte-exactly over their emitted canonical bytes, MATCH their
  D-112 rooting commitments (the chain anchored by the D-154
  certificate row `dokploy_completion_attestation`), each
  attestation binds its predecessor's digest, and the chain
  verifier reports zero breaks over the 20 ledger rows. REC-02
  reconciles the FULL-SUITE slot census against the LIVE D-154
  `ENTRY_POINTS` registry (slots 5–18, 14 seams, re-read at run
  time): 12 census rows (5–12, 15–18) present+VERIFIED+WIRED with
  byte-exact seam matches over a verified runtime profile; slot 14
  SEALED CRM-not-needed (D-163) — registry-visible as the seal
  evidence, ABSENT from the census rows, never rebuilt (a rebuilt
  CRM row refuses); slot 18 LOCKED to `canonical.ai_hitl_service`
  (the load-bearing pin — any drift/absence/reassignment refuses).
  REC-03 enforces the fail-closed invariants END TO END: zero
  durable footprint (nothing written to disk), the REAL D-027
  parity store carrying ONLY `hitl::` rows (zero cross-surface
  leakage), ZERO human-surface egress (zero reviewer signals,
  ephemeral vault, no notification channel bound), the
  egress-marker sweep clean over every emitted attestation and
  re-run summary, and AST purity across the chain engines (no
  sockets/network transports anywhere; no process/spawn transports
  in the D-168-standard engines — the D-155 n8n CLI health-check
  subprocess remains a sanctioned injected, timeout-gated
  transport). REC-04 emits exactly one canonical reconciliation
  attestation (deep-redacted, D-124, public `chain_digest`
  restored); REC-05 enforces the emission contract (a second
  emission aborts the run).
- **Verification:** battery `test_live_wiring_completion.py` 50/50
  ×2 consecutive green (PASS over the REAL chain re-run; every
  refusal class — chain absent/raised, verifier absent/refusing,
  rooting-row drift, digest drift, unrooted row, linkage fork,
  census absent/unverified/incomplete/seam-drift, registry-pin
  drift, slot-14 seal violation, egress violation, marker hit,
  second emission; redaction audits D-124; AST purity audits).
  Formal run: verdict `PROGRAM_RECONCILED`, attestation digest
  `c30d3047d28d6c69e4cbdf0cc9738a2a71440d63bab9b55d062ded033007c5d7`
  (byte-stable across consecutive runs), chain digest
  `97d88f42e826211c011889daef1261ada8f4ee85de57f5486201cb2052b13457`,
  17/17 rule checks PASS. The re-run chain digests are byte-stable
  with the governance record: D-154 `27d6c43e7960534f…`, …, D-165
  `4f807900f19ef297…`, D-166 `a74345de22bcb30f…`, D-167
  `048952dc580d9add…` (full:
  `048952dc580d9add47293335cd72cb49526aa6894c96e23bf4eff1e4f99bf826`),
  D-168 `0026f4c94a11872a…` (full:
  `0026f4c94a11872af2f433d2f50c997726b5a6ba78fad43f7a6b519138bd779f`).
  Full regression 2225/2225 ×2 consecutive green across 84 modules
  (2175 + 50, the 83 untouched modules still carrying exactly
  2175); engine-local stack 5/5 healthy. Verification commit:
  backfilled after the feat commit lands. The battery runs from the
  repository ROOT (`python3 -m unittest local.tests.…`) —
  environment contract. Post-registration sync (2026-09-28, commit
  `eaefa3b`): the stage-e dirty-tree tests were made deterministic
  on a committed tree (probe-file setUp/tearDown; a clean tree now
  asserts GO); the full regression re-ran ×2 green on the committed
  tree at **2226/2226 across 84 modules** (the +1 is a clean-tree
  GO counter-pin — the 2225/2225 figures above were true at
  registration).
- **Boundaries preserved:** the reconciliation is a verification
  boundary ONLY — it ignites nothing, opens nothing, executes
  nothing; zero durable footprint; every channel stays
  verified-NOT-opened; no live credentials exist or are requested
  (D-045/D-139 owner gate, plan §17/§21.8). The Live Wiring program
  (Phases 5–18) is COMPLETE — registry slots 5–18 ALL dispositioned
  (5–13 and 15–18 VERIFIED/WIRED, 14 SEALED per D-163, 18 TAKEN per
  D-168); NO further Live Wiring phases exist and this decision is
  terminal for the track. The engine remains a VERIFIED Launch
  Candidate; production activation stays owner-gated (D-139
  preflight → dry run → canary → observation → promotion — a
  separate, explicit, one-time owner decision); provider selection
  for Iranian payment (open decision 10) and shipping (open
  decision 11) remains open and required before payment-capture
  and shipping-purchase go-live; owner review of the Phase 14–18
  completion records (D-164–D-168) closes those phases. Report
  `docs/deployment/phase-19-reconciliation-report.md` (the re-run
  digest table, the all-slot census cross-walk, the invariant
  matrix, the program completion boundary). The only state change
  is the scratch artifact (deleted before return).
- **Closeout sign-off (2026-09-29, recorded as D-170):** the owner
  reviewed and formally signed off on this closeout record
  (attestation digest `c30d3047d28d6c69…`, 17/17 rule checks PASS)
  — the Live Wiring program (Phases 5–18) is OFFICIALLY CLOSED.
  Technical dispositions: the optional nightly cron drift-check
  tool is REJECTED (the engine stays a sealed Launch Candidate;
  zero unnecessary tooling drift on the clean tree); the repository
  tree is verified clean and in sync with `origin/main` at
  `fb0890c` (full regression 2226/2226 ×2 green across 84 modules
  on the committed tree). The verified Launch Candidate hands off
  to the Infrastructure Deployment & Staging orchestration phase
  (Dokploy Stage C VPS provisioning and beyond) — every step
  remains owner-gated (plan §21.6 per-item grants; D-139 sole
  activation authority; provider decisions 10/11 open). Operational
  handoff: `docs/deployment/launch-candidate-handoff.md`.

## D-168 — Phase 18 live wiring ignition & HITL service (registry slot 18, final ignition)

- **Status:** **Approved** (2026-09-27, owner-directed).
- **Situation:** D-167 verified the notification engine while
  ASSERTING (not taking) registry slot 18. The final ignition is the
  slot-18 surface itself: the Human-in-the-Loop service
  (`canonical.ai_hitl_service`), per the D-154 cross-walk. Under
  D-045 / D-050 / D-064 / D-068 / D-079 / D-105–D-108 / D-114 /
  D-124 / D-154 / D-163 / D-166 / D-167 / plan §17 / §21.8 this
  phase must ignite the HITL surface in STRICT DRY-RUN mode:
  reviewer interfaces fully isolated (no human-notification or
  dashboard emitter exists or is contacted), mock `role:*`/`agent:*`
  actors only, and the HITL vault default backends claiming rows in
  live PG (`hitl.review_tickets` / `hitl.review_ledger`) or the
  shared `local/volumes/hitl` — so the probe must be ephemeral end to
  end (the D-079 hazard, 5th application).
- **Decision:** adopt
  `local/scripts/live_wiring_phase18_igniter.py`
  (HIT-01..HIT-05, fail-closed, one audited
  `phase18.hitl_wiring_attestation.v1` per run — aborts included —
  with the SHA-256 `attestation_digest`). HIT-01 verifies the
  phase17 attestation (schema, PHASE17_IGNITED, manifest binding,
  canonical-bytes digest recompute MATCHING its D-112 rooting row
  `phase17_notification_wiring_attestation`, intact chain) BEFORE any
  engine call (refusals never construct the engine or the store).
  HIT-02 requires census `runtime_profile_verified` + Phases 5–12,
  14, 15, 16 and 17 present+VERIFIED+WIRED (slot 14/CRM is NOT a
  census row — D-163) and the four repo-real seams
  (`canonical.ai_hitl_service` = ENTRY_POINTS[18] — THE LOAD-BEARING
  PIN, `canonical.hitl_engine`, `canonical.hitl_contracts`,
  `services.sync_engine`) consistent with the D-154 registry; any
  drift, absence or reassignment of slot 18 refuses. HIT-03 enforces
  the HITL contracts through the REAL validators (D-105/D-108): the
  ticket-shape gate fail-closed (missing required fields, illegal
  queue types, illegal roles, a CLAIMED ticket without a reviewer
  ref, a PENDING ticket carrying one, D-114 length bounds, missing
  logical creation instant); the ReviewAction gate fail-closed
  (EXPIRED is NEVER a reviewer action — sweep-only, D-105; MODIFIED
  requires a `payload_override` dict; `payload_override` is invalid
  for any other decision; reviewer refs must be `role:`/`agent:`
  mock references; D-114 feedback bounds); the lifecycle edge matrix
  closed (7 legal edges incl. both sweep-only expiry edges; 7
  illegal refusals; terminals exitless); the mock role discipline
  (ROLE_ANY admits owner/publisher/ops; wrong roles and bare names
  refuse); the deterministic escalation ladder (any→ops, ops→owner,
  publisher→owner, owner→escalation). HIT-04 runs the synthetic
  five-ticket review cycle over the REAL `HitlEngine`
  (D-105/D-106/D-108) on the REAL D-027 parity store with the
  EPHEMERAL in-process vault and NO reviewer-notification channel
  bound (START/AUTH/INGEST/CLAIM/RESOLVE/ESCALATE/SWEEP/INVALID/
  LEDGER/VERIFY/CLEANUP): the analyst boundary edge — a
  DISPATCHED_TO_HITL insight (the D-166/D-167 handover) ingests into
  INSIGHT_REVIEW idempotently via the unique
  `analyst:{insight_key}`; direct-producer tickets (publish gate,
  order override, expiry probe) and a same-id DUPLICATE proof;
  atomic claim discipline — a wrong-role actor refuses
  (`role_forbidden`), the rightful claimant wins (CLAIMED), a second
  claimant loses (`not_claimable`); human-only resolutions —
  APPROVED, MODIFIED with the `payload_override` stored durably, a
  re-resolve refusing (`not_resolvable`, CLAIMED-only), an EXPIRED
  reviewer action refusing Class-B; the escalation LOOP — ESCALATED
  with the deterministic role elevation, `requeue_escalated` opening
  the fresh elevated PENDING child (idempotent on requeue), the
  child resolved APPROVED under the elevated role; the deterministic
  expiration sweep from an INJECTED pure clock evaluator (EXPIRED
  reachable ONLY from the sweep; resolved tickets untouched; no wall
  clock); 5 malformed payloads refused Class-B with ZERO durable
  rows and the open-ticket registry unchanged; the D-108
  tamper-evident chains verified per ticket (4 resolutions + 1
  expiry, kinds `{resolution, expiry}`); the egress-marker sweep
  over the durable event stream (smtp/sendmail/api_key/twilio/
  webhook_url/auth_code/pan/card_number — any hit fails the run);
  the store asserted to carry ONLY `hitl::` rows (zero cross-surface
  leakage); cleanup deletes the scratch artifact with zero residue.
  The probe injects `_EphemeralHitlVault` — insert/claim/update/get/
  ledger semantics identical to `_JsonVault`, ZERO durable footprint
  — and VERIFY refuses any non-ephemeral vault BY CLASS
  (battery-proven with a fully functional file-backed vault: every
  data check passes, the class check still refuses, fail-closed).
  HIT-05 emits exactly ONE canonical
  `phase18.hitl_wiring_attestation.v1` per run (aborts included)
  with the SHA-256 `attestation_digest`. Pure core (RULES §35,
  AST-pinned), injected store/vault transports, deep redaction
  (D-124) with the public commitments (`phase17_digest`,
  `manifest_sha256`) restored after redaction.
- **Verification:** battery `test_live_wiring_phase18.py` 44/44 ×2
  (phase17 attestation via the REAL D-167→…→D-154 chain; refusal
  classes with the zero-engine-call proof; the slot-18 registry-pin
  drift; direct contract probes: ticket/action gates, lifecycle
  matrix, role discipline, escalation ladder; the direct engine
  cycle — claim race, escalation loop, expiry sweep, tamper-evident
  chains; emission, redaction and AST purity audits); full
  regression 2175/2175 ×2 consecutive green across 83 modules (2131
  + 44, the 82 untouched modules still carrying exactly 2131).
  Verification commit: backfilled after the feat commit lands
  (attestation digest `0026f4c94a11872a…` — phase17 digest
  `048952dc…` bound, ≈ 110 ms cycle, 5 tickets, 11-step cycle,
  summary hash `f8cbf5f42d373914…`). The battery runs from the
  repository ROOT (`python3 -m unittest local.tests.…`) —
  environment contract.
- **Boundaries preserved:** the HITL surface is ignited, not opened
  — tickets, claims, decisions and the tamper-evident ledger are
  durable in dry-run; no human-notification or dashboard emitter
  exists and none may be bound until an owner-gated phase explicitly
  injects one; zero reviewer signals, zero durable footprint, no
  live credentials exist or are requested (D-045/D-139 owner gate,
  plan §17/§21.8). Registry slot 18 is TAKEN exactly as the D-154
  cross-walk binds it — the FINAL registry ignition; slots 5–18 are
  all dispositioned (slot 14 closed CRM-not-needed, D-163); the
  Live Wiring program-level completion reconciliation is the next
  milestone. Report
  `docs/deployment/phase-18-live-wiring-report.md` (contracts/policy
  matrix, review trace: 110 ms, program-completion boundary). The
  only state change is the scratch artifact (deleted before return).

## D-112 — Operator audit ledger and cryptographic verification

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Decision:** every administrative action, manual override, and
  configuration mutation appends to `admin.control_audit` — an
  append-only, SHA-256 hash-chained ledger matching the Phase 18
  standard (prev-hash linkage, sequence validation,
  `verify_chain` tamper detection). Actors are local token refs
  only; zero UI/frontend framework coupling — the control plane is
  a callable facade a thin client may bind to later.
- **Consequences:** "who pressed what, when (logically), with what
  authority, and what changed" is durably answerable and tamper-
  evident.

## D-108 — Audit provenance, ledger parity and security boundaries

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Decision:** the review ledger is TAMPER-EVIDENT: each ledger
  row carries the hash of the previous row for its ticket (SHA-256
  chain), the original AI proposal, reviewer overrides, reasoning,
  and applied actions; `verify_chain` detects any mutation of
  durable decision history. Actors are mock local role references
  only (D-045): no auth backends, no network, no real identities.
- **Consequences:** "who decided what, on which evidence, and what
  ran as a result" is answerable from durable data, and silently
  editing that history is detectable.

## D-104 — Recommendation auditing, HITL boundary and ledger parity

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** high-impact recommendations could alter business
  state; the system must make human review structurally unavoidable
  exactly where impact is high.
- **Decision:** recommendations whose severity is HIGH or CRITICAL
  (or whose actionable_payload mutates business state) MUST carry a
  HITL review flag and can only reach DISPATCHED_TO_HITL — AUTO_ACCEPT
  is structurally unreachable for them (enforced in code and
  battery-asserted). Every generated insight, evaluation pass, and
  status transition is an immutable D-027 event; the complete
  decision ledger and historical rationale rebuild from durable
  events alone (D-104 ledger parity with D-096/D-100 precedent).
- **Consequences:** no business-altering logic executes without
  human approval; the audit answers "why did the analyst propose
  this?" from durable data.

## D-097 — Canonical media asset and content version contract

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** campaigns and posts need immutable, content-
  addressed media with versioned content; without a contract every
  domain would invent its own file tracking and lose lineage.
- **Decision:** canonical `MediaAsset` (asset_id, checksum =
  SHA-256 content-addressable hash, mime_type, file_size_bytes,
  storage_uri_reference, metadata) and `ContentVersion` (content_id,
  monotonically increasing version_number, asset_id, parent_version_id,
  metadata). Assets are PURELY content-addressed: one checksum = one
  asset (deduplication by construction). Content versions are
  strictly APPEND-ONLY — an update spawns the next version
  (v1 → v2 → v3); no version is ever mutated; the version graph
  (parent links) must stay a single chain per content_id. Binaries
  live behind the Phase 3 MediaStore abstraction (D-049/D-056) —
  the engine stores only references.
- **Consequences:** byte-identical uploads collapse to one asset;
  full historical content state is reconstructible from the version
  chain; storage stays provider-neutral.

## D-098 — Asset storage vault and deduplication engine

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** concurrent registrations of the same or conflicting
  assets must resolve deterministically, and corrupt/oversized/
  mime-mismatched uploads must never reach storage.
- **Decision:** atomic registration via PostgreSQL unique
  constraints — `assets.media_asset` PK on checksum,
  `assets.content_version` unique on (content_id, version_number) —
  with a JSON parity vault for offline work. Class-B validation
  BEFORE storage: checksum mismatch (declared vs computed), size
  over the configured cap, mime outside the allow-list, or declared
  mime contradicting detected content signatures is rejected
  locally. The vault never deletes binaries; deletion happens only
  through D-100 quarantine semantics.
- **Consequences:** exactly-one asset per checksum under
  concurrency; invalid uploads rejected before touching storage.

## D-099 — Media variant generator and processing pipeline bridge

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Status note:** pure derivation contract — no external
  transcoder is called directly.
- **Decision:** variant derivation is a deterministic, injected
  processor (provider-neutral bridge, RULES §35): a variant spec
  (kind, parameters) applied to a parent asset yields the same
  variant reference every time — idempotent by derivation key
  SHA-256(parent checksum, kind, canonical parameters). Variant
  lifecycle PENDING_DERIVATION → PROCESSING → READY | FAILED is
  recorded on the D-027 store; re-derivation of an existing READY
  variant is a no-op returning the same reference; a FAILED variant
  may be re-attempted (new attempt, durable attempt count).
- **Consequences:** processing farms can be added later without
  contract changes; retries never duplicate variants.

## D-100 — Asset lifecycle, garbage-collection quarantine and audit vault

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** unreferenced assets must not be hard-deleted in a
  rush, and every asset action must be auditable.
- **Decision:** soft-delete and quarantine: an asset with no
  referencing content version enters QUARANTINED with a
  configurable retention cooldown measured by the INJECTED clock
  (deterministic — never wall-clock); only assets whose cooldown has
  elapsed AND remain unreferenced become GC-ELIGIBLE, and actual
  binary removal is out of scope for this phase (the record stays,
  flagged). Every upload, version increment, derivation, and
  quarantine action is a D-027 event; historical reconstruction —
  the full content state at any past version — rebuilds from
  durable events alone.
- **Consequences:** no data loss by construction; the audit trail
  answers "what did content X look like at v2?" from durable data.

## D-093 — Scheduled post contract and calendar model

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** campaigns (Phase 11) publish immediately when
  invoked; the business needs a content calendar — posts planned for
  future release windows — without coupling the calendar to any
  platform or to wall-clock reads.
- **Decision:** a canonical `ScheduledPost` (content ref, target
  matrix = Phase 11 destinations, `scheduled_for` as the producer's
  own ISO instant, idempotency key) with lifecycle `SCHEDULED → DUE →
  DISPATCHED` plus `CANCELLED` (from SCHEDULED/DUE) and
  `RESCHEDULED` (SCHEDULED→SCHEDULED revision, full provenance of
  prior time kept). The injectable clock is the ONLY time source —
  the wall clock never enters any key, bucket, or comparison
  (D-085/D-086 precedent). Every transition is a D-027 event with
  D-026 provenance; the calendar snapshot view is rebuildable from
  durable events alone.
- **Consequences:** scheduling is platform-neutral and
  restart-reconstructible; adding destinations requires no calendar
  change.

## D-094 — Slot conflict prevention and calendar guard

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** two posts scheduled into the same platform slot
  inside a minimum gap would race at publish time and burn platform
  rate budgets (D-074/D-069 pacer) on avoidable conflicts.
- **Decision:** per-platform slot locking with a configurable
  minimum gap: reservation is a PostgreSQL PK-as-lock
  (`scheduling.slot_lock`, D-070/D-092 precedent) keyed
  (platform, slot bucket); the slot bucket derives from
  `scheduled_for` by pure arithmetic — never the wall clock. A
  conflicting schedule attempt is a deterministic `slot_conflict`
  rejection (Class-B before dispatch) that leaves existing slots
  untouched. JSON parity backend mirrors the semantics offline.
- **Consequences:** the pacer's rate budget is reserved by the
  calendar, not discovered at dispatch; conflicts surface at
  scheduling time where they are cheap to fix.

## D-095 — Due-scanner worker and fan-out bridge

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** due posts must reach the Phase 11 FanOutEngine
  exactly once, in deterministic order, without the scheduler ever
  re-implementing publishing.
- **Decision:** the due scanner reads DUE posts from durable store
  data only, ordered by `ingest_seq`, and compares each
  `scheduled_for` against the INJECTED clock (`now_iso()` supplied
  by the caller — tests pass a constant; production passes a real
  clock at exactly one boundary). A due post is bridged to
  `FanOutEngine.route()` + `dispatch()`; dispatch receipts are
  consumed and recorded as scheduling events. The scheduler NEVER
  publishes directly, never retries platform semantics (D-052/D-077
  belong to the publishers), and never advances a post past DUE on a
  bridge failure — the failure is recorded and the scanner moves on
  (independent-post discipline, D-077 spirit).
- **Consequences:** one boundary owns time; one module owns
  platform dispatch; the calendar stays a thin, deterministic layer.

## D-096 — Reschedule, cancellation and audit vault

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** plans change before release; audit demands the full
  history, not the latest state.
- **Decision:** only pre-DISPATCHED posts are mutable: RESCHEDULED
  and CANCELLED are recorded transitions with full provenance (who,
  when per the injected clock, prior value kept) — dispatched and
  other terminal posts are IMMUTABLE and any mutation attempt is a
  recorded deterministic rejection. On reschedule the old slot lock
  is superseded (never reused) and a new slot is claimed; the slot
  ledger therefore audits the complete reservation history. All
  scheduling events live on the D-027 store; the calendar snapshot
  view is rebuilt from durable events alone (no in-process state
  required for correctness).
- **Consequences:** complete what/when/who audit; restart parity of
  the calendar view; no path can alter a dispatched post.

## D-089 — Canonical notification contract and multi-channel schema

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** OMS fulfillment transitions, HITL queue movements,
  and campaign fan-outs need user-facing alerts across several
  channels; without a contract each producer would invent its own
  payload shape and every channel adapter would re-implement
  validation.
- **Decision:** one universal `NotificationEvent` (recipient,
  channel ∈ {IN_APP, EMAIL, SMS, WEBHOOK}, priority ∈ {LOW, NORMAL,
  HIGH, CRITICAL}, template_id, payload variables, deduplication_key)
  is validated LOCALLY before anything is queued — unknown channel,
  unknown priority, missing template, or a variable that fails the
  template's declared requirements is a Class-B rejection before any
  dispatch (local prevention, D-052). Templates are versioned records
  with declared required variables; recipients are opaque local user
  references — no addresses are invented or harvested by the engine.
  The event carries NO credentials and the contract never reads
  environment state (D-045).
- **Consequences:** producers depend only on the contract; adding a
  channel = one template set + one adapter binding, no producer
  changes.

## D-090 — Idempotent delivery vault, policy guards and independent fan-out

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** the same logical alert must be delivered at most
  once per channel even across worker restarts and concurrent
  dispatchers, and quiet-hours / frequency-capping policies must be
  enforced deterministically.
- **Decision:** a `NotificationVault` keyed by
  `deduplication_key` (SHA-256 over event identity + channel)
  provides strict idempotency — the winner claims via a PostgreSQL
  PK-as-lock (`notifications.delivery_lock`); losers record a
  deterministic `duplicate_blocked` outcome and never dispatch.
  Policy guards run BEFORE the vault claim: quiet hours and per-
  recipient frequency caps are pure functions of the payload's own
  timestamps plus the durable delivery ledger — never wall-clock.
  Channel fan-out is INDEPENDENT (D-077 discipline): a failure in
  SMS never blocks, rolls back, or marks IN_APP/WEBHOOK outcomes.
- **Consequences:** restart-safe exactly-once-per-channel delivery;
  policy violations surface as recorded deterministic outcomes
  (`policy_deferred`), not silent drops.

## D-091 — Notification outbox and queue worker with backoff and DLQ

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** dispatch must be reliable and non-blocking even
  when a channel adapter is slow or down, mirroring the Phase 12
  receipt model and the Phase 9/10 classification.
- **Decision:** a transactional outbox on the D-027 event store —
  enqueue is an event; the worker drains pending notifications with
  per-channel adapters behind the provider-neutral boundary. Transient
  errors (Class-A) retry with exponential backoff capped by a
  configurable max-attempts; contract-invalid payloads (Class-B) go
  straight to the dead-letter queue with the recorded reason; per-
  recipient rate-limit backoff (Class-C semantics) honors the
  indicated wait; permanently failing notifications end in the DLQ
  and materialize a HITL review record (D-028/D-050) — no automatic
  resolution.
- **Consequences:** at-least-once enqueue + exactly-once-per-channel
  claim = end-to-end exactly-once; no loss on restart; DLQ grows
  only with genuine failures and is always human-actionable.

## D-092 — Notification delivery audit and status tracking

- **Status:** **Approved** (2026-09-17, owner-approved)
- **Situation:** alert delivery must be auditable and reconstructible
  from durable state, like every other domain.
- **Decision:** every dispatch attempt, receipt, and failure reason
  is a D-027 event with D-026 provenance (actor = the dispatcher,
  review state = system-generated). Delivery status aggregates over
  the deterministic lifecycle `PENDING → QUEUED → DISPATCHED →
  DELIVERED | FAILED | POLICY_DEFERRED | DUPLICATE_BLOCKED` with
  FAILED terminal only after DLQ admission; every persisted string
  passes through the established redaction discipline (D-045). The
  status view is rebuilt from durable store data only — no in-process
  cache is required for correctness.
- **Consequences:** the full delivery story of any notification is
  reconstructible after restart from the event store alone.

## D-085 — Canonical analytics model, CQRS boundary and deterministic aggregation

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** Phases 7–12 produce events across publishing,
  orders, and HITL; the platform needs a read-side analytics model
  decoupled from the transactional write path, with aggregation
  that never depends on wall-clock reads.
- **Decision:** analytics is a **read-side projection (CQRS)** over
  the D-027 store: canonical metric events (publication reach /
  engagement, order placement / conversion, revenue) are derived
  ONLY from durable succeeded events — the projection never writes
  back to domain tables. Aggregation windows (hourly / daily /
  monthly) are computed deterministically from each event's OWN
  recorded ISO timestamp field (`occurred_at` carried in the event
  payload) — no wall-clock read enters any key or bucket. Money
  stays strict integer minor units (D-081 discipline). The read
  model lives in the `analytics` PG schema (JSON parity store for
  offline tests) and may be discarded and rebuilt at any time
  without losing canonical state.
- **Consequences:** analytics queries can never corrupt the
  transactional model; rebuilding the projection is a safe,
  repeatable operation; window boundaries are reproducible.

## D-086 — Snapshot engine and incremental projection via ingest_seq

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** re-aggregating the whole event history on every
  query does not scale; snapshots must be consistent with the
  durable event ordering and restart-safe.
- **Decision:** the projection engine records a durable **cursor**
  = the D-027 store's monotonic `ingest_seq` (the Phase-7 audit
  ordering key; received_at is never trusted). Snapshots are
  materialized projection states keyed by window; an incremental
  pass consumes only events with `ingest_seq > cursor` and then
  advances the cursor atomically with the snapshot write. Rebuild
  = reset cursor to 0 and replay — deterministic, identical
  output. A partial pass that fails before the snapshot write
  leaves the cursor unchanged (no lost events, no double-count).
- **Consequences:** snapshots are eventually consistent with the
  store, exactly-once per event under retries, and safe across
  restarts; heavy queries read snapshots, not raw events.

## D-087 — Cross-domain correlator without hard domain coupling

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** connecting publication performance (Phases 9–11)
  to order outcomes (Phase 12) must not couple the publishing and
  OMS domains through direct calls.
- **Decision:** correlation is computed **in the read model only**:
  publication events carry an optional `campaign_id` and order
  events carry an optional `source_campaign_id` — both populated by
  their own domains at write time if the caller supplies one. The
  correlator joins those two streams through the shared value
  (campaign_id) over a configurable attribution window (events
  after a publication, within N hours, deterministic from the
  recorded timestamps). No publishing module ever calls OMS code
  and vice versa; a missing campaign_id is simply an unattributed
  row, never an error. Attribution output is a projection table,
  recomputable by rebuild.
- **Consequences:** domains stay decoupled (one shared string
  field, zero imports); attribution is reproducible and auditable;
  unattributed conversions remain visible instead of dropped.

## D-088 — Analytics export surface and report audit vault

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** reports must be reproducible, auditable, and safe
  to re-generate; no credential or customer-identifying data may
  leak through exports.
- **Decision:** export renders a projection snapshot to **JSON or
  CSV** deterministically; a report is identified by a SHA-256
  `window_hash` over (report kind, window bounds, source cursor)
  — identical inputs yield a byte-identical report, so generation
  is idempotent (same hash returns the stored report; changed
  inputs produce a new hash). Every generation/request is appended
  to a report audit vault (D-026-aligned: actor, kind, window,
  hash, row count, generated-from cursor). Exports contain only
  aggregated metrics — no customer identifiers, no credentials,
  no tokens (D-045); the CSV dialect is fixed (UTF-8, header row,
  comma, RFC-quoted) so output is reproducible byte-for-byte.
- **Consequences:** a report can be re-generated and verified
  against its hash at any time; the audit trail proves what was
  produced, when, and from which durable state.


- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** Phase 12 introduces order management; orders need a
  canonical schema (line items, customer ref, pricing, tax,
  fulfillment status), a strict state machine, and duplicate-order
  protection aligned with the D-014/D-015/D-017 identifier
  discipline and the D-027 event store.
- **Decision:** the canonical `Order` carries an owner-assigned
  `order_id`, a caller-supplied `client_order_id`, line items bound
  to canonical Product ID / Variant ID / SKU (D-017 — SKU is never
  the internal identity), pricing per line and per order, tax, and
  fulfillment status. Lifecycle: `PLACED → VALIDATED → FULFILLING →
  COMPLETED`, with `CANCELLED` reachable from any pre-COMPLETED
  state and `REFUNDED` reachable only from COMPLETED (terminal
  states immutable). Duplicate protection: SHA-256 idempotency key
  over `client_order_id` — the same client_order_id replays the
  same order deterministically (skipped_duplicate), a conflicting
  payload under the same key is an integrity error / human review
  (D-027 semantics, never silently reprocessed).
- **Consequences:** order state is reconstructible from the durable
  event store alone; duplicate checkout traffic cannot create
  duplicate orders; payment stays out of scope (D-083).

## D-082 — Inventory abstraction and atomic reservation guardrails

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** over-selling must be impossible under concurrency;
  stock lives behind an abstraction so the future WooCommerce stock
  projection (Phase 3) or another provider can be swapped in
  without changing order logic.
- **Decision:** inventory is a provider-neutral boundary
  (`InventoryStore`) tracking stock levels keyed by SKU, with
  atomic **reservation on entry to `VALIDATED`** and release on
  `CANCELLED`/`REFUNDED`. The live implementation uses PostgreSQL
  row-level locking (`UPDATE ... WHERE stock >= qty` guarded
  conditional write on `oms.inventory`) so concurrent reservations
  serialize at the row: over-sell returns a deterministic
  `insufficient_stock` outcome, never a partial reservation. A
  JSON parity store covers offline tests. Reservation state is
  durable and restart-safe.
- **Consequences:** no oversell by construction; the Woo stock
  projection remains a drop-in provider; reservation release is
  explicit and audited (D-026).

## D-083 — Payment-neutral boundary and fulfillment fan-out integration

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** no payment gateway exists or is authorized (D-045);
  orders still need to flow to fulfillment and customer
  notification today.
- **Decision:** payment is a boundary, not a module: orders carry a
  `payment_status` limited to `pending` / `unpaid` markers with NO
  gateway logic, NO payment credentials, and NO payment webhooks —
  any future provider is a drop-in behind the boundary. Fulfillment
  notifications integrate with the Phase 11 `FanOutEngine`:
  order-transition events may dispatch confirmation/status messages
  through the same D-077 destination matrix and platform vaults;
  the OMS never talks to a platform adapter directly and a
  notification failure NEVER blocks or corrupts the order
  transition (independent fan-out, D-077/D-078).
- **Consequences:** payment can be added later without redesign;
  order state and notification state are independently
  reconstructible; the Phase 11 anti-race and vault isolation apply
  unchanged.

## D-084 — Order audit trail and TTL reconciliation vault

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** orders must have an immutable transition audit and
  abandoned in-flight orders must not accumulate forever.
- **Decision:** every order transition is a D-027 event
  (`oms|transition|...`) with the D-026 provenance actor — append-
  only, reconstructible, no in-place mutation. A reconciliation
  worker scans `FULFILLING` orders whose fulfillment receipt is
  missing past a configurable TTL (default owner-tunable, no
  wall-clock in key material) and auto-cancels them deterministically
  with `CANCELLED` + reason `fulfillment_ttl_expired`, releasing
  reserved stock (D-082) and recording provenance. The worker never
  touches COMPLETED orders and never invents fulfillment facts.
- **Consequences:** the audit is tamper-evident by construction;
  stuck orders converge to a bounded terminal state; stock is
  returned to sellable inventory automatically.


- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** Phases 9–10 each publish to one platform through
  their own adapter/vault/outbox; campaigns need one universal
  content representation dispatched to an arbitrary target set
  (e.g. `["instagram", "telegram"]`) without the orchestrator
  re-implementing platform rules.
- **Decision:** a single `fanout_dispatch` payload carries the
  universal representation (campaign/content ids, media descriptor,
  text, hashtag plan, schedule window, target list). A per-target
  **destination matrix** binds each target to its Phase 9/10
  transform + validation + publish entry points. Target transforms
  are platform-conforming and local: Instagram keeps its D-069
  validators (aspect ratio, caption ≤ 2200, hashtags ≤ 30);
  Telegram keeps its D-073 validators (MarkdownV2/HTML escaping,
  caption ≤ 1024 / text ≤ 4096, album ≤ 10). A target that cannot
  be adapted fails **locally, before any dispatch**, without
  affecting sibling targets.
- **Consequences:** independent fan-out — one platform's failure
  never rolls back or corrupts another's publication; adding a
  future platform = one matrix row, no engine change.

## D-078 — Orchestration lifecycle, partial-success model and receipts

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** multi-target dispatch cannot reuse the single-
  platform state machines; the aggregate needs its own deterministic
  lifecycle with a partial-success semantics that never loses the
  per-platform truth.
- **Decision:** `FanOutLifecycle` state machine
  `PENDING → ROUTED → DISPATCHING → SUCCESS | PARTIAL_SUCCESS |
  FAILED`, with `CANCELLED` reachable from PENDING/ROUTED via
  explicit human action (D-080). Sub-publications stay in their own
  Phase 9/10 machines; the aggregate derives its state **only**
  from durable sub-task terminal states (strict deterministic
  aggregation: all published → SUCCESS; ≥1 published and ≥1
  failed/terminal-rejected → PARTIAL_SUCCESS; none published and ≥1
  terminal failure with nothing pending → FAILED). Every sub-task
  outcome is a D-027 event (`fanout|<job>|<target>`); the job record
  carries sub-task ids, target receipts and outcome events — full
  D-026 provenance on every transition.
- **Consequences:** aggregate state is always reconstructible from
  durable data (restart-safe); partial success is a first-class
  outcome, never silently upgraded or downgraded.

## D-079 — Coordinated publishing schedule and cross-platform anti-race lock

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** simultaneous or staggered multi-channel release
  windows invite double-triggering across workers, which platform
  vaults alone cannot prevent (they guard one platform's key, not
  the campaign-level dispatch).
- **Decision:** each fan-out job carries a coordinated release
  window (`release_at` + optional per-target stagger seconds);
  dispatch is gated on the window per target. A campaign-level
  **anti-race lock** (`orchestration.fanout_lock`, PK-as-lock on
  the canonical PostgreSQL instance, same semantics as the D-070/
  D-074 platform locks) guarantees exactly one dispatcher claim per
  job, while each platform keeps its own idempotency vault
  isolation (D-070/D-074 unchanged). Orchestration state updates
  are written transactionally through the canonical D-027 store.
- **Consequences:** no cross-worker duplicate fan-out; staggered
  windows are deterministic; platform-level idempotency remains
  independently enforced beneath the campaign lock.
- **AMENDMENT 2026-10-22 — probe mode is now canonical (implementation-level
  hardening under D-079/D-093/D-094, not a new owner decision; append-only,
  `PROJECT_RULES.md` §2.1).** The D-079 hazard had been contained by private
  copies of an ephemeral process-local lock inside four live-wiring igniters
  (Phases 10, 11, 12, 14) and a fifth copy of the D-094 slot-lock variant in
  Phase 14 — every new probe author had to remember to import the right
  private class, and the default lock's fallback (`_default_lock()` /
  `default_slot_locks()`) claims keys PERMANENTLY in live PostgreSQL or the
  shared JSON volume. The two surfaces now own one canonical mode each:
  `canonical.orchestration_engine.EphemeralFanOutLock` with
  `FanOutEngine(..., probe=True)` and
  `canonical.scheduling_engine.EphemeralSlotLocks` with
  `SchedulingEngine(..., probe=True)`. Probe mode is **explicit, bool-only,
  and mutually exclusive with an injected backend** — passing both is a
  construction refusal (Class B), because a call cannot ask for a durable
  claim and a zero-footprint run at the same time. A probe engine reports
  `probe` + `lock_backend == "ephemeral"` for attestations, and constructs
  its backend WITHOUT calling the default factory at all, so it cannot even
  probe live PostgreSQL. Claim semantics are unchanged (`INSERT`-once for
  fan-out; claim/supersede/history for slots), but the claims live and die
  with the engine instance: a probe is repeatable instead of freezing the
  key forever, and the D-027 orchestration/scheduling events stay durable
  (the lock is a transport concern, never the record). The four igniters now
  alias the canonical classes and build `probe=True`; Phase 14 additionally
  refuses a non-ephemeral slot backend BEFORE the cycle begins (the VERIFY
  step's post-hoc check remains as defense in depth). Evidence:
  `local/tests/test_probe_lock_modes.py` 23 tests OK (construction guards,
  no-default-factory proof, INSERT-once/conflict/holder/supersede parity,
  zero `local/volumes/**` footprint for a full fan-out and a full calendar
  cycle, opt-in JSON backends still writing their files, alias identity and
  the absence of any private class copy); the targeted batteries
  (`test_phase11_orchestration*`, `test_phase15_scheduling`,
  `test_live_wiring_phase10..14`, `test_probe_lock_modes`) → 302 tests OK
  (8 pre-existing env skips); full sweep → 2704 tests with the same three
  known live-PostgreSQL baseline failures as the untouched HEAD; security
  sweep `clean: true` (AST 186 files / 0 findings, entropy 0, channel
  isolation 0). Nothing deployed, provisioned, connected or given a
  credential (D-045/D-139).

## D-080 — Fan-out resiliency, HITL cancellation and reconciliation worker

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** partial failures and restarts demand retry that is
  surgical (never re-publish a succeeded target), human control
  over not-yet-started targets, and a recovery path that repairs
  the aggregate view from durable state after crashes.
- **Decision:** retry coordination is platform-aware — retry
  re-dispatches **only** targets whose sub-task is retryable
  (failed / terminal-rejected-but-retriggerable per that platform's
  rules) and never re-triggers a PUBLISHED target (its receipt is
  the skip proof). `cancel(job_id, targets)` is a HITL action
  (D-026 provenance, actor recorded) that marks unstarted targets
  CANCELLED; started/published targets cannot be cancelled. A
  reconciliation worker scans in-flight jobs on boot/recovery and
  re-derives aggregate state strictly from the durable sub-task
  records — no in-process memory is authoritative.
- **Consequences:** retries never duplicate published work;
  cancellation is bounded and auditable; crash recovery is a
  deterministic re-derivation, not a guess.

## D-069 — Instagram media & publishing contract and state machine

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** MASTER_PLAN Phase 9 calls for official Meta
  integration; publishing needs a deterministic contract BEFORE any
  network work, and Phase 3 D-051 media direction means Instagram
  publishes media already handled by the media abstraction.
- **Decision:** implement the Meta Graph API two-step async container
  workflow as an explicit state machine:
  `MEDIA_CREATE → CONTAINER_STATUS (poll until READY/ERROR) →
  MEDIA_PUBLISH → PUBLISHED`, with `FAILED` reachable from any
  non-terminal state and terminal states immutable. Media constraints
  are validated LOCALLY before any network dispatch: aspect ratio ∈
  {1:1, 4:5, 16:9}, caption ≤ 2200 chars, hashtags ≤ 30, media_ref
  required. Invalid payloads are rejected locally as Class-B
  prevention — no network call is ever made for a payload that cannot
  be valid.
- **Consequences:** the workflow is testable end-to-end on mock
  adapters; contract violations never consume API quota; state is
  reconstructable from the D-027 event store.

## D-070 — Anti-duplicate publishing guard and idempotency vault

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** double-publishing to a live Instagram account is the
  worst-case harm of this phase; network retries and concurrent
  dispatchers can both trigger repeats.
- **Decision:** a deterministic `publish_idempotency_key` =
  SHA256(`content_id` + `media_hash` + `caption_hash` +
  `scheduled_slot`) is computed for every publish attempt; an
  EXCLUSIVE publishing lock on that key is acquired in the canonical
  PostgreSQL store (D-055) BEFORE network initiation — the lock row is
  created transactionally and a second acquirer of the same key is a
  terminal `duplicate_publish_blocked` outcome, never a second
  publish. The key lives in the D-027 event store so retries,
  restarts, and concurrent dispatchers all resolve to the same
  verdict. The scheduled_slot makes distinct deliberate re-publications
  addressable without weakening retry dedup.
- **Consequences:** absolute double-publish protection under retry OR
  concurrency; the guard is enforced by the canonical store, not by
  in-process memory; audit trail records every blocked duplicate.

## D-071 — Owner-gated live Graph API adapter and token boundary

- **Status:** **Approved** (2026-09-16, owner-approved; connectivity
  itself remains OFF until the owner supplies credentials)
- **Situation:** D-066 established the enablement pattern for AI
  providers; Instagram requires the identical discipline for the Meta
  Graph API.
- **Decision:** `InstagramAdapter` interface with pluggable
  transports (zero network in tests); a high-fidelity
  `MockInstagramAdapter` (deterministic container lifecycle, scripted
  failures); live `GraphApiAdapter` gated behind `INSTAGRAM_LIVE_ENABLED=true`
  AND required env keys, else deterministic Class-B refusal. All
  access tokens are redacted from logs, errors, and observability
  records (D-045); no credential exists, none is requested.
- **Consequences:** enabling live publishing is configuration + owner
  action, never a code change; the mock exercises the full contract
  including failure paths.

## D-072 — Outbox publishing queue and DLQ error classifier

- **Status:** **Approved** (2026-09-16, owner-approved)
- **Situation:** publish attempts must survive crashes between steps
  and must never retry what can never succeed.
- **Decision:** transactional Outbox pattern — queued posts are
  durable rows/events in the canonical store before any dispatch; a
  worker claims one item at a time and advances the D-069 state
  machine. Error classification: Class-A transient network →
  exponential backoff (retry budget bounded); Class-B schema/media
  invalid → terminal reject WITHOUT retry; Class-C rate limit/429 →
  cooldown queue (retry after cooldown, not immediately); Class-E
  token expired → FREEZE the queue and alert (never loop). Unrecoverable
  failures route to a Dead-Letter Queue with a full audit record
  (D-026 provenance) and never silently disappear.
- **Consequences:** crash-safe, quota-safe publishing; every terminal
  failure is auditable in the DLQ; the classifier reuses the D-052
  classes so operations stay uniform across phases.

## Open decision register

| # | Decision | Status | Blocking | Target phase |
| --- | --- | --- | --- | --- |
| 1 | ~~Final SKU convention~~ — resolved: D-014 **Approved** | Resolved | — | 2 (done) |
| 2 | ~~Truly required product fields~~ — resolved: D-021 **Approved** | Resolved | — | 2 (done) |
| 3 | Controlled-vocabulary registry v1 — structure resolved (D-029); concrete values **owner-approved via D-031 Batch 1** (2+12+8 categories; 25 color terms; size terms in 3 families); color/size SKU-code mappings **resolved via D-032 Batch 2** (O/I/L-safe); **aliases remain open** | Open (partially resolved) | Aliases | 2 |
| 4 | Data-entry language for product data | Open | Product data entry | 2 |
| 5 | ~~WooCommerce field mapping (conceptual → WooCommerce)~~ — resolved via D-034–D-043 (identity/type/category/attribute/price/lifecycle/media mapping + API contract; foundation design in `docs/phases/phase-03-1-woocommerce-foundation.md`) and operationalized via D-046–D-052 (registry design, sync/CRUD contracts, authority matrix, media direction, non-registry representation, test strategy — `docs/phases/phase-03-2-woocommerce-sync-architecture.md`); remaining sub-gate ~~D-048 price-sync proposal~~ resolved (owner-approved 2026-09-13, Option A); media provider (Phase 4) | Open (partially resolved) | Media provider (Phase 4) | 3 (design done) |
| 6 | WooCommerce hosting / VPS | Open | Store setup | 3–4 |
| 7 | n8n deployment model (cloud vs self-hosted) | Open | n8n foundation | 5 |
| 8 | Secret-management tooling | Concept resolved: D-045 + Batch 2 extension (environment separation, reference-based credentials, rotation concept, redaction, Git/prompt exclusion — `docs/phases/phase-03-2-woocommerce-sync-architecture.md` §12); concrete tooling selection **Open** | First credential | 5 |
| 9 | AI provider(s) — concrete vendor/model selection (OpenAI / Anthropic / local) + credentials; D-062 makes selection a drop-in `AiProvider`, D-045 gates credentials | **Partially resolved 2026-11-12 (D-176): local Ollama is the implemented development default (verified local/offline); paid OpenAI/Anthropic/DeepSeek providers remain optional, unselected and owner-gated.** | Local-default implementation; paid-provider selection remains Open | 7 |
| 10 | ~~Iranian payment provider~~ — **RESOLVED 2026-10-23 (owner ruling): ZarinPal SELECTED as PRIMARY**, adapted behind the EXISTING seam `commerce/src/server/payments/gateway.ts` (`PaymentGateway.authorize()` / `.verifyCallback()`) for roadmap §6.1. **Architecture: adapter pattern; provider swappable** — Zibal, NextPay or any other Iranian gateway drops in behind the SAME interface with **no change to the order write path and NO new dispatch path**. Credentials, callback signature scheme and accepted event set are still owner-supplied and do not exist yet (D-045). **AMENDED 2026-10-24 — local/demo Mock Payment Sandbox (append-only; adds NO provider and moves NO gate).** `PAYMENT_MODE=mock` (exact value, case-folded) selects the OFFLINE mock adapter — `authorize()` answers `AUTHORIZED` with a `MOCK-` reference and redirects to `/api/payments/mock/callback?reference=MOCK-<orderId>`; that route is `404` unless the same mode is on AND `NODE_ENV` is not `production`, and production refuses the selection itself. Nothing contacts ZarinPal, no credential is read, and the order stays `PENDING` until the callback applies `PAID` through the SAME `applyPaymentCallback` the signed webhook and the ZarinPal return use (one transition service, one audit vocabulary, one idempotency boundary): a replay is `duplicate` and writes no second audit row, no stock movement and no second SMS job, because the confirmation is only QUEUED in `commerce.notification_outbox` and the default `MockSmsChannel` sends nothing (D-045). A `MOCK-` reference cannot be honoured by the ZarinPal return (no durable `(zarinpal, authority)` record), and the demo route refuses any reference without the prefix. Evidence: `npm test` 324/324 across 79 suites, `typecheck` 0, `lint` 0, `build` 0 with the new dynamic route. This is a LOCAL/DEMO sandbox, not a live integration: no credential exists and no sandbox round-trip was run, so the §6.1 build remains the outstanding work | Resolved 2026-10-23 | — (selection closed; the §6.1 build is the remaining work) | 12 (fashion track §6.1 — gate G2) |
| 11 | Iranian shipping provider | ~~Open~~ **Selected for the local/mock layer 2026-11-12 (D-175): three-carrier registry — Iran Post, Tipax, local courier — with configuration-only enablement/priority/coverage/pricing.** Real credentials, contracts, API calls and go-live remain **Open and owner-gated** (D-045/D-139); no live carrier is activated. | Shipping go-live (local layer built) | 13 |
| 12 | Instagram API surface / account setup | Open | Instagram integration | 9 |
| 13 | ~~Variant-defining attributes~~ — resolved: D-018 **Approved** ({color, size}, per-axis applicability) | Resolved | — | 2 (done) |
| 14 | ~~Variant ID generation mechanism~~ — resolved: D-017 **Approved** (UUIDv4) | Resolved | — | 2 (done) |
| 15 | Size system — architecture (D-020), size-code governance (D-030), size **terms** (D-031 Batch 1), and concrete size-code mappings (D-032 Batch 2, O/I/L-safe, family-scoped) **Approved**; size-equivalence mappings remain an open owner sub-decision | Open (partially resolved) | Size-equivalence mappings (if ever needed) | 2 |
| 16 | ~~Product status state machine~~ — resolved: D-022 **Approved** (draft/active/archived) | Resolved | — | 2 (done) |
| 17 | ~~Publication status values~~ — resolved: D-023 **Approved** (unpublished/in_review/published/withdrawn) | Resolved | — | 2 (done) |
| 18 | ~~Price model~~ — resolved: D-024 **Approved** (list price + variant override + sale price; effective price precedence) | Resolved | — | 2 (done) |
| 19 | ~~Discount model~~ — resolved: D-025 **Approved** (sale-price-based; no engine; no coupons) | Resolved | — | 2 (done) |
| 20 | ~~Provenance mechanism~~ — resolved: D-026 **Approved** (per-value provenance tuple; append-only; storage deferred) | Resolved | — | 2 (done) |
| 21 | ~~Import idempotency strategy~~ — resolved: D-027 **Approved** (event-level) + D-017 (identifier-based) | Resolved | — | 2 (done) |
| 22 | ~~Excel import scope~~ — resolved: D-028 **Approved** (one workbook; dry-run; human-approved exceptions; no IDs/SKUs/inventory from Excel); physical mapping resolved by D-033 | Resolved | — | 2 (done) |
| 23 | SEO slug language (D-016.M) | Open/deferred | Product URLs | 2 or 3 |
| 24 | ~~D-030 ↔ D-032 conflict — size code `LG`~~ — **RESOLVED (2026-09-13, owner): D-057** — the canonical Alpha-L code is now `LRG` (explicit owner sanction; deprecate+replace per D-030 rule 5; `LG` was never referenced by real data; a D-030 wording clarification is recommended — see D-057's honest governance note). Seed gate clear: **28/28 size terms seed**; Alpha-L sync unblocked | Resolved (sanctioned) | D-030 wording clarification (non-blocking) | 3 (done) |
| 25 | ~~AI runtime contracts (router, output schemas, cost guardrails, proposal pipeline)~~ — **D-062 / D-063 / D-064 (Approved 2026-09-15)**; extended by **D-065–D-068 (Approved 2026-09-16)**: unified observability (D-065), owner-gated live adapters + budget quarantine (D-066), template versioning registry (D-067), HITL review inbox + bulk orchestrator (D-068); live credentials still gated by D-045 and register row 9 | Approved | — | 7–8 (done) |
| 26 | ~~Instagram API surface / account setup~~ (see row 12) — publishing **architecture** resolved via **D-069–D-072 (Approved 2026-09-16)**: 2-step container workflow contract, anti-duplicate idempotency vault, owner-gated Graph API adapter + token redaction, outbox + DLQ error classifier; live Meta connectivity/credentials remain owner-gated (D-045) | Approved (architecture) | Meta account + credentials (owner) | 9 (architecture done) |
| 27 | Cross-platform fan-out orchestration — **D-077–D-080 (Approved 2026-09-16)**: universal dispatch contract + destination matrix (D-077), `FanOutLifecycle` with partial-success model + receipts (D-078), coordinated release windows + campaign-level anti-race lock `orchestration.fanout_lock` (D-079), retry isolation, HITL cancellation, reconciliation worker (D-080); live platform connectivity remains owner-gated per D-045/D-071/D-075 | Approved | — | 11 (architecture done) |
| 28 | Order management system — **D-081–D-084 (Approved 2026-09-16)**: order contract + lifecycle `PLACED → VALIDATED → FULFILLING → COMPLETED` with CANCELLED/REFUNDED terminals and client_order_id SHA-256 idempotency (D-081), provider-neutral inventory with atomic PG row-lock reservation — no oversell (D-082), payment-neutral boundary + Phase 11 fan-out notification integration (D-083), immutable transition audit + TTL auto-cancel reconciliation vault (D-084); payment gateway and live credentials remain owner-gated per D-045 | Approved | — | 12 (architecture done) |
| 29 | Analytics, reporting & metrics engine — **D-085–D-088 (Approved 2026-09-16)**: CQRS read-side projections over the D-027 store with deterministic windowing from recorded event timestamps, no wall-clock keys (D-085), incremental snapshots keyed by the monotonic ingest_seq cursor — exactly-once, rebuild-safe (D-086), cross-domain campaign→revenue correlator joined on shared campaign_id with zero domain imports (D-087), idempotent JSON/CSV export keyed by window hash + report audit vault, aggregates only — no customer data (D-088) | Approved | — | 13 (architecture done) |
| 30 | Notification system & user alerts — **D-089–D-092 (Approved 2026-09-17)**: universal NotificationEvent contract with local Class-B validation before queueing (D-089); deduplication_key vault + PG PK-as-lock, pure-function quiet-hours/frequency guards, independent per-channel fan-out (D-090); transactional outbox worker with exponential backoff and HITL-materializing DLQ (D-091); full delivery audit on the D-027 store with restart-reconstructible status tracking (D-092). |
| 31 | Content calendar & scheduling engine — **D-093–D-096 (Approved 2026-09-17)**: canonical ScheduledPost lifecycle SCHEDULED → DUE → DISPATCHED (+CANCELLED/RESCHEDULED, full provenance) with the injectable clock as the only time source (D-093); per-platform PK-as-lock slot reservations with configurable minimum gap, slot_conflict = Class-B before dispatch (D-094); due scanner from durable data ordered by ingest_seq bridging to the Phase 11 FanOutEngine — scheduler never publishes (D-095); only pre-DISPATCHED posts mutable, slot ledger audits full reservation history, calendar view rebuilds from durable events alone (D-096). |
| 32 | Content versioning & media assets — **D-097–D-100 (Approved 2026-09-17)**: canonical MediaAsset/ContentVersion with SHA-256 content-addressable dedup and append-only version chains (D-097); atomic PG-constraint registration (PK checksum, unique (content_id, version_number)) with Class-B pre-storage validation and JSON parity (D-098); deterministic idempotent variant derivation behind a provider-neutral bridge (D-099); quarantine with injected-clock retention cooldown, full D-027 audit and historical version reconstruction from durable events (D-100). |
| 33 | AI business analyst & decision engine — **D-101–D-104 (Approved 2026-09-17)**: canonical BusinessInsight/Recommendation with GENERATED → EVALUATED → DISPATCHED_TO_HITL/AUTO_ACCEPTED/DISMISSED (+SUPERSEDED) lifecycle, deterministic pure rule evaluation over durable Phase 12/13 metrics, SHA-256 insight dedup over (category, correlation keys, window refs) in `analytics.business_insight`, injected anomaly detectors recorded strictly as D-027 audit events, and a structurally enforced HITL boundary for HIGH/CRITICAL severity (auto-accept unreachable; full ledger rebuildable from durable events alone). |
| 34 | HITL approval engine & decision ledger — **D-105–D-108 (Approved 2026-09-17)**: canonical HitlReviewTicket with PENDING_REVIEW → CLAIMED → APPROVED/REJECTED/MODIFIED/ESCALATED/EXPIRED lifecycle (escalation re-queues, expiry only via deterministic sweep), PK-as-lock atomic claims over `hitl.review_tickets` + append-only hash-chained `hitl.review_ledger`, ingestion of Phase 17 DISPATCHED_TO_HITL insights, idempotent command dispatch through injected queue-type dispatchers, tamper-evident chain verification, mock local actors only (D-045). |
| 35 | Internal tools & operator control plane — **D-109–D-112 (Approved 2026-09-17)**: closed command grammar (PAUSE/RESUME_QUEUE, RETRY_DLQ_ITEM, FORCE_SUPERSEDE_INSIGHT, MANUAL_SLOT_OVERRIDE, REPLAY_EVENTS) with deterministic local-token RBAC, ControlPlaneEngine over `admin.operator_actions` (PK-as-lock) + hash-chained `admin.control_audit` (Phase 18 tamper standard), an injected-read multi-domain state facade (DLQ/HITL/insights/assets), replay strictly dry-run unless a single-use confirmation key is supplied, DLQ retries + circuit breakers with deterministic logical-clock cool-downs, and zero cross-module imports (D-045/D-027 discipline). |
| 36 | Security hardening & threat model — **D-113–D-116 (Approved 2026-09-17)**: canonical threat taxonomy (credential leakage D-045, replay attacks, ledger tampering, race injection, oversized/malformed payloads, error-surface probing) mapped control-to-test with no untested claims; a system-wide InputHardeningGate (size/charset/depth limits, duplicate-key + homoglyph rejection, NFC canonicalization); chain-head attestations over the Phase 18/19 hash chains with O(1) verification and chain-anchored replay-key burns; deterministic rate limits + lockouts on the injected clock; and a repository-wide extended AST + entropy sweep as a battery-executed test artifact. **Amendment — owner ruling 2026-10-08 (harness socket classification).** The extended AST sweep's tolerated bucket, previously process-control only (`process_escape`/`os_system`/`os_popen`), now also covers `network_socket` **when the finding's path is inside `tests/`** — a harness may open a TCP socket to decide whether live PostgreSQL is reachable (`test_phase21_qa._live_postgres_available`). The canonical boundary is unchanged and was proven by A/B sweep of one identical source file: `clean=False` with `findings=[network_socket, process_escape]` under a canonical path, versus `clean=True` with `test_tooling=[network_socket, process_escape]` under a `tests/` path. `network_library` (`requests`/`urllib`/`urllib3`/`httpx`/`http.client`/`ftplib`/`telnetlib`/`smtplib`) is **excluded** from the tolerance so an HTTP client in a harness remains a hard finding and the allowance cannot hide an outbound data channel; the `ctl-ast-sweep` claim ("extended AST detectors over canonical modules") and its artifact (`test_extended_ast_sweep_clean`, scoped to `local/canonical`) remain strict, as does the V-01 attestation's canonical-only `ast_sweep`. Implementation: `_TEST_ALLOWED_PROCESS` renamed to `_TEST_ALLOWED_KINDS` and extended with `network_socket` (`local/canonical/security_worker.py`); tolerated findings stay recorded in `test_tooling` — reclassified, never suppressed. Verified: `python3 -m unittest local/tests/test_phase20_security.py` → Ran 33 / OK / rc=0 with `test_full_security_sweep_clean` now ok and the 5 live-PG E2E tests executed (0 skipped); repository-wide `full_security_sweep('.')` → `clean=True`, `findings=[]`, `test_tooling=63` (62 `process_escape` + 1 `network_socket`); `npm test` 89/89 and `typecheck` rc=0. Scope remark: the tolerance keys on a `tests/` path segment and no `tests/` directory exists under `local/canonical`, so nothing in application code is tolerated. **Pinned by tests (2026-10-08).** The harness tolerance is now enforced by five hermetic pins in `test_phase20_security.TestM4Sweep`, so a future re-broadening of the bucket cannot pass silently: identical source is a hard finding under a canonical path and tolerated-but-recorded under a `tests/` path; `network_library` remains a hard finding even inside tests; a lookalike `tests_extra/` directory is refused (the rule needs a real `tests/` segment); and the repository's live-PG socket probe must stay recorded in `test_tooling`, never dropped. Verified: `python3 -m unittest local/tests/test_phase20_security.py` → Ran 38 tests / OK / rc=0 (~6 s; was 33), with the five live-PG E2E tests still executing. |
| 37 | Testing & quality engineering — **D-117–D-120 (Approved 2026-09-17)**: formal state-machine invariant auditing across all five Phase 12–19 machines (edge matrices closed, terminals exitless, refused writes leave zero partial rows on live PG, crash-reconciled attestation); deterministic fault injection & local chaos at injected seams only (handler/dispatcher exceptions, transient dispatch, mid-transaction PG aborts, ledger contention — with clean-rollback, audit-truth and ledger-integrity invariants); seeded mutational fuzz hardening of every D-114 entry point (deterministic Class-B or clean acceptance, never unhandled exceptions/hangs/mutation); and a four-tier suite taxonomy (Unit → Subsystem Ladder → Local-PG Integration → Full E2E) with machine-readable reports and a zero-skip gate. |
| 38 | Observability & health telemetry — **D-121–D-124 (Approved 2026-09-18)**: local structured event log ledger (`engine.log.v1` JSONL + durable D-027-backed vault, deterministic trace/causal-chain ids, D-114 sanitization at the log boundary); deterministic metrics registry with localhost-only Prometheus text exposition (bounded declared cardinality, logical-timeline updates); composable health probes with the machine-readable `qa.health_report.v1` attestation (PG reachability/schema, ledger attestation validity, queue depth, breaker states); and zero-leak telemetry discipline (redaction + PII denylist + fixed `[REDACTED]` marker, battery-enforced, no engine imports from observability modules). |
| 44 | Portable multi-agent shared-memory layer (MemWal) — **D-142 (Approved 2026-09-20, owner-directed)**: adopt `MystenLabs/MemWal` (Walrus Memory) as the external, encrypted, portable shared-memory layer for AI agents at live-AI-integration time (owner scope: Phases 7–10 surfaces + future optimization workstreams), after Dokploy infrastructure stabilization; boundaries preserved — D-045 external-connectivity/credential gating, provider-neutral seam with local parity backend (D-129/D-131, Phase 24 replaceability), memory writes never authority (D-026/D-027), zero-leak redaction (D-114/D-124) — **PLANNED, nothing installed or connected**. |
| 45 | Stage C validation gate — **D-143 (Approved 2026-09-24, owner-directed)**: machine-enforced Stage C runbook-prerequisites validator (`local/infra/dokploy/stage_c_runbook_validator.py`, VC-01..VC-14) over an INJECTED host-adapter/facts-file interface — OS/kernel/Docker/cgroup floors, gateway-port collision checks (80/443 free), public-binding refusals for management/SSOT/broker ports (3000/5432/6379), UFW profile contract, required planning-env names (values never read out; sha256 fingerprint binding only), pinned installer ref, domain shape, and G1–G5 owner attestations; verdicts READY/NOT_READY/CANNOT_ASSESS fail closed; host-prerequisites spec `docs/deployment/stage-c-host-prerequisites.md`. The opt-in SSH target probe REMAINS in `local/scripts/validate_vps_target.py` (single probing surface). Nothing provisioned — live execution stays owner-gated per D-141 §17/§21.6 and D-139. |
| 46 | Stage D configuration & network isolation contract — **D-144 (Approved 2026-09-24, owner-directed)**: Stage D compose configuration is GENERATED, not hand-written — `stage_d_compose_generator.py` renders `docker-compose.dokploy.yaml` from canonical template `dokploy_compose_template.yaml` with deterministic byte-identical output; `backend` network `internal: true` hosting postgres-ssot/redis/telemetry with ZERO published ports, `app-orchestrator` the sole `edge` attachment (80/443 terminate at the gateway); strict `${VAR:?reason}` credential references only (missing secrets fail closed with masked keys, values never emitted — sha256 fingerprint binding only, D-124); digest-pinned image slots; healthchecks mirroring `infra_health_probe.py` semantics. Architecture spec `docs/deployment/stage-d-compose-architecture.md`. Generation is local-only — deployment remains owner-gated (D-139, §17/§21.6). |
| 47 | Stage E manifest fingerprint & cutover verification binding — **D-145 (Approved 2026-09-24, owner-directed)**: the cutover verification matrix extends to V-01..V-09 in `verify_cutover_readiness.py` — V-08 binds the exact Stage D manifest bytes via `stage_d_fingerprint.envelope` (SHA-256; VERIFY/NO_MANIFEST/NO_ENVELOPE/MISMATCH/MALFORMED, everything but VERIFY blocks; any drift voids clearance and requires re-review + re-binding per the D-138 evidence-validity model) and re-asserts network isolation on the bound bytes; V-09 requires every container healthcheck to map onto an `infra_health_probe.py` semantic (unverifiable ⇒ fail closed). All of V-01..V-09 is the technical clearance; Stage F sign-offs and D-139 stay the sole cutover/activation authority. Matrix spec `docs/deployment/stage-e-cutover-fingerprint-binding.md`. Nothing deployed; findings carry hashes/names only (D-124). |
| 48 | Stage F context-bound owner authorization engine — **D-146 (Approved 2026-09-24, owner-directed)**: the final cutover switch arms only against an explicit, single-use, context-bound, TTL-bounded owner token — HMAC-SHA256 over (manifest_sha256 from the D-144 envelope, session id, target env, issued/expires logical ticks, owner nonce), wire format `<token_id>.<sig>` with the token id as a recomputed commitment. Fail-closed taxonomy (malformed/drifted/expired/not-yet-valid/replayed/unknown-binding ⇒ refusal; absence is never a pass); nonce burns once through an injected durable replay store; every GO/NO_GO emits one deep-redacted report to the injected audit sink (D-121); key and signature material never surface (D-124); engine is pure — injected clock/store/sink only, AST-pinned no I/O. Revocation: manifest regeneration, session change, re-binding, expiry, or consumption each void outstanding tokens; D-139 kill switch remains the runtime halt. Spec `docs/deployment/stage-f-owner-authorization.md`. Nothing authorized or deployed — the gate is a necessary input to activation, not the activation itself. |
| 49 | Stage F attestation integration & cutover orchestration wire — **D-147 (Approved 2026-09-24, owner-directed)**: the cutover matrix extends to V-01..V-10 — the gate's Stage F verdict record is a fail-closed prerequisite (missing/non-GO/expired/fingerprint-mismatched/forbidden-material all refuse; absence is never a pass) bound to the exact V-08 manifest fingerprint; `cutover_orchestrator.py` composes the ordered transaction Stage C → Stage D/E (V-01..V-10) → Stage F (D-146 gate) → an immutable `cutover.bundle.v1` attestation with SHA-256 `bundle_hash`, aborting BEFORE the single-use burn on any technical failure, refusing replays, and emitting exactly one audited bundle per call (injected clock/steps/sink; AST-pinned zero I/O). Stage G requires a READY bundle hash recorded in the D-112 control-audit chain plus an explicit owner command for that hash; D-139 remains the sole activation authority. Spec `docs/deployment/stage-f-attestation-orchestration.md`. Nothing authorized or deployed. |
| 50 | PostgreSQL durable replay store & Stage G pre-flight contract — **D-148 (Approved 2026-09-24, owner-directed)**: nonce burns persist to the D-055 SSOT (`security.consumed_owner_nonces`, idempotent DDL, PK (nonce_hash, scope), public commitments only) with atomic `INSERT … ON CONFLICT DO NOTHING RETURNING` adjudication (live-proven 1 winner / 5 losers under a 6-thread race) and fail-closed transport (a lost DB is never an approval); burns survive restarts and gate re-instantiation. Stage G provisioning is gated by G-01..G-04 in `stage_g_preflight_validator.py`: bundle schema+hash integrity, strictly-READY unexpired status, the owner command carrying the IDENTICAL bundle hash as authorization, and a D-112 control-audit record joining the decision — all fail-closed to `PREFLIGHT_CLEARED`/`PREFLIGHT_BLOCKED` with named rule ids (D-124 reports; injected providers; AST-pinned zero I/O). Spec `docs/deployment/stage-g-preflight-contract.md`. Nothing provisioned or deployed; D-139 remains the sole activation authority. |
| 51 | Stage G acceptance executor & cutover readiness verification — **D-149 (Approved 2026-09-24, owner-directed)**: `run_stage_g_acceptance.py` runs after pre-flight clearance and before provisioning — fail-closed entry gate (blocked/absent/tampered-bundle aborts before any check), ACC-01 manifest conformance against the bound Stage D template (isolation, probe parity, edge-leaf graph, zero drift), ACC-02 strict env-contract validation with secret-literal refusal (D-124), ACC-03 hardening baseline at template parity (ceilings, restart, no-new-privileges, read-only where the template pins it, named-volume-only mounts), ACC-04 the canonical `stage_g_acceptance_report.v1` with a deterministic SHA-256 acceptance fingerprint binding manifest+template+bundle — one audited report per run to the injected D-121 sink. The fingerprint joins the D-112 chain and the owner's final activation decision; the live GA-1..GA-7 probes and production activation remain owner-gated (D-139, plan §17/§21.6). Spec `docs/deployment/stage-g-acceptance-execution.md`. Nothing provisioned or deployed. |
| 52 | Stage G post-provisioning live probes engine — **D-150 (Approved 2026-09-24, owner-directed)**: `verify_stage_g_live_probes.py` runs GA-1..GA-7 against the deployed stack through INJECTED executors (core performs zero I/O; absent executor ⇒ FAIL; transport exceptions surface as type-only failures) behind a fail-closed entry gate requiring a valid, ACCEPTED, fingerprint-matching, untampered `stage_g_acceptance_report.v1` (D-149). Probes: container lifecycle without crash loops, SSOT read/write roundtrip, broker PONG+auth+TTL with external exposure a hard refusal, app loopback, worker heartbeat freshness (≤120 ticks), zero published ports on all services, and zero secret material in output streams — leak detection on RAW text before redaction, any leak flipping the probe and the run to FAIL. Emits `stage_g_live_probe_report.v1` with a deterministic SHA-256 probe digest binding the probed manifest + acceptance fingerprint; the digest joins the D-112 chain (cleared → accepted → observed live); REJECTED feeds the Stage E rollback matrix; production activation remains owner-gated (D-139, plan §17/§21.6). Spec `docs/deployment/stage-g-live-probes.md`. Nothing provisioned or probed live. |
| 53 | Stage G production probe adapters & launch attestation triad binding — **D-151 (Approved 2026-09-25, owner-directed)**: `stage_g_probe_adapters.py` delivers the concrete D-150 executors — DockerInspectExecutor (GA-1/GA-6 via structured `docker inspect` JSON argv), ContainerExecExecutor (GA-2..GA-5 inside container namespaces, one self-cleaning SSOT roundtrip statement, declared-policy TTL agreement, exposure via port bindings), LogStreamScrubberExecutor (GA-7 bounded deep-redacted stream slices) — under the full §17/§21.6 discipline: direct argv only (zero `shell=True`, a single AST-pinned spawning seam, every parameter allow-list validated), 15s hard timeouts, fail-closed exit codes/malformed payloads, deep redaction before return, sanitized bounded errors with secret-shaped RAW payloads never echoed (suite-found defects fixed in-batch: timeout mis-mapped to spawn_failure; `PGPASSWORD=…` surviving deep_redact via a word-boundary gap). `launch_attestation_verifier.py` binds the triple evidence — `TripleEvidenceGate` TRIAD-01 hash integrity (recomputed from canonical bytes), TRIAD-02 correlation (one manifest fingerprint across bundle/acceptance/probe + probe-to-acceptance binding), TRIAD-03 D-112 rooting (digests in the audit chain AND the chain verifies end-to-end), TRIAD-04 the READY → ACCEPTED → PROBES_ACCEPTED verdict chain — and `wire_into_registry` installs it as the mandatory `stage_g_triple_evidence` probe in every `qa.health_report.v1`: a blocked triad is probe FAIL and pulls the launch verdict down (evidence is binary, never degraded). Battery `test_stage_g_adapters_and_launch_attestation.py` 29/29 ×2; full regression 1520/1520 ×2 consecutive green across 67 modules (1491 + 29, census reconciled); attestation renders GO on 9a12552. Spec `docs/deployment/stage-g-probe-adapters.md`. Nothing provisioned or probed live; D-139 remains the sole activation authority. |
| 54 | Stage G formal closure & Stage H handoff seal — **D-152 (Approved 2026-09-25, owner-directed)**: `stage_g_closure_and_handoff.py` concludes Stage G — CLS-01 verifies the complete C→G artifact chain (host READY, Stage D manifest⇔envelope binding for stage-e-cutover, Stage E contract present, Stage F bundle hash-verifying with its owner token, Stage G ACCEPTED + PROBES_ACCEPTED; absent links, raising providers and tampered artifacts named as refusals), CLS-02 asserts zero manifest-fingerprint drift across envelope/manifest/bundle/acceptance/probe plus the probe-to-acceptance binding, CLS-03 requires the D-151 triad verdict LAUNCH_EVIDENCE_COMPLETE with EVERY TRIAD-01..04 rule present and passing (zero bypasses), CLS-04 parses the atomic rollback strategy (RB-1..RB-6 rows with trigger/procedure/post-verification + the stop→compensate/drain→reconcile invariant, whitespace-normalized) and well-formed health-fallback triggers (name, positive threshold_ticks, action), CLS-05 emits the canonical `stage_g_closure_seal.v1` with the SHA-256 `closure_digest` as the Stage H entry root — exactly one audited seal per run (OPEN seals audited as evidence), every digest verified against recomputation before sealing, AST-pinned pure core (no sockets/subprocess/file-I/O/wall clock), deep-redacted details (D-124). Spec `docs/deployment/stage-g-closure-and-handoff.md` = closure report + Stage H owner runbook (re-close before handoff, D-112 seal-row verification, manifest-bound Dokploy provisioning, post-provision re-probe, `stage_h_activation` record, rollback thresholds, post-activation monitoring). Battery `test_stage_g_closure_and_handoff.py` 23/23 ×2 over real repo artifacts; full regression 1543/1543 ×2 consecutive green across 68 modules (1520 + 23, census reconciled). The seal authorizes a HANDOFF CANDIDATE only; nothing provisioned, nothing activated; D-139 remains the sole activation authority. |
| 56 | Dokploy final deployment completion attestation & transition to live wiring — **D-154 (Approved 2026-09-25, owner-directed)**: `dokploy_completion_attestation.py` synthesizes the ENTIRE Dokploy track (Stages B–H) into one unbroken cryptographic continuum and emits the canonical `dokploy.completion_attestation.v1` with the SHA-256 `attestation_digest` — DEP-01 re-verifies every lifecycle link against its OWN engine's checks (Stage C host READY, Stage D manifest⇔envelope binding for stage-e-cutover, Stage E/F bundle hash-verifying with its Stage F owner token, Stage G ACCEPTED + PROBES_ACCEPTED + D-151 triad LAUNCH_EVIDENCE_COMPLETE, D-152 seal STAGE_G_CLOSED digest-recomputing, D-153 activation CUTOVER_EXECUTED digest-recomputing; missing/forged/altered stages refuse by name), DEP-02 asserts ONE manifest SHA-256 across envelope/manifest/bundle/acceptance/probe/seal/activation PLUS byte-exact recomputation of the configuration-digest chain (bundle_hash, acceptance_fingerprint, probe_digest, closure_digest, activation_digest) and the probe-to-acceptance binding, DEP-03 requires the injected chain verifier (real `ControlPlaneEngine.verify_chain()`) to report zero breaks with ALL FIVE stage commitments anchored in the D-112 ledger rows, DEP-04 requires the injected Live-Wiring census to cover every Phase 5–18 entry point (n8n Foundation → Human-in-the-Loop) present+verified+wired and bound to the VERIFIED runtime profile, DEP-05 emits the certificate exactly once per run INCLUDING refusals (which declare INFRASTRUCTURE_INCOMPLETE) — a DECLARATION only, never an execution. Pure core (RULES §35, AST-pinned): injected providers, zero sockets/subprocess/wall clock; deep redaction (D-124) over checks and embedded summaries with public digest commitments restored; the Live-Wiring census is data-minimized to structural fields. Closure report + transition guide `docs/deployment/dokploy-final-completion-report.md` (B→H closure; Live Wiring Phases 5–18 ignition map). Battery `test_dokploy_completion_attestation.py` 38/38 ×2 over the authentic Stage C→H chain (real Stage F gate, real D-149/D-150/D-151/D-152/D-153 producers); full regression 1606/1606 ×2 consecutive green across 70 modules (1568 + 38, census reconciled). The certificate is evidence, not authority — activation, ignition and external connectivity remain owner-gated (D-045/D-139, plan §17/§21.6). Nothing provisioned, nothing activated, nothing ignited. |
| 57 | Phase 5 live wiring ignition & service connectivity verification — **D-155 (Approved 2026-09-26, owner-directed)**: `live_wiring_phase5_igniter.py` live-connects the core services under the D-154 certificate — IGN-01 verifies the `dokploy.completion_attestation.v1` (schema, INFRASTRUCTURE_COMPLETE, byte-exact digest recomputation, Stage E manifest binding, D-112 rooting, zero chain breaks) BEFORE any probe runs (absence/tamper/drift/unrooted ⇒ immediate refusal, zero side-effects, NO probes executed); IGN-02 authenticated PostgreSQL SSOT connectivity via the argv-only `ArgvPsqlTransport` (env-name connection refs, ON_ERROR_STOP, strict timeouts, stderr never echoed) + schema readiness (33 tables / 16 schemas / 28 seed rows) + pooling invariants (headroom 12); IGN-03 Redis PING < 50 ms, noeviction, isolated `phase5:ignition_drill` namespace round-trip (REDISCLI_AUTH stays inside the container namespace); IGN-04 n8n dispatcher readiness through the REAL D-053 contracts (schema validation, HMAC sha256= with an engine-invisible secret per D-045, D-027 idempotency drill round-tripping the injected store — the engine's ONLY write); IGN-05 emits exactly ONE canonical `phase5.live_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned), D-151 argv transports (zero shell/Popen), deep redaction (D-124) with public commitments restored. Report `docs/deployment/phase-5-live-wiring-report.md` (topology, latency benchmarks, provenance, Phase 6 handover). Battery `test_live_wiring_phase5.py` 38/38 ×2 over the authentic Stage C→H chain; full regression 1644/1644 ×2 consecutive green across 71 modules (1606 + 38, census reconciled). Live run PHASE5_IGNITED over the authentic certificate against the engine-local stack (Redis PING 28.6 ms). Ignition evidence is not authority — Phases 6–18 and external connectivity remain owner-gated (D-045/D-139,  plan §17/§21.6); no secrets created or transmitted. |
| 58 | Phase 6 live wiring ignition & Notion workspace sync verification — **D-156 (Approved 2026-09-26, owner-directed)**: `live_wiring_phase6_igniter.py` wires the Notion Workspace Business OS under the D-155 attestation — NOT-01 verifies `phase5.live_wiring_attestation.v1` (PHASE5_IGNITED, canonical-bytes digest recompute MATCHING the D-112 rooting row `phase5_live_wiring_attestation`, manifest binding, intact chain) BEFORE any Notion call (refusals run ZERO probes); NOT-02 authenticates via the REAL canonical contract layer (`canonical/notion_live.py` GET /users/me through the injected transport, 401/403 → Class-E refusal, timeouts typed) and proves token-bucket compliance (12-op burst over the 3/s NotionPacer PACED 0.7→0.1 s, never dropped); NOT-03 verifies the four canonical databases (Product Catalog, Order Pipeline, Marketing Campaigns, Tasks/SOPs) for property names+types+select options+relation integrity against the declared WorkspaceSchema (drift refuses with the offending property named); NOT-04 runs the non-destructive probe (fixed payload → deterministic D-027 idempotency key → create/replay-same-page/read-back/archive, collision refuses, per-step telemetry, workspace left clean); NOT-05 emits exactly ONE canonical `phase6.live_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned), client injected with the transport injected INSIDE it (D-045/D-075), deep redaction (D-124) with public commitments restored. Report `docs/deployment/phase-6-live-wiring-report.md` (schema map, topology, latency metrics, Phase 7 handover). Battery `test_live_wiring_phase6.py` 42/42 ×2 with the phase5 attestation built by the REAL D-155 igniter over the authentic chain; full regression 1686/1686 ×2 consecutive green across 72 modules (1644 + 42, census reconciled). The workspace is verified, not migrated — live credentials and Phases 7–18 remain owner-gated (D-045/D-139, plan  §17/§21.6); the only write is the archived synthetic probe. |
| 59 | Phase 7 live wiring ignition & AI Runtime + Product Manager verification — **D-157 (Approved 2026-09-26, owner-directed)**: `live_wiring_phase7_igniter.py` proves the AI Runtime + PM core loop under the D-156 attestation — AIR-01 verifies `phase6.live_wiring_attestation.v1` (PHASE6_IGNITED, canonical-bytes digest recompute MATCHING its D-112 rooting row `phase6_live_wiring_attestation`, manifest binding, intact chain) BEFORE any provider call (refusals run ZERO provider calls — proven across four failure classes); AIR-02 loads the verified runtime profile (census `runtime_profile_verified` + Phase 5/6 rows present+VERIFIED+WIRED) and checks the repo-real seams (`canonical.ai_runtime` = ENTRY_POINTS[7], `canonical.ai_contracts`, `canonical.vocab`, `canonical.ai_proposal_lifecycle` = ENTRY_POINTS[8]; a mismatch refuses as registry drift); AIR-03 enforces bounded routing — DETERMINISTIC route selection (resolved twice), explicit provider/model allowlist (`mock: (mock-1,)`, unknown ⇒ refusal), max_tokens ≤ 2048, budget ≤ $1.00/cycle, ≤ 4 tool calls, ≤ 2 retries (Class-A transients only), 15 s timeout; AIR-04 runs the NON-DESTRUCTIVE synthetic PM cycle (fixed brief → owner-approved vocabulary alignment (D-031/D-032) → strategy draft through the REAL ModelRouter with `ai_contracts` validation (Backlog-root proposals only, D-060) → content plan skeleton → packaging into the namespace-scoped ScratchStore with per-step START/VOCAB/ROUTE/INFER/VALIDATE/PACK/CLEANUP telemetry and a deterministic SHA-256 summary hash; the ONLY external write is the optional strictly probe-only Notion probe (create/replay-SAME-page/read-back/archive); cleanup mandatory even on abort); AIR-05 emits exactly ONE canonical `phase7.live_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned), injected router/Notion/census, prompts/tool inputs/provider fragments NEVER enter outputs (hashes/counts/verdicts only), deep redaction (D-124) with public commitments restored. Report `docs/deployment/phase-7-live-wiring-report.md` (constraints table, measured trace: mock/mock-1, 45/49 tokens, $0.00, 3.51 ms in-process, summary hash c4cd60975127e8d9…, Phase 8 handover). Battery `test_live_wiring_phase7.py` 45/45 ×2 (phase6 attestation via the REAL D-156 → D-155 → D-154 chain; REAL ModelRouter/MockAiProvider/ai_contracts); full regression 1731/1731 ×2 consecutive green across 73 modules (1686 + 45, census reconciled). The runtime is proven, not deployed — real provider credentials (D-045 owner gate, register row 9), publishing and lifecycle promotion remain owner-gated (D-045/D-139, plan §17/§21.6); cycle cost $0.00, the only writes are the deleted scratch artifact and the archived probe. |
| 60 | Phase 8 live wiring ignition & Instagram Graph API verification — **D-158 (Approved 2026-09-26, owner-directed)**: `live_wiring_phase8_igniter.py` wires the Instagram channel in STRICT PROBE-ONLY mode under the D-157 attestation — IG-01 verifies `phase7.live_wiring_attestation.v1` (PHASE7_IGNITED, canonical-bytes digest recompute MATCHING its D-112 rooting row `phase7_live_wiring_attestation`, manifest binding, intact chain) BEFORE any adapter call (refusals run ZERO adapter calls — proven across four failure classes); IG-02 requires census Phases 5+6+7 present+VERIFIED+WIRED and the repo-real seams (`canonical.instagram_adapter` D-069/D-071, `instagram_contracts`, `instagram_publisher` D-070, `instagram_live` D-072, `publishing.instagram` = ENTRY_POINTS[9]) consistent with the D-154 registry; IG-03 validates the capability profile (required scopes `instagram_basic`/`instagram_content_publish`/`pages_show_list`, token expiry margin ≥ 300 ticks, 401/403 carriers refuse immediately, the REAL GraphUsageTracker refuses at/over the 75% usage warn level, Class-A-only retries ≤ 2); IG-04 runs the NON-DESTRUCTIVE media workflow (caption from the REAL Phase 7 ModelRouter via caption_proposal.v1 → local Class-B `validate_publish_payload` (ratio 4:5 ∈ {1:1,4:5,16:9}, ≤ 2200 chars, ≤ 30 hashtags) → synthetic container IN_PROGRESS→FINISHED through the REAL bounded `poll_until_ready` (≤ 10 polls) → VERIFY audits the adapter call log (ANY publish invocation = SAFETY VIOLATION refusal) + probe state collisions → CLEANUP archives the probe container; per-step START/AUTH/CONTAINER_CREATE/STATUS_POLL/VERIFY/CLEANUP telemetry, deterministic SHA-256 summary hash, captions/ids as hashes only); IG-05 emits exactly ONE canonical `phase8.live_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned — the source never calls publish_container), injected adapter/router, deep redaction (D-124) + the canonical token-marker `redact()`. Report `docs/deployment/phase-8-live-wiring-report.md` (scope matrix, probe trace: create→status→archive NO publish, 2.15 ms, usage headroom 95%, Phase 9 handover). Battery `test_live_wiring_phase8.py` 45/45 ×2 (phase7 attestation via the REAL D-157→D-156→D-155→D-154 chain; REAL MockInstagramAdapter/poll_until_ready/validate_publish_payload); full regression 1776/1776 ×2 consecutive green across 74 modules (1731 + 45, census reconciled). The channel is verified, not opened — zero public publishing ever, no live credentials exist or are requested (D-045/D-071 owner gate), the D-070 publishing path stays behind the owner's activation decision (D-045/D-139, plan §17/§21.6). |
| 61 | Phase 9 live wiring ignition & Telegram Sales/Ingress verification — **D-159 (Approved 2026-09-26, owner-directed)**: `live_wiring_phase9_igniter.py` wires the Telegram conversational channel in STRICT SANDBOX-INGRESS mode under the D-158 attestation — TG-01 verifies `phase8.live_wiring_attestation.v1` (PHASE8_IGNITED, canonical-bytes digest recompute MATCHING its D-112 rooting row `phase8_live_wiring_attestation`, manifest binding, intact chain) BEFORE any adapter call (refusals run ZERO adapter calls — proven across four failure classes); TG-02 requires census Phases 5+6+7+8 present+VERIFIED+WIRED and the repo-real seams (`canonical.telegram_ingress` = ENTRY_POINTS[10], `telegram_contracts` D-073, `telegram_adapter` D-074/D-075, `telegram_publisher` D-076) consistent with the D-154 registry; TG-03 validates the security profile (bot-token `<bot id>:<hash>` form via BOT_TOKEN_RE, simulated getMe, required capabilities getMe/sendMessage/webhook_secret, the webhook shared-secret mechanism PROVEN both directions through the REAL constant-time `verify_webhook_secret_token`, the REAL D-074 RatePacer pacing a per-chat burst 1/s — paced never dropped, 4096-char cap, Class-A-only retries ≤ 2); TG-04 runs the sandbox conversational sales cycle (synthetic update through the REAL webhook path: secret check → `parse_update` dropping profile metadata → `TelegramIngress` D-027 dedup → deterministic intent extraction (order_inquiry/price_inquiry; unknown refuses) → reply from the REAL Phase 7 ModelRouter (caption_proposal.v1) CONSTRUCTED but NEVER dispatched → namespaced collision-refusing SessionStore persistence → adapter-log audit (ANY send* = SAFETY VIOLATION refusal) → mandatory cleanup; per-step START/AUTH/INGRESS_PARSE/INTENT_ROUTE/INFER/STATE_UPDATE/CLEANUP telemetry, deterministic SHA-256 summary hash, ids/texts as hashes only); TG-05 emits exactly ONE canonical `phase9.live_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned — the source contains no send-method calls), injected adapter/router, deep redaction (D-124) + the canonical bot-token `redact()`. Report `docs/deployment/phase-9-live-wiring-report.md` (security matrix, sales-flow trace: adapter calls EMPTY, 0.67 ms, intent order_inquiry, Phase 10 handover). Battery `test_live_wiring_phase9.py` 46/46 ×2 (phase8 attestation via the REAL D-158→D-157→D-156→D-155→D-154 chain); full regression 1822/1822 ×2 consecutive green across 75 modules (1776 + 46, census reconciled). The conversational channel is verified, not opened — zero outbound dispatch ever, no live Telegram credentials exist or are requested (D-045/D-075 owner gate), the D-076 publisher path stays behind the owner's activation decision (D-045/D-139, plan §17/§21.7). |
| 62 | Phase 10 live wiring ignition & Multi-channel Order Orchestration verification — **D-160 (Approved 2026-09-26, owner-directed)**: `live_wiring_phase10_igniter.py` wires the order pipeline in STRICT SANDBOX/DRY-RUN mode under the D-159 attestation — ORD-01 verifies `phase9.live_wiring_attestation.v1` (PHASE9_IGNITED, canonical-bytes digest recompute MATCHING its D-112 rooting row `phase9_live_wiring_attestation`, manifest binding, intact chain) BEFORE any order processing (refusals leave the OMS stack untouched — factory never invoked, proven across four failure classes); ORD-02 requires census Phases 5+6+7+8+9 present+VERIFIED+WIRED and the repo-real seams (`canonical.oms_engine` = ENTRY_POINTS[11], `canonical.oms_contracts` = ENTRY_POINTS[12], `canonical.oms_worker`, `services.sync_engine`) consistent with the D-154 registry (mismatch = registry drift); ORD-03 proves the contracts through the REAL validator — channel origin tagging (telegram/instagram_dm/web_store), deterministic D-081 idempotency keys (SHA-256 over client_order_id; identical replay → skipped_duplicate, conflicting payload → IntegrityError), IRR/IRT currency whitelist, strict-integer money with D-114 ceiling, allowlist-gated discount codes (no discount arithmetic in the money path), Class-A-only retries ≤ 2, out-of-order state edges refused; ORD-04 runs the synthetic multi-item lifecycle (place → replay-dedup → validate → D-082 reserve → PLACED→VALIDATED→CANCELLED with full reservation release) and drives the REAL D-083 fan-out boundary (`FanOutEngine.route`+`.dispatch`, 7 durable receipts) with publisher-less binds (`no_publisher_bound` — structurally incapable of egress) under an EPHEMERAL process-local D-079 lock (the default lock claims keys permanently in live PG / the shared JSON file — 2 recon-claimed rows purged before commit, 4 pre-existing rows untouched); the payment-boundary audit scans the LIVE D-027 event records (any gateway marker = refusal); cleanup deletes the data-minimized scratch artifact (zero residue); per-step START/LOCK/VALIDATE/RESERVE/TRANSITION/EVENT_PROBE/VERIFY/CLEANUP telemetry, deterministic SHA-256 summary hash; ORD-05 emits exactly ONE canonical `phase10.live_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned), injected engine/store/fanout/scratch transports, deep redaction (D-124). Suite-found fix: canonical shims poison sys.path at import time (bare `import tests.…` resolving to legacy `canonical/tests.py`) — all chain builders (phase 6–10 batteries) now evict the poisoned entries; battery runs from the repo ROOT (environment contract). Report `docs/deployment/phase-10-live-wiring-report.md` (locking matrix, lifecycle trace: 36.25 ms cycle, Phase 11 handover). Battery `test_live_wiring_phase10.py` 48/48 ×2 (phase9 attestation via the REAL D-159→…→D-154 chain); full regression 1870/1870 ×2 consecutive green across 76 modules (1822 + 48, census reconciled). The order pipeline is verified, not opened — zero payment boundaries crossed (markers-only payment_status), no production inventory touched (scratch reservations released), no live credentials exist or are requested (D-045/D-139 owner gate, plan §17/§21.8). |
| 55 | Stage H live cutover orchestration & owner activation record — **D-153 (Approved 2026-09-25, owner-directed)**: `stage_h_cutover_executor.py` executes the Stage H handoff under explicit owner authority — H-01 verifies the D-152 closure seal (STAGE_G_CLOSED, digest recomputing, rooted in the D-112 chain), H-02 enforces the fresh unspent Stage F owner token (real gate GO, nonce burned once, TTL window covering the activation tick, draft fingerprint == seal manifest — divergent bindings refuse), H-03 asserts the Dokploy target state (all services running+healthy, restarts ≤ 3, zero unmapped port exposure) via the direct-argv `DokployStateAdapter` (no shell, allow-listed parameters, strict timeouts, deep redaction), H-04 transitions to ACTIVE through the injected transition provider and emits the immutable `stage_h_activation_record.v1` with the SHA-256 `activation_digest`, H-05 watches the critical window and arms the atomic rollback payload (`stage_h_rollback_payload.v1`, Stage E §5 RB-1 shape — a verdict the operator executes, never an engine action; unwatchable windows arm rollback too). ANY refusal aborts with ZERO side-effects (provably no transition invocation) and one audited `CUTOVER_ABORTED` record; public commitments only in ledger copies; signing key and nonce never recorded. Runbook `docs/deployment/stage-h-cutover-runbook.md` (offline token minting/injection, cutover steps, edge-only routing, rollback execution, monitoring). Battery `test_stage_h_cutover_executor.py` 25/25 ×2 through the REAL D-152 closure runner and REAL Stage F gate; full regression 1568/1568 ×2 consecutive green across 69 modules (1543 + 25, census reconciled). Nothing provisioned, nothing activated; the engine never mutates the live stack on its own authority; D-139 remains the sole activation authority. |
| 63 | Phase 11 live wiring ignition & payment gateway/settlement verification — **D-161 (Approved 2026-09-27, owner-directed)**: `live_wiring_phase11_igniter.py` wires the settlement loop in STRICT FAIL-CLOSED DRY-RUN mode under the D-160 attestation — SET-01 verifies `phase10.live_wiring_attestation.v1` (PHASE10_IGNITED, canonical-bytes digest recompute MATCHING its D-112 rooting row `phase10_live_wiring_attestation`, manifest binding, intact chain) BEFORE any gateway call (refusals never construct the gateway or allocate the OMS stack); SET-02 requires census Phases 5–10 present+VERIFIED+WIRED and the repo-real seams (`canonical.oms_engine` = ENTRY_POINTS[11], `canonical.oms_contracts` = ENTRY_POINTS[12], `canonical.orchestration_engine` = ENTRY_POINTS[13], `services.sync_engine`) consistent with the D-154 registry (mismatch = registry drift); SET-03 enforces the payment-safety envelope (`GATEWAY_CAPS = ("sandbox","dry_run","status_query")` — live_charge/unknown caps refused outright, the charge path structurally unreachable in probe mode; deterministic SHA-256 `settlement_key(client_order_id, gateway, amount)`, replay-resistant; strict-integer money ≥ 1 under the D-114 ceiling 10¹² with exact refusal messages; injected timeout/partition/decline faults fail CLOSED, Class-A retries ≤ 2, 15 s timeout); SET-04 runs the dry-run settlement cycle (START/AUTH/CHECKOUT/SETTLE/RECEIPT/EVENT_PROBE/VERIFY/CLEANUP — sandbox charge exactly once, D-027 settlement idempotency proven both directions (identical replay → skipped_duplicate, forged payload → IntegrityError), OMS lifecycle PLACED→VALIDATED→FULFILLING→COMPLETED with the D-084 fulfillment receipt INSIDE the COMPLETED transition ref and receipt-once proven over the succeeded refs (second COMPLETED refused), settlement event through the REAL FanOutEngine with publisher-less binds under an EPHEMERAL process-local D-079 lock, VERIFY sweeps the LIVE store records for money markers (live_charge/auth_code/pan/card_number/gateway_secret) and requires charge_calls == 1, cleanup deletes the scratch artifact with zero residue); SET-05 emits exactly ONE canonical `phase11.payment_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned), injected gateway/engine/store/fanout/scratch transports, deep redaction (D-124). Suite-found security fix: the battery's upstream kwarg renamed `phase10_provider` → `upstream_provider` (the literal token passed the phase-20 entropy sweep's secret-signature heuristic). Report `docs/deployment/phase-11-live-wiring-report.md` (capability/money matrix, settlement trace: 7.3 ms cycle, receipt-once via transition refs, Phase 12 handover). Battery `test_live_wiring_phase11.py` 42/42 ×2 (phase10 attestation via the REAL D-160→…→D-154 chain); full regression 1912/1912 ×2 consecutive green across 77 modules (1870 + 42, census reconciled). The settlement surface is verified, not opened — zero real money movement, no payment provider selected or contacted (owner decisions 10/11 open), no live credentials exist or are requested (D-045/D-139 owner gate, plan §17/§21.8); the only state change is the scratch artifact (deleted before return). |
| 64 | Phase 12 live wiring ignition & shipping/orchestration verification — **D-162 (Approved 2026-09-27, owner-directed)**: `live_wiring_phase12_igniter.py` wires the shipping boundary in STRICT FAIL-CLOSED DRY-RUN mode under the D-161 attestation — SHP-01 verifies `phase11.payment_wiring_attestation.v1` (PHASE11_IGNITED, canonical-bytes digest recompute MATCHING its D-112 rooting row `phase11_payment_wiring_attestation`, manifest binding, intact chain) BEFORE any carrier call (refusals never construct the carrier or allocate the OMS stack); SHP-02 requires census Phases 5–11 present+VERIFIED+WIRED and the repo-real seams (`canonical.orchestration_engine` = ENTRY_POINTS[13] "Shipping" per the D-154 cross-walk, `canonical.oms_engine` = ENTRY_POINTS[11], `canonical.oms_contracts` = ENTRY_POINTS[12], `services.sync_engine`) consistent with the D-154 registry (mismatch = registry drift; the slot-13 cross-walk binding re-asserted defense-in-depth); SHP-03 enforces the shipping-safety envelope (`CARRIER_CAPS = ("sandbox","dry_run","tracking_query")` — live_ship/unknown caps refused outright, the booking path structurally unreachable in probe mode, the provider UNSELECTED per open decision 11; deterministic SHA-256 `shipment_key(client_order_id, carrier_id, parcel_hash)` with `parcel_hash` over weight/dimensions/declared value ONLY — addresses never part of parcel identity; strict-integer parcel invariants: weight ≥ 1 g under the 100 kg ceiling, per-dimension 1..150 cm, declared value ≥ 0 under the D-114 ceiling 10¹², exact refusal messages; injected timeout/partition/refuse/live_ship faults fail CLOSED, Class-A retries ≤ 2, 15 s timeout); SHP-04 runs the dry-run shipping cycle (START/AUTH/CREATE/SHIP/STATE/TRACK/VERIFY/CLEANUP — sandbox label created exactly once with a deterministic derived tracking number and `dry_run: true`, D-027 shipment idempotency proven both directions (identical replay → skipped_duplicate, forged payload → IntegrityError), OMS lifecycle PLACED→VALIDATED→FULFILLING→COMPLETED with the D-084 fulfillment receipt carrying the shipment id INSIDE the COMPLETED transition ref and receipt-once proven over the succeeded refs (second COMPLETED refused), tracking event through the REAL FanOutEngine with publisher-less binds under an EPHEMERAL process-local D-079 lock, VERIFY sweeps the LIVE store records for shipping markers (live_ship/label_secret/auth_code/pan/card_number/carrier_secret) and requires create_calls == 1, cleanup deletes the scratch artifact with zero residue); SHP-05 emits exactly ONE canonical `phase12.shipping_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned), injected carrier/engine/store/fanout/scratch transports, deep redaction (D-124). Report `docs/deployment/phase-12-live-wiring-report.md` (capability/parcel matrix, shipping trace: 54 ms cycle, receipt-once via transition refs with the shipment id, Phase 13 handover). Battery `test_live_wiring_phase12.py` 43/43 ×2 (phase11 attestation via the REAL D-161→…→D-154 chain); full regression 1955/1955 ×2 consecutive green across 78 modules (1912 + 43, the 77 untouched modules still carrying exactly 1912, census reconciled). The shipping surface is verified, not opened — zero carrier bookings, no shipping provider selected or contacted (owner decision 11 open), no addresses anywhere in the probe surface, no live credentials exist or are requested (D-045/D-139 owner gate, plan §17/§21.8); the only state change is the scratch artifact (deleted before return). |
| 71 | Live Wiring program-level completion reconciliation (registry closeout, the program boundary) — **D-169 (Approved 2026-09-28, owner-directed)**: `live_wiring_completion_reconciliation.py` (REC-01..REC-05) re-verifies the WHOLE Live Wiring track in one place — the program-level boundary after D-168 took the final slot. REC-01 re-runs the REAL phase 5–18 battery chain-builders IN ORDER over the REAL Stage C→H chain: the UNBROKEN chain D-154 → … → D-168 re-verified — 14 attestation digests recompute byte-exactly, MATCH their D-112 rooting commitments (anchored by the D-154 certificate row `dokploy_completion_attestation`), each attestation binds its predecessor's digest (no fork, no gap, no reassignment), chain verifier zero breaks over 20 ledger rows; the re-run digests are byte-stable with the governance record (D-165 `4f807900…`, D-166 `a74345de…`, D-167 `048952dc580d9add…`, D-168 `0026f4c94a11872a…`). REC-02 reconciles the FULL-SUITE slot census against the LIVE D-154 `ENTRY_POINTS` registry (slots 5–18, 14 seams, re-read at run time): 12 census rows (5–12, 15–18) present+VERIFIED+WIRED with byte-exact seam matches; slot 14 SEALED CRM-not-needed (D-163 — registry-visible as seal evidence, ABSENT from the census rows, a rebuilt CRM row refuses); slot 18 LOCKED to `canonical.ai_hitl_service` (the load-bearing pin — drift/absence/reassignment refuses). REC-03: fail-closed invariants END TO END — zero durable footprint, the REAL D-027 parity store carrying ONLY `hitl::` rows (zero cross-surface leakage), ZERO human-surface egress (zero reviewer signals, ephemeral vault, no notification channel bound), the egress-marker sweep clean, AST purity across the chain engines (no sockets/network transports anywhere; no process/spawn in the D-168-standard engines — the D-155 n8n CLI health-check subprocess remains a sanctioned injected, timeout-gated transport). REC-04/REC-05: exactly ONE canonical `live_wiring.completion_reconciliation.v1` per run (aborts included) with the SHA-256 `attestation_digest` (deep-redacted, D-124; a second emission aborts the run). Report `docs/deployment/phase-19-reconciliation-report.md` (the re-run digest table, the all-slot census cross-walk, the invariant matrix, the program completion boundary). Battery `test_live_wiring_completion.py` 50/50 ×2 (PASS over the REAL chain re-run; every refusal class; redaction audits; AST purity audits); formal run verdict `PROGRAM_RECONCILED`, attestation digest `c30d3047d28d6c69e4cbdf0cc9738a2a71440d63bab9b55d062ded033007c5d7` (byte-stable), chain digest `97d88f42e826211c011889daef1261ada8f4ee85de57f5486201cb2052b13457`, 17/17 rule checks PASS; full regression 2225/2225 ×2 consecutive green across 84 modules (2175 + 50, the 83 untouched modules still carrying exactly 2175). The reconciliation is a VERIFICATION-ONLY closeout — nothing ignited, nothing opened, zero durable footprint; the Live Wiring program (Phases 5–18) is COMPLETE and this decision is terminal for the track; the engine remains a VERIFIED Launch Candidate; production activation stays owner-gated (D-139 — a separate, explicit, one-time owner decision); provider decisions 10/11 remain open; owner review of the Phase 14–18 completion records (D-164–D-168) closes those phases. |
| 72 | Unified Web Control Plane — **D-171 (Approved 2026-10-03, owner-directed)**: the operational admin dashboard (`docs/decisions/D-171-unified-web-control-plane.md`) — Next.js (App Router) + Tailwind + Shadcn/Radix front end over a DIRECT read-only canonical PostgreSQL connection (D-055), with every mutating action routed through the n8n webhook boundary (D-004/D-155) and Redis for queues/live status; the plane is NEVER an authority — it renders and requests, it does not decide, write the SSOT directly, mint tokens, or activate anything (D-026/D-027/D-139/D-146 preserved). Fail-closed throughout (absent evidence ⇒ UNKNOWN, never green; stale evidence ⇒ STALE; no owner token ⇒ action disabled). Design-system standards mandated by `.claude/skills/ui-ux-pro-max` v2.13.0: strict RTL + Vazirmatn hierarchy (body ≥ 16px, line-height 1.5, Persian numerals in prose and Latin numerals in identifiers/money); WCAG 2.2 AA contrast (text ≥ 4.5:1, large text ≥ 3:1, non-text/icons/borders ≥ 3:1, chart data ≥ 3:1 vs background, focus indicator 2–4px with ≥ 3:1 state contrast, both themes measured independently); semantic color tokens (primary `#1E40AF`, bg-light `#F8FAFC`, bg-dark `#0B0F19`, card-light `#FFFFFF`, card-dark `#111827`, accent/warning `#D97706`, success `#15803D`, destructive `#DC2626`) with MEASURED WCAG ratios recorded in the spec (white text: primary 8.72:1, success 5.02:1, destructive 4.83:1; accent/warning `#D97706` is 3.19:1 on white and therefore NEVER a white-text background — dark text `#0F172A` at 6.59:1 only; muted `#475569`/`#F8FAFC` 7.24:1 and `#94A3B8`/`#0B0F19` 7.47:1; decorative borders `#DBEAFE`/`#F8FAFC` 1.17:1 and `#334155`/`#0B0F19` 1.85:1 are explicitly NON-control borders and must never be the sole border of an input or the sole carrier of state) and zero raw hex in components; touch targets web ≥ 24×24 CSS px or a documented exception (WCAG 2.2 AA), mobile ≥ 44×44 pt (iOS) / ≥ 48×48 dp (Android), ≥ 8px/8dp gap between targets; non-color-dependent semantics (every state carries icon + Persian label + English status code; SVG icons only, emoji-as-icon forbidden; hover never the sole affordance; `prefers-reduced-motion` honored). Six-phase roadmap — Phase 1 Foundation & Scaffold (Next.js, RTL Tailwind, auth, read-only PostgreSQL connection, master layout), Phase 2 HITL Approval Center (card-table over AI decisions, diff drawer, reasoning log rebuilt from D-027 events, one-click actions through the real HITL engine D-168), Phase 3 Telemetry & Gates (live health of the 10 containers, gates V-01..V-10 with explicit PASS/FAIL/UNKNOWN plus evidence, n8n/Redis queue depth and DLQ, failure tracking with D-121 trace context), Phase 4 Inventory & Products (data-dense table, keyset server pagination, inline edit with pre-submit validation, WooCommerce/Notion sync status, D-011 provenance), Phase 5 AI Ops & Shared Memory Hub (Walrus/D-142 memory monitoring shown as NOT_CONNECTED until the owner gate D-045 is passed — never fabricated data, agent observability, token/cost analytics under the D-063/D-127 ceilings), Phase 6 Commerce & Analytics (orders along the D-081 lifecycle, payment gateway logs with zero sensitive card data per D-114/D-124, invoicing in integer Toman per D-010, transactional analytics rebuilt from SSOT events) — Phase 6 stays dry-run until the owner selects the payment (open decision 10) and shipping (open decision 11) providers. Granular page specs: `/dashboard` (KPI strip, V-01..V-10 gate bar, service health, urgent actions, recent D-121 ledger activity), `/hitl-queue` (severity-first card table, filters, detail drawer with diff + reasoning, approve/modify/reject/escalate with second confirmation for irreversible acts and single-winner claim semantics), `/inventory` (Product ID / Variant ID / SKU kept separate per D-015, keyset pagination, inline edit with rollback, sync conflicts explicit), `/automations` (n8n workflow list and run records redacted, queue depth, DLQ, D-052 error classes, signed-webhook activate/deactivate), `/ai-engine` (memory layer status, agent observability, token analytics, D-060 proposal lifecycle), `/orders` (channel-tagged orders, item detail, masked payment log, shipping UNSELECTED, invoice export), `/settings` (accounts/roles, theme and density, thresholds, integration STATUS only with no credentials, D-125 retention and audit export, destructive actions with second confirmation + mandatory ledger record). Boundaries preserved: nothing installed, connected, provisioned, or activated; the existing static `dashboard/` snapshot remains untouched; no live credentials exist or are requested (D-045); production activation stays the sole owner-gated act (D-139); MASTER_PLAN §13 Phase 19 (Custom Internal Tools) is the governing plan anchor and MASTER_PLAN §13 Phase 27 (Optimization) is distinct and unaffected. **AMENDED 2026-10-05 (owner-approved, Dual-View Architecture — D-171 §2.3 + §10):** a single unified panel with DUAL DISTINCT VIEWS instead of a second portal — the DEFAULT **Business Management View** (نمای مدیریت فروشگاه: plain Persian with zero unexplained IT jargon, explanatory tooltips on core cards/tables, a fail-closed aggregate health badge over safe/degraded/down/unknown that exposes no raw HTTP or container detail, HITL review queues, orders, SKU inventory) and a secondary toggleable **Technical Diagnostics Console** (کنسول زیرساخت و عیب‌یابی: full preservation of every Phase 27.1–27.8 asset — container ids, live sidecar probes, latency metrics, HTTP status codes, D-121 trace contexts, redacted raw payloads, and the D-121 audit log stream) — switched by an accessible in-header toggle whose preference persists client-side and defaults to Business on a clean session, with a drill-down from the Business aggregate error badge straight to the matching technical diagnostic entry. Both views share ONE authority boundary and ONE fail-closed regime: the amendment adds a presentation layer and changes no code — sub-phases 27.9–27.14 are PLANNED and unreleased, the plane stays read-only/never-an-authority (D-026/D-027/D-146), no credentials exist or are requested (D-045), and production activation remains the sole owner-gated act (D-139). **RECORDED 2026-10-06 (Phase 27.9–27.10 IMPLEMENTED & VERIFIED, uncommitted — superseding the "PLANNED" status of the 2026-10-05 amendment for 27.9 and 27.10 only):** the dual-view presentation layer is built — 27.9 view state + accessible in-header switcher (pre-paint attribute, client-side persistence, Business default) and 27.10 contextual sidebar — and the owner-authorized implementation deviation is recorded: sidebar visibility is gated in CSS on the pre-paint `data-view-mode` attribute instead of calling `useViewMode()` in JavaScript, so the correct navigation set is on screen in the FIRST paint and the hydration flash of the wrong menu is eliminated; both navigation sets stay in the DOM with the inactive one `display: none` (neither focusable nor exposed to assistive tech), the 27.9 pre-paint bootstrap remains the single state source, every 27.1–27.8 asset and route is preserved (nothing added, renamed or removed), and no credential, connection, authority or write path was introduced. Evidence: `typecheck`, `lint`, `check:contrast` (52/52), `build` (route table unchanged) and `check:live-verdicts` (30/30) all exit 0, with browser-verified view swap (no reload, no flash, zero layout shift), `aria-current` in both shells and the HITL pending badge tracking its own source. 27.11–27.14 remain PLANNED; nothing is committed (owner gate, D-139). **RECORDED 2026-10-06 (Phase 27.11–27.12 IMPLEMENTED & VERIFIED, uncommitted — superseding the "PLANNED" status of the 2026-10-05 amendment for 27.11 and 27.12 only; the sentence above in the preceding 2026-10-06 record is left intact as history per PROJECT_RULES §2.1):** 27.11 delivered the localization + micro-help layer — a dependency-free accessible `Tooltip` (`control-plane/src/components/ui/tooltip.tsx`: opens on hover and keyboard focus, `aria-describedby` wired to `role="tooltip"`, inline SVG per §3.5, token-only) mounted on all five Business sidebar entries, the «صفحهٔ جاری» fallback entry, all seven technical entries and both switcher segments — plus a sweep correcting 114 ezafe renderings across 32 files under `src/` (excluding the protected `src/lib/probes/`), whose six forms stay deliberately untouched; no rendered route contains the old pattern. 27.12 delivered the aggregate Business card on `/dashboard`, `/automations`, `/hitl-queue`, `/orders` and `/inventory`: a new PURE module `control-plane/src/lib/business-summary.ts` derives `BusinessCardModel {id,title,headline,status{tone,label,code},provenance{tone,label,code},metrics,drillDown{label,tip}}` from each page's OWN already-fetched snapshot (no new data source, no fetch, no client state), rendered by `control-plane/src/components/business/business-status-card.tsx` immediately after `PageHeader`. Fail-closed is enforced at RENDER time by `assertBusinessCard`, which throws on any forbidden term (پروب/سایدکار/کانتینر/تلمتری/لجر/HTTP/latency/D-121/SKU/sidecar), an empty string, a zero-metric card, a green state without a live reading, or `unavailable` surfaced as anything other than «بدون داده» — so the render fails closed instead of asserting a false claim; the status ladder evaluates `provenance === 'unavailable'` FIRST (⇒ «بدون داده»/NO_DATA), the worst component state always wins with no averaging, and no card can be green/safe without a LIVE reading. The guard caught a real ordering defect — the live `/automations` route returned HTTP 500 until the NO_DATA short-circuit was hoisted to the top of both the dashboard and automations ladders (the separate `sourceMode === 'LIVE'` requirement was dropped). Counts render in Persian digits (`formatCountFa`/`toPersianDigits` in `src/lib/format.ts`; Latin digits retained only for `HH:MM UTC` timestamps) with zero raw hex — token utilities only. The card is Business-only through the SAME approved pre-paint CSS gate (`[[data-view-mode=technical]_&]:hidden`) — decided before first paint, with no JS read of the view state — so the 27.1–27.8 technical console is byte-identical and fully preserved (isolating the technical TABLES remains 27.13). The drill-down «مشاهده جزئیات زیرساخت و لاگ‌های زنده» calls only `setMode('technical')`: same URL, same scroll position, same page instance (no reload, no navigation), then hands focus to `#main-content` with `preventScroll`. Evidence: `typecheck`, `lint`, `check:contrast` (52/52), `build` (route table unchanged) and `check:live-verdicts` (30/30) all exit 0; all five routes HTTP 200 in the browser with the card present and CSS-gated; zero forbidden jargon in every card; a `CP_TELEMETRY_MODE=MOCK` + all-`*-SCENARIO=bogus` run renders «بدون داده» at 200; `.env.local` restored byte-identically. 27.13–27.14 remain PLANNED and not started; nothing is committed (owner gate, D-139). **RECORDED 2026-10-07 (Phase 27.13 IMPLEMENTED & VERIFIED, uncommitted — superseding the “PLANNED” status of the preceding records for 27.13 only; the sentences above are left intact as history per PROJECT_RULES §2.1):** the technical-asset census and the strict view isolation are built on the SAME approved pre-paint gate — `control-plane/src/components/ui/view-gate.tsx` exports `VIEW_GATE_CLASS` (`[[data-view-mode=business]_&]:hidden` / `[[data-view-mode=technical]_&]:hidden`) plus `<TechnicalOnly>` / `<BusinessOnly>` wrappers that render `display: contents` in their own view (so no box is added and no flex/grid placement changes) and `display: none` in the other (removed from layout, tab order and the accessibility tree), decided entirely in CSS before first paint with no JS read of the view state, so there is no hydration mismatch, no flicker and no layout jump. The census is EXECUTABLE and is this phase’s deliverable: `control-plane/scripts/check-view-isolation.mjs` (dependency-free; needs the dev server; `node scripts/check-view-isolation.mjs [--base-url …] [--dump] [--explain <needle>] [--report <file>]`; exit 1 on any violation) walks each route’s markup exactly as the browser hides it and asserts BOTH directions — the Business view’s readable text, INCLUDING `sr-only` text and every accessible name/`title` (a screen-reader user must not hear an id the sighted user cannot see), contains zero technical assets, AND every declared console asset is still rendered in full — plus census fidelity against a per-route surface manifest (11/11/8/9/10/5/5 gated surfaces per route, `/dashboard`→`/settings`). Result: 7/7 routes, 0 Business-view leaks, every console asset proof intact (`/dashboard` 4/4, `/automations` 5/5, `/hitl-queue` 2/2, `/orders` 1/1, `/inventory` 3/3, `/ai-engine` 1/1, `/settings` 1/1). ASSET CLASSIFICATION RULES frozen by this census (the owner may revise the boundary): a STRUCTURED reference a shop owner actually uses stays readable in BOTH views and is therefore not an asset — the canonical record ids (`ORD-01001`, `HITL-2401`, `P90401`), the merchant SKU code, the `Product ID` column, the store platform’s own name, decision cross-references (D-###) and the mandated English status codes beside their Persian labels (D-171 §3.1); an OPAQUE machine value or a developer surface IS an asset and is console-only — service/container/probe names and probe verdicts, latency and measurement units, HTTP and telemetry readings, gate ids and the gate matrix, taxonomy/source machine codes, WooCommerce integration record numbers, variant UUIDs in BOTH the full and the shortened rendering, trace contexts, redacted payload diffs and reasoning logs, override/write gates, route machine codes, roadmap phase labels, and debug/emergency tooling. The census also found and FIXED six real Business-view leaks instead of documenting them away: a shortened variant key was still readable because only its full form had been gated, the `/orders` KPI strip exposed the `GMV`/`AOV` acronyms (now «ارزش کل فروش امروز» / «میانگین ارزش هر سفارش»), a HITL seed title carried the English word `sweep` (now «پویش خودکار»), `/settings` + `/ai-engine` printed the internal roadmap label `Phase 27.x` (now a console-only `page-phase-ref`), the Persian transliteration «کاننیکال» appeared in the `/orders` section description and the order drawer's item heading (now «مرجع»), and the Latin word `canonical` reached the expanded inventory row's lock note (now «مسیر رسمی و مرجع (D-015)»); matching rules were added to the gate (roadmap phase ref, finance acronyms, shortened opaque key, engineering vocabulary, and the Persian console transliterations «کاننیکال»/«کنونیکال») so each class is ENFORCED on every route instead of asserted once, and the inventory subtitle/caption were reworded to plain Persian now that the Variant ID column is console-only. LIMIT OF THE CENSUS SCRIPT, STATED HONESTLY: drawers and expanded rows exist only after an interaction, so they are not in the initial markup the script walks; they carry the same gates and were verified separately in the browser — technical view shows the inventory expanded row, the order drawer and the HITL drawer in full (identifiers, provenance, payload diff, reasoning log, logical ids, `sha256` and `trace` context), and in the Business view those surfaces are `display: none` with the remaining text clean (the `canonical` leak was found this way). Evidence: `typecheck`, `lint`, `check:contrast` (52/52 pairings), `build` (route table unchanged: `/automations` ƒ, the rest ○) and `check:live-verdicts` (30/30) all exit 0; browser-verified in LIGHT and DARK — Business view 16/16 gated surfaces hidden with the business card visible, console 40/40 (inventory) and 16/16 (dashboard) shown with the card hidden, cumulative layout shift 0.014 across view + theme switching, console clean (React DevTools / HMR / font-preload notices only). 27.14 remains PLANNED and not started; nothing is committed (owner gate, D-139). **RECORDED 2026-10-07 (Phase 27.14 IMPLEMENTED & VERIFIED — the dual-view arc 27.9–27.14 is COMPLETE, uncommitted; the preceding records are left intact as history per PROJECT_RULES §2.1):** the final gate ran against the same 27.13 working tree without reverting or weakening any isolation mechanism, pre-paint gate or contrast verification, and nothing was bypassed. REGRESSION: `typecheck` exit 0, `lint` exit 0 with ZERO warnings, `check:contrast` 52/52 with 0 violations, `check:live-verdicts` 30/30, `build` exit 0 with an unchanged route table (`/automations` dynamic, the rest static), and `node scripts/check-view-isolation.mjs` 7/7 routes / 0 Business-view leaks / every console proof intact (4/4, 5/5, 2/2, 1/1, 3/3, 1/1, 1/1). ZERO-FLASH EVIDENCE: the served HTML is `<html lang="fa" dir="rtl" data-theme="light" data-view-mode="business">` (the mandated default) plus an INLINE, SYNCHRONOUS bootstrap in `<head>` (358 chars before `<body>`, not async/defer/module) that reads `control_plane_view_mode` and writes `dataset.viewMode` inside try/catch with a fail-closed fallback to business, so the correct view is on screen in the first frame; hard reload in each mode matched the stored value with the switcher's `aria-pressed` already correct and COLD-LOAD CLS = 0 (0 layout-shift entries, DCL 120 ms), and the keyboard toggle produced CLS = 0 with no reload (beforeunload 0, page instance retained, URL and scrollY unchanged). ACCESSIBILITY: all seven routes audited in BOTH modes x BOTH themes — 0 Business leaks per route with 16/11/8/20/40/5/5 gated surfaces hidden and the same counts revealed in the console; a real Tab/Shift+Tab walk on `/inventory` (skip link, BUSINESS, TECHNICAL, theme toggle, sidebar) stopped only on visible stops with a 2px focus ring and NEVER inside a gated subtree; the 5–11 focusables that exist inside hidden gated subtrees cannot take focus at all (programmatic focus() probe on every route, no leak); the switcher is a `role="group"` labelled «انتخاب نمای صفحه» whose `aria-pressed` segments are described by `role="tooltip"` help via `aria-describedby`, and a polite live region announces «نمای مدیریت فروشگاه فعال است» / «کنسول زیرساخت فعال است». SECURITY / FAIL-CLOSED: no cookie, no iframe, no `CP_*` environment name and no credential/secret/token VALUE anywhere in the document; `localStorage` holds exactly `control_plane_view_mode` + `cp-theme` and `sessionStorage` is empty (the temporary audit runner was removed and re-verified); with the sidecar down the Business view of `/automations` reads «بدون داده (NO_DATA)» with no endpoint, error, stack-trace or socket signature in the Business text, and the dev-server log records every request at 200 with no error line. RESIDUAL EXPOSURE, CLASSIFIED AND STATED: loopback probe-source URLs (`127.0.0.1:8088/health/…`, published ports such as 55432->5432) appear only inside the GATED console provenance markup and therefore in the SSR payload that console is built from — they are console diagnostics with no credential and no environment-variable name, so they are classified as assets, not secrets; stripping them from the payload would be a data-flow change and was deliberately NOT made in this hardening phase. ROUTING: `/webhooks`, `/logs`, `/webhooks/foo` and `/logs/2026` all return 404 (strictly non-routable) while the seven canonical routes return 200. BUNDLE / DEPENDENCIES: the production `.next/static` is 880 KB across 16 JS chunks (723,830 bytes of chunk JS) with ZERO new dependencies — the `package.json` and lockfile diffs are empty and every added import specifier is internal (`@/…`); the entire dual-view feature adds 41,663 bytes of TypeScript source in six small modules. LIMITATION, STATED HONESTLY: a numeric pre-27.9 bundle baseline could not be produced because Turbopack rejects the symlinked `node_modules` in an out-of-tree worktree, so the delta is BOUNDED BY SOURCE rather than measured; the absolute figures above are the measurement. Everything remains uncommitted (owner gate, D-139). **RECORDED 2026-10-07 (Phase 27 commit & push reconciled — superseding the “uncommitted (owner gate)” status in this row for Phase 27; the dated sentences above are left intact as history per PROJECT_RULES §2.1):** the owner authorized the atomic commit and the push, so the whole dual-view arc 27.9–27.14 is COMMITTED at `68b8d5b` («feat(control-plane): complete Phase 27 dual-view isolation and quality gate (27.9–27.14)», 48 files changed, +2772/−291, 7 new files) and PUSHED to `origin/main` (fast-forward `a609513..68b8d5b`, `git push` exit 0, confirmed server-side by `git ls-remote` → `refs/heads/main = 68b8d5b`); the working tree was clean before and after, `control-plane/.env.local` stayed byte-identical (md5 `5f5baf66…`) and ignored, and `package.json`/lockfiles were untouched and are absent from the commit, with no credential, secret or key material in the diff — that remains the D-045 boundary. STATUS LOGS: the `uncommitted` markers in `TODO.md` (roadmap heading, the six sub-phase headings, the Epic 27 heading, and the per-phase evidence lines) now read “committed in `68b8d5b`” or carry an explicit superseded pointer, while the D-171 spec records keep their dated wording and are superseded by this clause for Phase 27. REMAINING OWNER GATES (D-139): production activation, any provisioning or live credential, and owner review of each phase completion record — the commit decision itself is closed. Nothing else changed: no business logic, no route, no dependency, no schema. **RECORDED 2026-10-07 (Same-Signal Gates milestone — the full-system verification audit's gap closures; the dated sentences above are left intact as history per PROJECT_RULES §2.1):** OWNER RULING (Mohammad) — `SKU` (شناسه کالا / Stock Keeping Unit) is **approved canonical commerce vocabulary, not IT jargon**, and is permitted in the Business view's cards AND tables; it was therefore removed from the `assertBusinessCard` jargon guard in `control-plane/src/lib/business-summary.ts` (every other term — پروب/سایدکار/کانتینر/تلمتری/لجر/HTTP/latency/D-121/sidecar — remains forbidden, so the fail-closed guard is unchanged in force) and promoted into an explicit, owner-controlled `BUSINESS_TERMS` allowlist in `control-plane/scripts/check-view-isolation.mjs`, which stays the single place to widen what the census accepts as readable in the Business view. The same milestone closed the audit's test-signal gap under PROJECT_RULES §41 (an absent environment SKIPs with a descriptive reason; it never FAILs): the previously unregistered `check:view-isolation` npm script is now declared in `control-plane/package.json` as `node scripts/check-view-isolation.mjs --base-url http://localhost:3000`; `local/tests/test_phase21_qa.py` guards its two live-PostgreSQL pins (`test_live_pg_abort_leaves_no_succeeded_row`, `test_live_pg_slot_lock_race_key_isolation`) with a TCP availability probe on the canonical 127.0.0.1:55432 port; and `local/tests/test_stage_e_cutover.py` guards `test_clean_tree_reports_go_not_dirty` on the shipped `launch_attestation.stack_up()`, so a stopped Docker stack reports a named SKIP (BAC-001/MON-001 evidence absent, not failed) instead of a spurious `NO_GO` failure. EVIDENCE: `typecheck`, `lint`, `check:contrast` (52 enforced pairings, 0 violations), `check:live-verdicts` (30/30) and the newly registered `npm run check:view-isolation` (7/7 routes, 0 Business-view leaks, every console proof intact) all exit 0; `local.tests.test_ladder` 46 tests OK (skipped=3, explicit env reasons), `local.tests.test_phase21_qa` 22 tests OK (skipped=2, named reasons), `local.tests.test_stage_e_cutover` 16 tests OK (skipped=1, named reason) — the same three suites returned exit 1 before the guards. Each guard was proven CONDITIONAL, not a constant: the PostgreSQL probe returns False on the stopped 55432 port and True against a listening port, and the Docker guard returns False with the stack down and True when `stack_up()` is forced true. REPO STATE: the audit also found the `68b8d5b` push claim superseded — HEAD and `origin/main` are both `2a5b912` (docs-only commits `695e033` and `2a5b912` followed the feature commit, which remains an ancestor; no force push, no divergence). No architecture, workflow, route, schema, dependency or authority boundary changed; nothing is activated or provisioned and the D-045/D-139 gates stand. **RECORDED 2026-10-07 (native `npm test` unit-test surface — the final gap the full-system audit raised; the dated sentences above are left intact as history per PROJECT_RULES §2.1):** the control plane's pure logic is now covered by a real `npm test` (`feat(control-plane)` commit) under the owner's zero-external-bloat directive. TOOLING FACT, RECORDED BECAUSE IT DROVE THE DESIGN: the runtime is **Node 20.16.0** (no built-in TypeScript support — stripping lands in 22.6) and **no `tsx`/`ts-node`/jest/vitest exists** in the project, so the test surface is built entirely on installed tooling — `control-plane/tsconfig.test.json` compiles the test graph with the already-present `tsc` into the gitignored `.test-build/`, and the first-party loader `control-plane/test/register.mjs` + `control-plane/test/alias-resolver.mjs` (only `node:module`, 27 lines, no dependency) resolves the `@/…` path alias and states the ESM format that the Next-owned `package.json` cannot; no dependency was added, only the `test`/`test:build` scripts and a `.test-build/` ignore entry. COVERAGE — 3 suites, **89 tests / 89 pass / 0 fail / 0 skipped**: (1) the render-time guard `assertBusinessCard` accepts `SKU` and the mandated English status codes and rejects پروب/سایدکار/کانتینر/تلمتری/لجر/HTTP/latency/D-121/sidecar, empty text, a metric-less card, a green status without a LIVE reading, and unavailable data reported as anything other than «بدون داده»; (2) the fail-closed precedence ladder of all five cards — a NO_DATA source outranks every component state (the ordering defect the guard caught on the live `/automations` route is now pinned), mock data can never be green, the worst state wins with no averaging, and the newest-order instant and Persian-digit counts are deterministic; (3) the deterministic formatter layer and the frozen view-gate contract (both gate strings, the `data-view-gate`/`data-surface` census hooks, `display: contents`, children/className passthrough, and no cross-view gate leak) verified through both wrapper hops. HARDENING IN THE SAME COMMIT: the card guard now also rejects cutover gate ids (`V-01`…`V-10`) — the census already classifies them as console-only assets, so a gate id on a Business card is a leak the card guard had not covered. EVIDENCE THAT THE SUITE HAS TEETH (not merely green): deleting `سایدکار` from the forbidden set and moving the NO_DATA short-circuit below the component states each turned the suite red (88/89), and after restoring the source byte-identically (md5 `d081dcb9…`) it returned 89/89 with `npm test` exit 0. LIMIT, STATED HONESTLY: these are pure-logic pins — they render no DOM and mount no React component, so anything that depends on real rendering/visibility remains with the executable browser census (D-171 Phase 27.13) and not with this runner. Regression on the committed tree: `typecheck`, `lint`, `check:contrast` (52/52), `check:live-verdicts` (30/30), `check:view-isolation` (7/7 routes, 0 leaks) and `build` (route table unchanged) all exit 0. Nothing is activated or provisioned; the D-045/D-139 owner gates stand unchanged. **Container manifest (2026-10-08, owner-authorized G-1):** the control plane now has a materialized image definition — `control-plane/Dockerfile` + `.dockerignore`, a dependency-free `/api/health` probe route, and `output: 'standalone'` — built and verified under a read-only rootfs with `cap_drop: ALL` as non-root (98.8 MB unique layers; all routes and the health endpoint serving). It is the read-only surface's own image; no Stage D slot was added (see the D-141 row). The image still needs a registry push and a digest-pinned reference before any deployment. **Deployable Route A manifest (2026-10-08):** `docs/deployment/dokploy-control-plane.compose.yaml` carries the control plane as a separate Dokploy application — Stage D's hardened posture mirrored key-for-key, zero published ports, fail-closed `${VAR:?}` variables, verified by executing it (healthy, `/api/health` ok, non-root). It currently pins the LOCAL-ONLY image digest because no registry credentials exist here; the registry push and the digest substitution are the remaining owner grant (see the D-141 row). **Route A manifest validation gate (2026-10-08).** The plane's Route A manifest is now guarded by an automated fail-closed gate, `local/scripts/validate_route_a_manifest.py` (+ `local/tests/test_route_a_manifest_gate.py`), which reads `docs/deployment/dokploy-control-plane.compose.yaml` and pins the plane's deployment invariants: read-only rootfs, non-root `1000:1000`, cap_drop ALL, no-new-privileges, bounded resources, zero published ports and no volumes, `edge`-only attachment, strict `${VAR:?}` injected variables individually proven fail-closed, a `/api/health` healthcheck through `node -e`, no `CP_*_SCENARIO` mock switch, and an immutable digest-pinned image — with the current local-only digest classified as a `LOCAL_FIXTURE` and refused by `--require-deployable` because it is not a published OCI manifest digest. The gate is refused-proofed by nine negative mutations (read_only removed, published port added, mutable tag, non-strict variable form, root user, cap_drop removed, memory limit removed, volume added, healthcheck repointed), each refused with its own specific finding, with a companion check that every mutant still resolves. Verified: gate **10/10 OK**, D-116 suite **38/38**, staging-manifest suite **26/26**, default rc=0 / `--require-deployable` rc=1. No Stage D slot or F-3 change, no registry credential, no deployment — the plane remains read-only and never-an-authority (D-026/D-027/D-146), and the registry push is still the outstanding owner grant (D-139). **Route A gate wired into the standard battery + container hardening verified (2026-10-08).** The gate is now a first-class member of the canonical battery — no CI or pre-commit system exists to integrate with, so the integration point is `unittest discover`, and `local/tests/test_route_a_manifest_pipeline.py` proves the wiring: discovery collects the gate suite, the gate is executed as an operator runs it in default local-fixture mode (rc=0, VALID), the deployable requirement stays opt-in (only `--require-deployable` refuses the local fixture, rc=1), and no automatic surface passes that flag, each claim with its own sensitivity control. Container hardening was verified against the Route A manifest in local mode with the plane's own image: running, healthy, restart_count 0, non-root `1000:1000`, read-only rootfs (`touch /app/probe` refused), all capability sets zero (`cap_drop: [ALL]`), `no-new-privileges`, 512 MiB / 1.0 CPU ceilings, **zero host port bindings**, tmpfs `/tmp` only, clean boot (0 error/warn lines), `/api/health` 200 `no-store` `{"status":"ok"}`; teardown removed container and network with zero residue and the pre-existing stacks untouched. Route A suites 14/14, D-116 suite 38/38. The plane stays read-only and never-an-authority (D-026/D-027/D-146); the registry push remains the outstanding owner grant (D-139). **RECORDED 2026-10-08 (Phase 27.7 — AI Ops & Shared Memory Hub, D-171 §4 Phase 5 / §5.5): IMPLEMENTED & VERIFIED, uncommitted (owner gate D-139). The last unwired route `/ai-engine` now renders the five mandated surfaces — shared-memory status, agent observability, token/cost analytics, AI proposal drafts and the crossing-control constraints — with NO provider call, NO credential and NO memory connection. Vocabulary is taken from the canonical modules rather than invented (`ai_tasks.py` task types, `ai.observe.v1` stages, D-127 resources/windows, D-064 lifecycle states, the canonical `aiprop` durable id form) and money is integer micro-USD mirroring the canonical 1e-6 precision. A deterministic mock provider (`moment`-free fixed literals) with four scenarios plus `assertAiOpsConsistency` — a build-time fail-closed guard that refuses an unconnected layer reporting namespaces or counts, a half-measured route or token row, a success rate or pressure that does not derive from its inputs, a price outside the canonical tariff table, a proposal whose decision instant disagrees with its state, an enabled control without a provider call path, and a summary disagreeing with its rows. HONEST LIMITS: the canonical schema records pipeline stages and has no tool-calling registry (no tool list is invented); the canonical tariff prices only the free deterministic mock provider, so cost reads 0.000000 USD and the D-127 allowance is metered in tokens with the canonical 0.8 soft ratio deciding the warning; no live seam exists, so `sourceMode` is MOCK. The D-142 boundary is intact and visible: the layer shows **NOT_CONNECTED** with no namespaces and no counts (never a fabricated zero) and all three crossing controls (`RUN_AGENT_ROUTE`, `QUERY_MEMORY`, `CONNECT_MEMORY_LAYER`) are disabled with their own reasons. VERIFIED: `npm test` 119/119 (89 + 30 negative-first cases), `typecheck` rc=0, `lint` rc=0 zero warnings, `check:contrast` 52/52, `check:live-verdicts` 30/30, `check:view-isolation` 7/7 routes / 0 Business-view leaks / 8/8 console proofs on `/ai-engine` (12 gated surfaces), `build` rc=0 with an unchanged route table, D-116 security 38/38; browser-verified on the production standalone artifact in both views with a working switcher, persisted preference and zero page-level horizontal overflow. Nothing installed, connected, provisioned or activated; no credential exists or is requested (D-045/D-139 preserved). |
| 70 | Phase 18 live wiring ignition & HITL service (registry slot 18 — the final ignition) — **D-168 (Approved 2026-09-27, owner-directed)**: `live_wiring_phase18_igniter.py` ignites the Human-in-the-Loop service (`canonical.ai_hitl_service`, D-068 review inbox over the D-105/D-106/D-108 ledger engine) in STRICT DRY-RUN mode under the D-167 attestation — THE LOAD-BEARING SLOT-18 PIN (`ENTRY_POINTS[18] = canonical.ai_hitl_service` per the D-154 cross-walk, the binding Phase 17 asserted, now taken; drift/absence/reassignment refuses). HIT-01 verifies `phase17.notification_wiring_attestation.v1` (PHASE17_IGNITED, canonical-bytes digest recompute MATCHING its D-112 rooting row `phase17_notification_wiring_attestation`, manifest binding, intact chain) BEFORE any engine call (refusals never construct the engine); HIT-02 requires census Phases 5–12 + 14 + 15 + 16 + 17 present+VERIFIED+WIRED (slot 14/CRM NOT a census row — D-163) and the repo-real seams consistent with the D-154 registry; HIT-03 enforces the HITL contracts through the REAL validators (the ticket-shape gate fail-closed — missing fields, illegal queue/role vocabularies, CLAIMED-without-reviewer, PENDING-with-reviewer, D-114 bounds; the ReviewAction gate fail-closed — EXPIRED is NEVER a reviewer action (sweep-only), MODIFIED requires a payload_override dict, role:/agent: mock refs only, D-114 feedback bounds; the lifecycle edge matrix closed with terminals exitless; the deterministic escalation ladder any→ops, ops→owner, publisher→owner, owner→escalation); HIT-04 runs the synthetic five-ticket review cycle over the REAL HitlEngine on the REAL D-027 parity store with the EPHEMERAL in-process vault and NO reviewer-notification channel bound (analyst-boundary ingestion — DISPATCHED_TO_HITL insights → INSIGHT_REVIEW idempotently via `analyst:{insight_key}`, the D-166/D-167 handover edge; atomic claim discipline — wrong role refused, exactly one claimant wins, a second claimant loses; human-only resolutions — APPROVED, MODIFIED with durable payload_override, re-resolve refuses, an EXPIRED reviewer action refuses Class-B; the escalation LOOP — deterministic role elevation, a fresh elevated PENDING child re-queued idempotently, resolved APPROVED under the elevated role; the deterministic expiration sweep from an INJECTED pure clock evaluator — EXPIRED reachable ONLY from the sweep, no wall clock; 5 malformed payloads refused Class-B with ZERO durable rows; the D-108 tamper-evident chains verified per ticket; egress-marker sweep clean; the store carrying ONLY `hitl::` rows; zero-residue cleanup; `_EphemeralHitlVault` injected — the D-079 hazard bypassed — with a by-class FAIL-CLOSED refusal of any durable vault at VERIFY, battery-proven with a fully functional file-backed vault); HIT-05 emits exactly ONE canonical `phase18.hitl_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned), injected store/vault transports, deep redaction (D-124). Report `docs/deployment/phase-18-live-wiring-report.md` (contracts/policy matrix, review trace: 110 ms, program-completion boundary). Battery `test_live_wiring_phase18.py` 44/44 ×2 (phase17 attestation via the REAL D-167→…→D-154 chain; direct contract probes); full regression 2175/2175 ×2 consecutive green across 83 modules (2131 + 44, the 82 untouched modules still carrying exactly 2131, census reconciled). The HITL surface is ignited, not opened — no human-notification or dashboard emitter exists and none may be bound until an owner-gated phase explicitly injects one; zero reviewer signals, zero durable footprint, no live credentials exist or are requested (D-045/D-139 owner gate, plan §17/§21.8); the only state change is the scratch artifact (deleted before return). Slots 5–18 are ALL dispositioned (slot 14 closed CRM-not-needed, D-163); the Live Wiring program-level completion reconciliation is the next milestone. |
| 69 | Phase 17 live wiring ignition & notification engine verification — **D-167 (Approved 2026-09-27, owner-directed)**: `live_wiring_phase17_igniter.py` verifies the Notification Engine (D-089–D-092) in STRICT DRY-RUN mode under the D-166 attestation. REGISTRY DEVIATION (recorded per the D-160 precedent): the phase tasking named slot 18 = notification engine, but the D-154 cross-walk binds slot 18 to `canonical.ai_hitl_service` (HITL) and the notification surface carries no dedicated slot — the engine was verified exactly as asked while slot 18 was NOT reassigned (NTF-02 asserts the slot-18 registry fact and refuses drift; battery-proven both directions). NTF-01 verifies `phase16.analyst_wiring_attestation.v1` (PHASE16_IGNITED, canonical-bytes digest recompute MATCHING its D-112 rooting row `phase16_analyst_wiring_attestation`, manifest binding, intact chain) BEFORE any engine call (refusals never construct the engine); NTF-02 requires census Phases 5–12 + 14 + 15 + 16 present+VERIFIED+WIRED (slot 14/CRM NOT a census row — D-163) and the repo-real seams (`canonical.notification_engine`, `canonical.notification_contracts`, `canonical.notification_worker`, `services.sync_engine`) importable and consistent with the D-154 registry; NTF-03 enforces the notification contracts through the REAL validator (contact-metadata gate fail-closed — EMAIL w/o `subject`, SMS w/o `phone_ref`, WEBHOOK w/o `endpoint_ref` refuse Class-B BEFORE any queueing; 7 templates × 4 channels; the invalid-class matrix with named reasons; the DETERMINISTIC D-090 dedup identity over (recipient, channel, template, logical event_key); the PURE priority policy — quiet hours 22–07 defer, CRITICAL bypass, frequency caps from the durable ledger; D-092 outcomes stable); NTF-04 runs the synthetic six-notification cycle over the REAL NotificationEngine on the REAL D-027 parity store with the EPHEMERAL in-process claim backend and NO dispatch transport bound (enqueue → durable QUEUED via the exactly-once vault claim; dispatch idempotency — same-alert retry durably DUPLICATE_BLOCKED, the loser never dispatches; NORMAL in the quiet window durably POLICY_DEFERRED, CRITICAL bypasses; late-transient terminal stickiness holds DELIVERED; durable status view rebuilt from store data alone — zero drift; 6 invalid notifications refused with ZERO durable rows; the DLQ trigger at contract level — permanent_failure → FAILED, `dlq.item_admitted.v1` enqueued through the same gates; egress-marker sweep clean; zero-residue cleanup; `_EphemeralNotificationLocks` injected — the D-079 hazard bypassed — with a by-class FAIL-CLOSED refusal of any durable backend at VERIFY, battery-proven with a fully functional file-backed backend); NTF-05 emits exactly ONE canonical `phase17.notification_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned), injected store/lock transports, deep redaction (D-124). Report `docs/deployment/phase-17-live-wiring-report.md` (contracts/policy matrix, cycle trace: 93 ms, registry-deviation record, Phase 18 handover). Battery `test_live_wiring_phase17.py` 44/44 ×2 (phase16 attestation via the REAL D-166→…→D-154 chain; direct contract probes); full regression 2131/2131 ×2 consecutive green across 82 modules (2087 + 44, the 81 untouched modules still carrying exactly 2087, census reconciled). The notification surface is verified, not opened — no channel adapter is bound and none may be until a wiring phase explicitly injects one behind the D-091 boundary; zero email/SMS/push/webhook egress, zero durable footprint, no live credentials exist or are requested (D-045/D-139 owner gate, plan §17/§21.8); the only state change is the scratch artifact (deleted before return). |
| 68 | Phase 16 live wiring ignition & analyst service verification — **D-166 (Approved 2026-09-27, owner-directed)**: `live_wiring_phase16_igniter.py` wires the AI Business Analyst (registry slot 17) in STRICT DRY-RUN mode under the D-165 attestation — ANL-01 verifies `phase15.analytics_wiring_attestation.v1` (PHASE15_IGNITED, canonical-bytes digest recompute MATCHING its D-112 rooting row `phase15_analytics_wiring_attestation`, manifest binding, intact chain) BEFORE any engine call (refusals never construct the engine); ANL-02 requires census Phases 5–12 + 14 + 15 present+VERIFIED+WIRED (slot 14/CRM NOT a census row — D-163) and the repo-real seams (`canonical.analyst_engine` = ENTRY_POINTS[17] "AI Business Analyst" per the D-154 cross-walk, `canonical.analyst_contracts`, `canonical.analyst_worker`, `canonical.analytics_engine` = ENTRY_POINTS[16], `services.sync_engine`) consistent with the D-154 registry (mismatch = registry drift; the slot-17 cross-walk binding re-asserted defense-in-depth); ANL-03 enforces the analyst contracts through the REAL validator (10 invalid-request classes refused Class-B with named reasons BEFORE any durable write — D-102/D-114; the DETERMINISTIC SHA-256 insight identity over (category, sorted correlation_keys, sorted metric_refs) — identical evidence in different order ⇒ the same key, a changed key ⇒ a different key; the lifecycle edge matrix closed — 6 legal edges, 6 illegal refusals, terminals exitless; the D-104 HITL boundary structural — HIGH/CRITICAL severity or a state-mutating payload is non-auto-acceptable BY CONSTRUCTION); ANL-04 runs the synthetic four-insight cycle over the REAL AnalystEngine on the REAL D-027 parity store with an INJECTED PURE evaluator (START/AUTH/PROPOSE/EVALUATE/BOUNDARY/SUPERSEDE/LEDGER/INVALID/VERIFY/CLEANUP — evidence-keyed dedup: an identical-evidence re-propose under a different incidental insight_id is a durable DUPLICATE with exactly one dedup audit row; pure evaluation applied durably with double evaluation refusing not_evaluable; the D-104 boundary driven both ways: HIGH auto-accept structurally refused → dispatched to HITL, LOW auto-accepted, a state-mutating payload at LOW severity also refused; supersede from the HITL queue while a terminal insight refuses supersede; chain-of-thought integrity: the durable rationale rebuilds from D-027 events alone as generated → evaluated → dispatched_to_hitl → superseded; 4 invalid requests refused with ZERO durable rows added; the sandbox-marker sweep over the durable event stream (api_key/llm_provider/openai/anthropic/data_lake/credential markers); zero-residue cleanup; `_EphemeralVault` injected — insert/get/set_status/all_insights parity with `_JsonVault` at ZERO durable footprint — with VERIFY refusing any non-ephemeral vault by class, battery-proven with a fully functional foreign vault); ANL-05 emits exactly ONE canonical `phase16.analyst_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned), injected store/vault transports, deep redaction (D-124). Report `docs/deployment/phase-16-live-wiring-report.md` (contracts/boundary matrix, analyst trace: 83 ms cycle, D-104 proven both ways, Phase 17 handover). Battery `test_live_wiring_phase16.py` 44/44 ×2 (phase15 attestation via the REAL D-165→…→D-154 chain; direct contract probes); full regression 2087/2087 ×2 consecutive green across 81 modules (2043 + 44, the 80 untouched modules still carrying exactly 2043, census reconciled). The analyst surface is verified, not opened — insights reach DISPATCHED_TO_HITL but no HITL service is wired yet (Phase 17 ignites exactly that consumption edge); zero LLM/AI-provider contact (the evaluator is injected and pure), zero data-lake reads (mock D-142-shaped fixtures), zero durable footprint, no live credentials exist or are requested (D-045/D-139 owner gate, plan §17/§21.8); the only state change is the scratch artifact (deleted before return). |
| 67 | Phase 15 live wiring ignition & analytics engine verification — **D-165 (Approved 2026-09-27, owner-directed)**: `live_wiring_phase15_igniter.py` wires the analytics read-side (registry slot 16) in STRICT EPHEMERAL DRY-RUN mode under the D-164 attestation — ANA-01 verifies `phase14.scheduling_wiring_attestation.v1` (PHASE14_IGNITED, canonical-bytes digest recompute MATCHING its D-112 rooting row `phase14_scheduling_wiring_attestation`, manifest binding, intact chain) BEFORE any engine call (refusals never read the event stream); ANA-02 requires census Phases 5–12 and 14 present+VERIFIED+WIRED (slot 14/CRM NOT a census row — D-163) and the repo-real seams (`canonical.analytics_engine` = ENTRY_POINTS[16] "Analytics" per the D-154 cross-walk, `canonical.analytics_contracts`, `canonical.analytics_worker`, `canonical.scheduling_engine` = ENTRY_POINTS[15], `canonical.orchestration_engine` = ENTRY_POINTS[13], `services.sync_engine`) consistent with the D-154 registry (mismatch = registry drift; the slot-16 cross-walk binding re-asserted defense-in-depth); ANA-03 enforces the analytics contracts through the REAL contracts module (windowing from the EVENT's own recorded instant — never the clock, D-085 — with the D-114 64-char bound and named unknown-window refusals; the D-087 classifier proven pure over the durable ref payload only: publication published/failed, order placed, dual-metric COMPLETED transitions (completion + revenue_minor), CANCELLED orders, in-flight/metric-less refs to None; rollup math with counts accumulating and revenue summing through deterministic finalize/merge; the D-088 `window_hash` report identity — same inputs ⇒ same hash, a different cursor ⇒ a different hash); ANA-04 runs the synthetic six-event cycle over the REAL ProjectionEngine with the injected events_source adapter (START/AUTH/INGEST/IDEMPOTENT/FLAG/REBUILD/REPORT/VERIFY/CLEANUP — incremental fold consumes 5 metrics and advances the cursor 0→16; daily/hourly/monthly buckets fold the same events (revenue 450,000 minor daily and monthly); re-consume after the advance is a no-op (exactly-once); a malformed metric payload (unparsable occurred_at) is QUARANTINED with a payload hash — the raw payload never stored — and NEVER advances the cursor (D-085 flag-never-guess, cursor held); rebuild() from zero BYTE-MATCHES the incremental rollups (incremental == full replay, zero drift, D-086); the D-088 idempotent report hash generated; the egress-marker sweep over the aggregates; zero-residue cleanup; `_EphemeralCursorStore` injected behind a FAIL-CLOSED ENTRY GATE refusing any non-ephemeral cursor backend BEFORE any engine work — battery-proven with a fully functional foreign store that passes every data check and is still refused by class); ANA-05 emits exactly ONE canonical `phase15.analytics_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned), injected source/store transports, deep redaction (D-124). Report `docs/deployment/phase-15-live-wiring-report.md` (contracts/aggregate matrix, analytics trace: 71 ms cycle, incremental == replay with malformed quarantine, Phase 16 handover). Battery `test_live_wiring_phase15.py` 44/44 ×2 (phase14 attestation via the REAL D-164→…→D-154 chain; direct contract probes); full regression 2043/2043 ×2 consecutive green across 80 modules (1999 + 44, the 79 untouched modules still carrying exactly 1999, census reconciled). The analytics read-side is verified, not opened — read-only, in-process, ephemeral: no warehouse, no external analytics platform, no vendor imports, no wall clock, zero durable footprint, campaign ids as hashes only, no live credentials exist or are requested (D-045/D-139 owner gate, plan §17/§21.8); the only state change is the scratch artifact (deleted before return). |
| 66 | Phase 14 live wiring ignition & scheduling engine verification — **D-164 (Approved 2026-09-27, owner-directed)**: with slot 14 dispositioned CRM-not-needed (D-163), `live_wiring_phase14_igniter.py` ignites registry slot 15 "Marketing Automation" in STRICT DRY-RUN mode under the D-162 attestation — SCH-01 verifies `phase12.shipping_wiring_attestation.v1` (PHASE12_IGNITED, canonical-bytes digest recompute MATCHING its D-112 rooting row `phase12_shipping_wiring_attestation`, manifest binding, intact chain) BEFORE any calendar call (refusals never construct the engine or the store); SCH-02 requires census Phases 5–12 present+VERIFIED+WIRED (slot 14 NOT required — D-163) and the repo-real seams (`canonical.scheduling_engine` = ENTRY_POINTS[15] per the D-154 cross-walk, `canonical.scheduling_contracts`, `canonical.scheduling_worker`, `canonical.orchestration_engine` = ENTRY_POINTS[13], `services.sync_engine`) consistent with the D-154 registry (mismatch = registry drift; the slot-15 cross-walk binding re-asserted defense-in-depth); SCH-03 enforces the scheduling contracts through the REAL validator (7 post-rejection classes with named reasons, deterministic SHA-256 idempotency keys over (content_ref, sorted targets, scheduled_for), pure 15-minute slot-bucket arithmetic — same-bucket keys collide cross-post never cross-platform — and pure due semantics, clock-free throughout); SCH-04 runs the synthetic scheduling cycle over the REAL SchedulingEngine on the REAL D-027 parity store (START/AUTH/SCHEDULE/SLOTS/TRANSITIONS/FANOUT/CALENDAR/VERIFY/CLEANUP — identical re-schedule → retried, conflicting payload under the same post_id → IntegrityError, a same-(platform,bucket) post is a durable SLOT_CONFLICT rejection, reschedule claims NEW slots first + supersedes old with the ledger keeping the row + the freed slot re-claimable, SCHEDULED→DUE→CANCELLED with terminal immutability (cancel AND reschedule on CANCELLED refuse), the due-notification event through the REAL FanOutEngine with publisher-less binds under an EPHEMERAL process-local D-079 lock, the calendar view rebuilt from DURABLE events alone matching the driven lifecycle exactly (zero drift), the publish-marker sweep over the LIVE store records (live_dispatch/webhook_secret/auth_code/pan/card_number/carrier_secret) plus a refusal of any non-ephemeral slot backend, zero-residue cleanup; `_EphemeralSlotLocks` = claim/supersede/history parity with `_JsonSlotLocks` at ZERO durable footprint); SCH-05 emits exactly ONE canonical `phase14.scheduling_wiring_attestation.v1` per run (aborts included) with the SHA-256 `attestation_digest`. Pure core (RULES §35, AST-pinned), injected store/lock/fanout transports, deep redaction (D-124). Report `docs/deployment/phase-14-live-wiring-report.md` (contracts/slot matrix, scheduling trace: 60 ms cycle, drift-free durable calendar, Phase 15 handover). Battery `test_live_wiring_phase14.py` 44/44 ×2 (phase12 attestation via the REAL D-162→…→D-154 chain; direct contract probes); full regression 1999/1999 ×2 consecutive green across 79 modules (1955 + 44, the 78 untouched modules still carrying exactly 1955, census reconciled). The scheduling surface is verified, not opened — the probe envelope is plan/slot_query/calendar_view with NO dispatch capability, zero dispatches, zero durable lock claims, no channel egress, no wall-clock reads, no live credentials exist or are requested (D-045/D-139 owner gate, plan §17/§21.8); the only state change is the scratch artifact (deleted before return). |
| 65 | CRM-not-needed confirmed; registry slot 14 disposition — **D-163 (Approved 2026-09-27, owner-directed)**: the MASTER_PLAN §13 conditional ("a separate CRM only if WooCommerce + Notion + n8n are insufficient") is formally resolved NEGATIVE — the three pillars are shipped AND live-wiring verified (WooCommerce D-034–D-045 + the HMAC fail-closed `commerce.sync_orchestrator` facade per dokploy-plan §32, Notion D-156, n8n D-155) and no governance document records any CRM capability gap. Registry slot 14 resolves to the EXISTING `commerce.sync_orchestrator` facade; no separate CRM is built or ignited; no further build phase for slot 14. The D-154 certificate is unaffected (its DEP-04 census already reported slot 14 present+verified+wired structurally). The program proceeds directly to slot 15; no live credentials, no CRM vendor selection, no new infrastructure (D-045/D-139 preserved). |
| 43 | Optional deployment-management layer (Dokploy) — **D-141 (Approved 2026-09-20)**: governed, documentation-first integration plan (`docs/deployment/dokploy-plan.md` + deployment/DR/exit runbooks) for an optional, replaceable deployment layer anchored to the open Phase 4 G1 hosting gate; authority boundaries preserved (approvals stay in the Phase 19 chain + D-139 burn tokens; ledger integrity stays in D-125 verified-freeze; readiness stays in D-137/D-138); staged adoption A–H with per-stage owner authorizations; Stage A architecture & repository assessment complete (plan §20) — stages B–H PLANNED, per-stage owner authorization required; nothing installed or deployed. **Phase B reconnaissance amendment (2026-10-07, append-only per PROJECT_RULES §2.1; zero-mutation — no manifest, config, env or source file changed):** an owner-directed (Mohammad) infrastructure reconnaissance re-validated the Stage B record with live evidence and audited what Stage B never covered. **Anchor reconciliation:** the directive's cited sections (`MASTER_PLAN.md §Phase B`, `TODO.md §Phase B`, `DECISIONS.md §Infrastructure & Deployment`) **do not exist as headings** — `Phase B` matches 0 lines across the four governance files; the operative anchors are `MASTER_PLAN.md` §13 *"Dokploy Deployment Integration"* (line 868, *"Stage B VERIFIED"*), this D-141 record (line 3390) and ledger row 43, reported rather than silently substituted (§2 step 10/§4). **Manifest inventory:** 7 artifacts present (`docker-compose.yml`, `compose.staging.yml`, `compose.prod.yml`, `dokploy_compose_template.yaml`, `docker-compose.dokploy.yaml`, `stage_d_fingerprint.envelope`, the two provisioning `.env.example` contracts); **no `Dockerfile` and no `.dockerignore` anywhere in the repository**; ingress uncommitted **by design** under the vendor-neutral gateway-attach contract. **Fail-closed proven live:** `validate_staging_compose.py` rc=0 (6 deploy secrets proven refusing, digest pins, exposure model, network isolation, volumes, 30-var contract) and `validate_dokploy_runtime.py --gate` rc=0 (10 refusal cases, `GATE VERIFIED`). **Recorded caveats (not repaired):** the `wordpress` healthcheck is a constant-true no-op; the `media` healthcheck (`mc ready local`) probably cannot converge because `mc` is absent from the MinIO server image — unverifiable locally, flagged *needs verification*; `restart: unless-stopped` restarts on exit, not on health failure. **Ranked gaps:** **G-1 (High)** the D-171 control plane has no container manifest, no health route and no `output: 'standalone'` → blocks any Dokploy deployment **of the control plane** (it does not block the existing Stage B stack); **G-2 (High)** the rendered Stage D manifest carries placeholder digests and is not deployable as-is (regeneration also invalidates the Stage E fingerprint binding, by design); G-3 no `.dockerignore` (a future build context would sweep in `.env.local` — a D-045 hazard, not a leak); G-4 ingress uncommitted by design; G-5/G-6 the healthcheck caveats; G-7 no health-based restart; G-8 the rendered manifest still carries the template's "TEMPLATE, not a deployable manifest" header; G-9 no sidecar service entry, so staging renders fail-closed. **Topology boundary recorded:** the Stage B stack (WordPress/MySQL/canonical PostgreSQL/n8n/MinIO) and the Stage D target (`app-orchestrator`/`postgres-ssot`/`redis`/`telemetry-circuit`) are **mutually exclusive as written** — `stage_d_compose_generator.py` fails any service-set drift, so serving both needs a topology decision that does not exist on disk yet. **Gates re-run, all exit 0:** `npm test` 89/89, `typecheck`, `lint`, `check:contrast` (52/52), `check:live-verdicts` (30/30), `check:view-isolation` (7/7, 0 leaks), `build`. **No fix applied** — G-1 is an architecture decision reserved to the owner (§3/§4) and the remainder are out-of-scope manifest mutations during a zero-mutation reconnaissance; deliverable is `docs/deployment/dokploy-deployment-readiness-report.md`. Zero-mutation confirmed by re-hashing all 13 audited artifacts identically, `control-plane/.env.local` (md5 `5f5baf66…`) included. Gates still open and unchanged: production activation, any provisioning or live credential, owner review of each phase completion record (D-139/D-045). **Stage B local-stack repair amendment (2026-10-07, append-only per §2.1; commit `e09e83d`):** the amendment above flagged the `media` healthcheck (`mc ready local`) as *probably non-converging, needs verification*; direct experiment **corrects its premise and confirms a real defect elsewhere**. `mc` **is** present in `minio/minio:latest` (`/usr/bin/mc`, RELEASE.2025-08-13T08-35-41Z) and `mc ready local` converges **rc=0** («The cluster 'local' is ready») off mc's **compiled-in default `local` alias** → `http://localhost:9000` (no config file on a clean container; `MC_CONFIG_DIR=/tmp/.mc`). The true failure condition is a **read-only rootfs**: mc must create its config dir on first use, so under `read_only: true` the probe returns **rc=1 forever** (`Unable to save new mc config. mkdir /tmp/.mc: read-only file system`) — the posture `compose.prod.yml` gives `media`, making **that** manifest's probe permanently non-converging (**confirmed**, superseding *needs verification*), while the writable local stack never exhibited it. Repaired **in the local manifest only** per the owner's scope (`local/infra/docker-compose.yml`, D-054; the D-171 control-plane container setup untouched and no new dependency added): the probe is now `curl -fsS /minio/health/live`, verified healthy through Docker's own health engine under both a writable and a `--read-only` rootfs. **Infra-gated verification completed (local-first, D-053):** Colima was started (Docker 29.5.2), the 5-service stack came up **5/5 healthy** with every published port loopback-only (canonical-db `127.0.0.1:55432`, media `19000/19001`), `apply_schema.py` applied the five schemas, and the previously-SKIPped pins became real PASSes — `test_phase21_qa` **22/22 OK, 0 skipped** (both `test_live_pg_*`) and `test_stage_e_cutover`'s **clean-tree GO pin ok** on a clean tree at `e09e83d`. Both D-138 DR legs are now assessable and **RECOVERED — EV-BAC-001 positive** (transactional ≈4 s; decision-ledger ≈100 s, 2392-row chain `be6f4bab…`, off-host copy attested), **clearing BAC-001**; **MON-001 stays open**. Baseline gates unchanged at rc=0 (`npm test` 89/89, `typecheck`, `validate_staging_compose.py` VALID, `validate_dokploy_runtime.py --gate` GATE VERIFIED). **Carried forward un-repaired by design:** the same probe remains at `compose.staging.yml:156` (converges — no `read_only`) and `compose.prod.yml:205` (**confirmed non-converging**); propagating the repair to staging/production needs its own owner authorization, and G-1…G-9 otherwise stand. **Follow-up (2026-10-08, append-only; commits `e09e83d` + `874f3e4`) — full local battery closure.** After the host runtime was lost and restarted, the environment was re-probed rather than assumed: Colima `Stopped` → `colima start --runtime docker` (server/client 29.5.2/29.8.0), `docker compose -f local/infra/docker-compose.yml up -d` rc=0 → **5/5 healthy** within ~25 s, `engine-local-minio` healthy via the **repaired** probe (`failingstreak=0`; `/minio/health/*` → 200), all 5 published ports loopback-only, PostgreSQL 16.15 on `127.0.0.1:55432`, `apply_schema.py` rc=0 **idempotently against a persisted volume**. The canonical battery `python3 -m unittest discover -s local/tests -p "test_*.py"` then ran to completion: **`Ran 2452 tests in 3074.863s` — 2451 pass / 1 fail / 0 skipped / 0 errors.** **Zero skips** is the substantive result: 26 `stack_up()`-gated modules plus the live-PG and Docker-daemon gates all executed against live infrastructure (**23 live classes**), and the previously-skipped pins are real PASSes — `test_live_pg_abort_leaves_no_succeeded_row`, `test_live_pg_slot_lock_race_key_isolation`, and the **clean-tree GO pin** `test_clean_tree_reports_go_not_dirty` **ok on the clean committed tree at `874f3e4`** (with its negative twin also ok). **The lone failure is pre-existing and outside this workstream:** `test_full_security_sweep_clean` fails because the D-116 sweep (`local/canonical/security_worker.py:397`) scans `local/tests` and books `import socket` at `test_phase21_qa.py:147` (the `_live_postgres_available()` probe) as a `network_socket` finding, while tolerating the harness's 62 `import subprocess` uses in its `test_tooling` bucket; `entropy`, `bounds` and `channel_isolation` are clean. The flagged line is present **verbatim at `c43a996`** (predating this workstream; introduced by `d7febff`) and this workstream's diff touches **0 `.py` files**, so the result is independent of the repair and of the live stack. Reclassifying test-harness socket use is a **security-policy semantics** change referred to the owner (§4/§42); the assertion was **not** weakened. The earlier battery interrupted at marker 1105 was **incomplete, not green** (it had not reached test index 1395) and is superseded. Regression gates re-verified rc=0: `npm test` 89/89, `typecheck`, `validate_staging_compose.py` VALID, `validate_dokploy_runtime.py --gate` GATE VERIFIED. Still open: `MON-001`, the `compose.prod.yml:205` non-converging media probe, the D-116 classification ruling, and production activation (D-139). **Closure (owner ruling 2026-10-08):** the «D-116 classification ruling» left open in the paragraph above was issued — `network_socket` inside `local/tests/` is now tolerated harness tooling alongside `subprocess`, with `network_library` explicitly excluded and canonical code proven unchanged (see the D-113–D-116 register row, line 6288). Stage B consequence: `test_full_security_sweep_clean` — the sole failure of the 2452-test battery — now passes (`test_phase20_security` 33/33 OK rc=0), so the local battery is green end to end; `MON-001` and the `compose.prod.yml:205` media probe remain open. **Container spec authored (2026-10-08, specification only — no manifest committed).** `docs/deployment/control-plane-container-spec.md` specifies the G-1 artifact with measured evidence: base `node:20-alpine` 46.8 MiB pinned to the multi-arch OCI **index** digest `sha256:fb4cd12c…` (amd64/arm64 children verified against the registry), a standalone payload of 49 MB + 880 KB static against 501 MB of `node_modules`, and that payload proven to serve all 8 routes under `read_only: true` + `cap_drop: ALL` + `no-new-privileges` as non-root, with a `node -e fetch` healthcheck reaching healthy through Docker's health engine. **Blocking seam finding:** Stage D renders exactly four digest-pinned slots and fails the whole render on a leftover `{{…}}` (`unresolved template slots remain — fail closed`), and `edge` attachment is exclusive to `app-orchestrator` (F-3) — so a control-plane service cannot be added by editing the template alone, and doing so also amends edge exclusivity. Route A (separate Dokploy application mirroring Stage D's posture) is recommended and keeps the pinned four-slot lineage untouched; Route B (extend Stage D) needs an explicit owner ruling. Open: authorize `control-plane/Dockerfile` + `.dockerignore`, add `/api/health` (no route handlers exist today), decide Route A vs B, and decide the unused 27 MB sharp trim. **G-1 authorized and executed (2026-10-08) — Route A, the separate Dokploy application.** The owner released the container-architecture decision, and the spec was materialized without touching Stage D: no fifth slot, no generator change, no F-3 amendment. Added `control-plane/Dockerfile` (three stages; base pinned to the multi-arch OCI **index** digest `sha256:fb4cd12c…`; lockfile-only deps layer; `USER node`; `EXPOSE ${PORT}`; `node -e` healthcheck with no shell-utility dependency), `control-plane/.dockerignore` (excludes `node_modules`/`.next`/`.test-build` and every `.env*`, D-124), a dependency-free `/api/health` route (`force-dynamic`, `{"status":"ok"}`, `no-store`), and `output: 'standalone'`. **Measured:** `docker build` succeeds; **98.8 MB of unique layers**, **293 MB on disk** sharing the 193.8 MB base — the spec's §7.1 budget table was corrected in place (it had mixed a compressed 46.8 MiB base figure with unpacked payload figures and under-stated the footprint ~3×). Hardened run (`--read-only --cap-drop ALL` `--security-opt no-new-privileges:true -u node`) served `/` 307 + all seven pages 200 + `/api/health` 200 with `no-store`, as **uid=1000(node)**, with `touch /app/x` refused (Read-only file system) and the built-in healthcheck reaching **healthy** (rc=0 ×5, failingstreak=0) through Docker's own engine. Gates: `npm test` 89/89, `typecheck` rc=0, D-116 security suite 38/38. **Still open:** image not pushed to a registry (a deployable, digest-pinned reference does not exist yet), the Route A compose/application manifest is not authored, probes remain unwired, sharp trim undecided. **Deployment-environment inspection + Route A manifest (2026-10-08).** Discovery returned **Case B — no registry credentials in this environment**: `~/.docker/config.json` has zero auth entries and no credential helper, `GITHUB_TOKEN`/`GH_TOKEN`/`CR_PAT`/`DOCKERHUB_TOKEN`/`DOCKER_PASSWORD`/`REGISTRY_TOKEN`/`GHCR_TOKEN` are all unset, no `gh` CLI, and the repository configures no staging host or registry endpoint (Stage D injects images at deploy time; its rendered manifest still carries placeholder digests). No secret value was read or printed. Nothing was pushed: the image stays local and the new manifest pins its LOCAL-ONLY digest (`control-plane@sha256:90ea787726cc…`, Docker's local `RepoDigest` = the config digest), with the `ghcr.io/mohammadmahan/control-plane@sha256:<push digest>` reference documented as the substitution; the push is blocked on a **missing owner grant**, not on code. `docs/deployment/dokploy-control-plane.compose.yaml` materializes Route A (separate Dokploy application; Stage D untouched — no fifth slot, no F-3 amendment) mirroring Stage D key-for-key: `read_only`, `cap_drop: [ALL]`, `no-new-privileges:true`, `user: "1000:1000"`, `mem_limit: 512m`, `cpus: 1.0`, zero published ports, no volumes, bounded tmpfs, `node -e fetch /api/health` healthcheck, `edge`-only network, ingress absent by design (G-4). Strict `${VAR:?}` refs only — `docker compose config` **refuses** rc=1 without the image/probe variables and renders with them; 15 structural assertions pass; and the manifest was executed as written (`docker compose up -d`) reaching **healthy**, in-container `/api/health` → `{"status":"ok"}`, `uid=1000(node)`, `docker port` empty, teardown clean. Repo validators re-run green (`validate_staging_compose.py` VALID, `validate_dokploy_runtime.py --gate` GATE VERIFIED), though the former is hard-coded to `compose.staging.yml`, so no repo validator covers an arbitrary manifest. Gates: `npm test` 89/89, `typecheck` rc=0, D-116 suite 38/38. **Route A manifest validation gate (2026-10-08).** The gap recorded in the deployment-inspection amendment above — *"no repo validator covers an arbitrary manifest"* — is closed by a new, narrowly scoped gate rather than by stretching the Stage B validator: `local/scripts/validate_route_a_manifest.py` reads `docs/deployment/dokploy-control-plane.compose.yaml` and only that file, and `validate_staging_compose.py` was **NOT** extended (it stays hard-coded to `local/infra/compose.staging.yml`, so its green run remains no evidence about Route A). It resolves the manifest through `docker compose config` (client-side; exit 2 — never a silent pass — when the docker CLI or compose plugin is missing) and pins the approved Route A invariants: R-A1 schema; R-A2 each of `CONTROL_PLANE_IMAGE`/`CP_PROBE_ENDPOINTS`/`CP_PROBE_TOKENS` declared in the strict `${VAR:?reason}` form AND individually forced to refuse resolution when absent (three independent drop re-resolutions, so a declared-but-not-required variable is caught); R-A3 zero published ports, no volumes, `edge`-only; R-A4 read_only, non-root `1000:1000`, cap_drop ALL, no-new-privileges, an explicit restart policy, bounded `mem_limit` (>0, ≤2 GiB) and `cpus` (>0, ≤4); R-A5 the healthcheck targets `/api/health` via `node -e` and is refused if it depends on wget/curl; R-A6 the image must be immutable (`@sha256:` + 64 lowercase hex) — a mutable tag refused, and a reference with no registry host classified `LOCAL_FIXTURE`, valid for local development only and refused by `--require-deployable`, because a local `RepoDigest` is never evidence of a published OCI manifest digest; R-A7 no `CP_*_SCENARIO` in the deployed environment. **Proof the gate has teeth (not merely green):** `test_route_a_manifest_gate.py` → Ran 10 / OK / rc=0 in 3.1 s over nine negative mutations of the real manifest text (read_only removed, published port added, mutable tag image, non-strict variable form, root user, cap_drop removed, mem_limit removed, volume added, healthcheck repointed) — each refused with its own specific finding — plus a companion assertion that every mutant still resolves (so each refusal proves the weakened invariant, not an unparsable file) and a mutation helper that asserts the text actually changed; the positive path, the `--require-deployable` refusal, acceptance of a registry-pinned digest, refusal of a mutable `--image` value, and the 0/1/2 CLI exit codes are pinned as well. Operator-mode re-runs: default rc=0 (with an explicit NOTE that the local fixture is **not** published-digest evidence), `--require-deployable` rc=1 REFUSED. Directly relevant existing suites green: D-116 `test_phase20_security` **38/38 OK** and `test_deployment_staging_manifest` **26/26 OK**. The Stage D generator, its four digest-pinned slots and `edge` exclusivity (F-3), the registry credentials surface, the Dokploy server configuration and the live probe wiring are **unchanged** — no architectural deviation, no owner ruling required. Still open: the registry credential grant, Traefik routing labels (G-4), unwired probes, `MON-001`, the `compose.prod.yml:205` media probe, and production activation (D-139). **No image was published and no deployment was attempted.** **Route A gate wired into the canonical battery + container hardening verified (2026-10-08).** Automation reconnaissance found **no CI and no pre-commit framework** here (no `.github/`, GitLab/CircleCI/Jenkins config, `Makefile`, `justfile` or `.pre-commit-config.yaml`; `.git/hooks/` holds only `.sample` files), so nothing new was invented — the gate is wired into the canonical battery (`python3 -m unittest discover -s local/tests -p "test_*.py"`), which a **load-only** discovery proves already reaches it (**2467 tests / 485 classes**, the gate's 10 among them). `local/tests/test_route_a_manifest_pipeline.py` is the explicit wiring: it pins the discovery census, executes the gate as an operator does in default local-fixture mode (rc=0, `VALID`, the explicit local-fixture NOTE, no `=== REFUSED`), pins that the standard run stays green for fixture, local-style and registry-style references **without** the flag while `--require-deployable` alone refuses the fixture (rc=1), and requires that no automatic surface (battery test files, installed git hooks, `control-plane/package.json` scripts) passes the boundary flag — both claims carrying their own sensitivity controls so no result is vacuous. **Deployment boundary, stated rather than invented:** **no Route A release/deployment script exists** (the Stage C–H chain targets the Stage D stack; there is no root-level runner), so the flag has no automated host today; the recorded contract is that a future Route A release script must call the gate with `--require-deployable`. **Container hardening verification (local mode, the manifest executed as written, pinned to the verified local fixture digest):** container running with restart_count 0 and health `healthy` (failing_streak 0, five consecutive healthcheck exits 0); `Config.User=1000:1000`, `ReadonlyRootfs=true`, `CapDrop=[ALL]`, `SecurityOpt=[no-new-privileges:true]`, `Privileged=false`, 512 MiB / 1.0 CPU ceilings, `PortBindings={}`, no binds, tmpfs `/tmp` only, a single `edge` network; runtime `uid=1000(node)`, `touch /app/probe` refused (Read-only file system), all four capability sets `0000000000000000`, `/api/health` 200 with `no-store` and `{"status":"ok"}`; **zero host port bindings** (`docker port` empty); clean boot (0 error/warn lines); teardown left 0 containers / 0 networks / 0 volumes with the pre-existing stacks still healthy. Suites: Route A **14/14**, D-116 **38/38**. **Correction:** the previous record's append helper ran twice and duplicated the gate paragraph in rows 43/72; removed by a strict rebuild proven to change only those two lines, with the text preserved exactly once. Constraints held: no registry push, no credential/host/token requested or injected, and the Stage D generator, topology tuples, F-3, registry credentials and Dokploy configuration untouched. Still blocked: the registry grant, Traefik labels (G-4), unwired probes, `MON-001`, `compose.prod.yml:205`, and production activation (D-139). |
| 42 | Launch readiness, Go/No-Go attestation & controlled activation — **D-137–D-140 (Approved 2026-09-19, all six owner rulings applied)**: canonical versioned control matrix over the nine MASTER_PLAN launch domains with fail-closed states (missing/stale evidence is never a pass); deterministic pure Go/No-Go evaluator with commit+config-bound attestation hashing (GO necessary but not sufficient); controlled activation state machine (preflight → dry run → canary → observation → promotion → rollback) with one-time owner-approval tokens, canary ceilings, kill-switch, and reconciliation-preserving rollback; launch verification battery + canonical evidence pack — candidate, never silent live activation.
| 41 | Full system test & E2E failure/recovery ladder — **D-133–D-136 (Proposed 2026-09-18)**: pure 10-stage end-to-end conductor over declared stage envelopes with unbroken D-121 trace context and zero schema mutation; deterministic chaos ladder at every boundary (channel outage, AI budget refusal, media fault, lock contention, payment-verify failure) asserting exact D-052 classes, breaker engagement, exact-ledger rollback, and replay-to-completion recovery; automated state reconciliation (outbox replay, stranded-lock sweeps, compaction recovery, crash-restart from durable stores only); full-spectrum offline-hermetic + live-PG E2E battery with zero-skip acceptance gates.
| 40 | Vendor lock-in & neutral portability — **D-129–D-132 (Approved 2026-09-18)**: provider-neutrality contract with token-accounting write-through and conformance harness; storage/database parity boundaries (BackendPair harness, MediaStoreContract, AST-enforced SQL portability); pluggable channel-adapter interchange protocol with hot-swap registry and workflow-isolation AST rule; portability & port-swapping verification battery.
| 39 | Resilience & cost optimization — **D-125–D-128 (Approved 2026-09-18)**: deterministic retention/compaction with verified-freeze archives (state-based eligibility, attestation-verified snapshots, fail-closed teardown, hardening_audit manifests, declared indexes + keyset reads — tamper-evidence NEVER weakened); a shared resilience envelope (D-052-bound retry policy with logical backoff, budgeted executor, psql transport concurrency ceiling with deterministic fast-fail); platform resource-budget envelopes extending D-063 semantics (≥80% warn / 100% pre-dispatch refusal, per_run/per_logical_day windows, green/yellow scopes, single consumption ledger with AI write-through); and a chaos × compaction × quota verification battery. |
| 73 | Fashion E-Commerce & Social Publishing track — roadmap adoption — **D-172 (Approved 2026-10-10, owner-directed scope expansion)**: the owner expanded project scope to a full Fashion & Apparel commerce stack and adopted `docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md` as the **authoritative single source of truth / execution plan** for the **E-Commerce & Social Publishing** track (companion record `docs/decisions/D-172-fashion-ecommerce-roadmap.md`; referenced from MASTER_PLAN §13/§16 and TODO §Forward previews). Six phases: **P1** fashion catalog core in PostgreSQL (categories with self-referential subcategories; products with slug, base_price/discount_price in integer Toman, description_raw/description_html, fabric_type, season, DRAFT/PUBLISHED/ARCHIVED status; product_variants carrying sku, color_name/color_hex, size, stock_quantity, price_override, is_active; product_images optionally variant-scoped with display_order/is_primary; orders / order_items / customers with the PENDING-PAID-PROCESSING-SHIPPED-CANCELLED status set, payment_ref_id, shipping_address and tracking_code); **P2** mobile-first merchant admin (multi-image uploader with auto-compression and aspect-ratio locking, colors x size-range matrix generator auto-creating variant rows, raw-text or voice-transcript input for AI ingestion, inline stock/price grid editing without page refresh, threshold low-stock badges, order status transition dropdowns, tracking-code entry triggering the buyer SMS, printable packing slip, percentage and fixed-amount coupons with expiry and minimum spend); **P3** customer storefront on Next.js Server Components (hero + story-style category circles, featured/new-arrival/best-selling carousels, faceted filtering by size/color/price/availability with infinite scroll or responsive pagination, PDP with swipeable zoom gallery, color selector driving the primary image, size selector disabling out-of-stock variants, cm size-chart modal, slide-over cart, phone-OTP one-step checkout with shipping-method selection); **P4** fashion AI engine (prompt pipeline over fabric_type/season/title/raw notes producing Instagram captions with Luxury/Casual/Trendy tone presets, Telegram announcement text, SEO meta description and web copy, plus category/season hashtag-trend intelligence); **P5** multi-channel social automation (Telegram image group + formatted caption + inline buy-button keyboard via n8n pipeline or Bot API; Instagram Graph API container publishing with a peak-hours scheduling queue); **P6** payment/notification/launch (Iranian payment gateway adapter with callback verification and idempotent order update, SMS adapter for OTP/order-confirmation/tracking, containerized build verification on the local stack plus staging readiness and production cutover checklist). The roadmap additionally records the derived contract set AC-1..AC-10 (catalog write, publication event, copy generation, distribution enqueue, Telegram publish, Instagram publish, storefront read, checkout/payment, notification dispatch, fulfilment update) and the cross-cutting UI/UX requirements (RTL Persian-first, semantic-token Tailwind + Shadcn/Radix, WCAG 2.2 AA, Persian numerals with Latin only for identifiers and money, fail-closed empty states, mobile-first tap targets, server-rendered storefront). **Boundaries preserved, unchanged:** this decision adopts a PLAN and grants NO execution authority — nothing provisioned, installed, connected or deployed; zero live credentials exist or are requested (D-045); production activation remains the sole owner-gated act (D-139); the engine/plane is never an authority (D-026/D-027); zero-leak redaction (D-114/D-124); integer Iranian Toman (D-010); canonical order lifecycle and idempotency (D-081..D-084); notification seam (D-089..D-092); channel publishers reused rather than duplicated (D-069..D-072, D-073..D-076, D-077..D-080); provider-neutral portability retained (D-129..D-132). **Open owner sub-decisions recorded, NOT silently resolved (PROJECT_RULES §2.10/§4), each still requiring its own owner ruling with the existing decision standing meanwhile:** (a) catalog SSOT — the roadmap's products/product_variants/orders schema against **D-003** (WooCommerce = ecommerce SSOT) and D-034..D-048 (mapping/sync contract): projection over that SSOT, replacement of it, or a parallel store; (b) **Supabase vs D-055** canonical PostgreSQL — hosting of the one canonical database, or a second database (which would violate the single-SSOT rule), with the D-053 local-first promotion model still binding; (c) **Drizzle/Prisma vs the existing canonical data layer** — a single recorded owner of schema definitions and migrations; (d) provider selections still open: payment (open decision 10), shipping (open decision 11), SMS provider (new), AI provider (open decision 9); (e) storefront media storage under the existing D-049/D-056 media direction, kept swappable (D-129..D-132). No phase is started by this decision; no code, schema, manifest, dependency or environment file was changed. **AMENDED 2026-10-10 (owner rulings on the recorded sub-decisions — append-only, the paragraph above is left intact as history per PROJECT_RULES §2.1):** **G-1 RESOLVED** — the native PostgreSQL/Supabase schema in `docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md` is the **sole Authoritative Single Source of Truth (SSOT)** for the Fashion E-Commerce track; **D-003** (WooCommerce = ecommerce SSOT) and the legacy D-034–D-048 sync patterns are **SUPERSEDED for that track only** — the D-003 row is annotated in place with a pointer (never rewritten), every non-fashion surface stays governed by D-003 unchanged, nothing is dismantled (no WooCommerce code path, registry or sync contract removed or disabled; retiring that integration is a separate owner decision), and any future WooCommerce bridge must be one-way against the new SSOT. **G-2 RESOLVED** — the fashion schema lives on the **single canonical PostgreSQL instance** (D-055); **Supabase is a hosting choice for that one instance, not a second database**, with D-053 local-first promotion/parity still binding; the track's tables occupy a dedicated `commerce` namespace inside that instance so the engine schemas and the fashion catalog are addressable and blast-radius separated without a second database. **G-3 RESOLVED** — **Drizzle ORM** owns this track's schema definitions and migrations against that instance (aligned with D-055): `commerce/drizzle.config.ts` pins `schemaFilter: ['commerce']` so a fashion migration can never render against or mutate an engine schema, the engine schemas remain owned by `local/db/schema.sql` (D-055) + `local/scripts/apply_schema.py`, migration history is committed (generated SQL + journal) so no environment drifts unnoticed, and applying any migration to a shared environment stays owner-gated (D-045/D-139). **Phase 1 (roadmap §1.1–§1.5) IMPLEMENTED, same day, owner-authorized** — new `commerce/` package: Drizzle schema for `categories`, `products`, `product_variants`, `product_images`, `customers`, `orders`, `order_items` (plus enums and relations) in the `commerce` namespace, strictly typed contracts (read models, raw insert models, create/update payloads) for every entity, and the generated migration committed. The package is deliberately separate from `control-plane/` because the control plane is a read-only presentation surface and must never own the SSOT (D-171 §2.1). Verified: `tsc --noEmit` exit 0; `drizzle-kit generate` produces exactly the seven roadmap tables; `drizzle-kit check` exit 0; and a **live DDL validation on PostgreSQL 16.15** (the same `postgres:16-alpine` image as the local stack, digest `sha256:cf78e766…`) applied the migration with `ON_ERROR_STOP` into a throwaway container with no published ports — 7 tables, 2 enums, 80 constraints, 23 indexes — then confirmed the defaults (DRAFT / PENDING / is_active / is_primary), **ten refusal cases each refused** (stock < 0, base_price < 0, quantity = 0, duplicate matrix row, duplicate sku, duplicate product slug, duplicate customer phone, deleting a variant referenced by an order line, deleting a category in use, unknown column) and the deletion semantics (order → order_items CASCADE, variant → image SET NULL, product → variants + images CASCADE with the category retained); the container was removed afterwards. **Still open:** G-4 (provider selections: payment 10, shipping 11, SMS, AI 9), G-5 (storefront media storage — not blocking; the Phase 1 contract binds no storage SDK) and G-6 (channel publishing stays on the canonical seams D-069–D-072 / D-073–D-076 / D-077–D-080). No deployment, provisioning, connection or live credential: Phases 2–6 are not started, the schema exists only as committed source and in a throwaway validation container, and production activation remains the sole owner-gated act (D-139). **AMENDED 2026-10-12 (Phases 2 and 3 IMPLEMENTED & VERIFIED, Phase 3 CLOSED — the sentence above was true at adoption and is superseded for Phases 2 and 3 only; it is left intact as history per PROJECT_RULES §2.1, and the full records are in `docs/decisions/D-172-fashion-ecommerce-roadmap.md` §5.2/§5.3/§6 and `docs/roadmap/FASHION_ECOMMERCE_ROADMAP.md`):** **Phase 2 (roadmap §2.1–§2.4) DELIVERED** as the track's merchant admin surface in the same `commerce/` package — the five panel routes (`/admin`, `/admin/products/new`, `/admin/inventory`, `/admin/orders` + printable slip, `/admin/promotions`) on the D-171 §3 design system, browser-side image ingestion with aspect-ratio-locked compression, the colour × size matrix generator, the inline stock/price grid with threshold badges, the order status transitions behind an irreversible-action confirmation plus tracking-code entry, coupon management, and a fail-closed panel that renders «اتصال به پایگاهِ دادهٔ مرجع تنظیم نشده است» instead of fabricated rows when `DATABASE_URL` is absent; the session's live pass verified the writes and every refusal against PostgreSQL 16.15 (`npm run smoke:db` 22/22 pass, exit 0, twice consecutively), fixed the two read-model defects it exposed (`listProducts()`/`listOrders()` counted zero because Drizzle renders unqualified column references inside a raw `sql` chunk), and added an executable client/server boundary gate (`src/__tests__/boundary.test.ts`) that fails any `'use client'` module value-importing `@/db` or `@/server` outside the sanctioned `@/server/actions/*` edge. **Phase 3 (roadmap §3.1–§3.4) DELIVERED and CLOSED** — the customer storefront (server-rendered hero/rails derived from real reads and hidden when empty; faceted catalog derived from the published cards; PDP gallery, colour-scoped image switching, colour × size matrix with out-of-stock cells disabled, stock stated as a LEVEL so raw quantities never reach the browser, centimetre size chart; slide-over cart over a persistent fail-closed `localStorage` cart store; checkout through a server action persisting `PENDING` with server-computed totals, coupon and shipping selection), verified three times over: the offline suites, `npm run build` (route table `/`, `/catalog`, `/checkout`, `/products/[slug]` dynamic) and a LIVE PostgreSQL pass (`src/__tests__/live-db/phase3-storefront-live.test.ts`, `npm run smoke:db` 41/41 pass twice consecutively) that found and fixed two REAL defects neither typecheck nor the in-memory double could see — a `for update of "commerce"."product_variants"` lock clause PostgreSQL refuses (SQLSTATE 42601), which had made EVERY checkout fail at the lock before it could write anything, and the complete absence of stock consumption, which let the last piece be sold repeatedly. **The inventory reservation policy is hereby RATIFIED as this track's rule of record** (owner ruling on the Phase 3 pass, stated in the `placeOrder` contract on `CommerceRepository` rather than only in prose): (a) placing an order CONSUMES its lines' stock atomically in the same transaction as the `PENDING` order row, so an order cannot exist without the pieces it reserved; (b) a transition to CANCELLED returns EXACTLY the quantities that order consumed, ONCE, guarded by the previous status (CANCELLED is terminal); (c) a redeemed coupon is NOT refunded — the usage counter keeps the redemption. **Phase 3 close-out (same day)** promoted those rules from implementation detail to guarded policy and answered the merchant-side question the live pass left open: `commerce/src/__tests__/funnel.test.ts` walks the customer funnel hermetically in eight stages (catalog → facets → colour × size matrix → cart line in the persisted drawer store with its `localStorage` round trip and merge/stepper semantics → pre-flight warning that writes nothing → `placeCheckoutOrder` writing the PENDING order with server-computed totals and consuming stock → MERCHANT INVENTORY RECONCILIATION → cancellation restoring every opening quantity with the coupon counter untouched), ends by driving the REAL `placeOrderAction` entry point to prove it refuses `DB_NOT_CONFIGURED` rather than faking an order with no canonical connection, and asserts the merchant grid through the panel's OWN rules (`inventorySummary`/`stockState`/`filterInventory` over a fresh `listInventory()`), so a variant bought out by a customer reads «ناموجود»/`OUT_OF_STOCK` on `/admin/inventory` immediately and a cancellation returns the grid to its pre-order state; the PDP's selection rules were extracted to a pure module (`commerce/src/lib/variant-selection.ts` + `variant-selection.test.ts`) so the matrix, the badge's claim, the quantity cap and the cart line are pinned without rendering React, and the offline test resolver gained a fallback (a failed bare specifier is retried as `X.js`, because `next` ships extensionless subpath files and declares no `exports` map) without which no offline test could import a server action. Evidence on the final tree: `npm run verify` exit 0 (typecheck, `eslint .` 0 problems, 176/176 tests across 46 suites, `drizzle-kit check`), `npm run build` exit 0 (same eleven routes), `npm run smoke:db` 41/41 pass exit 0 against the disposable loopback harness, with both live suites skipping by name (fail-closed) when `COMMERCE_DATABASE_URL` is absent. **Open items carried forward, none resolved silently:** G-4 (payment decision 10, shipping decision 11, SMS/OTP, AI decision 9), G-5 (storefront media storage — a submission carrying pending image bytes is refused with its reason), G-6 (channel publishing stays on the canonical seams), the absent audit record for order transitions (a status change moves only `updated_at`), no OTP at checkout (the phone number is validated and stored as the customer identity), image zoom/swipe gestures untested on a device, and payment left as a fail-closed `MockPaymentGateway` answering `UNAVAILABLE` that never moves an order off `PENDING` (AC-8: a status is never faked). Phases 4–6 are NOT started; nothing is deployed or provisioned, no live credential exists or is requested (D-045), production activation remains the sole owner-gated act (D-139), and nothing was pushed for this amendment. **AMENDED 2026-10-13 (Phase 4 TRANSITION scope DELIVERED & VERIFIED; the "Phases 4–6 are NOT started" sentence above is superseded FOR THAT TRANSITION SCOPE ONLY, and one item it carried forward is now closed — the sentence is left intact as history per PROJECT_RULES §2.1, and the full record is in `docs/decisions/D-172-fashion-ecommerce-roadmap.md` §6 plus the roadmap's Phase 4-transition block):** the order state machine now has an **AUDIT TRAIL** — new `commerce.order_status_history` (migration `0002`) with a closed enum `order_status_source`, recording previous status (`NULL` only for the creation row), new status, the actor (`STOREFRONT` / `MERCHANT_PANEL` / `PAYMENT_CALLBACK` / `SYSTEM`) and optional `metadata`, appended by the SAME transaction that moves the order (creation included, source `STOREFRONT`), so a status change cannot commit without its row and a refused change leaves neither a row nor a restock; the trigger source is a REQUIRED argument on the write path (a default would silently attribute a machine's move to the merchant panel), two CHECKs defend the record's meaning (`from_status <> to_status`; an origin-less row may only be the opening `PENDING` row), `unique (order_id, to_status)` puts the idempotency boundary in STORAGE for this one-way lifecycle (a retried callback cannot append a second row; a future back-edge must drop the index in its own reviewed migration), recording a tracking code writes NO row because it is not a status change, and the table is NOT a general activity log (order lines, coupon counter and `updated_at` are not duplicated). This closes the carried-forward "absent audit record for order transitions". A **fail-closed async callback ingress seam** also exists: `POST /api/webhooks/payment` (a three-line shim over a tested pipeline; `runtime = 'nodejs'`) refuses in a fixed order — unconfigured seam (`COMMERCE_PAYMENT_WEBHOOK_SECRET` unset, and there is NO unverified mode) 503, missing/malformed/mismatched HMAC-SHA256 over the RAW body 401 compared in constant time, body over 64 KiB 413 (measured only after authentication), unparseable JSON or out-of-contract payload 400, no canonical connection 503, unknown order 404, lifecycle-illegal move 409 — dispatches an accepted delivery through the SAME transition service the merchant panel uses (so the lifecycle map, the restock rule and the audit row are the already-governed ones, with the provider event id and reference in `metadata`), answers a REPLAY `200 { duplicate: true }` writing nothing (a provider that sees an error retries forever), accepts only `PAID`/`CANCELLED` (a provider must not drive fulfilment), and is deliberately provider-neutral because the provider is still open (G-4 / decision 10) — Phase 6.1 adapts the seam rather than replacing it. Evidence on the final tree: `npm run verify` exit 0 (typecheck, `eslint .` 0 problems, 194/194 tests across 51 suites, `drizzle-kit check`), `npm run build` exit 0 (twelve routes incl. `/api/webhooks/payment`), live `npm run smoke:db` 54/54 pass exit 0 TWICE CONSECUTIVELY (22 Phase 2 + 19 Phase 3 + 13 Phase 4-transition, the new file reading the trail back with SQL and provoking a REAL 23505 by hand to prove the status move ROLLS BACK when its audit row cannot be written, plus the three database-level refusals, the callback path persisting against real PostgreSQL and its replay/appeal refusals), and a refusal matrix over REAL HTTP against a running `next start` (unsigned 503 with no secret; `SIGNATURE_MISSING`/`SIGNATURE_MISMATCH` 401 with one; `DB_NOT_CONFIGURED` 503 signed but unconnected; `ORDER_NOT_FOUND` 404 when connected; `INVALID_EVENT`/`INVALID_JSON` 400; 405 on GET). **The Phase 4 AI engine itself, and Phases 5–6, are NOT started**; G-4 (payment 10, shipping 11, SMS, AI 9), G-5 (media storage) and G-6 remain open, as do the audit trail's absent panel surface and its possible enrolment in the engine's canonical provenance — which remains an owner schema decision and is NOT implied by adding a track-local table. No deployment, provisioning, provider or credential; the disposable loopback harness was torn down and the local VM returned to its as-found stopped state; nothing was pushed for this amendment. **AMENDMENT 2026-10-20 — Phase 4 §4.1 (Fashion Copywriting Engine) IMPLEMENTED & VERIFIED offline (append-only, `PROJECT_RULES.md` §2.1; full record `docs/decisions/D-172-fashion-ecommerce-roadmap.md` §5.4/§6 and the roadmap's Phase 4 §4.1 completion record).** `local/canonical/fashion_copy.py` turns a structured brief (`fabric_type`, `season`, `title`, raw seller notes, optional `product_id`, tone preset) into the three §4.1 outputs, ONE request per channel through the existing AI runtime (`ModelRouter` → `AiProvider`, D-062) — never a direct provider call, no provider name in code, no credential. The Instagram channel **reuses** the approved `generate_caption` task and `caption_proposal.v1` contract (G-6, one dispatch path per channel) with the tone preset (Luxury/Casual/Trendy) as request-side input rendered from `fashion_instagram_caption@v1.0.0`; the new strict, versioned contracts `telegram_announcement.v1` (plain text + CTA + hashtags, capped at the channel's own 4096 chars INCLUDING the CTA and hashtag suffix — D-073) and `seo_copy.v1` (meta 50–160 chars, web copy, 1–15 keywords) are registered AND mirrored byte-for-byte into the frozen fixture, and the two new routing keys `fashion_telegram_announcement` / `fashion_seo_copy` are `mock`. Divergence is Class B with nothing persisted: hashtags and SEO keywords pass the ONE shared `check_hashtag_vocabulary` (extracted from `CaptionTask` so the rule cannot fork), a deterministic invented-facts check flags any price/link/discount token that does not appear in the brief (quoting what the seller stated is allowed; AC-4/AC-5), and the composed Telegram text is checked against the cap. Persist mode lands every output as `PROPOSED` through the M2 proposal lifecycle (D-027 event + D-026 provenance + verification-queue item, D-158/D-050), repeats are idempotent via a deterministic request key (`fashion/<product_id or brief>/<season>/<fabric>/<title>` plus the tone, AC-3), dry-run is the default and side-effect free, and the module exposes **no** publication surface (AST-asserted: no network import, no credential/environment access, no publish/approve verb). Evidence: `python3 -m unittest local.tests.test_phase4_fashion_copy` → 48 tests OK (contract/fixture/cap parity, template↔contract parity, tone flowing to the provider, over-cap + invented-fact + near-miss rejections, `OutputValidationError` on out-of-contract output, three PROPOSED with queue and provenance, idempotent repeat, authority hygiene, injected stub `AiProvider`); targeted `test_phase7_ai_runtime_m1..m4`, `m4_stdlib` and `test_phase8_ai_observability` OK; full sweep → 2487 tests, 3 failures, all three the known live-PostgreSQL-dependent tests (phase23 transport ceiling, phase26 decision-ledger drill, phase26 DR closeout) failing **identically on the untouched HEAD** (proved by stashing this change). One pinned expectation was amended deliberately rather than silenced: m4's `test_default_policy_has_no_real_provider` now lists the two new keys (both `mock`). **Not started / not implied:** §4.2 hashtag-trend intelligence, a merchant-panel or storefront caller, and any live model path — the AI provider (**G-4** / decision 9), payment (10), shipping (11), SMS, media storage (**G-5**) and **G-6** remain OPEN; no deployment, provisioning, connection, credential or push for this amendment. **AMENDMENT 2026-10-20 — Phase 4 §4.2 (Trend & Hashtag Intelligence) IMPLEMENTED & VERIFIED offline (append-only; full record `docs/decisions/D-172-fashion-ecommerce-roadmap.md` §5.5/§6 and the roadmap's Phase 4 §4.2 completion record).** `local/canonical/fashion_trends.py` turns a structured `TrendBrief` (garment_category, season, optional fabric_type, raw seller notes, optional product_id) into ONE strict `trend_hashtag_set.v1` proposal of 5–30 tags on the new `fashion_trend_hashtags` routing key (mock, budget $0.25), rendered from `fashion_trend_hashtags@v1.0.0` with template_id + template_hash and dispatched through the existing `ModelRouter` → `AiProvider` seam (D-062) — never a direct provider call, no provider name in code, no credential. §4.2's “auto-generation of targeted niche fashion hashtags based on garment category and season” is enforced DETERMINISTICALLY rather than prompted: the tags carry three groups (`category_tags` / `season_tags` / `niche_tags`) that must PARTITION the published `hashtags` list (disjoint, same union, same count), and `category_tags` must contain the merchant's own category while `season_tags` must contain the merchant's own season after normalisation (`#` stripped; ZWNJ, RTL marks, whitespace and `-` collapsed to `_`; lowercased; equality rather than substring, so «مانتوپاییزی» does not satisfy «مانتو»). Tags are stored unhashed and may contain neither whitespace nor an inner `#`. The ONE shared `check_hashtag_vocabulary` (D-029/D-031/D-032) gained an OPTIONAL exact-match `allow` parameter carrying the merchant's OWN stated category/season/fabric — a canonical FACT rather than model-authored vocabulary, the same principle the invented-facts guard already applies to a quoted price — so the fabric «کرپ» is not misreported as a near-miss of the colour «کرم», while the identical token for a brief that never stated it is still refused; the parameter defaults to empty, so every pre-existing caller (Phase 7 caption, §4.1 Telegram and SEO) is unchanged. `check_invented_facts` is REUSED, never copied: an invented price, link or discount token anywhere in the payload (rationale included) is Class B (AC-4/AC-5), with nothing persisted. Divergence is Class B throughout; persist mode lands a `PROPOSED` item through the M2 lifecycle (event + provenance + HITL queue), repeats are idempotent on `fashion-trend/<product_id or brief>/<season>/<category>[/<fabric>]`, `generate_batch` runs one brief per category/season on the shared D-063 budget-disciplined batch, dry-run is the default and side-effect free, and the module exposes NO publication surface (AST-asserted: no network import, no credential/environment access, no publish/approve verb, approved imports only). Evidence: `python3 -m unittest local.tests.test_phase4_fashion_trends` → 52 tests OK (contract + frozen-fixture parity, template↔contract parity, input refusals before dispatch, all grounding/partition/format/vocabulary/invented-fact refusals with zero writes, contract bounds never repaired, PROPOSED-only lifecycle and idempotent repeat, batch reporting, authority hygiene, provider neutrality via an injected stub `AiProvider` across three category/season pairs); targeted §4.1 + `test_phase7_ai_runtime_m1..m4` + `m4_stdlib` + `test_phase8_ai_observability` → 190 tests OK (15 pre-existing live-PostgreSQL skips); full sweep → 2539 tests with the same three known live-PostgreSQL failures as the untouched HEAD baseline, plus one transient `test_phase10_telegram` concurrent-publisher race in the first sweep that passed in the second sweep and 20/20 isolated runs (reported as a flake, not a pass and not a regression). One pinned expectation was amended deliberately: m4's `test_default_policy_has_no_real_provider` now lists the new routing key (mock). **Not built / not implied:** any merchant-panel or storefront caller, publishing (Phase 5), and any live model path — the AI provider (**G-4** / decision 9), payment (10), shipping (11), SMS, media storage (**G-5**) and **G-6** remain OPEN; no deployment, provisioning, connection, credential or push for this amendment. **AMENDMENT 2026-10-20 — Phase 4 provider gate (fail-closed runtime wiring) IMPLEMENTED & VERIFIED offline (append-only; implementation-level rule under D-172/D-139, not a new owner decision — full record `docs/decisions/D-172-fashion-ecommerce-roadmap.md` §5.6/§6 and the roadmap's provider-gate block).** ANCHOR, stated rather than silently substituted: the roadmap's Phase 4 has **§4.1 and §4.2 only — there is no §4.3** (D-172 §4.3 is the G-3 schema-authority ruling), so the executed item is the open `TODO.md` entry **“Phase 4 provider gate”**, and the gate grants exactly nothing: **no AI provider was selected, named, constructed or contacted, and decision 9 / G-4 remains OPEN**. New `local/canonical/ai_provider_gate.py` makes one deterministic, offline, fail-closed decision per fashion task about WHICH provider may serve it, on whose authority, and with what remaining budget. **Deny by default:** the provider must be DECLARED in the catalogue (only the local `mock` is declared by default, and the mock class is pinned to that single name at construction) AND REGISTERED on the router, and the routed schema must be a registered contract; otherwise the task is refused by name (`PROVIDER_UNDECLARED`, `PROVIDER_NOT_REGISTERED`, `SCHEMA_UNREGISTERED`, `TASK_NOT_ROUTED`). `mock` is the only ungated class. A `live` class additionally requires (a) a recorded `OwnerDecision` covering BOTH the task and the provider, unexpired, carrying a decision reference, an approver, an explicit provider/task scope and an optional ISO expiry — **consent is a record, not a flag**, so the D-066 construction gate (env flag + key, still required for an adapter to EXIST) is explicitly NOT sufficient to SERVE a task; (b) an injected credential-**presence** predicate for the declared variable NAME — the gate never reads the process environment, never receives a value, and defaults to “nothing present”; (c) a positive declared budget (D-063); and (d) a non-production environment, because live AI enablement is production-blocked (D-045 / `runtime_preflight.py`), re-encoded in the gate rather than left to a second drifting check. Refusal codes are stable and typed: `OWNER_DECISION_MISSING`/`OWNER_DECISION_EXPIRED`, `TASK_OUTSIDE_OWNER_SCOPE`, `PROVIDER_OUTSIDE_OWNER_SCOPE`, `CREDENTIAL_UNAVAILABLE`, `BUDGET_NOT_DECLARED`, `BUDGET_EXHAUSTED` (Class B), `RATE_LIMITED` (Class A, retryable), `LIVE_BLOCKED_IN_PRODUCTION`. **Budget and rate are READ, never re-implemented:** `ai_runtime` gained four additive read-only views (`TokenBucket.available()`, `ModelRouter.budget_state()`, `rate_limit_available`, `rate_limit_capacity`); `ModelRouter._guardrails` remains the single enforcement point and `preflight()` dispatches nothing and consumes no token, so wiring cannot disagree with the guardrail that actually refuses. **Wiring, not replacement:** `ProviderGate.guarded_router()` returns a NEW `ModelRouter` whose policy contains only gate-approved tasks (inheriting ledger, budgets and bucket capacity), so `FashionCopywritingEngine` and `FashionTrendEngine` run unchanged on a router that physically cannot route a refused task; `wire_fashion_engines()` binds both and `strict=True` (the default) refuses a partially wired surface instead of silently shrinking it. Every verdict is a frozen, timestamp-free, value-free record (`ai.provider_gate.v1`) with an optional audit sink and a stable 16-hex owner-decision fingerprint, so a refusal is reproducible and auditable. **Evidence:** `python3 -m unittest local.tests.test_phase4_provider_gate` → 57 tests OK (construction validation, deny-by-default, owner-decision scope/expiry/presence, production refusal, budget/rate preflight, strict and explicit partial wiring, end-to-end authorized live-class route on an injected stub, and AST hygiene: no network/process import, no environment read, no credential-adjacent string constant, no publication verb); targeted §4.1/§4.2 + `test_phase7_ai_runtime_m1..m4`/`m4_stdlib` + `test_phase8_ai_observability` → 298 tests OK (15 pre-existing live-PostgreSQL skips); full sweep → 2596 tests with the **same three known live-PostgreSQL failures as the untouched HEAD baseline**, nothing skipped, weakened or suppressed (two docstring words in the new code were reworded because the existing m4 boundary audit correctly flagged them). **Not built / not implied:** provider selection and any live path (**decision 9 / G-4 OPEN**), Phase 5 publishing, any merchant-panel or storefront caller, and any credential — nothing provisioned, deployed, contacted or pushed for that amendment. **AMENDMENT 2026-10-20 — Phase 5 §5.1 (Social Publishing Bundler & HITL pipeline) IMPLEMENTED & VERIFIED offline (append-only, `PROJECT_RULES.md` §2.1; full record `docs/decisions/D-172-fashion-ecommerce-roadmap.md` §5.7/§6 and the roadmap's Phase 5 §5.1 completion record).** `local/canonical/fashion_social_bundler.py` is the missing JOIN between the two Phase 4 outputs: a structured brief (a §4.1 `FashionBrief` + a §4.2 `TrendBrief` + the merchant's own media list, channel slots and optional purchase URL) is dispatched through the SAME `ModelRouter` → `AiProvider` seam for both engines (never a direct provider call, no provider name, no credential), and the results are composed into ONE strict, versioned `social_bundle_proposal.v1` artifact carrying the Telegram post (single photo or 2–10-item album, caption, `scheduled_slot`), the Instagram post (media reference + content hash, caption with the CTA line, aspect ratio, `scheduled_slot`), the §4.2 tag set, the §4.1 SEO block, the source provenance of both engines, and an `approval` block that is **schema-pinned to `required: true` / `state: PROPOSED`** — an auto-publishing bundle is not representable. **Fail-closed by construction, not by convention:** every composed string is re-validated by the CHANNEL'S OWN contract before a proposal exists (`telegram_contracts` / `instagram_contracts`), so a length or shape problem is Class B here and never at send time; a hashtag outside the §4.2 set is refused (a bundle cannot smuggle untargeted tags — and the §4.1 caption's own tags are deliberately NOT carried, one post keeps ONE tag set); every URL must be the merchant's own `purchase_url` and the REUSED `check_invented_facts` guard refuses an invented price, link or discount (AC-4/AC-5). The module has **no publication surface at all** — no network import, no adapter/publisher import, no credential/environment read, no `publish`/`send`/`dispatch` verb, no `os` import (AST-asserted) — and channel identity is taken from the ONE declared target vocabulary (`orchestration_contracts.KNOWN_TARGETS`, D-077) rather than re-typed, so the D-131 channel-isolation sweep stays CLEAN for a module that legitimately spans both channels. **The HITL pipeline** is the existing M2 `ProposalLifecycle`, never a new queue: `bundle(mode="persist")` lands `PROPOSED` (D-027 event + D-026 provenance + verification-queue item), repeats are idempotent on a deterministic 32-hex `bundle_key` over `(content_id, copy hash, trend hash, media hashes, chat/id, both slots, URL)` so a double click cannot open two reviews, and `hand_off_to_outbox()` is the ONLY escape — it refuses unless the proposal is `ACCEPTED` by a human (`PROPOSED` and `IN_REVIEW` are refused by state), is the right schema, still hashes to its recorded `payload_hash` (tamper-evident), declares `approval.required: true`, AND at least one outbox is supplied (a silent no-op is not a release); it then enqueues through the canonical `TelegramOutboxPublisher` / `InstagramOutboxPublisher` seams (D-073/D-069) and never calls their send path. `pending_bundles()` gives the merchant the durable review list, ordered by scheduled slot and rebuilt from the event store after a restart. **Scope honesty, stated rather than papered over:** the canonical Telegram publisher has no inline-keyboard field yet, so §5.1's “inline keyboard with direct purchase link” is carried as a validated CTA LINE in the caption and the keyboard stays a named gap of the publisher seam; the §5.1 “webhook trigger” remains the existing n8n/direct-publisher seam (the outbox queue is what it consumes) and nothing is triggered here; §5.2 (Instagram container publishing + peak-hours queue) is NOT started — the bundle only produces the per-channel `scheduled_slot` that queue will consume. Evidence: `python3 -m unittest local.tests.test_phase5_social_bundler` → **85 tests OK** (strict contract incl. the approval-gated invariants, every Class-B brief refusal without a single dispatch, composition/album-vs-photo/tag-set/CTA, determinism and idempotent persist, off-set tag + foreign link + invented price + upstream-failure refusals persisting nothing, the full hand-off refusal matrix incl. tampering and foreign schemas, D-131 + authority hygiene, and the durable review surface); targeted §4.1/§4.2/provider-gate + §5.1 → **240 tests OK**; `full_security_sweep` → **clean: true** (AST 185 files / 0 findings, entropy 0 flagged, bounds 11 modules, channel isolation 0 findings). **Not built / not implied:** any live Telegram/Instagram call (offline only — no network, no credential, no token), provider selection (**decision 9 / G-4 OPEN**), any merchant-panel or storefront caller, §5.2, deployment or production activation (D-045/D-139). **AMENDMENT 2026-10-22 — Phase 5 §5.2 (Instagram Business Publisher) IMPLEMENTED & VERIFIED offline (append-only; the `§5.2 NOT started` sentence above is superseded for §5.2 ONLY and left intact as history per `PROJECT_RULES` §2.1; full record `docs/decisions/D-172-fashion-ecommerce-roadmap.md` §5.8/§6 and the roadmap's Phase 5 §5.2 completion record).** ANCHOR, stated rather than silently substituted: the roadmap's §5.2 has TWO bullets — (a) image preparation + container publishing via the Meta Graph API and (b) a peak-hours scheduling queue — and bullet (a) was already DELIVERED by the canonical Phase 9 Instagram seam (D-069/D-070/D-072): `InstagramOutboxPublisher.publish()` drives `create_media_container` → `container_status` → `publish_container` through the injected adapter under the vault and classifier, with `GraphApiAdapter` behind its D-045 construction gate and `MockInstagramAdapter` for offline runs. §5.2 therefore REUSES that workflow (G-6) instead of building a second one, and adds only the missing half: new `local/canonical/instagram_publish_queue.py` decides WHEN an accepted post goes out. A merchant-owned `PeakHoursPolicy` (explicit fixed UTC offset, `HH:MM` windows aligned to the 15-minute slot granularity, ordered and non-overlapping, at most 8 windows, **no invented default and no timezone-database lookup**) selects the next peak slot with pure deterministic arithmetic and NO wall clock; the slot is claimed through the REAL `SchedulingEngine` (D-093/D-094, so a double-booked window is a durable SLOT_CONFLICT refusal, never a silent pass); and at the caller-supplied `now_iso` the post is enqueued into the REAL durable Instagram outbox (D-072) and the calendar transition is recorded. The queue calls no `publish()`, imports no adapter, opens no socket, reads no credential and reads no environment (AST-asserted) — dispatch stays with the publisher's own worker and vault. **HITL is SHARED, not duplicated:** `approved_bundle_payload()` was extracted from §5.1's `hand_off_to_outbox()` as the ONE acceptance gate (ACCEPTED state, bundle schema, intact `payload_hash`, `approval.required: true`) and the queue re-verifies it at release time, so a stale acceptance cannot publish and the two release paths cannot drift. **Fail-closed:** a D-094 conflicted post is never released even though the calendar retains its conflict row; foreign calendar entries (non-queue post ids) are never touched; an outbox refusal leaves the post DUE rather than falsely DISPATCHED; repeats are no-ops (terminal posts skipped + the outbox's own idempotency key); `cancel()` is scoped to queue posts and refused after DISPATCHED. `SchedulingEngine.mark_dispatched()` was added as the public DUE→DISPATCHED transition (terminal posts refused, duplicate events never append) so the queue and any future worker do not poke private methods. Evidence: `python3 -m unittest local.tests.test_phase5_instagram_queue` → **25 tests OK** (policy validation incl. overlap/alignment/offset, start-inclusive end-exclusive boundaries, pure deterministic slot math, scheduling an ACCEPTED bundle and refusing a PROPOSED one, replay idempotency, slot conflict, release at the injected instant producing exactly ONE outbox item, repeat-pass no-op, ledger DISPATCHED record, not-approved release refusal, conflicted-post exclusion, outbox-refusal leaves DUE, cancel scoping and post-DISPATCHED immutability, AST hygiene and shared-gate identity); targeted §5.1/§5.2 + phase9 Instagram + phase11 orchestration + phase15 scheduling + phase14 live wiring → **252 tests OK** (10 pre-existing env skips); full sweep → **2729 tests** with the same three known live-PostgreSQL baseline failures as the untouched HEAD; `full_security_sweep` → **clean: true** (AST 188 files / 0 findings, entropy 0 flagged, channel isolation 0 findings — the new module is a declared Instagram home under D-131). **Not built / not implied:** any live Meta Graph API call or token (none exists, none is requested — D-045; the live adapter remains construction-gated), a merchant-panel/storefront caller, §5.1's inline-keyboard gap, Phase 6 or any deployment/production activation (D-139). **AMENDMENT 2026-10-22 — Phase 5 §5.1 named gap CLOSED: the Telegram inline buy button is a first-class keyboard (append-only; the “inline-keyboard gap” clause above is superseded for that gap ONLY and left intact as history per `PROJECT_RULES` §2.1; full record `docs/decisions/D-172-fashion-ecommerce-roadmap.md` §5.9 and §6, plus the roadmap's §5.1 keyboard-closure record).** `local/canonical/telegram_contracts.py` now carries an optional `inline_keyboard` field through the same local validator the publisher and the §5.1 bundler already share: rows of URL buttons, **URL-only by construction** (`callback_data`, `web_app` and `login_url` are refused, so a keyboard cannot smuggle an interactive action into a publish payload), bounded at 8 rows / 3 buttons per row / 8 buttons / 64-char label / 2048-char URL, and **fail-closed on URL hygiene before any dispatch**: absolute `http(s)` only, a real public domain (no userinfo, no IP literal, no `localhost` or single-label host, validated 1..65535 port), no control characters or interior whitespace, no bot-token material (`bot<id>:<secret>`) and no credential-shaped query parameter (token/secret/signature/session/password/…), with an `allowed_urls` pin that the bundler always sets to the merchant's own `purchase_url` so a foreign domain is refused even when well-formed. **Generation:** `fashion_social_bundler` emits BOTH the fallback CTA caption line AND the structured single-button keyboard when the brief carries a `purchase_url` (label = the §4.1 copy pack's own `cta_fa`, action fallback `خرید` only when the copy has none; URL verbatim), and NO keyboard when it does not, so plain photo/album bundles keep their exact previous artifact; the keyboard is part of the `social_bundle_proposal.v1` artifact and therefore inside `payload_hash`, so the M2 HITL acceptance and §5.2's release-time re-check already govern it. **Compatibility:** the D-074 idempotency key EXTENDS with a keyboard digest only when a keyboard exists, so every pre-keyboard payload keeps its exact historical key and durable outbox rows survive the upgrade. **Dispatch:** `reply_markup` rides text/photo/video/document; because `sendMediaGroup` accepts no keyboard, an album is followed by exactly ONE `sendMessage` carrying the first button's own label plus the keyboard (never an invented string), and an empty keyboard passes no argument at all so a pre-keyboard or third-party adapter still serves button-less payloads (asserted with a legacy adapter, not assumed). Evidence: `test_phase5_telegram_keyboard.py` → 23 tests OK (normalization, the full structural/URL/token refusal matrices, `allowed_urls` pinning, deterministic hashing, exact pre-keyboard key equality, bundler presence/absence/determinism/idempotent persist, hand-off refusal then keyboard-bearing release, photo + album dispatch, legacy adapter); targeted §5.1/§5.2 + `test_phase10_telegram` → 240 tests OK (2 pre-existing env skips) and `test_phase20_security` → 38 OK (5 skips); `compileall` exit 0; `full_security_sweep` → `clean: true` (AST 189 files / 0 findings; entropy 0 flagged; channel isolation 0 findings); full sweep → 2752 tests with the same three known live-PostgreSQL baseline failures as untouched HEAD. Nothing skipped, weakened or suppressed. **Phase 5 is therefore 100% complete against the roadmap's §5.1–§5.2 bullets**; the remaining gate to Phase 6 is the OWNER's: review of the Phase 5 completion records and the provider selections — payment (open decision 10), shipping (open decision 11) and SMS — with G-4/G-5/G-6 unchanged, no live Telegram call, token or credential created or requested (D-045), and nothing deployed or provisioned (D-139). **AMENDMENT 2026-10-23 — SMS provider decision identity recorded (append-only; the “SMS provider (new)” wording above is preserved unchanged per `PROJECT_RULES.md` §2.1).** The item this row called “SMS provider (new)” now has an explicit **decision-register identity: register row 74** (the Open decision register below, `DECISIONS.md`) — Open, blocking SMS/OTP go-live for the fashion Phase 6 gate. Nothing was selected, named or contacted and no credential exists or is requested (D-045), so **G-4 remains OPEN** for payment (row 10), shipping (row 11), SMS (row 74) and AI (row 9). **AMENDMENT 2026-10-23 — adapter patterns recorded, NO provider selected (append-only; owner ruling on the Phase 6 kickoff request).** The owner declined to name ZarinPal or Kavenegar as chosen providers while **decisions 10 and 74 are Open**, and directed that the EXISTING seams be documented rather than duplicated — so no adapter directory, interface or mock was added, and the roadmap's ZarinPal/Shaparak IPG and Kavenegar/MelliSMS remain **candidates only**. **Payment pattern (already implemented):** `commerce/src/server/payments/gateway.ts` IS the adapter seam — `PaymentGateway` exposes `authorize()` (the request step), `verifyCallback()` (the verify step) and a mock whose default answer is `UNAVAILABLE` / `PROVIDER_NOT_SELECTED`, with `MOCK-` prefixed references so a mock can never be mistaken for a provider reference; `commerce/src/server/payments/webhook-signature.ts` plus `POST /api/webhooks/payment` carry the signed callback (fail-closed: no secret ⇒ 503, there is no unverified mode). **SMS pattern (already implemented as an interface):** the canonical notification seam (D-089–D-092) is the adapter boundary — `local/canonical/notification_worker.py` already defines `ChannelAdapter`, whose own docstring states a live provider is “a drop-in behind the SAME interface”, with `send(event, ref)` returning a settled outcome instead of raising; `notification_contracts.py` declares `CH_SMS` with a mandatory `phone_ref` and carries the quiet-hours and frequency policy; `notification_engine.py` owns dedup claims and the durable fan-out. No SMS channel adapter is bound today, so a provider plugs in THERE — never into a new module or a second dispatch path. **Rule recorded for Phase 6:** §6.1/§6.2 ADAPT these seams behind their own interfaces using the same construction-gate pattern as `local/services/notion_adapter.py` / `canonical/instagram_adapter.py` / `canonical/telegram_adapter.py` — never a second payment or SMS dispatch path — and the order write path does not change when the mock is replaced. **STATUS UPDATE 2026-10-23 (append-only — the “nothing was selected, named or contacted” and “G-4 remains OPEN” sentences above are superseded for two of the four providers; `PROJECT_RULES.md` §2.1).** The owner has now ruled rows **10** and **74**: **ZarinPal** is the SELECTED primary payment provider and **Kavenegar** the SELECTED primary SMS provider, each adapted behind the seam named above (adapter pattern, provider swappable, no new or second dispatch path — full records in rows 10 and 74). **G-4 is therefore OPEN only for shipping (row 11) and the AI provider (row 9)**; shipping stays mock-only with no carrier integration. Fashion Phase 6 §6.1/§6.2 are unblocked for BUILD, while Phase 6 itself remains NOT started and owner-gated behind shipping (row 11) and the owner review of the Phase 5 records. **AMENDMENT 2026-11-02 — local-only G-5 media verified on loopback, local flag CLOSED; G0 remains OPEN (append-only).** Commit `a2ce4c3` implements the approved local-only MinIO backend strictly behind `MediaStoreAdapter` and is verified on loopback (resolver, JPEG/PNG/WebP magic-byte gate, 5 MiB cap, content-addressed keys, `POST /api/admin/media` with both fail-closed guards, bucket bootstrap), so the **local** G-5 flag is **CLOSED** for Commerce development and testing. Not verified live: JPEG and WebP uploads (hermetic only), the browser uploader → product-creation flow, and `npm run smoke:db`. The upload route has **no request-level authentication** and must remain inside the approved local boundary. This is a local technical verification, **not** a production provider selection: the **production** media provider remains OPEN and unselected, with no production credential, deployment or production change. **G0 is OPEN and unchanged** — the fashion Phase 5 completion and closure records (D-172 §5.9 and §6, the roadmap's §5.1/§5.2 records plus the Phase 5 closure record, and the evidence they cite) still require **Mohammad's explicit informed review and acceptance**, and **no owner acceptance date exists**; B1–B6 and production activation remain blocked (D-139), shipping (row 11) and the AI provider (row 9) remain OPEN, and no phase is complete. |
| 74 | **SMS provider selection** — transactional SMS for the fashion track: OTP at checkout, order confirmation and tracking-code notification (roadmap §6.2). **RESOLVED 2026-10-23 (owner ruling): Kavenegar SELECTED as PRIMARY**, adapted behind the EXISTING `ChannelAdapter` seam in `local/canonical/notification_worker.py` (`send(event, ref)`, whose own docstring makes a live provider “a drop-in behind the SAME interface”). **Architecture: adapter pattern; provider swappable** — MelliSMS or any other vendor drops in behind the SAME interface with **NO second dispatch path**. Sender line, template registration and delivery-report contract are still owner-supplied and do not exist yet (D-045) | Resolved 2026-10-23 | — (selection closed; the §6.2 build is the remaining work) | 6 (fashion track, D-172 — NOT engine Phase 6 — gate G3) |

**G0 status update 2026-11-12 (append-only):** the “G0 remains OPEN” clause in
register row 73's 2026-11-02 amendment is superseded by **D-173**. G0 is now
**ACCEPTED / RESOLVED** by Mohammad's direct owner sign-off; B1–B6 are
unblocked for local/offline preparation only. The 2026-11-03 acceptance claim
and the 2026-11-11 unverified finding stay as history and are not retroactively
validated. No production activation, credential or live provider is authorized.

**Register numbering and phase references (recorded 2026-10-23).** The `#` column
is a **register row id**, not a ledger decision id; the two sequences are
independent, and a register row may exist with no `D-###` entry until the owner
rules on it. The SMS row above is **register row 74** and carries **no ledger
id yet** — cite it exactly as “register row 74”, never as “D-074” (the Telegram
publish-idempotency key) and never as “D-172” (the fashion track's adoption
ruling, register row 73). A `Target phase` value is an **engine phase**
(`MASTER_PLAN.md` §13) unless the cell says “fashion track (D-172)”, per the
phase-numbering note in that section.

Nothing in this register may be resolved silently (PROJECT_RULES §4).
Only the human owner approves decisions; D-014, D-015, D-017, D-018,
D-019 (governance), D-020 (architecture), D-021, D-022, D-023, D-024,
D-025, D-026, D-027, D-028, D-029 (structure), D-030 (governance),
D-031 (business data configuration, Batch 1), D-032 (business data
configuration, Batch 2), D-033 (physical Excel contract),D-034–D-045 (Phase 3 Batch 1 — WooCommerce foundation mapping and
integration contract), D-046, D-047, D-049, D-050, D-051, D-052
(Phase 3 Batch 2 — sync architecture), and D-053 (Phase 3 Batch 3 —
local-first development environment and promotion model) are approved,
including
**D-048 — Option A: canonical-layer price projection (owner-approved
2026-09-13)**; **D-054 (local runtime), D-055 (canonical database),
D-056 (local media emulator) are owner-approved (2026-09-13)**;
**D-062, D-063, D-064 (2026-09-15) and D-065, D-066, D-067, D-068
(2026-09-16) are owner-approved**;
D-016 and every item not marked
Resolved above remains open — including the color/size aliases
(item 3), the size-equivalence mappings
(item 15), and the media
provider selection (Phase 4).

---

## D-173 — G0 owner acceptance and B1–B6 local/offline unblock

**Date:** 2026-11-12
**Status:** Approved by direct owner sign-off
**Source:** Mohammad's explicit instruction in the current owner session:
“The owner (Mohammad) has officially and explicitly reviewed and APPROVED the
G0 checkpoint.”

**Decision.** The fashion-track **G0 checkpoint is ACCEPTED / RESOLVED**. The
acceptance object is the Phase 5 completion and closure records already named in
the roadmap and D-172 — roadmap §5.1/§5.2, the Phase 5 closure record, D-172
§5.9/§6, and the evidence they cite — accepted as **offline** records. This is a
direct owner sign-off, not an inference from code, tests or a prior document.

**Effect on gates.**

- **G0 is closed.** The previous “UNVERIFIED / owner-gated” current-status
  reading is superseded; the historical 2026-11-03 acceptance claim and the
  2026-11-11 review-gap entries remain intact as history. This decision does not
  retroactively certify the earlier artifact.
- **B1–B6 are unblocked for local/offline preparation.** This permits build and
  verification work only. It is **not** production readiness and **not** a
  provider authorization.
- **Still unauthorized without a separate explicit owner act:** production
  deployment (D-139), real ZarinPal payment credentials/capture (D-045), real
  Kavenegar SMS credentials/sending, live webhook activation, and any paid
  third-party AI provider. The phase-6 checklist's **B1 credentials** item is
  therefore still unexecuted and owner-gated; the owner scoped this round's
  “B1” to fashion-store stabilization instead.
- **First safe B1 stabilization executed:** the product-creation path now
  applies the same content-addressed media-reference gate as the gallery editor,
  rejecting external/hotlinked image URLs and refusing images when no media
  provider is configured. The create form's free-text external-URL control was
  removed. Focused offline tests cover the refusal and the no-provider case.
- **Update-path parity follow-up executed 2026-11-12:** the same media gate now
  serves `createProduct`, `updateProduct` and the gallery editor. An update may
  carry the ordered gallery selection; every new reference is validated before
  the product is read or any row is written, and the product row plus gallery are
  committed in one repository transaction. External/mismatched URLs and
  incomplete slots are refused before the write; a foreign image id rolls the
  whole update back. Existing row ids are preserved without revalidating or
  migrating legacy database images. This is local/offline hardening only and
  changes no production, credential or provider authorization.

---

## D-174 — Local Storefront & E2E Verification Track (LSE)

**Date:** 2026-11-12
**Status:** Approved by direct owner instruction
**Source:** the current owner instruction: document and execute the next safe
local/offline track, treating the prior storefront/E2E proposal as a hypothesis
to verify against the repository.

**Decision.** The next local/offline track is **LSE — Local Storefront & E2E
Verification Track**, recorded in
`docs/roadmap/LOCAL_STOREFRONT_E2E_TRACK.md`. It verifies the ALREADY
IMPLEMENTED D-172 customer storefront and merchant order surface against a
disposable loopback PostgreSQL harness, local/mock providers and system Chrome.
It does not build a second storefront, adopt WooCommerce, replace the D-172
SSOT, add a database/vendor, or authorize a deployment.

**Scope.** Repeatable browser checks for the homepage, catalog, PDP, cart,
checkout, fail-closed surfaces, HTTP status, responsive/RTL behavior, basic
accessibility and merchant order reconciliation; plus the local runbook,
seed/reset procedure and evidence record. Tasks are `LSE-01`…`LSE-06` in the
track document.

**Non-goals and unchanged gates.** Production/staging deployment (D-139),
real ZarinPal payment or credentials, real Kavenegar SMS, live webhooks, paid
external AI, destructive data changes, production media provider (G-5),
shipping provider (row 11), and D-168 sealed-template re-attestation remain
owner-gated. The phase-6 **B1 credentials** row is unchanged. LSE may use only
local synthetic data and may not touch `.cloud-attachments/` or user-owned
untracked files.

**Status:** COMPLETED 2026-11-12 (local/offline verification); completion evidence
is appended to the LSE track document and `TODO.md`. This decision changes no
production, credential or provider authorization.

---

## D-175 — Multi-carrier shipping registry and selection policy

**Date:** 2026-11-12
**Status:** Approved by direct owner instruction
**Source:** the owner approved the next track: a multi-carrier shipping provider
layer with three selectable checkout options (Iran Post, Tipax, local courier),
configuration-only disablement/restriction, and no code changes for those modes.

**Decision.** Implement the **MCS — Multi-Carrier Shipping Track** in
`docs/roadmap/MULTI_CARRIER_SHIPPING_TRACK.md`. Commerce gains one declarative
carrier registry and one selection/quote policy:

- stable existing ids `POST_PISHTAZ` (Iran Post), `TIPAX_PAY_ON_DELIVERY`
  (Tipax) and `EXPRESS_COURIER` (local courier);
- carrier enablement, priority, coverage, weight/dimension limits, pricing, ETA
  and capability flags in the registry, not in checkout/order code;
- three configuration modes through `COMMERCE_SHIPPING_ENABLED` only — all,
  subset, exactly one (and `none` as a fail-closed negative mode); optional
  priority override and a validated full JSON override;
- checkout shows only enabled+eligible carriers, ordered by priority, with the
  first eligible preselected and an explicit no-eligible refusal;
- the chosen carrier is stored immutably on the order (`carrier_id` +
  `carrier_name`) and shown to the merchant; legacy NULL orders remain valid;
- one adapter interface with deterministic address-free parcel/shipment hashes
  and a local sandbox adapter per carrier, 15 s timeout, bounded retries only for
  transient errors, and **no fallback** to another carrier.

**Boundary.** This selects/records a local shipping choice layer only. It does
not call Iran Post, Tipax or any courier endpoint, does not buy labels, does not
issue barcodes and does not wire the Python Phase 12 `SandboxCarrier` /
`Phase12Attestation` / OMS boundary. Real carrier credentials, contracts, API
calls, tracking and go-live remain owner-gated (D-045 / D-139). Payment, SMS,
media, AI and deployment are unchanged.

**Known local constraint.** Commerce has no per-SKU weight/dimension data; MCS
uses a declared parcel-estimation policy (packaging grams + grams per item +
fixed parcel dimensions) and validates it against carrier limits. This is
documented, not presented as a real carrier measurement.

**Status:** implementation and local verification recorded in the MCS track
document and `TODO.md`. This decision changes no production, credential or
provider authorization.

---

## D-176 — Default AI runtime: locally hosted Ollama, provider-neutral paid API optional

**Date:** 2026-11-12
**Status:** Approved by direct owner instruction; implementation **COMPLETED
(local/offline) 2026-11-12**. No paid provider, credential or deployment was
activated.
**Source:** the owner directed that the default AI runtime use a locally hosted
model through Ollama, with no paid AI API required for development, while
keeping a provider interface so a paid API can be added later by configuration
without rewriting business logic.

**Decision.** The **development default** for the AI runtime is a locally hosted
Ollama model reached at the loopback daemon
(`OLLAMA_BASE_URL=http://127.0.0.1:11434`, model selected by `OLLAMA_MODEL`).
No OpenAI, Anthropic, DeepSeek or other paid API key is required for local
development. The existing provider-neutral boundary remains authoritative:

- `AiProvider` / `ModelRouter` stay the only business-facing seam; tasks,
  contracts, proposal lifecycle, HITL, provenance and observability do not know
  which vendor answers.
- Ollama is one `AiProvider` implementation, not a parallel AI subsystem.
- `MockAiProvider` remains the deterministic **test/air-gapped fallback**; it is
  no longer the intended development default once D-176 is implemented.
- A paid provider (OpenAI/Anthropic/DeepSeek or another compatible API) can be
  added later as a drop-in `AiProvider` selected by configuration/routing policy,
  with no rewrite of tasks or business rules.
- The local path must fail closed with a clear error when the Ollama daemon or
  model is unavailable. It must not silently substitute a paid provider; mock
  responses are limited to tests or an explicitly requested fallback.
- The default endpoint is loopback. A non-loopback Ollama host is refused by
  the current implementation; any future override would require an explicit
  owner decision, not a silent default.

**Cost and credentials.** Local inference has no paid per-token API cost. D-063
cost accounting remains active; a local tariff is zero/known, and unknown
provider tariffs are still flagged rather than guessed. D-045 is unchanged: no
API key, token, credential or secret is added to source, docs, logs or fixtures.
The paid adapters and their credential gates (D-066) remain available but
off by default.

**Implemented state (local, 2026-11-12).** The shipped
`DEFAULT_ROUTING_POLICY` now routes every task to `ollama`; a mock-only router
used by tests keeps an explicit `MOCK_ROUTING_POLICY`, so the offline harness is
unchanged. `OllamaProvider` no longer requires `AI_LIVE_ENABLED` or a paid key:
it requires `OLLAMA_MODEL`, accepts only a loopback `OLLAMA_BASE_URL`, and is
built with a localhost transport by
`local/services/ai_runtime_factory.py` (`build_default_ai_router`). The HTTP
client lives in `local/services/ollama_transport.py`, keeping
`local/canonical/` free of network libraries (D-116). A missing daemon/model
raises a clear Class-A/Class-B error; there is no paid or mock fallback in this
factory. Tests inject transports and open no sockets.

**Relationship to earlier decisions (append-only, no historical rewrite).**

- D-008: the autonomy, validation, provenance and “AI never invents facts”
  rules remain; only its implication that the default runtime is a paid
  “API-based” service is amended by this decision.
- D-062: the `AiProvider` boundary, strict contracts and router remain exactly
  as approved; only the default local implementation changes from mock to
  Ollama. Mock remains the test implementation.
- D-066: paid live-provider gates remain in force. Local Ollama is not a paid
  live provider, so it must not require a paid API key; any non-loopback host
  is still an explicit owner decision.
- D-129: any Ollama adapter must pass the same provider-conformance contract.

**Implementation acceptance criteria (verified locally).**

1. The default routing target for development is the local Ollama provider;
   a paid provider is selectable only by explicit configuration.
2. `OLLAMA_MODEL` selects the model; the default endpoint is loopback, and a
   non-loopback endpoint is refused without an explicit owner override.
3. A missing daemon/model produces a clear fail-closed error; no paid provider
   is contacted as a fallback.
4. The existing `AiProvider`, strict output contracts, proposal/HITL pipeline
   and authority boundaries are unchanged.
5. Tests remain zero-network by default, and provider conformance plus the
   applicable Python/live-wiring checks pass. No real API key is used.
6. Documentation and `.env.example` now describe the implemented local
   behavior; no production behavior is claimed.

**Verification (2026-11-12).** `py_compile` passed for the changed runtime,
provider, gate, service and test modules. D-176/provider/security suites:
**279 tests, 0 failures, 12 skips** (skips need live PostgreSQL). The broader
AI/fashion suite: **590 tests, 0 failures, 12 skips**. Existing provider
conformance (D-129) now includes an injected-transport Ollama conformance case
and passes. `local/scripts/validate_ai_engine_live.py` offline drill: **15/15,
exit 0**. A real call with no daemon running at `127.0.0.1:11434` returned
Class-`A` with “Ollama daemon unreachable … Start `ollama serve`”, while the
routing policy reported `ollama` — fail-closed behavior demonstrated. No live
model generation, external network or paid key was used. Full Python discovery:
2,850 run with 4 environment-dependent failures (Docker/live-PostgreSQL absent)
and 115 skips; none is in the changed AI path.

**Owner gates.** Real paid provider selection, paid API calls, external AI
credentials, production deployment and any non-loopback Ollama endpoint remain
owner-gated (D-045/D-066/D-139). This decision authorizes the local
implementation only, not a production AI connection.

---

## D-177 — Editorial storefront visual system (Phase 1 design foundation)

**Date:** 2026-11-14
**Status:** Approved by direct owner instruction (visual review of the rendered
storefront, then explicit approval to commit)
**Source:** the owner's Phase 1 validation instruction: finish and commit the
already-implemented editorial design foundation, without beginning the next
redesign phase, on local/mock data only.

**Decision.** The customer storefront gets its own measured visual system, the
`--sf-*` token layer in `commerce/src/app/globals.css`, scoped to
`[data-surface="storefront"]` in markup and deliberately SEPARATE from the
D-171 §3 merchant-panel tokens (`--cp-*`). The storefront is an editorial fashion
surface; the merchant panel is a data surface. One palette per surface, neither
inheriting the other's hexes:

| Token | Value | Meaning |
| --- | --- | --- |
| `--sf-canvas` | `#f6f2ec` | warm ivory page |
| `--sf-surface` | `#fffdf9` | card / drawer surface |
| `--sf-surface-muted` | `#efe8dd` | muted block |
| `--sf-ink` | `#17130f` | near-black warm ink |
| `--sf-ink-muted` | `#6a5f54` | captions, eyebrows |
| `--sf-edge` / `--sf-edge-strong` | `#e2d8c9` / `#b9a892` | decorative hairlines |
| `--sf-accent` | `#7a6234` | muted brass, discount labels |
| `--sf-inverse` / `--sf-ink-inverse` | `#14110e` / `#faf6ef` | inverted primary action |

**Measured contrast (WCAG 2.2 AA floor 4.5:1), from the committed tokens:**

| Pairing | Ratio |
| --- | --- |
| `--sf-ink` on `--sf-canvas` | **16.57:1** |
| `--sf-ink` on `--sf-surface` | **18.19:1** |
| `--sf-ink-muted` on `--sf-canvas` | **5.57:1** |
| `--sf-ink-muted` on `--sf-surface` | **6.12:1** |
| `--sf-ink-muted` on `--sf-surface-muted` | **5.11:1** (lowest) |
| `--sf-accent` on `--sf-surface` | **5.70:1** |
| `--sf-ink-inverse` on `--sf-inverse` | **17.46:1** |

These are enforced, not merely documented: `storefront-theme.test.ts` parses the
CSS token block, fails any pairing below 4.5:1, pins the D-171 merchant values
(`--cp-canvas #f8fafc`, `--cp-surface #ffffff`, `--cp-text #0f172a`,
`--cp-text-muted #475569`, `--cp-primary #1e40af`) to prove the storefront
restyle did not drag the admin palette with it, and asserts the token block
encodes no physical side (direction stays a document-level switch).

**Display face.** Storefront headings use Noto Naskh Arabic, self-hosted at build
time by `next/font` (`--font-editorial`), paired with Vazirmatn as the body face
for prose and numerals. A Naskh serif is what makes the shop read as a fashion
catalog rather than a data panel; self-hosting keeps `font-src 'self'` accurate
and requests no third-party font origin at runtime.

**Interaction set.** Hairline rules (`--sf-edge`, decorative only — never the sole
border of a control), 44px minimum touch targets on storefront actions, the
editorial link/button primitives in `storefront-primitives.tsx`, and a scoped
focus ring `[data-surface="storefront"] :focus-visible` in warm ink at 2px with
3px offset. The ring is a SHAPE as well as a colour, so focus is never conveyed
by colour alone; it replaces the merchant panel's blue ring on storefront
controls only, and the D-171 ring remains in force for every admin control.

**Phase 1 scope DELIVERED (this decision's committed surface).** Masthead/header,
hero, category circles, product cards (3:4 imagery, display-face titles, Persian
availability plus Latin code), catalogue rails with hairline headings, editorial
footer, and the empty/unavailable states. Routes, product data, cart behaviour,
admin tokens and every server action are unchanged. The homepage title is set to
`absolute` so the tab no longer reads «فروشگاه پوشاک · فروشگاه پوشاک».

**Verification (owner visual review 2026-11-14).** Rendered at 390px and 1440px
and checked at 320px for horizontal overflow (no document overflow on home,
catalog or PDP: 303 ≤ 320); Persian RTL typography, 3:4 image crops, navigation,
and admin isolation were inspected in a real browser. Evidence: `review/`
screenshots (`home-390`, `home-1440`, `catalog-390`, `catalog-1440`, `pdp-390`,
`pdp-1440`, `cart-drawer-390`, `admin-login-1440`). Defects found in that review
and repaired inside the foundation: Persian eyebrow letter-spacing that broke the
joined script, category discs oversized at 1440, a two-row (140px) mobile
masthead, the duplicated document title, and the admin-blue focus ring.

**Known environmental limiter (not a code defect).** Three `media-orphans`
symlink tests fail on this Windows host with `EPERM` from `fs.symlink`, because
creating symlinks requires Developer Mode or `SeCreateSymbolicLinkPrivilege`.
They are left unskipped and unweakened; they pass where symlink creation is
permitted. A fourth Windows-only failure was a genuine path-portability
assumption (a literal `/tmp/media-root` against a `path.resolve`-derived root)
and was fixed in the same commit.

**Not in this decision.** The catalog browser, PDP gallery/price block, cart
drawer and checkout shell still use `--cp-*` and are the remaining Phase 2
surfaces. This decision authorizes no deployment, no live provider, no
credential, and no production change (D-045/D-139 unchanged).

**Status:** IMPLEMENTED and VERIFIED locally/offline; committed 2026-11-14 after
owner visual approval. No production, credential or provider gate is changed.

**Amendment — Phase 2A cart drawer (2026-11-14, append-only).** The drawer is a
CUSTOMER surface, so it adopts the same `--sf-*` layer through a
`surface="storefront"` chrome on the shared Modal; the merchant default
(`surface="panel"`) is unchanged, including its focus behaviour. Inside the
drawer the admin blue primary, admin radius, admin whites and the admin focus
ring are gone, while every accessible name, role, H2 heading level, Radix focus
trap, Escape handling and the quantity live region are preserved.

**Focus restoration and fallback priority.** The storefront cart button is not a
Radix `Dialog.Trigger` (it lives in the header, the drawer is rendered by the
layout), so Radix had no trigger to restore and focus fell to `<body>`. The
drawer now remembers its opener in Radix's `onOpenAutoFocus` and restores it from
`onCloseAutoFocus` (`preventDefault()` first), with this strict priority:

1. **Opener** — the element focused when the drawer opened (header button, or
the PDP add button), if it is still connected, enabled, visible and focusable;
2. **Trigger** — the visible header cart button (`[data-cart-trigger]`);
3. **Landmark heading** — `focusStorefrontLandmark()`: the first `h1`/`h2` inside
   `#main-content`, or the landmark itself when no heading exists, made
   programmatically focusable with `tabindex="-1"` ONLY when it lacks one and
   cleaned up on blur, so normal Tab order never changes.

Focus therefore never rests on `document.body`, inside the unmounted dialog, or
on an arbitrary hidden element. No timeout is used; the decision is synchronous
within Radix's close event. Decision logic is in `src/lib/focus-return.ts`.

**Verification of Phase 2A.** `scripts/check-cart-focus.mjs` drives real system
Chrome on loopback (18/18): keyboard open, Tab and Shift+Tab trapping, Escape and
the close control returning to the trigger, the PDP add button as opener, a
removed opener falling back to the trigger, both preferred targets removed
falling back to the visible `#main-content` heading, a painted ink focus ring,
and no horizontal overflow at 320px with a populated drawer. Native 390x844 and
1440x900 screenshots were generated and preserved for owner review; that review
is still PENDING and no approval is claimed here. Offline decisions and the
source contract are pinned in `focus-return.test.ts` and
`storefront-theme.test.ts`. Final gates: typecheck, lint and build exit 0;
**588 tests, 585 pass**, with only the three known Windows `fs.symlink` `EPERM`
tests failing (environmental, unskipped and unweakened). No deployment,
credential, provider or production change is implied.

**Phase 2B — catalog editorial baseline (2026-11-14, append-only).** The
catalog is the second customer surface to adopt the Phase 1 editorial layer
(D-177), and it keeps its behaviour exactly: the server still sends the
published cards once, and faceting, search, price range, availability and paging
still run in the browser over `@/lib/catalog-filters`. What changed is chrome and
phone ergonomics.

- **Page and rail.** Eyebrow, display-face `h1` and a hairline rule replace the
  admin `text-cp-display` heading. The filter rail paints `--sf-surface` ivory
  (`#FFFDF9`) with a `--sf-edge` hairline (`#E2D8C9`) and the 2px `--radius-sf`,
  and its controls use the storefront field and chip vocabulary instead of the
  panel's 8px/blue primitives. Pressed facets are ink blocks (`--sf-ink`, inverse
  text) and still carry `aria-pressed`; colour swatches keep a visible
  `--sf-edge-strong` border on both ivory and ink; the price ranges and checkbox
  use the ink accent with a 44px band and their labels/description intact.
- **Mobile disclosure (390).** The whole rail is collapsed by default behind a
  button that reports `aria-expanded` and controls the panel via `aria-controls`;
  the desktop rail (`lg:`) is always open regardless. This is what puts a product
  title and price inside the first 390x844 viewport instead of after seven filter
  groups. Filtering remains instant and unchanged while open.
- **Grid and skeleton.** Two columns at 390, three from `lg`, with a 16px phone
  gutter and the 24px editorial gutter above it. The loading skeleton is the
  card's exact geometry — 3:4 image, caption/title/price/stock lines, same widths
  and gaps — so hydration does not shift the grid. It paints its own warm muted
  blocks because the panel `Skeleton` hard-codes the cool admin fill.
- **States.** The no-results block and `StorefrontUnavailable` are ivory/hairline
  editorial notices (`role="status"` preserved); the admin warning `Banner` is no
  longer used on customer surfaces.

**Owner visual approval (2026-11-14).** The owner manually inspected and approved
all seven native Phase 2B captures: mobile grid (`catalog-390`), mobile filters
open (`catalog-390-filters`), desktop (`catalog-1440`), and both unavailable and
both skeleton states at 390 and 1440. Evidence from that review: the visual script
passed **22/22** in real Chrome on loopback (disclosure, instant filtering, clear,
panel ivory + hairline computed styles, ink range accent, no 390 overflow), and a
temporary local harness rendered the real unavailable notice and skeleton
(**19/19** geometry/token checks; removed after capture, no database or
environment touched). Gates on the committed tree: typecheck, lint and build exit
0; **592 tests, 589 pass**, with only the three known Windows `fs.symlink` `EPERM`
tests failing. No deployment, credential, provider or production change is
implied; PDP and checkout remain on `--cp-*` for Phase 2C.

**Phase 2C — PDP editorial baseline (2026-11-14, append-only).** The product
page is the third customer surface restyled under D-177, and the last one whose
LOGIC was deliberately left where it is: `src/lib/variant-selection.ts` still owns
preselection, the full published size list, disabled cells, the level the badge
may claim, the quantity cap and the cart line. No rule was rewritten in the
component; `storefront-theme.test.ts` keeps every admin token and primitive out
of the PDP files while the funnel suite still drives the matrix.

- **3:4 hero.** The gallery uses the same portrait crop as the catalog card, so a
  colour change no longer jumps between a square and a portrait frame and the
  editorial grid reads as one publication. Zoom (mouse-origin scaling), the
  swipeable thumbnail rail, colour-scoped photos and the accessible labels are
  unchanged; the selected thumbnail is an ink border plus `aria-current`, never
  colour alone. Missing images render an ivory/hairline 3:4 placeholder instead of
  a dashed admin box.
- **Desktop 7fr/5fr.** At 1440 the page is a `minmax(0,7fr) / minmax(0,5fr)`
  gallery/buy-box grid with a 56px gutter: the image keeps enough width to read as
  the product, while the buy box stays a single narrow column so price, stock,
  colour, size, quantity and the CTA scan top to bottom without wrapping into a
  second column.
- **Mobile order.** One column: gallery, then the whole buy box, THEN the long
  description and specifications. Purchase controls therefore precede prose in
  document order, and the 3:4 hero is intentionally the catalog crop rather than
  a shorter mobile-only ratio. The CTA still sits below the option chips at 390
  (no sticky CTA is added: nothing demonstrated a need, and a sticky bar would
  need its own focus/occlusion review).
- **Level-only stock.** The indicator is a dot + Persian label + Latin code
  (`IN` / `LOW` / `OUT`), with the explanatory sentence beside it. Raw quantities
  never reach the browser, and state is never colour-only. Out-of-stock size
  cells remain visible and disabled, labelled «ناموجود», so a customer learns
  that this colour has no L instead of losing the button.
- **Size chart: manual focus restoration, deliberately.** The chart is the only
  PDP modal switched to `surface="storefront"`; the shared admin Modal default is
  untouched. Its trigger is a plain button (not a Radix `Dialog.Trigger`), so
  Radix's close event would otherwise land focus on `<body>`. The PDP supplies
  `onCloseAutoFocus`, calls `preventDefault()` and focuses the remembered guide
  button synchronously — the same class of fix as D-177 Phase 2A, with no timeout
  and no change to Radix's trap, Escape handling or close-button semantics. The
  table inside is hairline `sf-code` markup and marks the selected size's row.

**Owner visual approval (2026-11-14).** The owner manually inspected and approved
all five native Phase 2C captures: the 390 layout, the 1440 layout, the
size-chart modal, the add-to-cart drawer state, and the missing-image
placeholder. Evidence: `scripts/check-pdp-visual.mjs` passed **23/23** in real
Chrome on loopback (display face, 3:4 hero, colour re-scoping, disabled
out-of-stock cell, quantity reveal, drawer line, focus return to the add button,
storefront chart chrome, Escape focus return, buy box before description at both
widths, two-column desktop, no 390/1440 overflow), the Phase 2A cart-focus
regression still passed **18/18**, and the temporary missing-image harness passed
3/3 before removal (no data, database or environment change). Gates on the
committed tree: typecheck, lint and build exit 0; **593 tests, 590 pass**, with
only the three known Windows `fs.symlink` `EPERM` tests failing. No deployment,
credential, provider or production change is implied. The checkout shell and its
order-success state remain on `--cp-*` for Phase 2D.

**Phase 2D — checkout shell and order-result experience (2026-11-14, append-only).** The checkout is the fourth and final Phase 2 customer surface to adopt the D-177 editorial layer. This phase is **presentation-only**: submission order, field validation, cart preflight, idempotency, shipping eligibility, server-computed totals, payment status, cart clearing, redirects and every server action are unchanged.

- **Shell.** `commerce/src/app/(storefront)/checkout/page.tsx` now uses the editorial header, display face, hairline rule and `--sf-*` notice states. It still renders no form when the canonical repository or shipping configuration is unavailable; the fail-closed message is now an editorial notice rather than an admin banner.
- **Form and summary.** `CheckoutForm` uses `sfField`, `sfButton`, `sfChip`-equivalent shipping cards, editorial section headings, hairline totals and storefront notices. The 390 layout is a single column; 1440 is the checkout/summary grid (7fr/5fr). No price, eligibility or quantity rule moved out of `checkout-submit.ts`, `checkout-rules.ts` or `shipping.ts`.
- **States.** Loading, empty cart, validation errors, price-change warnings, server refusals, transport-unknown outcomes and the inline order result all use the storefront layer. Field errors keep their `role="alert"`, `aria-invalid` and `aria-describedby` wiring. Notices and the result keep `role="status"`.
- **Sandbox result.** After a successful local write the now-cleared form and zero-total summary are no longer left beside the outcome; only the result remains. It keeps the established heading «سفارش ثبت شد», shows the gateway's `UNAVAILABLE` status, states that the order is «در انتظار پرداخت» and explicitly says no online payment was taken. No mock/live payment mode, provider credential or production path was enabled.
- **Accessibility/interaction.** Keyboard order through the fields is unchanged and still paints the storefront ink focus ring. No new focus movement or modal was introduced. Empty and success panels are centred only on wide screens; the single-column phone layout is unchanged.
- **Verification (2026-11-14).** `npm run typecheck`, `npm run lint` and `npm run build` exit 0. Offline suite: **594 tests, 594 pass, 0 fail, 0 skipped** on this macOS host (the three Windows symlink `EPERM` tests were not exercised). `node scripts/check-checkout-visual.mjs` against a disposable loopback PostgreSQL fixture and local `next dev`, with payment deliberately unconfigured: **41/41 real-Chrome checks** — empty cart, validation wiring, keyboard order/focus ring, 320/390/1440 layout without overflow (including the long order UUID), synthetic successful write, `UNAVAILABLE`/`PENDING` result, cart cleared, form/summary removed after success. Native full-page captures (temporary review artifacts): `review/phase-2d-checkout-390.png`, `phase-2d-checkout-1440.png`, `phase-2d-checkout-empty-390.png`, `phase-2d-checkout-errors-390.png`, `phase-2d-checkout-success-390.png`, `phase-2d-checkout-success-1440.png`.
- **Owner approval (2026-11-14).** The owner manually inspected and approved all six native Phase 2D captures. The temporary `review/` directory was removed after approval by owner instruction; the paths above are historical. No deployment, credential, live provider, real payment, SMS, carrier, AI service or production change is implied (D-045/D-139 unchanged).
- **Status:** COMPLETE local/offline and **owner-approved 2026-11-14**; authorized for commit and fast-forward push to `origin/main`.

**D-177 Phase 3 — stability, UI/UX audit and full E2E (2026-11-15, COMPLETE).** This phase repaired the stability and interaction gaps found after the editorial checkout/PDP/catalog redesigns. It changes no admin styling, server pricing rule or payment behavior.

- **Increment 1 retained.** The already-verified working-tree changes remain: the close-focus race in the cart drawer and size chart re-asserts the opener only when focus falls to `<body>`; unbroken product titles use `break-words` and the phone checkout grid uses `grid-cols-[minmax(0,1fr)]`; the cart-focus suite now waits for a real restored button rather than merely matching page text.
- **Checkout validation focus.** Client-side validation now runs before the shipping pre-check via `checkoutCustomerErrors` (shared with `submitCheckout`), so an empty submit cannot be diverted to a carrier notice. `CheckoutForm` focuses the first invalid field on the next frame, after React commits `aria-invalid` and `aria-describedby`, while all four `role="alert"` errors remain announced. Browser evidence: E2E and checkout visual both wait for `document.activeElement === #checkout-name`.
- **Loading boundary and reduced motion.** The catalog route now has `loading.tsx`; it shares `CatalogPageHeader` with the page, reserves the phone disclosure row and the desktop 320px filter rail, and renders three editorial `ProductGridSkeleton` cards. The desktop rail reserves 61rem so the footer cannot enter/leave the viewport during the swap. Skeleton blocks use `motion-reduce:animate-none`; with `prefers-reduced-motion: reduce` the computed `animationName` is `none`.
- **Expanded interaction coverage.** E2E now decrements a line to one (minus disabled), increments to the five-piece maximum (plus disabled), removes the only line, confirms the empty state survives reload, rejects an unknown coupon with `کد تخفیف معتبر نیست.`/`[couponCode]`, and submits the valid order. The PDP visual check now treats the committed zero-image seed as a first-class state (explicit placeholder, no missing `<img>` query) while retaining colour, disabled-size, add-to-cart, focus-return and size-chart checks.
- **Verification (2026-11-15).** Full E2E **68/68**; fail-closed **13/13**; checkout visual **42/42**; catalog visual **22/22**; PDP visual **24/24**; cart focus **19/19 on three consecutive runs**; `npm run verify` **594/594 tests, 0 fail, 0 skipped**; `npm run build` exits 0. CLS is **0.0000** on initial `/`, `/catalog`, the PDP and `/checkout`, and on home→catalog navigation at 390px and 1440px with the loading skeleton observed; initial-load and navigation shift counts are zero. Browser runs used a disposable loopback PostgreSQL fixture and local Chrome only.
- **Scope / limitations.** The checkout outcome remains `UNAVAILABLE`/`PENDING` because no payment provider is configured, as required. No production, deployment, provider credential, real order or customer data was used. The Windows symlink `EPERM` cases were not exercised on this macOS host. No owner visual approval is claimed for this verification-only phase.
- **Status:** COMPLETE local/offline; authorized by the owner on 2026-11-15 for commit and fast-forward push to `origin/main`.

> **Reconciliation note (append-only, 2026-12-28, F-25):** primary actions across the storefront, admin and seller panels now use one shared design token — `--primary-action: #1e40af` with `--primary-action-ink: #ffffff` (exposed as `--sf-primary` in the storefront and `--cp-primary` in admin/seller). White on `#1e40af` = **8.72:1**; `#1e40af` against white = **8.72:1**, against `#f8fafc` = **8.34:1**, and against `#f8f9fa` = **8.27:1**. `--sf-inverse` remains the storefront brand/overlay ink, not a primary-action colour. The earlier D-177 rows above are preserved unchanged per §2.1.

---

## D-178 — B7 local copy-preview pipeline (Steps 1–3)

**Date:** 2026-11-28
**Status:** Approved by direct owner instruction (B7 Steps 1–3); **IMPLEMENTED and
VERIFIED locally/offline; UNCOMMITTED** (nothing staged, committed or pushed).
**Source:** the owner's three sequential instructions to build a local
copy-preview CLI, wire it behind the authenticated admin panel, and complete the
merchant preview UI, all on local/mock data only.

**Decision.** The fashion product edit page gains a merchant-facing,
**read-only** copy preview for the three approved channels — Website/SEO,
Instagram and Telegram — built in three separable steps:

1. **Step 1 — CLI.** `local/scripts/fashion_copy_preview.py` renders one JSON
   document for three channels (`seo_copy.v1`, `caption_proposal.v1`,
   `telegram_announcement.v1`) from a product brief on stdin, through the
   canonical `FashionCopywritingEngine` on the deterministic `MockAiProvider`
   and `MOCK_ROUTING_POLICY`. It seals sockets, touches no database, credential,
   shell or disk, and exits 0/1/2 (ok / contract-or-generation failure with a
   stderr description / input-usage error).
2. **Step 2 — bridge.** `commerce/src/server/ai/copy-preview.ts` spawns the CLI
   by **fixed absolute path** with argv and `shell: false`, a minimal
   secret-free child environment, a **20 s timeout**, **256 KiB stdout** and
   **8 KiB stderr** caps (SIGKILL on breach), and re-validates the returned
   document independently (mock, sealed, dry-run, `persisted:false`, exactly
   three contract-valid channels). `copy-brief-session.ts` holds the current
   brief **server-side** per verified operator; the parameterless
   `'use server'` action re-checks `getAdminSession()` and never accepts a brief
   from the client. The bridge has no repository/database import.
3. **Step 3 — UI.** Separate sections per channel, a copy button for every
   generated text field, and a single «استفاده در فرم محصول» button for
   `seo_copy.web_copy_fa` → the product form's own `descriptionRaw` state. The
   panel sits OUTSIDE the product `<form>`, has no submit control, and applying
   requires a direct click. Loading, success, timeout, missing-brief,
   invalid-output and unauthorized states are explicit Persian states; repeated
   clicks are blocked while generation runs.

**Restrictions (binding on all three steps).** Mock provider only · no external
or paid AI · no production deployment · no automatic save or publish · no
database persistence from preview · no payment or SMS changes · no
Docker-to-host Ollama connection · the existing product form remains the source
of truth · **B7 does not reopen completed phases** (Phase 1–27, D-172 Phase 6,
D-173 G0, LSE, MCS, SF-UI, D-176, D-177).

**Verification (2026-11-28).** Step 1
`local/tests/test_phase4_fashion_copy.py` **52/52**; Step 2
`commerce/src/server/ai/copy-preview.test.ts` **13/13** (including the real
subprocess); Step 3 `commerce/src/components/admin/copy-preview-panel.test.ts`
**14/14** (per-channel rendering, copy buttons, transfer into form state, no
automatic update, no automatic save/submit, error states, repeat protection).
`npm run test:build` exit 0 and focused `eslint` exit 0. The full flow was
verified in a real browser on a disposable loopback PostgreSQL fixture and a
throwaway app copy: preview → per-field copy (clipboard text exact) → manual
transfer into the form, with the form state changing only after the click and
the product row's `md5(description_raw)` unchanged. `npm run typecheck` still
exits non-zero **only** for the pre-existing, unrelated
`commerce/src/app/admin/layout.tsx` typed-route error, which B7 did not touch.

**Known limitations.** Mock drafts are canned (schema-keyed, not
product-specific) · brief session storage is in-memory per process with a
30-minute TTL (`NO_BRIEF` after expiry/restart) · only SEO body text maps to an
existing product form field · the bridge's absolute script path is
machine-specific absolute script path
(`/Users/sh/Documents/AI-Online-Business-Engine/local/scripts/fashion_copy_preview.py`),
so moving the repository requires editing it · the pre-existing `layout.tsx`
typecheck error remains unresolved.

**Not in this decision.** No deployment or production activation, no paid or
external AI, no credential, no payment/SMS change, no database schema or data
change, no Docker-to-host model connection, and no reopening of any completed
phase. G-4/decision 9 (AI provider) and the production gates (D-045/D-139)
remain exactly as recorded.

**Status:** IMPLEMENTED and VERIFIED locally/offline; UNCOMMITTED.

## D-179 — Phase 4 §4.1 Instagram copy-quality hardening (template v1.1.0 + hygiene guard)

**Date:** 2026-11-28
**Status:** Approved by direct owner instruction (the owner asked for the v1.1.0
template, the hygiene guard and their tests). **IMPLEMENTED and VERIFIED
locally/offline.**
**Related:** D-172 §4.1 (fashion copywriting engine), D-067 (template versioning
registry), D-052 (failure taxonomy, Class B), D-176 (local Ollama default),
D-178 (B7 — unchanged by this decision), PROJECT_RULES §7 (AI never invents
facts).

**Situation.** A focused evaluation of the local-only Instagram path (10
realistic Persian product briefs, two samples each, through
`FashionCopywritingEngine` → `build_default_ai_router` → loopback Ollama) showed
that `llama3.2` produced no publishable caption: transliteration and Latin script
in 9 of 13 accepted outputs, 3 captions that were the bare product title, 0 of 10
with a call to action, and one degenerate repeated-syllable run. A stronger local
model (`qwen2.5:7b`) improved length and markedly reduced Latin script, but
introduced literal `<br>`, nonce hashtags and invented product details. The
existing guard covered only price/link/discount tokens and hashtag vocabulary, so
every one of those defects passed validation.

**Decision.** Harden ONLY the Instagram caption channel, in two parts, with no
contract, schema or routing change:

1. **A new immutable template version**
   `local/templates/fashion_instagram_caption/v1.1.0.json` (D-067: a shipped
   version is never edited; `TemplateRegistry.get()` selects the highest shipped
   semver, so activation needed no code change). `v1.0.0` stays shipped and
   byte-identical. The prompt keeps the tone contract and adds Persian-only
   output, no HTML/markdown, at most two lines, facts limited to
   title/fabric/season/seller notes, a required closing CTA, approved-vocabulary
   hashtags only, and an empty `media_ref`. Its `response_contract` is byte-equal
   to the registered `caption_proposal.v1`.
2. **A deterministic caption hygiene guard** in `local/canonical/fashion_copy.py`
   (`caption_text_problems` + `check_caption_hygiene`), wired into
   `FashionInstagramCaptionTask._check_divergence` only. It raises **Class-B
   divergence — never a repair** (D-052) on: Latin or foreign script (Cyrillic,
   Devanagari, CJK), HTML/markup, a missing call to action, an invented colour
   (approved vocabulary, or a `رنگ X` claim the brief never states), an invented
   numeric size, and a placeholder `media_ref` (`None`/`IMAGE`). Quoting a fact
   the seller stated remains allowed, the same principle the existing
   invented-facts guard applies to a quoted price.

**Local model.** The evaluation model is selected purely by `OLLAMA_MODEL` at
`resolve_ollama_settings` → `build_default_ai_router`, so `qwen2.5:7b` was used
with **no code change** and the repository hard-codes no model name;
`OLLAMA_BASE_URL` stayed `http://127.0.0.1:11434`, and a non-loopback host is
refused by `_require_loopback_ollama_url`. Every run was `dry-run`: nothing
persisted, no external or paid provider, zero cost. This is NOT a provider
selection — register row 9 and G-4 remain OPEN.

**Verification (2026-11-28).** `local/tests/test_ai_guard_v1_1_0.py` **22/22**
(language, script, markup, CTA incl. "CTA only in alt text", invented vs quoted
colour, ZWNJ folding, numeric size, `media_ref`, template selection/contract/hash,
`v1.0.0` immutability, end-to-end Class-B, Telegram no-regression);
`local/tests/test_phase4_fashion_copy.py` **52/52** (three fixtures updated
deliberately for the new rule: CTA added to the caption fixture and the stub, the
stub returns the Persian tone label instead of the Latin slug, and the version pin
asserts the selected version per channel plus `v1.0.0` still shipping);
`local/tests/test_ai_bridge.py` **16/16**; adjacent suites green
(`test_phase4_fashion_trends` 52, `test_phase5_social_bundler` 85,
`test_phase4_provider_gate` 58, `test_phase24_portability` 28,
`test_phase7_ai_runtime_m2` 25, `m3` 20, `test_fashion_template_renderer` 17);
commerce `npm test` **635/635** (`copy-preview.test.ts` 13/13). The B7 CLI still
exits 0 with `provider=mock`, `network=sealed`, `persisted:false`.

**B7 is untouched.** The B7 CLI, its authenticated bridge, its brief session store
and its admin preview UI were not modified, and B7 remains complete, unchanged and
**mock-only** (D-178). The mock caption gained a closing CTA so the canned draft
satisfies the new guard; a mock draft is still schema-keyed and not
product-specific.

**Known limitations.** CTA and hygiene are hard divergences, so local acceptance is
expected to be near zero until a model obeys v1.1.0 (the evaluation produced 0/10
CTAs) — fail-closed is intended. A colour asserted without the word «رنگ» and
outside the approved vocabulary («پیراهن سرخ») is NOT detected; the test
`test_colour_without_the_word_rang_is_the_known_gap` pins that gap rather than
implying coverage. No merchant-panel or storefront caller uses the hardened path.

**Not in this decision.** No contract, schema or routing change · no provider
selection (row 9 / G-4 OPEN) · no external or paid AI · no credential · no
database or data change · no deployment or production activation (D-045/D-139) ·
no change to B7, Phase 5 publishing, payment or SMS · no reopening of any
completed phase.

**Status:** IMPLEMENTED and VERIFIED locally/offline.

## D-180 — B7 and the local-stack launcher committed; unreferenced local modules left out

**Date:** 2026-11-28
**Status:** **Recorded** (commit record). This decision grants no new authority and
reopens nothing.
**Related:** D-178 (B7), D-179 (Instagram copy hardening), PROJECT_RULES §19
(git rules), §16 (secrets).

**Situation.** After D-178 was written, the B7 files were still uncommitted, and
the local stack launcher carried an unrelated defect. The working tree also held
two local modules that no caller imports.

**Decision.**

1. **B7 Steps 1–3 are committed** as **`b6de86d`** (`feat(commerce): add the B7
   local copy-preview pipeline`). D-178's "UNCOMMITTED" statement records the
   state when it was authored and is superseded here as a state note only — the
   original text is not edited (append-only, PROJECT_RULES §2.1). D-178's scope,
   restrictions and known limitations continue to bind: mock provider only, no
   external or paid AI, no automatic save or publish, no database persistence
   from the preview, no payment/SMS change, product form remains the source of
   truth, and no completed phase is reopened.
2. **`local/scripts/local_env.py` is committed** as **`d595e9c`**
   (`fix(local): resolve the repo root and compose project correctly`). ROOT was
   one directory short, so `COMPOSE_FILE` pointed at
   `local/local/infra/docker-compose.yml`, and the compose project was
   `engine-local` while the running stack belongs to `infra`. Verified on the
   live machine (`COMPOSE_FILE` exists; container label
   `com.docker.compose.project=infra`; the reset message names the six volumes the
   compose file declares). No container was recreated and no volume deleted.
3. **Left uncommitted on purpose:** `local/canonical/fashion_template_renderer.py`
   with `local/tests/test_fashion_template_renderer.py` (a deterministic non-AI
   renderer that passes its own 17 tests but has **no caller** and no decision
   entry, so it is not an authorized, integrated path), and
   `local/scripts/prototype_narrow_ai_preview.py` (a write-nothing diagnostic
   prototype from the copy-quality evaluation, not a supported entry point).
   Discarding them was not done; they remain in the working tree.

**Verification.** Local `test_phase4_fashion_copy` 52/52 and `test_ai_bridge`
16/16 (68/68 together); CLI smoke over three briefs exits 0 with
`provider=mock`, `network=sealed`, `persisted:false`; commerce `npm test`
**635/635** including the copy-preview bridge, panel and transfer suites. The six
failures in the full `local` discovery run reproduce identically on untouched
`HEAD` `94072f9` (ai_bridge root-discovery import, two security-sweep findings in
the committed `test_ai_bridge.py`, the pinned D-168 chain digest, the live-PG
analytics cursor, and the Docker-image pull in the dokploy runtime drill); none
is attributable to these commits.

**Not in this decision.** No code, contract, schema or routing change beyond the
two commits above · no secret, credential, database, cache, build output or
runtime artifact committed · no provider selection (row 9 / G-4 stay open) · no
deployment or production activation (D-045/D-139) · no amendment, reset or
rebase of `5b3a7c7` or any earlier commit.

## D-181 — B7 acceptance walkthrough verified on a host-run local server; container Python gap recorded

**Date:** 2026-11-29
**Status:** **Recorded** (verification and limitation record only). This entry
grants no new authority and reopens nothing.
**Related:** D-178 (B7 scope, restrictions, known limitations), D-180 (B7 commit
record), PROJECT_RULES §2.1 (append-only), §16 (secrets).

**Situation.** D-178 and D-180 recorded B7 as implemented and verified through
unit suites plus a browser flow on a throwaway app copy. The feature had not been
re-run as a criterion-by-criterion acceptance pass against the live local demo
stack, and its container runtime had never been exercised.

**Recorded verification (2026-11-29).** Acceptance criteria 1–7 all passed —
criteria 1, 2 and 4–7 in a browser, criterion 3 by an anonymous HTTP action
POST — against a local demo fixture, served by a **temporary host-run
`next dev` bound to `127.0.0.1`** and backed by the local demo database on
`127.0.0.1:55433`. Observed surface: 3 channel sections, 11 copy buttons and
exactly one «استفاده در فرم محصول»; the preview reported `mock-1`, routing
`mock-only`, `network: sealed`, `database: not-connected`, `writes: none`,
`mode: dry-run`, `persisted: false`; that POST carried the real `Next-Action` id
and redirected (`307`) to the login screen, returning **no** preview payload; the
form textarea was untouched by the preview and changed only
after a direct apply click; and `md5(description_raw)` was identical before and
after. D-178's binding restrictions (mock provider only, no external or paid AI,
no automatic save or publish, no database persistence from the preview, product
form remains the source of truth) were observed unchanged.

**Recorded limitation (container runtime).** Served from `commerce-dev-web`, the
same panel answers `PREVIEW_UNAVAILABLE`: the dev service runs `node:20-alpine`
with **no `python3` interpreter**, while the bridge spawns `python3` on a fixed
absolute script path, so the spawn fails `ENOENT` and the bridge fails closed.
The container was not repaired in this environment — no package mirror was
reachable from the container and the image registry answered `403` — therefore
**no compose, image or code change was made or implied**. B7 preview inside that
container stays unavailable until an image carries `python3`. A host-run
development server is the only configuration in which B7 has been verified so
far; this entry does **not** establish it as a supported long-term deployment
shape, and it does not change the documented demo runtime (the
`commerce-dev` stack in `docs/runbooks/local-commerce-demo.md`).

**Documentation.** The walkthrough state is recorded in `TODO.md` (append-only B7
record, 2026-11-29); the fixture-loading method and the host-run prerequisite are
recorded in `docs/runbooks/local-commerce-demo.md` §7.

**Not in this decision.** No new B7 implementation authority · no change to the
B7 panel, bridge, action, CLI, contracts or isolation rules · no compose,
Dockerfile or image change · no provider selection (row 9 / G-4 stay open) · no
Phase 6 entry, deployment or production activation (D-045/D-139) · no username,
password, password hash, session secret, database credential or environment-file
content recorded.

## D-182 — B7 copy engine finalized: deterministic Arm A renderer; local LLMs dropped

**Date:** 2026-12-05
**Status:** Approved by direct owner instruction; **IMPLEMENTED** locally (model tag
removed, decision recorded, wiring verified, benchmark scratch cleaned). Nothing
was deployed or published.
**Source:** the owner's instruction after the B7 copy-quality benchmark (three
arms compared on 24 briefs / 72 channel outputs).

**Decision.**

1. **Local LLMs are dropped for B7.** No Ollama model — including
   `partai/dorna-llama3:8b-instruct-q4_0` and the pre-existing `qwen2.5:7b` — is
   part of the B7 copy path, its acceptance criteria or its runtime.
2. **Arm A is final.** The deterministic template renderer
   (`local/canonical/fashion_template_renderer.py`, exposed through
   `local/scripts/fashion_copy_preview.py`) is the **permanent production copy
   engine for merchant preview**.
3. **One path, fail-closed.** The B7 chain — CLI → `commerce/src/server/ai/copy-preview.ts`
   → the parameterless authenticated Server Action → the admin panel — stays
   renderer-only. Each layer validates the same registered contracts
   (`seo_copy.v1`, `caption_proposal.v1`, `telegram_announcement.v1`) and refuses
   rather than repairs. No provider selection, model name, environment variable
   or routed task can move the B7 path onto a model; there is no fallback.

**Benchmark basis and its limits.** Arm A produced contract-valid drafts for
**72/72** channel outputs (**24/24** briefs) with zero invented claims and zero
placeholders. Dorna-1 8B and `qwen2.5:7b` each produced **20/72** valid outputs
and **0/24** complete briefs, failing the copy-quality, schema/hygiene and
vocabulary gates (G1, G4, G5); determinism was mixed (6/6 and 5/6) and the
human-rubric gates (G2/G3, Krippendorff α) were never assessed because no human
scores exist. **No benchmark adoption verdict was issued** — the two model arms
did not clear the required gates. Dropping local LLMs for B7 is therefore an
**owner product decision**, not a claim that the benchmark proved a model
unsuitable on every axis.

**Model store (2026-12-05).** The Dorna tag was removed with `ollama rm` through a
short-lived loopback daemon (started only for the removal and stopped
afterwards). The registry manifest, the 4,661,211,712-byte model layer and the
tag's other layers were deleted; no manifest references `dorna` remain and
`ollama list` no longer shows the tag. Available space rose from 18,424,652 KiB
to 22,976,604 KiB (**+4,551,952 KiB ≈ 4.34 GiB**). No other model was deleted:
`qwen2.5:7b`, `llama3.2:latest` and the unrelated HF GGUF remain in the store.

**Wiring verified (2026-12-05).** Two CLI runs over the same brief produced
byte-identical output (SHA-256 `185807a6b877b829fcf0f35e2b2cb2c4c343245ee59b07d5cbc989f2363f692f`),
with exactly the three channels, `mode: dry-run`, `persisted: false`,
`provider: mock`, `routing_policy: mock-only`, `network: sealed`,
`database: not-connected`. The TypeScript bridge still spawns only the fixed
script path with argv and `shell: false`, and re-checks mock/sealed/dry-run,
exactly three contract-valid channels and the Telegram cap. The action remains
parameterless and re-checks `getAdminSession()`. Suites:
`test_fashion_template_renderer` **32/32** and `test_copy_quality_benchmark`
**32/32** pass.

**Unchanged.** D-176 (the local-AI runtime default for *other* AI tasks) is not
amended; B7 simply does not use it. D-178/D-181 restrictions remain: mock /
renderer only, no external or paid AI, no automatic save or publish, no database
persistence from preview, no Docker-to-host Ollama connection, product form stays
the source of truth. Production activation remains owner-gated (D-045/D-139)
even though the engine choice is final.

**Record retained.** The benchmark harness
(`local/scripts/benchmark_copy_quality.py`), its fixtures
(`local/fixtures/copy_benchmark_v1.json`) and its tests
(`local/tests/test_copy_quality_benchmark.py`) are committed as the reproducible
evidence for this decision. The `/tmp/b7-copy-benchmark` scratch directory and
other temporary run files were removed after the numbers above were recorded.

**Not in this decision.** No deployment or publication · no provider selection
for non-B7 AI tasks · no change to contracts, panel UI, database, payments, SMS
or Docker · no reopening of completed phases.

## D-183 — B7 copy variety batch: stable-hash variant banks and tone-aware SEO

**Date:** 2026-12-05
**Status:** Approved by direct owner instruction; **IMPLEMENTED** locally/offline
(renderer + tests + docs). Nothing deployed or published; no commit or push.
**Source:** the owner's instruction to implement the first scoped B7
copy-quality improvement batch after D-182.

**Decision.** The deterministic renderer gains a small bank of fact-safe Persian
blocks per channel and tone, selected by a stable hash of the canonical,
validated inputs; SEO becomes tone-aware. The three channels, the three tones,
the fact inputs and every isolation/fail-closed rule are unchanged.

1. **Variant banks.** Instagram now has three hooks, three bodies and three CTAs
   per tone; Telegram has three leads and three CTAs per tone; SEO has graduated
   meta-description frames plus a tone-specific web-copy lead. Every block may
   only restate a supplied fact, give a styling/ordering instruction, or point
   at the product page / DM / the channel's own ID.
2. **Deterministic selection.** `_stable_variant_index()` hashes
   `title|fabric_type|season|color|fit|tone`, the channel and the slot name with
   SHA-256 and takes the first 8 bytes modulo the bank size. No randomness,
   clock or process state: the same brief is byte-identical on every run, while
   different products spread across the bank.
3. **SEO tones.** `seo_copy` now varies its web-copy lead by tone and selects
   its meta description from tone-specific plus shared frames. The four
   contract lengths (50–160 meta, 40–3000 web body) are unchanged.
4. **Claim removal.** The SEO frames this batch touched no longer offer
   «مشاورهٔ سایز» (an unsupported sizing service) or «رنگ‌های موجود» (an
   availability claim); they point at the product page and order-by-message
   instead. No new CTA destination, link, price, discount, delivery,
   availability or service was introduced.

**Blocked item — optional colour/fit propagation.** Tracing found no verified
single-valued product fact to carry:
- `products` has no colour or fit column; colour and size exist only as rows of
  `product_variants` (`color_name`, `size`), a multi-row size × colour matrix,
  and `getProductForEdit` does not load variants. Choosing one row's colour as
  "the" product colour would invent a product-level fact and could contradict
  the variant matrix.
- There is no fit field anywhere; the closest existing data is the variant
  `size` matrix, which is not a fit attribute.
Adding a colour/fit field to the brief would therefore require either a new
repository read with multi-row aggregation semantics (a new fact source) or a
schema migration, which this batch is not authorised to add. Per the
instruction, that part was **not implemented**; `ProductFacts.color`/`fit`,
their guards and their absence-when-unset behaviour are unchanged and remain
covered by the existing FULL/SPARSE tests. The CLI still rejects `color`/`fit`
as unknown brief fields (exit 2), exactly as before.

**Verification (2026-12-05).**
- `local/tests/test_fashion_template_renderer.py` **36/36** pass (4 new
  variant-bank tests: representative-product variety, deterministic replay,
  tone-aware SEO, and per-entry fact-safety/destination checks).
- `local/tests/test_copy_quality_benchmark.py` **32/32** pass.
- Commerce `npm run test:build` exit 0; `copy-preview.test.js` **16/16**;
  `copy-preview-panel.test.js` **14/14** (real CLI subprocess path unchanged).
- CLI replay of a 3-brief, 3-tone document produced the same SHA-256 twice
  (`5246a1a8…`), `mode: dry-run`, `persisted: false`, all channels contract-valid;
  meta descriptions measured 147–148 chars.

**Not in this batch.** No SMS channel · no new tones · no category or occasion
fields · no raw `notes` in copy · no change to contracts, bridge, action, panel,
session store, database, Docker, payments or deployment · no commit or push.

## D-184 — B7 editorial polish, reachable tone-aware SEO metas, intent-based CTAs

**Date:** 2026-12-05
**Status:** Approved by direct owner instruction; **IMPLEMENTED** locally/offline.
Nothing staged, committed, pushed or deployed. D-182/D-183 remain in force.
**Source:** the second scoped B7 copy-quality batch, on top of the uncommitted
D-183 change.

**Decision.** Persian wording, SEO meta selection and CTA design are improved
inside the existing three channels, three tones, contracts and safety
boundaries. No new channel, field, tone, data source or service is introduced.

1. **Editorial pass over every Instagram and Telegram bank entry.** Weak or
   unnatural fragments were replaced: «ساده بمان», «پارچه را امتحان کن»,
   «کار را تمام کن», «… رسید», «راحت و بی‌دردسر», «آمادهٔ ست شدن» and the
   availability-flavoured Telegram lead «برای {season} آماده است» are gone.
   Entries now give styling instructions or state supplied facts only.
2. **Intent-based CTAs.** Both channels now offer three distinct intents per
   tone — viewing product details, starting an order, and asking a general
   product question — through the destinations the preview already has
   (Instagram DM, the Telegram channel ID). No literal URL, size/colour
   consultation or other service appears. Each entry contains a CTA marker
   the shared Telegram/Instagram hygiene guard recognises.
3. **Reachable tone-aware SEO metas.** The meta bank is now compositional:
   `head(title/fabric/season) + tone opener + shared workflow closer`, with an
   empty opener for long titles. Frames that would exceed 160 are dropped, never
   cut, and every emitted frame is contract-valid on its own (50–160). The
   stable hash selects among the 140–160-eligible frames.
4. **No contract or flow change.** `seo_copy.v1`, `caption_proposal.v1` and
   `telegram_announcement.v1` are untouched; the CLI, bridge, action, session
   store and panel were not modified.

**Measured verification (2026-12-05).**

- On a short/medium/long title matrix (2, 12 and 40-character titles), each tone
  has **3–8 eligible meta frames**, every emitted candidate is 50–160, the
  selected meta is 140–160, and the three tones select **3 distinct metas** for
  each title. Longer seasons/fabrics were also exercised down to 2-character
  titles with at least two eligible frames per tone.
- A fixed 20-title × 3-tone corpus (60 briefs) reaches **every** Instagram and
  Telegram bank entry in all three tones (hook, body, CTA, lead, CTA); no
  unreachable entry remains.
- `local/tests/test_fashion_template_renderer.py` **38/38**; 
  `local/tests/test_copy_quality_benchmark.py` **32/32**; commerce
  `npm run test:build` exit 0, bridge **16/16**, panel **14/14**.
- CLI replay of the same three-brief document is byte-identical; sample metas
  measured 143–157 characters.

**Unchanged / not in this batch.** No colour, fit, variant aggregation, new
hashtags, SMS, tones, category fields, raw notes, persistence, migration, paid
AI, deployment, Docker or Ollama change. Existing fail-closed behaviour,
schemas, length caps and exact three-channel output are preserved.

## D-185 — B7 SEO order CTA points at the product page, not messaging

**Date:** 2026-12-05
**Status:** Approved by direct owner instruction; **IMPLEMENTED** locally/offline.
Nothing staged, committed, pushed or deployed. D-182–D-184 remain in force.
**Source:** the read-only acceptance review finding that SEO order CTAs said
«… برای ثبت سفارش پیام دهید» with no messaging destination on the website.

**Decision.** Inside the existing `seo_copy.v1` contract, an order CTA in the
SEO meta frames and rendered web copy now sends the shopper to the existing
product page instead of an unspecified message action. The details intent
continues to point at the same product page; no other channel or intent changed.

- Meta closers that mention an order now say «… سفارش را از همان‌جا ثبت کنید»
  (or «… همان‌جا ثبت کنید») alongside «صفحهٔ محصول»; no SEO frame contains
  «پیام».
- `_render_seo` web copy says «… و سفارش را از همان صفحه ثبت کنید».
- No claim about live payment, delivery, pricing, availability or any other
  service was added. The product page and checkout routes are the real,
  existing destinations (`(storefront)/products/[slug]`, `(storefront)/checkout`).

**Verification (2026-12-05).**

- Every SEO candidate was re-measured against title lengths 2–40 with short and
  long fabric/season values: **at least 3 eligible 140–160 frames per tone** in
  every case. The short/medium/long matrix keeps 3–8 eligible frames per tone,
  the selected meta is 140–160 and is a member of its candidate set, and the
  three tones still select three distinct metas.
- Tests now assert that no SEO frame contains «پیام», every ordering frame also
  contains «صفحهٔ محصول», the selected meta is one of the candidates, and web
  copy orders through the product page.
- `test_fashion_template_renderer` **38/38**; `test_copy_quality_benchmark`
  **32/32**; commerce build exit 0, bridge **16/16**, panel **14/14**.
- The documented 50–160 fallback for titles that cannot fit 140–160 is retained.

**Unchanged / not in this batch.** Three channels and tones; contracts; the
Instagram/Telegram intent CTAs; colour/fit; hashtags; SMS; category; raw notes;
persistence; paid AI; deployment; Docker/Ollama.

## D-186 — B7 extreme valid briefs get a contract-valid SEO fallback

**Date:** 2026-12-05
**Status:** Implemented locally/offline after the B7 quality review.
Nothing staged, committed, pushed or deployed. D-182–D-185 remain in force.
**Source:** corpus review of declared-valid maxima (`title` 200,
`fabric_type` 60, `season` 40) — every SEO frame, including the clipped-title
fallback, exceeded 160 characters, so a valid brief was refused fail-closed.

**Decision.** Keep the 140–160 preference and the 50–160 contract, but make
the fallback a short ladder that omits (never invents or cuts) facts when even
the clipped-title frame overshoots: title stays clipped on a word boundary,
then colour/season may be omitted. The ladder is consulted only when no frame
is 50–160, so candidate sets and byte-identical output for ordinary briefs are
unchanged.

**Verification (2026-12-05).**

- `test_fashion_template_renderer` 38/38 incl. new max-title + max-fabric +
  max-season cases; meta 50–160, points at «صفحهٔ محصول», no «پیام».
- Normal corpus unchanged; replay byte-identical; renderer median **0.4228 ms**
  per three-channel pack vs **0.4236 ms** at HEAD (same host, 9×200 runs,
  warm — no regression; difference within noise).
- `test_copy_quality_benchmark` 32/32; commerce build exit 0, bridge 16/16,
  panel 14/14.

**Known remaining limitation (not fixed here).** A 60-character
`fabric_type` is still refused by the pre-existing 60-character hashtag cap
(`#<fabric>` is 61), before SEO rendering. That is a separate guard and left
unchanged for a dedicated fix.

## D-187 — B7 max-length fabric: omit the over-long tag, keep the fact

**Date:** 2026-12-05
**Status:** Implemented locally/offline during the D-186 boundary review.
Nothing staged, committed, pushed or deployed. D-186 stays as written; this
entry supersedes its "known remaining limitation" only.
**Source:** `fabric_type` is valid up to 60 characters, but its hashtag token
`#<fabric>` is 61 and hit the 60-character tag cap in the hashtag stage, so a
declared-valid brief failed closed before SEO/contract validation. Reproduced
through `render_pack` and the CLI (exit 1, empty stdout).

**Decision.** `_bounded_tags` filters tags whose token exceeds 60 characters
and keeps the rest (IG ≤10, Telegram ≤3). The fact itself stays in the caption,
alt text and meta; only the unusable tag is omitted. Tags are never truncated,
so no unapproved term is published, and the vocabulary guard still runs over
every emitted tag. The SEO fallback ladder now keeps the first (most
informative) fitting frame, so a 60-character fabric stays in the meta instead
of being dropped because of hash selection.

**Verification (2026-12-05).**

- `test_fashion_template_renderer` **39/39**, incl. a full three-channel
  `render_pack` case at 60-char fabric + 40-char season: ≥1 tag per channel,
  all ≤60 chars, fact still in the caption, meta 50–160 with «صفحهٔ محصول».
- CLI boundary brief: exit 0; IG 7 tags, Telegram 2, meta 136 chars; replay
  byte-identical. Genuinely invalid input still fails closed (title 201,
  fabric 61, tabs, unknown tone → `TemplateRenderError`; CLI exit 2/1).
- Normal corpus (18 cases) byte-identical to HEAD; benchmark 32/32; commerce
  build exit 0, bridge 16/16, panel 14/14.

## D-188 — B7 taxonomy-aware template matrix (garment class drives the copy)

**Date:** 2026-12-09
**Status:** Implemented locally/offline. Nothing staged, committed, pushed or
deployed. D-186/D-187 stay as written.
**Source:** the B7 copy review showed that one neutral bank styled every
garment the same way: an evening dress could receive «برای ست‌های روزمره»,
fabric named in the title was repeated as «پارچهٔ کتان», and the SEO keyword
list claimed a size guide («راهنمای سایز») that no product page provides.

**Decision.** Add a deterministic garment classifier and a category × tone
styling matrix; contracts, CLI fields and environment variables are unchanged.

1. **Inference.** `infer_garment_category(title)` matches whole tokens after
   removing zero-width joiners, so «کت» matches «کت کتان» but never «کتان».
   Fixed keyword lists and fixed priority: formal > seasonal > casual, then the
   neutral fallback for titles that name no known class. No model, no network.
2. **Framing.** Neutral base banks stay the fallback. Category override banks
   replace hooks, bodies, Telegram leads, SEO web leads and SEO meta openers:
   formal uses occasion wording only (no «روزمره» / «بپوش و برو» / «همه‌روزه»),
   casual uses everyday wardrobe wording, seasonal uses layering wording.
3. **Fabric repetition.** When the title already names the fabric, sentences
   that name it again are filtered out of the bank, `{fabric_part}` is empty,
   and the meta/web headline drops the fabric phrase. The fact stays in the
   spec bullets and in the hashtag.
4. **SEO.** `SEO_INTENT_KEYWORDS` no longer contains «راهنمای سایز»; no
   replacement service claim was added. Meta stays 50–160 chars (140–160
   preferred) and always points at the product page.

**Verification (2026-12-09).**

- `test_fashion_template_renderer` **50/50**: new `CategoryMatrixTests`
  (inference incl. whole-token «کتان»/«کت» and priority, formal has zero casual
  styling tokens, casual/seasonal wording, fabric repetition, no size-guide
  keyword, meta bounds per class, tone divergence per class, bank fact-safety)
  and a category-aware bank reachability sweep (39 briefs × 3 tones per class).
- `test_copy_quality_benchmark` **38/38**, incl. formal dress, casual outerwear
  and seasonal knitwear cases and zero «راهنمای سایز» on all 24 fixtures.
- Commerce `test:build` exit 0; bridge **16/16**; panel **14/14**.

**Known limitation.** The classifier is keyword-based by design; a garment word
outside the lists gets neutral framing, never a guess. Adding a class means
adding a keyword and its bank, not changing the renderer logic.

## D-189 — B7 five tones reachable from the merchant panel; compound-season allowance stays factual

**Date:** 2026-12-09
**Status:** Implemented locally/offline. Nothing staged, committed, pushed or
deployed. D-182–D-188 remain in force; this narrows neither and reopens nothing.
**Source:** the B7 tone batch added `promo` and `minimal` to the renderer, CLI and
bridge, but the admin panel still offered three tones, so the new tones were
unreachable. Separately, a valid compound season («بهار و تابستان») failed closed
because its published tag token was not an allowed merchant term.

**Decision.**

1. **Five tones in one selector.** The copy-preview panel renders
   `COPY_PREVIEW_TONES` (`luxury`, `casual`, `trendy`, `promo`, `minimal`) with
   Persian labels. The renderer's `TONES`, the CLI's `TONE_PRESETS`, the bridge's
   list and the panel options use the same IDs.
2. **Tone is the only request-side value.** A new
   `selectCopyPreviewToneAction(tone)` re-checks `getAdminSession()`, accepts only
   an allowlisted tone, and updates only the tone of the server-held session
   brief. `generateCopyPreviewAction` stays parameterless: title, fabric, season
   and product id still come from the server render.
3. **Allowance is factual.** Merchant terms stay limited to the stated
   `fabric_type` and `season`, their `_`-joined tag form and the derived
   `استایل_<season>` tag. Title and raw `notes` are still not exempt, so a note
   cannot smuggle vocabulary past the guard. A near-miss in a tag is still
   refused.
4. **Stale copy is cleared.** Changing the tone after a ready preview resets the
   panel, so text from one tone is never shown under another. A running request
   keeps its busy state.
5. **Apply stays single-field.** Only `seo_copy.web_copy_fa` → `descriptionRaw`,
   written to React form state on a click; the product form remains the only save
   path.

**Verification (2026-12-09).**

- Python **168/168**: renderer, benchmark, Phase 4 copy and AI bridge suites.
- Commerce `typecheck` exit 0, `test:build` exit 0, bridge + panel **41/41** (40
  before the new reset test).
- Real-Chrome acceptance **18/18** on the local demo stack with mock payment and
  mock SMS: five-tone selector; `promo` and `minimal` each render SEO, Instagram
  and Telegram with no `PREVIEW_FAILED`; the caption changes with the tone; the
  promo copy states no discount, percent, price or code; apply fills only the raw
  description; reload restores the saved product (`description_raw` md5 and
  `updated_at` unchanged).
- `git diff --check` exit 0.

**Known limitations.** The tone lives in the per-operator session brief with a
30-minute TTL (`NO_BRIEF` after expiry). The AI assistant panel keeps its own
three tones; it is a separate surface and is not part of B7.

**Not in this decision.** No schema or migration, no contract change, no new
channel, no colour/fit field, no payment/SMS change, no Ollama or live provider,
no deployment, no commit.

## D-190 — the deterministic B7 5-tone engine is the assistant's offline mode and bridge fallback

**Date:** 2026-12-11
**Status:** Implemented locally/offline. Nothing staged, committed, pushed or
deployed. D-176 (assistant fail-closed), D-189 (five tones on the product panel)
and D-182–D-188 stay in force; this decision adds a second engine to the
assistant page and does not reopen any earlier phase.
**Source:** `/admin/assistant` had exactly one engine — the loopback Python
bridge over local Ollama. With Ollama stopped, every generation failed closed
with `AI_UNAVAILABLE — موتور هوش مصنوعی محلی آماده نیست` and the merchant got no
copy at all, while the B7 renderer already produced contract-checked copy for the
same facts, fully offline. D-189's known limitation ("the assistant keeps its own
three tones") made the gap explicit.

**Decision.**

1. **Two engines, one brief.** The assistant page now offers (a) the
   deterministic B7 renderer — five tones, three channels in one run, no model,
   no network — as its default mode, and (b) the unchanged single-channel
   Ollama bridge. The five-tone selector drives both paths; the bridge already
   accepts `luxury | casual | trendy | promo | minimal`, so its allowlist in
   `assistant.ts` was widened to the same five IDs.
2. **Product pick or manual brief.** The merchant may select a stored product
   (`listProducts` gives the titles; `loadAssistantProductBriefAction(id)` reads
   only title/fabric/season through `getProductForEdit` after a session and UUID
   check) or type the brief directly. Either way the browser may send only
   `productId, title, fabricType, season, notes, tone`.
3. **The deterministic path reuses the B7 bridge, not a copy of it.**
   `runDeterministicCopy` validates the brief (lengths, five-tone allowlist, PII
   and URL refusal, plain-identifier product id) and then calls the existing
   `runCopyPreview`, so spawn rules are unchanged: fixed absolute script,
   argv-only `shell: false`, minimal secret-free child environment, timeout and
   output caps, and `parseCopyPreviewOutput`'s second shape check (mock
   provider, sealed network, dry-run, no writes, exactly three channels).
4. **Graceful fallback, narrow by design.** `generateAssistantCopyAction` still
   calls `handleAssistantRequest` first. It re-renders the SAME channel with the
   deterministic engine only for availability failures — `AI_UNAVAILABLE`,
   `AI_TIMEOUT`, `AI_NOT_CONFIGURED`. `UNAUTHORIZED`, `AI_UNAUTHORIZED`,
   `AI_REFUSED`, `AI_INVALID_RESPONSE` and `VALIDATION_ERROR` are returned
   unchanged, so a bad token or a content refusal never becomes silent copy.
   The fallback answer names its engine (`provider: b7-deterministic`) and
   carries the warning «پل هوش مصنوعی محلی پاسخ نداد؛ متن با موتور قطعی B7 ساخته شد.».
5. **Still no write path.** Neither mode persists, publishes, saves the product
   form or sends a message; output exists only in the response.

**Verification (2026-12-11).**

- Commerce `npm run typecheck` exit 0; `npm run test:build` exit 0.
- `npm test` **659 tests, 659 pass, 0 fail** (full existing suite plus the new
  `assistant-deterministic.test.ts`: five tones accepted, sixth refused, PII and
  bad product id refused, unauthorized never runs the engine, three channels
  returned, per-channel proposal mapping, and fallback refused when the engine
  refuses).
- Real Chrome on the demo stack (`http://127.0.0.1:13001/admin/assistant`, host
  Ollama **stopped**): five tone options (`luxury, casual, trendy, promo,
  minimal`); a product pick filled the brief; each of the five tones generated
  SEO, Instagram and Telegram sections with no error code; the Instagram
  caption changed with the tone (178/199/214/172/153 chars); the single-channel
  bridge button returned `provider: b7-deterministic` with the fallback warning
  and no `AI_UNAVAILABLE`.
- Payment stayed `mock`, SMS stayed `SMS_LIVE_ENABLED=false`; no provider,
  token or secret was added or read.
- `git diff --check` exit 0.

**Known limitations.** The deterministic engine is template-based: it renders
from the stated facts only and makes no creative inference, so it is a fallback,
not a replacement for the local model. A fallback happens after the bridge's own
timeout, so a hung (not refused) bridge makes the merchant wait for that timeout
first.

**Not in this decision.** No schema or migration, no contract or channel change,
no change to the product-page copy panel (D-189), no live AI provider, no
payment/SMS change, no deployment, no commit.

## D-191 — "Apply to Product" persists B7 copy into the product row (description + SEO meta description)

**Date:** 2026-12-11
**Status:** Implemented and verified locally/offline. Nothing staged, committed,
pushed or deployed. D-190 (deterministic engine), D-189 (five tones) and D-172
§2.1 (product edit) stay in force; this decision adds the ONE write path from
the copy engine into the catalog.
**Source:** Both B7 surfaces could generate and copy text, but the merchant had
to paste it into the edit form and save. The product panel's «استفاده در فرم
محصول» only filled a form input (never the database), and the assistant panel
had no write path at all. There was also no column for the generated SEO meta
description: the storefront derived its snippet from the first 160 characters of
`description_raw`.

**Decision.**

1. **One explicit control.** «اعمال روی محصول» exists on the product edit
   preview panel and in the assistant console when a stored product is selected.
   It is a real button, never an effect: nothing is written on render, on
   generate, or on a tone change.
2. **New column, same row.** Migration `0009` adds `commerce.products.meta_description`
   (`text`, nullable). A null value means "derive the snippet from
   `description_raw`", so every product written before today keeps its current
   SEO behaviour. The storefront's `generateMetadata` now prefers the stored
   value when it is non-empty.
3. **Narrow write.** `applyProductCopy` writes `description_raw`,
   `description_html`, `meta_description` and `updated_at` only. The payload type
   (`ProductCopyWrite`) cannot name price, discount, status, title, category,
   variants, stock or media. A normal product form save carries the stored
   `meta_description` through unchanged, so a later edit cannot clear it.
4. **Guardrails.** `applyProductCopyAction` runs behind `withAdminRepository`
   (session check first, then the database gate); the service re-checks the
   product UUID, refuses an empty description and caps the description at 20,000
   characters and the meta at 320. Text is normalised (CRLF → LF, control
   characters removed, trimmed) and the HTML body is re-derived with
   `toDescriptionHtml`, the same escaping the create path uses.
5. **Clear feedback.** Success shows «روی محصول اعمال شد»; a refusal shows the
   server's Persian message; a network failure gets its own banner. Revalidation
   refreshes the admin list, the edit page, inventory, the catalog and the
   product page.
6. **No other side effect.** Payment stays mocked, SMS stays off, and the action
   makes no external network call — the copy is already in the browser from the
   offline B7 engine.

**Verification (2026-12-11).**

- Commerce `npm run typecheck` exit 0.
- `npm test` **669 tests, 669 pass, 0 fail** — the new
  `product-copy.test.ts` (write scope, derived HTML, meta clear, sanitisation,
  malformed/unknown id, empty and oversized refusals) and
  `copy-apply-action.test.ts` (anonymous body refused with `UNAUTHORIZED` before
  validation), plus the panel test for the button, busy state and both banners.
- Real Chrome on the demo stack: login, `/admin/products/02c012ec-…/edit`,
  generate preview, click «اعمال روی محصول» → success banner; then
  `/admin/assistant`, pick the same product, generate three channels, click
  «اعمال روی محصول» → success banner. PostgreSQL afterwards: the product keeps
  `base_price=1240000`, no discount, `status=PUBLISHED`, 5 variants and
  `sum(stock_quantity)=16`; `description_raw` and `meta_description` hold the
  generated Persian copy and `updated_at` moved.
- `git diff --check` exit 0.

**Known limitations.** The apply writes the whole SEO body, so a merchant who
edited the form text manually loses that unsaved edit when they click apply. The
meta description is not shown in the edit form yet; it is visible through the
storefront metadata and readable in the database.

**Not in this decision.** No channel-contract change, no change to the copy
engine or its CLI, no live AI provider, no payment/SMS change, no deployment,
no commit.

## D-192 — the SEO meta description is editable in the product edit form

**Date:** 2026-12-11
**Status:** Implemented and verified locally/offline. Committed as
`feat(catalog): make product SEO meta description editable (D-192)`. No deploy.
D-191 (the column and the copy-apply write) stays in force; this decision gives
the same column its ordinary panel input.
**Source:** D-191 added `commerce.products.meta_description` and wrote it from
the B7 copy preview, but the admin edit form had no field for it. The merchant
could only see the value through the storefront metadata or the database, and a
wrong or empty value could not be corrected except by applying generated copy
again.

**Decision.**

1. **One field on the existing form.** «توضیح متا (SEO)» is a textarea on
   `/admin/products/[id]/edit`, filled from the stored value and empty when that
   value is null. A counter shows `n / 320`. The hint states the fallback: when
   the field is empty, the storefront uses the first 160 characters of the
   product description.
2. **Same save path.** The field is part of `ProductUpdatePayload` and the
   existing `updateProductAction`; there is no new action, table or route. The
   admin session guard (`withAdminRepository`) still runs before any validation
   or write.
3. **Optional, so older callers cannot clear it.** `metaDescription?:
   string | null`. `undefined` (the field omitted) keeps the stored value; an
   explicit `null` or a blank string clears it. This preserves the D-191
   guarantee that a normal form save never wipes an applied value.
4. **One text rule for both writers.** The D-191 normalisation moved to
   `commerce/src/lib/copy-text.ts` (`sanitizeCopyText`,
   `normalizeMetaDescription`, `MAX_DESCRIPTION_CHARS`,
   `MAX_META_DESCRIPTION_CHARS`) and `product-copy.ts` re-exports it. CRLF
   becomes LF, C0/C1 control characters are stripped, the value is trimmed,
   blank becomes null, and the 320-character limit is checked on that normalised
   text — in the validator AND in the copy-apply path, from the same constants.
   A value over 320 is refused before any write with a Persian field message.
5. **Only the meta column changes with this field.** The save still writes the
   full edit payload, but a meta-only submission sends the other fields back as
   stored, so price, discount, status, title, slug, category, description,
   variants, stock and media are untouched (proven by a service test).
6. **No other side effect.** Payment stays mocked, SMS stays off, and no
   external call is made.

**Verification (2026-12-11).**

- Commerce `npm run typecheck` exit 0.
- `npm test` **675 tests, 675 pass, 0 fail** — five new service tests (save,
  clear on null and on blank, omission keeps an applied D-191 value, control
  characters and CRLF, 320 accepted / 321 refused with zero writes) and one new
  action test (an anonymous 321-character body still gets `UNAUTHORIZED` with no
  field detail).
- Real Chrome, same product: generated the B7 copy in the `promo` tone, clicked
  «اعمال روی محصول», reloaded the edit page, and the applied 143-character meta
  description appeared in «توضیح متا (SEO)» (`143 / 320`), matching the
  generated text and the stored column. The original copy fields were restored
  afterwards.
- Real Chrome on the demo stack, product `02c012ec-…` (`shomiz-abrishami-yaghe-gard`):
  the field opened with the stored 150-character value and `150 / 320`; 321
  characters showed `321 / 320`, the save was refused next to the field
  («توضیح متا نباید بیش از 320 نویسه باشد.») and the stored value did not
  change; a 53-character value saved, survived a reload and appeared in the
  published `<meta name="description">`; clearing it saved an empty field, the
  database column became null and the published page showed the description
  fallback. The original value was restored through the same form afterwards.
- `git diff --check` exit 0.

**Known limitations.** The counter and the server both count UTF-16 code units
(the `String#length` rule D-191 already used), so an emoji counts as two. The
field is plain text; there is no rich-text editor and no live search-snippet
preview.

**Not in this decision.** No schema or migration change (the column exists from
D-191), no channel-contract change, no change to the copy engine or CLI, no live
AI provider, no payment/SMS change, no deployment.

**Files.** `commerce/src/lib/copy-text.ts` (new), `src/contracts/catalog.ts`,
`src/lib/validation.ts`, `src/server/services/products.ts`,
`src/server/services/product-copy.ts`,
`src/components/admin/product-edit-form.tsx`,
`src/app/admin/products/[id]/edit/page.tsx`,
`src/server/services/product-edit.test.ts`, `src/server/actions/product-edit-action.test.ts`.

## D-193 — «اعمال روی محصول» asks before it overwrites an unsaved form edit

**Date:** 2026-12-11
**Status:** Implemented and verified locally/offline. Committed as
`fix(catalog): protect unsaved product copy edits during B7 apply (D-193)`. No
deploy. D-191 (the apply write) and D-192 (the editable meta field) stay in
force; this decision closes the unsaved-edit limitation both recorded.
**Source:** D-191 wrote the whole generated description and meta description, so
a merchant who had edited either field in the form lost that edit on one click,
with no warning. D-192 added the meta field and made the same loss reachable in
two fields.

**Decision.**

1. **A baseline in the form, not the database.** The edit form keeps the two
   copy values as they were last saved. The baseline starts from the row, moves
   on a successful «ذخیرهٔ تغییرات» (to the normalised text the server stores)
   and moves to the applied text after a successful apply. No extra fetch or
   server change is needed.
2. **One pure conflict rule.** `conflictingApplyFields` in
   `copy-preview-model.ts` reports a field only when BOTH hold: the form value
   differs from the baseline (an unsaved edit) and the generated value differs
   from the form value (the apply would replace it). An edit already equal to
   the generated text, or a form that matches the saved row, needs no
   confirmation and applies directly.
3. **Persian confirmation that names the fields.** Before the action is called,
   the panel shows an `alertdialog` with «ویرایش ذخیره‌نشده جایگزین می‌شود», the
   quoted field names («توضیح محصول» و «توضیح متا (SEO)») and two buttons: «با این
   حال اعمال کن» and «انصراف». While it waits, the apply button is disabled. The
   previous result banner is cleared so it cannot claim success.
4. **Cancel writes nothing.** «انصراف» only closes the dialog: the form draft,
   the generated preview and the tone stay exactly as they were, and
   `applyProductCopyAction` is never called.
5. **After a successful apply only the applied fields move.** The form receives
   the normalised values it just wrote and sets only `descriptionRaw`,
   `metaDescription` and their baseline. Every other unsaved edit (title,
   category, price, care instructions, and so on) stays in the form. A failed
   apply keeps the draft and the preview and shows the existing Persian error.
6. **No other side effect.** Payment stays mocked, SMS stays off, and no external
   call is made. The assistant console's apply control is unchanged: it has no
   product form to conflict with.

**Verification (2026-12-11).**

- Commerce `npm run typecheck` exit 0.
- `npm test` **680 tests, 680 pass, 0 fail** — five new tests in
  `copy-preview-panel.test.ts`: direct apply with no edit, each field named on
  its own, both fields named, no warning when the generated text already equals
  the edit, and the rendered confirmation (role, title, both names, both
  buttons, disabled apply button, no form).
- Real Chrome on the demo stack, product `02c012ec-…` (`shomiz-abrishami-yaghe-
gard`), `promo` tone (229-character description, 143-character meta):
  - no unsaved edit → apply directly, no dialog, form and database hold the
    generated text;
  - unsaved edits to both fields → dialog names both; «انصراف» closed it, the
    draft and the ready preview were unchanged and the row was untouched;
  - with an extra unsaved care instruction, «با این حال اعمال کن» wrote both
    copy fields, updated only their saved values in the form, and left the care
    edit in the form (database still held the old care value);
  - a meta-only unsaved edit → the dialog named only «توضیح متا (SEO)».
  The original description (256), meta (150) and care text were restored
  afterwards and the row was re-read to confirm it.
- `git diff --check` exit 0.

**Known limitations.** The comparison is exact string equality on the raw form
value, so text that differs only by trailing spaces still asks once. The dialog
covers the two fields the apply writes; it is not a general unsaved-changes
guard for the whole form.

**Not in this decision.** No schema or migration change, no change to the server
action, the copy engine or the assistant console, no payment/SMS change, no
live AI provider, no deployment.

**Files.** `commerce/src/components/admin/copy-preview-model.ts`,
`src/components/admin/copy-preview-panel.tsx`,
`src/components/admin/product-edit-form.tsx`,
`src/components/admin/copy-preview-panel.test.ts`.

## D-194 — the B7 social preview shows the exact channel text for the selected tone

**Date:** 2026-12-12
**Status:** Implemented and verified locally/offline. Nothing committed, pushed
or deployed. D-191/D-192/D-193 (the product-copy write, its editable meta field
and the unsaved-edit guard) stay in force and are unchanged.
**Source:** the preview panel listed the Instagram caption, the hashtags and the
Telegram parts as separate fields, so a merchant who wanted to post had to join
them by hand and could not be sure the result was the text a publisher would
send. The deterministic formatter now exists (`@/lib/social-copy`), so the
preview can show a channel's exact text instead of its parts.

**Decision.**

1. **One formatter, no second rule.** `socialPostTexts` in
   `copy-preview-model.ts` calls `buildSocialPosts` from `@/lib/social-copy` on
   the preview's own channels. The Instagram post is the caption followed by the
   hashtags it does not already contain (capped at 2 200); the Telegram post is
   the engine's rendered body when present, otherwise announcement + CTA +
   hashtags (capped at 4 096). The rules are not copied into the browser.
2. **A dedicated block per social channel.** Each social section renders one
   ready-to-send block with its own copy button («کپی متن آماده») and its own
   Persian result line: «متن آمادهٔ اینستاگرام کپی شد.» / «متن آمادهٔ تلگرام کپی
   شد.», and a per-channel failure line when the clipboard refuses. The raw
   draft fields stay below for review.
3. **Presentation only.** The block has no action and no repository call: its
   ids (`instagram_caption.post_text`, `telegram_announcement.post_text`) are
   not apply targets, so a copy cannot write the form and a preview cannot write
   the catalog. Queueing, mock delivery and any publisher remain unwired.
4. **Empty and loading states unchanged.** A channel whose formatter text is
   empty renders no post block (its raw fields still render), and the existing
   idle/loading/error states are reused.
5. **Persistence stays out.** The uncommitted `social_post_outbox` schema and
   migration are untouched and unapplied; this decision adds no queue action.
   **G-6 (channel publishing on the canonical seams) remains OPEN**: before any
   publisher or queue is wired, the owner must decide how this Commerce preview
   relates to the canonical D-069–D-076 outboxes and confirm there is exactly
   one dispatch path per channel.

**Verification (2026-12-12).**

- Commerce `npm run typecheck` exit 0.
- `npm test` **704 tests, 704 pass, 0 fail**, 166 suites. Five new tests in
  `copy-preview-panel.test.ts`: post text equals the formatter output for both
  channels, one post block and copy button per channel with no apply target,
  per-channel success/failure lines, a clipboard write of the exact text, and
  no post block for an empty channel.
- Real Chrome on the local demo stack (product `02c012ec-…`,
  `shomiz-abrishami-yaghe-gard`, `promo`): both blocks rendered, each copy
  button showed its Persian success line, and the clipboard text equalled the
  displayed text for both channels. The Telegram block equalled the engine's
  `rendered_text`; the Instagram block equalled the caption plus the eight
  generated hashtags. Reloading the edit page returned the same description and
  meta description, the apply control was still present, and the demo database
  held the same row (256-character description, 150-character meta, same
  `updated_at`) with zero outbox rows.
- `git diff --check` exit 0.

**Known limitations.** The preview cannot show a post the formatter refused; an
empty channel is simply absent. Copy feedback is transient (the next copy
replaces it), like every other copy button in the panel.

**Not in this decision.** No schema, migration, server action, queue, mock
delivery, publisher or external call; no change to the apply flow, D-193's
guard, payment mock or SMS-off setting; no deployment. The `social_post_outbox`
work remains uncommitted and is not adopted here.

**Files.** `commerce/src/components/admin/copy-preview-model.ts`,
`src/components/admin/copy-preview-panel.tsx`,
`src/components/admin/copy-preview-panel.test.ts`, `TODO.md`, `DECISIONS.md`.

## D-195 — the first local mock publication: one approved Commerce snapshot through the canonical publishers

**Date:** 2026-12-12
**Status:** Implemented and verified locally/offline. Nothing committed, pushed
or deployed. **G-6 is APPROVED by the owner for this scope** (explicit
instruction on 2026-12-12): the work uses only the existing canonical Instagram
and Telegram publishing paths, adds no Commerce publishing queue and no parallel
dispatcher. D-194 stays in force and is unchanged.

**Situation.** D-194 shows the exact Instagram and Telegram text per tone, but
nothing carries that text to the publishers that already exist (D-069–D-072,
D-073–D-076). The Phase 5 bundler (`fashion_social_bundler`) composes its own
text from the §4.1/§4.2 engines, so using it here would have published something
other than what the merchant approved. Migration `0010` and its
`social_post_outbox` were proposed earlier and remain uncommitted and unapplied;
they are NOT used by this decision.

**Decision.**

1. **One handoff, one dispatcher.** A new canonical tool
   (`local/canonical/social_publish_local.py`, driven by
   `local/scripts/social_publish_local.py`) stages, approves and dispatches.
   Dispatch uses `FashionSocialBundler.hand_off_to_outbox` and then
   `InstagramOutboxPublisher.publish` / `TelegramOutboxPublisher.publish` with
   `MockInstagramAdapter` / `MockTelegramAdapter`. No second send path, no
   Commerce queue, no live adapter construction.
2. **The approved text is used verbatim.** The snapshot's `instagram.caption`
   and `telegram.text` are the D-194 formatter output, checked against the
   canonical channel contracts but never recomposed. The payload is a
   `social_bundle_proposal.v1` artifact, so `approved_bundle_payload`'s
   state/schema/payload-hash gate is reused unchanged.
3. **Publication identity.** `bundle_key = sha256(product_id,
   inputs_digest, caption, text, hashtags, media hashes, chat id, slots, ratio,
   seo)[:32]`. `inputs_digest` commits to the product fields the preview was
   built from. A retry repeats the bundle and the D-070/D-074 publish keys, so
   the vaults block a second send. A new slot or a changed product creates a new
   `bundle_key`, hence a new publication, and the earlier events are untouched
   (no unique `(product, channel)` constraint anywhere).
4. **Fail-closed.** `STALE_APPROVAL` (not ACCEPTED / hash mismatch),
   `SNAPSHOT_DRIFT` (recomputed key differs from the approved one),
   `SLOT_PASSED` (older than 15 minutes), `INVALID_MEDIA` (missing content hash
   or byte length, > 50 MB, 0 or > 10 images), `INVALID_CHANNEL_PAYLOAD`
   (contract refusal) and `NOT_CONFIGURED` (no Telegram channel id) all refuse
   with nothing queued. Live flags (`INSTAGRAM_LIVE_ENABLED`,
   `TELEGRAM_LIVE_ENABLED`) are refused, and the CLI seals sockets for the whole
   process.
5. **Read-only status.** `status` reconstructs per-channel state, attempts and
   receipts from the D-027 events and the link record, so a reload or a lost
   response recovers the truth without trusting in-memory state.
6. **Commerce stays read-only.** Stage, approval, dispatch and status read the
   product row and its images; no Commerce write exists on this path.
   Migration `0010` and the uncommitted outbox code are untouched and unapplied.

**Verification (2026-12-12).**

- Python: `python3 -m unittest local.tests.test_social_publish_local` → **18
  tests OK**; together with the untouched Phase 5 bundler suite → **103 tests
  OK**.
- Commerce: `npm run typecheck` exit 0; `npm test` **714 tests, 714 pass, 0
  fail**, 169 suites (704 before; +10 new in `social-publish.test.ts`);
  `git diff --check` exit 0.
- Real Chrome on the host dev server against the disposable demo database
  (schema at the committed level, no migration run): `promo` tone, the staged
  Instagram and Telegram strings equalled the D-194 panel strings byte for
  byte; the publish button was disabled until the approval checkbox was ticked;
  dispatch returned Instagram `PUBLISHED · MOCK_PUB_2` and Telegram
  `PUBLISHED · 1001`, one attempt each; a reload rebuilt the history row from
  the ledger (`ACCEPTED · PUBLISHED · PUBLISHED`); a repeated dispatch returned
  `already_dispatched: true` with the same two receipts and one attempt each;
  the product row kept its 256-character description, 150-character meta and
  `updated_at 2026-12-11 11:12:30.892503+00`, the image count stayed 1 and the
  database held no `social%` table.

**Known limitations.** The freshness check is only as good as the caller that
supplies `current_inputs`; here that is the local Commerce server reading its own
row, and the module cannot read the Commerce database by design. The staged
record lives in server memory with a 30-minute TTL, so a process restart needs a
re-stage (idempotent). The ledger directory defaults to
`local/volumes/social-publish` and is configurable with
`SOCIAL_PUBLISH_STATE_DIR`; the Compose image mounts `local/` read-only, so a
container run needs a writable state path. The slot is generated server-side at
stage time; there is no scheduler and no editorial calendar. Nothing here is a
production delivery: `SENT_MOCK` is the only success state.

**Not in this decision.** No live adapter, credential, network call or provider
behaviour; no scheduler, queue, retry worker or DLQ operator surface; no
migration, schema change or `0010` application; no Commerce write; no change to
D-194's panel, the apply flow, payment mock or SMS-off setting; no deployment.

**Files.** `local/canonical/social_publish_local.py`,
`local/scripts/social_publish_local.py`,
`local/tests/test_social_publish_local.py`,
`commerce/src/server/social-publish.ts`,
`commerce/src/server/social-publish-snapshot.ts`,
`commerce/src/server/social-publish-session.ts`,
`commerce/src/server/actions/social-publish.ts`,
`commerce/src/server/social-publish.test.ts`,
`commerce/src/components/admin/social-publish-panel.tsx`,
`commerce/src/app/admin/products/[id]/edit/page.tsx`, `TODO.md`,
`DECISIONS.md`.

### D-195 amendment (2026-12-12) — per-channel recovery, UNKNOWN, and the corrected retry

Implementation-level correction of D-195's retry path; the decision, its
approval gate and G-6 scope are unchanged (append-only, `PROJECT_RULES.md` §2.1).

The first D-195 build treated the link event as "both channels done". A reviewer
probe showed the consequence: after a crash between the two sends the pending
channel stayed `PENDING` forever, and the report called it `PENDING` even when a
send may already have happened.

**Correction.** A retry now judges each channel on its own durable publisher
state, never on the link event alone:

- `PUBLISHED` — a terminal transition records the receipt. Return it. Never resend.
- `FAILED` — terminal in the publisher. Never auto-resend.
- `NOT_STARTED` — resumable, with evidence. Instagram: `publish_container` runs
  only after the `MEDIA_PUBLISH` transition, so no transition or one of
  `PENDING` / `MEDIA_CREATE` / `CONTAINER_STATUS` proves the send has not begun.
  Telegram: it records only the post-send `PUBLISHED` transition, so the absence
  of a durable vault claim proves the same.
- `UNKNOWN` — the send may have happened and no durable outcome exists. Never
  resend; report it and let the other channel proceed when its own evidence
  allows.

Resume uses the canonical queued payloads stored in the link event, so one
channel can be resumed without re-enqueueing or recomposing anything. Approval,
freshness (`SNAPSHOT_DRIFT`) and slot checks still run before any resumed send.
`status` stays read-only, and the Commerce panel shows `UNKNOWN` in red with a
note that the channel will not be resent.

**Evidence.** `python3 -m unittest local.tests.test_social_publish_local` → **23
tests OK**, including A (lost response: same receipts, no new adapter calls), B
(crash before the receipt: `UNKNOWN`, no Instagram resend, Telegram completes
once), C (Instagram published + Telegram pending: Telegram resumes once, later
retries return the same receipt), the Telegram ambiguous-claim window, and two
overlapping in-process retries (`[3]` Instagram Graph steps, `[1]` Telegram send,
one terminal attempt per channel after reopening the ledger).

**Remaining unverified.** Cross-process overlap (two separate Python processes on
one ledger) relies on the JSON parity vault's read-modify-write; the real lock is
the PostgreSQL vault, which this offline check does not construct. A resumed send
that crashes inside the *same* window stays `UNKNOWN` by design; no adapter
exposes a receipt lookup, so that outcome can never be proven here.

### D-195 amendment 2 (2026-12-12) — cross-process overlap on the local CLI

The JSON development ledger is not process-safe. Its store writes one shared
`events.json.tmp` before `os.replace`, and its only lock is per instance. Two
real CLI processes dispatching the same approved bundle at the same time lost
durable state: the loser failed with
`LEDGER_ERROR: FileNotFoundError ... events.json.tmp -> events.json`, so a run
that may have sent returned no state at all.

**Fix (smallest, G-6 unchanged).** `dispatch` now holds one advisory file lock
(`fcntl.flock`) per publication, at `<state>/locks/<bundle_key>.lock`, and
re-reads the event store after acquiring it (`_reload_store`, which also moves
the receive sequence past the reloaded records). No new dispatch path, no
queue, no publisher change: the publishers' own vault locks still decide who
may send, and this lock only makes the read-decide-send sequence atomic for
this local CLI. On platforms without `fcntl` the lock is a no-op and overlap
stays unsupported.

**Result.** Two independent CLI processes, released together by a barrier:
three runs, each with exactly 1 Instagram and 1 Telegram mock send, both
processes exit 0, one reports `already_dispatched: false`, the other
`already_dispatched: true` after waiting ~12 ms on the lock, and both return
`MOCK_PUB_2` / `1001`. A fresh CLI process then reads `PUBLISHED` with one
durable receipt and one attempt per channel; a retry returns the same receipts
with zero extra sends. Regression test
`ProcessOverlapTests.test_overlapping_cli_dispatches_send_once_and_keep_one_receipt`
fails on the unfixed module (LEDGER_ERROR) and passes with the lock.

## D-196: Live Social Publishing Pipeline (Telegram & Instagram via Admin UI)

**Date:** 2026-12-12 · **Updated:** 2026-12-13
**Status:** ACCEPTED (Implemented, Phases 1–3). Telegram live sending, the
enhanced caption layout, the inline keyboard and the Instagram two-step adapter
are implemented. A real Instagram publish is NOT verified: no Meta credential
exists and no public `image_url` is available locally.

**Situation.** D-194 shows the approved channel text and D-195 publishes it
through the canonical Phase 5 publishers with mock adapters only
(`MockInstagramAdapter`, `MockTelegramAdapter`). The mock receipts
(`MOCK_PUB_2`, message id `1001`) prove the pipeline, not a delivery. The live
adapters that already exist in the repository (`GraphApiAdapter`,
`TelegramAdapter`, both gated by D-045/D-071) are not wired to this path, and the
Admin UI has no live publishing step. Merchant-facing publishing therefore stops
at the mock boundary today.

**Scope.** Move this one path from mock delivery to live delivery:

- live Telegram Bot API sends and live Instagram publishing through the Meta
  Graph API;
- the same Admin UI flow: preview (D-194) → stage and approve (HITL, M2
  lifecycle) → publish → durable per-channel receipt;
- unchanged D-194/D-195 guarantees: approved text is sent verbatim, per-channel
  durable state (`PUBLISHED` / `FAILED` / `NOT_STARTED` / `UNKNOWN`), no resend
  of `UNKNOWN`, and the local per-publication idempotency lock.

Out of scope: any new queue, a second dispatcher, migration `0010`, the old
Commerce `social_post_outbox`, and any change to D-069–D-076 publish-key
semantics. G-6 stands: only the existing canonical publishing paths are used.

**Phases (planning checklist in `TODO.md`):**

1. Environment variable definitions (`.env.example`) and the credentials
   contract — names, scope, refusal when absent, no secret in the repository.
2. Live Telegram publisher adapter with durable receipt tracking.
3. Meta Graph API integration for Instagram, then Admin UI end-to-end
   publishing verification.

**Constraints (unchanged).** Credentials are owner-gated (D-045): none is
requested, stored or committed by this decision. Live flags stay closed by
default and a missing credential must fail closed, never silently fall back to a
mock send. No push, no deploy and no database migration is part of this record.

**Implementation (2026-12-13).**

- Live adapters are constructed only by `local/scripts/social_publish_local.py`,
  behind `TELEGRAM_LIVE_ENABLED` / `INSTAGRAM_LIVE_ENABLED`; the canonical
  ledger receives injected factories and stays free of live imports. A true
  flag with missing keys refuses (`TELEGRAM_NOT_CONFIGURED` /
  `INSTAGRAM_NOT_CONFIGURED`) instead of inventing a mock receipt.
- Telegram: `LiveTelegramAdapter` sends text or a multipart photo through the
  Bot API; the `message_id` is the durable receipt. Live evidence: message ids
  2, 3, 4, 5, and 6 (the enhanced sample below).
- Enhanced Telegram layout: `format_telegram_caption()` in
  `local/canonical/social_publish_local.py` builds title (`✨`), body, price in
  Tomans with thousand separators (`💰`), feature lines (`•`) and the hashtag
  line. Commerce builds the same layout from the product row
  (`enhancedTelegramText`, `formatToman`) so the staged text carries the real
  price and highlights.
- Inline keyboard: a URL-only `inline_keyboard` row
  (`مشاهده و خرید محصول` → the product URL). Sources are the request's
  `purchase_url` or explicit rows; every URL is validated and pinned to that
  exact product URL. Public placeholder domains used in development
  (`https://shoplifske.ir/…`) pass; IP literals and localhost are refused.
  The D-074 publish key keeps its keyboard digest, so keyboard and button-less
  payloads stay distinct.
- Live sample (2026-12-13, `validate_telegram_live.py --send`):
  `message_id=6`, `chat_id=-1005868821741`, chat `@shoplifske`, exit 0. The
  caption carried the title, `💰 قیمت: 485,000 تومان`, three feature lines,
  three hashtags, and the keyboard. Token material was never printed.
- Admin UI clarity (2026-12-13). The panel wording is now neutral
  (`SOCIAL_PUBLISH_NOTICES` in `social-publish-preview.tsx`): it says a
  publish MAY send a real message, and the buttons read `تأیید و انتشار`.
  The old "trial send / nothing leaves this machine" claims are gone because
  the browser cannot read the live flag. The staged view lists the Telegram
  button label and URL beside the caption, with a note that the button sits
  under the message and is not part of the text; when the snapshot has no
  keyboard it says so. `social-publish-preview.test.ts` covers the neutral
  wording, the label/URL display, the no-button state and that Instagram
  never shows the Telegram block.
- Multipart keyboard serialization (2026-12-13). The live transport's
  `_multipart` helper encoded `reply_markup` with Python `repr`, which is not
  valid Bot API JSON (single quotes, `True`/`None`). Dict and list values are
  now encoded with `json.dumps`, so the photo path carries the same valid
  keyboard JSON as the text path. `MultipartKeyboardTests`
  (`test_d196_telegram_format.py`) extracts the multipart field and parses it
  as JSON.
- Instagram: `LiveInstagramGraphAdapter` implements create (`POST /media`) →
  poll `status_code=FINISHED` → `POST /media_publish` with `creation_id`,
  proxy-aware transport, token redaction and local aspect-ratio/public-URL
  refusals. It is covered by mocked Meta tests only; with
  `INSTAGRAM_LIVE_ENABLED=false` the channel runs through the mock adapter and
  records `MOCK_PUB_*`, so one Admin UI publish returns both channel receipts
  (`PUBLISHED` / `PUBLISHED`).
- Tests: 123 targeted Python tests (0 fail, 2 skipped), 718 Commerce tests
  (0 fail), `tsc --noEmit` exit 0. Full local `discover` failures are the
  pre-existing security/portability sweeps, verified on a clean `HEAD`
  worktree.
- Review follow-up (2026-12-13): the two gaps found in the read-only audit —
  the non-JSON multipart `reply_markup` and the misleading Admin UI wording —
  are fixed and covered by tests (see the two bullets above).

**Remaining unverified.** A real Instagram publish (no `INSTAGRAM_ACCESS_TOKEN`
/ `INSTAGRAM_ACCOUNT_ID`; Meta needs a public `image_url` and local media URLs
are `127.0.0.1`), a live Admin UI click-through (the wording and button preview
are unit-tested, but the browser flow was not clicked through), and the
Windows no-`fcntl` overlap case.

## D-197: Automated Social Publication Scheduling, Recurrence, and Queue Engine for Local Commerce

**Date:** 2026-12-13 · **Status:** ACCEPTED — IMPLEMENTED (all four phases, 2026-12-14); live UI click-through and live send remain unverified.

**Situation.** D-196 publishes one approved publication at the moment the
merchant clicks. The merchant must be at the screen for every post. Nothing in
the repository decides WHEN a post goes out, how often it repeats, or what
happens when the product sells out between the approval and the send.

**Problem statement.** Store owners need autonomous control over when and how
often product promotions appear on Telegram and Instagram, without a manual
trigger at dispatch time. They need future scheduling, periodic reposting
(repeat count, configurable hour/day intervals), stock-depletion safety, and
the ability to review or cancel queued publications.

**Scope.** Add a scheduling, recurrence and queue layer ABOVE the D-196
publish path. The approved text, the contract-valid payload, the D-074 publish
key, the live/mock adapters, the HITL approval and the file lock stay exactly
as they are. This decision adds a job table, a polling worker, an inventory
guard, a recurrence chain and the Admin UI controls.

Out of scope: any second publisher path, any change to the canonical Python
contracts, any credential, any live database migration in this record, the old
mock `social_post_outbox` (D-195), and any new queue technology (no Redis, no
cron system, no external scheduler). G-6 stands: every send still goes through
`local/scripts/social_publish_local.py` and the canonical publishers.

### 1. Data architecture — `social_publish_jobs`

One row is one scheduled attempt for one product on one channel. The table is
a Commerce (PostgreSQL, D-055) table, written with Drizzle like the D-172
schema. `timestamptz` stores UTC; the UI renders the store timezone
(`Asia/Tehran`).

| Column | Type | Rules |
| --- | --- | --- |
| `id` | `uuid` | Primary key, `defaultRandom()`. |
| `product_id` | `uuid` | NOT NULL, `references products.id` `onDelete: cascade`. |
| `channel` | enum `social_channel` | NOT NULL. Reuses the existing enum: `'TELEGRAM'`, `'INSTAGRAM'`. |
| `scheduled_at` | `timestamptz` | NOT NULL. The exact trigger time (UTC). |
| `status` | enum `social_publish_job_status` | NOT NULL, default `'PENDING'`. Values: `PENDING`, `RUNNING`, `COMPLETED`, `FAILED`, `CANCELLED`, `SKIPPED_OUT_OF_STOCK`. |
| `repeat_count` | `integer` | NOT NULL, default `1`. Total planned iterations of the chain, `1..30`. |
| `current_iteration` | `integer` | NOT NULL, default `1`. This row's index in the chain, `1..repeat_count`. |
| `interval_hours` | `integer` | NULL. Hours between successive reposts. NULL exactly when `repeat_count = 1`; `1..720` otherwise. A day interval is stored as `hours = days * 24`; one column, one unit. |
| `idempotency_key` | `text` | NOT NULL, UNIQUE. Derived as `job_id + ':' + iteration + ':' + scheduled_at` (ISO-8601 UTC, second precision), e.g. `8f1c…:2:2030-01-08T09:00:00Z`. One key per chain step, so a repeated worker pass can never send the same step twice. |
| `parent_job_id` | `uuid` | NULL, self-reference `references social_publish_jobs.id` `onDelete: cascade`. **Added by the child-job model** (see §3): the iteration that spawned this row. NULL for iteration 1. |
| `last_error` | `text` | NULL. Human-readable failure diagnostics; set only with `FAILED`. Never holds a token or a response body. |
| `created_at` | `timestamptz` | NOT NULL, `defaultNow()`. |
| `updated_at` | `timestamptz` | NOT NULL, `defaultNow()`. The worker also uses it as the `RUNNING` lease stamp. |

Indexes and constraints (all enforced in the database, not only in code):

- `uniqueIndex` on `idempotency_key`.
- `index` on `(status, scheduled_at)` — the worker's polling query.
- `index` on `(product_id, channel, scheduled_at)` — the queue view.
- `index` on `parent_job_id` — chain lookup.
- `check` `current_iteration between 1 and repeat_count`.
- `check` `(repeat_count = 1) = (interval_hours is null)`.
- `check` `interval_hours is null or interval_hours between 1 and 720`.
- `check` `repeat_count between 1 and 30`.
- `check` `status <> 'FAILED' or last_error is not null`.

The job row stores **no approved text**. That is deliberate: the approved
caption, the media hash and the payload stay in the D-194/D-196 stage record,
which is the only source of what the merchant approved. The job is a pointer
plus a clock, so a schedule cannot carry text that was never approved.

### 2. Engine architecture and workflow

**Dispatcher / polling worker** (`commerce/scripts/dispatch-social-jobs.mjs`,
run by the existing scheduler pattern used by
`dispatch-scheduler.mjs`; it is not a new service):

1. Claim in one transaction:
   `UPDATE social_publish_jobs SET status='RUNNING', updated_at=now()
   WHERE id IN (SELECT id FROM social_publish_jobs WHERE status='PENDING'
   AND scheduled_at <= now() ORDER BY scheduled_at LIMIT $n FOR UPDATE
   SKIP LOCKED) RETURNING *`.
   `FOR UPDATE SKIP LOCKED` is the optimistic lock: two workers never claim the
   same row, and a worker never waits on another worker's row.
2. Resolve the approved stage for `(product_id, channel)`. A missing, expired
   or digest-mismatched stage fails the job with `last_error` and sends
   nothing.
3. Run the inventory guard (§2.1).
4. Dispatch through the existing D-196 CLI with the job's
   `idempotency_key` as the dedupe key, then write the terminal status from the
   receipt: `PUBLISHED` → `COMPLETED`, `FAILED` → `FAILED`, `UNKNOWN` → keep
   `RUNNING` and let the lease rule resolve it (never retried automatically).
5. Release and exit. A lease older than 15 minutes is reclaimed by the next
   pass; a reclaimed row is classified `FAILED` with
   `last_error='lease expired; no receipt'`, never re-sent.

**2.1 Inventory guard.** Before any dispatch the worker reads the product
stock through one shared helper (`productHasStock`), not an ad-hoc query. If
the stock is zero, the row becomes `SKIPPED_OUT_OF_STOCK` with
`last_error='out of stock'`, no message is sent, and the chain stops: a
sold-out product is not re-posted by the next iteration. The guard is a
pre-flight read, not a reservation; the storefront remains the authority on
stock.

**2.2 Recurrence handler.** When a dispatch returns `COMPLETED` and
`current_iteration < repeat_count`, the same transaction inserts the child row:
`parent_job_id = completed.id`, `current_iteration = current_iteration + 1`,
`scheduled_at = now() + interval_hours`, `repeat_count` and `interval_hours`
copied, `status='PENDING'`, fresh `idempotency_key`. The child's time is
measured from the actual completion, so a late run cannot collapse two
iterations into the same minute. The last iteration inserts nothing: the
chain is finished.

**2.3 Idempotency and safety.** Three independent layers, each already proven
in this repository:

- the database `idempotency_key` UNIQUE (one insert per chain step);
- the D-074 publish key and the canonical ledger's per-publication
  `fcntl.flock`, with the store reloaded inside the lock
  (`local/scripts/social_publish_local.py`, `local/canonical/social_publish_local.py`)
  — a duplicate job cannot produce a second send or a second receipt;
- the payload hash / snapshot digest from D-194/D-196 — a job points at an
  approved snapshot, and a changed snapshot is a refusal, not a silent resend.

A job never resends an `UNKNOWN` receipt, never retries a `FAILED` job
automatically, and never falls back to a mock receipt when the live flag is on
and a credential is missing (D-196 fail-closed rule kept).

### 3. UI / UX architecture

`commerce/src/components/admin/social-publish-panel.tsx` gains a publishing
mode control in the staged section:

- **Publish mode:** `اکنون` (now, the D-196 path) or `زمان‌بندی` (schedule).
  Scheduling requires a date and a time; the value is converted to UTC and
  refused if it is in the past.
- **Recurrence:** repeat count `1..30`, and when the count is above 1 an
  interval value plus a unit (`ساعت` / `روز`) that is stored as
  `interval_hours`. The form shows the computed next occurrences before the
  merchant confirms.
- **Confirmation:** the existing approval checkbox stays; the button reads
  `تأیید و زمان‌بندی` for a scheduled job, and the result line names the exact
  UTC time and the local rendering.

A new **queue table** (`social-publish-queue.tsx`) lists the jobs of the
current product with `scheduled_at`, iteration (`۲ از ۳`), status badge, and
`last_error` when present. `PENDING` rows have an explicit `لغو` action; a
`CANCELLED` row stays visible as history. `RUNNING` rows show the lease state
and no cancel button. The table is read-only for `COMPLETED`,
`SKIPPED_OUT_OF_STOCK` and `FAILED` rows.

Server actions, following the existing `useActionState` pattern in
`actions/social-publish.ts`: `scheduleSocialPublication`,
`cancelSocialPublication`, `listSocialPublishJobs`. All three require the
admin session like every other action, validate every field with the same
`isUuid`/enum helpers, and return typed failure codes
(`INVALID_SCHEDULE`, `NOT_FOUND`, `NOT_CANCELLABLE`, `VALIDATION_ERROR`).
Cancellation is a conditional update (`status='PENDING'` in the WHERE clause),
so a cancel that races the worker loses cleanly instead of overwriting a send.

### 4. Four-phase delivery roadmap

**Phase 1 — Schema and server actions.** `social_publish_job_status` enum; the
`social_publish_jobs` table with the constraints above; generated Drizzle
migration (number assigned at generation time; nothing is executed by this
record); repository methods (`createSocialPublishJob`,
`listSocialPublishJobs`, `cancelSocialPublishJob`) in both the Postgres and the
memory repository; the three server actions; unit tests for validation,
refusal and cancellation races.

**Phase 2 — Worker, recurrence and guards.** The polling worker with
`FOR UPDATE SKIP LOCKED`; the inventory guard; the recurrence handler; the
lease rule; dispatch through the D-196 CLI. Tests with fake clocks and a mocked
CLI: claim once under two workers, stock-zero skip, chain of three
iterations, lease expiry, dependency on an expired approval.

**Phase 3 — Admin UI.** Publish-mode control, recurrence inputs and next-run
preview, the queue table with badges and the cancel action, and focused
component tests for the form validation and the badge/action states.

**Phase 4 — Integration and closeout.** Offline end-to-end tests (schedule → due
→ guard → dispatch → child row), mock timers, resilience checks (worker crash
mid-send, cancel during `RUNNING`, sold-out after approval), a live-free
verification that no message is sent by tests, and documentation wrap-up in
`DECISIONS.md`, `TODO.md` and `DATA_MODEL.md`.

### 5. Risks and limits

- Poll granularity is the worker run interval; a job can start up to that
  interval late. No hard real-time promise is made.
- Recurrence is capped at 30 iterations, so a chain cannot run unbounded.
- A skipped or failed iteration stops the chain; the merchant restarts by
  scheduling again.
- The queue is per product and channel. Two products cannot share one job.
- No credential, migration execution, deploy or live send is authorized by
  this record. Live sends stay owner-gated (D-045) and flag-gated (D-196).

**Status of the phases:** implemented 2026-12-14. Phase 1 shipped the enum,
`social_publish_jobs`, the frozen migration `0011_secret_komodo.sql`, the
repository methods and the server actions; Phase 2 shipped the worker
(`services/social-job-worker.ts`), the D-196 ledger dispatcher, the token-gated
endpoint and the `scheduler:social-jobs` runner; Phase 3 shipped the schedule
controls and the queue table; Phase 4 shipped the offline end-to-end and
resilience suite (`src/server/social-jobs/e2e-offline.test.ts`, 7 tests) and
the `DATA_MODEL.md` §14 record. The full Commerce suite passes with nothing
sent: every test uses an injected dispatcher and the in-memory repository.

Implementation notes that differ from the text above, all deliberate:

- the schema lives in `commerce/src/db/schema/` (the repository's schema home);
- failure codes reuse the existing set: `VALIDATION_ERROR` (with `issues`) and
  `NOT_CANCELLABLE` instead of the earlier draft names;
- `parent_job_id` is the child-job link described in §2.2;
- limits are repeat `1..30`, interval `1..720` hours, 15-minute lease, and a
  schedule at least one minute ahead;
- Iran time is a fixed UTC+03:30 (no DST since 2022), so no date library was
  added.

Still unverified, and not claimed by this record: a live browser click-through
of the Admin UI, and a real scheduled send. A real send also needs an APPROVED
publication in the D-196 ledger; without one the job ends `FAILED` with
`approved publication is not available`. No live send, credential, migration
execution or deploy is authorized by this record.

## D-198: System Evolution Roadmap: Order Integrity, Operational Reliability, Admin UX, and Channel Expansion

**Date:** 2026-12-14 · **Status:** ACCEPTED — Phase 1 IMPLEMENTED; Phases 2–4 planned.

**Situation.** The read-only gap analysis of 2026-12-14 found that the D-172
commerce track can take a customer's details, reserve stock and write a
`PENDING` order, but it cannot finish the order honestly: every checkout calls a
payment gateway even when the chosen carrier collects cash, the lifecycle stops
at `SHIPPED` with no record of delivery, return or refund, stock reserved by an
abandoned checkout is never released, and a buyer has no way to look up a parcel
without calling the shop. The same audit named reliability gaps (schedulers that
run only where an operator starts them, no social retry, no alerting), admin gaps
(no sales analytics, no log view) and channel gaps (Instagram and Telegram only,
email and Bale/Eitaa absent).

**Problem statement.** The shop needs a sequence that keeps a real order true
from placement to money: the right payment route per order, a lifecycle that can
state what happened after shipping, stock that comes back when a cart is
abandoned, and a public status page the buyer can use. Reliability, admin and
channel work must follow, in that order, without inventing providers or
credentials the owner has not approved.

**Scope.** Four milestones, worked one at a time. This record approves the
roadmap and documents the Phase 1 implementation; it grants no credential, no
live payment or SMS call, no production migration and no deploy (D-045/D-139).

1. **Order & Checkout Integrity** — cash-on-delivery checkout, delivered/returned/
   refunded states, abandoned-stock release, buyer tracking page. (Phase 1, below.)
2. **Operational Reliability** — schedulers that are deployable and observable,
   social publish retries, failure alerting, payment-verification checks, a stock
   history/restock ledger and a dead-letter path.
3. **Admin UX** — sales analytics, an operator-visible job/log view, paginated
   lists and thumbnail handling for the merchant panel.
4. **Channel Expansion** — Bale and Eitaa publication channels, transactional
   email, and account/OTP checkout as separate, owner-approved steps.

### 1. A1 — Cash-on-delivery checkout

A carrier that is paid on delivery must never reach a payment gateway. The
registry already carries the fact (`pricing.type = 'CASH_ON_DELIVERY'` and
`capabilities.cashOnDelivery`); `quoteShipping` now exposes one derived flag
(`cashOnDelivery`) and `isCashOnDeliveryCarrier` is the single predicate behind
it. Checkout reads that flag from the SAME quote it already resolved, so a
browser cannot switch the route by editing the submitted method id.

The order row gains `payment_method` (`order_payment_method`:
`ONLINE` | `CASH_ON_DELIVERY`, default `ONLINE`). Checkout skips
`gateway.authorize()` entirely for a COD order, records the route on the order,
and answers `payment.status = 'CASH_ON_DELIVERY'` with no reference and no
redirect URL. The order stays `PENDING`: no money has arrived, so marking it
paid would be the fake status AC-8 forbids. The storefront's success panel says
the amount is collected on delivery, and it is shown no gateway button.

### 2. A3 — order lifecycle to delivery, return and refund

`order_status` gains `DELIVERED`, `RETURNED`, `REFUNDED`. The map in
`src/lib/order-rules.ts` is still one-way and now reads:

`PENDING → PAID → PROCESSING → SHIPPED → DELIVERED → RETURNED → REFUNDED`,
with `CANCELLED` reachable from `PENDING`, `PAID` and `PROCESSING`, and
`RETURNED` also reachable directly from `SHIPPED` (a carrier return). `PAID`
cannot be refunded directly: money returns only after goods came back. A return
restocks through the same transaction as a cancellation
(`RESTOCKING_STATUSES = ['CANCELLED', 'RETURNED']`); a refund moves money only.

The panel reads this one map, so the dropdown, the server refusal and the tests
cannot disagree. `SHIPPED` is no longer terminal; `CANCELLED` and `REFUNDED`
are. Tracking codes may be recorded in `PROCESSING`, `SHIPPED` and `DELIVERED`.

### 3. B8 — abandoned stock release

An `ONLINE` order still `PENDING` after
`ABANDONED_ORDER_TIMEOUT_MINUTES` (60) never completed payment, so its reserved
stock is holding the shelf. `CommerceRepository.releaseAbandonedOrders(cutoff)`
selects those rows `FOR UPDATE SKIP LOCKED`, returns each variant's quantity,
moves the order to `CANCELLED` and appends a `SYSTEM` history row with
`metadata.reason = 'ABANDONED_PENDING_TIMEOUT'` — one transaction, so a restock
can never commit without its explanation and two sweeps cannot restock twice.
`CASH_ON_DELIVERY` orders are excluded: they are pending by design until the
carrier collects. `releaseAbandonedOrderStock()` in the orders service owns the
cutoff and refuses a non-positive timeout so a bad value cannot sweep fresh
checkouts. It is queryable and callable from a scheduler; no cron entry is added
in this phase.

### 4. A4 — public order tracking page

`/orders/track` accepts an order number and the phone the order was placed with.
The repository matches BOTH: the reference is the eight-character order id
prefix the SMS body already uses (`normalizeOrderNumber`), and the phone is
normalised by the same MSISDN rule the SMS path uses (`normalizeSmsRecipient`),
so `+98…`, `0098…` and `09…` resolve identically. Either value alone, a wrong
phone and an unknown reference all answer `null`, and the page prints ONE
"not found" message — a short reference is not an enumeration oracle.

The public read model (`PublicOrderTracking`) carries the status, carrier name,
tracking code, total, item count and payment route only: no address, no postal
code, no payment reference, no line items. The page is a plain GET form, a
server component, and no account or cookie is involved. The order receipt links
to it, and the storefront header offers it.

### 5. Storage and migration

Migration `commerce/drizzle/0012_order_lifecycle_and_cod.sql` creates the new
enum, adds the three order statuses and the `payment_method` column with its
`ONLINE` default (which backfills every historical row). The generated file
lacked the `CREATE TYPE`, so the type is created explicitly first. The migration
was applied ONLY to the disposable loopback harness
(`docker-compose.db.yml`); applying it to any other instance stays owner-gated.

### 6. Evidence

- Offline suite: 822 tests, 822 pass, 0 fail; `tsc --noEmit` exit 0.
  New: `server/services/checkout-cod.test.ts` (4), `abandoned-orders.test.ts`
  (5), `order-tracking.test.ts` (3), extended `lib/order-rules.test.ts`.
- Live PostgreSQL (loopback harness): `__tests__/live-db/d198-phase1-live.test.ts`
  4/4 pass — COD insert with zero gateway calls, `SHIPPED → DELIVERED →
  RETURNED` with restock and the full trail, sweep with a `SYSTEM` row, and the
  phone + reference lookup. Without `COMMERCE_DATABASE_URL` the suite skips.
- `drizzle-kit check` reports the migration chain consistent.

**Not verified by this record:** a browser click-through of the tracking page or
the COD success panel (the page and copy are type-checked and their data path is
tested headlessly, but nobody opened the page), and anything that needs live
credentials, a production migration or a deploy. Phase 2–4 are planned, not
started.

### 7. Phase 2 — Operational Reliability (B1, B2/A10, A7) — implemented 2026-12-14

**Amendment to the status above:** Phase 2 is implemented, locally and
headlessly. No credential, live send, production migration or deploy is implied
(D-045/D-139).

**B1 — a deployable, observable worker.** `scripts/dispatch-social-jobs.mjs`
keeps its fail-closed contract (token required, loopback endpoint only, auth
refusal fatal) and gains the parts a service needs: `GET /healthz` on
`127.0.0.1:$SOCIAL_JOBS_RUNNER_HEALTH_PORT` reports `status`, `lastRunAt`,
`lastRunOk`, `consecutiveFailures` and the last report — 200 while the loop
works, 503 while it stops; SIGINT/SIGTERM finish the current step, close the
port and exit 0. `docker-compose.worker.yml` runs that one file as a
`restart: unless-stopped` service with a healthcheck, `stop_grace_period`,
`read_only`, `cap_drop: ALL` and `no-new-privileges`, using host networking
because the runner refuses a non-loopback endpoint. Nothing is deployed by this
record.

**B2/A10 — retry, backoff and dead letters.** `social_publish_jobs` gains
`attempts` and `last_error_stack`; the status enum gains `DEAD_LETTER`. A dispatch
that reports or throws `FAILED` is retried with exponential backoff
(`socialJobRetryDelayMs`: 60 s, 120 s, capped at 30 min) by returning the row to
`PENDING` at the backoff instant, so the ordinary due-job claim picks it up and
no new column decides scheduling. `MAX_SOCIAL_JOB_ATTEMPTS` is 3. The third
failure finishes the row `DEAD_LETTER` with the reason `… (after 3 attempts)` and
the sanitised stack. `UNKNOWN` is still never retried: it may already have been
sent, so the lease rule classifies it. A lease-expired row stays `FAILED` for the
same reason. Migration `0013_social_job_retry_and_media_variants.sql`; the
generated file's duplicate `CREATE TYPE order_payment_method` was removed, the
same manual correction 0012 needed.

**Merchant recovery.** `requeueSocialPublishJob` (FAILED/DEAD_LETTER → PENDING at
`now`, attempts reset to 0, error cleared) and `dismissSocialPublishJob`
(FAILED/DEAD_LETTER → CANCELLED, row kept as history) are conditional in the
repository, so a retry cannot overwrite a live send and a dismiss cannot cut one
in half. The service (`retrySocialPublication`, `dismissSocialPublication`),
the admin actions and the queue row (two buttons plus `تلاش N از ۳`) expose them.
Requeueing does not bypass the worker: the approval and stock rules still run.

**A7 — media variants.** `src/server/media/optimize.ts` uses `sharp` (now a
direct dependency, resolved from the lockfile) to build a 400×400 `cover` WebP
thumbnail and a WebP frame fitted inside 1600 px without upscaling, EXIF-rotated
first. The upload edge (`POST /api/admin/media`) still stores the ORIGINAL
unchanged, then stores both variants through the same content-addressed adapter
and returns their paths, URLs and sizes; a pipeline or storage failure keeps the
original and returns `variants: null`. `product_images` gains `thumbnail_path` /
`thumbnail_url` (nullable), the gallery and create paths carry them through the
same reference gate (a half reference or a foreign thumbnail URL is refused), and
the PDP image refs expose `thumbnailUrl` for the storefront and social feeds.

**Code debt.** The one lint error (`react-hooks/set-state-in-effect` in
`social-publish-panel.tsx`) is gone: the initial queue read now lands in a
deferred callback instead of the effect body. `npm run lint` reports no errors.

**Evidence.** Offline suite 841 tests, 841 pass, 0 fail (`tsc --noEmit` exit 0;
`npm run lint` clean; `drizzle-kit check` clean). New: `optimize.test.ts` (3),
`social-job-retry.test.ts` (10), two upload-variant tests, two thumbnail
persistence tests, one queue test; the worker and offline e2e suites were
updated to the retry contract. The runner was exercised headlessly against a
local stub: `/healthz` answered 200 with a report, and SIGTERM exited 0 after
the current step.

**Not verified by this record:** the new migration was not applied to any
database, the worker container was not built or started, and the admin queue
buttons and thumbnail fallback were not opened in a browser.

### 8. Phase 3 — UX, Data Structuring & Admin Management (C1, C5, A9, C6) — implemented 2026-12-14

**Amendment to the status above:** Phase 3 is implemented, locally and
headlessly. No credential, live payment/SMS/carrier call, production migration
or deploy is implied (D-045/D-139). No schema change was needed: every new
column-free rule lives in a pure module, so the migration chain stays at 0013.

**C1 — structured address, without a migration.** `lib/iran-address.ts` holds the
31 provinces with a curated city list each, plus `composeShippingAddress`. The
checkout contract (`contracts/storefront.ts`) gains OPTIONAL `province`/`city`:
sending either key switches the submission to structured mode, where BOTH are
required and checked against the registry — a city must belong to the chosen
province. Sending neither keeps the old free-text path valid, which is why the
legacy callers and the ~40 existing fixtures still pass. The stored address
remains the single `shipping_address` string, composed as
`province، city، street`, so `orders` keeps its columns and every historical
order stays readable. The postal rule is tightened to `/^[1-9]\d{9}$/` (ten
digits, no leading zero) after Persian-digit normalisation and separator
stripping. The idempotency fingerprint includes province/city, so two drafts
that differ only in the province can never collapse into one order. The checkout
form switches the free-text province/city guesswork for two selects (cities
follow the province), keeps the same focus order and error wiring, and keeps the
street line free text.

**C5 — the approved fashion vocabulary.** `lib/fashion-registry.ts` is the
executable form of D-031/D-032: 25 approved colour names with their D-032 codes,
three size families (Alpha, numeric, pants) with their codes, and the
case-folding helpers (`canonicalSize('m') → 'M'`, `L → LG`, `XL → XG`). Both
write boundaries consult it: `validateVariant` (the canonical product payload)
and the matrix contract (`variant-matrix-schema.ts` refines every colour name and
size, request and row). An unapproved size or colour is refused with a
field-level message (`variants.0.size`, `variants.0.colorName`). Backwards
compatibility is deliberate: an EXISTING variant row is never re-validated
because a product edit does not resubmit the matrix, so an old `FreeSize` row
remains sellable and editable in its other fields. The admin matrix generator no
longer offers free text — the colour row is a select over the 25 names (with the
one swatch per name, now derived in `lib/color-palette.ts` from the registry so
the panel and the server cannot drift) and the sizes are the family buttons only.
`FreeSize` was removed from test fixtures in favour of approved sizes.

**A9 — the overview dashboard.** `lib/order-rules.ts` exports
`REVENUE_STATUSES` (`PAID`, `PROCESSING`, `SHIPPED`, `DELIVERED`) and
`lib/analytics-rules.ts` turns raw reads into the overview: revenue split by
`ONLINE` vs `CASH_ON_DELIVERY` (a COD order counts when it has been paid through
delivery, not while it is `PENDING`), total revenue, revenue order count, an
order count per lifecycle state (every state present, zeros included), the
low-stock alert using the inventory grid's own `LOW_STOCK_THRESHOLD`/`isLowStock`
so the two screens can never disagree (with an `out` count), and the top five
moving products. The repository aggregates top sellers in SQL
(`listTopSellingProducts`, quantity summed over revenue-bearing orders only);
the analytics read itself is deliberately NOT paginated because an aggregate over
one page would be a wrong number. `/admin` renders the cards, the status table,
the low-stock list and the top sellers above the product table.

**C6 — server-side pagination.** `lib/pagination.ts` owns the rule:
`parsePageRequest` accepts digits only (`1e9` is not a page), falls back to page
1 and to the default size 20, and accepts a page size only from the allow-list
10/20/50, so a URL cannot ask for the whole table; `buildPage` reports
`total/page/pageCount/from/to/hasPrevious/hasNext` and clamps a page past the end
for the navigation; `pageHref` rebuilds a link keeping every other query value
and dropping only `page`. The repository list methods gained an optional
`{limit, offset}` window (omitted = the old full read, so existing callers are
untouched) plus `countProducts`/`countInventory`/`countOrders`; Postgres applies
`.limit()`/`.offset()`, the memory double slices the same way. Services
`listProductsPage`, `listOrdersPage` and `listInventoryPage` combine a window with
its count, and `components/ui/pagination.tsx` renders the server-side pager
(«قبلی/بعدی», page numbers, range text). The three admin tables
(`/admin` products, `/admin/orders`, `/admin/inventory`) read one page at a time.

**Evidence.** Offline suite 879 tests, 879 pass, 0 fail (841 before this phase);
`tsc --noEmit` exit 0; `npm run lint` (eslint .) clean; no migration added, so
`drizzle-kit check` is unchanged and still consistent. New tests, 38:
`lib/iran-address.test.ts` (9 — registry shape, province/city membership, postal
formats in Latin and Persian digits, structured vs legacy customer, field errors,
address composition), `lib/fashion-registry.test.ts` (6 — 25 colours, three
families, codes, case folding, refusals at both `validateProduct` and the matrix
contract), `lib/pagination.test.ts` (9 — defaults, digit-only parsing, allow-list,
empty/exact/last/out-of-range pages, link building), `lib/analytics-rules.test.ts`
(7 — split, excluded statuses, empty shop, zero-value order, low-stock ranking and
cap, top-five cap) and `server/services/admin-analytics.test.ts` (7 — the real
reads: revenue split, top sellers from revenue orders only, low stock, empty shop,
orders/products/inventory pagination and a page past the end).

**Not verified by this record:** no admin page, checkout step or matrix generator
screen was opened in a browser, so the layout of the new cards, the pager and the
selects is type-checked and data-tested but not visually reviewed. Nothing was
run against a live database, and no migration, deploy or live provider call is
implied.

### 9. Phase 4 — Channel Expansion & Creative Caption Variations (A6, C7) — implemented 2026-12-14

**Amendment to the status above:** Phase 4 is implemented, locally and
headlessly, and with it the D-198 track's four planned milestones. No credential,
live provider call, production migration or deploy is implied (D-045/D-139).

**A6 — Bale and Eitaa.** The channel set became four: `socialChannel` now holds
`INSTAGRAM`, `TELEGRAM`, `BALE`, `EITAA`; `SOCIAL_CHANNELS`,
`SOCIAL_CHANNEL_LABELS` and the schedule form follow. The two new channels have
their own contract, because they are NOT one API:

- `lib/social-channel-api.ts` holds the per-channel spec (`host`, method paths,
  token placement, message/caption caps, inline-keyboard support, uploaded-file
  field name) and `buildChannelRequest`, which returns a request DESCRIPTOR — no
  socket. Bale is Telegram-compatible (`tapi.bale.ai`, token in the path,
  `sendPhoto` with `photo`/`caption` and `reply_markup.inline_keyboard`). Eitaa
  publishes through Eitaayar (`eitaayar.ir/api/app/sendMessage` / `sendFile`,
  token in the BODY, file field `file`) and its documented body has no inline
  keyboard, so an action button becomes a trailing `label: url` line instead of
  being lost. Caps: Telegram/Bale 4 096 text and 1 024 caption (the bot API
  limits); Eitaa 2 000/1 000, a deliberately conservative local cap because
  Eitaayar does not publish a maximum. Over-long text is cut at a word boundary.
  Only `https:` button targets survive; a `http:`, relative or `javascript:`
  target is dropped rather than published broken.
- `server/social-channel-sandbox.ts` is the only place that would hand the
  descriptor to a provider, and it never opens a socket: it answers the bot API
  success body with a `mock-<channel>-<hash>` receipt. The receipt is derived
  from the channel, method and text, so a retried job gets the SAME id instead of
  posting again. A live flag (`BALE_LIVE_ENABLED` / `EITAA_LIVE_ENABLED`) does not
  send: it returns `FAILED` / `live send is not enabled for this channel`, because
  a live call needs an owner-approved credential and a deploy step that this
  phase does not add. The gate fails closed.
- `server/social-job-dispatch.ts` routes by channel. Telegram and Instagram keep
  the D-196 ledger path unchanged; Bale and Eitaa build their caption from the
  product (title, fabric, season, care, price, primary image, store URL) and send
  through the sandbox. A missing reader, a missing product or a non-`PUBLISHED`
  product is a `FAILED` job with a short reason — never a mock send that pretends
  it posted an unapproved product. The dispatch endpoint now passes its
  repository to the dispatcher for that read; retry/backoff/dead-letter (D-198
  B2) and the stock guard (D-197) apply to the new channels unchanged, because
  they live in the worker, not in the adapter.

**C7 — the creative variation engine.** `lib/caption-variants.ts` rotates three
angles deterministically: `FEATURE` (fabric, care, price), `STYLING` (season,
occasion), `SCARCITY` (new arrival / limited stock, or the back-in-stock wording
when the product is out). The angle is a pure function of the job's 1-based
`currentIteration` (`(iteration - 1) mod 3`), so iteration 1..3 walk the cycle,
no two neighbouring iterations share an angle, and a retried send repeats the
text it already had instead of inventing a new one. There is no randomness and
no model call. The honest limit is recorded: a chain longer than three cycles
returns to the first angle, and the stored iteration is what makes that visible.
The admin publish panel shows the three variants with their labels and the angle
the NEXT cycle will post (derived from the product's completed jobs), through a
read-only `socialCaptionVariantsAction`; nothing in the browser can choose the
text a scheduled job sends.

**Schema.** `commerce/drizzle/0014_bale_eitaa_channels.sql` was generated with
`drizzle-kit generate` and inspected: it contains exactly two statements
(`ALTER TYPE "commerce"."social_channel" ADD VALUE 'BALE'` and `… 'EITAA'`), with
no duplicated `CREATE TYPE`, the defect that had to be removed by hand from 0012
and 0013. The file was renamed to a descriptive tag and the journal updated;
`drizzle-kit check` reports the chain consistent. The migration was NOT applied
to any database.

**Evidence.** Offline suite 906 tests, 906 pass, 0 fail (879 before this phase);
`tsc --noEmit` exit 0; `npm run lint` (eslint .) clean. New tests, 27:
`lib/social-channel-api.test.ts` (11 — specs, Bale photo/message/multipart
payloads, Eitaa body token and link line, caps, https-only buttons, label cap,
response mapping, caption composition), `lib/caption-variants.test.ts` (9 —
rotation and wrap, no neighbour repeat, three distinct texts, determinism,
fabric/season/stock wording, missing price and link, hashtag filtering, negative
index), `server/social-job-sandbox.test.ts` (7 — Bale keyboard, Eitaa link line
and null keyboard, rotation across iterations 1..3, stable receipt on retry,
live-flag refusal, missing reader/product/unpublished product refusals, and one
worker run that claims, dispatches and completes a Bale row).

**Not verified by this record:** nobody opened the admin panel, so the new
variant cards and the extended channel list are type-checked and data-tested but
not visually reviewed. No live Bale or Eitaa call was made (by design), the 0014
migration was not applied, and the live adapters' real provider response shapes
are taken from the published API docs, not from a sandbox response.

**Track status.** D-198's four milestones are now implemented locally: Phase 1
(order integrity), Phase 2 (operational reliability), Phase 3 (UX, data
structuring, admin management) and Phase 4 (channel expansion and caption
variations). The remaining unverified items are the browser reviews and live
runs recorded in each phase's section; no milestone authorizes a credential, a
production migration or a deploy.

### 10. Stage F — Admin UX audit remediation completed (2026-12-20)

**Amendment (append-only).** The owner-approved `/admin/**` audit
(`docs/roadmap/ADMIN_UX_AUDIT_TRACK.md`, D-198 Milestone 3) completed Stages
A–E on loopback with a synthetic identity and synthetic data. Findings
E-01–E-11 are dispositioned in the scratchpad audit report. Batch 1
(`E-01`, `E-02`, `E-04`, `E-06` boundary documentation, `E-09`, `E-11`, plus
the development quick-login regression tests) is committed in `47f7dbc`; Batch 2
(`E-03`, `E-05`, `E-07`, `E-08`, `E-10`) is committed in `9477575`. No push
was made.

**E-06 — accepted session boundary.** The single-operator panel keeps the
stateless signed-cookie design: 8-hour TTL, HttpOnly, `SameSite=Lax`, Secure in
production, HMAC-SHA256 over expiry and operator name; sign-out clears only the
browser cookie and an unexpired copied cookie remains valid until expiry (or
until `ADMIN_USERNAME`/`ADMIN_SESSION_SECRET` rotation). No server-side session
store, revocation table, or schema change is introduced in this stage; this is
documented in `commerce/README.md` and is an accepted boundary, not a defect
left open.

**Verification.** `npm run typecheck` exit 0, `npm run lint` exit 0, `npm test`
964 tests pass / 0 fail; the updated views were rechecked with axe WCAG 2.2 AA
(0 violations) and browser flows verified the E-01–E-11 fixes. No database
schema change, live SMS/payment/Telegram/AI provider call, deployment or push
was made.

### 11. Milestone 3 closed — gallery thumbnails and the job/log view (2026-12-20)

**Amendment (append-only).** The two items this record previously left open are
now implemented, so **D-198 Milestone 3 is COMPLETE.**

**Gallery thumbnails.** The editor's read (`getProductImageEditor`) carries the
stored 400 px WebP variant, and the row previews it through `galleryPreviewUrl`,
falling back to the original for a row stored before the variant pipeline. No
schema change: `product_images.thumbnail_url` already existed from A7. The two
repositories (Postgres and the memory double) both return the field, so the read
cannot drift.

**Job/log view.** `/admin/jobs` reads the EXISTING `social_publish_jobs` queue. It
introduces no general job table, no new migration and no retention/purge job — a
log without a purge policy is still a bounded read (paginated, newest first), and
deleting history is a separate owner decision with its own storage question.
Scope, as approved: C6 pagination (10/20/50, default 20); filters on status (the
seven enum values; the directive's "PROCESSING/PUBLISHED" have no schema
counterpart, so `RUNNING`/`COMPLETED` are the real values and unknown query
values are ignored rather than refused) and channel (four); a product-title join
so an operator reads a title rather than a uuid; the iteration, attempt count and
`updated_at` lease stamp per row; and `last_error_stack` in a native `<details>`
capped at 12 lines with the remainder counted. The view is **read-only**: retry,
dismiss and cancel remain on the product page that owns the job
(`social-publish-queue.tsx`), because a second control for an irreversible write
is a second way to press it by mistake.

**Verification.** `npm run typecheck` exit 0, `npm run lint` exit 0, `npm test`
982 tests pass / 0 fail (16 new: filter parser, stack formatter, diagnostic
rule and the page service against the memory repository). Browser verification on
the loopback harness `127.0.0.1:55431` with four synthetic rows: 4/4 unfiltered,
1 FAILED, 2 TELEGRAM, 1 FAILED+TELEGRAM, pager «۱ تا ۴ از ۴», two expandable
stacks reachable by keyboard, 0 axe WCAG 2.2 AA violations at 1280×800 and
390×844, `dir="rtl"`, no document overflow. The loopback harness
`127.0.0.1:55431` was the live-test target; audit note (2026-12-20):
drizzle-kit loaded the gitignored `.env`, and the demo database on
`127.0.0.1:55433` also recorded migration `0016_operational_alerts` (journal
id 18, 2026-12-20T16:35:32Z) and migration `0017_stock_movements` (journal id
19, 2026-12-20T16:55:36Z); both tables contain 0 rows. No live
SMS/payment/Telegram/AI provider call, deployment or push in this stage.

### 12. Milestone 1 browser verification — COD checkout and public tracking (2026-12-20)

**Amendment (append-only).** The browser prerequisite that kept D-198
Milestone 1 open is now satisfied. On loopback
`http://127.0.0.1:13005`, backed by the disposable harness PostgreSQL at
`127.0.0.1:55431` (the loopback harness was the live-test target; audit note
(2026-12-20): drizzle-kit loaded the gitignored `.env`, and the demo database
on `127.0.0.1:55433` also recorded migration `0016_operational_alerts` (journal
id 18, 2026-12-20T16:35:32Z) and migration `0017_stock_movements` (journal id
19, 2026-12-20T16:55:36Z); both tables contain 0 rows), Chrome drove the real
storefront flow
with synthetic data: product «مانتو کتان آزمون M1»
(`m1-cod-verify-2026-12-20`, SKU `M1-COD-BLK-M`, stock 7), customer
«مشتری آزمایشی M1» (`09120000198`), address «خیابان آزمایشی، کوچهٔ آزمون،
پلاک ۱۲» and postal code `1999999999`.

Chrome selected size M, added the line to the cart, chose
`TIPAX_PAY_ON_DELIVERY` (payment route `CASH_ON_DELIVERY`) and submitted
checkout. The COD receipt showed «سفارش ثبت شد», the collection-on-delivery
copy, payment label «پرداخت هنگام تحویل» with code `CASH_ON_DELIVERY`, total
`۱٬۲۵۰٬۰۰۰ تومان`, and no online gateway redirect. Order
`7585c970-4201-4455-9100-7530beb1cf36` persisted as `PENDING` /
`CASH_ON_DELIVERY` with `carrier_id=TIPAX_PAY_ON_DELIVERY`; its
`order_status_history` held one opening row (`from_status=NULL`,
`to_status=PENDING`, `source=STOREFRONT`), stock moved 7→6 once, no payment
reference or online authority existed, and no notification outbox row was
written.

The public `/orders/track` page, reached from the receipt and by direct GET
form submission, displayed reference `7585C970`, status «در انتظار پرداخت»,
carrier «تیپاکس», payment route «پرداخت هنگام تحویل», «هنوز ثبت نشده» for the
tracking code and total «۱٬۲۵۰٬۰۰۰ تومان» without exposing the address or
postal code. A wrong phone produced the single not-found message, and the
tracking page had no horizontal overflow at 390px. No external requests beyond
loopback were made. Commands and results: `npm test` → 1001 tests pass / 0
fail (264 suites); `npm run typecheck` exit 0; `npm run lint` exit 0;
`npm run db:check` clean; `npm run db:up`;
`COMMERCE_DATABASE_URL=… npm run db:migrate` applied the committed migrations
to the disposable harness; the Chrome verification script exited 0 with all
assertions passing. Only owner-gated live credentials, deployment and live
provider calls remain unverified.

### 13. Milestone 2 slice — shared payment-verification policy (2026-12-20)

**Scope.** `commerce/src/lib/payment-verification.ts` is a pure, deterministic
decision shared by the ZarinPal browser return and the signed webhook through
`applyPaymentCallback`. It checks the provider verification result, provider and
authority identity/correlation, requested amount against the order total,
payment-route state, reference consistency, duplicate/replay behavior (a
missing reference may be filled once, never overwritten) and lifecycle legality.
The signed webhook accepts optional `provider`/`authority`/`amount` assertions
while existing payloads without them remain valid; the ZarinPal return passes
its durable authorisation record and provider result through the same policy.
The concurrent-transition retry re-applies the same policy so only an
already-target order converges as a duplicate. No migration, schema change,
operational alerting or stock ledger was added.

**Evidence.** New focused tests, 21: `lib/payment-verification.test.ts` (17)
plus two each in `payment-callback.test.ts` and `payment-webhook.test.ts`;
existing callback coverage was preserved, with the callback fixture updated to
record the persisted order total as the requested amount. Commands: `npm run
typecheck` exit 0; `npm run lint` exit 0; `npm test` **1022 tests pass / 0
fail** (267 top-level tests, 259 suites); `npm run db:check` clean. No live
payment provider, credential, deployment or push was used. Failure alerting and
the stock history/restock ledger remain the open Milestone 2 slices.

### 14. Milestone 2 slice — operational failure alerts (2026-12-20)

**Scope.** A durable `commerce.operational_alerts` model with a closed kind
vocabulary (`SOCIAL_JOB_DEAD_LETTER`, `NOTIFICATION_DELIVERY_FAILED`,
`PAYMENT_VERIFICATION_FAILED`), closed severity (`WARNING`, `ERROR`,
`CRITICAL`), a failure dedupe key, OPEN/RESOLVED state, `occurrences`,
`created_at` / `last_occurred_at` / `updated_at` / `resolved_at` and safe
allow-listed metadata (kind, channel, failure code, order/notification/job ids,
source, status, attempts — no credentials, secrets, customer PII or raw provider
payloads). Migration
`commerce/drizzle/0016_operational_alerts.sql` creates the three enums, the
table, a partial unique index enforcing at most one OPEN row per dedupe key
and CHECK constraints for key length, positive occurrences, metadata object
shape and OPEN/RESOLVED timestamp consistency. Repository support was added in
PostgreSQL and the in-memory double (`recordOperationalAlert`,
`listOpenOperationalAlerts`, `countOpenOperationalAlerts`,
`resolveOperationalAlert`).

**Connected failure paths.** Only three hooks record alerts: social-job
`DEAD_LETTER` in `social-job-worker.ts`; terminal notification-dispatch
failures (`retryAt === null`, including permanent provider refusals and pre-send
refusals) in `notifications/dispatcher.ts`; and payment verification/illegal
transition failures in `payment-webhook.ts` plus the early ZarinPal browser
return refusals in `payment-callback.ts`. The same key updates the existing
OPEN row (incrementing occurrences and latest metadata/timestamp) and a second
occurrence never creates a second open row; a resolved row leaves the partial
index so a later failure opens a fresh alert. Resolution is explicit only
(`resolveOperationalAlert`); no success path resolves an alert automatically.
Alert writes are best-effort inside the service, so a store failure cannot
change the primary failure result, HTTP status or order/job state. The admin
dashboard renders a read-only open-alert count and latest-rows section; no
resolve controls or external pager/email/SMS delivery were added.

**Evidence.** Focused tests, 31 new: `lib/operational-alert.test.ts` (6),
`server/services/operational-alerts.test.ts` (8),
`server/services/operational-alert-hooks.test.ts` (10),
`components/admin/open-alerts-card.test.ts` (3) and live harness
`__tests__/live-db/d198-operational-alerts-live.test.ts` (4). Commands:
`npm run typecheck` exit 0; `npm run lint` exit 0; `npm test` **1049 tests
pass / 0 fail** (274 top-level tests, 266 suites); `npm run db:check` clean.
Migration `0016_operational_alerts.sql` and migration `0017_stock_movements.sql`
were recorded in the disposable loopback harness `127.0.0.1:55431`
(`commerce-db-harness-postgres`), which remained the live-test target. Audit
note (2026-12-20): drizzle-kit loaded the gitignored `.env`, and the demo
database on `127.0.0.1:55433` also recorded `0016_operational_alerts` (journal
id 18, 2026-12-20T16:35:32Z) and `0017_stock_movements` (journal id 19,
2026-12-20T16:55:36Z); both tables contain 0 rows. `npm run smoke:db` against that
harness: **100 pass / 0 fail** (stale live-suite expectations for existing
migrations 0012/0013 and fixture sizes were aligned to the current schema so
the smoke suite is green). System Chrome on loopback `127.0.0.1:13006` (built
production server, synthetic open alerts only) verified `dir="rtl"`, no document
overflow at 320, 390 and 1440 px, 0 axe WCAG 2.2 AA violations at each width,
a read-only card (0 buttons/links), the count/rows and a keyboard-focusable
`aria-label` table region. No live provider, credential, deployment, production
migration or push was used; stock history/restock ledger remains the next open
Milestone 2 slice.

### 15. Milestone 2 closed — stock history / restock ledger (2026-12-20)

**Amendment (append-only).** The final open D-198 Milestone 2 slice is
implemented, so **Milestone 2 is COMPLETE locally.** No credential, live
payment/SMS/email/provider call, production migration, deploy or push is
authorized by this record (D-045/D-139 unchanged).

**Scope.** An append-only `commerce.stock_movements` ledger records one stock
change per row with `variant_id`, optional `order_id`, closed `movement_kind`
(`RESERVATION`, `CANCEL`, `RETURN`, `MANUAL_ADJUST`), signed `quantity_delta`,
`resulting_stock`, closed `source` (`STOREFRONT`, `MERCHANT_PANEL`,
`PAYMENT_CALLBACK`, `SYSTEM`), `reason` and `created_at`. Migration
`commerce/drizzle/0017_stock_movements.sql` creates both enums, the table,
CHECK constraints (`resulting_stock >= 0`, non-zero delta, bounded reason) and
the partial unique index `stock_movements_order_driven_unique` on
`(order_id, variant_id, movement_kind)` for `RESERVATION`/`CANCEL`/`RETURN`
(manual adjustments have no order id and may repeat). `order_id` is
`ON DELETE SET NULL` so deleting an order never erases history; variant
deletion is restricted while history exists.

**Atomic writes.** Every existing stock-changing transaction now inserts its
ledger row in the same transaction as the quantity update: checkout reservation
(`RESERVATION`, negative delta, `STOREFRONT`, `CHECKOUT_RESERVATION`), order
cancellation (`CANCEL`, positive delta, `ORDER_CANCELLED`), return restock
(`RETURN`, positive delta, `ORDER_RETURNED`), abandoned-order sweep (`CANCEL`,
`SYSTEM`, `ABANDONED_PENDING_TIMEOUT`) and manual inventory adjustment
(`MANUAL_ADJUST`, delta from previous to new value, `MERCHANT_PANEL`,
`MANUAL_ADJUSTMENT`). Duplicate order-driven posting is refused by the unique
index, and replayed transitions/idempotent checkouts write exactly one movement;
a failed ledger insert rolls the stock/order write back with it. `CommerceRepository`
gained `listRecentStockMovements(limit)` and `listOrderStockMovements(orderId)`
in PostgreSQL and the in-memory double. The admin inventory page and the order
detail/slip page render read-only ledger tables (`StockLedgerTable`, hidden in
print on the slip) using the existing server-rendered table/card patterns.

**Evidence.** Focused tests, 19 new: `lib/stock-ledger.test.ts` (3),
`server/services/stock-ledger.test.ts` (7),
`components/admin/stock-ledger-table.test.ts` (3) and live harness
`__tests__/live-db/d198-stock-ledger-live.test.ts` (6, covering migration
contract, reservation/replay/duplicate-index refusal, cancel/return replay,
abandoned sweep, manual adjustment, injected ledger-failure rollback for manual
adjustment and checkout, and PostgreSQL/in-memory read parity). Commands:
`npm run typecheck` exit 0; `npm run lint` exit 0; `npm test` **1062 tests
pass / 0 fail** (281 top-level tests, 273 suites); `npm run db:check` clean.
Migration `0016_operational_alerts.sql` and migration `0017_stock_movements.sql`
were recorded in the disposable loopback harness `127.0.0.1:55431`
(`commerce-db-harness-postgres`), which remained the live-test target. Audit
note (2026-12-20): drizzle-kit loaded the gitignored `.env`, and the demo
database on `127.0.0.1:55433` also recorded `0016_operational_alerts` (journal
id 18, 2026-12-20T16:35:32Z) and `0017_stock_movements` (journal id 19,
2026-12-20T16:55:36Z); both tables contain 0 rows. `npm run smoke:db`
against the harness **106 pass / 0 fail**. System Chrome on loopback `127.0.0.1:13006` (production
build, synthetic product/order/ledger data only) verified `dir="rtl"`, no
document overflow at 320/390/1440 px, 0 axe WCAG 2.2 AA violations at each
width on both the inventory ledger and the order slip ledger, read-only sections
(0 buttons/forms), a keyboard-focusable inventory ledger region and the order
ledger hidden under print media. Not verified: production migration/deployment,
live provider calls, and pagination/filtering beyond the bounded latest-25
inventory ledger read. Milestone 3 was already complete (2026-12-20); the
remaining D-198 step is the final track sync/closeout record.

### 16. D-198 closeout correction (2026-12-20)

**Amendment (append-only).** Milestones 1–3 are complete locally; Milestone 4
is partial. A6 (Bale/Eitaa sandbox adapters) and C7 (creative caption
variations, with admin preview) are implemented; transactional email and
account/OTP checkout remain open as separate owner-approved steps. This
supersedes earlier wording in D-198 that implied all four milestones were
complete. No credential, live provider call, production migration, deploy or
push is authorized by this closeout (D-045/D-139).

## D-199: 360° product spin viewer and merchant batch upload pipeline

**Date:** 2026-12-18 · **Status:** ACCEPTED — IMPLEMENTED and VERIFIED locally.
No deploy, credential, provider call or production migration is authorized
(D-045/D-139 unchanged).

**Situation.** Product pages can show editorial photos, but a customer cannot
turn a garment through a full rotation, and a merchant has no way to supply a
turntable batch from the panel. The anonymous showcase viewer was a single
placeholder, and the product row had nowhere to store an ordered frame list.

**Decision.** A product owns one optional ordered list of 360° frame URLs in
`products.spin_frames` (`jsonb`). Migration
`commerce/drizzle/0015_product_spin_frames.sql` adds the nullable column; it is
applied to the local loopback database only. The merchant uploads a batch from
the product create or edit form, and the storefront offers the 360° tab only
when the product has more than one stored frame.

### Contract

- **Viewer.** `Product360Viewer` renders the stored ordered frames in a 4:5
  stage with pointer/touch drag, inertial release, wheel and keyboard stepping,
  frame-counter feedback and a dismissible hint. The PDP offers the «چرخش ۳۶۰»
  view only when `normalizeFrames(product.spinFrames)` returns more than one
  frame; products without frames keep the photo gallery only.
- **Batch size and input.** The upload accepts 12–36 JPEG or WebP frames, each
  at most 5 MB. Files are ordered deterministically by filename with numeric
  awareness (`frame-2` before `frame-10`); ties keep the incoming order. The
  batch is validated in the browser and again on the server before any write.
- **Image shape.** Every frame must be 4:5 within 2% relative drift. Accepted
  frames are centre-cropped and resized to exactly 1200×1500 WebP (quality 88).
  Corrupt images, unsupported formats, out-of-range counts and wrong aspect
  ratios return clear Persian errors naming the offending file or count.
- **Names and storage.** The pipeline writes contiguous names
  `frame-01.webp` … `frame-36.webp` under
  `commerce/seed-media/spin/<product-slug>/`. The public URL is
  `/media/spin/<product-slug>/frame-NN.webp`. Product create validates that any
  submitted `spinFrames` list matches that exact slug, contiguous order and
  count.
- **Atomic staging swap.** All frames are decoded and rendered in memory first.
  Writes go to a sibling `.<slug>.staging-<token>` folder. An existing sequence
  is moved to `.<slug>.backup-<token>` before the staging folder is renamed into
  place. If any write or rename fails, the previous sequence is restored and
  temporary folders are removed. A refused batch leaves the old files and the
  database row untouched.
- **Slug collision guard.** A create-mode upload (slug only, before the product
  row exists) checks `findProductIdBySlug`. If the slug belongs to an existing
  product, the API returns `409 SLUG_TAKEN` before writing any file; the
  merchant is told to use the edit page for that product. Edit-mode uploads
  resolve the product by id and update `spin_frames` after storage succeeds.
- **Access and public edge.** `POST /api/admin/media?kind=spin` requires an
  admin session (unauthenticated requests get 401) and the existing local
  storage gate. `GET /media/spin/…` serves only a safe slug folder and a file
  matching `frame-01.webp` … `frame-36.webp`; other files, traversals and
  unknown slugs return 404. Unsupported frame count, format, aspect ratio or
  corrupt bytes are refused without partial writes.

**Evidence.** Browser verification in system Chrome covered desktop and 375 px
mobile create/edit, 12- and 24-frame uploads, preview order, persistence after
reload, 24→12 replacement with stale-frame removal, storefront 360° tab/frame
stepping/scrub, rejection of 11/37 frames, PNG/text/corrupt/4:5 mismatch files,
401 unauthenticated upload, 409 slug collision and 404 public-edge guards.
Focused tests cover filename ordering, count/aspect/format validation,
staging-swap recovery, storage-failure preservation, create-mode collision and
public-edge restrictions. Final local gates: `npm run test` 936 pass, 0 fail;
`npm run typecheck` exit 0; `npm run lint` exit 0; `npm run db:check` exit 0;
`scripts/check-storefront-e2e.mjs` 102 pass, 0 fail.

**Not verified by this record:** production deployment, a production migration
and non-local media storage remain owner-gated and unverified. No external
payment, SMS, AI or provider call was made.


## D-197 Phase 1 amendment — exact bundle-bound single-shot scheduled dispatch (2026-12-20)

**Status:** IMPLEMENTED locally; focused offline verification only. No
deployment, credential, live provider call, production migration or commit is
authorized by this amendment (D-045/D-139 unchanged).

**Scope.** Telegram and Instagram scheduled publishing only; no workspace,
editable-draft, recurrence, Bale/Eitaa or AI-path change.

**Decision.**

1. **Exact bundle binding.** `commerce.social_publish_jobs` gains nullable
   `bundle_id` through `commerce/drizzle/0018_social_publish_job_bundle.sql`.
   `bundle_id` is recorded by the approved scheduling path and required by the
   dispatcher; a legacy row with no bundle fails closed rather than selecting
   an arbitrary approved publication.
2. **Approve without dispatch.** `scheduleApprovedSocialPostAction` stages the
   reviewed snapshot at the intended future slot, verifies the same bundle id,
   calls the canonical ledger's `approve` action, and inserts the job without
   calling `dispatch`. `approveScheduledSocialPublication` encapsulates the
   approve-and-enqueue step and never sends `dispatch`.
3. **One channel per job.** The canonical ledger's `dispatch` accepts an
   optional channel (`telegram` or `instagram`); a scheduled job sends only its
   own channel while the other remains available for its own job. Existing
   publish keys, per-channel receipts, `fcntl` locking, slot grace and
   `SNAPSHOT_DRIFT` checks are preserved; omitting the channel keeps the
   existing two-channel immediate behavior.
4. **Current inputs are mandatory.** `commerce/src/server/social-publish-inputs.ts`
   rebuilds current product/media inputs from the approved content hashes and
   supplies local media paths. The dispatcher passes them to canonical dispatch
   and fails closed when the bundle, approval, current image or local media is
   unavailable.
5. **Single-shot Telegram/Instagram scheduling.** Approved scheduling rejects
   recurrence for Telegram/Instagram in this phase; the admin controls expose
   only those channels, hide recurrence, require the staged snapshot and the
   approval checkbox, and show the exact Tehran/UTC time and selected channel.
   Legacy recurrence rows and Bale/Eitaa behavior are unchanged.

**Evidence.** Focused offline TypeScript suites **100 pass / 0 fail**; Python
`local.tests.test_social_publish_local` **32 pass / 0 fail**; `npm run
typecheck`, `npm run lint` and offline `npm run db:check` exit 0. The migration
was generated with an unreachable dummy Drizzle target and was **not applied**
to any database; no broad/live-DB suite, external API call or live publish was
run.

## D-197 Phase 2 amendment — the social workspace and revision-bound approval (2026-12-21)

**Status:** IMPLEMENTED locally; focused offline verification plus one local
browser walk-through on the isolated harness. No deployment, credential, live
provider call, production migration or commit is authorized by this amendment
(D-045/D-139 unchanged).

**Situation.** Phase 1 made a scheduled job carry one channel and one exact
approved bundle, and made the approve step dispatch nothing. What it did not
have was a place to work: the only surface was the product edit page's publish
panel, whose approval lived in a process-memory session record, and the text it
staged was always the renderer's output — a merchant could not keep an editable
draft, leave it, and come back to it. Phase 1's amendment also named the social
workspace, editable drafts and any AI-path change as out of scope.

**Decision.**

1. **A draft is its own record, not a session blob.**
   `commerce.social_drafts` (migration
   `commerce/drizzle/0019_colorful_carmella_uniscione.sql`) holds one editable
   draft per `(product_id, channel)`. It carries the Instagram caption, the
   Telegram body, the hashtag/keyword lists, the meta description, the chosen
   image ids and the aspect ratio. It carries **no** approval state machine:
   the canonical M2 lifecycle stays the only approval authority and
   `staged_bundle_id` is a pointer into it.
2. **`revision` is the unit of approval.** An edit is ONE statement that bumps
   `revision` and clears `staged_*` and `approved_*` (the SQL checks require the
   pairs to move together). Scheduling requires `approved_revision = revision`,
   so **an approval can never survive an edit**: it stops describing the text
   the moment the text changes. This is the same guarantee Phase 1 got from a
   content-addressed bundle id, expressed where the merchant can see it
   ("نیازمند تأیید دوباره") before they press anything.
3. **The channel comes from the draft, never from the request.** The schedule
   action takes no channel parameter: it reads `draft.channel`. A Telegram draft
   therefore cannot be scheduled onto Instagram, which is what makes the
   approval channel-specific in practice rather than in wording.
4. **Stage → approve → schedule stays three acts.** `stageSocialDraft` writes the
   bundle for the current revision at the chosen slot; `approveSocialDraft`
   sends only `approve`; `scheduleSocialDraft` re-stages to prove the bundle id
   is unchanged, refuses a live job for the same product/channel/instant, and
   enqueues one single-shot row bound to that bundle. `dispatch` is still sent by
   nobody but the worker.
5. **The preview is the stored text, not a second formatter.** Drafts are seeded
   from the existing deterministic B7 renderer (mock provider, sealed network)
   and are then the merchant's own text; `buildStageRequestFromTexts` sends it
   verbatim with a `source` block naming a merchant-authored draft, so the ledger
   does not claim a model wrote it. No [redacted] or paid provider is required
   anywhere in this path.
6. **The workspace is a separate admin section.** `/admin/social` lists drafts
   with their revision/approval state; `/admin/social/[id]` edits one, previews
   it, shows the three steps, and shows that draft's channel queue. The product
   page keeps its own immediate-publish panel unchanged.
7. **One live publication per product/channel/instant.** The duplicate guard
   keys on the channel and the instant, not on the bundle id, because stacking
   an edited version on a queued minute would send twice. Replacing a queued post
   is a cancel, not a second schedule.

**What was deliberately not changed.** No workspace-level AI path (no [redacted], no
paid provider, no prompt editing), no recurrence for Telegram/Instagram, no
Bale/Eitaa scheduling change, no live credential, no dispatcher or worker change,
and no change to the Phase 1 bundle/ledger contract. The product page's publish
panel, the canonical Python ledger and every existing job-lifecycle rule are
byte-identical to the Phase 1 state except for the shared stage-request builder
extraction in `social-publish-snapshot.ts` (same request shape, two entry
points).

**Verification.** TypeScript focused suites (draft rules, draft service, draft
actions, editor markup) **52 pass / 0 fail**; the repository-wide `npm test`
**1132 pass / 0 fail**; `local.tests.test_social_publish_local` **32 pass / 0
fail**; `npm run typecheck`, `npm run lint` and offline `npm run db:check` exit
0. Migration 0019 was applied ONLY to the isolated harness
(`127.0.0.1:55431`), after confirming that target; the demo, staging and
production databases were not contacted. A browser walk-through on `13002`
created a draft from the renderer, staged it at a future Tehran slot, approved
it, scheduled it, and confirmed that editing the text cleared the approval and
disabled scheduling.

**Correction found by that walk-through.** The editor compared the chosen slot
with `Date.toISOString()` while the view carries `isoInstant` (no milliseconds),
so an approved draft could never be scheduled from the UI. Fixed to compare the
same format on both sides. No test had covered it because the predicates were
only exercised with `Date` values, not the JSON-safe view.

**Addendum (append-only) — publication history in the workspace.** The Phase 2
walk-through left one gap explicit: `/admin/social` showed each draft's approval
state but no publication history, and the completed/failed record existed only on
the draft page's queue and the shop-wide `/admin/jobs`. The list now carries it,
projected from the same `social_publish_jobs` rows rather than from a new store:
`summariseJobHistory` groups the lifecycle (queued / completed / failed /
stopped), picks the newest row by `createdAt` then `scheduledAt` (input order is
not trusted), and keeps a failed row's `last_error` reachable;
`SocialDraftHistoryLine` renders it. One query serves the whole page
(`listSocialPublishJobsForProducts`), so twenty drafts are not twenty reads. No
worker was added, no adapter invoked, no external call made and no history entry
fabricated: a draft with no rows says there is no history, and the live
walk-through could not produce a completed or failed row precisely because that
would have required one of those forbidden steps — those two states are pinned by
the component suite instead. Evidence update: history rules and rendering **22
pass / 0 fail**, repository-wide `npm test` **1143 pass / 0 fail**.

## D-197 Phase 3 amendment — delivery is recorded, queue actions are real, and the scheduler is documented (2026-12-22)

**Status:** IMPLEMENTED locally; focused offline verification plus a read-only
browser walk-through. No deployment, credential, live provider call, production
migration or commit is authorized by this amendment (D-045/D-139 unchanged).

**Situation.** A merchant read «منتشر شد» for a row whose only evidence was a
local mock receipt, and could not cancel, retry or dismiss anything from the
workspace: the queue's buttons were rendered with default no-op handlers. A
returning operator also saw an empty schedule form under an approved draft, and
the runner that would drain the queue pointed at port 3000, where the CONTROL
plane listens — so even a correctly configured run could not reach the commerce
app.

**Decision.**

1. **Delivery is a stored fact, not an inference.** `social_publish_jobs` gains
   `delivery_mode` (`mock` | `live`, NULL = not recorded) in migration `0020`.
   The dispatcher decides it from the same gates the bridge and the CLI read
   (channel flag AND credential) and the worker stores it on completion. Rows
   written before the column stay NULL and read as «نامشخص»: history is never
   re-derived from the current flag, because flipping a flag must not change what
   happened in the past.
2. **A mock completion is never «منتشر شد».** `socialJobStatusLabel(status,
   delivery)` is the one mapping: mock → «ثبت آزمایشی», live → «منتشر شد», unknown
   → «ثبتشده (نامشخص)». The queue, the workspace history line and the operator
   job log all use it; `summariseJobHistory` counts completions by delivery so the
   summary cannot call a mock run a publication either.
3. **The mode is stated up front.** Both workspace pages render `DeliveryBanner`
   from `deliveryModeSummary(process.env)`, which requires flag AND credential per
   channel. The banner prints the mode and nothing else.
4. **Deletion cannot orphan a live publication.** `deleteSocialDraft` refuses
   while the same product/channel has a `PENDING` or `RUNNING` job and names the
   two ways forward. It never cancels the job itself: that is the merchant's own
   act. Hard delete is kept for drafts with no live job.
5. **Queue actions are wired or absent.** The editor passes cancel/retry/dismiss,
   refreshes the queue from the read action afterwards and reports the outcome in
   Persian. `SocialPublishQueue` renders a control only when its handler exists —
   the no-op default that made a dead button look live is gone.
6. **Scheduling is correct after a reload.** The fields hydrate from the stored
   staged slot, and an elapsed slot is reported as elapsed rather than as a
   mismatch. Approval binding is untouched: the schedule still requires
   `approved_revision = revision`, the same slot and an unchanged bundle.
7. **Raw codes are translated at render.** `describeJobFailure` maps the closed
   set of publishing codes to Persian sentences, keeps the code and the stored
   diagnostic as subordinate text, and matches the longest code first. An
   unrecognised string keeps its detail under a generic sentence rather than being
   guessed at.
8. **The scheduler is documented, not started.** The runner's default endpoint is
   the commerce dev port (13002); `SOCIAL_JOBS_DISPATCH_TOKEN` and
   `SOCIAL_JOBS_DISPATCH_URL` are documented in `.env.example` with no values. No
   token was set and the runner was not run.
9. **Presentation fixes stay inside the existing patterns.** Shared `Badge`, the
   project's Persian numerals, `dir="auto"`, a responsive scheduler grid, a
   neutral disabled primary, a route `loading.tsx`, and the approval card above
   the edit form with the SEO block collapsed. The workspace drops «ارسال اکنون»
   because it has no immediate action; the product panel keeps both modes.

**What was deliberately not changed.** No real sending, no scheduler run, no
dispatch of a queued job, no soft delete, no removal of the product page's
`SocialPublishPanel`, no payment/SMS/AI configuration, and no change to the
approval/revision model or the bundle contract.

**Evidence.** Repository-wide `npm test` **1194 pass / 0 fail**; `npm run
typecheck`, `npm run lint`, `npm run db:check`, `npm run build` exit 0. Migration
`0020` applied only to the harness `127.0.0.1:55431`; the three pre-existing jobs
(including the pending `f80e8dd5…`) are unchanged and carry `delivery_mode` NULL.
Both pages were inspected on `13002` at 1280 px and 393 px with no publishing
action performed. Two defects were found by that walk-through and fixed: the
product status chip still printed the raw `PUBLISHED` enum on the draft page, and
an elapsed approved slot was reported as a time mismatch.



## D-197 Phase 4 amendment — workspace sole approval surface and controlled mock dispatch rehearsal (2026-12-22)

**Status:** IMPLEMENTED locally; reviewed and tested on the isolated harness
`127.0.0.1:55431`. No deployment, live provider call, production migration,
commit or push is authorized by this amendment (D-045/D-139 unchanged).

**Decision.**

1. **One approval surface and removal of the legacy code.** The legacy
   `SocialPublishPanel` is removed from the product edit page and its
   panel-only actions, helpers and tests are removed:
   `social-publish-panel.tsx`, `social-publish-preview.tsx`,
   `server/actions/social-publish.ts`, `server/social-publish-session.ts`, the
   panel-only tests and the now-unused `buildStageRequest` helper. The product
   page keeps its edit form and `CopyPreviewPanel` (including the session copy
   brief), while social drafts, previews, approval, scheduling and history live
   only in `/admin/social` and `/admin/social/[id]`. Shared draft, scheduling,
   approval, bundle, dispatcher, worker and adapter code used by the workspace
   is retained.
2. **Controlled rehearsal through the normal path.** One disposable job was
   created through the draft services and dispatched by the existing one-shot
   runner → token-gated HTTP endpoint → worker → canonical ledger → mock
   Instagram adapter, with both live flags false and a throwaway token injected
   only into the rehearsal server and runner environments. The runner used
   `SOCIAL_JOBS_DISPATCH_TOKEN` and `SOCIAL_JOBS_DISPATCH_URL` from the
   process environment; neither value is recorded here or in a tracked file.
3. **Recorded delivery stays honest.** The rehearsal job completed with
   `delivery_mode='mock'` and receipt `MOCK_PUB_2`; its Telegram sibling
   remained `NOT_STARTED`. The preserved pending job
   `f80e8dd5-3845-4b8b-8089-8755c98e5bd4` was not claimed or modified and
   remains byte-identical. The one-shot runner exited, the server was restarted
   without the throwaway token, and the token file was removed. The rehearsal
   draft/job remain as evidence; no database rows were deleted.

**What was deliberately not changed.** No live send, no scheduler left running,
no dispatch of the preserved pending job, no `55433` connection, no migration
in this phase (migration `0020` was already applied only to the harness), no
soft delete, no removal of shared publishing services used by `/admin/social`,
and no payment/SMS/AI configuration change.

**Evidence.** Product-page browser check confirmed the legacy panel is absent
and the edit form/copy preview remain; the workspace's mock rehearsal job was
verified in the database and ledger. The focused and repository-wide test
results are reported in the completion response.



### D-197 Phase 4 addendum — preserved Dec 23 job (2026-12-22)

**Intentional preservation.** `f80e8dd5-3845-4b8b-8089-8755c98e5bd4` remains
intentionally preserved as `PENDING` with `attempts = 0`, `delivery_mode = NULL`,
channel `TELEGRAM`, bundle
`social-bundle|543d543ff79fdac0a9b79cef6e0269e4`, scheduled
`2026-12-23T09:00:00Z` (2026-12-23 12:30 Tehran, UTC+03:30). It remains pending
an explicit operator decision and **must not be treated as successfully scheduled
live publishing**. No dispatch, cancel, retry, reschedule or delete was performed
in this cleanup.

**Operational consequence of `SLOT_GRACE`.** The canonical ledger enforces
`SLOT_GRACE = 15 minutes`; a dispatch attempted after
`2026-12-23T09:15:00Z` (12:45 Tehran) is refused with `SLOT_PASSED` and the job
does not publish. The rehearsal draft
`fc2447d1-db19-4348-95f8-5a2da15c705b` and rehearsal job
`908653d8-1cfc-42ea-bf2e-3482be655048` remain preserved as evidence, and the
rehearsal job still records `delivery_mode = 'mock'`. The admin UI cancel
action for the preserved job was verified as wired; it was not clicked.



## D-200 — Owner-authorized Telegram live canary (three posts) and manual publishing posture (2026-12-22)

**Status:** COMPLETED and verified on the local harness `127.0.0.1:55431`
(`commerce_smoke`) and commerce app `127.0.0.1:13002`. Documentation-only
record of an owner-authorized operational canary. No deployment, production
migration or push is authorized by this record; both live social flags are
false again after the kill-switch.

**Owner authorization scope.** Exactly three real Telegram posts through the
normal application path (admin workspace → staging → revision approval →
scheduling → one-shot runner → token-gated dispatch endpoint → worker → live
Telegram adapter). The configured Telegram channel destination was confirmed
by the owner; no bot token, chat secret or dispatch token is recorded here.
Instagram stayed disabled for the whole canary.

**Timing.** T0 = `2026-12-22T13:37:00Z` (17:07 Tehran). Slots: 13:42:00Z
(17:12 Tehran), 13:47:00Z (17:17 Tehran), 13:52:00Z (17:22 Tehran).

**Canary posts (all product `7f84624a-bf7c-445c-80cb-24af597ff420`, draft
`22651cc8-05a8-4e7c-9f41-e545bc108114`, channel TELEGRAM, destination
`@shoplifske`):**

| # | Revision | Bundle | Job ID | Scheduled (UTC) | Completed (UTC) | delivery_mode | Telegram message_id |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 5 | `social-bundle\|385b7bc16fc260caf9a9f5818ea54320` | `8490c8c0-ff11-4241-96fd-5a60000ddfe1` | 2026-12-22T13:42:00Z | 2026-12-22T13:42:25Z | `live` | 8 |
| 2 | 6 | `social-bundle\|e60050d5c0748a98d4ecffd62dc6cc3b` | `38586e39-0d86-4d94-985c-1421797d9215` | 2026-12-22T13:47:00Z | 2026-12-22T13:47:02Z | `live` | 9 |
| 3 | 7 | `social-bundle\|a3154d577b27780f148bb137e43db457` | `06687386-283c-4ffb-b066-b4e654b93185` | 2026-12-22T13:52:00Z | 2026-12-22T13:52:02Z | `live` | 10 |

Each job finished `COMPLETED` with `delivery_mode='live'`, `attempts=0`,
`last_error` null; each runner pass reported `claimed=1 completed=1`, exit 0.
The canonical ledger (`local/volumes/social-publish/events.json`) records the
three `TELEGRAM_PUBLISH` `PUBLISHED` transitions with message_ids 8, 9, 10
(publish keys `7e92c865…`, `255f672d…`, `c160ece6…`). The admin UI label for
all three is «منتشر شد». No fourth post was sent.

**Kill-switch completed.** The temporary live server was stopped, the
throwaway dispatch token file was deleted, and the normal server was restarted
from `.env`. Verified afterwards: `TELEGRAM_LIVE_ENABLED=false`,
`INSTAGRAM_LIVE_ENABLED=false`, no `SOCIAL_JOBS_DISPATCH_TOKEN` in `.env`,
mock banner on `/admin/social`, tokenless dispatch returns 503
`SOCIAL_DISPATCH_NOT_CONFIGURED`, no scheduler process running, `/healthz`
200.

**Preserved Dec 23 job — owner-approved decision.** The pre-canary job
`f80e8dd5-3845-4b8b-8089-8755c98e5bd4` (TELEGRAM, bundle
`social-bundle|543d543ff79fdac0a9b79cef6e0269e4`, scheduled
`2026-12-23T09:00:00Z` = 12:30 Tehran) is **not** an approved real product
publication. It must not be dispatched as part of the manual pilot. It was
intentionally left `PENDING` and untouched: `attempts=0`, `delivery_mode`
null, schedule and bundle unchanged, `updated_at` unchanged
(`2026-12-21T10:15:13.893Z`). After 12:45 Tehran (`2026-12-23T09:15:00Z`)
`SLOT_GRACE=15 minutes` causes a `SLOT_PASSED` refusal if dispatch is
attempted. Recommended handling: let it expire without dispatch and do not use
it for a product launch. Any later cancellation or cleanup requires a separate
explicit owner action and must be verified in the UI and database.

**Conclusion.** Real Telegram publishing through the complete application path
is proven. Manual one-shot publishing is the supported operating mode; the
operating procedure, checklist, failure handling, evidence template and the
future persistent-scheduler design note are in
`docs/runbooks/social-telegram-manual-publishing.md`. A persistent scheduler is
NOT implemented or enabled.



## D-201 — Real-product pilot catalog and preserved Dec 23 job cleanup (2026-12-22)

**Status:** COMPLETED and verified on the local harness `127.0.0.1:55431`
(`commerce_smoke`) with the commerce app on `127.0.0.1:13002` in normal mock
mode. Documentation/data-only task: no application code changed, no social
post was drafted, staged, approved, scheduled or sent, no scheduler was started,
no dispatch was called, no deploy, no push. Both live flags stayed `false`
(`TELEGRAM_LIVE_ENABLED=false`, `INSTAGRAM_LIVE_ENABLED=false`) and
`SOCIAL_JOBS_DISPATCH_TOKEN` stayed unset.

This record supersedes only the "remains intentionally PENDING" clause of
D-200 and the D-197 Phase 4 addendum for job
`f80e8dd5-3845-4b8b-8089-8755c98e5bd4`; all other D-200 and D-197 records stay
unchanged. The three canary jobs and every historical job other than this one
are unchanged.

### PRODUCT_CATALOG_PILOT

- **Creation date:** 2026-12-22 (local harness time; DB rows created at
  `2026-12-22T15:02Z`).
- **Creation path:** existing guarded services (`createCategory`,
  `createProduct`, `updateProduct`) and the existing local media adapter +
  server-side image variant pipeline. A new category `manto` (id
  `48e967e9-8539-4498-98c9-6d55f25ee2ab`, name «مانتو») was created through the
  category service. No direct SQL insert was used for catalog rows, and no
  social draft/outbox/job was created for any new product.
- **State:** all six new products are `DRAFT` (not publicly purchasable). The
  existing product `7f84624a-bf7c-445c-80cb-24af597ff420` stays `PUBLISHED`.
- **Images:** every primary image is a real photograph downloaded from Wikimedia
  Commons (Museum Rotterdam collection photographs, CC BY-SA 3.0). They are not
  AI-generated and not hotlinked; the files were stored through the application
  media mechanism under the gitignored local media store
  `commerce/.media-data/products/sha256/…` with a generated 400 px WebP
  thumbnail. No image was reused between products, and the test image
  `3d4fd502-78ee-416a-b84d-75b4fc09bae6` was not reused. The example "linen
  manteau" slot was replaced by «مانتو تویید قهوه‌ای» because no suitable freely
  reusable modern linen product photograph was found (the historical linen
  trachtenmantel was rejected as not commercially suitable).
- **Colour/type check:** each downloaded file was visually inspected against
  its product title, colour and fabric before storage. Fabric/season claims come
  from the source object metadata; price, stock and S/M/L variant stock are
  pilot catalog entries chosen for this draft catalog, not source claims.
- **License/usage basis for all six images:** Creative Commons Attribution-
  ShareAlike 3.0 Unported (CC BY-SA 3.0), via Wikimedia Commons; commercial use
  is allowed; attribution to the author and a link to the license are required,
  and the resized/re-encoded stored image is an adaptation distributed under the
  same license. Author credit and license link must be shown if any product is
  later published; products stay DRAFT until owner review.

| # | Product ID | Persian title | Status | Price (تومان) | Stock / variants | Colour / fabric / season | Source page URL | Direct image URL | Author / license | Downloaded file, dims, SHA-256 | Stored JPEG dims, bytes, SHA-256 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `2f6e1cf2-ef6e-4230-a4d4-65916d67c453` | مانتو تابستانی نخی | DRAFT | 1,680,000 | S:4, M:6, L:3 (`PLT-SUM-S/M/L`) | کرم / نخ (پنبه) / تابستان | https://commons.wikimedia.org/wiki/File:Mantel_van_wit-cr%C3%A8me_katoenen_damast_met_wit_lakleer_biezen_en_garnering,_dubbele_rij_knopen,_%E2%80%9CCargelli%E2%80%9D,_objectnr_61935.JPG | https://upload.wikimedia.org/wikipedia/commons/5/58/Mantel_van_wit-cr%C3%A8me_katoenen_damast_met_wit_lakleer_biezen_en_garnering%2C_dubbele_rij_knopen%2C_%E2%80%9CCargelli%E2%80%9D%2C_objectnr_61935.JPG | Cargelli / CC BY-SA 3.0 | `summer-cotton.orig.jpg`, 1920x2885, `72108e6af26d87faeab51f6a8eb09c7bfa6663d2617f6707d478fdff49921758` | 1198x1800, 330201 B, `7e512a20a1ab3c68b4116f78ac3268331b789e76ba69458022a86fee435c637c` |
| 2 | `244a3313-405d-4ec5-909e-fdc15eb01266` | مانتو کمر بسته کتان | DRAFT | 1,890,000 | S:3, M:5, L:2 (`PLT-BLT-S/M/L`) | کرم / نخ (پنبه) / بهار و تابستان | https://commons.wikimedia.org/wiki/File:Trenchcoat_van_cr%C3%A8mekleurig_katoen_met_ingeweven_bloemmotief_en_los_ceintuur,_%E2%80%9CMARGIT_BRANDT%E2%80%9D,_objectnr_68768-1-2(1).JPG | https://upload.wikimedia.org/wikipedia/commons/d/d2/Trenchcoat_van_cr%C3%A8mekleurig_katoen_met_ingeweven_bloemmotief_en_los_ceintuur%2C_%E2%80%9CMARGIT_BRANDT%E2%80%9D%2C_objectnr_68768-1-2%281%29.JPG | Brandt & Salling / CC BY-SA 3.0 | `belted-trench.orig.jpg`, 2848x4288, `7e54d5f26605117e083a1e447d251a4e30089bc82c86cf3411fbfae4062eb0b1` | 1196x1800, 142544 B, `8494e07668cd399c22123aa91496ff9fe0f392868d1d8942b1aea1eb390bbfe6` |
| 3 | `df391018-ccc5-4380-aa8e-90fb88bc0cc7` | مانتو مجلسی مشکی | DRAFT | 2,450,000 | S:2, M:4, L:2 (`PLT-BLK-S/M/L`) | مشکی / کرپ مویر / چهارفصل | https://commons.wikimedia.org/wiki/File:Zwarte_moir%C3%A9_damesmantel,_objectnr_68790(1).JPG | https://upload.wikimedia.org/wikipedia/commons/d/d8/Zwarte_moir%C3%A9_damesmantel%2C_objectnr_68790%281%29.JPG | Museum Rotterdam / CC BY-SA 3.0 | `black-formal.orig.jpg`, 2848x4288, `b9d7b85512a71630a5773a371f7af3d8729070558aa41b079f5dfa03d3891ea1` | 1196x1800, 106173 B, `ffe0d932b35f840bbc2059856e0dca3d7f1b3ce2a570bbd968954d94e26c4eb6` |
| 4 | `a1ad48b9-5467-4d55-a722-54bc84c483c4` | مانتو بلند چهارخانه | DRAFT | 2,290,000 | S:3, M:4, L:3 (`PLT-LNG-S/M/L`) | کرم / پشم / پاییز و زمستان | https://commons.wikimedia.org/wiki/File:Mantel,_lange_jas_van_beige_wol_met_donker-_en_lichtblauwe_ingeweven_ruiten,_objectnr_79293-1-2(1).JPG | https://upload.wikimedia.org/wikipedia/commons/b/b9/Mantel%2C_lange_jas_van_beige_wol_met_donker-_en_lichtblauwe_ingeweven_ruiten%2C_objectnr_79293-1-2%281%29.JPG | Anthony Charles Koupy / CC BY-SA 3.0 | `long-plaid.orig.jpg`, 1920x2891, `e429feb38ae157a984fe716c5074ff648f0e6fa67411aeef5357d4ab1482986a` | 1195x1800, 418254 B, `d4386ac54e9710a40db7bb9ec0aa80827cd58c48b4611364581ea7b91da1f8ec` |
| 5 | `20b8574a-acec-41f8-9948-e9a09f613fb7` | مانتو کوتاه سرمه‌ای | DRAFT | 1,950,000 | S:4, M:5, L:2 (`PLT-SHT-S/M/L`) | سرمه‌ای / پشم / پاییز و زمستان | https://commons.wikimedia.org/wiki/File:Donkerblauwe_damesmantel,_objectnr_68801-1-2(1).JPG | https://upload.wikimedia.org/wikipedia/commons/8/89/Donkerblauwe_damesmantel%2C_objectnr_68801-1-2%281%29.JPG | Museum Rotterdam / CC BY-SA 3.0 | `short-navy.orig.jpg`, 1920x2891, `ef4ea1686017f7fea8b6b83b4e54a49d545412dc5ab98ccfd9935030937992ec` | 1195x1800, 157148 B, `a5f94708b5fc91004296ec18363955f8c0aa1c0f2f27741865754613ad1c7369` |
| 6 | `002e5049-1b36-4e35-b1fb-ecbce03fa380` | مانتو تویید قهوه‌ای | DRAFT | 2,150,000 | S:3, M:6, L:4 (`PLT-TWD-S/M/L`) | قهوه‌ای / پشم (تویید) / پاییز و زمستان | https://commons.wikimedia.org/wiki/File:Bruine_tweedachtige_damesmantel,_objectnr_68770(1).JPG | https://upload.wikimedia.org/wikipedia/commons/f/f0/Bruine_tweedachtige_damesmantel%2C_objectnr_68770%281%29.JPG | Da Maestro / CC BY-SA 3.0 | `brown-tweed.orig.jpg`, 2848x4288, `ac98bbb95aaeaef0ad6fd5b8e6bbd0c5daf02398a2c146cba34428dd6524382d` | 1196x1800, 344483 B, `8872414786bfb67b4270e2a743c2d68a9cd048b4994d63745c7787493dd2058b` |

- **Stored media paths:** each stored JPEG is
  `commerce/.media-data/products/sha256/<first2>/<sha256>.jpg` (storagePath
  `products/sha256/7e/7e512a…`, `84/8494e0…`, `ff/ffe0d9…`, `d4/d4386a…`,
  `a5/a5f947…`, `88/887241…`); each has a generated WebP thumbnail in the same
  store. The store is gitignored; no image file is tracked or staged in git.
- **Existing product correction:** `7f84624a-bf7c-445c-80cb-24af597ff420`
  (slug `manto-notify-p6`) title changed from «مانتو کتان صف اطلاع‌رسانی» to
  «مانتو کتان». Its test description «مانتو کتان برای آزمون صف اطلاع‌رسانی.» was
  replaced with factual copy: «مانتو کتان.» plus جنس: کتان، رنگ: مشکی، سایز
  موجود: S، قیمت فعلی: ۱٬۸۵۰٬۰۰۰ تومان. Price (1,850,000), stock (S:25), SKU
  (`P6-BLK-S`), slug, category, existing image
  `3d4fd502-78ee-416a-b84d-75b4fc09bae6`, consumed Telegram draft revision 7
  and all ledger/jobs were not changed.
- **No social action:** zero new `social_drafts`, `social_post_outbox` rows or
  `social_publish_jobs` were created for the six new products; no Telegram or
  Instagram post was created or sent. The canary copy/revision 7 was not
  edited or reused.

### OLD_JOB_CLEANUP

- **Job ID:** `f80e8dd5-3845-4b8b-8089-8755c98e5bd4` (product
  `7f84624a-bf7c-445c-80cb-24af597ff420`, channel `TELEGRAM`).
- **Pre-cancellation verification (2026-12-22, before any write):**
  `status='PENDING'`, `channel='TELEGRAM'`, `attempts=0`,
  `delivery_mode IS NULL`, `scheduled_at='2026-12-23T09:00:00Z'`,
  `bundle_id='social-bundle|543d543ff79fdac0a9b79cef6e0269e4'`,
  `updated_at='2026-12-21T10:15:13.893Z'`. The fields matched exactly; the job
  was not dispatched.
- **Mechanism:** the existing guarded service `cancelSocialPublication` (the
  same operation behind the `/admin/social` cancel action), which updates only
  a `PENDING` row to `CANCELLED`. No direct SQL state change was used.
- **Cancellation timestamp:** `2026-12-22T15:02:34.028Z` (18:32 Tehran).
- **Post-cancellation state:** `status='CANCELLED'`, `attempts=0`,
  `delivery_mode IS NULL`, same `scheduled_at` and `bundle_id`; `updated_at`
  moved to the cancellation time. Cancelled exactly once; a repeat cancel is
  refused as `NOT_CANCELLABLE` by the service.
- **Ledger/message check:** `local/volumes/social-publish/events.json` mentions
  this job 0 times before and 0 times after; `social_post_outbox` has 0 rows;
  no published Telegram record and no new Telegram `message_id` exist for it.
- **Canary/historical preservation:** the three canary jobs
  `8490c8c0-ff11-4241-96fd-5a60000ddfe1`, `38586e39-0d86-4d94-985c-1421797d9215`,
  `06687386-283c-4ffb-b066-b4e654b93185` remain `COMPLETED` with
  `delivery_mode='live'`, `attempts=0`, Telegram message_ids 8, 9, 10; ledger
  mentions unchanged. Historical jobs `6314f9e2…`, `d83c05f7…`,
  `908653d8…` remain unchanged.
- **Verification state after task:** local server `127.0.0.1:13002` `/healthz`
  returned 200; both live flags `false`; tokenless dispatch returned 503
  `SOCIAL_DISPATCH_NOT_CONFIGURED`; no scheduler process running. Checks:
  `git diff --check`, `npm run test:build`, focused product/media/social tests
  (46 tests, 0 failures), `npm run typecheck`, `npm run lint` all passed.


## D-202 — Owner-authorized seven-product Telegram publishing batch (2026-12-22)

**Status:** COMPLETED and verified on the local harness `127.0.0.1:55431`
(`commerce_smoke`) with the commerce app on `127.0.0.1:13002`. Owner authorization
covered **exactly seven real Telegram posts to the confirmed channel**, one per
product, spaced exactly two minutes apart; Instagram remained disabled; the batch
was to stop on the first failure. No deployment, push, production migration,
scheduler daemon or additional post was authorized.

### Authorization and preparation

- The 6 DRAFT pilot products were published through the normal application
  product-update flow before creating their social drafts; the existing product
  `7f84624a-bf7c-445c-80cb-24af597ff420` («مانتو کتان») was already PUBLISHED.
- All 7 products are now PUBLISHED and readable through the storefront; no pilot
  price, stock, variant or image was changed.
- For «مانتو کتان» the existing Telegram draft was advanced to **revision 9**
  (canary revision 7 was not reused). Each pilot received a new Telegram draft at
  revision 2.
- Each draft was saved with the exact final copy below, its single primary image,
  staged at the assigned slot, and approved at that exact revision before any
  scheduling.
- **T0:** `2026-12-22T15:38:00Z` (first scheduling call at
  `15:38:00.662Z`). A validation retry delayed creation of jobs 2–7 to
  `15:39:28Z`; the seven slots were not shifted and remained exactly two
  minutes apart.
- **Factual copy correction:** product 1's primary image visibly shows a blue
  illustrated garment, while the catalog variant/description data says مشکی.
  Because the image, variants, stock and price had to remain unchanged, the post
  copy uses the visible colour **آبی**; the product title remained «مانتو کتان».
  Product 3's verified fabric field is «نخ (پنبه)», so the post's fabric bullet
  uses that verified value rather than claiming کتان.

### Published jobs

| # | Slot (Tehran, UTC+03:30) | Product | Revision | Job ID | Completed (UTC) | delivery_mode | Telegram message_id | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-22 19:10 Tehran | مانتو کتان (`7f84624a-bf7c-445c-80cb-24af597ff420`) | 9 | `955c8849-68f3-4e3a-95c9-125debac8015` | 2026-12-22T15:41:01.863Z | `live` | 11 | COMPLETED |
| 2 | 2026-12-22 19:12 Tehran | مانتو تابستانی نخی (`2f6e1cf2-ef6e-4230-a4d4-65916d67c453`) | 2 | `adb27943-2173-475e-8ec7-993dc0a24b3c` | 2026-12-22T15:42:15.159Z | `live` | 12 | COMPLETED |
| 3 | 2026-12-22 19:14 Tehran | مانتو کمر بسته کتان (`244a3313-405d-4ec5-909e-fdc15eb01266`) | 2 | `a8ca2084-2fb6-43f6-87bc-1bb0028484b8` | 2026-12-22T15:44:06.219Z | `live` | 13 | COMPLETED |
| 4 | 2026-12-22 19:16 Tehran | مانتو مجلسی مشکی (`df391018-ccc5-4380-aa8e-90fb88bc0cc7`) | 2 | `9d1096f0-b990-4368-a331-612076ae8111` | 2026-12-22T15:46:05.227Z | `live` | 14 | COMPLETED |
| 5 | 2026-12-22 19:18 Tehran | مانتو بلند چهارخانه (`a1ad48b9-5467-4d55-a722-54bc84c483c4`) | 2 | `9fd082f5-0492-4c03-9fd8-dfad9e07f6d6` | 2026-12-22T15:48:05.972Z | `live` | 15 | COMPLETED |
| 6 | 2026-12-22 19:20 Tehran | مانتو کوتاه سرمه‌ای (`20b8574a-acec-41f8-9948-e9a09f613fb7`) | 2 | `e3231f3c-c790-47a4-a898-30a9cbe608e3` | 2026-12-22T15:50:07.324Z | `live` | 16 | COMPLETED |
| 7 | 2026-12-22 19:22 Tehran | مانتو تویید قهوه‌ای (`002e5049-1b36-4e35-b1fb-ecbce03fa380`) | 2 | `90ed107e-600e-4b0b-b63e-9750fec3e94e` | 2026-12-22T15:52:05.717Z | `live` | 17 | COMPLETED |

T0 `2026-12-22T15:38:00Z` = 19:08 Tehran; slots are 19:10 through 19:22
Tehran. Every runner pass reported `claimed=1 completed=1`, exit 0; every job is
`COMPLETED`, `delivery_mode='live'`, `attempts=0`, `last_error` null; every
ledger transition is `TELEGRAM_PUBLISH` / `PUBLISHED`; the admin label is
«منتشر شد». Message IDs are **11–17** — exactly seven new Telegram posts, no
eighth post. Total social jobs are 14; no `PENDING`/`RUNNING` jobs remain;
`social_post_outbox` count is 0; no new Instagram job or message exists.

### Final copy used

### Post 1 — مانتو کتان

```text
👗 مانتو کتان

مانتو کتان آبی با یقهٔ گرد، دکمه‌های جلو و قد بلند.

✨ مشخصات:
• جنس: کتان
• رنگ: آبی
• سایزهای موجود: S
• مدل: یقهٔ گرد، دکمه‌های جلو

💰 قیمت: ۱٬۸۵۰٬۰۰۰ تومان

🛍️ برای سفارش و اطلاعات بیشتر، به دایرکت پیام بدهید.
```

- Photo attribution: none recorded; photo-source line omitted.
- Draft: `22651cc8-05a8-4e7c-9f41-e545bc108114` · revision 9 · bundle `social-bundle|67f82a85a66783ef68488e0b2aa0b0b9`
- Correction: Primary image is blue; post copy colour corrected from catalog data (مشکی) to visible آبی; variants/stock/image unchanged.

### Post 2 — مانتو تابستانی نخی

```text
👗 مانتو تابستانی نخی

مانتو تابستانی کرم‌رنگ با یقه و برگردان، دو ردیف دکمه و بافت طرح‌دار.

✨ مشخصات:
• جنس: نخ (پنبه)
• رنگ: کرم
• سایزهای موجود: S، M، L
• مدل: یقه و برگردان، دو ردیف دکمه

💰 قیمت: ۱٬۶۸۰٬۰۰۰ تومان

🛍️ برای سفارش و اطلاعات بیشتر، به دایرکت پیام بدهید.

📷 منبع عکس: Cargelli / CC BY-SA 3.0 — Wikimedia Commons
```

- Photo attribution: Cargelli / CC BY-SA 3.0 — Wikimedia Commons
- Draft: `9b17fe49-5bb9-4a6f-8bde-0a947433fe91` · revision 2 · bundle `social-bundle|93f9af9783ed90fdc56e321ec4221395`
- Correction: none.

### Post 3 — مانتو کمر بسته کتان

```text
👗 مانتو کمر بسته کتان

مانتو کرم‌رنگ با بافت طرح‌دار، یقه، دو جیب سینه، دکمه‌های جلو و کمربند پارچه‌ای.

✨ مشخصات:
• جنس: نخ (پنبه)
• رنگ: کرم
• سایزهای موجود: S، M، L
• مدل: کمربند پارچه‌ای، دو جیب سینه

💰 قیمت: ۱٬۸۹۰٬۰۰۰ تومان

🛍️ برای سفارش و اطلاعات بیشتر، به دایرکت پیام بدهید.

📷 منبع عکس: Brandt & Salling / CC BY-SA 3.0 — Wikimedia Commons
```

- Photo attribution: Brandt & Salling / CC BY-SA 3.0 — Wikimedia Commons
- Draft: `6e503271-24fc-4039-900f-0c9f1aa38be2` · revision 2 · bundle `social-bundle|cf775e1f311b3aa8c0258c53dbc55b41`
- Correction: none.

### Post 4 — مانتو مجلسی مشکی

```text
👗 مانتو مجلسی مشکی

مانتو مجلسی مشکی با پارچهٔ مویر براق، یقه و برگردان و آستین بلند.

✨ مشخصات:
• جنس: کرپ مویر
• رنگ: مشکی
• سایزهای موجود: S، M، L
• مدل: یقه و برگردان، آستین بلند

💰 قیمت: ۲٬۴۵۰٬۰۰۰ تومان

🛍️ برای سفارش و اطلاعات بیشتر، به دایرکت پیام بدهید.

📷 منبع عکس: Museum Rotterdam / CC BY-SA 3.0 — Wikimedia Commons
```

- Photo attribution: Museum Rotterdam / CC BY-SA 3.0 — Wikimedia Commons
- Draft: `c4809a34-ccec-4ce5-9043-b7e71b205e00` · revision 2 · bundle `social-bundle|292f53f728d70363ae80dc80a7903862`
- Correction: none.

### Post 5 — مانتو بلند چهارخانه

```text
👗 مانتو بلند چهارخانه

مانتو بلند کرم‌رنگ با طرح چهارخانهٔ آبی، یقه، جیب‌های لبه‌دار و کمربند هم‌رنگ.

✨ مشخصات:
• جنس: پشم
• رنگ: کرم و آبی
• سایزهای موجود: S، M، L
• مدل: چهارخانه، کمربند هم‌رنگ

💰 قیمت: ۲٬۲۹۰٬۰۰۰ تومان

🛍️ برای سفارش و اطلاعات بیشتر، به دایرکت پیام بدهید.

📷 منبع عکس: Anthony Charles Koupy / CC BY-SA 3.0 — Wikimedia Commons
```

- Photo attribution: Anthony Charles Koupy / CC BY-SA 3.0 — Wikimedia Commons
- Draft: `af55f7a8-1ecd-404f-927f-ba0c3f5e9e48` · revision 2 · bundle `social-bundle|b70e62bec7f5ddca5bcd9e2347bf60e5`
- Correction: none.

### Post 6 — مانتو کوتاه سرمه‌ای

```text
👗 مانتو کوتاه سرمه‌ای

مانتو کوتاه سرمه‌ای با یقهٔ سفید، مچ‌های سفید و دکمه‌های جلو.

✨ مشخصات:
• جنس: پشم
• رنگ: سرمه‌ای
• سایزهای موجود: S، M، L
• مدل: یقه و مچ سفید، دکمه‌های جلو

💰 قیمت: ۱٬۹۵۰٬۰۰۰ تومان

🛍️ برای سفارش و اطلاعات بیشتر، به دایرکت پیام بدهید.

📷 منبع عکس: Museum Rotterdam / CC BY-SA 3.0 — Wikimedia Commons
```

- Photo attribution: Museum Rotterdam / CC BY-SA 3.0 — Wikimedia Commons
- Draft: `a8c582d2-3c52-48b9-b668-75db928ec6bc` · revision 2 · bundle `social-bundle|7c8d495089180e7fb2a61a5e6758e89e`
- Correction: none.

### Post 7 — مانتو تویید قهوه‌ای

```text
👗 مانتو تویید قهوه‌ای

مانتو تویید قهوه‌ای با بافت ریز، یقه و برگردان و دکمه‌های جلو.

✨ مشخصات:
• جنس: پشم (تویید)
• رنگ: قهوه‌ای
• سایزهای موجود: S، M، L
• مدل: تویید، یقه و برگردان

💰 قیمت: ۲٬۱۵۰٬۰۰۰ تومان

🛍️ برای سفارش و اطلاعات بیشتر، به دایرکت پیام بدهید.

📷 منبع عکس: Da Maestro / CC BY-SA 3.0 — Wikimedia Commons
```

- Photo attribution: Da Maestro / CC BY-SA 3.0 — Wikimedia Commons
- Draft: `da9bd47e-b376-4028-af11-985756f4f050` · revision 2 · bundle `social-bundle|a261efb963fb79a96cd45f8b9732bf9c`
- Correction: none.

### Photo attributions

- Post 1 (مانتو کتان): no recorded attribution; omitted from the post.
- Post 2 (مانتو تابستانی نخی): Cargelli / CC BY-SA 3.0 — Wikimedia Commons
- Post 3 (مانتو کمر بسته کتان): Brandt & Salling / CC BY-SA 3.0 — Wikimedia Commons
- Post 4 (مانتو مجلسی مشکی): Museum Rotterdam / CC BY-SA 3.0 — Wikimedia Commons
- Post 5 (مانتو بلند چهارخانه): Anthony Charles Koupy / CC BY-SA 3.0 — Wikimedia Commons
- Post 6 (مانتو کوتاه سرمه‌ای): Museum Rotterdam / CC BY-SA 3.0 — Wikimedia Commons
- Post 7 (مانتو تویید قهوه‌ای): Da Maestro / CC BY-SA 3.0 — Wikimedia Commons

All six pilot images are Wikimedia Commons photographs under CC BY-SA 3.0; the
existing product image has no recorded source attribution, so no attribution was
invented. Attribution was included at the end of each pilot post.

### Kill-switch and preservation verification

- Temporary live server stopped; normal server restarted from `.env` on
  `127.0.0.1:13002`. `/healthz` = 200; `/admin/social` shows the mock banner
  (`data-delivery-banner="mock"`, «ارسال آزمایشی»).
- `TELEGRAM_LIVE_ENABLED=false`, `INSTAGRAM_LIVE_ENABLED=false`,
  `PAYMENT_MODE=mock`, `SMS_LIVE_ENABLED=false`, `AI_LIVE_ENABLED=false`;
  `SOCIAL_JOBS_DISPATCH_TOKEN` unset and its temp file deleted; tokenless
  dispatch returns 503 `SOCIAL_DISPATCH_NOT_CONFIGURED` and claims nothing.
- No scheduler process remains. Harness-only DB target (`127.0.0.1:55431`);
  `55433` never used.
- Preserved job `f80e8dd5-3845-4b8b-8089-8755c98e5bd4` remains `CANCELLED`,
  `attempts=0`, `delivery_mode=null`, untouched. The previous canary jobs
  remain `COMPLETED`/`live` with Telegram message IDs 8, 9, 10.



## D-203 — Website and Telegram order buttons on social product posts (2026-12-22)

**Status:** implemented and verified locally. No real Telegram post was sent, no
canary was started, no scheduler was started, and nothing was deployed. Both
live flags remained `false` (`TELEGRAM_LIVE_ENABLED=false`,
`INSTAGRAM_LIVE_ENABLED=false`), the preserved mock server stayed on
`127.0.0.1:13002`, and the only database target used was the harness
`127.0.0.1:55431/commerce_smoke`.

### Decision

Every live Telegram product post carries up to two real Telegram
`reply_markup.inline_keyboard` URL buttons below the photo/caption; they are
never caption text URLs:

| Position | Label | Destination |
| --- | --- | --- |
| 1 (website) | `🛍️ خرید از سایت` | `${PUBLIC_SITE_URL}/products/${encodeURIComponent(slug)}` |
| 2 (Telegram order) | `💬 سفارش در تلگرام` | `https://t.me/<TELEGRAM_ADMIN_USERNAME>` |

- **Configuration is environment-only; nothing is hard-coded.**
  - `PUBLIC_SITE_URL` must be an HTTPS public domain. Trailing slashes are
    normalized, a path prefix is preserved, and the product route is
    `/products/<encoded slug>` (never the homepage). `localhost`, `*.localhost`,
    `*.local`, `*.internal`, loopback/private IPv4/IPv6 literals and userinfo,
    query or hash are refused. Missing/invalid omits only the website button
    with a Persian warning; the post still succeeds.
  - `TELEGRAM_ADMIN_USERNAME` may carry a leading `@`, which is stripped and
    normalized. A conservative Telegram username rule is enforced (letters,
    digits, underscore; 5–32 characters; starts with a letter). Missing/invalid
    omits only the Telegram order button with a Persian warning; the post still
    succeeds.
  - `SOCIAL_STORE_BASE_URL` is kept only as the legacy fallback when
    `PUBLIC_SITE_URL` is empty, and is validated by the SAME public-HTTPS rule,
    so a legacy `localhost` value can never become a button. A non-empty
    `PUBLIC_SITE_URL` always wins, even when it is invalid.
- **One row, deterministic order.** Website first, Telegram order second when
  both are valid; only the configured button when one is valid; no
  `inline_keyboard` key at all when neither is valid.
- **No caption URL duplication.** The caption keeps the merchant's exact text;
  the buttons exist only in `reply_markup`.
- **Staged snapshot/payload carries the buttons.** The TypeScript stage request
  sends the explicit `channels.telegram.inline_keyboard` plus top-level
  `purchase_url` and `telegram_admin_url` (only when valid). Python
  `social_publish_local.build_payload` stores the explicit keyboard in the
  bundle payload/snapshot, pins every button URL to the configured
  `{purchase_url, telegram_admin_url}` set, and validates it against the
  canonical Telegram contract (`validate_inline_keyboard`). No bundle schema
  change was needed: `inline_keyboard` already existed in
  `social_bundle_proposal.v1`.
- **Mock and live paths both carry the buttons.** `MockTelegramAdapter` records
  `reply_markup.inline_keyboard` in its call payload; the live photo/text refs
  forward `inline_keyboard`, and `LiveTelegramAdapter` sends it as multipart
  JSON `reply_markup`. The multi-photo album path retains its existing
  follow-up CTA message because `sendMediaGroup` takes no keyboard.
- **Buttons are part of the bundle identity.** `bundle_key_for` already includes
  the keyboard. Changing `PUBLIC_SITE_URL` or `TELEGRAM_ADMIN_USERNAME` after a
  draft was staged produces a different bundle id and therefore requires a new
  stage + approve + schedule; the existing approval alone is refused with
  `CONFLICT`. The admin preview and workspace state this restaging rule.
- **Historical bundles and jobs stay valid and unchanged.** Bundles without
  `inline_keyboard` remain schema-valid; `snapshot_view` normalizes an absent
  keyboard to `[]`. Jobs with message IDs 8–17 and the preserved cancelled job
  were not touched, dispatched, or edited. A post with no configured buttons
  still stages and dispatches without a button.
- **Instagram is unchanged and remains disabled.** The Instagram caption,
  payload, and queue are untouched; only Telegram buttons are added.
- **Admin UI preview.** The Telegram draft page renders the server-computed
  buttons with exact labels and URLs, configuration warnings, the mock/live
  delivery distinction, and the restaging requirement. The workspace page shows
  the same configuration warnings. Instagram drafts render no Telegram preview.
- **Tests cover the rules.** `social-publish-buttons.test.ts` covers URL
  normalization, public-domain refusal, slug encoding, username normalization,
  button order/omission, and legacy fallback; `social-publish-inputs.test.ts`
  covers the exact product URL and fallback; `social-publish.test.ts` covers the
  stage request; `social-drafts.test.ts` covers both buttons, no-config
  omission, and the changed-config `CONFLICT`; the admin component tests cover
  the preview/warnings/mock/live distinction; Python `test_d196_telegram_format.py`
  and `test_social_publish_local.py` cover both-button construction, pinned
  explicit keyboards, changed `bundle_key`, historical button-less snapshots,
  mock `reply_markup`, and live multipart `reply_markup`.

### Verification

- `commerce`: `npm run test:build` OK; focused D-203/social tests 89/89 OK;
  full `npm test` 1218/1218 OK; `npm run typecheck` OK; `npm run lint` OK.
- `local`: `python3 -m unittest` for `test_social_publish_local`,
  `test_d196_telegram_format`, `test_phase5_telegram_keyboard`,
  `test_phase10_telegram`, `test_d196_instagram_live`,
  `test_phase5_social_bundler` — 220 tests OK, 2 skipped. Focused
  `test_social_publish_local` + `test_d196_telegram_format` — 49/49 OK.
- Local harness, normal server (no `PUBLIC_SITE_URL` / no
  `TELEGRAM_ADMIN_USERNAME`): `/healthz` 200; `/admin/social` and the existing
  Telegram draft `22651cc8-05a8-4e7c-9f41-e545bc108114` return 200 with the
  mock banner, both missing-config warnings, the empty-buttons state, the
  restage note, and `data-telegram-buttons-delivery="mock"`. The Instagram
  draft `fc2447d1-db19-4348-95f8-5a2da15c705b` renders no Telegram preview.
- Temporary test-only server with
  `PUBLIC_SITE_URL=https://shop.example.com` and
  `TELEGRAM_ADMIN_USERNAME=@shop_admin` (both live flags false, no tokens, no
  dispatch): the same Telegram draft shows both buttons in order with exact
  URLs `https://shop.example.com/products/manto-notify-p6` and
  `https://t.me/shop_admin`, labels `🛍️ خرید از سایت` and
  `💬 سفارش در تلگرام`, no warnings, mock delivery mode, and the restage note.
  The workspace showed no configuration warnings. No dispatch or send was
  invoked.
- Temporary test-only invalid config
  (`PUBLIC_SITE_URL=https://localhost:3000`, `TELEGRAM_ADMIN_USERNAME=-bad`):
  both `/admin/social` and the Telegram draft showed the invalid-config
  warnings, no buttons and no localhost/t.me URLs.
- Restored normal mock server: `/healthz` 200; mock banner; both warnings and
  empty buttons returned; tokenless
  `POST /api/internal/social-jobs/dispatch` returned 503
  `SOCIAL_DISPATCH_NOT_CONFIGURED` and claimed nothing.
- Read-only DB check on `127.0.0.1:55431/commerce_smoke`: 14 social jobs
  total, 0 active (`PENDING`/`RUNNING`), unchanged status/mode counts; draft
  revision/staged/approved values for the existing Telegram and Instagram
  drafts unchanged (Telegram revision 9, Instagram revision 2). No scheduler
  process was started.

### Owner gate before any canary

No canary post has been approved or sent. Before the first real Telegram post
with buttons, the owner must confirm: the real `PUBLIC_SITE_URL` (HTTPS public
storefront domain), the real `TELEGRAM_ADMIN_USERNAME`, the exact test product,
and the exact scheduled time. Set those values in the live-session environment
(not by editing historical bundles), re-stage and re-approve if the draft was
already staged, and follow the one-post manual runbook. Stop on the first
failure; do not send a second post without new owner approval.



## D-204 — Visual Telegram buttons canary (3 posts, test-only placeholders) (2026-12-22)

**Status:** COMPLETED and verified with exactly 3 live Telegram test posts.
No fourth post was sent, no deploy was run, and Instagram stayed disabled.
The owner must perform the final visual check on the 3 newest Telegram posts
(message IDs 18, 19, 20) to confirm the buttons render and are clickable in
the Telegram client.

### Test-only placeholder configuration (NOT production)

Real production values are not configured yet. For this visual canary only,
the live server window temporarily used these placeholders in its process
environment (never written to `commerce/.env`, any tracked config, or any
commit):

- `PUBLIC_SITE_URL=https://example.com`
- `TELEGRAM_ADMIN_USERNAME=@shoplifske`

`example.com` is a reserved placeholder domain and does not open the real shop.
`@shoplifske` is the known Telegram channel identity, not necessarily the admin
PV. These are test-only placeholders, not production configuration. They were
absent from the normal server after the kill-switch.

### Window and scheduled slots

- T0: `2026-12-22T16:45:00.000Z` (20:15 Tehran). The scheduling script's timer
  recorded `schedulingStartedAt = 2026-12-22T16:44:59.977Z` (23 ms before the
  planned instant due to timer resolution).
- Slot 1: `2026-12-22T16:47:00.000Z` (20:17 Tehran)
- Slot 2: `2026-12-22T16:49:00.000Z` (20:19 Tehran)
- Slot 3: `2026-12-22T16:51:00.000Z` (20:21 Tehran)

### Posts and evidence

Each product got a NEW Telegram draft revision (existing draft advanced:
9→10, 2→3, 2→3; no consumed revision was reused). The approved product copy
from D-202 was reused with the line «تست دکمه‌های خرید» inserted immediately
after the title. The existing primary image was used. All 3 jobs were
scheduled as `PENDING`, `attempts=0`, `delivery_mode=null`, then sent through
the normal draft → stage → approve → schedule → one-shot runner → dispatch →
worker → live adapter flow.

| # | Product | Draft ID / rev | Job ID | Bundle ID | Slot UTC / Tehran | Completed UTC | Telegram message_id | Status | Buttons verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | مانتو کتان (`7f84624a-bf7c-445c-80cb-24af597ff420`) | `22651cc8-05a8-4e7c-9f41-e545bc108114` / 10 | `d01a6442-a0bd-447a-846c-81ce00ecc987` | `social-bundle\|8783d810769c90d07deac940d80e6eea` | 16:47Z / 20:17 | 16:47:03.975Z | **18** | COMPLETED / live / attempts 0 | Yes — both exact buttons in staged snapshot and ledger payload |
| 2 | مانتو کمر بسته کتان (`244a3313-405d-4ec5-909e-fdc15eb01266`) | `6e503271-24fc-4039-900f-0c9f1aa38be2` / 3 | `2bafe535-b2ff-4827-93d8-26f00d6807d7` | `social-bundle\|695b1f0c448f25ce39d63ba98bd37260` | 16:49Z / 20:19 | 16:49:04.539Z | **19** | COMPLETED / live / attempts 0 | Yes — both exact buttons in staged snapshot and ledger payload |
| 3 | مانتو مجلسی مشکی (`df391018-ccc5-4380-aa8e-90fb88bc0cc7`) | `c4809a34-ccec-4ce5-9043-b7e71b205e00` / 3 | `0644eecc-7f54-4f82-8dc9-fddd9be28961` | `social-bundle\|0903b7ee6e0aee683112f48f8132c89f` | 16:51Z / 20:21 | 16:51:03.465Z | **20** | COMPLETED / live / attempts 0 | Yes — both exact buttons in staged snapshot and ledger payload |

Every one-shot runner pass reported `claimed=1 completed=1`; every new job
ended `COMPLETED`, `delivery_mode='live'`, `attempts=0`, `last_error=null`.
The ledger `PUBLISHED` transition for each publish key carried message IDs
18, 19, 20, and each link/publish payload carried the same exact
`inline_keyboard` below. Telegram was not called directly with curl/Python;
the only send path was the normal local scheduler runner and dispatcher. No
Telegram `getMessage`/menu-read call was made; the owner's visual check is the
final client-side confirmation.

Actual button URLs used (all TEST-ONLY placeholders):

| # | Button 1 label / URL | Button 2 label / URL |
| --- | --- | --- |
| 1 | `🛍️ خرید از سایت` → `https://example.com/products/manto-notify-p6` | `💬 سفارش در تلگرام` → `https://t.me/shoplifske` |
| 2 | `🛍️ خرید از سایت` → `https://example.com/products/pilot-manto-kamar-baste-katan` | `💬 سفارش در تلگرام` → `https://t.me/shoplifske` |
| 3 | `🛍️ خرید از سایت` → `https://example.com/products/pilot-manto-majlesi-meshki` | `💬 سفارش در تلگرام` → `https://t.me/shoplifske` |

Pre-send preview verification (temporary mock server with the placeholders and
`TELEGRAM_LIVE_ENABLED=false`): the workspace showed the mock banner and no
config warnings; each of the three Telegram draft pages showed both buttons
with the exact URLs, the marker copy, the restage note, and no warnings. The
staged proposal snapshots and in-memory staged `snapshot.telegram.inline_keyboard`
also matched exactly.

### Live window and kill-switch

- Live window: `TELEGRAM_LIVE_ENABLED=true`, `INSTAGRAM_LIVE_ENABLED=false`,
  `PUBLIC_SITE_URL=https://example.com`, `TELEGRAM_ADMIN_USERNAME=@shoplifske`,
  throwaway `SOCIAL_JOBS_DISPATCH_TOKEN` from a mode-600 temp file outside the
  repo (`/tmp/social_dispatch_token.txt`). The temp file was deleted after the
  window. `/healthz` returned 200; the live banner was Telegram-only; the
  button preview was visible; unauthenticated dispatch returned 401 and claimed
  nothing.
- Kill-switch: live server stopped; normal server restarted from `.env` on
  `127.0.0.1:13002` (no placeholders/token in `.env`); token file deleted;
  `/healthz` 200; mock banner restored; both live flags in `.env` are `false`;
  `PUBLIC_SITE_URL` and `TELEGRAM_ADMIN_USERNAME` are absent from `.env`;
  tokenless dispatch returned 503 `SOCIAL_DISPATCH_NOT_CONFIGURED` and claimed
  nothing; no persistent scheduler was started; DB target stayed
  `127.0.0.1:55431/commerce_smoke` only.
- Final DB state: 17 social jobs total (14 historical + exactly 3 new), 0
  active; the 3 new jobs are `COMPLETED`/`live`/attempts 0 with message IDs
  18, 19, 20; preserved Dec 23 job digest matches the pre-canary digest;
  Instagram stayed disabled (the one historical Instagram job
  `908653d8-1cfc-42ea-bf2e-3482be655048`, COMPLETED/mock, was untouched; no
  new Instagram job). Historical jobs/messages 8–17 were not touched. No
  fourth post was sent.
- Drafts after the canary: Telegram revisions 10, 3, 3 (all staged/approved);
  the existing Instagram draft revision 2 was untouched.

### Checks

- `git diff --check` clean; `npm run test:build` OK; focused social tests
  89/89 OK; `npm run typecheck` OK; `npm run lint` OK; full `npm test`
  1218/1218 OK.
- Python focused/relevant suites: 220 tests OK, 2 skipped; focused D-196 /
  social publish local 49/49 OK.

### Next production gate

Replace the two test-only placeholders with the real `PUBLIC_SITE_URL` (once
the storefront is publicly deployed) and the real admin Telegram username,
re-stage/re-approve affected drafts (the buttons are part of the bundle key),
then run a new owner-approved real-button canary. Do not reuse these
placeholder values as production configuration.

---

## D-205 — Seller panel plan: a separate, mobile-first `/seller/**` web app (2026-12-23)

**Status:** APPROVED by the owner — plan recorded; Phases 0–7 are PLANNED and
NOT started. Documentation only: no code, migration, schema change, deploy or
provider credential in this record.

**Decision.** Adopt `docs/roadmap/SELLER_PANEL_PLAN.md` as the plan for a
multi-seller panel inside the same `commerce` project, the same database and
the same deployment. The seller panel is a completely separate route set
`/seller/**` with its own layout, its own login, its own session cookie and
its own access guard, sharing only the backend and database with the existing
admin panel (`/admin/**`), which stays the owner's panel. The public
storefront stays one storefront (the owner's brand); sellers supply products
into it.

**Owner-confirmed requirements (2026-12-23):**

- **Route set:** new, completely separate `/seller/**` route group (e.g.
  `(seller)`) with its own layout, separate from `/admin/**` in code and UI.
  Same repo, same database, same deployment; shared backend/DB only.
- **Login and identity:** `/seller/login` with mobile number + SMS OTP;
  Phase 1 may start with a password if OTP needs a provider (to be reported
  if so). Separate seller session/cookie (a different name from the admin
  cookie) and separate expiry. An admin session must NOT grant access to
  `/seller/**`; a seller session must NEVER access `/admin/**`. The seller
  panel contains no admin links, names or branding.
- **Who logs in — multiple sellers:** each shop owner gets a seller account,
  created/approved by the owner (`SUPER_ADMIN`) in `/admin/sellers`; no open
  self-signup in Phase 1. One seller account = one shop (staff sub-accounts
  later). Every product, order and payout belongs to exactly one seller via
  `seller_id`; products with `seller_id = NULL` are the store's own products
  and the current 7 PUBLISHED products stay untouched.
- **Sections (mobile-first, ~360px):** `/seller/login`,
  `/seller/onboarding`, `/seller` (dashboard), `/seller/products` (+ new /
  edit), `/seller/orders`, `/seller/social`, `/seller/finance`,
  `/seller/notifications`, `/seller/settings`. Bottom navigation
  (داشبورد | محصولات | سفارش‌ها | مالی | بیشتر), touch targets ≥48px,
  single-column forms, full-width primary buttons, tables as card lists,
  floating «+ محصول جدید» button on mobile.
- **Social publishing reuses the existing approval path:** sellers create
  publishing REQUESTS only; they enter the existing `/admin/social` approval
  queue (the D-197/D-203 path). The seller panel must never send to
  Telegram/Instagram directly and builds no parallel publishing code.
- **Role model:** `SUPER_ADMIN` (owner), `SELLER` (own products/orders/
  finance only), later `SUPPORT`. A seller never publishes directly: every
  product follows `Draft → Pending Approval → Published (with admin
  approval)`.
- **Planned database changes (Phase 0, NOT applied by this record):**
  `sellers`, `products.seller_id` (nullable at first), `order_items.seller_id`,
  `seller_payouts` and `product_approvals`; `orders` has no structural
  change. Current admin users are untouched; a `SELLER` role is added to the
  roles table; default commission per seller is configurable in the admin.
- **New admin pages planned:** `/admin/sellers`, `/admin/approvals`,
  `/admin/payouts`; `/admin/social` is reused as-is (no separate page).
- **PWA (Phase 6):** `manifest.webmanifest`, minimal service worker,
  "Install App" guidance; no native app until at least 10 active sellers
  with recurring sales.
- **Security rules:** every seller query filtered by `seller_id = me`, an
  automated cross-seller leak test, sensitive seller actions recorded in
  `product_approvals` and owner-approved, suspension hides products and
  blocks login, and publishing only through the existing `/admin/social`
  path.

**Phases 0–7 (planned, NOT started).** Each phase is independent and
releasable; the phase checklists and per-phase test checklist are recorded in
`TODO.md` and the plan document:

0. Role infrastructure — `sellers` table + `seller_id` columns + `SELLER`
   role; seller login; cross-seller penetration test.
1. Dashboard + profile — `/seller`, `/seller/onboarding`, `/seller/settings`.
2. Products with admin approval — seller product CRUD + phone photo upload;
   `/admin/approvals` queue; Draft → owner approval → published.
3. Seller orders — own items only; own-item status changes; new-order SMS.
4. Social publishing from the seller panel — `/seller/social` requests into
   the existing `/admin/social` approval queue.
5. Finance and settlement — `/seller/finance`, `/admin/payouts`, automatic
   commission calculation.
6. PWA and notifications — installable panel, Web Push, mobile optimization.
7. Monthly subscription (after 10 active sellers) — plans (Basic / Pro /
   Pro + AI), feature limits, subscription payment via payment gateway.

**Parallel prerequisite (already known):** the real public domain plus the
real `PUBLIC_SITE_URL` and `TELEGRAM_ADMIN_USERNAME`, so Telegram buttons
become real — to be done at deployment; unrelated to the panel phases.

**Boundaries unchanged.** Documentation only: no code, migration, schema
change, deploy or provider credential (D-045/D-139). Both live flags stay
false (`TELEGRAM_LIVE_ENABLED=false`, `INSTAGRAM_LIVE_ENABLED=false`), no
scheduler, no social post. Social publishing lives only in `/admin/social`
(D-197/D-203) and the seller panel reuses that approval path. No new track is
otherwise opened; the existing unverified items remain owner-gated.

**Source:** owner instruction 2026-12-23 (confirmed answers and the attached
seller-panel plan, saved at `docs/roadmap/SELLER_PANEL_PLAN.md`).

---

## D-205 Phase 0 amendment — seller identity, schema and isolation implemented (2026-12-23)

**Status:** Phase 0 IMPLEMENTED and verified locally. The plan's Phases 1–7 are
NOT started. Documentation + code only; no deploy, no credential, no live
provider call, both live flags remain false, no social post, no scheduler.

**Migration `0021_seller_panel_phase0.sql`** (generated with `drizzle-kit
generate --name seller_panel_phase0`; `drizzle-kit check` clean. `drizzle-kit
migrate` supports NO dry-run flag, so the generated SQL was reviewed as the
plan before applying): 5 enums (`user_role` = SELLER; `seller_status` =
PENDING/ACTIVE/SUSPENDED; `seller_payout_status` = REQUESTED/APPROVED/PAID;
`product_approval_action` = CREATE/EDIT_PRICE/EDIT_STOCK;
`product_approval_status` = PENDING/APPROVED/REJECTED); 4 tables (`users`,
`sellers`, `seller_payouts`, `product_approvals`); nullable `products.seller_id`
and `order_items.seller_id` (FK → `sellers`, ON DELETE SET NULL, both
indexed); unique `users.phone`, `sellers.user_id` and `sellers.slug`; checks
for commission 0..100, positive payout and approval/reviewer consistency.
Applied to the local disposable harness ONLY (`127.0.0.1:55431/commerce_smoke`;
the demo DB 55433 was not touched). The existing 7 PUBLISHED products kept
`seller_id = NULL` at migration time.

**Seller identity:** `/seller/**` is its own route group
(`commerce/src/app/(seller)/layout.tsx`) with its own mobile-first layout (a
single column, no sidebar, bottom-safe main, and no admin link, name or
branding). It has its own login `/seller/login` (Phase 0: mobile + password;
OTP stays Phase 2), its own cookie `commerce_seller_session` (admin:
`commerce_admin_session`), its own expiry (7 days; admin 8 hours) and its own
secret `SELLER_SESSION_SECRET` (≥ 32 chars; fail-closed). The token is
`expires.sellerId.userId.hmac` signed over `v1|SELLER|expires|sellerId|userId`;
the admin verifier (3-part token) refuses it. `commerce/src/proxy.ts` now has
two independent branches: the admin branch reads only the admin cookie; the
seller branch reads only the seller cookie, verifies the token and re-reads
the seller row from the database, so only an ACTIVE `SELLER` row passes
(PENDING, SUSPENDED, mismatched or vanished → redirect with
`reason=inactive`). An admin session does not grant `/seller/**`; a seller
session never reaches `/admin/**`. The `SELLER` role is `users.role`; the
existing environment-based admin identity is untouched.

**Seller account creation (Phase 0 smallest safe option):** a documented
harness-only helper script `commerce/scripts/create-seller.mjs`
(`npm run seller:create`) — no self-signup and NO admin panel change. It
refuses any target except `loopback:55431`, writes the `users` + `sellers`
pair in one transaction, defaults to `PENDING` (`--status active` for an
approved test seller), and refuses a duplicate phone or slug writing nothing.

**Isolation (automated):** the seller-scoped repository methods
(`listSellerProducts`, `getSellerProductForEdit`, `updateSellerProductDetails`,
`listSellerOrders`, `getSellerOrderDetail`, `updateSellerOrderTracking`) put
`seller_id` in the SQL WHERE (and the in-memory double mirrors it);
`placeOrder` snapshots the product's seller onto `order_items.seller_id`.
Offline tests `seller-auth.test.ts` + `services/sellers.test.ts` → 27/27 pass
(including the admin-vs-seller session cross-checks). Live PostgreSQL suite
`d205-seller-phase0-live.test.ts` → 5/5 pass (migration objects and
constraints, ACTIVE-only login, Seller A vs B products, order-item seller
snapshot and A vs B orders, `create-seller.mjs` scrypt agreement). HTTP checks
on the local dev server (`127.0.0.1:13002`): admin cookie at `/seller` → 307 to
seller login; seller cookie at `/admin` → 307 to admin login; active seller at
`/seller` → 200; PENDING or SUSPENDED seller cookie → 307 with
`reason=inactive`; browser login through `/seller/login` lands on `/seller`
and sign-out clears the cookie.

**Checks:** `npm run test:build` OK; `npm run typecheck` OK; `npm run lint`
OK; focused seller tests 27/27; live D-205 suite 5/5; full `npm test`
1245/1245; `drizzle-kit check` OK; `git diff --check` clean. The live suite
resets the DISPOSABLE harness schema (drop + migrate, exactly like every
existing live suite): the harness now holds the D-205 fixtures, and the
pre-existing D-204 canary rows in the harness were cleared by that reset
(their recorded evidence is in the D-204 entry and runbook). Both live flags
stayed false; no post, no scheduler, no deploy.

**Not started:** Phases 1–7 (dashboard metrics, product CRUD + approvals UI,
seller orders UI, social requests UI, finance/payouts UI, PWA, subscription),
OTP login, and the `/admin/sellers` admin UI.

---

## D-205 Phase 1 amendment — seller dashboard, shop profile/settings and local dev quick login implemented (2026-12-23)

**Status:** Phase 1 IMPLEMENTED and verified locally. Phases 2–7 are NOT
started. Documentation + code only; no deploy, no credential, no live provider
call, both live flags remain false, no social post, no scheduler.

**Migration `0022_seller_phase1_profile.sql`** (generated with `drizzle-kit
generate --name seller_phase1_profile`; `drizzle-kit check` clean; additive
only — `ADD COLUMN`s plus one check; applied to the local disposable harness
`127.0.0.1:55431/commerce_smoke` WITHOUT any reset, preserving its 4 sellers
and 5 products): adds `sellers.description`, `address`, `image_path`,
`image_url`, `updated_at` and the check `sellers_image_reference_complete`
(the image pair is both absent or both present). `slug`, `phone`, `status`,
`commission_percent` and `user_id` stay non-writable from the seller profile.

**Phase 1 pages (seller route group/layout; no admin branding/links):**
- `/seller` dashboard (read-only): three cards with one stated meaning each
  (`src/lib/seller-dashboard.ts`): «فروش امروز» = the seller's own lines'
  gross value (`quantity * unit_price`) in revenue-bearing orders
  (`PAID/PROCESSING/SHIPPED/DELIVERED`) whose `created_at` is in the Tehran
  day window (UTC+03:30 fixed, no DST; commission NOT subtracted — Phase 5);
  «سفارش‌های تازه» = distinct orders holding an own line that are `PENDING` or
  `PAID`; «محصولات ناموجود» = PUBLISHED own products with no ACTIVE in-stock
  variant (drafts/archived not counted). Every query is scoped by the seller
  id from the verified session; a failed read shows a banner, never
  fabricated zeros. An incomplete profile shows a link to onboarding.
- `/seller/onboarding`: the seller edits ONLY own shop name, address,
  description and optional image (`validateSellerProfile`,
  `saveSellerProfile`, `saveSellerProfileAction`; seller id from the verified
  session, never from the form). The image is picked from camera/gallery,
  compressed in the browser (`compressImage`), uploaded through the
  seller-guarded `POST /api/seller/media` (existing local media pipeline) and
  stored as a validated content-addressed reference
  (`validateStoredImageReference`).
- `/seller/settings`: read-only account facts (shop name, slug, login mobile,
  status), link to the profile editor and sign-out.
- Bottom navigation: the plan's 5 slots at ≥48px (`داشبورد | محصولات |
  سفارش‌ها | مالی | بیشتر`); Products/Orders/Finance are honest «به‌زودی»
  placeholders until Phases 2/3/5; «بیشتر» opens settings.
- Mobile: the shared `cp-target` (44px) is emitted after Tailwind's
  `min-h-12`, so a new `.seller-target` utility restates the seller's 48px
  floor; measured controls 48px, bottom-nav slots 52px, no horizontal
  overflow at 360px.

**Local development quick login (OFF by default):** `/seller/login` renders
the second button «ورود سریع (فقط محیط توسعه)» BELOW the normal login button
ONLY when ALL four gates pass: `NODE_ENV === "development"`,
`SELLER_DEV_LOGIN_ENABLED=true`, `DATABASE_URL` is EXACTLY
`postgresql://…@127.0.0.1:55431/commerce_smoke`, and `SELLER_DEV_LOGIN_ID` is
a UUID. The action is a no-argument server action that re-checks all gates,
reads the configured seller BY ID (never "the first seller"; never creates or
activates one), requires role `SELLER` and status `ACTIVE`, and issues the
NORMAL signed seller cookie through the same `createSellerSessionToken` /
`setSellerSessionCookie` path as the password login. Not a production login
method; `.env.example` documents the flags; the local `.env` (gitignored) has
the flag enabled with the ACTIVE test seller `b448649b…` for dev only.

**Tests:** offline `seller-dashboard.test.ts`, `seller-profile.test.ts`,
extended `seller-auth.test.ts` + `services/sellers.test.ts` → 55 focused tests
(dev-login gates: each gate missing / production / non-local DB / bad id;
missing/pending/suspended configured seller; no first-seller fallback; no
create/activate; profile ownership A vs B; forged image URL refused; dashboard
scoping own lines/statuses/window/out-of-stock/error path). Live PostgreSQL
`d205-phase1-live.test.ts` → 4/4 pass against an ISOLATED disposable database
`commerce_seller_phase1_test` (the suite refuses `/commerce_smoke`), proving
migration 0022 + checks, profile ownership, the three SQL aggregates and
dev-login. Phase 0 live suite re-run 5/5 against the isolated DB.

**Checks:** `npm run test:build` OK; `npm run typecheck` OK; `npm run lint`
OK; focused seller tests 55/55; live Phase 1 4/4; live Phase 0 5/5; full
`npm test` 1273/1273; `drizzle-kit check` OK; `git diff --check` clean. HTTP
checks on the dev server: quick-login button present with gates and absent
with the flag off; seller media upload 200 for the seller, 401 for
unauthenticated / admin-cookie-only / pending seller; media GET 200; browser
login via the quick button landed on `/seller`; profile save (with a browser
uploaded/compressed image) succeeded and the row was restored afterwards.
`commerce_smoke` integrity: migrations 23, sellers 4, products 5, jobs 0
(unchanged; no reset run).

**Not started:** Phases 2–7 (products/approvals, seller order workflow,
social requests, finance/payouts, PWA, subscription), OTP login,
`/admin/sellers`, notifications.

---

## D-205 Phase 2 amendment — seller products with admin approval implemented (2026-12-23)

**Status:** Phase 2 IMPLEMENTED and verified locally. Phases 3–7 are NOT
started. Documentation + code only; no deploy, no credential, no live provider
call, both live flags remain false, no social post, no scheduler.

**Migration `0023_seller_phase2_approval.sql`** (generated with `drizzle-kit
generate --name seller_phase2_approval`; `drizzle-kit check` clean; additive;
applied to the local disposable harness `127.0.0.1:55431/commerce_smoke`
WITHOUT a reset, preserving its 4 sellers, 5 products and 2 approvals): adds
`DELETE` to `product_approval_action`; adds `product_approvals.reviewed_at`
(nullable), `reason` (nullable) and `payload` (jsonb, nullable); the check
`product_approvals_rejection_reason` (a REJECTED request needs a non-empty
reason); the partial unique index `product_approvals_one_pending` (ONE PENDING
request per product).

**Lifecycle and approval rules:**
- `products.status` stays DRAFT/PUBLISHED/ARCHIVED. A seller-created product
  is DRAFT (`seller_id` from the session); "pending approval" and "rejected"
  are derived from the approval rows (`sellerProductState`) — a pending or
  rejected CREATE stays DRAFT and is therefore invisible in the storefront
  (which only reads PUBLISHED). Slack: submitting opens ONE PENDING `CREATE`
  request; the owner's approval sets PUBLISHED; a rejection keeps DRAFT and
  shows the owner's reason (the seller list shows «ردشده» + reason) and the
  seller can edit and resubmit (a new PENDING row; the rejected row stays as
  audit).
- One pending request per product (the unique index + service checks); while
  pending, draft edits and a second submit are refused, so the owner reviews
  exactly what the seller submitted.
- ACTIVE (PUBLISHED) product: details (title, description, category, fabric,
  season, images) save directly through a payload that cannot carry price,
  stock, status or slug; a price change creates an `EDIT_PRICE` request
  (`{ basePrice }`); a stock change creates an `EDIT_STOCK` request
  (`{ items: [{ variantId, stockQuantity }] }`, only changed rows); deletion
  creates a `DELETE` request. Live product/variant rows are NOT written until
  the owner approves.
- Approval is ONE transaction with the approval row locked `FOR UPDATE`: it
  verifies the request is still PENDING and its product belongs to a seller
  (`seller_id` NOT NULL, else NOT_SELLER_PRODUCT); CREATE → PUBLISHED;
  EDIT_PRICE → `base_price`; EDIT_STOCK → each proposed variant (must belong
  to THIS product, else INVALID_PAYLOAD and nothing written) plus one
  `MANUAL_ADJUST` stock-ledger row per actually changed variant; DELETE →
  ARCHIVED (order history's FK RESTRICT is preserved; hidden from the
  storefront); then APPROVED + `reviewed_by` + `reviewed_at`. A retry on an
  already-APPROVED request is idempotent (`already: true`, nothing applied
  twice, no duplicate rows/ledger); a REJECTED request answers NOT_PENDING.
- Rejection requires the owner's reason (validation + check), sets REJECTED +
  `reviewed_by` + `reviewed_at` + `reason`, leaves live data untouched; a
  retry is idempotent (the first reason stands); an APPROVED request answers
  NOT_PENDING.
- Seller isolation in SQL: `listSellerProductSummaries`, `getSellerProductEditor`,
  `updateSellerDraftProduct`, `deleteSellerDraftProduct`,
  `updateSellerLiveDetails` are all scoped by `seller_id`; another seller's or
  a store-owned (`seller_id IS NULL`) product reads as absent. `slug` and SKUs
  are server-generated; client-supplied `sellerId`/`status`/`slug`/`sku` are
  ignored, and `reviewed_by` is always the admin session's username.
- Suspended sellers: a SUSPENDED seller's PUBLISHED products are hidden from
  the storefront (list/detail/best-sellers/category counts/variant
  availability/placeOrder), while store-owned and active-seller products stay.
- Seller `/seller/products` list with states (پیشنویس / در انتظار تأیید /
  فعال / ردشده), `/seller/products/new` and `/seller/products/[id]` (draft
  form with variant rows + image picker via the seller media route; active
  form with details save, price/stock/delete request forms); bottom nav
  «محصولات» is now a real section; mobile «+ محصول جدید» floating button.
- Admin `/admin/approvals` page (admin-only; added to the admin nav) lists
  every PENDING seller request with seller/shop, product title, submission
  time, photo/description preview, variants, and before/after price and
  stock; approve/reject actions derive the reviewer from the admin session
  and re-check the request is pending and belongs to a seller product.

**Tests:** offline `lib/seller-products.test.ts` (validation, state,
payloads, labels) + `services/seller-products.test.ts` (create draft, submit,
approve/reject, idempotent retry, price/stock/delete requests, draft edit or
delete, isolation, store-owned product refusal, suspended seller hidden,
forged fields ignored) + extended `seller-auth.test.ts` (`/admin/approvals`
and `/seller/products` cross-guard) → focused D-205 suites 81/81 pass. Live
PostgreSQL `d205-phase2-live.test.ts` → 8/8 pass against the ISOLATED
disposable database `commerce_seller_phase2_test` (the suite refuses
`/commerce_smoke`); Phase 0 + Phase 1 + Phase 2 live suites together → 17/17.

**Checks:** `npm run test:build` OK; `npm run typecheck` OK; `npm run lint`
OK; focused D-205 tests 81/81; full `npm test` 1299/1299; `drizzle-kit check`
OK; `git diff --check` clean. Browser (phone viewport, 360px checks): quick
login → seller list (2 own products, no overflow at 360, nav/fab present) →
create product (2 variant rows + uploaded/compressed image) → submit → pending
view; storefront 404/catalog absent before approval; admin quick login →
`/admin/approvals` shows seller/shop, title, preview, variants → approve →
product PUBLISHED, in catalog/product page, seller list «فعال»; active product
→ price request → storefront and DB still the old price → admin rejects with
reason → seller sees «آخرین درخواست شما رد شد» + reason, price unchanged;
draft create → edit → save → delete all worked. The harness was restored
afterwards: `commerce_smoke` = migrations 24, sellers 4, products 5,
approvals 2, jobs 0.

**Not started:** Phases 3–7 (seller order workflow, social requests,
finance/payouts, PWA, subscription), OTP login, `/admin/sellers`,
notifications.

---

## D-205 Phase 3 amendment — seller orders scope recorded, implementation not started (2026-12-23)

**Status:** Phase 3 SCOPE RECORDED (documentation only); implementation NOT
started. Phases 0–2 remain DONE; Phases 4–7 are NOT started. This record
changes no application code, schema, migration, test, environment file or
runtime configuration.

**Scope source.** `docs/roadmap/SELLER_PANEL_PLAN.md` §6 Phase 3 (lines
143–146): "Order list and details (own items only) + shipping status change;
SMS notification to seller for new orders. Output: seller sees own order and
prepares it for shipping"; and §3 Orders (lines 86–91): `/seller/orders`
(orders containing my items), `/seller/orders/[id]` (details: my items only,
status New / Preparing / Shipped; seller changes only own items' status).
The plan's golden rule and security rules still apply (`SELLER_PANEL_PLAN.md`
§1, §7): a seller never sees another seller's order.

**1. Seller order status is PER ORDER ITEM, not shared at order level
(decided).**
- The seller-facing status belongs to one `order_items` row. It is not a
  second spelling of `orders.status` and does not replace or extend the
  eight-value order lifecycle (`order_status`).
- Closed vocabulary: the plan's three states — `NEW`, `PREPARING`, `SHIPPED`.
- Allowed seller-facing transitions (one-way, adjacent step only — the same
  house rule as `ORDER_TRANSITIONS` in `src/lib/order-rules.ts`):
  `NEW → PREPARING`, `PREPARING → SHIPPED`. `SHIPPED` is terminal for the
  seller. No back-edge, no self-transition, no skipping (`NEW → SHIPPED`
  directly is refused); the seller can never set `CANCELLED`, `DELIVERED`,
  `RETURNED`, `REFUNDED` or any other order-level status.
- A seller item-status change is scoped by `seller_id` in SQL (the verified
  session seller): another seller's item or a store-owned line
  (`seller_id IS NULL`) reads as absent and cannot be changed.
- **It must not change the shared order status.** The item-status write
  touches only that item's own row: no `orders.status`, no
  `order_status_history` row, no `orders.tracking_code` and no stock
  movement. The order-level lifecycle, its history (and its unique
  `(order_id, to_status)`), the stock/restock rules and the SMS triggers
  stay exactly as they are. No automatic derivation of the order status from
  item statuses is introduced in Phase 3.
- The additive `order_items` column (with the closed set enforced in the
  database) is Phase 3 implementation work, not part of this record; no
  existing row is rewritten and Phase 3 adds no item-status history table.
- **OWNER-DECISION (OD-P3-1):** the Persian UI labels for `NEW`,
  `PREPARING` and `SHIPPED`. No copy is invented here.

**2. Own items only; seller tracking-code editing DEFERRED (decided).**
- A seller may view and update only their own order items. The Phase 0 reads
  `listSellerOrders` and `getSellerOrderDetail` already scope by `seller_id`
  in SQL and return only the seller's own items (`src/server/repository.ts`,
  Phase 0); `/seller/orders` lists orders containing an own line
  (`order_items.seller_id`, the Phase 0 snapshot) and `/seller/orders/[id]`
  shows the seller's own items only.
- `orders.tracking_code` is a SHARED order-level column. The Phase 0 helper
  `updateSellerOrderTracking(sellerId, orderId, trackingCode)`
  (`src/server/repository.ts:3782`) writes it whenever the seller holds ANY
  line in the order, with no single-seller guard and no status guard (its
  Phase 0 test edits tracking on the mixed order as seller A), so in a
  multi-seller order one seller can overwrite another seller's value.
- **Decision: Phase 3 adds NO seller tracking-code edit.** The seller detail
  may SHOW the shared `tracking_code` read-only. The existing Phase 0 helper
  is left unchanged in the repository and no Phase 3 page or action may call
  it to edit tracking.
- **OWNER-DECISION (OD-P3-2) — blocks seller tracking editing:** choose the
  seller-scoped tracking model — (a) a per-item tracking code, (b) a
  per-(order, seller) shipment record, or (c) order-level edits allowed only
  when every line of the order belongs to the same seller. Seller-scoped
  tracking stays out of Phase 3 until the owner chooses.

**3. Seller new-order SMS remains MOCK-only (decided in part; the SMS
implementation is blocked on OD-P3-3).**
- **MOCK only.** The notification goes through the existing
  `notification_outbox` and the default `MockSmsChannel`; `SMS_LIVE_ENABLED`
  stays `false` and no live provider is called. No credential exists or is
  requested (D-045/D-124); live SMS is a separate owner approval.
- **Trigger (decided):** the order's `PAID` transition in the shared payment
  callback pipeline (`applyPaymentCallback`), enqueued in the SAME transaction
  as the status move — the place the customer `order.confirmed` row is queued
  (`src/server/services/payment-webhook.ts:298-300`, `:437`). Not at order
  creation / `PENDING`: an unpaid order can be abandoned, and the outbox is
  by design the queue a paid order is announced through.
- **Recipient (decided):** the seller row's `phone`
  (`commerce.sellers.phone`, the shop's contact phone — the login phone at
  creation), resolved at DISPATCH time from the queued row's seller id and
  never stored in the outbox (the outbox holds no phone). It is normalized
  by `normalizeSmsRecipient` (`09xxxxxxxxx`); a missing or unusable phone is
  a PERMANENT failure with a stable code.
- **Seller-scoped idempotency key (decided):**
  `(order_id, seller_id, kind, channel)` — one row PER SELLER, so a
  two-seller order yields one row for each seller and a retried callback
  cannot enqueue a second row for the same seller. The outbox gains a
  nullable `seller_id` (`NULL` = the existing order-level customer
  notifications); seller rows are unique on
  `(order_id, seller_id, kind, channel)`, and the existing customer
  uniqueness `(order_id, kind, channel)` must stay enforced for
  `seller_id IS NULL` rows (PostgreSQL treats NULLs as distinct, so the
  existing index alone would stop holding once seller rows exist). The
  migration is Phase 3 implementation work, not part of this record.
- **OWNER-DECISION (OD-P3-3) — blocks the SMS implementation:** the new kind
  id and its Persian body. `notification_outbox_kind_known` admits only
  `order.confirmed` and `order.shipped` today, the dispatcher refuses any
  other kind, and the bodies must MIRROR
  `local/canonical/sms_adapter.py::_BODY_TEMPLATES` word for word
  (`src/lib/notification-rules.ts`); that table has no seller template.
  The owner confirms the kind id and the body (and, under the mirror rule,
  adds the canonical template). No kind id or copy is invented here.

**4. OTP: deferred from Phase 2 and OUT of Phase 3.**
- The plan put OTP in Phase 2 (`SELLER_PANEL_PLAN.md:21`, `:75`) and the
  D-205 Phase 0 record said "OTP stays Phase 2"; Phase 2 was completed
  without OTP and its "Not started" list still names "OTP login" (the D-205
  Phase 2 amendment above). This record now states it explicitly: **OTP is
  DEFERRED from Phase 2 and is OUT of Phase 3 scope.**
- Seller login remains mobile + password (Phase 0/1) plus the local-dev
  quick-login button (four gates; OFF by default). Which later phase takes
  OTP, and its SMS provider/template, is an open owner decision (OD-P3-4);
  no phase is assigned and no OTP work is in Phase 3.

**5. Safety boundaries unchanged (all still in force).**
- No live SMS, no payment change, no deployment, no real customer-data
  change, no credential, no live provider call; both live flags remain
  `false` (`TELEGRAM_LIVE_ENABLED`, `INSTAGRAM_LIVE_ENABLED`) and
  `SMS_LIVE_ENABLED=false`; no scheduler; no social post; social publishing
  lives only in `/admin/social` (D-197/D-203). No change to any order-level
  status, history, tracking or stock row.
- Any schema change is for the future Phase 3 implementation, additive and
  applied only after owner approval, never to the demo DB
  (`127.0.0.1:55433`). Phases 4–7 remain NOT started. The parallel
  prerequisite (real public domain + real `PUBLIC_SITE_URL` and
  `TELEGRAM_ADMIN_USERNAME`) remains at deployment time and is unrelated to
  Phase 3.

**OWNER-DECISION items (clearly marked — the related implementation stays
blocked until the owner decides):**
- **OD-P3-1** — Persian UI labels for the per-item states `NEW` /
  `PREPARING` / `SHIPPED`.
- **OD-P3-2** — seller-scoped tracking model (per item; per
  (order, seller); or order-level edits only on a single-seller order).
  Seller tracking-code editing stays out of Phase 3 until chosen.
- **OD-P3-3** — the new seller-SMS kind id and its Persian body (mirroring
  `local/canonical/sms_adapter.py::_BODY_TEMPLATES`, which has no seller
  template). Trigger, recipient and idempotency key are defined above; the
  SMS implementation stays blocked until the kind id and body are confirmed.
- **OD-P3-4** — which later phase takes OTP, and its SMS provider/template.

**Not started (all Phase 3 implementation):** the per-item status column and
its migration, `/seller/orders` and `/seller/orders/[id]`, seller order
services/actions, bottom-nav «سفارش‌ها» as a real section, and the seller SMS
kind/outbox changes; plus Phases 4–7 (social requests, finance/payouts, PWA,
subscription), `/admin/sellers`, and the seller notifications page.

**Source:** owner instruction 2026-12-23 (D-205 Phase 3 scope amendment,
documentation only).


---

## D-205 Phase 3 implementation amendment — seller orders and per-item status (2026-12-23)

**Status:** Phase 3 UNBLOCKED SCOPE IMPLEMENTED and verified locally. The
owner-decision parts remain OPEN and blocked (OD-P3-1..4); Phases 4–7 are NOT
started. No deploy, no credential, no live provider call, both live flags
remain false (`SMS_LIVE_ENABLED`, `TELEGRAM_LIVE_ENABLED`,
`INSTAGRAM_LIVE_ENABLED`), no SMS, no scheduler, no social post.

**Migration `0024_seller_phase3_item_status.sql`** (generated with
`drizzle-kit generate --name seller_phase3_item_status`; `drizzle-kit check`
clean; additive; applied to the local disposable harness
`127.0.0.1:55431/commerce_smoke` WITHOUT a reset, preserving its 4 sellers,
5 products, 4 orders, 5 order lines and 2 approvals, every line reading
`NEW`): creates the closed enum `order_item_seller_status` (`NEW`,
`PREPARING`, `SHIPPED`) and adds `order_items.seller_status`
(`NOT NULL DEFAULT 'NEW'`). No other table is touched, no row is rewritten,
and no item-status history table is added.

**Implemented (only the unblocked scope):**
- **Per-item seller status, closed and one-way.** `src/lib/seller-orders.ts`
  is the pure rule: vocabulary `NEW` / `PREPARING` / `SHIPPED` (mirrors the
  database enum; a test asserts the two lists are identical) and
  `SELLER_ITEM_TRANSITIONS` = `NEW → PREPARING`, `PREPARING → SHIPPED`,
  `SHIPPED` terminal — adjacent step only, no skip, no back-edge, no
  self-transition, and no order-level status.
- **Repository (`src/server/repository.ts`, `repository-memory.ts`).**
  `getSellerOrderDetail` now returns `SellerOrderDetail` whose items are
  `SellerOrderItemView` (each own line carries its own `sellerStatus`); the
  admin `OrderDetail` / `OrderItemView` keep their exact shape. New
  `updateSellerOrderItemStatus(sellerId, orderId, itemId, from, to)` writes
  ONLY `order_items.seller_status`, and its WHERE carries `id`, `order_id`,
  `seller_id = sellerId` and `seller_status = from`: `NOT_FOUND` for a line
  that is not one of the seller's own in that order (another seller's line, a
  store-owned `seller_id IS NULL` line, an unknown id), `STALE` when it is
  their own but no longer in `from`. It never writes `orders.status`, an
  `order_status_history` row, `orders.tracking_code` or stock.
- **Service (`src/server/services/seller-orders.ts`).** `listSellerOrders`
  and `readSellerOrderDetail` (non-uuid → `null`) wrap the Phase 0 SQL-scoped
  reads with fixed failure messages; `updateSellerOrderItemStatus` checks the
  payload shape, then the order ownership, then the line ownership, then the
  allowed transition, then the `from`-guarded SQL write — refusals
  `VALIDATION_ERROR` / `NOT_FOUND` / `ILLEGAL_TRANSITION` / `CONFLICT` /
  `UNEXPECTED`.
- **Server Action (`src/server/actions/seller-orders.ts`).**
  `updateSellerOrderItemStatusAction` runs inside `withSellerRepository`, so
  the seller id ALWAYS comes from the verified session and an anonymous call
  answers `UNAUTHORIZED` before any validation or read; it revalidates
  `/seller/orders` and `/seller/orders/<id>`.
- **Pages.** `/seller/orders` (single-column card list of the orders holding
  own lines, own quantities only, shared order status read-only) and
  `/seller/orders/[id]` (own lines only, shared facts read-only, per-line
  status badge and one transition control per allowed move, every control
  `min-h-12 seller-target`); another seller's order, a store-owned order, an
  unknown id and a non-uuid id all 404. The bottom nav's «سفارش‌ها» is now a
  real link (`/seller/orders`, active for its sub-pages); «مالی» remains the
  Phase 5 placeholder.
- **Labels (OD-P3-1 stays open).** No Persian state label is invented: the
  pages show the approved canonical code (`NEW` / `PREPARING` / `SHIPPED`) in
  the project's Latin machine-code style, and the transition button reads
  «تغییر وضعیت به» + the target code.
- **Not implemented, by the recorded decisions:** no seller tracking-code
  edit (OD-P3-2; `updateSellerOrderTracking` is left unchanged in the
  repository and is called by no Phase 3 page or action — the detail only
  SHOWS the shared `tracking_code` read-only); no seller SMS, notification
  kind or outbox change (OD-P3-3; SMS stays MOCK-only and unbuilt); no OTP or
  login change (OD-P3-4; OTP stays out of Phase 3); no order-level status
  change, status derivation, payment behaviour or stock change.

**Tests:** offline `lib/seller-orders.test.ts` (vocabulary mirrors the schema
enum; transitions exactly adjacent/one-way; only `SHIPPED` terminal) +
`services/seller-orders.test.ts` (own orders and own quantities; detail own
items incl. a mixed-seller order; foreign/store-owned/unknown order reads
null; update with guessed ids → NOT_FOUND and nothing written; malformed
payloads refused before any read; NEW → PREPARING → SHIPPED and every
invalid/skip/back/self/terminal move refused; one line moves while another
own line of the same order stays; CONFLICT on a concurrent move; order
status, history, tracking code and stock unchanged) +
`actions/seller-orders.test.ts` (anonymous call → UNAUTHORIZED before
validation) + extended `auth/seller-auth.test.ts` (`/seller/orders` and
`/seller/orders/<id>` are seller paths; an admin session is refused;
anonymous → login with `next`). Live PostgreSQL `d205-phase3-live.test.ts` →
6/6 against the isolated disposable database `commerce_seller_phase3_test`
(the suite refuses `/commerce_smoke`): migration 0024 (enum values, NOT NULL
DEFAULT `'NEW'`, every line `NEW`, a value outside the closed set refused by
PostgreSQL), the SQL ownership and own-quantity scoping, the stale-write
`STALE`, and the order/history/tracking/stock rows byte-for-byte unchanged.
Live Phase 0 + 1 + 2 + 3 suites together → 23/23 with
`--test-concurrency=1`.

**Checks:** `npm run test:build` OK; `npm run typecheck` OK; `npm run lint`
OK (0 problems); full `npm test` 1319/1319; focused D-205 Phase 3 suites
47/47; `drizzle-kit check` OK; `git diff --check` clean. The harness
`commerce_smoke` now holds migration 25 (0024 applied without a reset),
sellers 4, products 5, orders 4, order lines 5 (all `NEW`) and approvals 2.
HTTP on the dev server (`127.0.0.1:13002`, the ACTIVE dev-login seller
`b448649b…`): anonymous `/seller/orders` → 307 to
`/seller/login?next=%2Fseller%2Forders`; the seller's `/seller/orders` → 200
listing ONLY the two orders holding their own lines (the mixed order counts
their own quantity only); the mixed order's detail → 200 with ONLY their own
SKU (`D205-a-2`; the other seller's `D205-b-1` absent), the shared tracking
code read-only and NO tracking input, and the single `PREPARING` transition
button; another seller's only order → 404; an unknown id → 404; `/seller`
and `/seller/products` still 200 and the bottom nav now links
`/seller/orders`.

**Still open / blocked (unchanged):** OD-P3-1 — Persian UI labels for
`NEW` / `PREPARING` / `SHIPPED` (the pages show the approved canonical code
until the owner approves labels); OD-P3-2 — seller-scoped tracking model
(seller tracking-code editing deferred); OD-P3-3 — seller new-order SMS kind
id + Persian body (SMS remains MOCK-only and the SMS implementation stays
blocked; trigger, recipient and seller-scoped key were defined in the scope
amendment); OD-P3-4 — OTP phase/provider (OTP deferred from Phase 2 and out
of Phase 3). Phases 4–7 remain NOT started.

**Source:** owner instruction 2026-12-23 (implement only the unblocked D-205
Phase 3 scope; do not change OD-P3-1..4).



---

## D-205 Phase 4 amendment — seller social publishing requests implemented and verified (2026-12-24)

**Status:** D-205 Phase 4 IMPLEMENTED and VERIFIED locally (Steps 2–5: server
foundation, seller UI, admin queue, end-to-end verification). Phases 5–7 are
NOT started. No deploy, no credential, no live provider call, no scheduler,
no social post and no publish/schedule/dispatch was triggered by Phase 4;
both live flags remain `false` (`TELEGRAM_LIVE_ENABLED=false`,
`INSTAGRAM_LIVE_ENABLED=false`). All Phase 4 work is uncommitted in the
working tree pending the owner's commit decision.

**Migration `0025_seller_social_requests.sql`** (generated with
`drizzle-kit generate --name seller_social_requests`; `drizzle-kit check`
clean; additive): creates the closed enum `seller_social_request_status`
(`PENDING`, `APPROVED`, `REJECTED`) and the table
`commerce.seller_social_requests` — `id`, `seller_id` (FK sellers, cascade),
`product_id` (FK products, cascade), `channel` (`social_channel`, NOT NULL
DEFAULT `'TELEGRAM'`), `status` (NOT NULL DEFAULT `'PENDING'`), `reviewed_by`
varchar(255), `reviewed_at` timestamptz, `reason` text, `created_at`,
`updated_at`. Checks: `seller_social_requests_channel_telegram` (channel =
`TELEGRAM` in Phase 4), `seller_social_requests_review_consistent` (PENDING ⇔
`reviewed_by` and `reviewed_at` both NULL; a decided request has both NOT
NULL), `seller_social_requests_rejection_reason` (REJECTED ⇒ a non-empty
reason, `btrim` length > 0, `char_length` ≤ 1000). Partial unique index
`seller_social_requests_one_pending` on `(seller_id, product_id, channel)
WHERE status = 'PENDING'`, plus indexes on `(seller_id, created_at)`,
`(product_id, channel)` and `(status)`. No existing table/row is touched.
Applied to the local disposable harness `commerce_smoke` WITHOUT a reset
(migrations 26, sellers 4, products 5 intact) and to isolated test databases
only; the demo DB on 55433 is untouched.

**Model and scope (Steps 2–4):**
- **`seller_social_requests` is a review item, not a publication record.**
  The row stores only the seller/product/channel request and the owner's
  decision; nothing about publication is stored on it. The seller-visible
  state is DERIVED read-only in `src/lib/seller-social.ts` from the existing
  `social_drafts` / `social_publish_jobs` rows: `PENDING_REVIEW`,
  `REJECTED`, `APPROVED`, `PREPARING`, `READY`, `SCHEDULED`, `PUBLISHED`,
  `FAILED`, `CANCELLED`, `SKIPPED_OUT_OF_STOCK`. Only jobs created at/after
  the request's approval count for it; an earlier cycle never speaks for a
  later request.
- **Telegram-only Phase 4 scope.** The channel is fixed server-side to
  `TELEGRAM`; the database check pins the column; there is no channel picker,
  no Instagram seller path and no seller publish/schedule/dispatch control.
- **Seller creation** (`createSellerSocialRequest` in
  `src/server/services/social-requests.ts`): only an ACTIVE seller, on their
  own PUBLISHED product with at least one image. Foreign, store-owned,
  draft, pending-approval, rejected, archived, image-less and suspended-seller
  cases fail closed. The partial unique index backs the pending race.
- **OD-P4-3 (duplicate blocking), confirmed and implemented:** a new request
  for the same seller + product + Telegram is blocked while an earlier request
  is PENDING (`PENDING_REVIEW`) or APPROVED and still in progress (derived
  `PREPARING`, `READY` or `SCHEDULED`). A REJECTED request or a terminal
  publication state does not block. Enforced in the service and in the UI
  (disabled «درخواست در حال بررسی است» control).
- **OD-P4-4 (no withdrawal), confirmed:** Phase 4 has no seller withdrawal,
  cancel or edit of a request.
- **OD-P4-2 (approval model), confirmed and implemented:** approval
  re-checks the same guards (seller ACTIVE, ownership, product PUBLISHED,
  ≥ 1 image), creates or reuses ONLY the existing TELEGRAM `social_drafts` row
  for that product/channel, marks the request APPROVED with reviewer/reviewed
  time, and creates NO `social_publish_jobs` row. It does NOT stage,
  ledger-approve, schedule, dispatch or call any provider; the existing
  `/admin/social` draft workspace remains the sole publisher path. A draft
  failure leaves the request PENDING with a mapped error. Approval is
  idempotent: a repeated approval keeps the first reviewer/time and the one
  draft; a conflicting later decision is refused.
- **Rejection:** requires a 1–1000 character reason (the same
  `validateRejectionReason` rule as product approvals), stores reviewer,
  reviewed_at and the trimmed reason, leaves any existing draft untouched and
  writes no job. A repeated rejection keeps the FIRST reason; deciding the
  other way answers NOT_PENDING.
- **OD-P4-1 (seller UI labels), resolved and implemented in Step 3:** page
  «انتشار در تلگرام», submit «ثبت درخواست انتشار», blocked
  «درخواست در حال بررسی است», states «در انتظار بررسی» (PENDING_REVIEW),
  «تأیید شده» (APPROVED), «در حال آماده‌سازی» (PREPARING), «آماده انتشار»
  (READY), «زمان‌بندی شده» (SCHEDULED), «منتشر شد» (PUBLISHED), «ناموفق»
  (FAILED), «لغو شده» (CANCELLED), «ناموجود شده و منتشر نشد»
  (SKIPPED_OUT_OF_STOCK), «رد شده» (REJECTED), rejection heading «دلیل رد
  شدن». The existing `SOCIAL_JOB_DELIVERY_LABELS` wording is reused so a
  mock completion reads «ثبت آزمایشی» and never «منتشر شد»; a live
  completion reads «منتشر شد».
- **OD-P4-5 (entry points), resolved and implemented in Step 3:** a
  dashboard card/link labelled «انتشار در تلگرام» to `/seller/social`, and a
  product-detail entry only for the seller's own PUBLISHED product with at
  least one image. The five existing bottom-nav slots are unchanged; no admin
  queue UI was added in Step 3.
- **Admin queue (Step 4):** `/admin/social` now shows a distinct PENDING
  seller-requests section at the top with seller/shop, product title + slug,
  channel «تلگرام» only, submission time, current product status, a safe
  stored-media preview when available, and an explicit indication whether a
  Telegram draft already exists (approval reuses it). Only PENDING requests
  appear. Approve/Reject call the existing Step 2 actions; rejection uses the
  same 1–1000 character validation; success revalidates `/admin/social` and
  `/seller/social`. The existing draft editing, staging, approval and
  scheduling flow is unchanged and remains the sole publisher path.
- **Access control:** seller and admin sessions remain separate
  (`commerce_seller_session` vs `commerce_admin_session`); `/seller/social`
  requires the seller session and the admin queue/actions require the admin
  session. Anonymous admin actions fail before validation; seller sessions
  cannot view or decide the admin queue; tampered request/product/seller ids
  cannot cross ownership boundaries.

**Verification (Step 5, 2026-12-24):** no Phase 4 defect was exposed and no
source fix was required during final verification — only documentation was
updated.
- **Offline:** focused Phase 4 seller/admin/action/service/auth suites 146
  tests / 42 suites, 0 fail; full `npm test` 1418 tests / 382 suites, 0 fail;
  `npm run typecheck` OK; `npm run lint` OK (0 problems); `npm run build` OK
  (route table includes `/seller/social`); `npm run db:check` OK; `git diff
  --check` clean.
- **Live PostgreSQL:** isolated disposable `commerce_seller_phase4_test`
  (never `commerce_smoke`) `d205-phase4-live.test.js` 7/7 pass — migration
  0025 objects/checks/partial unique index, SQL creation guards, draft
  create/reuse with no job, conditional decisions, rejection validation and
  first-reason idempotency, OD-P4-3 blocking and derived states including
  mock-completed label «ثبت آزمایشی».
- **End-to-end on an isolated PostgreSQL fixture through the production
  build** (separate signed seller/admin sessions; no publish/schedule/
  dispatch): seller A `/seller/social` → 200 with its 5 eligible products
  only (draft, pending-approval, rejected, archived, image-less, other
  seller's, store-owned and suspended-seller products all absent); seller B
  page → own product only; admin cookie at `/seller/social` and seller cookie
  at `/admin/social` → 307 to their own login (separate sessions). Seller
  submitted two products through the UI → both immediately «در انتظار بررسی»
  with disabled «درخواست در حال بررسی است» controls; a duplicate server
  submission returned CONFLICT and the row count stayed 2. Admin `/admin/social`
  showed both requests at the top with seller/shop, product/slug, «تلگرام»,
  time, status and draft-missing indicator. Rejecting A1 with
  «تصویر محصول مناسب نیست» stored `REJECTED`, `reviewed_by=admin`,
  `reviewed_at` and the exact reason; no draft for A1 and `jobs = 0`.
  Approving A2 stored `APPROVED` with `reviewed_by=admin`, `reviewed_at` and
  created exactly ONE TELEGRAM draft (`created_by=admin`, revision 1,
  `staged_bundle_id/staged_slot/staged_revision/approved_revision/approved_at`
  all NULL), with `jobs = 0`; the draft appeared in the existing «پیش‌نویس‌ها»
  list as «پیش‌نویس» needing staging. Seller page then read A1 «رد شده» with
  «دلیل رد شدن» + the exact stored reason, and A2 «در حال آماده‌سازی»;
  repeated reject/approve kept the first outcome/reason and the one draft;
  conflicting decisions returned ILLEGAL_STATE; an APPROVED in-progress
  request blocked a duplicate seller request (CONFLICT). Negative guard
  codes: no-image VALIDATION_ERROR; draft/pending-approval/rejected/archived/
  suspended seller ILLEGAL_STATE; store-owned/foreign product NOT_FOUND;
  Instagram attempted creation stored channel `TELEGRAM`. READY (staged +
  approved draft, no job), APPROVED (approved, draft deleted) and
  mock-completed PUBLISHED states were observed read-only with labels «آماده
  انتشار», «تأیید شده» and «ثبت آزمایشی» (and never «منتشر شد» for mock).
  Phone-width browser checks: `/seller/social` and `/admin/social` at true
  360px both have `innerWidth = documentElement.scrollWidth = body.scrollWidth
  = main.scrollWidth = 360` with zero overflowing elements; seller submit
  buttons 48px, admin approve/reject buttons 48px and reason textareas 66px
  tall.
- **Flags and boundaries:** `TELEGRAM_LIVE_ENABLED=false`,
  `INSTAGRAM_LIVE_ENABLED=false` unchanged; no publish, schedule, dispatch,
  deploy, commit or push; no live provider call; no Instagram seller path;
  Phases 5–7 (finance/payouts, PWA/notifications, subscription), OTP, SMS and
  live publishing remain NOT done.

**Source:** owner instruction 2026-12-24 (D-205 Phase 4 Steps 2–5; final
verification and documentation).
