import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  MAX_INTERVAL_HOURS,
  MAX_REPEAT_COUNT,
  buildIdempotencyKey,
  isCancellableJob,
  isoInstant,
  toSocialPublishJobView,
  validateSocialSchedule,
  type SocialPublishJobRecord,
} from '@/lib/social-schedule';

/**
 * D-197 Phase 1 — the pure schedule rules.
 *
 * Everything asserted here is a rule the database also enforces. The point of
 * the module is to refuse a bad schedule BEFORE an insert, so the constraint is
 * a second line of defence rather than the user-facing error.
 */

const NOW = new Date('2026-12-13T09:00:00.000Z');
const LATER = '2027-01-05T12:30:00.000Z';

function okValue(result: ReturnType<typeof validateSocialSchedule>) {
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error('expected a valid schedule');
  return result.value;
}

describe('buildIdempotencyKey', () => {
  it('is job id, iteration and second-precision UTC time', () => {
    const jobId = '8f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f';
    assert.equal(
      buildIdempotencyKey(jobId, 2, new Date('2030-01-08T09:00:00.000Z')),
      '8f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f:2:2030-01-08T09:00:00Z',
    );
  });

  it('drops milliseconds so two spellings of one instant share a key', () => {
    const jobId = '8f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f';
    const withMs = new Date('2030-01-08T09:00:00.987Z');
    assert.equal(buildIdempotencyKey(jobId, 1, withMs), buildIdempotencyKey(jobId, 1, new Date('2030-01-08T09:00:00.000Z')));
    assert.equal(isoInstant(withMs), '2030-01-08T09:00:00Z');
  });

  it('changes when the iteration changes', () => {
    const jobId = '8f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f';
    const when = new Date('2030-01-08T09:00:00.000Z');
    assert.notEqual(buildIdempotencyKey(jobId, 1, when), buildIdempotencyKey(jobId, 2, when));
  });
});

describe('validateSocialSchedule — accepted input', () => {
  it('defaults to one iteration with no interval', () => {
    const value = okValue(validateSocialSchedule({ channel: 'TELEGRAM', scheduledAt: LATER }, NOW));
    assert.equal(value.channel, 'TELEGRAM');
    assert.equal(value.scheduledAt.toISOString(), LATER);
    assert.equal(value.repeatCount, 1);
    assert.equal(value.intervalHours, null);
  });

  it('keeps a series count and interval', () => {
    const value = okValue(
      validateSocialSchedule(
        { channel: 'INSTAGRAM', scheduledAt: LATER, repeatCount: 3, intervalHours: 48 },
        NOW,
      ),
    );
    assert.equal(value.repeatCount, 3);
    assert.equal(value.intervalHours, 48);
  });

  it('accepts a Date value as well as an ISO string', () => {
    const when = new Date('2027-02-01T08:00:00.000Z');
    const value = okValue(validateSocialSchedule({ channel: 'TELEGRAM', scheduledAt: when }, NOW));
    assert.equal(value.scheduledAt.getTime(), when.getTime());
  });
});

describe('validateSocialSchedule — refusals', () => {
  function fields(input: unknown): string[] {
    const result = validateSocialSchedule(input, NOW);
    assert.equal(result.ok, false);
    return result.ok ? [] : result.issues.map((entry) => entry.field);
  }

  it('refuses a missing or foreign channel', () => {
    assert.deepEqual(fields({ scheduledAt: LATER }), ['channel']);
    assert.deepEqual(fields({ channel: 'FACEBOOK', scheduledAt: LATER }), ['channel']);
  });

  it('refuses a missing, unparseable or past time', () => {
    assert.deepEqual(fields({ channel: 'TELEGRAM' }), ['scheduledAt']);
    assert.deepEqual(
      fields({ channel: 'TELEGRAM', scheduledAt: 'not-a-date' }),
      ['scheduledAt'],
    );
    assert.deepEqual(
      fields({ channel: 'TELEGRAM', scheduledAt: '2026-12-13T08:59:00.000Z' }),
      ['scheduledAt'],
    );
    // Inside the one-minute lead is still "the past" for this rule.
    assert.deepEqual(
      fields({ channel: 'TELEGRAM', scheduledAt: '2026-12-13T09:00:30.000Z' }),
      ['scheduledAt'],
    );
  });

  it('refuses a repeat count outside 1..30 or a non-integer', () => {
    for (const repeatCount of [0, MAX_REPEAT_COUNT + 1, 2.5, '3']) {
      assert.ok(
        fields({ channel: 'TELEGRAM', scheduledAt: LATER, repeatCount, intervalHours: 1 }).includes(
          'repeatCount',
        ),
        `repeatCount ${String(repeatCount)} should be refused`,
      );
    }
  });

  it('refuses a series without an interval and a single job with one', () => {
    assert.deepEqual(
      fields({ channel: 'TELEGRAM', scheduledAt: LATER, repeatCount: 2 }),
      ['intervalHours'],
    );
    assert.deepEqual(
      fields({ channel: 'TELEGRAM', scheduledAt: LATER, repeatCount: 1, intervalHours: 5 }),
      ['intervalHours'],
    );
  });

  it('refuses an interval outside 1..720 hours', () => {
    for (const intervalHours of [0, MAX_INTERVAL_HOURS + 1, 1.5]) {
      assert.deepEqual(
        fields({ channel: 'TELEGRAM', scheduledAt: LATER, repeatCount: 2, intervalHours }),
        ['intervalHours'],
      );
    }
  });

  it('refuses a non-object body without throwing', () => {
    assert.deepEqual(fields(null), ['channel', 'scheduledAt']);
    assert.deepEqual(fields('nope'), ['channel', 'scheduledAt']);
  });
});

describe('views and cancellability', () => {
  const job: SocialPublishJobRecord = {
    id: '6c1f3a1e-1111-4222-a333-444444444444',
    parentJobId: null,
    productId: '02c012ec-117c-4ac0-9b5c-0cb9fd89344a',
    bundleId: null,
    channel: 'TELEGRAM',
    scheduledAt: new Date('2030-01-01T09:00:00.000Z'),
    status: 'PENDING',
    repeatCount: 2,
    currentIteration: 1,
    intervalHours: 24,
    idempotencyKey: '6c1f3a1e-1111-4222-a333-444444444444:1:2030-01-01T09:00:00Z',
    lastError: null,
    lastErrorStack: null,
    attempts: 0,
    createdAt: new Date('2026-12-13T09:00:00.000Z'),
    updatedAt: new Date('2026-12-13T09:00:00.000Z'),
  };

  it('serialises every date and drops the idempotency key from the view', () => {
    const view = toSocialPublishJobView(job);
    assert.equal(view.scheduledAt, '2030-01-01T09:00:00Z');
    assert.equal(view.createdAt, '2026-12-13T09:00:00Z');
    assert.equal(view.intervalHours, 24);
    assert.equal(JSON.stringify(view).includes('idempotencyKey'), false);
  });

  it('allows a cancel only while the job is PENDING', () => {
    assert.equal(isCancellableJob(job), true);
    for (const status of ['RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'SKIPPED_OUT_OF_STOCK'] as const) {
      assert.equal(isCancellableJob({ status }), false, status);
    }
  });
});
