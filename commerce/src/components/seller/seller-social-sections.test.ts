import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import {
  SellerSocialEligibleProducts,
  SellerSocialRequestsList,
  SellerSocialView,
  type SellerSocialRequestRow,
} from '@/components/seller/seller-social-sections';
import {
  SELLER_SOCIAL_BLOCKED_LABEL,
  SELLER_SOCIAL_PAGE_TITLE,
  SELLER_SOCIAL_REJECTION_REASON_HEADING,
  SELLER_SOCIAL_STATE_LABELS,
  SELLER_SOCIAL_SUBMIT_LABEL,
  type SellerSocialEligibleProduct,
} from '@/lib/seller-social-ui';
import {
  sellerSocialDerivedState,
  sellerSocialStateForJob,
  type SellerSocialDerivedState,
  type SellerSocialState,
} from '@/lib/seller-social';
import { SOCIAL_JOB_DELIVERY_LABELS } from '@/lib/social-schedule';

/**
 * D-205 Phase 4 (Step 3) — the /seller/social markup, rendered headlessly.
 *
 * Asserts the exact OD-P4-1 labels, the disabled duplicate/in-progress submit
 * state, the rejection reason heading, the mock delivery honesty label, the
 * Telegram-only channel, the read-only request list (no controls) and the
 * absence of any seller publish/schedule/dispatch/cancel control.
 */

const AT = new Date('2026-12-23T10:00:00.000Z');

