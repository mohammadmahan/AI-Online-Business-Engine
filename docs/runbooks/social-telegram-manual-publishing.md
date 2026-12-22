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
- [ ] No unrelated due job exists that the runner could claim first.

## C. Publishing procedure

Run from the repository root unless a step says otherwise.

1. Open `http://127.0.0.1:13002/admin/social`.
2. Create or open the Telegram draft for the product.
3. Edit the copy and media in the workspace editor.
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
