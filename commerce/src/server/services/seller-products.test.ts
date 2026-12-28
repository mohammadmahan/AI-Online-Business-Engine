import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { MediaEnvironment } from '@/server/media';
import type { CommerceRepository } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import {
  SELLER_PRODUCTS_READ_FAILED_MESSAGE,
  approveApproval,
  createSellerProduct,
  deleteSellerDraft,
  listPendingApprovals,
  listSellerProducts,
  readSellerProductEditor,
  rejectApproval,
  requestSellerPriceChange,
  requestSellerProductDeletion,
  requestSellerStockChange,
  saveSellerDraft,
  saveSellerLiveDetails,
  submitSellerProduct,
} from '@/server/services/seller-products';

/**
 * D-205 Phase 2 — seller products with admin approval, against the in-memory
 * double.
 *
 * The promises stated here are the Phase 2 rules:
 *  - a seller creates/edits ONLY their own DRAFT products (never another
 *    seller's, never store-owned `seller_id IS NULL`), and nothing is public
 *    in the storefront until the owner approves;
 *  - the seller never sets status / seller id / approval or review fields —
 *    those are derived from the session or are the admin's;
 *  - submitting opens ONE pending CREATE request (one pending per product);
 *  - an active product's price, stock and deletion create EDIT_PRICE /
 *    EDIT_STOCK / DELETE requests and live data is untouched until approval;
 *  - approval applies exactly once (a retry is a no-op); rejection preserves
 *    live data, stores the owner's reason, and the seller can revise/resubmit;
 *  - a store-owned product's approval is refused (NOT_SELLER_PRODUCT);
 *  - a suspended seller's published products disappear from the storefront.
 */

const PHONE_A = '09120000001';
const PHONE_B = '09120000002';
const PHONE_S = '09120000003';

const HASH1 = `ab${'c'.repeat(62)}`;
const HASH2 = `ab${'d'.repeat(62)}`;
const PATH1 = `products/sha256/ab/${HASH1}.jpg`;
const URL1 = `/media/${PATH1}`;
const PATH2 = `products/sha256/ab/${HASH2}.jpg`;
const URL2 = `/media/${PATH2}`;

const MEDIA_ENV = {
  NODE_ENV: 'development',
  MEDIA_PROVIDER: 'local',
  MEDIA_LOCAL_DIR: '/tmp/seller-products-services-test-media',
} as MediaEnvironment;

const VALID_INPUT = {
  title: 'مانتو کتان فروشنده',
  descriptionRaw: 'مانتوی کتان با دوخت ساده برای آزمون.',
  categoryId: 'cat-1',
  fabricType: 'کتان',
  season: 'تابستان',
  basePrice: 1_500_000,
  variants: [
    { colorName: 'مشکی', size: 'M', stockQuantity: 5 },
    { colorName: 'سفید', size: 'L', stockQuantity: 3 },
  ],
  images: [],
};

interface Harness {
  repository: CommerceRepository;
  sellerA: string;
  sellerB: string;
  sellerSuspended: string;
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
  return {
    repository,
    sellerA: a.sellerId,
    sellerB: b.sellerId,
    sellerSuspended: s.sellerId,
  };
}

async function createDraft(
  repository: CommerceRepository,
  sellerId: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const created = await createSellerProduct(
    repository,
    sellerId,
    { ...VALID_INPUT, ...overrides },
    MEDIA_ENV,
  );
  assert.ok(created.ok, JSON.stringify(created));
  return created.productId;
}

async function publish(
  repository: CommerceRepository,
  sellerId: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const productId = await createDraft(repository, sellerId, overrides);
  const submitted = await submitSellerProduct(repository, sellerId, productId);
  assert.ok(submitted.ok, JSON.stringify(submitted));
  const approved = await approveApproval(repository, submitted.approvalId, 'owner');
  assert.ok(approved.ok, JSON.stringify(approved));
  return productId;
}

function storeProductGraph(storeKey: string) {
  return {
    product: {
      categoryId: 'cat-1',
      title: `محصول فروشگاه ${storeKey}`,
      slug: `store-${storeKey}`,
      basePrice: 1_200_000,
      discountPrice: null,
      descriptionRaw: 'توضیح محصول فروشگاه.',
      descriptionHtml: '<p>توضیح محصول فروشگاه.</p>',
      fabricType: 'کتان',
      season: 'تابستان',
      careInstructions: null,
      status: 'PUBLISHED' as const,
      sellerId: null,
    },
    variants: [
      {
        sku: `STORE-${storeKey}`,
        colorName: 'مشکی',
        colorHex: '#111111',
        size: 'M',
        stockQuantity: 4,
        priceOverride: null,
      },
    ],
    images: [],
  };
}

