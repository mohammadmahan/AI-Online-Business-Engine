import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import SellerSocialPage from '@/app/(seller)/seller/social/page';
import {
  SellerSocialEligibleProducts,
  SellerSocialRequestsList,
  SellerSocialView,
  type SellerSocialRequestRow,
} from '@/components/seller/seller-social-sections';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import { listSellerProducts } from '@/server/services/seller-products';
import {
  approveSellerSocialRequest,
  createSellerSocialRequest,
  listSellerSocialRequests,
  rejectSellerSocialRequest,
} from '@/server/services/social-requests';
import type { SocialDraftSeeder } from '@/server/services/social-drafts';
import {
  SELLER_SOCIAL_BLOCKED_LABEL,
  SELLER_SOCIAL_REJECTION_REASON_HEADING,
  SELLER_SOCIAL_STATE_LABELS,
  SELLER_SOCIAL_SUBMIT_LABEL,
  selectEligibleSellerSocialProducts,
} from '@/lib/seller-social-ui';

/**
 * D-205 Phase 4 (Step 3) — the seller /seller/social page wiring against the
 * in-memory repository: the SAME reads (`listSellerProducts`,
 * `listSellerSocialRequests`) and the SAME Step 2 service the server action
 * calls, rendered through the SAME components the page uses.
 *
 * Covers:
 *  - the page guard redirects to the seller login when there is no seller session;
 *  - an eligible own PUBLISHED product with an image can submit, and the new
 *    request appears in the seller's list (newest first);
 *  - another seller's, store-owned, draft, archived, rejected or image-less
 *    product is absent from the eligible list and refused by the server;
 *  - duplicate PENDING and in-progress (PREPARING / READY / SCHEDULED)
 *    submissions are disabled in the UI and refused by the server;
 *  - a rejected reason is visible only to the owning seller;
 *  - a mock completion reads «ثبت آزمایشی», never «منتشر شد».
 */

const PHONE_A = '09120008001';
const PHONE_B = '09120008002';
const PHONE_S = '09120008003';

const HASH1 = `ab${'c'.repeat(62)}`;
const PATH1 = `products/sha256/ab/${HASH1}.jpg`;
const URL1 = `/media/${PATH1}`;

function nowMinus(minutes: number): Date {
  return new Date(Date.now() - minutes * 60_000);
}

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

interface Harness {
  repository: CommerceRepository;
  sellerA: string;
  sellerB: string;
  sellerSuspended: string;
  productAPublished: string;
  productASecond: string;
  productANoImage: string;
  productADraft: string;
  productARejected: string;
  productAArchived: string;
  productBPublished: string;
  productStorePublished: string;
  productSuspended: string;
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
    ],
  });
  const a = await repository.findSellerLogin(PHONE_A);
  const b = await repository.findSellerLogin(PHONE_B);
  const s = await repository.findSellerLogin(PHONE_S);
  assert.ok(a && b && s);

  const productARejected = await createProduct(repository, a.sellerId, 'a-rejected', {
    status: 'DRAFT',
  });
  const approval = await repository.createProductApproval({
    productId: productARejected,
    action: 'CREATE',
    payload: null,
  });
  assert.ok(approval);
  const rejected = await repository.rejectProductApproval(approval.id, 'owner', 'تصویر مناسب نیست');
  assert.ok(rejected.ok);

  return {
    repository,
    sellerA: a.sellerId,
    sellerB: b.sellerId,
    sellerSuspended: s.sellerId,
    productAPublished: await createProduct(repository, a.sellerId, 'a-pub'),
    productASecond: await createProduct(repository, a.sellerId, 'a-pub2'),
    productANoImage: await createProduct(repository, a.sellerId, 'a-noimg', { image: false }),
    productADraft: await createProduct(repository, a.sellerId, 'a-draft', { status: 'DRAFT' }),
    productARejected,
    productAArchived: await createProduct(repository, a.sellerId, 'a-arch', { status: 'ARCHIVED' }),
    productBPublished: await createProduct(repository, b.sellerId, 'b-pub'),
    productStorePublished: await createProduct(repository, null, 'store-pub'),
    productSuspended: await createProduct(repository, s.sellerId, 's-pub'),
  };
}

