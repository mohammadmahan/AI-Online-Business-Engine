import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildIdempotencyKey } from '@/lib/social-schedule';
import { validProductPayload } from '@/lib/validation.fixtures';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import { createProduct } from '@/server/services/products';
import {
  approveScheduledSocialPublication,
  cancelSocialPublication,
  listPendingSocialPublications,
  listSocialPublications,
  scheduleSocialPublication,
  type SocialApproveRunner,
} from '@/server/services/social-schedule';

/**
 * D-197 Phase 1 — scheduling against the in-memory repository.
 *
 * The real product write path creates the fixture product, so a job foreign key
 * points at a row that exists for the same reason it would in Postgres. No
 * worker exists in this phase, so a `PENDING` row is the whole outcome: nothing
 * is sent and no message text is stored on the job.
 */

const NOW = new Date('2026-12-13T09:00:00.000Z');
const LATER = '2027-01-05T12:30:00.000Z';

let fixtureSequence = 0;

async function seedProduct(repository: CommerceRepository): Promise<string> {
  fixtureSequence += 1;
  const slug = `social-schedule-${fixtureSequence}`;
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
    MEDIA_LOCAL_DIR: '/tmp/commerce-social-schedule-test',
  });
  assert.equal(created.ok, true);
  if (!created.ok) {
    throw new Error('fixture product was refused');
  }
  return created.productId;
}

describe('scheduleSocialPublication', () => {
  it('inserts one PENDING job with a derived idempotency key', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    const result = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'TELEGRAM', scheduledAt: LATER },
      NOW,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.job.productId, productId);
    assert.equal(result.job.channel, 'TELEGRAM');
    assert.equal(result.job.status, 'PENDING');
    assert.equal(result.job.repeatCount, 1);
    assert.equal(result.job.currentIteration, 1);
    assert.equal(result.job.intervalHours, null);
    assert.equal(result.job.parentJobId, null);
    assert.equal(result.job.scheduledAt.toISOString(), LATER);
    assert.equal(
      result.job.idempotencyKey,
      buildIdempotencyKey(result.job.id, 1, new Date(LATER)),
    );

    const pending = await repository.listPendingSocialPublishJobs(productId);
    assert.equal(pending.length, 1);
    assert.equal(pending[0]?.id, result.job.id);
  });

  it('keeps a recurring series on one row for the first iteration', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    const result = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'INSTAGRAM', scheduledAt: LATER, repeatCount: 3, intervalHours: 48 },
      NOW,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.job.repeatCount, 3);
    assert.equal(result.job.currentIteration, 1);
    assert.equal(result.job.intervalHours, 48);
  });

  it('refuses an unknown product and a malformed id', async () => {
    const repository = createMemoryRepository();
    const input = { channel: 'TELEGRAM', scheduledAt: LATER };

    const unknown = await scheduleSocialPublication(
      repository,
      '00000000-0000-4000-8000-000000000000',
      input,
      NOW,
    );
    assert.equal(unknown.ok, false);
    if (!unknown.ok) assert.equal(unknown.code, 'NOT_FOUND');

    const malformed = await scheduleSocialPublication(repository, 'not-a-uuid', input, NOW);
    assert.equal(malformed.ok, false);
    if (!malformed.ok) assert.equal(malformed.code, 'NOT_FOUND');
  });

  it('refuses a bad schedule with field-level issues and writes nothing', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    const result = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'TELEGRAM', scheduledAt: '2020-01-01T00:00:00Z' },
      NOW,
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'VALIDATION_ERROR');
    assert.deepEqual(result.issues?.map((entry) => entry.field), ['scheduledAt']);
    assert.deepEqual(await repository.listPendingSocialPublishJobs(productId), []);
  });
});

describe('listPendingSocialPublications', () => {
  it('returns the pending queue earliest first and hides cancelled jobs', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const base = { channel: 'TELEGRAM' as const };

    const second = await scheduleSocialPublication(
      repository,
      productId,
      { ...base, scheduledAt: '2027-02-01T09:00:00Z' },
      NOW,
    );
    const first = await scheduleSocialPublication(
      repository,
      productId,
      { ...base, scheduledAt: '2027-01-01T09:00:00Z' },
      NOW,
    );
    assert.equal(second.ok && first.ok, true);
    if (!second.ok || !first.ok) return;

    const listed = await listPendingSocialPublications(repository, productId);
    assert.equal(listed.ok, true);
    if (!listed.ok) return;
    assert.deepEqual(
      listed.jobs.map((job) => job.id),
      [first.job.id, second.job.id],
    );

    await cancelSocialPublication(repository, first.job.id);
    const after = await listPendingSocialPublications(repository, productId);
    assert.equal(after.ok, true);
    if (!after.ok) return;
    assert.deepEqual(
      after.jobs.map((job) => job.id),
      [second.job.id],
    );
  });

  it('refuses an unknown product', async () => {
    const repository = createMemoryRepository();
    const result = await listPendingSocialPublications(
      repository,
      '00000000-0000-4000-8000-000000000000',
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, 'NOT_FOUND');
  });
});

