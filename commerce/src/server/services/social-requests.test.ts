import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import {
  approveSellerSocialRequest,
  createSellerSocialRequest,
  listPendingSellerSocialRequests,
  listSellerSocialRequests,
  rejectSellerSocialRequest,
} from '@/server/services/social-requests';
import { createSocialDraft, type SocialDraftSeeder } from '@/server/services/social-drafts';

/**
 * D-205 Phase 4 — the seller social-publish request foundation, against the
 * in-memory double.
 *
 * The promises stated here are the Step 2 rules:
 *  - only an ACTIVE seller, on an OWN PUBLISHED product with at least one
 *    image, may create a TELEGRAM request; foreign, store-owned, DRAFT,
 *    ARCHIVED, no-image and suspended-seller cases fail closed;
 *  - one PENDING request per seller + product + channel (the partial unique
 *    index), and NO new request while an APPROVED request is still in progress
 *    (derived PREPARING / READY / SCHEDULED — OD-P4-3); a REJECTED request or a
 *    terminal publication state allows a new one;
 *  - approval creates or reuses ONLY the existing TELEGRAM draft, marks the
 *    request APPROVED with reviewer/time and creates NO social_publish_jobs row;
 *  - a failed approval (seeder, guard) leaves the request PENDING;
 *  - rejection requires a 1–1000 character reason, leaves any draft untouched
 *    and writes no job; repeats are idempotent and keep the first outcome/reason;
 *  - a seller reads ONLY their own requests; publication state is derived from
 *    the existing draft/job rows, never stored on the request.
 */

const PHONE_A = '09120005001';
const PHONE_B = '09120005002';
const PHONE_S = '09120005003';
const PHONE_P = '09120005004';

const HASH1 = `ab${'c'.repeat(62)}`;
const PATH1 = `products/sha256/ab/${HASH1}.jpg`;
const URL1 = `/media/${PATH1}`;

const AT = new Date('2026-12-23T10:00:00.000Z');

const SEEDER: SocialDraftSeeder = async () => ({
  ok: true,
  seed: {
    caption: 'کپشن آزمایشی محصول',
    telegramText: 'متن تلگرام آزمایشی محصول',
    hashtags: ['مانتو'],
    metaDescription: 'توضیح متای آزمایشی برای محصول کتان با طول کافی برای آزمون.',
    seoKeywords: ['مانتو'],
  },
});

const FAILING_SEEDER: SocialDraftSeeder = async () => ({
  ok: false,
  message: 'موتور کپی در دسترس نیست.',
});

interface Harness {
  repository: CommerceRepository;
  sellerA: string;
  sellerB: string;
  sellerSuspended: string;
  sellerPending: string;
  productA: string;
  productANoImage: string;
  productADraft: string;
  productAArchived: string;
  productB: string;
  productStore: string;
}

async function createProduct(
  repo: CommerceRepository,
  sellerId: string | null,
  key: string,
  options: { status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; image?: boolean } = {},
): Promise<string> {
  const created = await repo.createProductGraph({
    product: {
      categoryId: 'cat-1',
      title: `محصول ${key}`,
      slug: `product-${key}`,
      basePrice: 1_500_000,
      discountPrice: null,
      descriptionRaw: 'توضیح آزمون.',
      descriptionHtml: '<p>توضیح آزمون.</p>',
      fabricType: 'کتان',
      season: 'تابستان',
      careInstructions: null,
      status: options.status ?? 'PUBLISHED',
      sellerId,
    },
    variants: [
      {
        sku: `SKU-${key}`,
        colorName: 'مشکی',
        colorHex: '#111111',
        size: 'M',
        stockQuantity: 5,
        priceOverride: null,
      },
    ],
    images:
      options.image === false
        ? []
        : [
            {
              variantIndex: null,
              storagePath: PATH1,
              publicUrl: URL1,
              thumbnailPath: null,
              thumbnailUrl: null,
              displayOrder: 0,
              isPrimary: true,
            },
          ],
  });
  return created.productId;
}

