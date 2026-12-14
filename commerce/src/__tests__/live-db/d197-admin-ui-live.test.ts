import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { promisify } from 'node:util';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { SocialPublishPanel } from '@/components/admin/social-publish-panel';
import {
  SocialPublishQueue,
  type SocialQueueJob,
} from '@/components/admin/social-publish-queue';
import {
  EMPTY_SCHEDULE_FIELDS,
  SocialScheduleFields,
  formatTehranInstant,
  schedulePreview,
  tehranWallTimeToUtc,
  type ScheduleFieldValues,
} from '@/components/admin/social-publish-schedule';
import { createCommerceDb } from '@/db';
import { categories } from '@/db/schema';
import {
  SOCIAL_PUBLISH_JOB_STATUSES,
  toSocialPublishJobView,
} from '@/lib/social-schedule';
import { validProductPayload } from '@/lib/validation.fixtures';
import { createPostgresRepository, type CommerceRepository } from '@/server/repository';
import { createProduct } from '@/server/services/products';
import {
  listSocialPublications,
  scheduleSocialPublication,
} from '@/server/services/social-schedule';
import {
  createLedgerSocialJobDispatcher,
  type SocialPublishRunner,
} from '@/server/social-job-dispatch';
import type { SocialPublishResult } from '@/server/social-publish';
import { handleSocialJobDispatchRequest } from '@/server/social-jobs/dispatch-endpoint';

/**
 * D-197 — the Admin social-publish workflow against the LIVE local harness.
 *
 * This closes the "Unverified" line in `TODO.md` without a human in a browser:
 *
 *  1. the REAL committed migrations (including `0011_secret_komodo.sql`) are
 *     applied to a clean `commerce` schema in the disposable PostgreSQL 16
 *     container of `docker-compose.db.yml`;
 *  2. the Admin panel and its schedule/queue sections are rendered headlessly
 *     with React's server renderer, using rows read from the REAL Postgres
 *     repository;
 *  3. the REAL runner (`npm run scheduler:social-jobs -- --once`) is executed
 *     over loopback HTTP against the REAL token-gated endpoint and the REAL
 *     Postgres queue, and the row is asserted to move `PENDING` → `COMPLETED`.
 *
 * Only the send is mocked: the dispatcher is `createLedgerSocialJobDispatcher`
 * with an injected ledger that holds one APPROVED publication and returns a
 * `PUBLISHED` receipt. No provider, credential, child process or live message
 * exists on the send path. A missing `COMMERCE_DATABASE_URL`, or a non-loopback
 * one, skips the whole suite by name — a target is never guessed.
 */

const HARNESS_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const TOKEN = 'd197-live-admin-ui-token';
const execFileAsync = promisify(execFile);

function skipReason(): string | undefined {
  if (!HARNESS_URL) {
    return 'COMMERCE_DATABASE_URL not set — D-197 live Admin UI suite skipped (no target is guessed; fail-closed)';
  }
  try {
    const target = new URL(HARNESS_URL);
    if (!LOOPBACK_HOSTS.has(target.hostname)) {
      return `COMMERCE_DATABASE_URL host "${target.hostname}" is not loopback — refusing to write to a non-local instance`;
    }
  } catch {
    return 'COMMERCE_DATABASE_URL is not a parseable URL — skipped';
  }
  return undefined;
}

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url));

const PRODUCT_SLUG = 'd197-live-admin-ui';

function scheduleValues(overrides: Partial<ScheduleFieldValues> = {}): ScheduleFieldValues {
  return {
    ...EMPTY_SCHEDULE_FIELDS,
    date: '2030-01-08',
    time: '09:00',
    ...overrides,
  };
}

