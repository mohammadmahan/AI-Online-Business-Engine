import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { createCommerceDb, type CommerceDb } from '@/db';
import { createMemoryRepository } from '@/server/repository-memory';
import {
  createPostgresRepository,
  type CommerceRepository,
} from '@/server/repository';

/**
 * D-198 Milestone 2 — operational alerts against REAL PostgreSQL.
 *
 * The unit suite proves the service rules on the in-memory double; this suite
 * proves the STORAGE properties only a database can enforce:
 *
 *  - migration `0016_operational_alerts` creates the closed enums, the table,
 *    the partial unique index and the CHECK constraints;
 *  - the upsert keeps ONE open row per failure key and increments occurrences
 *    while preserving the first `created_at`;
 *  - resolving is explicit, conditional and frees the key for a new open row;
 *  - the in-memory double answers the same sequence as PostgreSQL (parity).
 *
 * Target is the disposable loopback harness (`docker-compose.db.yml`). An absent
 * or non-loopback `COMMERCE_DATABASE_URL` skips fail-closed, and the schema is
 * dropped and the COMMITTED migrations re-applied so every run starts empty.
 */

const HARNESS_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function skipReason(): string | undefined {
  if (!HARNESS_URL) {
    return 'COMMERCE_DATABASE_URL not set — live operational-alert suite skipped (fail-closed)';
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

const T0 = new Date('2026-12-21T09:00:00.000Z');
const T1 = new Date('2026-12-21T09:05:00.000Z');
const T2 = new Date('2026-12-21T09:10:00.000Z');

function input(overrides: Partial<Parameters<CommerceRepository['recordOperationalAlert']>[0]> = {}) {
  return {
    kind: 'PAYMENT_VERIFICATION_FAILED' as const,
    severity: 'CRITICAL' as const,
    dedupeKey: 'payment:order-live-1:AMOUNT_MISMATCH',
    metadata: {
      orderId: 'order-live-1',
      failureCode: 'AMOUNT_MISMATCH',
      source: 'SIGNED_WEBHOOK',
    },
    ...overrides,
  };
}

describe(
  'D-198 Milestone 2 — operational alerts (live PostgreSQL)',
  { skip: skipReason() },
  () => {
    let pool!: Pool;
    let db!: CommerceDb;
    let repo!: CommerceRepository;

    async function sqlState(run: () => Promise<unknown>): Promise<string> {
      try {
        await run();
      } catch (error) {
        let current: unknown = error;
        for (let depth = 0; depth < 6 && typeof current === 'object' && current !== null; depth += 1) {
          const candidate = current as { code?: unknown; cause?: unknown };
          if (typeof candidate.code === 'string' && /^[0-9A-Z]{5}$/.test(candidate.code)) {
            return candidate.code;
          }
          current = candidate.cause;
        }
        return 'unknown';
      }
      assert.fail('the database ACCEPTED a write the schema must refuse');
    }

    before(async () => {
      const handle = createCommerceDb(HARNESS_URL as string);
      pool = handle.pool;
      db = handle.db;
      repo = createPostgresRepository(db);

      await pool.query('drop schema if exists "commerce" cascade');
      const journal = await pool.query<{ schema: string; table: string }>(
        `select schemaname as schema, tablename as table from pg_tables
          where tablename = '__drizzle_migrations' order by schemaname limit 1`,
      );
      const found = journal.rows[0];
      if (found) {
        await pool.query(`delete from "${found.schema}"."${found.table}"`);
      }
      assert.ok(existsSync(`${MIGRATIONS_FOLDER}/meta/_journal.json`));
      await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
      await pool.query('truncate table commerce.operational_alerts');
    });

    beforeEach(async () => {
      await pool.query('truncate table commerce.operational_alerts');
    });

    after(async () => {
      await pool.end();
    });

    it('dedupes one open alert per key, preserves createdAt and updates metadata', async () => {
      const first = await repo.recordOperationalAlert(input(), T0);
      assert.equal(first.kind, 'PAYMENT_VERIFICATION_FAILED');
      assert.equal(first.severity, 'CRITICAL');
      assert.equal(first.status, 'OPEN');
      assert.equal(first.occurrences, 1);
      assert.equal(first.createdAt.toISOString(), T0.toISOString());
      assert.equal(first.lastOccurredAt.toISOString(), T0.toISOString());
      assert.equal(first.resolvedAt, null);

      const second = await repo.recordOperationalAlert(
        input({
          metadata: {
            orderId: 'order-live-1',
            failureCode: 'AMOUNT_MISMATCH',
            source: 'BROWSER_RETURN',
          },
        }),
        T1,
      );
      assert.equal(second.id, first.id);
      assert.equal(second.occurrences, 2);
      assert.equal(second.createdAt.toISOString(), T0.toISOString());
      assert.equal(second.lastOccurredAt.toISOString(), T1.toISOString());
      assert.equal(second.metadata.source, 'BROWSER_RETURN');

      const { rows } = await pool.query<{ n: number }>(
        `select count(*)::int as n from commerce.operational_alerts
          where status = 'OPEN' and dedupe_key = $1`,
        ['payment:order-live-1:AMOUNT_MISMATCH'],
      );
      assert.equal(rows[0]?.n, 1);
      assert.equal(await repo.countOpenOperationalAlerts(), 1);
    });

    it('resolves only explicitly, conditionally and allows a fresh open row later', async () => {
      const first = await repo.recordOperationalAlert(
        input({ dedupeKey: 'social-job:job-live-resolve', kind: 'SOCIAL_JOB_DEAD_LETTER', severity: 'WARNING' }),
        T0,
      );
      assert.equal(await repo.resolveOperationalAlert(first.id, T1), true);
      assert.equal(await repo.resolveOperationalAlert(first.id, T2), false);

      const { rows } = await pool.query<{
        status: string;
        resolved_at: Date | null;
        updated_at: Date;
      }>(
        `select status, resolved_at, updated_at from commerce.operational_alerts where id = $1`,
        [first.id],
      );
      assert.equal(rows[0]?.status, 'RESOLVED');
      assert.equal(rows[0]?.resolved_at?.toISOString(), T1.toISOString());
      assert.equal(rows[0]?.updated_at.toISOString(), T1.toISOString());

      const reopened = await repo.recordOperationalAlert(
        input({ dedupeKey: 'social-job:job-live-resolve', kind: 'SOCIAL_JOB_DEAD_LETTER', severity: 'WARNING' }),
        T2,
      );
      assert.notEqual(reopened.id, first.id);
      assert.equal(reopened.occurrences, 1);
      assert.equal(await repo.countOpenOperationalAlerts(), 1);
    });

    it('reads open alerts newest-first with a limit and matches the in-memory double', async () => {
      await pool.query('truncate table commerce.operational_alerts');
      const memory = createMemoryRepository();
      for (const [index, key] of ['a', 'b', 'c'].entries()) {
        const at = new Date(T0.getTime() + index * 60_000);
        const alert = input({
          dedupeKey: `payment:order-${key}:VERIFICATION_FAILED`,
          metadata: { orderId: `order-${key}`, failureCode: 'VERIFICATION_FAILED' },
        });
        await repo.recordOperationalAlert(alert, at);
        await memory.recordOperationalAlert(alert, at);
      }

      const postgresRows = await repo.listOpenOperationalAlerts(2);
      const memoryRows = await memory.listOpenOperationalAlerts(2);
      assert.deepEqual(
        postgresRows.map((row) => row.dedupeKey),
        memoryRows.map((row) => row.dedupeKey),
      );
      assert.deepEqual(
        postgresRows.map((row) => row.dedupeKey),
        [
          'payment:order-c:VERIFICATION_FAILED',
          'payment:order-b:VERIFICATION_FAILED',
        ],
      );
      assert.equal(await repo.countOpenOperationalAlerts(), 3);
      assert.equal(await memory.countOpenOperationalAlerts(), 3);
      assert.equal(
        await repo.resolveOperationalAlert('00000000-0000-4000-8000-000000000000', T2),
        false,
      );
    });

    it('refuses invalid enum values, non-object metadata and inconsistent resolution', async () => {
      await pool.query('truncate table commerce.operational_alerts');

      assert.equal(
        await sqlState(() =>
          pool.query(
            `insert into commerce.operational_alerts (kind, severity, dedupe_key)
             values ('UNKNOWN_ALERT', 'WARNING', 'key-invalid-kind')`,
          ),
        ),
        '22P02',
      );
      assert.equal(
        await sqlState(() =>
          pool.query(
            `insert into commerce.operational_alerts (kind, severity, dedupe_key)
             values ('SOCIAL_JOB_DEAD_LETTER', 'FATAL', 'key-invalid-severity')`,
          ),
        ),
        '22P02',
      );
      assert.equal(
        await sqlState(() =>
          pool.query(
            `insert into commerce.operational_alerts (kind, severity, dedupe_key, metadata)
             values ('SOCIAL_JOB_DEAD_LETTER', 'WARNING', 'key-bad-metadata', '[]'::jsonb)`,
          ),
        ),
        '23514',
      );
      assert.equal(
        await sqlState(() =>
          pool.query(
            `insert into commerce.operational_alerts (kind, severity, dedupe_key, status, resolved_at)
             values ('SOCIAL_JOB_DEAD_LETTER', 'WARNING', 'key-bad-resolution', 'RESOLVED', null)`,
          ),
        ),
        '23514',
      );
      assert.equal(
        await sqlState(() =>
          pool.query(
            `insert into commerce.operational_alerts (kind, severity, dedupe_key, status, resolved_at)
             values ('SOCIAL_JOB_DEAD_LETTER', 'WARNING', 'key-bad-open', 'OPEN', now())`,
          ),
        ),
        '23514',
      );
      assert.equal(await repo.countOpenOperationalAlerts(), 0);
    });
  },
);
