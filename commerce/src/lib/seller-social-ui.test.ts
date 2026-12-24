import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  SELLER_SOCIAL_BLOCKED_LABEL,
  SELLER_SOCIAL_PAGE_TITLE,
  SELLER_SOCIAL_REJECTION_REASON_HEADING,
  SELLER_SOCIAL_STATE_LABELS,
  SELLER_SOCIAL_SUBMIT_LABEL,
  selectEligibleSellerSocialProducts,
  sellerProductSocialEntryVisible,
  sellerSocialBlockingState,
  sellerSocialStateLabel,
  sellerSocialStateTone,
  type SellerSocialProductSource,
} from '@/lib/seller-social-ui';
import {
  SELLER_SOCIAL_STATES,
  sellerSocialDerivedState,
  sellerSocialStateForJob,
  type SellerSocialState,
} from '@/lib/seller-social';
import { SOCIAL_JOB_DELIVERY_LABELS } from '@/lib/social-schedule';

/**
 * D-205 Phase 4 (Step 3) — the seller-facing wording and read-only UI rules.
 *
 * The labels are the owner-approved OD-P4-1 strings, stated once here so a
 * later edit cannot drift. The derived mock receipt MUST read «ثبت آزمایشی»
 * and never «منتشر شد». The eligible-products rule excludes anything that is
 * not the seller's own PUBLISHED product with an image, and a blocked product
 * (PENDING_REVIEW / PREPARING / READY / SCHEDULED) offers no active submit.
 */

function derivedFor(state: SellerSocialState): Parameters<typeof sellerSocialStateLabel>[0] {
  switch (state) {
    case 'PENDING_REVIEW':
      return sellerSocialDerivedState({
        request: { status: 'PENDING', reviewedAt: null },
        draft: null,
        jobs: [],
      });
    case 'REJECTED':
      return sellerSocialDerivedState({
        request: { status: 'REJECTED', reviewedAt: null },
        draft: null,
        jobs: [],
      });
    case 'APPROVED':
      return sellerSocialDerivedState({
        request: { status: 'APPROVED', reviewedAt: new Date('2026-01-01T00:00:00Z') },
        draft: null,
        jobs: [],
      });
    case 'PREPARING':
      return sellerSocialDerivedState({
        request: { status: 'APPROVED', reviewedAt: new Date('2026-01-01T00:00:00Z') },
        draft: { revision: 1, approvedRevision: null, approvedAt: null },
        jobs: [],
      });
    case 'READY':
      return sellerSocialDerivedState({
        request: { status: 'APPROVED', reviewedAt: new Date('2026-01-01T00:00:00Z') },
        draft: {
          revision: 1,
          approvedRevision: 1,
          approvedAt: new Date('2026-01-01T01:00:00Z'),
        },
        jobs: [],
      });
    case 'SCHEDULED':
      return sellerSocialStateForJob('PENDING', null);
    case 'PUBLISHED':
      return sellerSocialStateForJob('COMPLETED', 'mock');
    case 'FAILED':
      return sellerSocialStateForJob('FAILED', null);
    case 'CANCELLED':
      return sellerSocialStateForJob('CANCELLED', null);
    case 'SKIPPED_OUT_OF_STOCK':
      return sellerSocialStateForJob('SKIPPED_OUT_OF_STOCK', null);
  }
}

function product(overrides: Partial<SellerSocialProductSource> = {}): SellerSocialProductSource {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'مانتو کتان',
    status: 'PUBLISHED',
    primaryImageUrl: '/media/products/a.jpg',
    state: 'ACTIVE',
    ...overrides,
  };
}

describe('OD-P4-1 — exact seller-facing labels', () => {
  it('uses the approved labels for the page, the submit action and rejection heading', () => {
    assert.equal(SELLER_SOCIAL_PAGE_TITLE, 'انتشار در تلگرام');
    assert.equal(SELLER_SOCIAL_SUBMIT_LABEL, 'ثبت درخواست انتشار');
    assert.equal(SELLER_SOCIAL_BLOCKED_LABEL, 'درخواست در حال بررسی است');
    assert.equal(SELLER_SOCIAL_REJECTION_REASON_HEADING, 'دلیل رد شدن');
  });

  it('states every derived state with its approved label', () => {
    assert.deepEqual(SELLER_SOCIAL_STATE_LABELS, {
      PENDING_REVIEW: 'در انتظار بررسی',
      APPROVED: 'تأیید شده',
      PREPARING: 'در حال آماده‌سازی',
      READY: 'آماده انتشار',
      SCHEDULED: 'زمان‌بندی شده',
      PUBLISHED: 'منتشر شد',
      FAILED: 'ناموفق',
      CANCELLED: 'لغو شده',
      SKIPPED_OUT_OF_STOCK: 'ناموجود شده و منتشر نشد',
      REJECTED: 'رد شده',
    });
    for (const state of SELLER_SOCIAL_STATES) {
      assert.equal(typeof SELLER_SOCIAL_STATE_LABELS[state], 'string');
      assert.ok(SELLER_SOCIAL_STATE_LABELS[state].length > 0);
    }
  });

  it('labels a mock completion «ثبت آزمایشی», never «منتشر شد»', () => {
    assert.equal(SOCIAL_JOB_DELIVERY_LABELS.mock, 'ثبت آزمایشی');
    const mock = sellerSocialStateForJob('COMPLETED', 'mock');
    assert.equal(mock.state, 'PUBLISHED');
    assert.equal(mock.deliveryMode, 'mock');
    assert.equal(sellerSocialStateLabel(mock), 'ثبت آزمایشی');
    assert.notEqual(sellerSocialStateLabel(mock), 'منتشر شد');
  });

  it('keeps the live and unknown delivery distinctions', () => {
    const live = sellerSocialStateForJob('COMPLETED', 'live');
    assert.equal(sellerSocialStateLabel(live), 'منتشر شد');
    const unknown = sellerSocialStateForJob('COMPLETED', null);
    assert.equal(sellerSocialStateLabel(unknown), 'ثبت‌شده (نامشخص)');
  });

  it('maps every non-publication state to its approved label', () => {
    for (const state of SELLER_SOCIAL_STATES) {
      if (state === 'PUBLISHED') continue;
      assert.equal(sellerSocialStateLabel(derivedFor(state)), SELLER_SOCIAL_STATE_LABELS[state], state);
    }
  });

  it('gives each state a badge tone (no crash, no missing state)', () => {
    for (const state of SELLER_SOCIAL_STATES) {
      assert.ok(
        ['neutral', 'primary', 'success', 'warning', 'danger'].includes(sellerSocialStateTone(state)),
        state,
      );
    }
  });
});

