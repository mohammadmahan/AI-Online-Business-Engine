import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildAdminSellerSocialRequestRows } from '@/lib/admin-seller-requests';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import { createSocialDraft, type SocialDraftSeeder } from '@/server/services/social-drafts';
import {
  approveSellerSocialRequest,
  createSellerSocialRequest,
  listPendingSellerSocialRequests,
  rejectSellerSocialRequest,
} from '@/server/services/social-requests';

/**
 * D-205 Phase 4 (Step 4) — the admin decision workflow on top of the Step 2
 * seller social-request service, against the in-memory double.
 *
 * Promises pinned here:
 *  - the owner queue lists ONLY PENDING requests with seller, product and
 *    channel; a decided request leaves the queue;
 *  - approval creates or reuses exactly ONE TELEGRAM draft, marks the request
 *    APPROVED with the reviewer/time, and creates NO job, staging, approval of
 *    a bundle, schedule or dispatch;
 *  - a draft failure leaves the request PENDING and the queue keeps it;
 *  - rejection requires a 1–1000 character reason, stores reviewer/time/reason,
 *    leaves any draft untouched and creates no job;
 *  - repeated same decisions are idempotent (first outcome and first reason
 *    stand); conflicting later decisions are refused;
 *  - tampered request/product/seller ids cannot cross ownership boundaries or
 *    approve a product that is no longer an eligible seller product.
 */

const PHONE_A = '09120007001';
const PHONE_B = '09120007002';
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
  productA: string;
  productB: string;
}

async function createProduct(
  repo: CommerceRepository,
  sellerId: string,
  key: string,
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
      status: 'PUBLISHED',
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
    images: [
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
    ],
  });
  const a = await repository.findSellerLogin(PHONE_A);
  const b = await repository.findSellerLogin(PHONE_B);
  assert.ok(a && b);
  return {
    repository,
    sellerA: a.sellerId,
    sellerB: b.sellerId,
    productA: await createProduct(repository, a.sellerId, 'a'),
    productB: await createProduct(repository, b.sellerId, 'b'),
  };
}

function repositoryWith(
  base: CommerceRepository,
  overrides: Partial<CommerceRepository>,
): CommerceRepository {
  return { ...base, ...overrides };
}

async function jobCount(repo: CommerceRepository, productId: string): Promise<number> {
  const jobs = await repo.listSocialPublishJobs(productId, 50);
  return jobs.length;
}

describe('D-205 Phase 4 (Step 4) — admin queue lists only PENDING requests', () => {
  it('returns seller/shop, product, channel and time, and drops decided requests', async () => {
    const h = await harness();
    const reqA = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productA },
      AT,
    );
    const reqB = await createSellerSocialRequest(
      h.repository,
      h.sellerB,
      { productId: h.productB },
      new Date('2026-12-23T10:01:00.000Z'),
    );
    assert.ok(reqA.ok && reqB.ok);
    if (!reqA.ok || !reqB.ok) return;

    // Reject seller B's request: only A's remains in the decision queue.
    const rejected = await rejectSellerSocialRequest(h.repository, {
      requestId: reqB.request.id,
      reason: 'تصویر مناسب نیست',
      reviewer: 'owner',
      now: new Date('2026-12-23T10:02:00.000Z'),
    });
    assert.ok(rejected.ok);

    const queue = await listPendingSellerSocialRequests(h.repository);
    assert.ok(queue.ok);
    if (!queue.ok) return;
    assert.equal(queue.items.length, 1);
    const item = queue.items[0]!;
    assert.equal(item.request.id, reqA.request.id);
    assert.equal(item.request.status, 'PENDING');
    assert.equal(item.request.channel, 'TELEGRAM');
    assert.equal(item.request.createdAt.toISOString(), AT.toISOString());
    assert.equal(item.product.id, h.productA);
    assert.equal(item.product.title, 'محصول a');
    assert.equal(item.product.slug, 'product-a');
    assert.equal(item.product.status, 'PUBLISHED');
    assert.equal(item.seller?.shopName, 'فروشگاه الف');
    assert.equal(item.seller?.phone, PHONE_A);

    // The view row maps the same facts and the existing-draft/image lookups.
    const rows = buildAdminSellerSocialRequestRows(queue.items, {
      imageByProduct: new Map([[h.productA, URL1]]),
      telegramDraftByProduct: new Map(),
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.sellerShopName, 'فروشگاه الف');
    assert.equal(rows[0]?.productTitle, 'محصول a');
    assert.equal(rows[0]?.productSlug, 'product-a');
    assert.equal(rows[0]?.channel, 'TELEGRAM');
    assert.equal(rows[0]?.createdAt.toISOString(), AT.toISOString());

    // Approving A empties the queue; neither decided request returns.
    const approved = await approveSellerSocialRequest(h.repository, {
      requestId: reqA.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:03:00.000Z'),
      seeder: SEEDER,
    });
    assert.ok(approved.ok);
    const empty = await listPendingSellerSocialRequests(h.repository);
    assert.ok(empty.ok);
    assert.equal(empty.items.length, 0);
  });
});