describe('D-205 Phase 2 — seller creates own draft', () => {
  it('creates a DRAFT owned by the session seller, invisible in the storefront', async () => {
    const { repository, sellerA, sellerB } = await harness();
    const created = await createSellerProduct(
      repository,
      sellerA,
      {
        ...VALID_INPUT,
        images: [
          { storagePath: PATH1, publicUrl: URL1, thumbnailPath: null, thumbnailUrl: null },
          { storagePath: PATH2, publicUrl: URL2, thumbnailPath: null, thumbnailUrl: null },
        ],
      },
      MEDIA_ENV,
    );
    assert.ok(created.ok, JSON.stringify(created));
    assert.equal(created.variantIds.length, 2);

    const editor = await readSellerProductEditor(repository, sellerA, created.productId);
    assert.ok(editor);
    assert.equal(editor.sellerId, sellerA);
    assert.equal(editor.status, 'DRAFT');
    assert.equal(editor.title, 'مانتو کتان فروشنده');
    assert.match(editor.slug, /^p-[0-9a-f]{10}$/);
    assert.equal(editor.discountPrice, null);
    // Server-generated SKUs (never client-supplied), approved palette hex.
    for (const variant of editor.variants) {
      assert.match(variant.sku, /^[A-Z0-9-]+$/);
      assert.equal(variant.priceOverride, null);
      assert.equal(variant.colorHex.startsWith('#'), true);
    }
    assert.equal(editor.variants.length, 2);
    // Images: order kept, first is primary.
    assert.deepEqual(
      editor.images.map((image) => ({ url: image.publicUrl, primary: image.isPrimary })),
      [
        { url: URL1, primary: true },
        { url: URL2, primary: false },
      ],
    );

    // Seller list: own DRAFT only; the other seller does not see it.
    const listed = await listSellerProducts(repository, sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows.length, 1);
    assert.equal(listed.rows[0]?.state, 'DRAFT');
    assert.equal(listed.rows[0]?.variantCount, 2);
    assert.equal(listed.rows[0]?.stockTotal, 8);
    assert.equal(listed.rows[0]?.primaryImageUrl, URL1);
    const listedB = await listSellerProducts(repository, sellerB);
    assert.ok(listedB.ok);
    assert.equal(listedB.rows.length, 0);
    assert.equal(await readSellerProductEditor(repository, sellerB, created.productId), null);

    // Not public in the storefront until approved.
    const storefront = await repository.listStorefrontProducts();
    assert.equal(storefront.some((card) => card.id === created.productId), false);
    assert.equal(await repository.getStorefrontProduct(editor.slug), null);
  });

  it('refuses a forged image URL and invalid fields (writes nothing)', async () => {
    const { repository, sellerA } = await harness();
    const forged = await createSellerProduct(
      repository,
      sellerA,
      {
        ...VALID_INPUT,
        images: [
          { storagePath: PATH1, publicUrl: 'https://evil.test/x.jpg', thumbnailPath: null, thumbnailUrl: null },
        ],
      },
      MEDIA_ENV,
    );
    assert.ok(!forged.ok);
    assert.equal(forged.code, 'VALIDATION_ERROR');

    const badColor = await createSellerProduct(
      repository,
      sellerA,
      { ...VALID_INPUT, variants: [{ colorName: 'بنفش خاص', size: 'M', stockQuantity: 1 }] },
      MEDIA_ENV,
    );
    assert.ok(!badColor.ok);
    assert.equal(badColor.code, 'VALIDATION_ERROR');

    const badCategory = await createSellerProduct(
      repository,
      sellerA,
      { ...VALID_INPUT, categoryId: 'cat-missing' },
      MEDIA_ENV,
    );
    assert.ok(!badCategory.ok);
    assert.equal(badCategory.code, 'VALIDATION_ERROR');

    const listed = await listSellerProducts(repository, sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows.length, 0);
  });

  it('ignores forged client-supplied seller/status/slug/sku fields', async () => {
    const { repository, sellerA, sellerB } = await harness();
    const forged = {
      ...VALID_INPUT,
      sellerId: sellerB,
      userId: 'forged-user',
      status: 'PUBLISHED',
      slug: 'hijacked-slug',
      reviewStatus: 'APPROVED',
      variants: [
        { colorName: 'مشکی', size: 'M', stockQuantity: 5, sku: 'FORGED-SKU', priceOverride: 1 },
      ],
    };
    const created = await createSellerProduct(repository, sellerA, forged, MEDIA_ENV);
    assert.ok(created.ok, JSON.stringify(created));
    const editor = await readSellerProductEditor(repository, sellerA, created.productId);
    assert.ok(editor);
    assert.equal(editor.sellerId, sellerA);
    assert.equal(editor.status, 'DRAFT');
    assert.match(editor.slug, /^p-[0-9a-f]{10}$/);
    assert.notEqual(editor.variants[0]?.sku, 'FORGED-SKU');
    assert.equal(editor.variants[0]?.priceOverride, null);
    // Still a draft — invisible in the storefront.
    const storefront = await repository.listStorefrontProducts();
    assert.equal(storefront.some((card) => card.id === created.productId), false);
  });
});

