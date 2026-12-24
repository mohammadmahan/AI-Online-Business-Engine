import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sellerSocialRequestStatus } from '@/db/schema';
import {
  SELLER_SOCIAL_BLOCKING_STATES,
  SELLER_SOCIAL_CHANNEL,
  SELLER_SOCIAL_REQUEST_STATUSES,
  SELLER_SOCIAL_STATES,
  blocksSellerSocialRequest,
  isSellerSocialRequestStatus,
  sellerSocialDecisionOutcome,
  sellerSocialDerivedState,
  sellerSocialRequestRefusal,
  sellerSocialStateForJob,
  type SellerSocialEligibilityInput,
  type SellerSocialState,
} from '@/lib/seller-social';
import {
  SOCIAL_JOB_DELIVERY_LABELS,
  SOCIAL_PUBLISH_JOB_STATUS_LABELS,
} from '@/lib/social-schedule';

/**
 * D-205 Phase 4 — the pure rules of the seller's Telegram publish request:
 * vocabulary mirror, decision semantics, the creation guards and the DERIVED
 * seller-visible state (no publication state is stored on the request).
 */

const DRAFT_APPROVED = { revision: 2, approvedRevision: 2, approvedAt: new Date('2026-12-23T10:00:00Z') };
const DRAFT_NOT_APPROVED = { revision: 3, approvedRevision: 2, approvedAt: new Date('2026-12-23T10:00:00Z') };
const DRAFT_NEVER_APPROVED = { revision: 1, approvedRevision: null, approvedAt: null };

const AT = new Date('2026-12-23T10:00:00Z');
const BEFORE = new Date('2026-12-23T09:00:00Z');
const AFTER = new Date('2026-12-23T11:00:00Z');

describe('seller social request vocabulary mirror', () => {
  it('matches the database enum exactly', () => {
    assert.deepEqual(
      [...SELLER_SOCIAL_REQUEST_STATUSES].sort(),
      [...sellerSocialRequestStatus.enumValues].sort(),
    );
  });

  it('refuses anything outside the closed vocabulary', () => {
    for (const status of SELLER_SOCIAL_REQUEST_STATUSES) {
      assert.equal(isSellerSocialRequestStatus(status), true);
    }
    assert.equal(isSellerSocialRequestStatus('PENDING_REVIEW'), false);
    assert.equal(isSellerSocialRequestStatus('approved'), false);
    assert.equal(isSellerSocialRequestStatus(null), false);
  });

  it('fixes the channel to Telegram in Phase 4', () => {
    assert.equal(SELLER_SOCIAL_CHANNEL, 'TELEGRAM');
  });
});

describe('seller social request decision semantics', () => {
  it('applies only from PENDING, is idempotent for the SAME outcome, refuses the other', () => {
    assert.equal(sellerSocialDecisionOutcome('PENDING', 'approve'), 'apply');
    assert.equal(sellerSocialDecisionOutcome('PENDING', 'reject'), 'apply');
    // Same outcome again: nothing is overwritten (the first decision/reason stands).
    assert.equal(sellerSocialDecisionOutcome('APPROVED', 'approve'), 'already');
    assert.equal(sellerSocialDecisionOutcome('REJECTED', 'reject'), 'already');
    // The opposite outcome: NOT_PENDING.
    assert.equal(sellerSocialDecisionOutcome('APPROVED', 'reject'), 'not_pending');
    assert.equal(sellerSocialDecisionOutcome('REJECTED', 'approve'), 'not_pending');
  });
});

