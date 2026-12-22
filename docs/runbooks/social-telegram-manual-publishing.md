# Telegram manual publishing — runbook and checklist

Manual, owner-authorized operating procedure for publishing one Telegram post
through the commerce admin workspace. It records the proven live path from the
2026-12-22 canary (D-200) and the operating rules that follow from it.

Local harness only: database `127.0.0.1:55431` (`commerce_smoke`), commerce app
`127.0.0.1:13002`. Never use the demo database on port `55433`. Never paste a
bot token, dispatch token or other credential into a document, commit, shell
history or chat.

## A. Scope

- **Telegram only.** Instagram stays disabled (`INSTAGRAM_LIVE_ENABLED=false`)
  during every Telegram publishing session.
- **Manual one-shot runner only.** The operator runs the runner once at the
  scheduled time. No persistent scheduler is started (see §F).
- **Live mode is temporary.** `TELEGRAM_LIVE_ENABLED=true` is set only for the
  publishing session and is turned off immediately afterwards (kill-switch).
- **No automatic fourth post.** A successful post never authorizes another post.
  Every post needs its own owner-approved copy, media and slot.
- **One post at a time.** Stop the whole sequence on the first failure.

## B. Pre-publish checklist

The operator verifies every item for each product/post before staging:

- [ ] Correct product (ID, title, status, price).
- [ ] Correct Telegram draft for that product.
- [ ] Final copy is approved by the owner, word for word.
- [ ] Correct image/media is selected and the file exists on disk.
- [ ] No product or media change after staging.
- [ ] The exact revision is staged and approved (`staged_revision =
      approved_revision = revision`).
- [ ] Quantity/stock is acceptable under the existing application rules.
- [ ] No duplicate `PENDING` job exists for the same product and channel.
- [ ] Scheduled slot is in the future and at least one minute away
      (`MIN_SCHEDULE_LEAD_MS = 60000`).
- [ ] Destination is the confirmed Telegram channel.
- [ ] Telegram buttons preview shows the expected two buttons and their exact
      URLs for this product and admin (or explains in a warning which button is
      omitted). Do not stage while a configuration warning is unresolved.
- [ ] `PUBLIC_SITE_URL` and `TELEGRAM_ADMIN_USERNAME` are the owner-confirmed
      values for this session. If either changes after staging, re-stage and
      re-approve before scheduling (the bundle key includes the buttons).
- [ ] No unrelated due job exists that the runner could claim first.

## C. Publishing procedure

Run from the repository root unless a step says otherwise.

1. Open `http://127.0.0.1:13002/admin/social`.
2. Create or open the Telegram draft for the product.
3. Edit the copy and media in the workspace editor. In the Telegram buttons
   preview, verify the exact labels and URLs (`🛍️ خرید از سایت` and
   `💬 سفارش در تلگرام`) and that no configuration warning is shown. If a
   button is missing, stop and confirm `PUBLIC_SITE_URL` /
   `TELEGRAM_ADMIN_USERNAME` with the owner instead of publishing without the
   approved button. Changing either variable after staging changes the bundle;
   re-stage and re-approve before scheduling.
4. Save a new revision (`data-draft-save`).
5. Stage the exact revision/bundle (`data-draft-stage-button`).
6. Approve that exact revision (`data-draft-approve-button`).
7. Schedule one Telegram job for the chosen slot (`data-draft-schedule-button`).
8. Record the job ID, revision, bundle, and scheduled time in UTC and Tehran
   using the evidence table in §E.
9. Prepare the throwaway dispatch token in a mode-600 temp file **outside the
   repository**. Do not print it and do not put it in `.env`, git, logs or argv:

   ```bash
   umask 077
   openssl rand -hex 32 > "${TMPDIR:-/tmp}/social_dispatch_token.txt"
   ```

10. Restart only the local commerce server with these overrides in the shell
    that starts it (never in `.env`):
    - `TELEGRAM_LIVE_ENABLED=true`
    - `INSTAGRAM_LIVE_ENABLED=false`
    - `SOCIAL_JOBS_DISPATCH_TOKEN="$(cat "${TMPDIR:-/tmp}/social_dispatch_token.txt")"`

    Example (from `commerce/`):

    ```bash
    TELEGRAM_LIVE_ENABLED=true INSTAGRAM_LIVE_ENABLED=false \
      SOCIAL_JOBS_DISPATCH_TOKEN="$(cat "${TMPDIR:-/tmp}/social_dispatch_token.txt")" \
      ./node_modules/.bin/next dev --webpack -H 127.0.0.1 -p 13002
    ```