async function harness(): Promise<Harness> {
  const repository = createMemoryRepository({
    sellers: [
      {
        phone: PHONE_A,
        passwordHash: hashSellerPassword('a-password'),
        shopName: 'فروشگاه الف',
        slug: 'shop-a',
        status: 'ACTIVE',
      },
      {
        phone: PHONE_B,
        passwordHash: hashSellerPassword('b-password'),
        shopName: 'فروشگاه ب',
        slug: 'shop-b',
        status: 'ACTIVE',
      },
      {
        phone: PHONE_S,
        passwordHash: hashSellerPassword('s-password'),
        shopName: 'فروشگاه معلق',
        slug: 'shop-s',
        status: 'SUSPENDED',
      },
      {
        phone: PHONE_P,
        passwordHash: hashSellerPassword('p-password'),
        shopName: 'فروشگاه در انتظار',
        slug: 'shop-p',
        status: 'PENDING',
      },
    ],
  });
  const a = await repository.findSellerLogin(PHONE_A);
  const b = await repository.findSellerLogin(PHONE_B);
  const s = await repository.findSellerLogin(PHONE_S);
  const p = await repository.findSellerLogin(PHONE_P);
  assert.ok(a && b && s && p);

  return {
    repository,
    sellerA: a.sellerId,
    sellerB: b.sellerId,
    sellerSuspended: s.sellerId,
    sellerPending: p.sellerId,
    productA: await createProduct(repository, a.sellerId, 'a'),
    productANoImage: await createProduct(repository, a.sellerId, 'a-noimg', { image: false }),
    productADraft: await createProduct(repository, a.sellerId, 'a-draft', { status: 'DRAFT' }),
    productAArchived: await createProduct(repository, a.sellerId, 'a-arch', { status: 'ARCHIVED' }),
    productB: await createProduct(repository, b.sellerId, 'b'),
    productStore: await createProduct(repository, null, 'store'),
  };
}

function repositoryWith(
  base: CommerceRepository,
  overrides: Partial<CommerceRepository>,
): CommerceRepository {
  return { ...base, ...overrides };
}

async function addJob(
  repo: CommerceRepository,
  productId: string,
  options: {
    channel?: 'TELEGRAM' | 'INSTAGRAM';
    status?: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
    deliveryMode?: 'mock' | 'live' | null;
    key: string;
  },
): Promise<string> {
  const scheduledAt = new Date(Date.now() - 60_000);
  const job = await repo.createSocialPublishJob({
    id: `00000000-0000-4000-8000-${options.key.padStart(12, '0')}`,
    productId,
    bundleId: `bundle-${options.key}`,
    channel: options.channel ?? 'TELEGRAM',
    scheduledAt,
    repeatCount: 1,
    currentIteration: 1,
    intervalHours: null,
    idempotencyKey: `idem-${options.key}`,
  });
  if (options.status === 'PENDING') {
    return job.id;
  }
  const claimed = await repo.claimDueSocialPublishJobs(10, new Date());
  assert.equal(claimed.some((entry) => entry.id === job.id), true);
  if (options.status === 'RUNNING') {
    return job.id;
  }
  const finished = await repo.finishSocialPublishJob(job.id, {
    status: options.status === 'COMPLETED' ? 'COMPLETED' : 'FAILED',
    error: options.status === 'FAILED' ? 'BOOM' : null,
    deliveryMode: options.status === 'COMPLETED' ? (options.deliveryMode ?? null) : null,
  });
  assert.equal(finished, true);
  return job.id;
}