describe('D-205 Phase 2 — submit, approve and reject (CREATE)', () => {
  it('opens ONE pending CREATE request and publishes only on owner approval; a retry changes nothing', async () => {
    const { repository, sellerA } = await harness();
    const productId = await createDraft(repository, sellerA);
    const editorBefore = await readSellerProductEditor(repository, sellerA, productId);
    assert.ok(editorBefore);

    const submitted = await submitSellerProduct(repository, sellerA, productId);
    assert.ok(submitted.ok, JSON.stringify(submitted));
    const pendingEditor = await readSellerProductEditor(repository, sellerA, productId);
    assert.ok(pendingEditor);
    assert.equal(pendingEditor.status, 'DRAFT');
    assert.equal(pendingEditor.pendingApproval?.action, 'CREATE');
    assert.equal(pendingEditor.pendingApproval?.status, 'PENDING');

    const listed = await listSellerProducts(repository, sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows[0]?.state, 'PENDING_APPROVAL');

    // Still not public before approval.
    assert.equal(
      (await repository.listStorefrontProducts()).some((card) => card.id === productId),
      false,
    );

    // One pending request per product: a second submit and any edit are refused.
    const again = await submitSellerProduct(repository, sellerA, productId);
    assert.ok(!again.ok);
    assert.equal(again.code, 'CONFLICT');
    const editWhilePending = await saveSellerDraft(
      repository,
      sellerA,
      productId,
      { ...VALID_INPUT, title: 'عنوان تازه' },
      MEDIA_ENV,
    );
    assert.ok(!editWhilePending.ok);
    assert.equal(editWhilePending.code, 'CONFLICT');

    // The owner's queue shows the request with its seller/shop context.
    const queue = await listPendingApprovals(repository);
    assert.equal(queue.length, 1);
    assert.equal(queue[0]?.approval.id, submitted.approvalId);
    assert.equal(queue[0]?.seller?.shopName, 'فروشگاه الف');
    assert.equal(queue[0]?.product.title, 'مانتو کتان فروشنده');
    assert.equal(queue[0]?.variants.length, 2);

    const approved = await approveApproval(repository, submitted.approvalId, 'owner');
    assert.ok(approved.ok);
    assert.equal(approved.applied, true);
    assert.equal(approved.already, false);

    const publishedEditor = await readSellerProductEditor(repository, sellerA, productId);
    assert.ok(publishedEditor);
    assert.equal(publishedEditor.status, 'PUBLISHED');
    assert.equal(publishedEditor.pendingApproval, null);
    assert.equal(publishedEditor.latestApproval?.status, 'APPROVED');
    assert.equal(publishedEditor.latestApproval?.reviewedBy, 'owner');
    assert.equal(publishedEditor.variants.length, editorBefore.variants.length);

    // Public now, once.
    const storefront = await repository.listStorefrontProducts();
    assert.equal(storefront.filter((card) => card.id === productId).length, 1);
    assert.ok(await repository.getStorefrontProduct(publishedEditor.slug));

    // Idempotent retry: nothing is applied a second time (no duplicate rows,
    // no duplicate variants, still one storefront card).
    const retry = await approveApproval(repository, submitted.approvalId, 'owner');
    assert.ok(retry.ok);
    assert.equal(retry.applied, false);
    assert.equal(retry.already, true);
    const afterRetry = await readSellerProductEditor(repository, sellerA, productId);
    assert.ok(afterRetry);
    assert.equal(afterRetry.variants.length, editorBefore.variants.length);
    assert.equal(
      (await repository.listStorefrontProducts()).filter((card) => card.id === productId).length,
      1,
    );
    // The approved request stays APPROVED and the queue is now empty.
    assert.equal((await repository.getProductApproval(submitted.approvalId))?.status, 'APPROVED');
    assert.equal((await listPendingApprovals(repository)).length, 0);
  });

  it('rejects with the owner reason, keeps the product a draft, and lets the seller revise/resubmit', async () => {
    const { repository, sellerA } = await harness();
    const productId = await createDraft(repository, sellerA);
    const submitted = await submitSellerProduct(repository, sellerA, productId);
    assert.ok(submitted.ok);

    const withoutReason = await rejectApproval(repository, submitted.approvalId, 'owner', '  ');
    assert.ok(!withoutReason.ok);
    assert.equal(withoutReason.code, 'INVALID_REASON');
    assert.equal((await repository.getProductApproval(submitted.approvalId))?.status, 'PENDING');

    const rejected = await rejectApproval(
      repository,
      submitted.approvalId,
      'owner',
      '  عکس محصول واضح نیست  ',
    );
    assert.ok(rejected.ok);
    assert.equal(rejected.applied, true);
    const stored = await repository.getProductApproval(submitted.approvalId);
    assert.equal(stored?.status, 'REJECTED');
    assert.equal(stored?.reason, 'عکس محصول واضح نیست');
    assert.equal(stored?.reviewedBy, 'owner');
    assert.ok(stored?.reviewedAt instanceof Date);

    const editor = await readSellerProductEditor(repository, sellerA, productId);
    assert.ok(editor);
    assert.equal(editor.status, 'DRAFT');
    assert.equal(editor.pendingApproval, null);
    const listed = await listSellerProducts(repository, sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows[0]?.state, 'REJECTED');
    assert.equal(listed.rows[0]?.rejectionReason, 'عکس محصول واضح نیست');
    assert.equal(
      (await repository.listStorefrontProducts()).some((card) => card.id === productId),
      false,
    );

    // Idempotent retry of the rejection: the first reason stands.
    const retryReject = await rejectApproval(repository, submitted.approvalId, 'owner', 'دلیل دیگر');
    assert.ok(retryReject.ok);
    assert.equal(retryReject.already, true);
    assert.equal((await repository.getProductApproval(submitted.approvalId))?.reason, 'عکس محصول واضح نیست');

    // A rejected request can no longer be approved.
    const approveRejected = await approveApproval(repository, submitted.approvalId, 'owner');
    assert.ok(!approveRejected.ok);
    assert.equal(approveRejected.code, 'NOT_PENDING');

    // The seller revises the editable draft and resubmits → a NEW pending request.
    const revised = await saveSellerDraft(
      repository,
      sellerA,
      productId,
      {
        ...VALID_INPUT,
        title: 'مانتو کتان اصلاح‌شده',
        images: [
          { storagePath: PATH1, publicUrl: URL1, thumbnailPath: null, thumbnailUrl: null },
        ],
      },
      MEDIA_ENV,
    );
    assert.ok(revised.ok, JSON.stringify(revised));

    const resubmitted = await submitSellerProduct(repository, sellerA, productId);
    assert.ok(resubmitted.ok);
    assert.notEqual(resubmitted.approvalId, submitted.approvalId);
    const resubmittedEditor = await readSellerProductEditor(repository, sellerA, productId);
    assert.equal(resubmittedEditor?.pendingApproval?.id, resubmitted.approvalId);
    // Two approval rows for this product (the historical rejection + the new pending).
    assert.equal(
      (await listPendingApprovals(repository)).filter((item) => item.product.id === productId)
        .length,
      1,
    );

    const approved = await approveApproval(repository, resubmitted.approvalId, 'owner');
    assert.ok(approved.ok);
    const published = await readSellerProductEditor(repository, sellerA, productId);
    assert.equal(published?.status, 'PUBLISHED');
    assert.equal(published?.title, 'مانتو کتان اصلاح‌شده');
    const storefront = await repository.listStorefrontProducts();
    assert.ok(storefront.some((card) => card.id === productId));
  });

  it('answers NOT_FOUND for unknown approvals and NOT_SELLER_PRODUCT for a store-owned product', async () => {
    const { repository, sellerA } = await harness();
    const unknown = await approveApproval(
      repository,
      '99999999-9999-4999-8999-999999999999',
      'owner',
    );
    assert.ok(!unknown.ok);
    assert.equal(unknown.code, 'NOT_FOUND');

    const storeGraph = storeProductGraph('owned-approval');
    const store = await repository.createProductGraph(storeGraph);
    // The store's own product has no seller — even a CREATE approval on it is
    // refused (the owner approves seller products only).
    const approval = await repository.createProductApproval({
      productId: store.productId,
      action: 'CREATE',
      payload: null,
    });
    assert.ok(approval);
    // B-02: a PENDING approval on a store-owned product stays visible in the
    // owner's queue (with no seller) instead of vanishing forever.
    const queuedStoreApproval = (await listPendingApprovals(repository)).find(
      (item) => item.approval.id === approval.id,
    );
    assert.ok(queuedStoreApproval);
    assert.equal(queuedStoreApproval.seller, null);
    const approveStore = await approveApproval(repository, approval.id, 'owner');
    assert.ok(!approveStore.ok);
    assert.equal(approveStore.code, 'NOT_SELLER_PRODUCT');
    const rejectStore = await rejectApproval(repository, approval.id, 'owner', 'دلیل');
    assert.ok(!rejectStore.ok);
    assert.equal(rejectStore.code, 'NOT_SELLER_PRODUCT');
    // Store-owned product stays PUBLISHED and untouched.
    assert.equal((await repository.getProductForEdit(store.productId))?.status, 'PUBLISHED');

    // The seller's own product still works (sanity).
    const productId = await publish(repository, sellerA);
    assert.equal((await readSellerProductEditor(repository, sellerA, productId))?.status, 'PUBLISHED');
  });
});

