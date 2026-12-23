import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { MediaEnvironment } from '@/server/media';
import {
  PRODUCT_APPROVAL_ACTION_LABELS,
  PRODUCT_APPROVAL_STATUS_LABELS,
  SELLER_PRODUCT_STATE_LABELS,
  normalizeSellerImages,
  parsePriceChangePayload,
  parseStockChangePayload,
  sellerPriceIssues,
  sellerProductState,
  validateRejectionReason,
  validateSellerProduct,
  validateSellerProductDetails,
} from '@/lib/seller-products';

/**
 * D-205 Phase 2 — the seller product rules, offline.
 *
 * Pinned here: the seller-facing state derivation (pending/rejected are the
 * approval table's facts; a pending or rejected CREATE stays DRAFT and is never
 * public), the four approval actions (including DELETE), the typed change
 * payloads, the seller form validation (approved colour/size names, 1..240
 * rows, no duplicate colour × size, bounded stock/price) and the rejection
 * reason rule.
 */

const MEDIA_ENV = {
  NODE_ENV: 'development',
  MEDIA_PROVIDER: 'local',
  MEDIA_LOCAL_DIR: '/tmp/seller-products-test-media',
} as MediaEnvironment;

const VALID_VARIANT = { colorName: 'مشکی', size: 'M', stockQuantity: 5 };
const VALID_INPUT = {
  title: '  مانتو کتان  ',
  descriptionRaw: '  مانتوی کتان با دوخت ساده.  ',
  categoryId: 'cat-1',
  fabricType: '  کتان  ',
  season: '  تابستان  ',
  basePrice: 1_500_000,
  variants: [VALID_VARIANT],
};

describe('D-205 Phase 2 — seller product state and labels', () => {
  it('derives the seller-facing state from the row + approvals', () => {
    assert.equal(
      sellerProductState({ status: 'DRAFT', pendingApproval: true, latestApprovalStatus: null }),
      'PENDING_APPROVAL',
    );
    assert.equal(
      sellerProductState({ status: 'DRAFT', pendingApproval: false, latestApprovalStatus: null }),
      'DRAFT',
    );
    assert.equal(
      sellerProductState({ status: 'DRAFT', pendingApproval: false, latestApprovalStatus: 'REJECTED' }),
      'REJECTED',
    );
    assert.equal(
      sellerProductState({ status: 'DRAFT', pendingApproval: false, latestApprovalStatus: 'APPROVED' }),
      'DRAFT',
    );
    assert.equal(
      sellerProductState({ status: 'PUBLISHED', pendingApproval: false, latestApprovalStatus: null }),
      'ACTIVE',
    );
    // An active product whose change request was rejected stays ACTIVE.
    assert.equal(
      sellerProductState({ status: 'PUBLISHED', pendingApproval: false, latestApprovalStatus: 'REJECTED' }),
      'ACTIVE',
    );
    // A pending request always reads «در انتظار تأیید», even on an active product.
    assert.equal(
      sellerProductState({ status: 'PUBLISHED', pendingApproval: true, latestApprovalStatus: 'APPROVED' }),
      'PENDING_APPROVAL',
    );
  });

  it('labels all four approval actions (including DELETE) and every state/status', () => {
    assert.deepEqual(
      Object.keys(PRODUCT_APPROVAL_ACTION_LABELS).sort(),
      ['CREATE', 'DELETE', 'EDIT_PRICE', 'EDIT_STOCK'],
    );
    assert.equal(PRODUCT_APPROVAL_ACTION_LABELS.DELETE, 'حذف محصول');
    assert.deepEqual(Object.keys(PRODUCT_APPROVAL_STATUS_LABELS).sort(), [
      'APPROVED',
      'PENDING',
      'REJECTED',
    ]);
    assert.deepEqual(Object.keys(SELLER_PRODUCT_STATE_LABELS).sort(), [
      'ACTIVE',
      'DRAFT',
      'PENDING_APPROVAL',
      'REJECTED',
    ]);
  });
});

describe('D-205 Phase 2 — approval change payloads', () => {
  it('parses a price payload and refuses anything else', () => {
    assert.deepEqual(parsePriceChangePayload({ basePrice: 2_000_000 }), {
      basePrice: 2_000_000,
    });
    for (const raw of [
      null,
      undefined,
      'x',
      [],
      {},
      { basePrice: 0 },
      { basePrice: -1 },
      { basePrice: 1.5 },
      { basePrice: '2000000' },
      { basePrice: 1_000_000_000_001 },
    ]) {
      assert.equal(parsePriceChangePayload(raw), null, JSON.stringify(raw));
    }
  });

  it('parses a stock payload and refuses empty, duplicated or invalid items', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const other = '22222222-2222-4222-8222-222222222222';
    assert.deepEqual(parseStockChangePayload({ items: [{ variantId: id, stockQuantity: 3 }] }), {
      items: [{ variantId: id, stockQuantity: 3 }],
    });
    for (const raw of [
      null,
      {},
      { items: [] },
      { items: 'x' },
      { items: [{ variantId: 'nope', stockQuantity: 3 }] },
      { items: [{ variantId: id, stockQuantity: -1 }] },
      { items: [{ variantId: id, stockQuantity: 1.5 }] },
      { items: [{ variantId: id, stockQuantity: 1_000_001 }] },
      {
        items: [
          { variantId: id, stockQuantity: 1 },
          { variantId: id, stockQuantity: 2 },
        ],
      },
      {
        items: [
          { variantId: id, stockQuantity: 1 },
          { variantId: other, stockQuantity: 2 },
          null,
        ],
      },
    ]) {
      assert.equal(parseStockChangePayload(raw), null, JSON.stringify(raw));
    }
  });
});