11. Verify `/healthz` returns 200 and `/admin/social` shows the live banner
    (`data-delivery-banner="live"`) with **only** Telegram listed.
12. Verify that an unauthenticated dispatch returns 401/503 and claims nothing:

    ```bash
    curl -s -o /dev/null -w '%{http_code}\n' \
      -X POST http://127.0.0.1:13002/api/internal/social-jobs/dispatch
    ```

13. At the scheduled time, run the runner exactly once, in a shell that has the
    token only as an environment variable:

    ```bash
    cd commerce
    SOCIAL_JOBS_DISPATCH_TOKEN="$(cat "${TMPDIR:-/tmp}/social_dispatch_token.txt")" \
      npm run scheduler:social-jobs -- --once
    ```

    Expected output: `claimed=1 completed=1`, exit 0.
14. Wait for the terminal state in the admin queue.
15. Verify all of: `COMPLETED`, `delivery_mode='live'`, the expected
    `message_id` in the canonical ledger (`PUBLISHED`), and the admin label
    «منتشر شد».
16. Kill-switch:
    - stop the temporary live server;
    - restart the normal server from `.env` (both live flags false);
    - delete the temp token file;
    - verify `/admin/social` shows the mock banner
      (`data-delivery-banner="mock"`);
    - verify tokenless dispatch returns 503
      `SOCIAL_DISPATCH_NOT_CONFIGURED`;
    - verify no `scheduler:social-jobs` or `dispatch-social-jobs` process
      remains.

## D. Failure handling

On the first failure, stop the sequence and run the kill-switch (§C.16).

| Condition | Meaning | Action |
| --- | --- | --- |
| `SLOT_PASSED` | Dispatch ran after the slot + `SLOT_GRACE` (15 min). | No publish happened. Do not retry the same job. If a post is still wanted, create a new owner-approved schedule. |
| `SNAPSHOT_DRIFT` | Product, media or bundle changed after staging. | Do not publish. Re-read the product, make a new revision, re-stage and re-approve, then schedule a new job. |
| `SOCIAL_DISPATCH_NOT_CONFIGURED` (503) | Server has no dispatch token. | The token is missing or the normal server is running. This is the expected kill-switch state. Check the server environment; do not add the token to `.env`. |
| Unauthorized dispatch (401) | Caller did not send the valid token. | Expected for unauthenticated checks. No job was claimed. Confirm no other caller has the token. |
| Adapter/network failure | Telegram call failed. | Stop. Do not retry blindly. Inspect the job error and ledger, confirm whether Telegram received the post, then decide with the owner. |
| Duplicate or no due job | Runner claims 0 jobs or more than intended. | Do not force a send. Check for other due jobs and duplicate `PENDING` rows first. |
| Job stuck `PENDING`/`RUNNING`/`FAILED` | No terminal state. | Do not edit job rows by hand. Inspect the error, run the kill-switch, and report to the owner. Cancel/retry is an explicit operator action in the UI after review. |

Rules:

- Never edit product or media after staging without re-staging and
  re-approving.
- Never reuse a consumed bundle/revision for a new real post.
- Never dispatch the preserved Dec 23 job
  `f80e8dd5-3845-4b8b-8089-8755c98e5bd4` (see D-200 and D-197 Phase 4).
- Never send a fourth or extra post because a previous step succeeded.
- Stop the sequence on the first failure.

## E. Evidence template

Fill one row per post. Keep in the task record; do not commit secrets.