describe('D-205 Phase 4 — seller request creation', () => {
  it('creates a PENDING TELEGRAM request for an own PUBLISHED product with an image', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productA },
      AT,
    );
    assert.ok(created.ok);
    if (!created.ok) return;
    assert.equal(created.request.status, 'PENDING');
    assert.equal(created.request.channel, 'TELEGRAM');
    assert.equal(created.request.sellerId, h.sellerA);
    assert.equal(created.request.productId, h.productA);
    assert.equal(created.request.reviewedBy, null);
    assert.equal(created.request.reviewedAt, null);
    assert.equal(created.request.reason, null);

    // The seller sees it with the derived PENDING_REVIEW state; no draft/job exists.
    const listed = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows.length, 1);
    assert.equal(listed.rows[0]?.derived.state, 'PENDING_REVIEW');
    assert.equal(listed.rows[0]?.productTitle, 'محصول a');
    assert.equal((await h.repository.listSocialPublishJobs(h.productA, 50)).length, 0);
    assert.equal(await h.repository.getSocialDraftByProductChannel(h.productA, 'TELEGRAM'), null);

    // It appears in the owner queue with its seller and product context.
    const queue = await listPendingSellerSocialRequests(h.repository);
    assert.ok(queue.ok);
    assert.equal(queue.items.length, 1);
    assert.equal(queue.items[0]?.request.id, created.request.id);
    assert.equal(queue.items[0]?.seller?.shopName, 'فروشگاه الف');
    assert.equal(queue.items[0]?.product.title, 'محصول a');
  });

  it('fixes the channel to TELEGRAM server-side (a client channel is ignored)', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productA, channel: 'INSTAGRAM' } as never,
      AT,
    );
    assert.ok(created.ok);
    if (!created.ok) return;
    assert.equal(created.request.channel, 'TELEGRAM');
  });

  it('refuses a malformed product id before reading anything', async () => {
    const h = await harness();
    let reads = 0;
    const counting = repositoryWith(h.repository, {
      async getSellerSessionRecord(sellerId) {
        reads += 1;
        return h.repository.getSellerSessionRecord(sellerId);
      },
    });
    for (const productId of ['not-a-uuid', '', null, undefined, 7]) {
      const result = await createSellerSocialRequest(counting, h.sellerA, { productId }, AT);
      assert.equal(result.ok, false, String(productId));
      if (result.ok) continue;
      assert.equal(result.code, 'VALIDATION_ERROR');
    }
    assert.equal(reads, 0);
  });

  it('refuses foreign, store-owned and unknown products as NOT_FOUND', async () => {
    const h = await harness();
    for (const productId of [
      h.productB,
      h.productStore,
      '00000000-0000-4000-8000-000000000099',
    ]) {
      const result = await createSellerSocialRequest(h.repository, h.sellerA, { productId }, AT);
      assert.equal(result.ok, false, productId);
      if (result.ok) continue;
      assert.equal(result.code, 'NOT_FOUND', productId);
    }
    const listed = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows.length, 0);
  });

  it('refuses a DRAFT (pending/rejected CREATE included) or ARCHIVED product', async () => {
    const h = await harness();
    for (const productId of [h.productADraft, h.productAArchived]) {
      const result = await createSellerSocialRequest(h.repository, h.sellerA, { productId }, AT);
      assert.equal(result.ok, false, productId);
      if (result.ok) continue;
      assert.equal(result.code, 'ILLEGAL_STATE', productId);
    }
  });

  it('refuses a PUBLISHED product with no image', async () => {
    const h = await harness();
    const result = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productANoImage },
      AT,
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'VALIDATION_ERROR');
  });

  it('refuses a suspended or pending seller, and an unknown seller id', async () => {
    const h = await harness();
    const suspendedProduct = await createProduct(h.repository, h.sellerSuspended, 's');
    const suspended = await createSellerSocialRequest(
      h.repository,
      h.sellerSuspended,
      { productId: suspendedProduct },
      AT,
    );
    assert.equal(suspended.ok, false);
    if (!suspended.ok) assert.equal(suspended.code, 'ILLEGAL_STATE');

    const pendingProduct = await createProduct(h.repository, h.sellerPending, 'p');
    const pending = await createSellerSocialRequest(
      h.repository,
      h.sellerPending,
      { productId: pendingProduct },
      AT,
    );
    assert.equal(pending.ok, false);
    if (!pending.ok) assert.equal(pending.code, 'ILLEGAL_STATE');

    const missing = await createSellerSocialRequest(
      h.repository,
      '00000000-0000-4000-8000-0000000000aa',
      { productId: h.productA },
      AT,
    );
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.code, 'NOT_FOUND');
  });

  it('refuses a duplicate PENDING request (and the repository index backs it)', async () => {
    const h = await harness();
    const first = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(first.ok);
    const second = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.code, 'CONFLICT');

    // The partial unique index itself: a second PENDING insert returns null.
    const direct = await h.repository.createSellerSocialRequest({
      id: '00000000-0000-4000-8000-0000000000bb',
      sellerId: h.sellerA,
      productId: h.productA,
      channel: 'TELEGRAM',
      createdAt: AT,
    });
    assert.equal(direct, null);

    const listed = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows.length, 1);
  });
});

