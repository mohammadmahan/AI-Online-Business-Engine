import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';

import { buildIdempotencyKey, type NewSocialPublishJob } from '@/lib/social-schedule';
import { validProductPayload } from '@/lib/validation.fixtures';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import { createProduct } from '@/server/services/products';
import {
  runDueSocialJobs,
  type SocialJobDispatchResult,
} from '@/server/services/social-job-worker';

/**
 * D-197 Phase 2 — the worker, offline.
 *
 * Every send is a fake dispatcher, so nothing leaves the machine and no
 * credential is read. The queue, the stock guard, the chain and the lease are
 * all real repository operations on the in-memory double.
 */

const NOW = new Date('2026-12-13T09:00:00.000Z');
const DUE = new Date('2026-12-13T08:00:00.000Z');

let fixtureSequence = 0;

async function seedProduct(repository: CommerceRepository): Promise<string> {
  fixtureSequence += 1;
  const slug = `social-worker-${fixtureSequence}`;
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
    MEDIA_LOCAL_DIR: '/tmp/commerce-social-worker-test',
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

function published(): () => Promise<SocialJobDispatchResult> {
  return async () => ({ status: 'PUBLISHED' });
}

describe('runDueSocialJobs — claiming', () => {
  it('claims a due PENDING job and completes it once', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);

    let calls = 0;
    const report = await runDueSocialJobs(repository, {
      now: NOW,
      dispatch: async () => {
        calls += 1;
        return { status: 'PUBLISHED' };
      },
    });

    assert.equal(calls, 1);
    assert.equal(report.claimed, 1);
    assert.equal(report.completed, 1);
    assert.equal(report.failed, 0);
    assert.equal((await repository.getSocialPublishJob(job.id))?.status, 'COMPLETED');
  });

  it('does not claim a future, cancelled or already finished job', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    await seedJob(repository, productId, { scheduledAt: new Date('2026-12-14T09:00:00Z') });
    const cancelled = await seedJob(repository, productId);
    await repository.cancelSocialPublishJob(cancelled.id);
    const finished = await seedJob(repository, productId);
    await repository.claimDueSocialPublishJobs(1, NOW);
    await repository.finishSocialPublishJob(finished.id, { status: 'COMPLETED' });

    let calls = 0;
    const report = await runDueSocialJobs(repository, {
      now: NOW,
      dispatch: async () => {
        calls += 1;
        return { status: 'PUBLISHED' };
      },
    });

    assert.equal(calls, 0);
    assert.equal(report.claimed, 0);
  });

  it('two consecutive workers never claim the same row', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const first = await seedJob(repository, productId);
    const second = await seedJob(repository, productId);

    const claimed = await repository.claimDueSocialPublishJobs(1, NOW);
    assert.equal(claimed.length, 1);
    const again = await repository.claimDueSocialPublishJobs(1, NOW);
    assert.equal(again.length, 1);
    assert.notEqual(claimed[0]?.id, again[0]?.id);
    assert.deepEqual(
      [claimed[0]?.id, again[0]?.id].sort(),
      [first.id, second.id].sort(),
    );
    assert.equal((await repository.claimDueSocialPublishJobs(5, NOW)).length, 0);
  });

  it('honours the batch limit and takes the earliest first', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const late = await seedJob(repository, productId, {
      scheduledAt: new Date('2026-12-13T08:30:00Z'),
    });
    const early = await seedJob(repository, productId, {
      scheduledAt: new Date('2026-12-13T08:10:00Z'),
    });

    const report = await runDueSocialJobs(repository, {
      now: NOW,
      limit: 1,
      dispatch: published(),
    });
    assert.equal(report.claimed, 1);
    assert.equal((await repository.getSocialPublishJob(early.id))?.status, 'COMPLETED');
    assert.equal((await repository.getSocialPublishJob(late.id))?.status, 'PENDING');
  });
});