| Date/time UTC | Tehran time | Product | Draft revision | Bundle | Job ID | Scheduled | Completed | delivery_mode | Telegram message_id | Result | Operator notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-22T13:42:00Z | 17:12 | مانتو کتان صف اطلاع‌رسانی (`7f84624a-…`) | 5 | `social-bundle\|385b7bc1…` | `8490c8c0-…` | 13:42:00Z | 13:42:25Z | live | 8 | COMPLETED | canary 1/3 |
| 2026-12-22T13:47:00Z | 17:17 | مانتو کتان صف اطلاع‌رسانی (`7f84624a-…`) | 6 | `social-bundle\|e60050d5…` | `38586e39-…` | 13:47:00Z | 13:47:02Z | live | 9 | COMPLETED | canary 2/3 |
| 2026-12-22T13:52:00Z | 17:22 | مانتو کتان صف اطلاع‌رسانی (`7f84624a-…`) | 7 | `social-bundle\|a3154d57…` | `06687386-…` | 13:52:00Z | 13:52:02Z | live | 10 | COMPLETED | canary 3/3 |

Full canary record: DECISIONS.md D-200.

## F. Persistent scheduler — future design note (NOT implemented)

**Status: design only. A persistent scheduler is not implemented or enabled.**

- **Why manual mode stays first.** Each real post is a separate owner decision.
  The one-shot runner keeps the stop point in the operator's hands and avoids a
  loop that could claim and send while the owner is not watching. Manual mode
  stays the only supported mode until every acceptance test below passes.
- **Proposed service.** A long-running runner started by a process manager,
  systemd unit or PM2 app (chosen when the final deployment target is fixed).
  It should reuse the existing dispatch endpoint and worker, not add a second
  send path. The current `commerce/scripts/dispatch-social-jobs.mjs --once` is
  the reference client.
- **Secure token storage.** Token in the platform secret store or a mode-600
  file outside the repository; injected as an environment variable at start;
  never in `.env` in git, logs, argv or documents. Rotate by restart.
- **Single-instance lock.** A lock file or database advisory lock prevents two
  runners claiming at the same time. A lock held by a dead process must expire.
- **Polling interval.** Fixed short interval (for example 30–60 s) so
  `SLOT_GRACE` still has margin; no busy loop.
- **Health and status visibility.** The runner reports last run time, claimed
  and completed counts, and current queue depth. Queue depth and stuck jobs show
  in `/admin/social` and `/admin/jobs`.
- **Alerting.** `FAILED` and dead-letter jobs create an operational alert using
  the existing `operational_alert` path. No alert text contains secrets.
- **Kill-switch.** Setting `TELEGRAM_LIVE_ENABLED=false` and
  `INSTAGRAM_LIVE_ENABLED=false` stops live sends without stopping the process;
  stopping the process is the second switch. Token removal is the third.
- **Log retention without secrets.** Structured logs keep job ID, channel,
  status and error code only; token, chat secret and message body are excluded;
  bounded retention period with rotation.
- **Rollback to manual mode.** Stop the persistent process and go back to the
  one-shot runner (§C). No data or bundle changes are needed.
- **Acceptance tests before activation.** Single-claim under concurrency;
  no claim of an already completed/cancelled job; `SLOT_PASSED` and
  `SNAPSHOT_DRIFT` refusal; lock recovery after a crash; kill-switch stops live
  sends; alert on `FAILED`; logs contain no secrets; a full mock-mode run; and a
  final owner sign-off before any live activation.

## G. PRODUCT_CATALOG_PILOT — 2026-12-22 (D-201, completed)

Six real-photo women's manteau products were added to the local harness as
`DRAFT` (not publicly purchasable) through the normal catalog services. No
social draft, staged revision, approval, publish job, Telegram/Instagram post or
scheduler action was created for them. Both live flags stayed false.

All six primary images are real photographs downloaded from Wikimedia Commons
(Museum Rotterdam collection photographs), not AI-generated and not hotlinked.
They were stored through the existing local media mechanism under
gitignored `commerce/.media-data/products/sha256/…`, one unique photo per
product; the test image `3d4fd502-78ee-416a-b84d-75b4fc09bae6` was not used.
All six use **CC BY-SA 3.0** (commercial use allowed; credit the author and link
the license; the resized/re-encoded stored file is an adaptation under the same
license). Owner must show attribution before any public publication.

