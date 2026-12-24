import type { ProductStatus, SellerStatus } from '@/db/schema';
import { isDraftApprovedForCurrentRevision } from '@/lib/social-draft';
import {
  isSocialJobDeliveryMode,
  socialJobStatusLabel,
  type SocialJobDeliveryMode,
  type SocialPublishJobStatus,
} from '@/lib/social-schedule';

/**
 * D-205 Phase 4 — the seller's Telegram social-publish request rules, PURE.
 *
 * One place states:
 *  - the closed request vocabulary — `PENDING`, `APPROVED`, `REJECTED` — and
 *    the decision semantics: PENDING → the decision's outcome; the SAME outcome
 *    again is idempotent (the first outcome/reason stands); the other outcome
 *    answers `not_pending`. Nothing moves out of a decided request.
 *  - the creation guards, as one total function of the facts the service reads
 *    (seller status, product owner, product status, image count, earlier
 *    derived states): an ACTIVE seller, a seller-owned PUBLISHED product with
 *    at least one image, and no earlier request still in progress (OD-P4-3:
 *    PENDING, or APPROVED whose derived state is PREPARING / READY /
 *    SCHEDULED — or PENDING_REVIEW) may open a new request. A REJECTED request
 *    or one whose publication reached a terminal state does not block.
 *  - the DERIVED seller-visible state. Nothing about publication is stored on
 *    the request: it is computed from the existing `social_drafts` and
 *    `social_publish_jobs` rows for the product's Telegram channel, and only
 *    jobs created at/after the request's approval belong to it. For the
 *    publication phase the label is the EXISTING merchant label
 *    (`socialJobStatusLabel`) — a mock receipt reads «ثبت آزمایشی», never
 *    «منتشر شد». The pre-publication states carry no label here: their Persian
 *    copy is OD-P4-1 (deferred to the UI step).
 *
 * Telegram only: `SELLER_SOCIAL_CHANNEL` is a single constant and the database
 * pins the column with a check, so no other channel can gain a seller path in
 * Phase 4.
 */

export const SELLER_SOCIAL_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type SellerSocialRequestStatus = (typeof SELLER_SOCIAL_REQUEST_STATUSES)[number];

export function isSellerSocialRequestStatus(value: unknown): value is SellerSocialRequestStatus {
  return (
    typeof value === 'string' &&
    (SELLER_SOCIAL_REQUEST_STATUSES as readonly string[]).includes(value)
  );
}

/** Phase 4 admits Telegram requests only; the channel is fixed server-side. */
export const SELLER_SOCIAL_CHANNEL = 'TELEGRAM' as const;

/* ------------------------------------------------------------- decisions */

export type SellerSocialDecision = 'approve' | 'reject';

/**
 * - `apply`       — the request is PENDING; the decision moves it;
 * - `already`     — it already holds THIS outcome; nothing is overwritten (the
 *                   first reviewer/reason stands);
 * - `not_pending` — it holds the OTHER outcome; the decision is refused.
 */
export type SellerSocialDecisionOutcome = 'apply' | 'already' | 'not_pending';

export function sellerSocialDecisionOutcome(
  status: SellerSocialRequestStatus,
  decision: SellerSocialDecision,
): SellerSocialDecisionOutcome {
  if (status === 'PENDING') {
    return 'apply';
  }
  const decided = decision === 'approve' ? 'APPROVED' : 'REJECTED';
  return status === decided ? 'already' : 'not_pending';
}

/* -------------------------------------------------- derived seller state */

export const SELLER_SOCIAL_STATES = [
  'PENDING_REVIEW',
  'REJECTED',
  'APPROVED',
  'PREPARING',
  'READY',
  'SCHEDULED',
  'PUBLISHED',
  'FAILED',
  'CANCELLED',
  'SKIPPED_OUT_OF_STOCK',
] as const;
export type SellerSocialState = (typeof SELLER_SOCIAL_STATES)[number];

/**
 * OD-P4-3 — the states that block a new request for the same seller, product
 * and channel: the request itself is waiting, or it was approved and the post
 * has not yet reached a terminal publication state.
 */
export const SELLER_SOCIAL_BLOCKING_STATES: readonly SellerSocialState[] = [
  'PENDING_REVIEW',
  'PREPARING',
  'READY',
  'SCHEDULED',
];

export function blocksSellerSocialRequest(state: SellerSocialState): boolean {
  return SELLER_SOCIAL_BLOCKING_STATES.includes(state);
}

/** The draft fields the derivation reads (the revision-bound approval rule). */
export interface SellerSocialDraftSnapshot {
  revision: number;
  approvedRevision: number | null;
  approvedAt: Date | string | null;
}

export interface SellerSocialJobSnapshot {
  status: SocialPublishJobStatus;
  deliveryMode?: SocialJobDeliveryMode | null;
  createdAt: Date;
}

export interface SellerSocialDerivationInput {
  request: { status: SellerSocialRequestStatus; reviewedAt: Date | null };
  /** The product + TELEGRAM draft, or null when none exists. */
  draft: SellerSocialDraftSnapshot | null;
  /** Every job of the product + channel; the newest at/after approval wins. */
  jobs: readonly SellerSocialJobSnapshot[];
}

export interface SellerSocialDerivedState {
  state: SellerSocialState;
  /** The job status behind a publication-phase state, else null. */
  jobStatus: SocialPublishJobStatus | null;
  /** The recorded delivery of a COMPLETED job: live, mock, or null (unknown). */
  deliveryMode: SocialJobDeliveryMode | null;
  /**
   * The EXISTING merchant label for the publication phase
   * (`socialJobStatusLabel`); null before any job exists (OD-P4-1 owns the
   * pre-publication copy).
   */
  label: string | null;
}