describe('D-205 Phase 4 — OD-P4-3: a pending or in-progress request blocks a new one', () => {
  it('blocks PREPARING, READY and SCHEDULED; allows REJECTED and terminal publication states', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(created.ok);
    if (!created.ok) return;
    const requestId = created.request.id;
    const approvedAt = new Date('2026-12-23T10:05:00.000Z');
    const approved = await approveSellerSocialRequest(h.repository, {
      requestId,
      reviewer: 'owner',
      now: approvedAt,
      seeder: SEEDER,
    });
    assert.ok(approved.ok);
    if (!approved.ok) return;
    assert.equal(approved.draftCreated, true);
    const draftId = approved.draftId as string;

    // PREPARING (draft exists, not approved for its current revision) → blocked.
    const preparing = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.equal(preparing.ok, false);
    if (!preparing.ok) assert.equal(preparing.code, 'CONFLICT');

    // READY (draft approved for the current revision, no job yet) → blocked.
    const staged = await h.repository.recordSocialDraftStaged(draftId, {
      revision: 1,
      bundleId: 'bundle-1',
      slot: new Date('2026-12-24T10:00:00.000Z'),
    });
    assert.ok(staged);
    const draftApproved = await h.repository.recordSocialDraftApproved(draftId, {
      revision: 1,
      at: new Date('2026-12-23T10:06:00.000Z'),
      by: 'owner',
    });
    assert.ok(draftApproved);
    const ready = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.equal(ready.ok, false);
    if (!ready.ok) assert.equal(ready.code, 'CONFLICT');

    // SCHEDULED (a PENDING job created after the approval) → blocked.
    const jobId = await addJob(h.repository, h.productA, { key: '1', status: 'PENDING' });
    const scheduled = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.equal(scheduled.ok, false);
    if (!scheduled.ok) assert.equal(scheduled.code, 'CONFLICT');

    // Derived state through the seller read is SCHEDULED with the existing label.
    const listed = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows[0]?.derived.state, 'SCHEDULED');
    assert.equal(listed.rows[0]?.derived.label, 'در انتظار');

    // COMPLETED (mock) is terminal → a new request is allowed.
    const claimed = await h.repository.claimDueSocialPublishJobs(10, new Date());
    assert.equal(claimed.some((entry) => entry.id === jobId), true);
    assert.equal(
      await h.repository.finishSocialPublishJob(jobId, {
        status: 'COMPLETED',
        deliveryMode: 'mock',
      }),
      true,
    );
    const afterPublished = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(afterPublished.ok);
    assert.equal(afterPublished.rows[0]?.derived.state, 'PUBLISHED');
    assert.equal(afterPublished.rows[0]?.derived.deliveryMode, 'mock');
    assert.equal(afterPublished.rows[0]?.derived.label, 'ثبت آزمایشی');

    const second = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productA },
      new Date('2026-12-23T12:00:00.000Z'),
    );
    assert.ok(second.ok);
    if (!second.ok) return;

    // The first request row stays APPROVED as audit; the new one is PENDING.
    const listed2 = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(listed2.ok);
    assert.equal(listed2.rows.length, 2);
    assert.deepEqual(
      listed2.rows.map((row) => row.status).sort(),
      ['APPROVED', 'PENDING'],
    );
  });

  it('allows a new request after a terminal FAILED job and after a REJECTED request', async () => {
    const h = await harness();
    const first = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(first.ok);
    if (!first.ok) return;
    const approved = await approveSellerSocialRequest(h.repository, {
      requestId: first.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder: SEEDER,
    });
    assert.ok(approved.ok);

    await addJob(h.repository, h.productA, { key: '2', status: 'FAILED' });
    const listed = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows[0]?.derived.state, 'FAILED');
    const retry = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productA },
      new Date('2026-12-23T12:00:00.000Z'),
    );
    assert.ok(retry.ok);
    if (!retry.ok) return;

    // Reject the new PENDING request → another request is allowed afterwards.
    const rejected = await rejectSellerSocialRequest(h.repository, {
      requestId: retry.request.id,
      reason: 'تصویر مناسب نیست',
      reviewer: 'owner',
      now: new Date('2026-12-23T12:05:00.000Z'),
    });
    assert.ok(rejected.ok);
    const third = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productA },
      new Date('2026-12-23T12:10:00.000Z'),
    );
    assert.ok(third.ok);
  });

  it('does not count a job from another channel, nor an approved request without a draft', async () => {
    const h = await harness();
    const first = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(first.ok);
    if (!first.ok) return;
    const approved = await approveSellerSocialRequest(h.repository, {
      requestId: first.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder: SEEDER,
    });
    assert.ok(approved.ok);
    if (!approved.ok) return;

    // Delete the draft → the approved request derives to APPROVED (no draft), not
    // in the OD-P4-3 blocking set → a new request is allowed.
    assert.equal(await h.repository.deleteSocialDraft(approved.draftId as string), true);
    const listed = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows[0]?.derived.state, 'APPROVED');
    const second = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productA },
      new Date('2026-12-23T12:00:00.000Z'),
    );
    assert.ok(second.ok);
    if (!second.ok) return;

    // Fresh product: approve, then an INSTAGRAM job after approval must not
    // make the TELEGRAM request SCHEDULED / block it.
    const product2 = await createProduct(h.repository, h.sellerA, 'a2');
    const req = await createSellerSocialRequest(h.repository, h.sellerA, { productId: product2 }, AT);
    assert.ok(req.ok);
    if (!req.ok) return;
    const ok2 = await approveSellerSocialRequest(h.repository, {
      requestId: req.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder: SEEDER,
    });
    assert.ok(ok2.ok);
    await addJob(h.repository, product2, { key: '3', channel: 'INSTAGRAM', status: 'PENDING' });
    const listed2 = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(listed2.ok);
    const view = listed2.rows.find((row) => row.productId === product2);
    assert.equal(view?.derived.state, 'PREPARING');
  });
});