| # | Product ID | Title | Status | Price (تومان) | Stock / variants | Source page / direct image URL | Author / license | Downloaded dims, SHA-256 | Stored JPEG dims, SHA-256 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `2f6e1cf2-ef6e-4230-a4d4-65916d67c453` | مانتو تابستانی نخی | DRAFT | 1,680,000 | S:4, M:6, L:3 | https://commons.wikimedia.org/wiki/File:Mantel_van_wit-cr%C3%A8me_katoenen_damast_met_wit_lakleer_biezen_en_garnering,_dubbele_rij_knopen,_%E2%80%9CCargelli%E2%80%9D,_objectnr_61935.JPG — https://upload.wikimedia.org/wikipedia/commons/5/58/Mantel_van_wit-cr%C3%A8me_katoenen_damast_met_wit_lakleer_biezen_en_garnering%2C_dubbele_rij_knopen%2C_%E2%80%9CCargelli%E2%80%9D%2C_objectnr_61935.JPG | Cargelli / CC BY-SA 3.0 | `summer-cotton.orig.jpg` 1920x2885, `72108e6af26d87faeab51f6a8eb09c7bfa6663d2617f6707d478fdff49921758` | 1198x1800, `7e512a20a1ab3c68b4116f78ac3268331b789e76ba69458022a86fee435c637c` |
| 2 | `244a3313-405d-4ec5-909e-fdc15eb01266` | مانتو کمر بسته کتان | DRAFT | 1,890,000 | S:3, M:5, L:2 | https://commons.wikimedia.org/wiki/File:Trenchcoat_van_cr%C3%A8mekleurig_katoen_met_ingeweven_bloemmotief_en_los_ceintuur,_%E2%80%9CMARGIT_BRANDT%E2%80%9D,_objectnr_68768-1-2(1).JPG — https://upload.wikimedia.org/wikipedia/commons/d/d2/Trenchcoat_van_cr%C3%A8mekleurig_katoen_met_ingeweven_bloemmotief_en_los_ceintuur%2C_%E2%80%9CMARGIT_BRANDT%E2%80%9D%2C_objectnr_68768-1-2%281%29.JPG | Brandt & Salling / CC BY-SA 3.0 | `belted-trench.orig.jpg` 2848x4288, `7e54d5f26605117e083a1e447d251a4e30089bc82c86cf3411fbfae4062eb0b1` | 1196x1800, `8494e07668cd399c22123aa91496ff9fe0f392868d1d8942b1aea1eb390bbfe6` |
| 3 | `df391018-ccc5-4380-aa8e-90fb88bc0cc7` | مانتو مجلسی مشکی | DRAFT | 2,450,000 | S:2, M:4, L:2 | https://commons.wikimedia.org/wiki/File:Zwarte_moir%C3%A9_damesmantel,_objectnr_68790(1).JPG — https://upload.wikimedia.org/wikipedia/commons/d/d8/Zwarte_moir%C3%A9_damesmantel%2C_objectnr_68790%281%29.JPG | Museum Rotterdam / CC BY-SA 3.0 | `black-formal.orig.jpg` 2848x4288, `b9d7b85512a71630a5773a371f7af3d8729070558aa41b079f5dfa03d3891ea1` | 1196x1800, `ffe0d932b35f840bbc2059856e0dca3d7f1b3ce2a570bbd968954d94e26c4eb6` |
| 4 | `a1ad48b9-5467-4d55-a722-54bc84c483c4` | مانتو بلند چهارخانه | DRAFT | 2,290,000 | S:3, M:4, L:3 | https://commons.wikimedia.org/wiki/File:Mantel,_lange_jas_van_beige_wol_met_donker-_en_lichtblauwe_ingeweven_ruiten,_objectnr_79293-1-2(1).JPG — https://upload.wikimedia.org/wikipedia/commons/b/b9/Mantel%2C_lange_jas_van_beige_wol_met_donker-_en_lichtblauwe_ingeweven_ruiten%2C_objectnr_79293-1-2%281%29.JPG | Anthony Charles Koupy / CC BY-SA 3.0 | `long-plaid.orig.jpg` 1920x2891, `e429feb38ae157a984fe716c5074ff648f0e6fa67411aeef5357d4ab1482986a` | 1195x1800, `d4386ac54e9710a40db7bb9ec0aa80827cd58c48b4611364581ea7b91da1f8ec` |
| 5 | `20b8574a-acec-41f8-9948-e9a09f613fb7` | مانتو کوتاه سرمه‌ای | DRAFT | 1,950,000 | S:4, M:5, L:2 | https://commons.wikimedia.org/wiki/File:Donkerblauwe_damesmantel,_objectnr_68801-1-2(1).JPG — https://upload.wikimedia.org/wikipedia/commons/8/89/Donkerblauwe_damesmantel%2C_objectnr_68801-1-2%281%29.JPG | Museum Rotterdam / CC BY-SA 3.0 | `short-navy.orig.jpg` 1920x2891, `ef4ea1686017f7fea8b6b83b4e54a49d545412dc5ab98ccfd9935030937992ec` | 1195x1800, `a5f94708b5fc91004296ec18363955f8c0aa1c0f2f27741865754613ad1c7369` |
| 6 | `002e5049-1b36-4e35-b1fb-ecbce03fa380` | مانتو تویید قهوه‌ای | DRAFT | 2,150,000 | S:3, M:6, L:4 | https://commons.wikimedia.org/wiki/File:Bruine_tweedachtige_damesmantel,_objectnr_68770(1).JPG — https://upload.wikimedia.org/wikipedia/commons/f/f0/Bruine_tweedachtige_damesmantel%2C_objectnr_68770%281%29.JPG | Da Maestro / CC BY-SA 3.0 | `brown-tweed.orig.jpg` 2848x4288, `ac98bbb95aaeaef0ad6fd5b8e6bbd0c5daf02398a2c146cba34428dd6524382d` | 1196x1800, `8872414786bfb67b4270e2a743c2d68a9cd048b4994d63745c7787493dd2058b` |

