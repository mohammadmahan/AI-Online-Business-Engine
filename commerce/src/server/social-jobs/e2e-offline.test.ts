import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildIdempotencyKey,
  SOCIAL_JOB_ERROR_MAX_CHARS,
  type SocialPublishJobRecord,
} from '@/lib/social-schedule';
import { validProductPayload } from '@/lib/validation.fixtures';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import { createProduct } from '@/server/services/products';
import {
  cancelSocialPublication,
  scheduleSocialPublication,
} from '@/server/services/social-schedule';
import {
  runDueSocialJobs,
  type SocialJobDispatcher,
  type SocialJobDispatchResult,
} from '@/server/services/social-job-worker';

/**
 * D-197 Phase 4 — end-to-end offline integration.
 *
 * The whole engine is exercised through its real boundaries:
 *
 *   scheduleSocialPublication → repository queue → runDueSocialJobs →
 *   inventory guard → injected dispatcher → finish + child row.
 *
 * Nothing here reads a credential, starts a child process, opens a socket or
 * calls a publisher. The dispatcher is the same injected seam the worker uses
 * in production, so a test can only "send" by returning a fake receipt. Time is
 * an injected `Date`, so a four-day chain finishes in milliseconds.
 */

const T0 = new Date('2027-01-01T00:00:00.000Z');
const DUE = new Date(T0.getTime() + 10 * 60_000);

let fixtureSequence = 0;

async function seedProduct(repository: CommerceRepository): Promise<string> {
  fixtureSequence += 1;
  const slug = `social-e2e-${fixtureSequence}`;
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
    MEDIA_LOCAL_DIR: '/tmp/commerce-social-e2e-test',
  });
  assert.equal(created.ok, true);
  if (!created.ok) {
    throw new Error('fixture product was refused');
  }
  return created.productId;
}

async function zeroStock(repository: CommerceRepository, productId: string): Promise<void> {
  const rows = (await repository.listInventory()).filter((row) => row.productId === productId);
  assert.ok(rows.length > 0, 'fixture product must have inventory rows');
  for (const row of rows) {
    await repository.updateVariantStock(row.variantId, 0);
  }
}

interface Recorder {
  calls: string[];
  dispatch: SocialJobDispatcher;
}

function recorder(
  outcome: () => SocialJobDispatchResult = () => ({ status: 'PUBLISHED' }),
): Recorder {
  const calls: string[] = [];
  return {
    calls,
    dispatch: async (job: SocialPublishJobRecord) => {
      calls.push(job.id);
      return outcome();
    },
  };
}

describe('D-197 end-to-end offline: schedule → due → guard → dispatch → child', () => {
  it('runs a three-iteration series from the scheduled row to the last child', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    const scheduled = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'TELEGRAM', scheduledAt: DUE, repeatCount: 3, intervalHours: 24 },
      T0,
    );
    assert.equal(scheduled.ok, true);
    if (!scheduled.ok) return;
    const root = scheduled.job;
    assert.equal(root.status, 'PENDING');

    const childIds = [
      'aaaaaaaa-1111-4111-8111-111111111111',
      'bbbbbbbb-2222-4222-8222-222222222222',
    ];
    const sent = recorder();

    // Iteration 1 is due five seconds after the planned time.
    const firstClock = new Date(DUE.getTime() + 5_000);
    const first = await runDueSocialJobs(repository, {
      now: firstClock,
      dispatch: sent.dispatch,
      newJobId: () => childIds[0] as string,
    });
    assert.deepEqual(
      [first.reclaimed, first.claimed, first.completed, first.failed, first.chained],
      [0, 1, 1, 0, 1],
    );
    assert.deepEqual(sent.calls, [root.id]);
    assert.equal((await repository.getSocialPublishJob(root.id))?.status, 'COMPLETED');

    const child = await repository.getSocialPublishJob(childIds[0] as string);
    assert.ok(child);
    assert.equal(child.parentJobId, root.id);
    assert.equal(child.currentIteration, 2);
    assert.equal(child.status, 'PENDING');
    assert.equal(
      child.scheduledAt.toISOString(),
      new Date(firstClock.getTime() + 86_400_000).toISOString(),
    );
    assert.equal(
      child.idempotencyKey,
      buildIdempotencyKey(child.id, 2, child.scheduledAt),
    );

    // Iteration 2, at the child's own due time.
    const secondClock = new Date(child.scheduledAt.getTime() + 1_000);
    const second = await runDueSocialJobs(repository, {
      now: secondClock,
      dispatch: sent.dispatch,
      newJobId: () => childIds[1] as string,
    });
    assert.equal(second.completed, 1);
    assert.equal(second.chained, 1);

    const grandchild = await repository.getSocialPublishJob(childIds[1] as string);
    assert.ok(grandchild);
    assert.equal(grandchild.parentJobId, child.id);
    assert.equal(grandchild.currentIteration, 3);
    assert.equal(grandchild.status, 'PENDING');

    // Iteration 3 is the last: it completes and chains nothing.
    const thirdClock = new Date(grandchild.scheduledAt.getTime() + 1_000);
    const third = await runDueSocialJobs(repository, {
      now: thirdClock,
      dispatch: sent.dispatch,
    });
    assert.equal(third.completed, 1);
    assert.equal(third.chained, 0);
    assert.equal((await repository.getSocialPublishJob(grandchild.id))?.status, 'COMPLETED');

    assert.equal(sent.calls.length, 3);
    assert.equal(new Set(sent.calls).size, 3);
    assert.deepEqual(await repository.listPendingSocialPublishJobs(productId), []);

    const history = await repository.listSocialPublishJobs(productId, 10);
    assert.deepEqual(
      history.map((job) => job.status),
      ['COMPLETED', 'COMPLETED', 'COMPLETED'],
    );
  });

  it('chains a multi-day series with an injected clock and no real waiting', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    const scheduled = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'INSTAGRAM', scheduledAt: DUE, repeatCount: 5, intervalHours: 24 },
      T0,
    );
    assert.equal(scheduled.ok, true);
    if (!scheduled.ok) return;

    const sent = recorder();
    const startedAt = Date.now();
    let clock = new Date(DUE.getTime());
    let processed = 0;
    let next: SocialPublishJobRecord | null = scheduled.job;

    while (next !== null && processed < 5) {
      clock = new Date(Math.max(clock.getTime(), next.scheduledAt.getTime()));
      const report = await runDueSocialJobs(repository, { now: clock, dispatch: sent.dispatch });
      assert.equal(report.completed, 1);
      processed += 1;

      const pending = await repository.listPendingSocialPublishJobs(productId);
      assert.ok(pending.length <= 1);
      next = pending[0] ?? null;
      if (next !== null) {
        // Each child is exactly one day after the moment of completion.
        assert.equal(
          next.scheduledAt.getTime() - clock.getTime(),
          86_400_000,
          'child is scheduled one interval after its parent completed',
        );
      }
    }

    const elapsedMs = Date.now() - startedAt;
    assert.equal(processed, 5);
    assert.equal(sent.calls.length, 5);
    assert.ok(elapsedMs < 5_000, `five simulated days must not wait (took ${elapsedMs} ms)`);
    assert.deepEqual(await repository.listPendingSocialPublishJobs(productId), []);
  });
});