describe('listSocialPublications', () => {
  it('returns the queue and its history, newest first', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const first = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'TELEGRAM', scheduledAt: '2027-01-01T09:00:00Z' },
      NOW,
    );
    const second = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'INSTAGRAM', scheduledAt: '2027-02-01T09:00:00Z' },
      NOW,
    );
    assert.equal(first.ok && second.ok, true);
    if (!first.ok || !second.ok) return;
    await cancelSocialPublication(repository, first.job.id);

    const listed = await listSocialPublications(repository, productId);
    assert.equal(listed.ok, true);
    if (!listed.ok) return;
    assert.deepEqual(
      listed.jobs.map((job) => job.id),
      [second.job.id, first.job.id],
    );
    assert.deepEqual(
      listed.jobs.map((job) => job.status),
      ['PENDING', 'CANCELLED'],
    );
  });

  it('refuses an unknown product', async () => {
    const repository = createMemoryRepository();
    const result = await listSocialPublications(
      repository,
      '00000000-0000-4000-8000-000000000000',
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, 'NOT_FOUND');
  });
});

describe('approveScheduledSocialPublication', () => {
  it('approves the exact bundle and enqueues without dispatching', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const requests: unknown[] = [];
    const runPublish: SocialApproveRunner = async (request) => {
      requests.push(request);
      return { ok: true, document: { bundle_id: request.bundle_id } };
    };
    const bundleId = 'social-bundle|abc';

    const result = await approveScheduledSocialPublication(
      repository,
      runPublish,
      {
        actor: 'admin',
        bundleId,
        productId,
        scheduleInput: { channel: 'TELEGRAM', scheduledAt: LATER },
        now: NOW,
      },
    );

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.job.bundleId, bundleId);
    assert.equal(result.job.channel, 'TELEGRAM');
    assert.equal(result.job.status, 'PENDING');
    assert.equal(result.job.repeatCount, 1);
    assert.deepEqual(requests, [
      { action: 'approve', actor: 'admin', bundle_id: bundleId },
    ]);
    const pending = await repository.listPendingSocialPublishJobs(productId);
    assert.equal(pending.length, 1);
    assert.equal(pending[0]?.bundleId, bundleId);
  });

  it('refuses recurrence in the approved path before approving', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    let called = false;
    const runPublish: SocialApproveRunner = async () => {
      called = true;
      return { ok: true, document: {} };
    };

    const result = await approveScheduledSocialPublication(
      repository,
      runPublish,
      {
        actor: 'admin',
        bundleId: 'social-bundle|abc',
        productId,
        scheduleInput: {
          channel: 'TELEGRAM',
          scheduledAt: LATER,
          repeatCount: 3,
          intervalHours: 24,
        },
        now: NOW,
      },
    );

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.code, 'VALIDATION_ERROR');
      assert.match(result.message, /تکرار/);
    }
    assert.equal(called, false);
  });
});

describe('cancelSocialPublication', () => {
  it('cancels a pending job exactly once', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const scheduled = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'TELEGRAM', scheduledAt: LATER },
      NOW,
    );
    assert.equal(scheduled.ok, true);
    if (!scheduled.ok) return;

    const first = await cancelSocialPublication(repository, scheduled.job.id);
    assert.equal(first.ok, true);

    const again = await cancelSocialPublication(repository, scheduled.job.id);
    assert.equal(again.ok, false);
    if (!again.ok) assert.equal(again.code, 'NOT_CANCELLABLE');
    assert.deepEqual(await repository.listPendingSocialPublishJobs(productId), []);
  });

  it('refuses an unknown or malformed job id', async () => {
    const repository = createMemoryRepository();
    const unknown = await cancelSocialPublication(
      repository,
      '00000000-0000-4000-8000-000000000000',
    );
    assert.equal(unknown.ok, false);
    if (!unknown.ok) assert.equal(unknown.code, 'NOT_CANCELLABLE');

    const malformed = await cancelSocialPublication(repository, 'nope');
    assert.equal(malformed.ok, false);
    if (!malformed.ok) assert.equal(malformed.code, 'NOT_FOUND');
  });

  it('refuses a job that the dispatcher already claimed', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const scheduled = await scheduleSocialPublication(
      repository,
      productId,
      { channel: 'TELEGRAM', scheduledAt: LATER },
      NOW,
    );
    assert.equal(scheduled.ok, true);
    if (!scheduled.ok) return;

    // Phase 2 will claim rows; the repository double is the only way to reach
    // that state today, and a claimed row must never be overwritten.
    const rows = await repository.listPendingSocialPublishJobs(productId);
    const claimed = rows[0];
    assert.ok(claimed);
    (claimed as { status: string }).status = 'RUNNING';

    const result = await cancelSocialPublication(repository, claimed.id);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, 'NOT_CANCELLABLE');
  });
});