describe('seller social request creation guards', () => {
  const base: SellerSocialEligibilityInput = {
    sellerStatus: 'ACTIVE',
    sellerId: 'seller-a',
    productSellerId: 'seller-a',
    productStatus: 'PUBLISHED',
    imageCount: 1,
    earlierStates: [],
  };

  it('accepts an ACTIVE seller, own PUBLISHED product with an image, nothing in progress', () => {
    assert.equal(sellerSocialRequestRefusal(base), null);
  });

  it('refuses a missing, pending or suspended seller', () => {
    assert.equal(sellerSocialRequestRefusal({ ...base, sellerStatus: null }), 'SELLER_NOT_ACTIVE');
    assert.equal(sellerSocialRequestRefusal({ ...base, sellerStatus: 'PENDING' }), 'SELLER_NOT_ACTIVE');
    assert.equal(sellerSocialRequestRefusal({ ...base, sellerStatus: 'SUSPENDED' }), 'SELLER_NOT_ACTIVE');
  });

  it('refuses a store-owned or another seller’s product', () => {
    assert.equal(sellerSocialRequestRefusal({ ...base, productSellerId: null }), 'NOT_OWNED');
    assert.equal(sellerSocialRequestRefusal({ ...base, productSellerId: 'seller-b' }), 'NOT_OWNED');
  });

  it('refuses DRAFT and ARCHIVED products (pending/rejected CREATE included)', () => {
    assert.equal(sellerSocialRequestRefusal({ ...base, productStatus: 'DRAFT' }), 'NOT_PUBLISHED');
    assert.equal(sellerSocialRequestRefusal({ ...base, productStatus: 'ARCHIVED' }), 'NOT_PUBLISHED');
  });

  it('refuses a product with no image', () => {
    assert.equal(sellerSocialRequestRefusal({ ...base, imageCount: 0 }), 'NO_IMAGE');
  });

  it('blocks exactly the in-progress states (OD-P4-3) and allows the rest', () => {
    assert.deepEqual([...SELLER_SOCIAL_BLOCKING_STATES].sort(), [
      'PENDING_REVIEW',
      'PREPARING',
      'READY',
      'SCHEDULED',
    ]);
    for (const state of SELLER_SOCIAL_STATES) {
      const expected =
        state === 'PENDING_REVIEW' ||
        state === 'PREPARING' ||
        state === 'READY' ||
        state === 'SCHEDULED';
      assert.equal(blocksSellerSocialRequest(state), expected, state);
      assert.equal(
        sellerSocialRequestRefusal({ ...base, earlierStates: [state] }),
        expected ? 'ALREADY_IN_PROGRESS' : null,
        state,
      );
    }
  });

  it('keeps the seller-activeness check first, then ownership, status and image', () => {
    assert.equal(
      sellerSocialRequestRefusal({
        sellerStatus: 'SUSPENDED',
        sellerId: 'seller-a',
        productSellerId: null,
        productStatus: 'DRAFT',
        imageCount: 0,
        earlierStates: ['PENDING_REVIEW'],
      }),
      'SELLER_NOT_ACTIVE',
    );
    assert.equal(
      sellerSocialRequestRefusal({
        ...base,
        productStatus: 'DRAFT',
        imageCount: 0,
        earlierStates: ['READY'],
      }),
      'NOT_PUBLISHED',
    );
  });
});