Stored files (gitignored, not committed):
`commerce/.media-data/products/sha256/7e/7e512a20…jpg`,
`84/8494e076…jpg`, `ff/ffe0d932…jpg`, `d4/d4386ac5…jpg`, `a5/a5f94708…jpg`,
`88/88724147…jpg`; each also has a generated WebP thumbnail in the same store.
Colours/fabrics/seasons follow the visual inspection and source object metadata;
price/stock/S·M·L variants are pilot catalog entries. The "linen manteau" slot
was replaced by «مانتو تویید قهوه‌ای» because no suitable freely reusable modern
linen photograph was available.

**Existing product correction:** `7f84624a-bf7c-445c-80cb-24af597ff420` title is
now «مانتو کتان»; the test description was replaced with factual fields (کتان،
مشکی، سایز S، قیمت ۱٬۸۵۰٬۰۰۰ تومان). Price 1,850,000, stock S:25, SKU
`P6-BLK-S`, slug `manto-notify-p6`, image
`3d4fd502-78ee-416a-b84d-75b4fc09bae6`, consumed draft revision 7 and all
ledger/jobs are unchanged.

**No social action:** no Telegram/Instagram draft, approval, schedule or post
was created; the canary copy was not reused; both live flags remain false.

## H. OLD_JOB_CLEANUP — preserved Dec 23 job cancelled (2026-12-22, D-201)

- **Job ID:** `f80e8dd5-3845-4b8b-8089-8755c98e5bd4`.
- **Pre-cancellation verification:** PENDING, TELEGRAM, attempts 0,
  delivery_mode null, scheduled `2026-12-23T09:00:00Z`, bundle
  `social-bundle|543d543ff79fdac0a9b79cef6e0269e4`, product
  `7f84624a-bf7c-445c-80cb-24af597ff420`, `updated_at`
  `2026-12-21T10:15:13.893Z`. Matched exactly before any write; never dispatched.
- **Cancellation:** through the guarded `cancelSocialPublication` service (the
  `/admin/social` cancel path) at `2026-12-22T15:02:34.028Z` (18:32 Tehran).
- **Post-cancellation state:** `CANCELLED` (terminal), `attempts=0`,
  `delivery_mode IS NULL`, same scheduled time/bundle, `updated_at` equal to the
  cancellation time. Cancelled once only.
- **Evidence:** ledger `events.json` mentions the job 0 times before and 0 times
  after; `social_post_outbox` count 0; no published Telegram record and no new
  `message_id`. The three canary jobs remain `COMPLETED` live with message_ids
  8, 9, 10; other historical jobs unchanged.