describe('runDueSocialJobs — stock guard', () => {
  it('skips a product with no stock and sends nothing', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);
    for (const row of (await repository.listInventory()).filter(
      (entry) => entry.productId === productId,
    )) {
      await repository.updateVariantStock(row.variantId, 0);
    }

    let calls = 0;
    const report = await runDueSocialJobs(repository, {
      now: NOW,
      dispatch: async () => {
        calls += 1;
        return { status: 'PUBLISHED' };
      },
    });

    assert.equal(calls, 0);
    assert.equal(report.skipped, 1);
    assert.equal(report.completed, 0);
    const stored = await repository.getSocialPublishJob(job.id);
    assert.equal(stored?.status, 'SKIPPED_OUT_OF_STOCK');
    assert.equal(stored?.lastError, 'out of stock');
  });

  it('stops the chain when the next iteration has no stock', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    await seedJob(repository, productId, { repeatCount: 2, intervalHours: 24 });

    const first = await runDueSocialJobs(repository, { now: NOW, dispatch: published() });
    assert.equal(first.chained, 1);

    for (const row of (await repository.listInventory()).filter(
      (entry) => entry.productId === productId,
    )) {
      await repository.updateVariantStock(row.variantId, 0);
    }
    const later = new Date(NOW.getTime() + 25 * 3_600_000);
    const second = await runDueSocialJobs(repository, { now: later, dispatch: published() });
    assert.equal(second.skipped, 1);
    assert.equal(second.chained, 0);

    const pending = await repository.listPendingSocialPublishJobs(productId);
    assert.deepEqual(pending, []);
  });
});

describe('runDueSocialJobs — recurrence chain', () => {
  it('chains the next iteration and stops at repeat_count', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId, { repeatCount: 2, intervalHours: 24 });

    const childId = '11111111-2222-4333-a444-555555555555';
    const first = await runDueSocialJobs(repository, {
      now: NOW,
      dispatch: published(),
      newJobId: () => childId,
    });
    assert.equal(first.completed, 1);
    assert.equal(first.chained, 1);

    const parent = await repository.getSocialPublishJob(job.id);
    assert.equal(parent?.status, 'COMPLETED');
    const child = await repository.getSocialPublishJob(childId);
    assert.ok(child);
    assert.equal(child.parentJobId, job.id);
    assert.equal(child.status, 'PENDING');
    assert.equal(child.currentIteration, 2);
    assert.equal(child.repeatCount, 2);
    assert.equal(child.intervalHours, 24);
    assert.equal(child.scheduledAt.toISOString(), new Date(NOW.getTime() + 86_400_000).toISOString());
    assert.equal(child.idempotencyKey, buildIdempotencyKey(childId, 2, child.scheduledAt));

    // Before its time the child is not due.
    const early = await runDueSocialJobs(repository, { now: NOW, dispatch: published() });
    assert.equal(early.claimed, 0);

    const later = new Date(NOW.getTime() + 24 * 3_600_000 + 1_000);
    const second = await runDueSocialJobs(repository, { now: later, dispatch: published() });
    assert.equal(second.claimed, 1);
    assert.equal(second.completed, 1);
    assert.equal(second.chained, 0);
    assert.equal((await repository.getSocialPublishJob(childId))?.status, 'COMPLETED');
    assert.deepEqual(await repository.listPendingSocialPublishJobs(productId), []);
  });
});