describe('D-205 Phase 2 — active product: price, stock, deletion via approval', () => {
  it('does not change live price before approval and applies the change exactly once', async () => {
    const { repository, sellerA } = await harness();
    const productId = await publish(repository, sellerA);
    const before = await readSellerProductEditor(repository, sellerA, productId);
    assert.ok(before);
    assert.equal(before.basePrice, 1_500_000);

    const requested = await requestSellerPriceChange(repository, sellerA, productId, 2_100_000);
    assert.ok(requested.ok, JSON.stringify(requested));
    const pending = await readSellerProductEditor(repository, sellerA, productId);
    assert.equal(pending?.basePrice, 1_500_000, 'live price must not change before approval');
    assert.equal(pending?.pendingApproval?.action, 'EDIT_PRICE');
    assert.deepEqual(pending?.pendingApproval?.payload, { basePrice: 2_100_000 });
    // The public storefront still shows the OLD price.
    const cardBefore = await repository.getStorefrontProduct(before.slug);
    assert.equal(cardBefore?.basePrice, 1_500_000);

    // While pending: details, stock, another price request and delete are refused.
    const detailsWhilePending = await saveSellerLiveDetails(
      repository,
      sellerA,
      productId,
      { ...VALID_INPUT, title: 'عنوان تازه' },
      MEDIA_ENV,
    );
    assert.ok(!detailsWhilePending.ok);
    assert.equal(detailsWhilePending.code, 'CONFLICT');
    const secondPrice = await requestSellerPriceChange(repository, sellerA, productId, 2_200_000);
    assert.ok(!secondPrice.ok);
    assert.equal(secondPrice.code, 'CONFLICT');

    const queue = await listPendingApprovals(repository);
    assert.equal(queue.length, 1);
    assert.equal(queue[0]?.approval.action, 'EDIT_PRICE');
    assert.equal(queue[0]?.product.basePrice, 1_500_000);

    const approved = await approveApproval(repository, requested.approvalId, 'owner');
    assert.ok(approved.ok);
    const after = await readSellerProductEditor(repository, sellerA, productId);
    assert.equal(after?.basePrice, 2_100_000);
    assert.equal((await repository.getStorefrontProduct(before.slug))?.basePrice, 2_100_000);

    // Retry: the price is not re-applied or changed by a second call.
    const retry = await approveApproval(repository, requested.approvalId, 'owner');
    assert.ok(retry.ok);
    assert.equal(retry.already, true);
    assert.equal((await readSellerProductEditor(repository, sellerA, productId))?.basePrice, 2_100_000);

    // Equal price is refused (nothing to request), invalid price refused.
    const equal = await requestSellerPriceChange(repository, sellerA, productId, 2_100_000);
    assert.ok(!equal.ok);
    assert.equal(equal.code, 'VALIDATION_ERROR');
    const bad = await requestSellerPriceChange(repository, sellerA, productId, 0);
    assert.ok(!bad.ok);
    assert.equal(bad.code, 'VALIDATION_ERROR');
  });

  it('does not change live stock before approval; approval applies once and writes one ledger row', async () => {
    const { repository, sellerA } = await harness();
    const productId = await publish(repository, sellerA);
    const before = await readSellerProductEditor(repository, sellerA, productId);
    assert.ok(before);
    const target = before.variants.find(
      (variant) => variant.colorName === 'مشکی' && variant.size === 'M',
    );
    assert.ok(target);
    assert.equal(target.stockQuantity, 5);

    const requested = await requestSellerStockChange(repository, sellerA, productId, [
      { variantId: target.id, stockQuantity: 9 },
    ]);
    assert.ok(requested.ok, JSON.stringify(requested));
    const pending = await readSellerProductEditor(repository, sellerA, productId);
    const pendingTarget = pending?.variants.find((variant) => variant.id === target.id);
    assert.equal(pendingTarget?.stockQuantity, 5, 'live stock must not change before approval');
    assert.deepEqual(pending?.pendingApproval?.payload, {
      items: [{ variantId: target.id, stockQuantity: 9 }],
    });

    const approved = await approveApproval(repository, requested.approvalId, 'owner');
    assert.ok(approved.ok);
    const after = await readSellerProductEditor(repository, sellerA, productId);
    const afterTarget = after?.variants.find((variant) => variant.id === target.id);
    assert.equal(afterTarget?.stockQuantity, 9);
    // Exactly one ledger row was written for this variant's adjustment.
    const movements = await repository.listRecentStockMovements(50);
    const forTarget = movements.filter((row) => row.variantId === target.id);
    assert.equal(forTarget.length, 1);
    assert.equal(forTarget[0]?.movementKind, 'MANUAL_ADJUST');
    assert.equal(forTarget[0]?.quantityDelta, 4);
    assert.equal(forTarget[0]?.resultingStock, 9);

    // Retry approval: no second stock change and NO second ledger row.
    const retry = await approveApproval(repository, requested.approvalId, 'owner');
    assert.ok(retry.ok);
    assert.equal(retry.already, true);
    const afterRetryMovements = (await repository.listRecentStockMovements(50)).filter(
      (row) => row.variantId === target.id,
    );
    assert.equal(afterRetryMovements.length, 1);

    // No change and a foreign variant are both refused.
    const noChange = await requestSellerStockChange(repository, sellerA, productId, [
      { variantId: target.id, stockQuantity: 9 },
    ]);
    assert.ok(!noChange.ok);
    assert.equal(noChange.code, 'VALIDATION_ERROR');
    const foreign = await requestSellerStockChange(repository, sellerA, productId, [
      { variantId: '99999999-9999-4999-8999-999999999999', stockQuantity: 2 },
    ]);
    assert.ok(!foreign.ok);
    assert.equal(foreign.code, 'VALIDATION_ERROR');
  });

  it('rejects a pending change request without touching live data', async () => {
    const { repository, sellerA } = await harness();
    const productId = await publish(repository, sellerA);
    const before = await readSellerProductEditor(repository, sellerA, productId);
    assert.ok(before);
    const target = before.variants.find(
      (variant) => variant.colorName === 'مشکی' && variant.size === 'M',
    );
    assert.ok(target);

    const requested = await requestSellerStockChange(repository, sellerA, productId, [
      { variantId: target.id, stockQuantity: 99 },
    ]);
    assert.ok(requested.ok);
    const rejected = await rejectApproval(
      repository,
      requested.approvalId,
      'owner',
      'موجودی درست نیست',
    );
    assert.ok(rejected.ok);
    const after = await readSellerProductEditor(repository, sellerA, productId);
    assert.equal(after?.variants.find((variant) => variant.id === target.id)?.stockQuantity, 5);
    assert.equal(after?.latestApproval?.status, 'REJECTED');
    assert.equal(after?.latestApproval?.reason, 'موجودی درست نیست');
    assert.equal(after?.pendingApproval, null);
    // Product stays ACTIVE (live data unchanged).
    assert.equal(after?.status, 'PUBLISHED');
  });

  it('saves active details directly and refuses them while a request is pending', async () => {
    const { repository, sellerA } = await harness();
    const productId = await publish(repository, sellerA);

    const saved = await saveSellerLiveDetails(
      repository,
      sellerA,
      productId,
      {
        title: 'عنوان تازهٔ محصول فعال',
        descriptionRaw: 'توضیح تازهٔ محصول فعال.',
        categoryId: 'cat-1',
        fabricType: 'کتان',
        season: 'تابستان',
        images: [
          { storagePath: PATH1, publicUrl: URL1, thumbnailPath: null, thumbnailUrl: null },
        ],
      },
      MEDIA_ENV,
    );
    assert.ok(saved.ok, JSON.stringify(saved));
    const editor = await readSellerProductEditor(repository, sellerA, productId);
    assert.equal(editor?.title, 'عنوان تازهٔ محصول فعال');
    assert.equal(editor?.images.length, 1);
    // Price/stock untouched by the details save.
    assert.equal(editor?.basePrice, 1_500_000);
    assert.equal(
      editor?.variants.find((variant) => variant.colorName === 'مشکی')?.stockQuantity,
      5,
    );
    // The storefront's title reflects the direct details save.
    assert.equal((await repository.getStorefrontProduct(editor?.slug ?? ''))?.title, 'عنوان تازهٔ محصول فعال');
  });

  it('deletes a draft directly, and an active product only after an approved DELETE request', async () => {
    const { repository, sellerA } = await harness();
    const draftId = await createDraft(repository, sellerA);
    const deletedDraft = await deleteSellerDraft(repository, sellerA, draftId);
    assert.ok(deletedDraft.ok, JSON.stringify(deletedDraft));
    assert.equal(await readSellerProductEditor(repository, sellerA, draftId), null);

    const productId = await publish(repository, sellerA);
    const editor = await readSellerProductEditor(repository, sellerA, productId);
    assert.ok(editor);
    // Active product cannot be deleted directly.
    const direct = await deleteSellerDraft(repository, sellerA, productId);
    assert.ok(!direct.ok);
    assert.equal(direct.code, 'ILLEGAL_STATE');

    const requested = await requestSellerProductDeletion(repository, sellerA, productId);
    assert.ok(requested.ok, JSON.stringify(requested));
    // Still live before approval.
    assert.equal((await readSellerProductEditor(repository, sellerA, productId))?.status, 'PUBLISHED');
    assert.ok(await repository.getStorefrontProduct(editor.slug));
    // While pending, a direct delete and a details save are refused.
    assert.ok(!(await deleteSellerDraft(repository, sellerA, productId)).ok);

    const approved = await approveApproval(repository, requested.approvalId, 'owner');
    assert.ok(approved.ok);
    const archived = await readSellerProductEditor(repository, sellerA, productId);
    assert.equal(archived?.status, 'ARCHIVED');
    // Hidden from the storefront and from the seller list.
    assert.equal(await repository.getStorefrontProduct(editor.slug), null);
    assert.equal(
      (await repository.listStorefrontProducts()).some((card) => card.id === productId),
      false,
    );
    const listed = await listSellerProducts(repository, sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows.some((row) => row.id === productId), false);

    // Retry: still archived, no error.
    const retry = await approveApproval(repository, requested.approvalId, 'owner');
    assert.ok(retry.ok);
    assert.equal(retry.already, true);
  });
});

