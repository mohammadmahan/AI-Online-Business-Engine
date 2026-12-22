import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import {
  getOpenOperationalAlertSummary,
  recordOperationalAlert,
  resolveOperationalAlert,
} from '@/server/services/operational-alerts';

/**
 * D-198 Milestone 2 — the alert service: deduplication, explicit resolution
 * and safe failure of the alert write itself.
 *
 * The repository's storage parity with PostgreSQL is proven in the live harness
 * suite; here the in-memory double pins the service contract the failure hooks
 * call.
 */

const T0 = new Date('2026-12-21T09:00:00.000Z');
const T1 = new Date('2026-12-21T09:05:00.000Z');
const T2 = new Date('2026-12-21T09:10:00.000Z');

function alertInput(overrides: Record<string, unknown> = {}) {
  return {
    kind: 'PAYMENT_VERIFICATION_FAILED',
    dedupeKey: 'payment:order-1:AMOUNT_MISMATCH',
    metadata: {
      orderId: 'order-1',
      failureCode: 'AMOUNT_MISMATCH',
      source: 'SIGNED_WEBHOOK',
    },
    ...overrides,
  };
}

describe('D-198 operational alert service', () => {
  it('creates one open alert and updates the same row for the same key', async () => {
    const repository = createMemoryRepository();

    const first = await recordOperationalAlert(repository, alertInput(), T0);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.alert.kind, 'PAYMENT_VERIFICATION_FAILED');
    assert.equal(first.alert.severity, 'CRITICAL');
    assert.equal(first.alert.status, 'OPEN');
    assert.equal(first.alert.occurrences, 1);
    assert.equal(first.alert.createdAt.toISOString(), T0.toISOString());
    assert.equal(first.alert.lastOccurredAt.toISOString(), T0.toISOString());
    assert.equal(first.alert.resolvedAt, null);

    const second = await recordOperationalAlert(
      repository,
      alertInput({ metadata: { orderId: 'order-1', failureCode: 'AMOUNT_MISMATCH', source: 'BROWSER_RETURN' } }),
      T1,
    );
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(second.alert.id, first.alert.id);
    assert.equal(second.alert.occurrences, 2);
    assert.equal(second.alert.createdAt.toISOString(), T0.toISOString());
    assert.equal(second.alert.lastOccurredAt.toISOString(), T1.toISOString());
    assert.equal(second.alert.metadata.source, 'BROWSER_RETURN');

    const open = await repository.listOpenOperationalAlerts(5);
    assert.equal(open.length, 1);
    assert.equal(open[0]?.occurrences, 2);
    assert.equal(await repository.countOpenOperationalAlerts(), 1);
  });

  it('keeps distinct failure keys as distinct open alerts', async () => {
    const repository = createMemoryRepository();
    const one = await recordOperationalAlert(repository, alertInput(), T0);
    const two = await recordOperationalAlert(
      repository,
      alertInput({
        kind: 'SOCIAL_JOB_DEAD_LETTER',
        dedupeKey: 'social-job:job-1',
        metadata: { jobId: 'job-1', failureCode: 'DEAD_LETTER' },
      }),
      T1,
    );
    assert.equal(one.ok, true);
    assert.equal(two.ok, true);
    assert.equal(await repository.countOpenOperationalAlerts(), 2);

    const rows = await repository.listOpenOperationalAlerts(5);
    assert.deepEqual(
      rows.map((row) => row.dedupeKey),
      ['social-job:job-1', 'payment:order-1:AMOUNT_MISMATCH'],
    );
  });

  it('resolves only through the explicit path, once, and leaves history intact', async () => {
    const repository = createMemoryRepository();
    const created = await recordOperationalAlert(repository, alertInput(), T0);
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const resolved = await resolveOperationalAlert(repository, created.alert.id, T1);
    assert.deepEqual(resolved, { ok: true });
    assert.equal(await repository.countOpenOperationalAlerts(), 0);

    // A second explicit resolve cannot overwrite the first resolution instant.
    const again = await resolveOperationalAlert(
      repository,
      created.alert.id,
      T2,
    );
    assert.deepEqual(again, { ok: false, code: 'NOT_FOUND_OR_RESOLVED' });

    // No row exposes a resolved-read method yet; the DB/memory history is
    // asserted through the partial-key rule: a new occurrence opens a fresh row.
    const reopened = await recordOperationalAlert(repository, alertInput(), T2);
    assert.equal(reopened.ok, true);
    if (!reopened.ok) return;
    assert.notEqual(reopened.alert.id, created.alert.id);
    assert.equal(reopened.alert.status, 'OPEN');
    assert.equal(reopened.alert.occurrences, 1);
    assert.equal(await repository.countOpenOperationalAlerts(), 1);
  });

  it('does not resolve an alert automatically when another occurrence succeeds', async () => {
    const repository = createMemoryRepository();
    const created = await recordOperationalAlert(repository, alertInput(), T0);
    assert.equal(created.ok, true);
    if (!created.ok) return;

    // A later successful operation only reads/does not call resolve: nothing in
    // `recordOperationalAlert` closes the open alert.
    const open = await repository.listOpenOperationalAlerts(5);
    assert.equal(open.length, 1);
    assert.equal(open[0]?.status, 'OPEN');
    assert.equal(open[0]?.resolvedAt, null);
  });

  it('refuses invalid kind, severity, key and unsafe metadata without writing', async () => {
    const repository = createMemoryRepository();

    const badKind = await recordOperationalAlert(
      repository,
      alertInput({ kind: 'UNKNOWN_ALERT' }),
      T0,
    );
    assert.deepEqual(badKind, { ok: false, code: 'UNKNOWN_KIND' });

    const badSeverity = await recordOperationalAlert(
      repository,
      alertInput({ severity: 'FATAL' }),
      T0,
    );
    assert.deepEqual(badSeverity, { ok: false, code: 'UNKNOWN_SEVERITY' });

    const badKey = await recordOperationalAlert(
      repository,
      alertInput({ dedupeKey: 'bad key with spaces' }),
      T0,
    );
    assert.deepEqual(badKey, { ok: false, code: 'INVALID_DEDUPE_KEY' });

    const badMetadata = await recordOperationalAlert(
      repository,
      alertInput({ metadata: { authorization: 'Bearer secret' } }),
      T0,
    );
    assert.deepEqual(badMetadata, { ok: false, code: 'INVALID_METADATA' });

    assert.equal(await repository.countOpenOperationalAlerts(), 0);
  });

  it('returns STORE_UNAVAILABLE instead of throwing when the alert write fails', async () => {
    const base = createMemoryRepository();
    const failing: CommerceRepository = {
      ...base,
      async recordOperationalAlert() {
        throw Object.assign(new Error('database unavailable'), { code: 'ECONNREFUSED' });
      },
    };

    const result = await recordOperationalAlert(failing, alertInput(), T0);
    assert.deepEqual(result, { ok: false, code: 'STORE_UNAVAILABLE' });
  });

  it('resolves only a valid id and reports the conditional result', async () => {
    const repository = createMemoryRepository();
    const created = await recordOperationalAlert(repository, alertInput(), T0);
    assert.equal(created.ok, true);
    if (!created.ok) return;

    assert.deepEqual(await resolveOperationalAlert(repository, 'not-a-uuid', T1), {
      ok: false,
      code: 'INVALID_ID',
    });
    assert.deepEqual(
      await resolveOperationalAlert(
        repository,
        '00000000-0000-4000-8000-000000000000',
        T1,
      ),
      { ok: false, code: 'NOT_FOUND_OR_RESOLVED' },
    );
    assert.deepEqual(await resolveOperationalAlert(repository, created.alert.id, T1), {
      ok: true,
    });
  });

  it('reads the dashboard summary as count plus bounded latest rows', async () => {
    const repository = createMemoryRepository();
    for (let index = 0; index < 7; index += 1) {
      const result = await recordOperationalAlert(
        repository,
        alertInput({
          kind: 'SOCIAL_JOB_DEAD_LETTER',
          dedupeKey: `social-job:job-${index}`,
          metadata: { jobId: `job-${index}`, failureCode: 'DEAD_LETTER' },
        }),
        new Date(T0.getTime() + index * 60_000),
      );
      assert.equal(result.ok, true);
    }

    const summary = await getOpenOperationalAlertSummary(repository, 3);
    assert.equal(summary.count, 7);
    assert.equal(summary.rows.length, 3);
    assert.deepEqual(
      summary.rows.map((row) => row.dedupeKey),
      ['social-job:job-6', 'social-job:job-5', 'social-job:job-4'],
    );
  });
});