describe('runDueSocialJobs — failures and the lease', () => {
  it('retries a failed dispatch with a backoff and chains nothing', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId, { repeatCount: 3, intervalHours: 24 });

    const report = await runDueSocialJobs(repository, {
      now: NOW,
      dispatch: async () => ({ status: 'FAILED', error: 'telegram: 403' }),
    });

    assert.equal(report.retried, 1);
    assert.equal(report.deadLettered, 0);
    assert.equal(report.chained, 0);
    const stored = await repository.getSocialPublishJob(job.id);
    assert.equal(stored?.status, 'PENDING');
    assert.equal(stored?.attempts, 1);
    assert.equal(stored?.lastError, 'telegram: 403');
    // The first retry waits one minute; the row is not due before then.
    assert.equal(stored?.scheduledAt.getTime(), NOW.getTime() + 60_000);
  });

  it('dead-letters the third failure and never chains it', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId, { repeatCount: 3, intervalHours: 24 });

    let clock = NOW;
    const failing = async () => ({ status: 'FAILED' as const, error: 'instagram: 400' });

    const first = await runDueSocialJobs(repository, { now: clock, dispatch: failing });
    assert.equal(first.retried, 1);

    clock = new Date(clock.getTime() + 60_000);
    const second = await runDueSocialJobs(repository, { now: clock, dispatch: failing });
    assert.equal(second.retried, 1);
    assert.equal((await repository.getSocialPublishJob(job.id))?.attempts, 2);

    clock = new Date(clock.getTime() + 120_000);
    const third = await runDueSocialJobs(repository, { now: clock, dispatch: failing });
    assert.equal(third.retried, 0);
    assert.equal(third.deadLettered, 1);
    assert.equal(third.chained, 0);

    const stored = await repository.getSocialPublishJob(job.id);
    assert.equal(stored?.status, 'DEAD_LETTER');
    assert.equal(stored?.lastError, 'instagram: 400 (after 3 attempts)');
    assert.deepEqual(await repository.listPendingSocialPublishJobs(productId), []);
  });

  it('records a thrown dispatcher error as a short reason and its stack', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);

    const report = await runDueSocialJobs(repository, {
      now: NOW,
      dispatch: async () => {
        throw new Error('  spawn   failed\n  unexpectedly  ');
      },
    });
    assert.equal(report.retried, 1);
    const stored = await repository.getSocialPublishJob(job.id);
    assert.equal(stored?.status, 'PENDING');
    assert.equal(stored?.lastError, 'spawn failed unexpectedly');
    assert.equal(stored?.lastErrorStack?.startsWith('Error: '), true);
    assert.equal(stored?.lastErrorStack?.includes('spawn'), true);
    assert.equal(stored?.lastErrorStack?.includes('unexpectedly'), true);
  });

  it('leaves an UNKNOWN result RUNNING and reclaims it after the lease', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);

    const unknown = await runDueSocialJobs(repository, {
      now: NOW,
      dispatch: async () => ({ status: 'UNKNOWN' }),
    });
    assert.equal(unknown.unknown, 1);
    assert.equal(unknown.completed, 0);
    assert.equal((await repository.getSocialPublishJob(job.id))?.status, 'RUNNING');

    // Still inside the lease: nothing is reclaimed.
    const inside = await runDueSocialJobs(repository, {
      now: new Date(NOW.getTime() + 60_000),
      dispatch: published(),
    });
    assert.equal(inside.reclaimed, 0);
    assert.equal((await repository.getSocialPublishJob(job.id))?.status, 'RUNNING');

    const outside = await runDueSocialJobs(repository, {
      now: new Date(NOW.getTime() + 16 * 60_000),
      dispatch: published(),
    });
    assert.equal(outside.reclaimed, 1);
    const stored = await repository.getSocialPublishJob(job.id);
    assert.equal(stored?.status, 'FAILED');
    assert.equal(stored?.lastError, 'lease expired; no receipt');
  });

  it('never re-sends a job that lost its finish race', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);
    await repository.claimDueSocialPublishJobs(1, NOW);

    const first = await repository.finishSocialPublishJob(job.id, { status: 'COMPLETED' });
    const second = await repository.finishSocialPublishJob(job.id, { status: 'COMPLETED' });
    assert.equal(first, true);
    assert.equal(second, false);
    assert.equal((await repository.getSocialPublishJob(job.id))?.status, 'COMPLETED');
  });
});

/**
 * D-197 Phase 3 — the worker stores the delivery the dispatcher reported.
 *
 * The row is the record, not the flag: the panel reads `deliveryMode` and never
 * asks the environment what happened yesterday. A dispatcher that reports nothing
 * leaves the column null, which the UI shows as «نامشخص».
 */
describe('runDueSocialJobs — delivery is recorded, not inferred', () => {
  it('stores "mock" on a mock completion', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);

    const report = await runDueSocialJobs(repository, {
      dispatch: async () => ({ status: 'PUBLISHED', delivery: 'mock' }),
      now: NOW,
    });
    assert.equal(report.completed, 1);

    const stored = await repository.getSocialPublishJob(job.id);
    assert.equal(stored?.status, 'COMPLETED');
    assert.equal(stored?.deliveryMode, 'mock');
  });

  it('stores "live" on a live completion', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);

    await runDueSocialJobs(repository, {
      dispatch: async () => ({ status: 'PUBLISHED', delivery: 'live' }),
      now: NOW,
    });
    assert.equal((await repository.getSocialPublishJob(job.id))?.deliveryMode, 'live');
  });

  it('leaves it null when the dispatcher reports nothing, so the UI may say unknown', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);

    await runDueSocialJobs(repository, { dispatch: published(), now: NOW });
    assert.equal((await repository.getSocialPublishJob(job.id))?.deliveryMode ?? null, null);
  });

  it('never records a delivery on a failed attempt', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const job = await seedJob(repository, productId);

    await runDueSocialJobs(repository, {
      dispatch: async () => ({ status: 'FAILED', error: 'dispatch refused: SLOT_PASSED', delivery: 'mock' }),
      now: NOW,
    });
    const stored = await repository.getSocialPublishJob(job.id);
    assert.equal(stored?.status, 'PENDING');
    assert.equal(stored?.deliveryMode ?? null, null);
  });
});