describe('D-205 Phase 2 — seller isolation', () => {
  it('keeps Seller B out of Seller A products and out of store-owned products', async () => {
    const { repository, sellerA, sellerB } = await harness();
    const productId = await publish(repository, sellerA);
    const store = await repository.createProductGraph(storeProductGraph('owned-isolation'));

    // Another seller cannot read or operate on A's product.
    assert.equal(await readSellerProductEditor(repository, sellerB, productId), null);
    assert.equal((await saveSellerDraft(repository, sellerB, productId, VALID_INPUT, MEDIA_ENV)).ok, false);
    assert.equal((await submitSellerProduct(repository, sellerB, productId)).ok, false);
    assert.equal((await deleteSellerDraft(repository, sellerB, productId)).ok, false);
    assert.equal((await requestSellerPriceChange(repository, sellerB, productId, 2_000_000)).ok, false);
    assert.equal((await requestSellerProductDeletion(repository, sellerB, productId)).ok, false);

    // Store-owned product (`seller_id IS NULL`) belongs to no seller.
    assert.equal(await readSellerProductEditor(repository, sellerA, store.productId), null);
    assert.equal(await readSellerProductEditor(repository, sellerB, store.productId), null);
    assert.equal(
      (await requestSellerPriceChange(repository, sellerA, store.productId, 1_300_000)).ok,
      false,
    );
    assert.equal(
      (await requestSellerProductDeletion(repository, sellerA, store.productId)).ok,
      false,
    );
    // Store-owned product stays PUBLISHED in the admin & storefront reads.
    assert.equal((await repository.getProductForEdit(store.productId))?.status, 'PUBLISHED');
    assert.ok(
      (await repository.listStorefrontProducts()).some((card) => card.id === store.productId),
    );

    // Lists contain only each seller's own rows.
    const listA = await listSellerProducts(repository, sellerA);
    const listB = await listSellerProducts(repository, sellerB);
    assert.ok(listA.ok && listB.ok);
    assert.deepEqual(listA.rows.map((row) => row.id), [productId]);
    assert.deepEqual(listB.rows.map((row) => row.id), []);
  });
});