function queueRows(jobs: Awaited<ReturnType<typeof listSocialPublications>>): SocialQueueJob[] {
  assert.equal(jobs.ok, true);
  if (!jobs.ok) {
    return [];
  }
  return jobs.jobs.map((job) => {
    const view = toSocialPublishJobView(job);
    return {
      id: view.id,
      channel: view.channel,
      scheduledAt: view.scheduledAt,
      status: view.status,
      currentIteration: view.currentIteration,
      repeatCount: view.repeatCount,
      intervalHours: view.intervalHours,
      lastError: view.lastError,
    };
  });
}

/** The injected D-196 ledger: one APPROVED publication on Telegram. */
function approvedLedger(productId: string): SocialPublishRunner {
  const channel = (status: string) => ({
    publish_key: status === 'PUBLISHED' ? 'tg' : 'tg',
    status,
    receipt: status === 'PUBLISHED' ? 7 : null,
    attempts: status === 'PUBLISHED' ? 1 : 0,
    last_outcome: status === 'PUBLISHED' ? 'ok' : '',
    errors: [],
  });
  return async (request) => {
    const action = (request as { action?: string }).action;
    if (action === 'status') {
      const result: SocialPublishResult = {
        ok: true,
        document: {
          product_id: productId,
          publications: [
            {
              bundle_id: 'bundle|d197-live',
              bundle_key: 'd197-live-key',
              state: 'APPROVED',
              approved: true,
              dispatched: false,
              snapshot: {},
              channels: {
                instagram: channel('NOT_STARTED'),
                telegram: channel('NOT_STARTED'),
              },
            },
          ],
        },
      };
      return result;
    }
    const result: SocialPublishResult = {
      ok: true,
      document: {
        bundle_id: 'bundle|d197-live',
        bundle_key: 'd197-live-key',
        state: 'DISPATCHED',
        already_dispatched: false,
        channels: {
          instagram: channel('NOT_STARTED'),
          telegram: channel('PUBLISHED'),
        },
      },
    };
    return result;
  };
}