describe('D-205 Phase 4 — approval creates/reuses only the TELEGRAM draft (OD-P4-2)', () => {
  it('creates the draft once, marks APPROVED with reviewer/time and creates no job', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(created.ok);
    if (!created.ok) return;

    let seedCalls = 0;
    const seeder: SocialDraftSeeder = async (product) => {
      seedCalls += 1;
      return SEEDER(product);
    };
    const approved = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder,
    });
    assert.ok(approved.ok);
    if (!approved.ok) return;
    assert.equal(approved.applied, true);
    assert.equal(approved.already, false);
    assert.equal(approved.draftCreated, true);
    assert.equal(seedCalls, 1);
    assert.ok(approved.draftId);

    // The request is APPROVED with the reviewer and time.
    const row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.status, 'APPROVED');
    assert.equal(row?.reviewedBy, 'owner');
    assert.equal(row?.reviewedAt?.toISOString(), '2026-12-23T10:05:00.000Z');

    // The draft is the existing TELEGRAM draft, seeded and NOT staged/approved.
    const draft = await h.repository.getSocialDraftByProductChannel(h.productA, 'TELEGRAM');
    assert.ok(draft);
    assert.equal(draft.id, approved.draftId);
    assert.equal(draft.channel, 'TELEGRAM');
    assert.equal(draft.createdBy, 'owner');
    assert.equal(draft.telegramText, 'متن تلگرام آزمایشی محصول');
    assert.equal(draft.revision, 1);
    assert.equal(draft.stagedBundleId, null);
    assert.equal(draft.approvedRevision, null);
    // Exactly ONE draft row for the product/channel pair.
    const allDrafts = await h.repository.listSocialDrafts();
    assert.equal(allDrafts.length, 1);

    // NOTHING was created in the publish queue — no job, no schedule, no dispatch.
    assert.equal((await h.repository.listSocialPublishJobs(h.productA, 50)).length, 0);

    // Derived state is PREPARING (draft exists, not approved for its revision).
    const listed = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows[0]?.derived.state, 'PREPARING');
  });

  it('reuses an existing TELEGRAM draft and never calls the seeder again', async () => {
    const h = await harness();
    const existing = await createSocialDraft(
      h.repository,
      { productId: h.productA, channel: 'TELEGRAM' },
      { actor: 'owner', seeder: SEEDER },
    );
    assert.ok(existing.ok);
    if (!existing.ok) return;
    await h.repository.updateSocialDraftContent(existing.draft.id, 1, {
      caption: existing.draft.caption,
      telegramText: 'متن دستی مالک',
      hashtags: existing.draft.hashtags,
      metaDescription: existing.draft.metaDescription,
      seoKeywords: existing.draft.seoKeywords,
      imageIds: existing.draft.imageIds,
      aspectRatio: existing.draft.aspectRatio,
    });

    const created = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(created.ok);
    if (!created.ok) return;
    let seedCalls = 0;
    const seeder: SocialDraftSeeder = async (product) => {
      seedCalls += 1;
      return SEEDER(product);
    };
    const approved = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder,
    });
    assert.ok(approved.ok);
    if (!approved.ok) return;
    assert.equal(approved.draftCreated, false);
    assert.equal(approved.draftId, existing.draft.id);
    assert.equal(seedCalls, 0);
    const draft = await h.repository.getSocialDraft(existing.draft.id);
    assert.equal(draft?.telegramText, 'متن دستی مالک');
    assert.equal((await h.repository.listSocialDrafts()).length, 1);
    assert.equal((await h.repository.listSocialPublishJobs(h.productA, 50)).length, 0);
  });

  it('leaves the request PENDING when the draft cannot be created or a guard fails', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(created.ok);
    if (!created.ok) return;
    const requestId = created.request.id;

    // 1) the seeder fails → PREVIEW_UNAVAILABLE, still PENDING, no draft.
    const seedFailed = await approveSellerSocialRequest(h.repository, {
      requestId,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder: FAILING_SEEDER,
    });
    assert.equal(seedFailed.ok, false);
    if (!seedFailed.ok) assert.equal(seedFailed.code, 'PREVIEW_UNAVAILABLE');
    let row = await h.repository.getSellerSocialRequest(requestId);
    assert.equal(row?.status, 'PENDING');
    assert.equal(row?.reviewedBy, null);
    assert.equal(await h.repository.getSocialDraftByProductChannel(h.productA, 'TELEGRAM'), null);

    // 2) image-less product at approval time → VALIDATION_ERROR, still PENDING.
    const noImageProduct = await createProduct(h.repository, h.sellerA, 'a-ok');
    const req2 = await createSellerSocialRequest(h.repository, h.sellerA, { productId: noImageProduct }, AT);
    assert.ok(req2.ok);
    if (!req2.ok) return;
    // Wipe the image in the double through a draft-less path: the memory double
    // has no image delete helper, so simulate the guard by a repository whose
    // product editor reports no images for that product.
    const noImagesAtApproval = repositoryWith(h.repository, {
      async getSellerProductEditor(sellerId, productId) {
        const editor = await h.repository.getSellerProductEditor(sellerId, productId);
        if (editor === null || productId !== noImageProduct) return editor;
        return { ...editor, images: [] };
      },
    });
    const noImage = await approveSellerSocialRequest(noImagesAtApproval, {
      requestId: req2.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder: SEEDER,
    });
    assert.equal(noImage.ok, false);
    if (!noImage.ok) assert.equal(noImage.code, 'VALIDATION_ERROR');
    row = await h.repository.getSellerSocialRequest(req2.request.id);
    assert.equal(row?.status, 'PENDING');

    // 3) product unpublished after the request → ILLEGAL_STATE, still PENDING.
    const product3 = await createProduct(h.repository, h.sellerA, 'a3');
    const req3 = await createSellerSocialRequest(h.repository, h.sellerA, { productId: product3 }, AT);
    assert.ok(req3.ok);
    if (!req3.ok) return;
    const unpublishedAtApproval = repositoryWith(h.repository, {
      async getSellerProductEditor(sellerId, productId) {
        const editor = await h.repository.getSellerProductEditor(sellerId, productId);
        if (editor === null || productId !== product3) return editor;
        return { ...editor, status: 'DRAFT' as const };
      },
    });
    const unpublished = await approveSellerSocialRequest(unpublishedAtApproval, {
      requestId: req3.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder: SEEDER,
    });
    assert.equal(unpublished.ok, false);
    if (!unpublished.ok) assert.equal(unpublished.code, 'ILLEGAL_STATE');
    row = await h.repository.getSellerSocialRequest(req3.request.id);
    assert.equal(row?.status, 'PENDING');
    assert.equal(await h.repository.getSocialDraftByProductChannel(product3, 'TELEGRAM'), null);

    // 4) seller suspended after the request → ILLEGAL_STATE, still PENDING.
    const product4 = await createProduct(h.repository, h.sellerA, 'a4');
    const req4 = await createSellerSocialRequest(h.repository, h.sellerA, { productId: product4 }, AT);
    assert.ok(req4.ok);
    if (!req4.ok) return;
    const suspendedAtApproval = repositoryWith(h.repository, {
      async getSellerSessionRecord(sellerId) {
        const record = await h.repository.getSellerSessionRecord(sellerId);
        if (record === null || sellerId !== h.sellerA) return record;
        return { ...record, status: 'SUSPENDED' as const };
      },
    });
    const suspended = await approveSellerSocialRequest(suspendedAtApproval, {
      requestId: req4.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder: SEEDER,
    });
    assert.equal(suspended.ok, false);
    if (!suspended.ok) assert.equal(suspended.code, 'ILLEGAL_STATE');
    row = await h.repository.getSellerSocialRequest(req4.request.id);
    assert.equal(row?.status, 'PENDING');
  });

  it('is idempotent: a repeated approval changes nothing and keeps the first reviewer', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(created.ok);
    if (!created.ok) return;
    const first = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder: SEEDER,
    });
    assert.ok(first.ok);
    if (!first.ok) return;

    let seedCalls = 0;
    const seeder: SocialDraftSeeder = async (product) => {
      seedCalls += 1;
      return SEEDER(product);
    };
    const second = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner2',
      now: new Date('2026-12-23T11:00:00.000Z'),
      seeder,
    });
    assert.ok(second.ok);
    if (!second.ok) return;
    assert.equal(second.applied, false);
    assert.equal(second.already, true);
    assert.equal(second.draftId, first.draftId);
    assert.equal(second.draftCreated, false);
    assert.equal(seedCalls, 0);
    const row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.reviewedBy, 'owner');
    assert.equal(row?.reviewedAt?.toISOString(), '2026-12-23T10:05:00.000Z');
    assert.equal((await h.repository.listSocialPublishJobs(h.productA, 50)).length, 0);
  });

  it('refuses approving a REJECTED request and unknown/malformed ids', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(created.ok);
    if (!created.ok) return;
    const rejected = await rejectSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reason: 'فعلاً انتشار نمی‌خواهیم',
      reviewer: 'owner',
      now: AT,
    });
    assert.ok(rejected.ok);
    const approveRejected = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      seeder: SEEDER,
    });
    assert.equal(approveRejected.ok, false);
    if (!approveRejected.ok) assert.equal(approveRejected.code, 'ILLEGAL_STATE');
    const row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.status, 'REJECTED');
    assert.equal(await h.repository.getSocialDraftByProductChannel(h.productA, 'TELEGRAM'), null);

    const unknown = await approveSellerSocialRequest(h.repository, {
      requestId: '00000000-0000-4000-8000-0000000000cc',
      reviewer: 'owner',
      seeder: SEEDER,
    });
    assert.equal(unknown.ok, false);
    if (!unknown.ok) assert.equal(unknown.code, 'NOT_FOUND');
    const malformed = await approveSellerSocialRequest(h.repository, { requestId: 'x', reviewer: 'owner' });
    assert.equal(malformed.ok, false);
    if (!malformed.ok) assert.equal(malformed.code, 'NOT_FOUND');
  });
});