describe('D-205 Phase 4 (Step 4) — approval hand-off', () => {
  it('creates exactly one TELEGRAM draft, marks APPROVED, and creates no job', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productA },
      AT,
    );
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

    const row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.status, 'APPROVED');
    assert.equal(row?.reviewedBy, 'owner');
    assert.equal(row?.reviewedAt?.toISOString(), '2026-12-23T10:05:00.000Z');

    const drafts = await h.repository.listSocialDrafts();
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0]?.draft.id, approved.draftId);
    assert.equal(drafts[0]?.draft.channel, 'TELEGRAM');
    assert.equal(drafts[0]?.draft.createdBy, 'owner');

    // Nothing staged, ledger-approved, scheduled or dispatched: the draft is
    // still a plain working draft and no publish job exists.
    const draft = await h.repository.getSocialDraft(approved.draftId as string);
    assert.ok(draft);
    assert.equal(draft.stagedBundleId, null);
    assert.equal(draft.stagedSlot, null);
    assert.equal(draft.stagedRevision, null);
    assert.equal(draft.approvedRevision, null);
    assert.equal(draft.approvedAt, null);
    assert.equal(await jobCount(h.repository, h.productA), 0);
    assert.equal(
      (await h.repository.listSocialPublishJobsForProducts([h.productA], 50)).length,
      0,
    );
    assert.equal((await h.repository.listSocialPosts(h.productA)).length, 0);

    // A retry is idempotent: first reviewer/time stand, no second draft/job.
    let retrySeeds = 0;
    const retry = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner2',
      now: new Date('2026-12-23T10:06:00.000Z'),
      seeder: async (product) => {
        retrySeeds += 1;
        return SEEDER(product);
      },
    });
    assert.ok(retry.ok);
    if (!retry.ok) return;
    assert.equal(retry.applied, false);
    assert.equal(retry.already, true);
    assert.equal(retry.draftCreated, false);
    assert.equal(retry.draftId, approved.draftId);
    assert.equal(retrySeeds, 0);
    const afterRetry = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(afterRetry?.reviewedBy, 'owner');
    assert.equal(afterRetry?.reviewedAt?.toISOString(), '2026-12-23T10:05:00.000Z');
    assert.equal((await h.repository.listSocialDrafts()).length, 1);
    assert.equal(await jobCount(h.repository, h.productA), 0);
  });

  it('reuses an existing TELEGRAM draft without calling the seeder again', async () => {
    const h = await harness();
    const existing = await createSocialDraft(
      h.repository,
      { productId: h.productB, channel: 'TELEGRAM' },
      { actor: 'owner', seeder: SEEDER },
    );
    assert.ok(existing.ok);
    if (!existing.ok) return;
    const created = await createSellerSocialRequest(
      h.repository,
      h.sellerB,
      { productId: h.productB },
      AT,
    );
    assert.ok(created.ok);
    if (!created.ok) return;

    let seedCalls = 0;
    const approved = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder: async (product) => {
        seedCalls += 1;
        return SEEDER(product);
      },
    });
    assert.ok(approved.ok);
    if (!approved.ok) return;
    assert.equal(approved.draftCreated, false);
    assert.equal(approved.draftId, existing.draft.id);
    assert.equal(seedCalls, 0);
    assert.equal((await h.repository.listSocialDrafts()).length, 1);
    assert.equal(await jobCount(h.repository, h.productB), 0);
  });

  it('leaves the request PENDING when draft creation fails, keeping it in the queue', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productA },
      AT,
    );
    assert.ok(created.ok);
    if (!created.ok) return;

    const failed = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder: FAILING_SEEDER,
    });
    assert.equal(failed.ok, false);
    if (!failed.ok) {
      assert.equal(failed.code, 'PREVIEW_UNAVAILABLE');
      assert.equal(failed.message, 'موتور کپی در دسترس نیست.');
    }
    const row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.status, 'PENDING');
    assert.equal(row?.reviewedBy, null);
    assert.equal(row?.reviewedAt, null);
    assert.equal(await h.repository.getSocialDraftByProductChannel(h.productA, 'TELEGRAM'), null);
    const queue = await listPendingSellerSocialRequests(h.repository);
    assert.ok(queue.ok);
    assert.equal(queue.items.length, 1);
    assert.equal(await jobCount(h.repository, h.productA), 0);

    // The queue card now says the preview is missing; a retry succeeds.
    const retry = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:06:00.000Z'),
      seeder: SEEDER,
    });
    assert.ok(retry.ok);
    assert.equal((await listPendingSellerSocialRequests(h.repository)).ok, true);
  });
});