const PRE_PUBLICATION = (state: SellerSocialState): SellerSocialDerivedState => ({
  state,
  jobStatus: null,
  deliveryMode: null,
  label: null,
});

/** Maps one job (the newest after approval) onto the seller-visible state. */
export function sellerSocialStateForJob(
  status: SocialPublishJobStatus,
  rawDelivery: unknown,
): SellerSocialDerivedState {
  const deliveryMode = isSocialJobDeliveryMode(rawDelivery) ? rawDelivery : null;
  switch (status) {
    case 'PENDING':
    case 'RUNNING':
      return {
        state: 'SCHEDULED',
        jobStatus: status,
        deliveryMode: null,
        label: socialJobStatusLabel(status, null),
      };
    case 'COMPLETED':
      return {
        state: 'PUBLISHED',
        jobStatus: status,
        deliveryMode,
        label: socialJobStatusLabel(status, deliveryMode),
      };
    case 'FAILED':
    case 'DEAD_LETTER':
      return {
        state: 'FAILED',
        jobStatus: status,
        deliveryMode: null,
        label: socialJobStatusLabel(status, null),
      };
    case 'CANCELLED':
      return {
        state: 'CANCELLED',
        jobStatus: status,
        deliveryMode: null,
        label: socialJobStatusLabel(status, null),
      };
    case 'SKIPPED_OUT_OF_STOCK':
      return {
        state: 'SKIPPED_OUT_OF_STOCK',
        jobStatus: status,
        deliveryMode: null,
        label: socialJobStatusLabel(status, null),
      };
  }
}

/**
 * The seller-visible state of ONE request.
 *
 *  1. PENDING → PENDING_REVIEW; REJECTED → REJECTED;
 *  2. APPROVED → the newest job for the product + channel created at/after
 *     `reviewedAt` (an older job from an earlier cycle never speaks for this
 *     request) → SCHEDULED / PUBLISHED / FAILED / CANCELLED /
 *     SKIPPED_OUT_OF_STOCK;
 *  3. no such job → the product + TELEGRAM draft: absent → APPROVED (approved,
 *     nothing prepared yet); not approved for its current revision → PREPARING;
 *     approved for the current revision → READY.
 */
export function sellerSocialDerivedState(
  input: SellerSocialDerivationInput,
): SellerSocialDerivedState {
  if (input.request.status === 'PENDING') {
    return PRE_PUBLICATION('PENDING_REVIEW');
  }
  if (input.request.status === 'REJECTED') {
    return PRE_PUBLICATION('REJECTED');
  }

  const approvedMs = input.request.reviewedAt === null ? null : input.request.reviewedAt.getTime();
  let newest: SellerSocialJobSnapshot | undefined;
  if (approvedMs !== null) {
    for (const job of input.jobs) {
      if (job.createdAt.getTime() < approvedMs) {
        continue;
      }
      if (newest === undefined || job.createdAt.getTime() > newest.createdAt.getTime()) {
        newest = job;
      }
    }
  }
  if (newest !== undefined) {
    return sellerSocialStateForJob(newest.status, newest.deliveryMode ?? null);
  }
  if (input.draft === null) {
    return PRE_PUBLICATION('APPROVED');
  }
  if (isDraftApprovedForCurrentRevision(input.draft)) {
    return PRE_PUBLICATION('READY');
  }
  return PRE_PUBLICATION('PREPARING');
}

/* ------------------------------------------------------------- creation */

export type SellerSocialRequestRefusal =
  | 'SELLER_NOT_ACTIVE'
  | 'NOT_OWNED'
  | 'NOT_PUBLISHED'
  | 'NO_IMAGE'
  | 'ALREADY_IN_PROGRESS';

export interface SellerSocialEligibilityInput {
  /** The seller's live status (re-read on every guarded request). */
  sellerStatus: SellerStatus | null;
  /** The verified session's seller id — ownership is decided against it. */
  sellerId: string;
  /** The product's current owner (`products.seller_id`; null = store-owned). */
  productSellerId: string | null;
  productStatus: ProductStatus;
  imageCount: number;
  /** Derived states of the earlier requests for this seller + product + channel. */
  earlierStates: readonly SellerSocialState[];
}

/**
 * Why a seller may NOT open a new Telegram request for this product, or `null`.
 * The service reads the facts; THIS function is the one rule:
 *  - only an ACTIVE seller (a suspended seller is refused even if the session
 *    check were bypassed);
 *  - only the seller's OWN product (a store-owned `seller_id IS NULL` product
 *    or another seller's product is never requestable);
 *  - only a PUBLISHED product (DRAFT — including a pending or rejected CREATE
 *    — and ARCHIVED are refused);
 *  - the product must have at least one image (the draft creation requires it);
 *  - no earlier request for the same seller + product + channel may still be in
 *    progress (OD-P4-3: PENDING, or APPROVED and PREPARING/READY/SCHEDULED).
 */
export function sellerSocialRequestRefusal(
  input: SellerSocialEligibilityInput,
): SellerSocialRequestRefusal | null {
  if (input.sellerStatus !== 'ACTIVE') {
    return 'SELLER_NOT_ACTIVE';
  }
  if (input.productSellerId === null || input.productSellerId !== input.sellerId) {
    return 'NOT_OWNED';
  }
  if (input.productStatus !== 'PUBLISHED') {
    return 'NOT_PUBLISHED';
  }
  if (input.imageCount <= 0) {
    return 'NO_IMAGE';
  }
  if (input.earlierStates.some(blocksSellerSocialRequest)) {
    return 'ALREADY_IN_PROGRESS';
  }
  return null;
}