async function addJob(
  repo: CommerceRepository,
  productId: string,
  key: string,
  status: 'PENDING' | 'COMPLETED',
  deliveryMode?: 'mock' | 'live',
): Promise<string> {
  const job = await repo.createSocialPublishJob({
    id: `00000000-0000-4000-8000-${key.padStart(12, '0')}`,
    productId,
    bundleId: `bundle-${key}`,
    channel: 'TELEGRAM',
    scheduledAt: nowMinus(1),
    repeatCount: 1,
    currentIteration: 1,
    intervalHours: null,
    idempotencyKey: `idem-${key}`,
  });
  if (status === 'PENDING') {
    return job.id;
  }
  const claimed = await repo.claimDueSocialPublishJobs(10, new Date());
  assert.equal(claimed.some((entry) => entry.id === job.id), true);
  const finished = await repo.finishSocialPublishJob(job.id, {
    status: 'COMPLETED',
    error: null,
    deliveryMode: deliveryMode ?? null,
  });
  assert.equal(finished, true);
  return job.id;
}

async function loadView(
  repo: CommerceRepository,
  sellerId: string,
): Promise<{
  productsResult: Awaited<ReturnType<typeof listSellerProducts>>;
  requestsResult: Awaited<ReturnType<typeof listSellerSocialRequests>>;
  requests: SellerSocialRequestRow[];
  eligible: ReturnType<typeof selectEligibleSellerSocialProducts>;
}> {
  const productsResult = await listSellerProducts(repo, sellerId);
  const requestsResult = await listSellerSocialRequests(repo, sellerId);
  const requests = requestsResult.ok ? (requestsResult.rows as SellerSocialRequestRow[]) : [];
  const eligible = productsResult.ok
    ? selectEligibleSellerSocialProducts(productsResult.rows, requests)
    : [];
  return { productsResult, requestsResult, requests, eligible };
}

function renderView(
  loaded: Awaited<ReturnType<typeof loadView>>,
): string {
  return renderToStaticMarkup(
    SellerSocialView({
      products: loaded.eligible,
      productLoadError: loaded.productsResult.ok ? null : loaded.productsResult.message,
      requests: loaded.requests,
      requestLoadError: loaded.requestsResult.ok ? null : loaded.requestsResult.message,
    }),
  );
}

describe('D-205 Phase 4 (Step 3) — /seller/social page guard', () => {
  it('redirects to the seller login when there is no seller session', async () => {
    await assert.rejects(
      async () => SellerSocialPage(),
      (error: unknown) => {
        const digest =
          typeof error === 'object' && error !== null && 'digest' in error
            ? String((error as { digest: unknown }).digest)
            : '';
        return digest.includes('NEXT_REDIRECT') && digest.includes('/seller/login');
      },
    );
  });
});