describe('D-197 end-to-end offline: resilience', () => {
  it('edge 1 — a sold-out product skips the iteration and stops the chain', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    const scheduled = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'TELEGRAM', scheduledAt: DUE, repeatCount: 3, intervalHours: 24 },
      T0,
    );
    assert.equal(scheduled.ok, true);
    if (!scheduled.ok) return;

    const sent = recorder();
    const first = await runDueSocialJobs(repository, { now: DUE, dispatch: sent.dispatch });
    assert.equal(first.completed, 1);
    assert.equal(first.chained, 1);

    // Stock is gone before the second iteration is due.
    await zeroStock(repository, productId);
    const pending = await repository.listPendingSocialPublishJobs(productId);
    assert.equal(pending.length, 1);
    const secondClock = new Date((pending[0]?.scheduledAt.getTime() ?? DUE.getTime()) + 1_000);

    const second = await runDueSocialJobs(repository, {
      now: secondClock,
      dispatch: sent.dispatch,
    });
    assert.equal(second.skipped, 1);
    assert.equal(second.completed, 0);
    assert.equal(second.chained, 0);
    assert.equal(sent.calls.length, 1, 'no dispatch after the stock guard');

    const skipped = await repository.getSocialPublishJob(pending[0]?.id as string);
    assert.equal(skipped?.status, 'SKIPPED_OUT_OF_STOCK');
    assert.equal(skipped?.lastError, 'out of stock');
    assert.deepEqual(await repository.listPendingSocialPublishJobs(productId), []);
    assert.equal((await repository.listSocialPublishJobs(productId, 10)).length, 2);
  });

  it('edge 2 — a stale RUNNING row is classified, never re-sent, and the queue continues', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    const stale = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'TELEGRAM', scheduledAt: DUE },
      T0,
    );
    const fresh = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'TELEGRAM', scheduledAt: new Date(DUE.getTime() + 60_000) },
      T0,
    );
    assert.equal(stale.ok, true);
    assert.equal(fresh.ok, true);
    if (!stale.ok || !fresh.ok) return;

    // The first worker claims the row and "crashes" before finishing it.
    const claimed = await repository.claimDueSocialPublishJobs(1, DUE);
    assert.deepEqual(claimed.map((job) => job.id), [stale.job.id]);

    const sent = recorder();
    const recovered = await runDueSocialJobs(repository, {
      now: new Date(DUE.getTime() + 16 * 60_000),
      dispatch: sent.dispatch,
    });

    assert.equal(recovered.reclaimed, 1);
    assert.equal(recovered.claimed, 1, 'the other due row is still processed');
    assert.equal(recovered.completed, 1);
    assert.deepEqual(sent.calls, [fresh.job.id], 'the stale row is never re-dispatched');

    const recoveredRow = await repository.getSocialPublishJob(stale.job.id);
    assert.equal(recoveredRow?.status, 'FAILED');
    assert.equal(recoveredRow?.lastError, 'lease expired; no receipt');
  });

  it('edge 3 — a cancellation race never sends twice or overwrites a claim', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const future = { channel: 'TELEGRAM', scheduledAt: DUE } as const;

    // (a) The merchant wins: a PENDING row is cancelled before the claim.
    const cancelledFirst = await scheduleSocialPublication(repository, productId, future, T0);
    assert.equal(cancelledFirst.ok, true);
    if (!cancelledFirst.ok) return;
    const cancel = await cancelSocialPublication(repository, cancelledFirst.job.id);
    assert.equal(cancel.ok, true);

    const sent = recorder();
    const afterCancel = await runDueSocialJobs(repository, { now: DUE, dispatch: sent.dispatch });
    assert.equal(afterCancel.claimed, 0);
    assert.equal(afterCancel.completed, 0);
    assert.deepEqual(sent.calls, []);
    assert.equal(
      (await repository.getSocialPublishJob(cancelledFirst.job.id))?.status,
      'CANCELLED',
    );

    // (b) The worker wins: the row is RUNNING, so the cancel is refused.
    const claimedFirst = await scheduleSocialPublication(repository, productId, future, T0);
    assert.equal(claimedFirst.ok, true);
    if (!claimedFirst.ok) return;
    await repository.claimDueSocialPublishJobs(1, DUE);

    const lateCancel = await cancelSocialPublication(repository, claimedFirst.job.id);
    assert.equal(lateCancel.ok, false);
    if (!lateCancel.ok) assert.equal(lateCancel.code, 'NOT_CANCELLABLE');
    assert.equal((await repository.getSocialPublishJob(claimedFirst.job.id))?.status, 'RUNNING');

    // A second worker does not steal a live claim and sends nothing.
    const lateRun = await runDueSocialJobs(repository, {
      now: new Date(DUE.getTime() + 1_000),
      dispatch: sent.dispatch,
    });
    assert.equal(lateRun.claimed, 0);
    assert.deepEqual(sent.calls, []);

    // The owning worker finishes it once; the cancelled row stays cancelled.
    const finished = await repository.finishSocialPublishJob(claimedFirst.job.id, {
      status: 'COMPLETED',
    });
    assert.equal(finished, true);
    assert.equal((await repository.getSocialPublishJob(claimedFirst.job.id))?.status, 'COMPLETED');
    assert.equal(
      (await repository.getSocialPublishJob(cancelledFirst.job.id))?.status,
      'CANCELLED',
    );
  });

  it('edge 4 — a noisy failure is stored as one short sanitized reason and waits for its retry', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    const scheduled = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'TELEGRAM', scheduledAt: DUE, repeatCount: 2, intervalHours: 24 },
      T0,
    );
    assert.equal(scheduled.ok, true);
    if (!scheduled.ok) return;

    const noisy = `  provider   refused\n\n\t${'x'.repeat(2_000)}  `;
    const report = await runDueSocialJobs(repository, {
      now: DUE,
      dispatch: async () => {
        throw new Error(noisy);
      },
    });
    // D-198 B2 — the failure is now the FIRST attempt of three, so the row is
    // retried (never chained, never marked done) while the reason is sanitised.
    assert.equal(report.retried, 1);
    assert.equal(report.failed, 0);
    assert.equal(report.deadLettered, 0);
    assert.equal(report.chained, 0);

    const stored = await repository.getSocialPublishJob(scheduled.job.id);
    assert.equal(stored?.status, 'PENDING');
    assert.equal(stored?.attempts, 1);
    assert.equal(stored?.scheduledAt.getTime(), DUE.getTime() + 60_000);
    assert.equal(stored?.lastError?.includes('\n'), false);
    assert.equal(stored?.lastError?.includes('\t'), false);
    assert.equal(stored?.lastError?.startsWith('provider refused x'), true);
    assert.equal(stored?.lastError?.length, SOCIAL_JOB_ERROR_MAX_CHARS + 1);
    assert.equal(stored?.lastError?.endsWith('…'), true);
    assert.deepEqual(
      (await repository.listPendingSocialPublishJobs(productId)).map((job) => job.id),
      [scheduled.job.id],
    );
  });

  it('sends nothing and makes no network call during a full offline run', async () => {
    const originalFetch = globalThis.fetch;
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      throw new Error('network access is not allowed in an offline test');
    }) as typeof fetch;

    try {
      const repository = createMemoryRepository();
      const productId = await seedProduct(repository);
      const scheduled = await scheduleSocialPublication(
        repository,
        productId,
        { channel: 'TELEGRAM', scheduledAt: DUE, repeatCount: 2, intervalHours: 24 },
        T0,
      );
      assert.equal(scheduled.ok, true);

      const sent = recorder();
      const report = await runDueSocialJobs(repository, { now: DUE, dispatch: sent.dispatch });

      assert.equal(report.completed, 1);
      assert.equal(report.chained, 1);
      assert.equal(sent.calls.length, 1, 'the only send is the injected fake');
      assert.equal(fetchCalls, 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