- **Note:** the §D rule against dispatching this job remains historical record;
  the job is now cancelled and cannot be claimed by the worker.


## I. Batch evidence — 2026-12-22 (D-202, owner-authorized)

Owner authorized exactly **7 real Telegram posts** to the confirmed channel, one
per existing product, at 2-minute slots; Instagram disabled; stop on first
failure. The 6 DRAFT pilot products were published through the normal product
flow first; the existing product remained PUBLISHED. T0
`2026-12-22T15:38:00Z` (19:08 Tehran); first scheduling call at
`15:38:00.662Z`; a validation retry created jobs 2–7 at `15:39:28Z`; slots
were not shifted.

| # | Slot Tehran | Product | Draft rev | Job ID | Completed UTC | delivery_mode | message_id | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-22 19:10 Tehran | مانتو کتان (`7f84624a-bf7c-445c-80cb-24af597ff420`) | 9 | `955c8849-68f3-4e3a-95c9-125debac8015` | 2026-12-22T15:41:01.863Z | `live` | 11 | COMPLETED |
| 2 | 2026-12-22 19:12 Tehran | مانتو تابستانی نخی (`2f6e1cf2-ef6e-4230-a4d4-65916d67c453`) | 2 | `adb27943-2173-475e-8ec7-993dc0a24b3c` | 2026-12-22T15:42:15.159Z | `live` | 12 | COMPLETED |
| 3 | 2026-12-22 19:14 Tehran | مانتو کمر بسته کتان (`244a3313-405d-4ec5-909e-fdc15eb01266`) | 2 | `a8ca2084-2fb6-43f6-87bc-1bb0028484b8` | 2026-12-22T15:44:06.219Z | `live` | 13 | COMPLETED |
| 4 | 2026-12-22 19:16 Tehran | مانتو مجلسی مشکی (`df391018-ccc5-4380-aa8e-90fb88bc0cc7`) | 2 | `9d1096f0-b990-4368-a331-612076ae8111` | 2026-12-22T15:46:05.227Z | `live` | 14 | COMPLETED |
| 5 | 2026-12-22 19:18 Tehran | مانتو بلند چهارخانه (`a1ad48b9-5467-4d55-a722-54bc84c483c4`) | 2 | `9fd082f5-0492-4c03-9fd8-dfad9e07f6d6` | 2026-12-22T15:48:05.972Z | `live` | 15 | COMPLETED |
| 6 | 2026-12-22 19:20 Tehran | مانتو کوتاه سرمه‌ای (`20b8574a-acec-41f8-9948-e9a09f613fb7`) | 2 | `e3231f3c-c790-47a4-a898-30a9cbe608e3` | 2026-12-22T15:50:07.324Z | `live` | 16 | COMPLETED |
| 7 | 2026-12-22 19:22 Tehran | مانتو تویید قهوه‌ای (`002e5049-1b36-4e35-b1fb-ecbce03fa380`) | 2 | `90ed107e-600e-4b0b-b63e-9750fec3e94e` | 2026-12-22T15:52:05.717Z | `live` | 17 | COMPLETED |

All 7 jobs are `COMPLETED`, `delivery_mode='live'`, `attempts=0`, with
Telegram message IDs 11–17. No eighth post was sent; no Instagram job exists;
no PENDING/RUNNING job remains. Final copy and attributions for each post are
recorded in `DECISIONS.md` D-202. Attribution was included for the six
Wikimedia/CC BY-SA 3.0 pilot images; the existing image had no recorded
attribution and was omitted. Post 1 copy uses visible colour «آبی» (primary
image) instead of catalog colour «مشکی»; post 3 uses verified fabric «نخ (پنبه)».

**Kill-switch:** temporary live server stopped; normal mock server restored on
`127.0.0.1:13002`; `/healthz` 200; mock banner active; both live flags false;
temp dispatch token file deleted; tokenless dispatch 503
`SOCIAL_DISPATCH_NOT_CONFIGURED`; no scheduler running; DB only 55431. Preserved
Dec 23 job remains `CANCELLED`, attempts 0, delivery_mode null; the three
previous canary jobs remain live with message IDs 8, 9, 10.