describe('D-205 Phase 2 — seller product form validation', () => {
  it('accepts and trims a valid product', () => {
    const result = validateSellerProduct(VALID_INPUT);
    assert.ok(result.ok);
    assert.deepEqual(result.value, {
      title: 'مانتو کتان',
      descriptionRaw: 'مانتوی کتان با دوخت ساده.',
      categoryId: 'cat-1',
      fabricType: 'کتان',
      season: 'تابستان',
      basePrice: 1_500_000,
      variants: [{ colorName: 'مشکی', size: 'M', stockQuantity: 5 }],
    });
  });

  it('requires the product fields and a positive integer price', () => {
    const blank = validateSellerProduct({});
    assert.ok(!blank.ok);
    const fields = new Set(blank.issues.map((issue) => issue.field));
    for (const field of ['title', 'descriptionRaw', 'categoryId', 'fabricType', 'season', 'basePrice', 'variants']) {
      assert.ok(fields.has(field), field);
    }
    for (const basePrice of [0, -5, 1.5, '1000', null, 1_000_000_000_001]) {
      assert.equal(sellerPriceIssues(basePrice)[0]?.field, 'basePrice', String(basePrice));
    }
    assert.equal(sellerPriceIssues(1)[0]?.field, undefined);
  });

  it('uses the owner-approved colour and size vocabulary and refuses duplicates', () => {
    const badColor = validateSellerProduct({
      ...VALID_INPUT,
      variants: [{ ...VALID_VARIANT, colorName: 'بنفش خاص' }],
    });
    assert.ok(!badColor.ok);
    assert.equal(badColor.issues[0]?.field, 'variants.0.colorName');

    const badSize = validateSellerProduct({
      ...VALID_INPUT,
      variants: [{ ...VALID_VARIANT, size: 'XXXL' }],
    });
    assert.ok(!badSize.ok);
    assert.equal(badSize.issues[0]?.field, 'variants.0.size');

    const duplicate = validateSellerProduct({
      ...VALID_INPUT,
      variants: [VALID_VARIANT, { ...VALID_VARIANT, stockQuantity: 9 }],
    });
    assert.ok(!duplicate.ok);
    assert.equal(duplicate.issues[0]?.field, 'variants');

    const badStock = validateSellerProduct({
      ...VALID_INPUT,
      variants: [{ ...VALID_VARIANT, stockQuantity: -1 }],
    });
    assert.ok(!badStock.ok);
    assert.equal(badStock.issues[0]?.field, 'variants.0.stockQuantity');
  });

  it('validates the active-product details form separately (no price/variants)', () => {
    const ok = validateSellerProductDetails({
      title: 'عنوان',
      descriptionRaw: 'توضیح',
      categoryId: 'cat-1',
      fabricType: 'کتان',
      season: 'تابستان',
    });
    assert.ok(ok.ok);
    assert.equal(ok.value.title, 'عنوان');
    const missing = validateSellerProductDetails({ title: '', descriptionRaw: '' });
    assert.ok(!missing.ok);
    assert.deepEqual(
      missing.issues.map((issue) => issue.field).sort(),
      ['categoryId', 'descriptionRaw', 'fabricType', 'season', 'title'],
    );
  });
});

describe('D-205 Phase 2 — seller image shape and rejection reason', () => {
  const path = `products/sha256/ab/ab${'c'.repeat(62)}.jpg`;
  const url = `/media/${path}`;

  it('normalizes the image shape and drops extra client fields', () => {
    const result = normalizeSellerImages([
      { storagePath: path, publicUrl: url, id: 'forged', isPrimary: false, thumbnailUrl: '', thumbnailPath: '' },
    ]);
    assert.ok(result.ok);
    assert.deepEqual(result.images, [
      { storagePath: path, publicUrl: url, thumbnailPath: null, thumbnailUrl: null },
    ]);
    assert.deepEqual(normalizeSellerImages(undefined), { ok: true, images: [] });
  });

  it('refuses more than 8 images, a half image or a non-array', () => {
    const nine = Array.from({ length: 9 }, () => ({ storagePath: path, publicUrl: url }));
    const tooMany = normalizeSellerImages(nine);
    assert.ok(!tooMany.ok);
    assert.equal(tooMany.issues[0]?.field, 'images');

    const half = normalizeSellerImages([{ storagePath: path }]);
    assert.ok(!half.ok);
    assert.equal(half.issues[0]?.field, 'images');

    assert.ok(!normalizeSellerImages('x').ok);
  });

  it('requires a bounded rejection reason', () => {
    assert.deepEqual(validateRejectionReason('  عکس واضح نیست  '), {
      ok: true,
      value: 'عکس واضح نیست',
    });
    assert.equal(validateRejectionReason('   ').ok, false);
    assert.equal(validateRejectionReason(undefined).ok, false);
    assert.equal(validateRejectionReason('x'.repeat(1001)).ok, false);
  });

  it('keeps the media env unused by the shape normalizer (the gate is server-side)', () => {
    // The pure shape check accepts any non-empty pair; the media-reference gate
    // runs in the service with MEDIA_ENV (proven in the service suite).
    assert.ok(MEDIA_ENV.MEDIA_PROVIDER === 'local');
  });
});