describe('D-205 Phase 4 — rejection: reason required, draft untouched, idempotent', () => {
  it('validates the 1–1000 character reason and leaves the request PENDING on failure', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(created.ok);
    if (!created.ok) return;
    for (const reason of ['', '   ', null, undefined, 42, 'x'.repeat(1001)]) {
      const result = await rejectSellerSocialRequest(h.repository, {
        requestId: created.request.id,
        reason,
        reviewer: 'owner',
        now: AT,
      });
      assert.equal(result.ok, false, JSON.stringify(reason)?.slice(0, 20));
      if (result.ok) continue;
      assert.equal(result.code, 'VALIDATION_ERROR');
    }
    const row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.status, 'PENDING');
    assert.equal(row?.reason, null);

    // Exactly 1000 characters is accepted (and trimmed).
    const accepted = await rejectSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reason: `  ${'ی'.repeat(1000)}  `,
      reviewer: 'owner',
      now: AT,
    });
    assert.ok(accepted.ok);
    if (!accepted.ok) return;
    assert.equal(accepted.applied, true);
    const decided = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(decided?.status, 'REJECTED');
    assert.equal(decided?.reason?.length, 1000);
    assert.equal(decided?.reviewedBy, 'owner');
    assert.equal(decided?.reviewedAt?.toISOString(), AT.toISOString());
  });

  it('leaves any existing draft untouched and creates no job', async () => {
    const h = await harness();
    const existing = await createSocialDraft(
      h.repository,
      { productId: h.productA, channel: 'TELEGRAM' },
      { actor: 'owner', seeder: SEEDER },
    );
    assert.ok(existing.ok);
    if (!existing.ok) return;
    const before = await h.repository.getSocialDraft(existing.draft.id);
    const created = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(created.ok);
    if (!created.ok) return;
    const rejected = await rejectSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reason: 'دلیل رد آزمایشی',
      reviewer: 'owner',
      now: AT,
    });
    assert.ok(rejected.ok);
    assert.deepEqual(await h.repository.getSocialDraft(existing.draft.id), before);
    assert.equal((await h.repository.listSocialPublishJobs(h.productA, 50)).length, 0);
    const row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.status, 'REJECTED');
    assert.equal(row?.reason, 'دلیل رد آزمایشی');
  });

  it('is idempotent and keeps the FIRST reason; approving afterwards is refused', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(created.ok);
    if (!created.ok) return;
    const first = await rejectSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reason: 'دلیل نخست',
      reviewer: 'owner',
      now: AT,
    });
    assert.ok(first.ok);
    const again = await rejectSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reason: 'دلیل دوم',
      reviewer: 'owner2',
      now: new Date('2026-12-23T11:00:00.000Z'),
    });
    assert.ok(again.ok);
    if (!again.ok) return;
    assert.equal(again.applied, false);
    assert.equal(again.already, true);
    const row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.reason, 'دلیل نخست');
    assert.equal(row?.reviewedBy, 'owner');
    assert.equal(row?.reviewedAt?.toISOString(), AT.toISOString());
  });

  it('refuses rejecting an APPROVED request and unknown/malformed ids', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    assert.ok(created.ok);
    if (!created.ok) return;
    const approved = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      now: AT,
      seeder: SEEDER,
    });
    assert.ok(approved.ok);
    const rejectApproved = await rejectSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reason: 'دیر شد',
      reviewer: 'owner',
      now: new Date('2026-12-23T11:00:00.000Z'),
    });
    assert.equal(rejectApproved.ok, false);
    if (!rejectApproved.ok) assert.equal(rejectApproved.code, 'ILLEGAL_STATE');
    const row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.status, 'APPROVED');
    assert.equal(row?.reason, null);

    const unknown = await rejectSellerSocialRequest(h.repository, {
      requestId: '00000000-0000-4000-8000-0000000000dd',
      reason: 'دلیل',
      reviewer: 'owner',
    });
    assert.equal(unknown.ok, false);
    if (!unknown.ok) assert.equal(unknown.code, 'NOT_FOUND');
    const malformed = await rejectSellerSocialRequest(h.repository, {
      requestId: 'nope',
      reason: 'دلیل',
      reviewer: 'owner',
    });
    assert.equal(malformed.ok, false);
    if (!malformed.ok) assert.equal(malformed.code, 'NOT_FOUND');
  });
});

describe('D-205 Phase 4 — seller isolation in the service reads', () => {
  it('lists only the seller’s own requests and never another seller’s', async () => {
    const h = await harness();
    await createSellerSocialRequest(h.repository, h.sellerA, { productId: h.productA }, AT);
    await createSellerSocialRequest(h.repository, h.sellerB, { productId: h.productB }, AT);

    const forA = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(forA.ok);
    assert.deepEqual(forA.rows.map((row) => row.productId), [h.productA]);
    const forB = await listSellerSocialRequests(h.repository, h.sellerB);
    assert.ok(forB.ok);
    assert.deepEqual(forB.rows.map((row) => row.productId), [h.productB]);
  });

  it('answers a fixed failure message when the read throws', async () => {
    const h = await harness();
    const failing = repositoryWith(h.repository, {
      async listSellerSocialRequests() {
        throw new Error('postgresql://user:secret@host/db');
      },
    });
    const listed = await listSellerSocialRequests(failing, h.sellerA);
    assert.equal(listed.ok, false);
    if (!listed.ok) {
      assert.equal(listed.message.includes('postgresql://'), false);
    }
  });
});