describe(
  'D-197 Admin UI — live PostgreSQL workflow (disposable harness)',
  { skip: skipReason() },
  () => {
    let pool!: Pool;
    let repo!: CommerceRepository;
    let productId = '';
    let jobId = '';
    let childJobId = '';
    let server: Server | null = null;
    let endpointUrl = '';

    before(async () => {
      const handle = createCommerceDb(HARNESS_URL as string);
      pool = handle.pool;
      repo = createPostgresRepository(handle.db);

      await pool.query('drop schema if exists "commerce" cascade');
      await pool.query('drop schema if exists "drizzle" cascade');
      assert.ok(
        existsSync(`${MIGRATIONS_FOLDER}/meta/_journal.json`),
        `the committed migrations must be readable at ${MIGRATIONS_FOLDER}`,
      );
      await migrate(handle.db, { migrationsFolder: MIGRATIONS_FOLDER });

      // A product needs a category; the roadmap has no category CRUD, so the
      // fixture inserts one through the schema (the Phase 2 live suite does too).
      const [category] = await handle.db
        .insert(categories)
        .values({ name: 'مانتو', slug: 'd197-live', description: 'دستهٔ آزمایشی' })
        .returning({ id: categories.id });
      assert.ok(category, 'the category insert must return a row');
      if (!category) {
        throw new Error('fixture category was refused');
      }

      const payload = validProductPayload({
        categoryId: category.id,
        slug: PRODUCT_SLUG,
        variants: validProductPayload().variants.map((variant, index) => ({
          ...variant,
          sku: `${PRODUCT_SLUG}-${index}`,
        })),
      });
      const created = await createProduct(repo, payload, {
        NODE_ENV: 'development',
        MEDIA_PROVIDER: 'local',
        MEDIA_LOCAL_DIR: '/tmp/commerce-d197-live',
      });
      assert.equal(created.ok, true);
      if (!created.ok) {
        throw new Error('fixture product was refused');
      }
      productId = created.productId;
    });

    after(async () => {
      if (server !== null) {
        await new Promise<void>((resolve, reject) =>
          server?.close((error) => (error ? reject(error) : resolve())),
        );
      }
      await pool.end();
    });

    it('applies the committed migrations, including social_publish_jobs and its status values', async () => {
      const version = await pool.query<{ v: string }>('select version() as v');
      assert.match(version.rows[0]?.v ?? '', /PostgreSQL 16\./, 'expected a PostgreSQL 16 server');

      const table = await pool.query<{ n: string | null }>(
        `select to_regclass('commerce.social_publish_jobs')::text as n`,
      );
      assert.equal(table.rows[0]?.n, 'commerce.social_publish_jobs');

      const values = await pool.query<{ v: string }>(
        `select e.enumlabel as v
           from pg_type t
           join pg_enum e on e.enumtypid = t.oid
           join pg_namespace ns on ns.oid = t.typnamespace
          where ns.nspname = 'commerce' and t.typname = 'social_publish_job_status'
          order by e.enumsortorder`,
      );
      assert.deepEqual(
        values.rows.map((row) => row.v),
        [...SOCIAL_PUBLISH_JOB_STATUSES],
      );

      const constraints = await pool.query<{ n: string }>(
        `select conname as n from pg_constraint
          where conrelid = 'commerce.social_publish_jobs'::regclass
            and contype = 'c'
          order by conname`,
      );
      assert.deepEqual(
        constraints.rows.map((row) => row.n),
        [
          'social_publish_jobs_failure_has_reason',
          'social_publish_jobs_interval_consistent',
          'social_publish_jobs_interval_range',
          'social_publish_jobs_iteration_range',
          'social_publish_jobs_repeat_range',
        ],
      );
    });

    it('renders the Admin panel and its schedule inputs with Tehran conversion and preview', () => {
      const panel = renderToStaticMarkup(
        createElement(SocialPublishPanel, { productId, images: [] }),
      );
      assert.equal(panel.includes('ارسال اکنون'), true);
      assert.equal(panel.includes('زمان‌بندی'), true);

      // Tehran 09:00 is UTC 05:30; the browser timezone never decides the send.
      const start = tehranWallTimeToUtc('2030-01-08', '09:00');
      assert.ok(start);
      assert.equal(start.toISOString(), '2030-01-08T05:30:00.000Z');

      const values = scheduleValues({ repeatValue: '3', intervalValue: '24', intervalUnit: 'hours' });
      const preview = schedulePreview(values, new Date('2029-12-01T00:00:00.000Z'));
      assert.ok(preview);
      assert.deepEqual(
        preview.occurrences.map((entry) => entry.toISOString()),
        ['2030-01-09T05:30:00.000Z', '2030-01-10T05:30:00.000Z'],
      );

      const html = renderToStaticMarkup(
        SocialScheduleFields({ values, occurrences: preview.occurrences, onChange: () => undefined }),
      );
      assert.equal(html.includes('data-schedule-date'), true);
      assert.equal(html.includes('data-schedule-time'), true);
      assert.equal(html.includes('data-schedule-preview'), true);
      assert.equal((html.match(/data-schedule-occurrence/g) ?? []).length, 2);
      assert.equal(html.includes(formatTehranInstant(preview.occurrences[0] as Date)), true);
    });

    it('shows the real queued job with a Persian PENDING badge and cancel control', async () => {
      // Three hours ago, so a schedule two hours later is already due.
      const now = new Date(Date.now() - 3 * 3_600_000);
      const dueAt = new Date(now.getTime() + 2 * 3_600_000);
      const scheduled = await scheduleSocialPublication(
        repo,
        productId,
        { channel: 'TELEGRAM', scheduledAt: dueAt, repeatCount: 2, intervalHours: 24 },
        now,
      );
      assert.equal(scheduled.ok, true);
      if (!scheduled.ok) return;
      jobId = scheduled.job.id;

      const rows = queueRows(await listSocialPublications(repo, productId));
      assert.equal(rows.length, 1);
      const html = renderToStaticMarkup(
        SocialPublishQueue({ jobs: rows, onCancel: () => undefined }),
      );
      assert.match(html, /data-testid="social-publish-queue"/);
      assert.equal(html.includes('data-job-status="PENDING"'), true);
      assert.equal(html.includes('در انتظار'), true);
      assert.equal(html.includes('تکرار 1 از 2'), true);
      assert.equal(html.includes('هر 24 ساعت'), true);
      assert.equal(html.includes(`data-cancel-job="${jobId}"`), true);
      assert.equal(html.includes(formatTehranInstant(rows[0]?.scheduledAt as string)), true);
    });

    it('runs the real scheduler runner against the due job and persists PENDING → COMPLETED', async () => {
      const dispatcher = createLedgerSocialJobDispatcher({
        runPublish: approvedLedger(productId),
      });

      server = createServer((request, response) => {
        void (async () => {
          const url = `http://127.0.0.1${request.url ?? '/'}`;
          const headers = new Headers();
          for (const [key, value] of Object.entries(request.headers)) {
            if (typeof value === 'string') {
              headers.set(key, value);
            }
          }
          const result = await handleSocialJobDispatchRequest(
            new Request(url, { method: request.method, headers }),
            { token: TOKEN, getRepository: () => repo, dispatcher },
          );
          response.statusCode = result.status;
          response.setHeader('content-type', 'application/json; charset=utf-8');
          response.end(await result.text());
        })().catch(() => {
          response.statusCode = 500;
          response.end('{"ok":false}');
        });
      });
      await new Promise<void>((resolve) => {
        server?.listen(0, '127.0.0.1', resolve);
      });
      const address = server.address() as AddressInfo;
      endpointUrl = `http://127.0.0.1:${address.port}/api/internal/social-jobs/dispatch`;

      // Async on purpose: the endpoint runs in THIS process, so blocking the
      // event loop with spawnSync would deadlock the runner against itself.
      let stdout = '';
      let stderr = '';
      let status = 0;
      try {
        const run = await execFileAsync(
          'npm',
          ['run', 'scheduler:social-jobs', '--', '--once'],
          {
            cwd: process.cwd(),
            timeout: 60_000,
            env: {
              ...process.env,
              SOCIAL_JOBS_DISPATCH_TOKEN: TOKEN,
              SOCIAL_JOBS_DISPATCH_URL: endpointUrl,
            },
          },
        );
        stdout = run.stdout;
        stderr = run.stderr;
      } catch (error) {
        const failure = error as { code?: number; stdout?: string; stderr?: string };
        status = typeof failure.code === 'number' ? failure.code : 1;
        stdout = failure.stdout ?? '';
        stderr = failure.stderr ?? '';
      }
      assert.equal(status, 0, `${stdout}\n${stderr}`);
      assert.match(stdout, /run ok/);
      assert.match(stdout, /claimed=1/);
      assert.match(stdout, /completed=1/);

      const parent = await repo.getSocialPublishJob(jobId);
      assert.equal(parent?.status, 'COMPLETED');

      const pending = await repo.listPendingSocialPublishJobs(productId);
      assert.equal(pending.length, 1, 'the recurrence handler must insert iteration 2');
      childJobId = pending[0]?.id as string;
      assert.equal(pending[0]?.parentJobId, jobId);
      assert.equal(pending[0]?.currentIteration, 2);

      const rows = queueRows(await listSocialPublications(repo, productId));
      const html = renderToStaticMarkup(
        SocialPublishQueue({ jobs: rows, onCancel: () => undefined }),
      );
      assert.equal(html.includes(`data-job="${jobId}"`), true);
      assert.equal(html.includes('منتشر شد'), true);
      assert.equal(html.includes(`data-job="${childJobId}"`), true);
      assert.equal(html.includes('در انتظار'), true);
      assert.equal(html.includes(`data-cancel-job="${childJobId}"`), true);
      assert.equal(html.includes(`data-cancel-job="${jobId}"`), false);
    });
  },
);