describe('DUPLICATE / in-progress blocking in the UI (OD-P4-3)', () => {
  it('treats PENDING_REVIEW, PREPARING, READY and SCHEDULED as blocking', () => {
    for (const state of ['PENDING_REVIEW', 'PREPARING', 'READY', 'SCHEDULED'] as const) {
      assert.equal(
        sellerSocialBlockingState('p1', [
          { productId: 'p1', derived: derivedFor(state) },
        ]),
        state,
      );
    }
  });

  it('does not block a new request after REJECTED or a terminal publication state', () => {
    for (const state of [
      'REJECTED',
      'APPROVED',
      'PUBLISHED',
      'FAILED',
      'CANCELLED',
      'SKIPPED_OUT_OF_STOCK',
    ] as const) {
      assert.equal(
        sellerSocialBlockingState('p1', [
          { productId: 'p1', derived: derivedFor(state) },
        ]),
        null,
        state,
      );
    }
  });

  it('ignores another product’s blocking request', () => {
    assert.equal(
      sellerSocialBlockingState('p1', [
        { productId: 'p2', derived: derivedFor('PENDING_REVIEW') },
      ]),
      null,
    );
  });
});

describe('eligible products section', () => {
  it('keeps only a PUBLISHED product with an image and attaches its blocking state', () => {
    const products: SellerSocialProductSource[] = [
      product(),
      product({ id: 'p-no-image', title: 'بی‌تصویر', primaryImageUrl: null }),
      product({ id: 'p-draft', title: 'پیش‌نویس', status: 'DRAFT', state: 'DRAFT' }),
      product({ id: 'p-rejected', title: 'ردشده', status: 'DRAFT', state: 'REJECTED' }),
      product({ id: 'p-archived', title: 'بایگانی', status: 'ARCHIVED' }),
    ];
    const eligible = selectEligibleSellerSocialProducts(products, [
      { productId: products[0]!.id, derived: derivedFor('PENDING_REVIEW') },
    ]);
    assert.equal(eligible.length, 1);
    assert.deepEqual(eligible[0], {
      id: products[0]!.id,
      title: 'مانتو کتان',
      imageUrl: '/media/products/a.jpg',
      productStateLabel: 'فعال',
      blockingState: 'PENDING_REVIEW',
    });
  });

  it('keeps an eligible product unblocked when its last request is rejected or terminal', () => {
    const eligible = selectEligibleSellerSocialProducts([product()], [
      { productId: product().id, derived: derivedFor('REJECTED') },
    ]);
    assert.equal(eligible.length, 1);
    assert.equal(eligible[0]?.blockingState, null);
  });
});

describe('product-detail entry eligibility', () => {
  const base = {
    sellerStatus: 'ACTIVE' as const,
    sellerId: 'seller-a',
    productSellerId: 'seller-a',
    productStatus: 'PUBLISHED' as const,
    imageCount: 1,
  };

  it('shows only for an ACTIVE seller’s own PUBLISHED product with an image', () => {
    assert.equal(sellerProductSocialEntryVisible(base), true);
  });

  it('hides a suspended seller, a store-owned or foreign product, draft/archived/rejected and no image', () => {
    assert.equal(sellerProductSocialEntryVisible({ ...base, sellerStatus: 'SUSPENDED' }), false);
    assert.equal(sellerProductSocialEntryVisible({ ...base, sellerStatus: null }), false);
    assert.equal(sellerProductSocialEntryVisible({ ...base, productSellerId: null }), false);
    assert.equal(sellerProductSocialEntryVisible({ ...base, productSellerId: 'seller-b' }), false);
    assert.equal(sellerProductSocialEntryVisible({ ...base, productStatus: 'DRAFT' }), false);
    assert.equal(sellerProductSocialEntryVisible({ ...base, productStatus: 'ARCHIVED' }), false);
    assert.equal(sellerProductSocialEntryVisible({ ...base, imageCount: 0 }), false);
  });
});
