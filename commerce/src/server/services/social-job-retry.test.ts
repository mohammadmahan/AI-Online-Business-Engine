import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';

import {
  MAX_SOCIAL_JOB_ATTEMPTS,
  SOCIAL_JOB_RETRY_BASE_MS,
  SOCIAL_JOB_RETRY_MAX_MS,
  buildIdempotencyKey,
  sanitizeJobErrorStack,
  socialJobRetryDelayMs,
  type NewSocialPublishJob,
} from '@/lib/social-schedule';
import { validProductPayload } from '@/lib/validation.fixtures';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import { createProduct } from '@/server/services/products';
import {
  dismissSocialPublication,
  retrySocialPublication,
} from '@/server/services/social-schedule';
import { runDueSocialJobs } from '@/server/services/social-job-worker';

/**
 * D-198 B2 / A10 — retry, backoff, dead-letter and the merchant's recovery.
 *
 * Every send is a fake dispatcher and the queue is the in-memory double, so the
 * whole attempt budget is exercised without a network call, a credential or a
 * clock that has to wait.
 */

const NOW = new Date('2026-12-14T09:00:00.000Z');
const DUE = new Date('2026-12-14T08:00:00.000Z');

let fixtureSequence = 0;

async function seedProduct(repository: CommerceRepository): Promise<string> {
  fixtureSequence += 1;
  const slug = `social-retry-${fixtureSequence}`;
  const payload = validProductPayload({
    slug,
    variants: validProductPayload().variants.map((variant, index) => ({
      ...variant,
      sku: `${slug}-${index}`,
    })),
  });
  const created = await createProduct(repository, payload, {
    NODE_ENV: 'development',
    MEDIA_PROVIDER: 'local',
    MEDIA_LOCAL_DIR: '/tmp/commerce-social-retry-test',
  });
  assert.equal(created.ok, true);
  if (!created.ok) {
    throw new Error('fixture product was refused');
  }
  return created.productId;
}

async function seedJob(
  repository: CommerceRepository,
  productId: string,
  overrides: Partial<NewSocialPublishJob> = {},
) {
  const id = overrides.id ?? randomUUID();
  const scheduledAt = overrides.scheduledAt ?? DUE;
  const iteration = overrides.currentIteration ?? 1;
  return repository.createSocialPublishJob({
    id,
    productId,
    channel: 'TELEGRAM',
    scheduledAt,
    repeatCount: 1,
    currentIteration: iteration,
    intervalHours: null,
    idempotencyKey: buildIdempotencyKey(id, iteration, scheduledAt),
    ...overrides,
  });
}

function failing(reason = 'telegram: 403') {
  return async () => ({ status: 'FAILED' as const, error: reason });
}

describe('D-198 B2 — backoff arithmetic', () => {
  it('doubles from the base delay and caps at the maximum', () => {
    assert.equal(socialJobRetryDelayMs(1), SOCIAL_JOB_RETRY_BASE_MS);
    assert.equal(socialJobRetryDelayMs(2), SOCIAL_JOB_RETRY_BASE_MS * 2);
    assert.equal(socialJobRetryDelayMs(3), SOCIAL_JOB_RETRY_BASE_MS * 4);
    assert.equal(socialJobRetryDelayMs(20), SOCIAL_JOB_RETRY_MAX_MS);
  });

  it('never returns a zero wait for a nonsense failure count', () => {
    for (const value of [0, -1, Number.NaN, 1.5]) {
      assert.equal(socialJobRetryDelayMs(value), SOCIAL_JOB_RETRY_BASE_MS);
    }
  });

  it('caps the stored stack and keeps nothing for a non-error', () => {
    assert.equal(sanitizeJobErrorStack('plain text'), 'plain text');
    assert.equal(sanitizeJobErrorStack(undefined), null);
    assert.equal(sanitizeJobErrorStack({ message: 'x' }), null);
    const long = new Error('x'.repeat(5_000));
    const stored = sanitizeJobErrorStack(long);
    assert.ok(stored);
    assert.equal(stored.length, 4_001);
    assert.equal(stored.endsWith('…'), true);
  });
});

describe('D-198 B2 — the attempt budget', () => {
  it('spends exactly MAX attempts and then dead-letters the row', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);

    let clock = NOW;
    const seen: number[] = [];
    for (let attempt = 1; attempt <= MAX_SOCIAL_JOB_ATTEMPTS; attempt += 1) {
      const report = await runDueSocialJobs(repository, { now: clock, dispatch: failing() });
      const row = await repository.getSocialPublishJob(job.id);
      assert.ok(row);
      seen.push(row.attempts);
      if (attempt < MAX_SOCIAL_JOB_ATTEMPTS) {
        assert.equal(report.retried, 1);
        assert.equal(report.deadLettered, 0);
        assert.equal(row.status, 'PENDING');
        // Step to just past the backoff the worker just scheduled.
        clock = new Date(row.scheduledAt.getTime());
      } else {
        assert.equal(report.retried, 0);
        assert.equal(report.deadLettered, 1);
        assert.equal(row.status, 'DEAD_LETTER');
      }
    }

    assert.deepEqual(seen, [1, 2, 2]);

    // A dead-letter row is not due again, whatever the clock says.
    const later = await runDueSocialJobs(repository, {
      now: new Date(NOW.getTime() + 86_400_000),
      dispatch: async () => ({ status: 'PUBLISHED' }),
    });
    assert.equal(later.claimed, 0);
  });

  it('does not retry an UNKNOWN result: the lease resolves it, never a resend', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);

    const report = await runDueSocialJobs(repository, {
      now: NOW,
      dispatch: async () => ({ status: 'UNKNOWN' }),
    });
    assert.equal(report.unknown, 1);
    assert.equal(report.retried, 0);
    const row = await repository.getSocialPublishJob(job.id);
    assert.equal(row?.status, 'RUNNING');
    assert.equal(row?.attempts, 0);
  });
});