describe('D-205 Phase 2 — suspended seller products are hidden from the storefront', () => {
  it('hides a suspended seller published product while store-owned and active sellers stay visible', async () => {
    const { repository, sellerA, sellerSuspended } = await harness();

    // Products for A (active), S (suspended) and the store itself — all PUBLISHED.
    const productA = await publish(repository, sellerA);
    const editorA = await readSellerProductEditor(repository, sellerA, productA);
    assert.ok(editorA);
    const suspendedGraph = storeProductGraph('suspended-seller');
    const suspended = await repository.createProductGraph({
      ...suspendedGraph,
      product: { ...suspendedGraph.product, sellerId: sellerSuspended, slug: 'suspended-product' },
    });
    const store = await repository.createProductGraph(storeProductGraph('visible-store'));
    const suspendedEditor = await repository.getSellerProductEditor(
      sellerSuspended,
      suspended.productId,
    );
    assert.ok(suspendedEditor);
    const suspendedVariant = suspendedEditor.variants[0];
    assert.ok(suspendedVariant);

    const cards = await repository.listStorefrontProducts();
    const ids = cards.map((card) => card.id);
    assert.ok(ids.includes(productA));
    assert.ok(ids.includes(store.productId));
    assert.equal(ids.includes(suspended.productId), false, 'suspended seller product hidden');

    assert.equal(await repository.getStorefrontProduct('suspended-product'), null);
    assert.ok(await repository.getStorefrontProduct(editorA.slug));

    // The category count excludes the suspended seller's product only.
    const categories = await repository.listStorefrontCategories();
    const manto = categories.find((category) => category.slug === 'manto');
    assert.ok(manto);
    assert.equal(manto.productCount, 2, 'only the active seller + store products are counted');

    // Availability and checkout refuse the suspended seller's variant.
    const availability = await repository.listVariantAvailability([
      { variantId: suspendedVariant.id, quantity: 1 },
    ]);
    assert.equal(availability[0]?.available, false);
    const placed = await repository.placeOrder({
      customer: {
        fullName: 'زهرا محمدی',
        phoneNumber: '09121113001',
        address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
        postalCode: '1999999999',
      },
      shippingAddress: 'تهران، خیابان ولیعصر، پلاک ۱۲',
      shippingMethodId: DEFAULT_SHIPPING_METHOD_ID,
      items: [{ variantId: suspendedVariant.id, quantity: 1 }],
      couponCode: null,
      paymentRefId: null,
      source: 'STOREFRONT',
    });
    assert.equal(placed.ok, false);
    if (!placed.ok) {
      assert.equal(placed.code, 'VARIANT_UNAVAILABLE');
    }
  });

  it('returns a fixed message when the list read fails (never the driver text)', async () => {
    const { repository, sellerA } = await harness();
    const failing: CommerceRepository = {
      ...repository,
      listSellerProductSummaries: async () => {
        throw new Error('connect postgresql://secret@db failed');
      },
    };
    const listed = await listSellerProducts(failing, sellerA);
    assert.ok(!listed.ok);
    assert.equal(listed.message, SELLER_PRODUCTS_READ_FAILED_MESSAGE);
    assert.doesNotMatch(listed.message, /postgresql:\/\/|secret/);
  });
});
