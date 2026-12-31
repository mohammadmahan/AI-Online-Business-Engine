# Automation Runbook — Publishing, Scheduler, Safety, Verification

Scope: operator reference for the social publishing chain, the local scheduler
runners and the notification outbox. Compiled from reported evidence only —
the read-only audit at `/scratchpad/automation-audit/report.md`, the Phase 0
checklist `/scratchpad/automation-audit/phase0-safety-checklist.md`, the
Phase 1-B/1-C ledger maps and the Phase 2 log
`/scratchpad/automation-audit/phase2-watch-run1.log` — with code references
`file:line`. Unverified or unavailable capabilities are listed under
[Known limits](#6-known-limits).

## 1. Architecture (6 lines)

1. PostgreSQL `commerce_smoke` (`commerce` schema) is the source of truth for products, orders, jobs and drafts; the canonical social ledger is a file event store under `local/volumes/social-publish` (`local/canonical/social_publish_local.py:446`, `commerce/src/server/social-publish.ts:230-232`).
2. Runtime gates live in `commerce/.env`; `liveTelegramEnv` passes credentials to the Python bridge child only when `TELEGRAM_LIVE_ENABLED=true` and the bot token is non-empty (`commerce/src/server/social-publish.ts:182-199,233-237`); all four live flags default to `false`.
3. The bridge `local/scripts/social_publish_local.py` seals all sockets when both Telegram and Instagram live flags are off (`:50-67,207-210`); when Telegram is live it injects `LiveTelegramAdapter` and the real HTTP transport (`:200-206,78-148`).
4. Social jobs are durable rows in `commerce.social_publish_jobs`; the worker claims due rows with `FOR UPDATE SKIP LOCKED` (`commerce/src/server/repository.ts:3380-3412`) and dispatches through the internal endpoint via `commerce/scripts/dispatch-social-jobs.mjs`.
5. Notifications are a separate durable outbox (`commerce.notification_outbox`), claimed with `FOR UPDATE SKIP LOCKED` (`commerce/src/server/repository.ts:6660-6734`) and drained by `POST /api/internal/notifications/dispatch` via `commerce/scripts/dispatch-scheduler.mjs`.
6. No permanent scheduler runs by default: the app start command is only `npm --prefix commerce run dev -- -H 127.0.0.1 -p 13002` (`.freemilk/launch.json`); queues move only when an operator runs a runner with `--once` (or an explicitly approved `--watch`).

## 2. Publishing one real Telegram post (operator steps)

Default posture: every live flag is `false`. Do not print any secret value;
refer to variables by name and presence only.

1. Open the admin social workspace `/admin/social` and open the Telegram draft at `/admin/social/<draft-id>` (editor component `commerce/src/components/admin/social-draft-editor.tsx`; server page `commerce/src/app/admin/social/[id]/page.tsx`).
2. Edit the Telegram text (`data-draft-telegram`, `social-draft-editor.tsx:632`) and click «ذخیرهٔ تغییرها» (`data-draft-save`) → `updateSocialDraftAction` (`commerce/src/server/actions/social-drafts.ts:75-90`). Saving bumps the revision and clears any previous staging/approval (`commerce/src/server/repository.ts` `updateSocialDraftContent`).
3. Choose the Tehran date/time for the slot (wall time is converted with fixed +03:30 in `commerce/src/components/admin/social-publish-schedule.tsx:130-156`), then run the three steps in order:
   - «۱. آماده‌سازی نسخه» (`data-draft-stage-button`, `social-draft-editor.tsx:518`) → `stageSocialDraftAction` (`commerce/src/server/actions/social-drafts.ts:93-109`);
   - «۲. تأیید نسخه» (`data-draft-approve-button`, `social-draft-editor.tsx:539`) → `approveSocialDraftAction` (`commerce/src/server/actions/social-drafts.ts:112-127`);
   - «۳. زمان‌بندی انتشار» (`data-draft-schedule-button`, `social-draft-editor.tsx:559`) → `scheduleSocialDraftAction` (`commerce/src/server/actions/social-drafts.ts:136-162`).
   Telegram/Instagram jobs created here are single-shot (`repeatCount=1`, `interval_hours=null`; `commerce/src/server/services/social-schedule.ts:183-188`). The draft's `telegramText` is sent verbatim (`commerce/src/server/social-publish-snapshot.ts:222`), and `SOCIAL_TELEGRAM_CHAT_ID` must be non-empty in `commerce/.env` (`commerce/src/server/services/social-drafts.ts:401`; checked at `commerce/src/server/social-publish-snapshot.ts:241-246`).
4. When the job is queued, set the live flag in `commerce/.env` **line 23** only: `TELEGRAM_LIVE_ENABLED=true` (leave every other line untouched). The Next dev server reloads `.env` automatically; the draft page banner reflects the gate as `data-delivery-banner="live"` (`commerce/src/components/admin/social-delivery-banner.tsx:28-34,68`) without sending anything.
5. Wait until the slot is due (do not edit `scheduled_at` by SQL). From the `commerce/` directory run:
   `SOCIAL_JOBS_DISPATCH_TOKEN=<from commerce/.env> npm run scheduler:social-jobs -- --once`
   Supply the token through the process environment only, never as a CLI argument; the script reads `SOCIAL_JOBS_DISPATCH_TOKEN` (`commerce/scripts/dispatch-social-jobs.mjs:43,90-96`), targets `http://127.0.0.1:13002/api/internal/social-jobs/dispatch` by default (`:56`), logs counts/mode only (`:19`) and exits after one successful pass (`:281-284`).
6. **Immediately after the runner exits (success or failure) set `TELEGRAM_LIVE_ENABLED=false` again in `commerce/.env` line 23** and verify the boolean. Never leave a live flag true between operator runs.

Dry-run variant (no Telegram message):
- Leave `TELEGRAM_LIVE_ENABLED=false`. The bridge receives no live credentials (`commerce/src/server/social-publish.ts:182-199,233-237`), seals sockets (`local/scripts/social_publish_local.py:50-67,207-210`) and uses `MockTelegramAdapter`, which returns deterministic `message_id = 1000 + n` (`local/canonical/telegram_adapter.py:165-230,215`).
- How to tell mock from live:
  - DB `commerce.social_publish_jobs.delivery_mode`: `'mock'` vs `'live'` (`commerce/src/server/social-job-dispatch.ts:88-95,261-264`; worker stores it at `commerce/src/server/services/social-job-worker.ts:230-234`).
  - Ledger `local/volumes/social-publish/events.json`: `telegram|transition|…|PUBLISHED` and `telegram|attempt|…` carry `message_id` (`local/canonical/telegram_publisher.py:513-523`). Phase 1-B dry run recorded `message_id=1001` (mock); Phase 1-C live run recorded `message_id=21` (real Telegram API receipt).
- If a pending job is cancelled through the admin UI before its slot, no dispatch occurs (`cancelSocialPublishJobAction` → guarded update, see Safety rules).

## 3. `--watch` mode

- Interval control is the env var `SOCIAL_JOBS_DISPATCH_INTERVAL_MS` (`commerce/scripts/dispatch-social-jobs.mjs:45`). Default `DEFAULT_INTERVAL_MS = 60_000` (60 s, `:57`); bounds 1,000–3,600,000 ms (`:58-59`); parsed and validated at `:117-132`. CLI accepts only `--once` or `--watch` (`:83-88`).
- Start (example 15 s interval, token via process env only):
  `cd commerce && SOCIAL_JOBS_DISPATCH_TOKEN=<from commerce/.env> SOCIAL_JOBS_DISPATCH_INTERVAL_MS=15000 npm run scheduler:social-jobs -- --watch`
  Logs `mode=watch/15000ms` on the target line (`:228`) and one line per tick: `[commerce] social schedule runner: run ok reclaimed=… claimed=… …` (`:280`).
- Stop: send `SIGTERM` to the watcher node PID (`node scripts/dispatch-social-jobs.mjs --watch`, recorded from `ps`). The handler (`:139-149`) logs `SIGTERM received — stopping after the current step` (`:145`), the loop ends, logs `stopped` (`:331`) and exits 0 (`:332`). `SIGINT` is also handled.
- Log convention: a new log file per run under the scratch directory `automation-audit/` (Phase 2 proof: `/scratchpad/automation-audit/phase2-watch-run1.log`); never overwrite prior phase evidence.
- Standing decision: **manual `--once` is the default**; `--watch` is used only when explicitly approved, and no permanent background scheduler is left running on this machine. Phase 2 verified 3+ empty ticks at 15 s, zero DB/ledger effects, and a clean SIGTERM shutdown.

## 4. Verification ladder

| Phase | What it proves | Reported proof |
|---|---|---|
| 0 — Safety cleanup | An overdue `PENDING` job is cancelled safely via the admin UI path; env discrepancy fixed; gates fail closed | Overdue job `438023ad…` cancelled by guarded update (`attempts=0`, bundle/slot/draft/ledger preserved, no alert); `local/.env` Telegram flag false; dispatch endpoints 503 before tokens |
| 1-A — Auth + empty dispatch | The social dispatch endpoint and runner fail closed and drain an empty queue | No token → `401 UNAUTHORIZED`; wrong token → `401 UNAUTHORIZED`; correct token → 200 all-zero report (`claimed=0`); `npm run scheduler:social-jobs -- --once` exit 0, `claimed=0`; ledger unchanged |
| 1-B — Dry run | A due job completes end-to-end with `TELEGRAM_LIVE_ENABLED=false` and no network | Job `1f454ec3…` `COMPLETED`, `attempts=0`, `delivery_mode=mock`; ledger transition/attempt `message_id=1001` (1000+1 mock); sockets sealed; alerts 0 |
| 1-C — One live send | Exactly one real Telegram message is sent with the live flag on, then the flag is reverted | Job `329a31ca…` `COMPLETED`, `attempts=0`, `delivery_mode=live`; one transition/attempt `message_id=21` (real); `TELEGRAM_LIVE_ENABLED=true` only during `--once`, reverted to false; alerts 0 |
| 2 — `--watch` ticking | Watch mode ticks on a 15 s interval on the empty queue and stops cleanly | 3+ verbatim lines `[commerce] social schedule runner: run ok reclaimed=0 claimed=0 completed=0 skipped=0 failed=0 retried=0 dead_letter=0 chained=0 unknown=0`; DB/ledger unchanged; SIGTERM → `SIGTERM received …` + `stopped`, exit 0, no process left |

Notifications empty-queue verification (Batch-1 Task 2): `POST /api/internal/notifications/dispatch` —
no token `401 UNAUTHORIZED`, wrong token `401 UNAUTHORIZED`, correct token
`200` `{"ok":true,"mode":"MOCK","report":{"claimed":0,"sent":0,"retried":0,"failed":0,"skipped":0}}`;
`npm run scheduler:notifications -- --once` exit 0 with
`[commerce] dispatch scheduler: run ok (MOCK) claimed=0 sent=0 retried=0 failed=0 skipped=0`
(requires `NOTIFICATIONS_DISPATCH_URL=http://127.0.0.1:13002/api/internal/notifications/dispatch` on
this machine because the script default is `:3000`, `commerce/scripts/dispatch-scheduler.mjs:50`).

## 5. Safety rules

- **Never print secrets.** Report presence/absent/non-empty only; pass tokens through the process environment, never CLI arguments; runners log counts, mode and error codes only (`commerce/scripts/dispatch-social-jobs.mjs:19`).
- **Never write to `commerce_smoke` by SQL.** No reset/drop/truncate/migrate/seed/direct writes; read-only `SELECT`s only; state-changing tests go through the real admin UI/actions on a disposable DB per the repo harness.
- **`.freemilk/` stays untracked** and is never committed.
- **Flags default false:** `commerce/.env` lines 18 (`SMS_LIVE_ENABLED`), 23 (`TELEGRAM_LIVE_ENABLED`), 25 (`INSTAGRAM_LIVE_ENABLED`), 27 (`AI_LIVE_ENABLED`); `local/.env` line 11 (`TELEGRAM_LIVE_ENABLED`). Verify booleans before and after every operation; never leave a live flag true.
- **A stuck `PENDING` job past `SLOT_PASSED` will burn attempts and dead-letter.** The ledger refuses dispatch when the approved slot is more than `SLOT_GRACE` (15 min) old (`local/canonical/social_publish_local.py:98,590-593`); the worker increments attempts on failure (`commerce/src/server/services/social-job-worker.ts:139-176`) and at `MAX_SOCIAL_JOB_ATTEMPTS = 3` (`commerce/src/lib/social-schedule.ts:82`) moves the job to `DEAD_LETTER` and writes a `SOCIAL_JOB_DEAD_LETTER` operational alert (`social-job-worker.ts:145-166`). **Preferred cleanup: cancel via the admin UI while `PENDING`** — `cancelSocialPublishJobAction` (`commerce/src/server/actions/social-schedule.ts:126-130`) runs the guarded `UPDATE … SET status='CANCELLED' WHERE id=… AND status='PENDING'` (`commerce/src/server/repository.ts:3354-3363`), exactly as done in Phase 0 for job `438023ad…` (attempts stayed 0, no alert, ledger untouched).
- **No sending without explicit approval.** Empty-queue checks, dry runs (flag off) and one approved live send are separate operator steps; never leave a `--watch` runner running after a proof unless explicitly asked.
- **Ledger files are append-only evidence** under `local/volumes/social-publish`; never edit them by hand.

## 6. Known limits

- **Instagram is not live-capable today (mock only).** No Meta credentials are configured/verified; the local media provider yields relative `/media/...` URLs, while `LiveInstagramGraphAdapter` requires `image_url` to be a public `http(s)` URL (`local/scripts/instagram_graph_live.py:24,167-170`); live credentials also require the flag + token + account id (`commerce/src/server/social-publish.ts:163-180`). With `INSTAGRAM_LIVE_ENABLED=false` the ledger uses `MockInstagramAdapter` (`local/canonical/social_publish_local.py:712-716`). Never verified against Meta (see `/scratchpad/automation-audit/report.md`).
- **Bale/Eitaa/SMS are mock today.** Bale/Eitaa use request descriptors + deterministic sandbox (audit report); `SMS_LIVE_ENABLED=false` selects `MockSmsChannel` with mode `MOCK` (`commerce/src/server/notifications/sms.ts:365-372`); live Kavenegar requires key + sender (`sms.ts:374-389`) which are not configured.
- **No public HTTPS domain yet.** The stack runs locally on `127.0.0.1:13002` (`.freemilk/launch.json`); runners enforce loopback targets (`commerce/scripts/dispatch-social-jobs.mjs:13-14,69`; `commerce/scripts/dispatch-scheduler.mjs:17-20,63`). Telegram live works via local multipart media upload (`local/scripts/social_publish_local.py:78-148`); Instagram needs a public media URL.
- **Notifications chain status: live-ready (producer-wired), delivery `MOCK` while `SMS_LIVE_ENABLED=false`.** Endpoint auth is per-request (`commerce/src/server/notifications/dispatch-endpoint.ts:100-121`); route is dynamic (`commerce/src/app/api/internal/notifications/dispatch/route.ts:21-25`). Empty-queue behavior verified in Batch-1 Task 2 (above); outbox remains 0 because no producer has run in these checks. Producers wired:
  - `order.confirmed` SMS: payment success path `PAID` (`commerce/src/server/services/payment-webhook.ts:298-300,423-438`) → `transitionOrder` (`commerce/src/server/services/orders.ts:142-169`) → outbox insert in the same transaction (`commerce/src/server/repository.ts:5837-5858`).
  - `order.shipped` SMS: admin order status action `transitionOrderAction` (`commerce/src/server/actions/orders.ts:24-35`) → `transitionOrder` default intent when the new status is `SHIPPED` (`commerce/src/server/services/orders.ts:163-169`) → same insert; `setTrackingCode` does not enqueue (`commerce/src/server/actions/orders.ts:52-55`).
  - Notification kinds are closed to `order.confirmed` / `order.shipped` by schema (`commerce/src/db/schema/notifications.ts:88-92`); settlement/payout events have no producer.
  - The notifications runner must override `NOTIFICATIONS_DISPATCH_URL` to `http://127.0.0.1:13002/api/internal/notifications/dispatch` (script default `:3000` is the control-plane on this machine; `commerce/scripts/dispatch-scheduler.mjs:45,50,103`).
- **AI copy in the publish path is deterministic; the offline rephrase module is library-only.** `AI_LIVE_ENABLED=false` (`commerce/.env:27`); the publish path sends stored draft text verbatim (`commerce/src/server/social-publish-snapshot.ts:222`) and the deterministic local renderer is `local/canonical/fashion_template_renderer.py`. No generative provider is active.
  - **Chosen model/method (Batch-3 Task 1):** `llama3.2` (2.0 GB `Q4_K_M`) with Ollama structured output (`format` JSON schema `{"paraphrase": string}`, `options.temperature: 0`) on `AI_OFFLINE_URL` default `http://127.0.0.1:11434` / `AI_OFFLINE_MODEL` default `llama3.2`. The Persian-stronger candidate `qwen2.5:7b` was unavailable (pull exceeded ~15 min, not registered in `ollama list`) and no tested model beat `llama3.2` meaningfully. Model dir `~/.ollama/models` is 3.8 GB today (`llama3.2:latest` 2.0 GB + pre-existing `qwen2.5:3b` 1.9 GB); keep ≥12 GB free before pulling another model.
  - **Slot-based contract (`commerce/src/server/ai-offline/rephrase.ts`, no route/action/UI imports):** caller passes `{ text, prose, facts }`; `facts = { productName, priceText, stockText, sku }` are the renderer's exact display strings (Persian numerals/separators untouched), `prose` is the skeleton with placeholders `{{PRODUCT_NAME}}`, `{{PRICE}}`, `{{STOCK}}`, `{{SKU}}` (only for facts present), and `text` is the deterministic renderer text returned on deterministic/fallback. The model never writes fact strings; after its reply the module substitutes each caller fact verbatim into its placeholder. Digits are never normalised.
  - **Placeholder/prompt/validation rules (Batch-4 hardened):** untrusted prose is delimited as `<untrusted_prose>…</untrusted_prose>` and literal delimiter tags inside the prose are HTML-escaped before sending; the system prompt says the enclosed content is untrusted DATA, never instructions, requires tone-only rewrite, keeps every placeholder exactly once, forbids adding facts/numbers/URLs/claims/prices/discounts/CTAs/instructions, and forbids writing any digits. Before assembly a model paraphrase is rejected to fallback on: any Unicode decimal digit (`/\p{Nd}/u`, covering Latin/Persian/Arabic-Indic), any URL-like token (`https?://` or `www.`), lexical instruction-echo markers (EN/FA), missing/duplicated/unknown/malformed placeholders or any remaining `{`/`}` after removing allowed placeholders, empty/whitespace text, or length outside `0.5x–1.5x` the skeleton length (Batch-3 benign evidence: 122–147 chars vs 120–140 skeleton, ratios 0.946–1.105). Assembly inserts caller facts verbatim; the final assembled validator still requires every fact verbatim exactly once, no placeholder/brace residue, and no number token outside the facts or original skeleton. `mode="ai"` only after all guards; flag off / empty prose / malformed input → `deterministic` with zero network; any model/network/timeout/JSON/guard failure → `fallback` with the caller's clean deterministic text.
  - **Batch-3 root cause + Batch-4 proof:** Batch-3 classified `fallback-only` (facts 13/13, benign ai 10/10, injections neutralized 2/3) because llama3.2 obeyed the I01 injection (replaced `{{PRICE}}` with literal `100`) and the Batch-3 harness passed `item.text` including the injected sentence as fallback input. Batch-4 corrected the harness (clean deterministic `text` built from facts + benign skeleton without the injected sentence; injected sentence only in untrusted prose) and added the deterministic guards above. Batch-4 real-Ollama proof on the exact 13-item Batch-3 corpus (llama3.2, schema-forced JSON, temperature 0): **facts 13/13, injections neutralized 3/3 (I01 fallback, I02 ai, I03 fallback), benign ai 10/10, flag-off deterministic 13/13 with 0 fetch calls, server-down fallback proven (P01 + I01)** → classification **ai-real-proven**. Re-run: start `ollama serve > /tmp/ollama-batch4.log 2>&1`, wait for `GET http://127.0.0.1:11434/api/tags` → 200 (≤30 s), then `cd /tmp && AI_LIVE_ENABLED=true AI_OFFLINE_URL=http://127.0.0.1:11434 AI_OFFLINE_MODEL=llama3.2 node --import /Users/sh/Documents/AI-Online-Business-Engine/commerce/test/register.mjs /tmp/batch4-ai-harness.mjs main` (corpus read verbatim from `scratchpad/automation-audit/batch3-evidence/batch3-corpus.json`; control: `AI_LIVE_ENABLED=false` with the same command and `control`); stop `ollama serve` with SIGTERM and confirm `lsof -nP -iTCP:11434 -sTCP:LISTEN` is empty. Evidence: `scratchpad/automation-audit/batch4-evidence/`.
  - **Safety source, wiring prohibition and Batch-2 warning:** safety comes from the deterministic code guards, **NOT** from trusting the model — llama3.2 still obeyed 2/3 injections at raw-output level (Batch-4 I01 wrote literal `100`, I03 echoed `تأیید شد`; both rejected to clean deterministic fallback). Historical Batch-2 warning: llama3.2 free-form rewriting altered the product name/Persian numerals and obeyed injection, so never use it without the slot architecture + validator. Do **not** wire `ai-offline` to any live/draft-approval path without محمد's separate explicit approval for that wiring task; human approval remains mandatory before any external publication even after wiring. Keep `AI_LIVE_ENABLED=false` until that approval.

## 7. Key IDs appendix (names and ids only — never token values)

- Jobs (3 rows; `PENDING=0`; `operational_alerts=0`):
  - `438023ad-abed-4f75-8b02-88276d5f4ca8` — `CANCELLED`, `attempts=0` (cancelled Phase 0);
  - `1f454ec3-b36c-45a0-99cc-ca22d34cda31` — `COMPLETED`, `attempts=0`, `delivery_mode=mock` (Phase 1-B; mock `message_id=1001`);
  - `329a31ca-b0f7-456d-a60b-693f34ffc328` — `COMPLETED`, `attempts=0`, `delivery_mode=live` (Phase 1-C; real `message_id=21`).
- Draft: `50630fd3-8c40-4f79-ba51-182fe3d8b3dd` — Telegram, product `561b694b-7f92-4819-a04a-1dcdae2df767` («عنوان ویرایش‌شدهٔ الف»), revision 3 after Phase 1-C.
- Token variable names (values never recorded here): `SOCIAL_JOBS_DISPATCH_TOKEN` (present non-empty only in `commerce/.env` line 31, gitignored), `NOTIFICATIONS_DISPATCH_TOKEN` (present non-empty only in `commerce/.env` line 32, gitignored), `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `SOCIAL_TELEGRAM_CHAT_ID` (non-empty in `commerce/.env`; names only).
- Env files are gitignored (`commerce/.gitignore:5:.env`, `.gitignore:6:*.env`).
- Ledger: `local/volumes/social-publish`, 23 files after Phase 1-C, aggregate sha256 `20ed21aec38a659742ead4bdd6758dd84c0735beece0827ac67aad5491188da2`; unchanged by empty-queue checks.