describe('seller-visible derived state (nothing stored on the request)', () => {
  it('maps a pending or rejected request directly', () => {
    assert.equal(
      sellerSocialDerivedState({
        request: { status: 'PENDING', reviewedAt: null },
        draft: null,
        jobs: [],
      }).state,
      'PENDING_REVIEW',
    );
    assert.equal(
      sellerSocialDerivedState({
        request: { status: 'REJECTED', reviewedAt: AT },
        draft: DRAFT_APPROVED,
        jobs: [],
      }).state,
      'REJECTED',
    );
  });

  it('derives pre-publication states from the TELEGRAM draft only', () => {
    const approved = { status: 'APPROVED' as const, reviewedAt: AT };
    assert.equal(
      sellerSocialDerivedState({ request: approved, draft: null, jobs: [] }).state,
      'APPROVED',
    );
    assert.equal(
      sellerSocialDerivedState({ request: approved, draft: DRAFT_NEVER_APPROVED, jobs: [] }).state,
      'PREPARING',
    );
    assert.equal(
      sellerSocialDerivedState({ request: approved, draft: DRAFT_NOT_APPROVED, jobs: [] }).state,
      'PREPARING',
    );
    assert.equal(
      sellerSocialDerivedState({ request: approved, draft: DRAFT_APPROVED, jobs: [] }).state,
      'READY',
    );
    // Pre-publication states carry no label here (OD-P4-1 owns that copy).
    assert.equal(
      sellerSocialDerivedState({ request: approved, draft: DRAFT_APPROVED, jobs: [] }).label,
      null,
    );
  });

  it('maps every job status onto the derived vocabulary (scheduled / terminal)', () => {
    const approved = { status: 'APPROVED' as const, reviewedAt: AT };
    const withJob = (
      status: Parameters<typeof sellerSocialStateForJob>[0],
      deliveryMode: unknown = null,
    ) =>
      sellerSocialDerivedState({
        request: approved,
        draft: DRAFT_APPROVED,
        jobs: [{ status, deliveryMode: deliveryMode as never, createdAt: AFTER }],
      });

    assert.equal(withJob('PENDING').state, 'SCHEDULED');
    assert.equal(withJob('RUNNING').state, 'SCHEDULED');
    assert.equal(withJob('PENDING').label, SOCIAL_PUBLISH_JOB_STATUS_LABELS.PENDING);
    assert.equal(withJob('RUNNING').label, SOCIAL_PUBLISH_JOB_STATUS_LABELS.RUNNING);
    assert.equal(withJob('FAILED').state, 'FAILED');
    assert.equal(withJob('FAILED').label, SOCIAL_PUBLISH_JOB_STATUS_LABELS.FAILED);
    assert.equal(withJob('DEAD_LETTER').state, 'FAILED');
    assert.equal(withJob('DEAD_LETTER').label, SOCIAL_PUBLISH_JOB_STATUS_LABELS.DEAD_LETTER);
    assert.equal(withJob('CANCELLED').state, 'CANCELLED');
    assert.equal(withJob('CANCELLED').label, SOCIAL_PUBLISH_JOB_STATUS_LABELS.CANCELLED);
    assert.equal(withJob('SKIPPED_OUT_OF_STOCK').state, 'SKIPPED_OUT_OF_STOCK');
    assert.equal(
      withJob('SKIPPED_OUT_OF_STOCK').label,
      SOCIAL_PUBLISH_JOB_STATUS_LABELS.SKIPPED_OUT_OF_STOCK,
    );
  });

  it('reuses the EXISTING delivery labels for a completed job: mock never reads as published', () => {
    const approved = { status: 'APPROVED' as const, reviewedAt: AT };
    const completed = (deliveryMode: unknown) =>
      sellerSocialDerivedState({
        request: approved,
        draft: DRAFT_APPROVED,
        jobs: [{ status: 'COMPLETED', deliveryMode: deliveryMode as never, createdAt: AFTER }],
      });

    const live = completed('live');
    assert.equal(live.state, 'PUBLISHED');
    assert.equal(live.deliveryMode, 'live');
    assert.equal(live.label, SOCIAL_JOB_DELIVERY_LABELS.live);
    assert.equal(live.label, 'منتشر شد');

    const mock = completed('mock');
    assert.equal(mock.state, 'PUBLISHED');
    assert.equal(mock.deliveryMode, 'mock');
    assert.equal(mock.label, SOCIAL_JOB_DELIVERY_LABELS.mock);
    assert.equal(mock.label, 'ثبت آزمایشی');

    const unknown = completed(null);
    assert.equal(unknown.state, 'PUBLISHED');
    assert.equal(unknown.deliveryMode, null);
    assert.equal(unknown.label, 'ثبت‌شده (نامشخص)');
  });

  it('ignores jobs created before the approval and lets the newest after-approval job win', () => {
    const approved = { status: 'APPROVED' as const, reviewedAt: AT };
    // An OLD completed job from an earlier cycle must not speak for this request.
    assert.equal(
      sellerSocialDerivedState({
        request: approved,
        draft: DRAFT_APPROVED,
        jobs: [{ status: 'COMPLETED', deliveryMode: 'live', createdAt: BEFORE }],
      }).state,
      'READY',
    );
    // Newest after approval wins.
    const derived = sellerSocialDerivedState({
      request: approved,
      draft: DRAFT_APPROVED,
      jobs: [
        { status: 'COMPLETED', deliveryMode: 'mock', createdAt: new Date(AT.getTime() + 1000) },
        { status: 'CANCELLED', createdAt: new Date(AT.getTime() + 2000) },
        { status: 'COMPLETED', deliveryMode: 'mock', createdAt: new Date(AT.getTime() + 500) },
      ],
    });
    assert.equal(derived.state, 'CANCELLED');
    // A request with no approval time cannot attribute a job: falls back to draft.
    assert.equal(
      sellerSocialDerivedState({
        request: { status: 'APPROVED', reviewedAt: null },
        draft: null,
        jobs: [{ status: 'COMPLETED', deliveryMode: 'live', createdAt: AFTER }],
      }).state,
      'APPROVED',
    );
  });

  it('keeps the blocking-state set derived from that vocabulary', () => {
    const blocking: SellerSocialState[] = ['PENDING_REVIEW', 'PREPARING', 'READY', 'SCHEDULED'];
    for (const state of SELLER_SOCIAL_STATES) {
      assert.equal(blocksSellerSocialRequest(state), blocking.includes(state), state);
    }
  });
});