describe('D-205 Phase 4 (Step 3) — eligible products and submission wiring', () => {
  it('lists only the seller’s own PUBLISHED products with an image', async () => {
    const h = await harness();
    const loaded = await loadView(h.repository, h.sellerA);
    assert.ok(loaded.productsResult.ok);
    assert.equal(loaded.productsResult.ok, true);
    const eligibleIds = loaded.eligible.map((row) => row.id).sort();
    assert.deepEqual(
      eligibleIds,
      [h.productAPublished, h.productASecond].sort(),
    );
    // Absent from the seller's products read: another seller's, the store's, archived.
    for (const hidden of [h.productBPublished, h.productStorePublished, h.productAArchived]) {
      assert.equal(loaded.eligible.some((row) => row.id === hidden), false);
    }
    // Present in the list but filtered out: draft, rejected draft and no-image.
    const listedIds = loaded.productsResult.rows.map((row) => row.id);
    for (const filtered of [h.productADraft, h.productARejected, h.productANoImage]) {
      assert.equal(listedIds.includes(filtered), true);
      assert.equal(loaded.eligible.some((row) => row.id === filtered), false);
    }
    const html = renderView(loaded);
    assert.equal(html.includes('انتشار در تلگرام'), true);
    assert.equal(html.includes('محصول a-pub'), true);
    assert.equal(html.includes('محصول a-pub2'), true);
    assert.equal(html.includes('محصول a-draft'), false);
    assert.equal(html.includes('محصول a-noimg'), false);
    assert.equal(html.includes('محصول b-pub'), false);
    assert.equal(html.includes('محصول store-pub'), false);
    assert.equal(html.includes('محصول a-arch'), false);
    assert.equal(html.includes(SELLER_SOCIAL_SUBMIT_LABEL), true);
  });

  it('submits an eligible product and shows the new request in the seller’s list', async () => {
    const h = await harness();
    const before = await loadView(h.repository, h.sellerA);
    const htmlBefore = renderView(before);
    assert.equal(htmlBefore.includes('هنوز درخواستی ثبت نکرده‌اید'), true);

    const created = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productAPublished },
      nowMinus(5),
    );
    assert.ok(created.ok);
    if (!created.ok) return;

    const after = await loadView(h.repository, h.sellerA);
    assert.equal(after.requests.length, 1);
    assert.equal(after.requests[0]?.id, created.request.id);
    assert.equal(after.requests[0]?.derived.state, 'PENDING_REVIEW');
    const htmlAfter = renderView(after);
    assert.equal(htmlAfter.includes('محصول a-pub'), true);
    assert.equal(htmlAfter.includes('تلگرام'), true);
    assert.equal(htmlAfter.includes(SELLER_SOCIAL_STATE_LABELS.PENDING_REVIEW), true);
    assert.match(htmlAfter, new RegExp(`data-seller-social-request-id="${created.request.id}"`));

    // The product's control is now the disabled blocked state.
    const blockedSection = renderToStaticMarkup(
      SellerSocialEligibleProducts({ products: after.eligible, loadError: null }),
    );
    assert.equal(blockedSection.includes(SELLER_SOCIAL_BLOCKED_LABEL), true);
    assert.match(
      blockedSection,
      new RegExp(`data-seller-social-submit-blocked="${h.productAPublished}"`),
    );
    assert.match(blockedSection, /disabled=""/);
  });

  it('refuses foreign, store-owned, draft, archived, rejected and image-less products server-side', async () => {
    const h = await harness();
    const cases: Array<{ productId: string; code: string }> = [
      { productId: h.productBPublished, code: 'NOT_FOUND' },
      { productId: h.productStorePublished, code: 'NOT_FOUND' },
      { productId: h.productADraft, code: 'ILLEGAL_STATE' },
      { productId: h.productARejected, code: 'ILLEGAL_STATE' },
      { productId: h.productAArchived, code: 'ILLEGAL_STATE' },
      { productId: h.productANoImage, code: 'VALIDATION_ERROR' },
    ];
    for (const entry of cases) {
      const result = await createSellerSocialRequest(
        h.repository,
        h.sellerA,
        { productId: entry.productId },
        nowMinus(5),
      );
      assert.equal(result.ok, false, entry.productId);
      if (result.ok) continue;
      assert.equal(result.code, entry.code, entry.productId);
    }
    // A suspended seller is refused too, even for their own published product.
    const suspended = await createSellerSocialRequest(
      h.repository,
      h.sellerSuspended,
      { productId: h.productSuspended },
      nowMinus(5),
    );
    assert.equal(suspended.ok, false);
    if (!suspended.ok) assert.equal(suspended.code, 'ILLEGAL_STATE');

    const listed = await listSellerSocialRequests(h.repository, h.sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows.length, 0);
  });

  it('blocks duplicate PENDING and in-progress requests in the UI and in the server', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productASecond },
      nowMinus(60),
    );
    assert.ok(created.ok);
    if (!created.ok) return;

    // Duplicate PENDING: server refuses, UI disables the control.
    const duplicatePending = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productASecond },
      nowMinus(50),
    );
    assert.equal(duplicatePending.ok, false);
    if (!duplicatePending.ok) assert.equal(duplicatePending.code, 'CONFLICT');
    let loaded = await loadView(h.repository, h.sellerA);
    assert.equal(loaded.requests.length, 1);
    assert.equal(
      loaded.eligible.find((row) => row.id === h.productASecond)?.blockingState,
      'PENDING_REVIEW',
    );
    let section = renderToStaticMarkup(
      SellerSocialEligibleProducts({ products: loaded.eligible, loadError: null }),
    );
    assert.equal(section.includes(SELLER_SOCIAL_BLOCKED_LABEL), true);
    assert.match(section, new RegExp(`data-seller-social-submit-blocked="${h.productASecond}"`));

    // Approve → PREPARING (draft exists, not approved): still blocked.
    const approved = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      now: nowMinus(40),
      seeder: SEEDER,
    });
    assert.ok(approved.ok);
    if (!approved.ok) return;
    let refused = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productASecond },
      nowMinus(30),
    );
    assert.equal(refused.ok, false);
    if (!refused.ok) assert.equal(refused.code, 'CONFLICT');
    loaded = await loadView(h.repository, h.sellerA);
    assert.equal(loaded.requests[0]?.derived.state, 'PREPARING');
    assert.equal(
      loaded.eligible.find((row) => row.id === h.productASecond)?.blockingState,
      'PREPARING',
    );
    section = renderToStaticMarkup(
      SellerSocialEligibleProducts({ products: loaded.eligible, loadError: null }),
    );
    assert.equal(section.includes(SELLER_SOCIAL_BLOCKED_LABEL), true);

    // Stage + approve the draft → READY (approved for current revision, no job): still blocked.
    const staged = await h.repository.recordSocialDraftStaged(approved.draftId as string, {
      revision: 1,
      bundleId: 'bundle-ready',
      slot: nowMinus(20),
    });
    assert.ok(staged);
    const draftApproved = await h.repository.recordSocialDraftApproved(approved.draftId as string, {
      revision: 1,
      at: nowMinus(20),
      by: 'owner',
    });
    assert.ok(draftApproved);
    refused = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productASecond },
      nowMinus(15),
    );
    assert.equal(refused.ok, false);
    if (!refused.ok) assert.equal(refused.code, 'CONFLICT');
    loaded = await loadView(h.repository, h.sellerA);
    assert.equal(loaded.requests[0]?.derived.state, 'READY');
    assert.equal(
      loaded.eligible.find((row) => row.id === h.productASecond)?.blockingState,
      'READY',
    );
    section = renderToStaticMarkup(
      SellerSocialEligibleProducts({ products: loaded.eligible, loadError: null }),
    );
    assert.equal(section.includes(SELLER_SOCIAL_BLOCKED_LABEL), true);

    // A PENDING job after approval → SCHEDULED: still blocked.
    const jobId = await addJob(h.repository, h.productASecond, '1', 'PENDING');
    refused = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productASecond },
      nowMinus(10),
    );
    assert.equal(refused.ok, false);
    if (!refused.ok) assert.equal(refused.code, 'CONFLICT');
    loaded = await loadView(h.repository, h.sellerA);
    assert.equal(loaded.requests[0]?.derived.state, 'SCHEDULED');
    assert.equal(
      loaded.eligible.find((row) => row.id === h.productASecond)?.blockingState,
      'SCHEDULED',
    );
    section = renderToStaticMarkup(
      SellerSocialEligibleProducts({ products: loaded.eligible, loadError: null }),
    );
    assert.equal(section.includes(SELLER_SOCIAL_BLOCKED_LABEL), true);

    // Complete the job as MOCK → PUBLISHED with the honest label, no longer blocked.
    const claimed = await h.repository.claimDueSocialPublishJobs(10, new Date());
    assert.equal(claimed.some((entry) => entry.id === jobId), true);
    assert.equal(
      await h.repository.finishSocialPublishJob(jobId, {
        status: 'COMPLETED',
        error: null,
        deliveryMode: 'mock',
      }),
      true,
    );
    loaded = await loadView(h.repository, h.sellerA);
    assert.equal(loaded.requests[0]?.derived.state, 'PUBLISHED');
    assert.equal(loaded.requests[0]?.derived.deliveryMode, 'mock');
    assert.equal(
      loaded.eligible.find((row) => row.id === h.productASecond)?.blockingState,
      null,
    );
    const view = renderView(loaded);
    assert.equal(view.includes('ثبت آزمایشی'), true);
    assert.equal(view.includes('منتشر شد'), false);
    assert.match(view, new RegExp(`data-seller-social-submit="${h.productASecond}"`));
    assert.equal(view.includes(SELLER_SOCIAL_BLOCKED_LABEL), false);

    // A fresh request after the terminal publication is accepted and listed first.
    const next = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productASecond },
      nowMinus(1),
    );
    assert.ok(next.ok);
    const after = await loadView(h.repository, h.sellerA);
    assert.equal(after.requests.length, 2);
    assert.equal(after.requests[0]?.id, next.ok ? next.request.id : '');
    assert.equal(after.requests[0]?.derived.state, 'PENDING_REVIEW');
  });

  it('shows a rejection reason only to the owning seller', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productAPublished },
      nowMinus(20),
    );
    assert.ok(created.ok);
    if (!created.ok) return;
    const rejected = await rejectSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reason: 'تصویر محصول مناسب نیست',
      reviewer: 'owner',
      now: nowMinus(10),
    });
    assert.ok(rejected.ok);

    const owner = await loadView(h.repository, h.sellerA);
    assert.equal(owner.requests.length, 1);
    assert.equal(owner.requests[0]?.derived.state, 'REJECTED');
    assert.equal(owner.requests[0]?.reason, 'تصویر محصول مناسب نیست');
    const ownerHtml = renderToStaticMarkup(
      SellerSocialRequestsList({ requests: owner.requests, loadError: null }),
    );
    assert.equal(ownerHtml.includes(SELLER_SOCIAL_REJECTION_REASON_HEADING), true);
    assert.equal(ownerHtml.includes('تصویر محصول مناسب نیست'), true);
    assert.equal(ownerHtml.includes(SELLER_SOCIAL_STATE_LABELS.REJECTED), true);
    // Rejection is terminal for blocking: the product can be requested again.
    assert.equal(
      owner.eligible.find((row) => row.id === h.productAPublished)?.blockingState,
      null,
    );

    // Seller B sees only their own (empty) request list — never A's reason.
    const other = await loadView(h.repository, h.sellerB);
    assert.equal(other.requests.length, 0);
    assert.equal(other.eligible.some((row) => row.id === h.productAPublished), false);
    const otherHtml = renderToStaticMarkup(
      SellerSocialView({
        products: other.eligible,
        productLoadError: null,
        requests: other.requests,
        requestLoadError: null,
      }),
    );
    assert.equal(otherHtml.includes('تصویر محصول مناسب نیست'), false);
    assert.equal(otherHtml.includes(SELLER_SOCIAL_REJECTION_REASON_HEADING), false);
    assert.equal(otherHtml.includes('محصول a-pub'), false);
    assert.equal(otherHtml.includes('محصول b-pub'), true);
  });

  it('renders a live completion as منتشر شد, not ثبت آزمایشی', async () => {
    const h = await harness();
    const created = await createSellerSocialRequest(
      h.repository,
      h.sellerA,
      { productId: h.productAPublished },
      nowMinus(60),
    );
    assert.ok(created.ok);
    if (!created.ok) return;
    const approved = await approveSellerSocialRequest(h.repository, {
      requestId: created.request.id,
      reviewer: 'owner',
      now: nowMinus(40),
      seeder: SEEDER,
    });
    assert.ok(approved.ok);
    await addJob(h.repository, h.productAPublished, '2', 'COMPLETED', 'live');
    const loaded = await loadView(h.repository, h.sellerA);
    assert.equal(loaded.requests[0]?.derived.state, 'PUBLISHED');
    assert.equal(loaded.requests[0]?.derived.deliveryMode, 'live');
    const html = renderView(loaded);
    assert.equal(html.includes('منتشر شد'), true);
    assert.equal(html.includes('ثبت آزمایشی'), false);
  });
});