describe('D-198 A10 — the merchant retries or dismisses', () => {
  it('requeues a dead-letter row with a fresh budget and sends it', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);

    let clock = NOW;
    for (let attempt = 0; attempt < MAX_SOCIAL_JOB_ATTEMPTS; attempt += 1) {
      await runDueSocialJobs(repository, { now: clock, dispatch: failing() });
      const row = await repository.getSocialPublishJob(job.id);
      assert.ok(row);
      clock = new Date(row.scheduledAt.getTime());
    }
    assert.equal((await repository.getSocialPublishJob(job.id))?.status, 'DEAD_LETTER');

    const retried = await retrySocialPublication(repository, job.id, new Date('2026-12-15T09:00:00Z'));
    assert.equal(retried.ok, true);

    const requeued = await repository.getSocialPublishJob(job.id);
    assert.equal(requeued?.status, 'PENDING');
    assert.equal(requeued?.attempts, 0);
    assert.equal(requeued?.lastError, null);
    assert.equal(requeued?.lastErrorStack, null);
    assert.equal(requeued?.scheduledAt.toISOString(), '2026-12-15T09:00:00.000Z');

    let calls = 0;
    const sent = await runDueSocialJobs(repository, {
      now: new Date('2026-12-15T09:00:00Z'),
      dispatch: async () => {
        calls += 1;
        return { status: 'PUBLISHED' };
      },
    });
    assert.equal(calls, 1);
    assert.equal(sent.completed, 1);
    assert.equal((await repository.getSocialPublishJob(job.id))?.status, 'COMPLETED');
  });

  it('requeues a plain FAILED row (the lease case) as well', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);
    await repository.claimDueSocialPublishJobs(1, NOW);
    assert.equal(
      await repository.finishSocialPublishJob(job.id, {
        status: 'FAILED',
        error: 'lease expired; no receipt',
      }),
      true,
    );

    const result = await retrySocialPublication(repository, job.id, NOW);
    assert.equal(result.ok, true);
    assert.equal((await repository.getSocialPublishJob(job.id))?.status, 'PENDING');
  });

  it('refuses a retry for a completed or running row', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const completed = await seedJob(repository, productId);
    await repository.claimDueSocialPublishJobs(1, NOW);
    await repository.finishSocialPublishJob(completed.id, { status: 'COMPLETED' });

    const refused = await retrySocialPublication(repository, completed.id, NOW);
    assert.equal(refused.ok, false);
    if (!refused.ok) assert.equal(refused.code, 'NOT_RETRYABLE');
    assert.equal((await repository.getSocialPublishJob(completed.id))?.status, 'COMPLETED');

    const running = await seedJob(repository, productId);
    await repository.claimDueSocialPublishJobs(1, NOW);
    const refusedRunning = await retrySocialPublication(repository, running.id, NOW);
    assert.equal(refusedRunning.ok, false);
    assert.equal((await repository.getSocialPublishJob(running.id))?.status, 'RUNNING');
  });

  it('dismisses a dead-letter row as cancelled history and refuses a live one', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const dead = await seedJob(repository, productId);
    await repository.claimDueSocialPublishJobs(1, NOW);
    await repository.finishSocialPublishJob(dead.id, {
      status: 'DEAD_LETTER',
      error: 'telegram: 403 (after 3 attempts)',
    });

    const dismissed = await dismissSocialPublication(repository, dead.id);
    assert.equal(dismissed.ok, true);
    assert.equal((await repository.getSocialPublishJob(dead.id))?.status, 'CANCELLED');

    // History survives: the cancelled row is still listed for the product.
    const listed = await repository.listSocialPublishJobs(productId, 10);
    assert.equal(listed.length, 1);

    const pending = await seedJob(repository, productId);
    const refused = await dismissSocialPublication(repository, pending.id);
    assert.equal(refused.ok, false);
    if (!refused.ok) assert.equal(refused.code, 'NOT_RETRYABLE');
    assert.equal((await repository.getSocialPublishJob(pending.id))?.status, 'PENDING');
  });

  it('answers NOT_FOUND for a malformed job id', async () => {
    const repository = createMemoryRepository();
    for (const id of ['not-a-uuid', '', null]) {
      const retried = await retrySocialPublication(repository, id, NOW);
      assert.equal(retried.ok, false);
      if (!retried.ok) assert.equal(retried.code, 'NOT_FOUND');

      const dismissed = await dismissSocialPublication(repository, id);
      assert.equal(dismissed.ok, false);
      if (!dismissed.ok) assert.equal(dismissed.code, 'NOT_FOUND');
    }
  });
});