function derivedFor(state: SellerSocialState): SellerSocialDerivedState {
  switch (state) {
    case 'PENDING_REVIEW':
      return sellerSocialDerivedState({
        request: { status: 'PENDING', reviewedAt: null },
        draft: null,
        jobs: [],
      });
    case 'REJECTED':
      return sellerSocialDerivedState({
        request: { status: 'REJECTED', reviewedAt: AT },
        draft: null,
        jobs: [],
      });
    case 'APPROVED':
      return sellerSocialDerivedState({
        request: { status: 'APPROVED', reviewedAt: AT },
        draft: null,
        jobs: [],
      });
    case 'PREPARING':
      return sellerSocialDerivedState({
        request: { status: 'APPROVED', reviewedAt: AT },
        draft: { revision: 1, approvedRevision: null, approvedAt: null },
        jobs: [],
      });
    case 'READY':
      return sellerSocialDerivedState({
        request: { status: 'APPROVED', reviewedAt: AT },
        draft: { revision: 1, approvedRevision: 1, approvedAt: AT },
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

function product(overrides: Partial<SellerSocialEligibleProduct> = {}): SellerSocialEligibleProduct {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'مانتو کتان',
    imageUrl: '/media/products/a.jpg',
    productStateLabel: 'فعال',
    blockingState: null,
    ...overrides,
  };
}

function requestRow(overrides: Partial<SellerSocialRequestRow> = {}): SellerSocialRequestRow {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    productId: '11111111-1111-4111-8111-111111111111',
    productTitle: 'مانتو کتان',
    channel: 'TELEGRAM',
    status: 'PENDING',
    createdAt: AT,
    reviewedAt: null,
    reason: null,
    derived: derivedFor('PENDING_REVIEW'),
    ...overrides,
  };
}

describe('eligible products section', () => {
  it('offers one enabled submit control per eligible product', () => {
    const html = renderToStaticMarkup(
      SellerSocialEligibleProducts({ products: [product()], loadError: null }),
    );
    assert.equal(html.includes(SELLER_SOCIAL_SUBMIT_LABEL), true);
    assert.match(html, /data-seller-social-submit="11111111-1111-4111-8111-111111111111"/);
    assert.equal(/<button\b[^>]*\sdisabled=""/.test(html), false);
    assert.match(html, /min-h-12/);
    assert.match(html, /seller-target/);
    assert.equal(html.includes('اینستاگرام'), false);
  });

  it('shows the blocked label and a disabled control while a request is pending or in progress', () => {
    for (const state of ['PENDING_REVIEW', 'PREPARING', 'READY', 'SCHEDULED'] as const) {
      const html = renderToStaticMarkup(
        SellerSocialEligibleProducts({
          products: [product({ blockingState: state })],
          loadError: null,
        }),
      );
      assert.equal(html.includes(SELLER_SOCIAL_BLOCKED_LABEL), true, state);
      assert.equal(html.includes(SELLER_SOCIAL_SUBMIT_LABEL), false, state);
      assert.match(html, /disabled=""/, state);
      assert.match(html, /data-seller-social-submit-blocked="11111111-1111-4111-8111-111111111111"/);
      assert.match(html, /min-h-12/, state);
      assert.match(html, /seller-target/, state);
    }
  });

  it('enables submit again when the previous request is rejected or terminal', () => {
    for (const state of ['REJECTED', 'PUBLISHED', 'FAILED', 'CANCELLED', 'SKIPPED_OUT_OF_STOCK'] as const) {
      const html = renderToStaticMarkup(
        SellerSocialEligibleProducts({
          products: [product({ blockingState: null })],
          loadError: null,
        }),
      );
      assert.match(html, /data-seller-social-submit=/, state);
      assert.equal(/<button\b[^>]*\sdisabled=""/.test(html), false, state);
    }
  });

  it('shows the empty and error states', () => {
    const empty = renderToStaticMarkup(
      SellerSocialEligibleProducts({ products: [], loadError: null }),
    );
    assert.equal(empty.includes('محصول منتشرشدهٔ دارای تصویر'), true);
    const failed = renderToStaticMarkup(
      SellerSocialEligibleProducts({ products: [], loadError: 'خواندن ممکن نشد' }),
    );
    assert.equal(failed.includes('خواندن ممکن نشد'), true);
  });
});

describe('my requests section', () => {
  it('shows product, Telegram channel, submission time and the pending state', () => {
    const html = renderToStaticMarkup(
      SellerSocialRequestsList({ requests: [requestRow()], loadError: null }),
    );
    assert.equal(html.includes('مانتو کتان'), true);
    assert.equal(html.includes('تلگرام'), true);
    assert.match(html, /data-seller-social-channel="TELEGRAM"/);
    assert.match(html, /data-seller-social-state="PENDING_REVIEW"/);
    assert.equal(html.includes(SELLER_SOCIAL_STATE_LABELS.PENDING_REVIEW), true);
    assert.match(html, /<time /);
    assert.equal(html.includes('اینستاگرام'), false);
  });

  it('shows the stored rejection reason under the approved heading', () => {
    const html = renderToStaticMarkup(
      SellerSocialRequestsList({
        requests: [
          requestRow({
            status: 'REJECTED',
            derived: derivedFor('REJECTED'),
            reason: 'تصویر محصول مناسب نیست',
          }),
        ],
        loadError: null,
      }),
    );
    assert.equal(html.includes(SELLER_SOCIAL_REJECTION_REASON_HEADING), true);
    assert.equal(html.includes('تصویر محصول مناسب نیست'), true);
    assert.equal(html.includes(SELLER_SOCIAL_STATE_LABELS.REJECTED), true);
  });

  it('does not show a reason for a non-rejected request', () => {
    const html = renderToStaticMarkup(
      SellerSocialRequestsList({
        requests: [
          requestRow({
            derived: derivedFor('PUBLISHED'),
            reason: 'قدیمی',
          }),
        ],
        loadError: null,
      }),
    );
    assert.equal(html.includes(SELLER_SOCIAL_REJECTION_REASON_HEADING), false);
    assert.equal(html.includes('قدیمی'), false);
  });

  it('shows each approved state label (APPROVED / PREPARING / READY / SCHEDULED / FAILED / CANCELLED / SKIPPED)', () => {
    for (const state of [
      'APPROVED',
      'PREPARING',
      'READY',
      'SCHEDULED',
      'FAILED',
      'CANCELLED',
      'SKIPPED_OUT_OF_STOCK',
    ] as const) {
      const html = renderToStaticMarkup(
        SellerSocialRequestsList({
          requests: [requestRow({ derived: derivedFor(state) })],
          loadError: null,
        }),
      );
      assert.equal(html.includes(SELLER_SOCIAL_STATE_LABELS[state]), true, state);
      assert.match(html, new RegExp(`data-seller-social-state="${state}"`), state);
    }
  });

  it('labels a mock-completed job ثبت آزمایشی and never منتشر شد', () => {
    const html = renderToStaticMarkup(
      SellerSocialRequestsList({
        requests: [requestRow({ status: 'APPROVED', derived: derivedFor('PUBLISHED') })],
        loadError: null,
      }),
    );
    assert.equal(html.includes(SOCIAL_JOB_DELIVERY_LABELS.mock), true);
    assert.equal(html.includes('ثبت آزمایشی'), true);
    assert.equal(html.includes('منتشر شد'), false);
    assert.match(html, /data-seller-social-state="PUBLISHED"/);
  });

  it('shows منتشر شد only for a live delivery', () => {
    const live = sellerSocialStateForJob('COMPLETED', 'live');
    const html = renderToStaticMarkup(
      SellerSocialRequestsList({
        requests: [requestRow({ status: 'APPROVED', derived: live })],
        loadError: null,
      }),
    );
    assert.equal(html.includes('منتشر شد'), true);
    assert.equal(html.includes('ثبت آزمایشی'), false);
  });

  it('is read-only: no button, form, select, input or link inside the request list', () => {
    const html = renderToStaticMarkup(
      SellerSocialRequestsList({
        requests: [
          requestRow(),
          requestRow({
            id: '33333333-3333-4333-8333-333333333333',
            status: 'REJECTED',
            derived: derivedFor('REJECTED'),
            reason: 'دلیل تست',
          }),
        ],
        loadError: null,
      }),
    );
    for (const tag of ['<button', '<form', '<select', '<input', '<textarea', '<a ']) {
      assert.equal(html.includes(tag), false, tag);
    }
    for (const control of ['لغو درخواست', 'انتشار فوری', 'زمان‌بندی انتشار', 'ارسال']) {
      assert.equal(html.includes(control), false, control);
    }
  });

  it('shows the empty and error states', () => {
    const empty = renderToStaticMarkup(
      SellerSocialRequestsList({ requests: [], loadError: null }),
    );
    assert.equal(empty.includes('هنوز درخواستی ثبت نکرده‌اید'), true);
    const failed = renderToStaticMarkup(
      SellerSocialRequestsList({ requests: [], loadError: 'خطای مطالعه' }),
    );
    assert.equal(failed.includes('خطای مطالعه'), true);
  });
});

describe('whole /seller/social view', () => {
  it('renders the page title, both sections, Telegram only, and only submit controls', () => {
    const html = renderToStaticMarkup(
      SellerSocialView({
        products: [product(), product({ id: 'p2', title: 'شومیز', blockingState: 'PREPARING' })],
        productLoadError: null,
        requests: [
          requestRow(),
          requestRow({
            id: '44444444-4444-4444-8444-444444444444',
            productTitle: 'شومیز',
            status: 'REJECTED',
            derived: derivedFor('REJECTED'),
            reason: 'تصویر مناسب نیست',
          }),
        ],
        requestLoadError: null,
      }),
    );
    assert.equal(html.includes(SELLER_SOCIAL_PAGE_TITLE), true);
    assert.equal(html.includes('اینستاگرام'), false);
    assert.equal(html.includes('انتخاب کانال'), false);

    // Only submit controls exist: one enabled and one blocked; no publish,
    // schedule, dispatch or cancel control anywhere.
    const buttons = [...html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((match) =>
      match[1]!.replace(/<[^>]+>/g, '').trim(),
    );
    assert.deepEqual(buttons, [SELLER_SOCIAL_SUBMIT_LABEL, SELLER_SOCIAL_BLOCKED_LABEL]);
    assert.equal(html.includes('<select'), false);
    for (const forbidden of [
      'زمان‌بندی انتشار',
      'انتشار فوری',
      'ارسال به تلگرام',
      'لغو درخواست',
      'تأیید درخواست',
      'ارسال محصول',
    ]) {
      assert.equal(html.includes(forbidden), false, forbidden);
    }
  });
});