describe('D-205 Phase 4 (Step 4) — rejection and idempotency', () => {
  it('requires a 1–1000 character reason, stores it, touches no draft and creates no job', async () => {
    const h = await harness();
    const existing = await createSocialDraft(
      h.repository,
      { productId: h.productA, channel: 'TELEGRAM' },
      { actor: 'owner', seeder: SEEDER },
    );
    assert.ok(existing.ok);
    if (!existing.ok) return;
    const before = await h.repository.getSocialDraft(existing.draft.id);
    const created = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productA },
      AT,
    );
    assert.ok(created.ok);
    if (!created.ok) return;

    for (const reason of ['', '   ', 'x'.repeat(1001), null, undefined, 42]) {
      const invalid = await rejectSellerSocialRequest(h.repository, {
        requestId: created.request.id,
        reason,
        reviewer: 'owner',
      });
      assert.equal(invalid.ok, false, String(reason));
      if (!invalid.ok) assert.equal(invalid.code, 'VALIDATION_ERROR', String(reason));
    }
    let row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.status, 'PENDING');

    const rejected = await rejectSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reason: '  تصویر محصول مناسب نیست  ',
      reviewer: 'owner',
      now: new Date('2026-12-23T10:07:00.000Z'),
    });
    assert.ok(rejected.ok);
    if (!rejected.ok) return;
    assert.equal(rejected.applied, true);
    assert.equal(rejected.already, false);
    row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.status, 'REJECTED');
    assert.equal(row?.reviewedBy, 'owner');
    assert.equal(row?.reviewedAt?.toISOString(), '2026-12-23T10:07:00.000Z');
    assert.equal(row?.reason, 'تصویر محصول مناسب نیست');

    // Existing draft untouched and no publish job created.
    assert.deepEqual(await h.repository.getSocialDraft(existing.draft.id), before);
    assert.equal(await jobCount(h.repository, h.productA), 0);
    const queue = await listPendingSellerSocialRequests(h.repository);
    assert.ok(queue.ok);
    assert.equal(queue.items.length, 0);

    // A repeated rejection is idempotent and the FIRST reason stands.
    const again = await rejectSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reason: 'دلیل تازه',
      reviewer: 'owner2',
      now: new Date('2026-12-23T10:08:00.000Z'),
    });
    assert.ok(again.ok);
    if (!again.ok) return;
    assert.equal(again.applied, false);
    assert.equal(again.already, true);
    const after = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(after?.reason, 'تصویر محصول مناسب نیست');
    assert.equal(after?.reviewedBy, 'owner');
    assert.equal(after?.reviewedAt?.toISOString(), '2026-12-23T10:07:00.000Z');

    // The conflicting later approval is refused; the request stays REJECTED.
    const conflict = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      seeder: SEEDER,
    });
    assert.equal(conflict.ok, false);
    if (!conflict.ok) assert.equal(conflict.code, 'ILLEGAL_STATE');
    assert.equal((await h.repository.getSocialDraft(existing.draft.id))?.id, existing.draft.id);
    assert.equal(await jobCount(h.repository, h.productA), 0);
  });

  it('refuses rejecting an APPROVED request and keeps the first approval', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productA },
      AT,
    );
    assert.ok(created.ok);
    if (!created.ok) return;
    const approved = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      now: new Date('2026-12-23T10:05:00.000Z'),
      seeder: SEEDER,
    });
    assert.ok(approved.ok);

    const rejected = await rejectSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reason: 'دلیل',
      reviewer: 'owner2',
    });
    assert.equal(rejected.ok, false);
    if (!rejected.ok) assert.equal(rejected.code, 'ILLEGAL_STATE');
    const row = await h.repository.getSellerSocialRequest(created.request.id);
    assert.equal(row?.status, 'APPROVED');
    assert.equal(row?.reviewedBy, 'owner');
    assert.equal(row?.reason, null);
    assert.equal((await h.repository.listSocialDrafts()).length, 1);
    assert.equal(await jobCount(h.repository, h.productA), 0);
  });
});