## J. Website and Telegram order buttons (D-203)

Every Telegram product post now carries up to two real Telegram
`reply_markup.inline_keyboard` URL buttons below the photo/caption (never
caption text URLs):

| Position | Label | Exact destination |
| --- | --- | --- |
| 1 (website) | `🛍️ خرید از سایت` | `${PUBLIC_SITE_URL}/products/<URL-encoded slug>` |
| 2 (Telegram order) | `💬 سفارش در تلگرام` | `https://t.me/<TELEGRAM_ADMIN_USERNAME>` |

**Configuration (environment only, never hard-coded):**

- `PUBLIC_SITE_URL` — HTTPS public storefront domain. Trailing slashes are
  normalized, path prefixes are kept, and the button always points at the
  product's `/products/<slug>` route, never the homepage. `localhost`,
  loopback/private IPs, IP literals and `.local`/`.internal` hosts are refused.
  Missing/invalid omits only the website button with a Persian warning; the
  post still succeeds.
- `TELEGRAM_ADMIN_USERNAME` — the shop admin's Telegram username. A leading
  `@` is normalized away; 5–32 characters, starts with a letter, letters,
  digits and underscore only. Missing/invalid omits only the Telegram order
  button with a Persian warning; the post still succeeds.
- `SOCIAL_STORE_BASE_URL` — legacy fallback for the site URL, used only when
  `PUBLIC_SITE_URL` is empty and validated by the same public-HTTPS rule. Set
  `PUBLIC_SITE_URL` for new sessions.

**Preview and restaging:** the Telegram draft page shows both labels and exact
URLs, any configuration warning, the mock/live delivery distinction, and the
restaging note. The workspace also shows the config warnings. The buttons are
part of the staged bundle (`bundle_key`): if either variable changes after
staging, the old approval no longer matches the rebuilt bundle and scheduling
refuses with `CONFLICT`. Re-stage and re-approve for the new config before
scheduling. Historical bundles/jobs without buttons remain valid and unchanged;
the Telegram/Instagram drafts and jobs with message IDs 8–17 were not touched.

**Mock and live:** mock sends record `reply_markup.inline_keyboard` locally and
send nothing; live photo/text sends carry the keyboard as multipart JSON
`reply_markup`. Instagram payload is untouched and remains disabled.

**No canary sent in D-203:** implementation and local verification only. Both
live flags stayed false, no scheduler was started, and no real Telegram post
was sent. Before any canary, the owner must confirm the real
`PUBLIC_SITE_URL`, the real `TELEGRAM_ADMIN_USERNAME`, the exact test product
and the exact scheduled time; then follow §B–§C and stop on the first failure.


## K. Visual button canary — D-204 (2026-12-22, completed)

Exactly 3 live Telegram test posts were sent with the new inline buttons and
the normal manual flow. No fourth post was sent; no deploy was run; Instagram
stayed disabled. The owner visual check on the 3 newest posts (message IDs
18, 19, 20) is the final client-side confirmation.

**TEST-ONLY placeholder configuration (NOT production):** for this canary
window only, the live server used:

- `PUBLIC_SITE_URL=https://example.com`
- `TELEGRAM_ADMIN_USERNAME=@shoplifske`

`example.com` is a reserved placeholder and does not open the real shop;
`@shoplifske` is the known channel identity, not necessarily the admin PV.
The placeholders were held only in the live server process environment, were
never written to `commerce/.env` or tracked config, and were absent from the
normal server after the kill-switch.

### Slots and evidence

T0 `2026-12-22T16:45:00.000Z` (20:15 Tehran); the scheduling script recorded
`schedulingStartedAt = 2026-12-22T16:44:59.977Z` (23 ms before the planned
instant due to timer resolution).