describe('D-205 Phase 4 (Step 4) — tampered ids and ownership', () => {
  it('answers NOT_FOUND for unknown or malformed request ids', async () => {
    const h = await harness();
    const missing = '00000000-0000-4000-8000-0000000000ff';
    const approveMissing = await approveSellerSocialRequest(h.repository, {
      requestId: missing,
      reviewer: 'owner',
      seeder: SEEDER,
    });
    assert.equal(approveMissing.ok, false);
    if (!approveMissing.ok) assert.equal(approveMissing.code, 'NOT_FOUND');

    const approveMalformed = await approveSellerSocialRequest(h.repository, {
      requestId: 'not-a-uuid',
      reviewer: 'owner',
    });
    assert.equal(approveMalformed.ok, false);
    if (!approveMalformed.ok) assert.equal(approveMalformed.code, 'NOT_FOUND');

    const rejectMissing = await rejectSellerSocialRequest(h.repository, {
      requestId: missing,
      reason: 'دلیل',
      reviewer: 'owner',
    });
    assert.equal(rejectMissing.ok, false);
    if (!rejectMissing.ok) assert.equal(rejectMissing.code, 'NOT_FOUND');

    const rejectMalformed = await rejectSellerSocialRequest(h.repository, {
      requestId: 'x',
      reason: 'دلیل',
      reviewer: 'owner',
    });
    assert.equal(rejectMalformed.ok, false);
    if (!rejectMalformed.ok) assert.equal(rejectMalformed.code, 'NOT_FOUND');
  });

  it('refuses approval when the product is no longer owned, PUBLISHED or imaged, or the seller is not ACTIVE', async () => {
    const h = await harness();
    for (const overrides of [
      {
        getSellerProductEditor: async () => null,
      },
      {
        getSellerProductEditor: async (sellerId: string, productId: string) => {
          const editor = await h.repository.getSellerProductEditor(sellerId, productId);
          return editor === null ? null : { ...editor, status: 'DRAFT' as const };
        },
      },
      {
        getSellerProductEditor: async (sellerId: string, productId: string) => {
          const editor = await h.repository.getSellerProductEditor(sellerId, productId);
          return editor === null ? null : { ...editor, images: [] };
        },
      },
      {
        getSellerSessionRecord: async (sellerId: string) => {
          const record = await h.repository.getSellerSessionRecord(sellerId);
          return record === null ? null : { ...record, status: 'SUSPENDED' as const };
        },
      },
    ]) {
      const repo = repositoryWith(h.repository, overrides);
      const created = await createSellerSocialRequest(h.repository, h.sellerA, {
        productId: h.productA,
      });
      assert.ok(created.ok);
      if (!created.ok) return;
      const refused = await approveSellerSocialRequest(repo, {
        requestId: created.request.id,
        reviewer: 'owner',
        now: new Date('2026-12-23T10:05:00.000Z'),
        seeder: SEEDER,
      });
      assert.equal(refused.ok, false);
      if (!refused.ok) {
        assert.ok(
          ['NOT_FOUND', 'ILLEGAL_STATE', 'VALIDATION_ERROR'].includes(refused.code),
          refused.code,
        );
      }
      const row = await h.repository.getSellerSocialRequest(created.request.id);
      assert.equal(row?.status, 'PENDING');
      assert.equal(
        await h.repository.getSocialDraftByProductChannel(h.productA, 'TELEGRAM'),
        null,
      );
      assert.equal(await jobCount(h.repository, h.productA), 0);
      // Clean up this loop iteration's pending request so the next iteration can file one.
      const rejected = await rejectSellerSocialRequest(h.repository, {
        requestId: created.request.id,
        reason: 'پاک‌سازی آزمون',
        reviewer: 'owner',
      });
      assert.ok(rejected.ok);
    }
  });

  it('approves the request’s own product even when the payload carries another seller/product id', async () => {
    const h = await harness();
    const reqA = await createSellerSocialRequest(h.repository, h.sellerA, {
      productId: h.productA,
    });
    const reqB = await createSellerSocialRequest(h.repository, h.sellerB, {
      productId: h.productB,
    });
    assert.ok(reqA.ok && reqB.ok);
    if (!reqA.ok || !reqB.ok) return;

    const tampered = {
      requestId: reqA.request.id,
      reviewer: 'owner',
      seeder: SEEDER,
      productId: h.productB,
      sellerId: h.sellerB,
      channel: 'INSTAGRAM',
    };
    const approvedA = await approveSellerSocialRequest(h.repository, tampered as never);
    assert.ok(approvedA.ok);
    if (!approvedA.ok) return;
    assert.equal(
      (await h.repository.getSocialDraftByProductChannel(h.productA, 'TELEGRAM'))?.id,
      approvedA.draftId,
    );
    assert.equal(
      await h.repository.getSocialDraftByProductChannel(h.productB, 'TELEGRAM'),
      null,
    );
    assert.equal(
      await h.repository.getSocialDraftByProductChannel(h.productA, 'INSTAGRAM'),
      null,
    );
    assert.equal(await jobCount(h.repository, h.productA), 0);
    assert.equal(await jobCount(h.repository, h.productB), 0);

    // The other seller's request is still independently pending; approving it
    // creates its own product's draft and nothing for A.
    const approvedB = await approveSellerSocialRequest(h.repository, {
      requestId: reqB.request.id,
      reviewer: 'owner',
      seeder: SEEDER,
    });
    assert.ok(approvedB.ok);
    if (!approvedB.ok) return;
    assert.equal(
      (await h.repository.getSocialDraftByProductChannel(h.productB, 'TELEGRAM'))?.id,
      approvedB.draftId,
    );
    assert.equal((await h.repository.listSocialDrafts()).length, 2);
    assert.equal(await jobCount(h.repository, h.productA), 0);
    assert.equal(await jobCount(h.repository, h.productB), 0);
  });
});