| # | Product | Draft rev | Job ID | Slot UTC / Tehran | Completed UTC | Telegram message_id | Status | Buttons verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | مانتو کتان (`7f84624a-bf7c-445c-80cb-24af597ff420`) | 10 (`22651cc8-05a8-4e7c-9f41-e545bc108114`) | `d01a6442-a0bd-447a-846c-81ce00ecc987` | 16:47Z / 20:17 | 16:47:03.975Z | **18** | COMPLETED / live / attempts 0 | Yes — ledger payload |
| 2 | مانتو کمر بسته کتان (`244a3313-405d-4ec5-909e-fdc15eb01266`) | 3 (`6e503271-24fc-4039-900f-0c9f1aa38be2`) | `2bafe535-b2ff-4827-93d8-26f00d6807d7` | 16:49Z / 20:19 | 16:49:04.539Z | **19** | COMPLETED / live / attempts 0 | Yes — ledger payload |
| 3 | مانتو مجلسی مشکی (`df391018-ccc5-4380-aa8e-90fb88bc0cc7`) | 3 (`c4809a34-ccec-4ce5-9043-b7e71b205e00`) | `0644eecc-7f54-4f82-8dc9-fddd9be28961` | 16:51Z / 20:21 | 16:51:03.465Z | **20** | COMPLETED / live / attempts 0 | Yes — ledger payload |

Each product's existing Telegram draft was advanced to a NEW revision, the
previous approved D-202 copy was reused with «تست دکمه‌های خرید» inserted
after the title, and the existing primary image was used. Each one-shot runner
pass reported `claimed=1 completed=1`.

Actual TEST-ONLY button URLs:

| # | Website button | Telegram order button |
| --- | --- | --- |
| 1 | `🛍️ خرید از سایت` → `https://example.com/products/manto-notify-p6` | `💬 سفارش در تلگرام` → `https://t.me/shoplifske` |
| 2 | `🛍️ خرید از سایت` → `https://example.com/products/pilot-manto-kamar-baste-katan` | `💬 سفارش در تلگرام` → `https://t.me/shoplifske` |
| 3 | `🛍️ خرید از سایت` → `https://example.com/products/pilot-manto-majlesi-meshki` | `💬 سفارش در تلگرام` → `https://t.me/shoplifske` |

Pre-send preview checks with the temporary mock server (placeholders,
`TELEGRAM_LIVE_ENABLED=false`) showed the mock banner, no config warnings,
both labels/URLs in order, the marker copy, and the restage note on all three
draft pages. The staged snapshots and the ledger link/publish payloads carried
the same exact `inline_keyboard`. No direct Telegram API call was made; no
Telegram `getMessage`/menu read was performed, so the owner's visual check is
the final client-side confirmation.

### Live window and kill-switch

- Live server window used `TELEGRAM_LIVE_ENABLED=true`,
  `INSTAGRAM_LIVE_ENABLED=false`, the two placeholders, and a throwaway
  `SOCIAL_JOBS_DISPATCH_TOKEN` from a mode-600 temp file outside the repo
  (`/tmp/social_dispatch_token.txt`), deleted afterwards. `/healthz` 200;
  Telegram-only live banner; button preview visible; unauthenticated dispatch
  returned 401 and claimed nothing.
- Kill-switch: live server stopped; normal mock server restarted from `.env`
  on `127.0.0.1:13002`; token file deleted; `/healthz` 200; mock banner;
  both `.env` live flags `false`; placeholders and token absent from `.env`;
  tokenless dispatch 503 `SOCIAL_DISPATCH_NOT_CONFIGURED`; no persistent
  scheduler; DB only `127.0.0.1:55431/commerce_smoke`.
- Final DB: 17 jobs total (14 historical + exactly 3 new), 0 active; new jobs
  `COMPLETED`/`live`/attempts 0 with message IDs 18, 19, 20; preserved Dec 23
  job digest unchanged; historical message IDs 8–17 untouched; Instagram
  stayed disabled with its existing historical mock job untouched. Exactly 3
  new posts, no fourth.

### Owner visual check

Open the 3 newest Telegram posts (message IDs 18, 19, 20) and confirm both
buttons appear below each post and are clickable: `🛍️ خرید از سایت` first and
`💬 سفارش در تلگرام` second. The website links intentionally open
`example.com` placeholders for now.

### Next production gate

Deploy the storefront publicly, replace the placeholders with the real
`PUBLIC_SITE_URL` and real admin Telegram username, re-stage/re-approve any
affected drafts (the buttons are part of the bundle key), and run a separate
owner-approved real-button canary. Do not treat the placeholder values as
production configuration.