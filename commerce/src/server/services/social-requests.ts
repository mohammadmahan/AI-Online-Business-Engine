import { randomUUID } from 'node:crypto';

import { validateRejectionReason } from '@/lib/seller-products';
import {
  SELLER_SOCIAL_CHANNEL,
  sellerSocialDecisionOutcome,
  sellerSocialDerivedState,
  sellerSocialRequestRefusal,
  type SellerSocialDerivedState,
  type SellerSocialRequestRefusal,
  type SellerSocialRequestStatus,
  type SellerSocialState,
} from '@/lib/seller-social';
import type { SocialDraftRecord } from '@/lib/social-draft';
import type { SocialPublishJobRecord } from '@/lib/social-schedule';
import { isUuid } from '@/lib/validation';

import type {
  CommerceRepository,
  SellerSocialRequestQueueItem,
  SellerSocialRequestRecord,
} from '../repository';
import {
  createSocialDraft,
  type SocialDraftFailureCode,
  type SocialDraftSeeder,
} from './social-drafts';

/**
 * D-205 Phase 4 — the seller's Telegram social-publish requests (server half).
 *
 * The request is the seller's ONLY social write. It is a review item for the
 * owner (reviewed in /admin/social); it never publishes, stages, schedules or
 * dispatches anything:
 *
 *  - `createSellerSocialRequest` — an ACTIVE seller asks for their OWN
 *    PUBLISHED product with at least one image; a PENDING request, or an
 *    APPROVED one still in progress (derived PREPARING / READY / SCHEDULED),
 *    blocks a second request for the same seller + product + channel (OD-P4-3).
 *    The channel is FIXED to TELEGRAM here — never taken from the caller.
 *  - `approveSellerSocialRequest` — the owner's admin username is the reviewer.
 *    It re-checks the same guards, then creates or reuses ONLY the existing
 *    TELEGRAM `social_drafts` row (`createSocialDraft`, the deterministic
 *    renderer seeds it) and marks the request APPROVED with reviewer/time
 *    (OD-P4-2). It creates NO `social_publish_jobs` row, stages nothing,
 *    approves nothing in the canonical ledger and schedules nothing — the
 *    existing /admin/social flow remains the only publisher. A failure to
 *    create/reuse the draft leaves the request PENDING.
 *  - `rejectSellerSocialRequest` — requires a 1–1000 character reason (the same
 *    validator the product approvals use); any existing draft is untouched and
 *    no job is written.
 *  - Repeated decisions are idempotent: the first decision — and for a
 *    rejection, the first reason — stands; deciding the other way answers
 *    NOT_PENDING.
 *
 * What the seller sees about publication is DERIVED (`@/lib/seller-social`)
 * from the existing draft/job rows; the request row stores no publication
 * state and no job is linked to it.
 */

export type SellerSocialFailureCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'ILLEGAL_STATE'
  | 'CONFLICT'
  | 'PREVIEW_UNAVAILABLE'
  | 'UNEXPECTED';

export interface SellerSocialFailure {
  ok: false;
  code: SellerSocialFailureCode;
  message: string;
}

function failure(code: SellerSocialFailureCode, message: string): SellerSocialFailure {
  return { ok: false, code, message };
}

export const SELLER_SOCIAL_READ_FAILED_MESSAGE =
  'خواندن درخواست‌های انتشار ممکن نشد؛ دوباره تلاش کنید.';
export const SELLER_SOCIAL_CREATE_FAILED_MESSAGE =
  'ثبت درخواست انتشار انجام نشد؛ دوباره تلاش کنید.';
export const SELLER_SOCIAL_DECISION_FAILED_MESSAGE =
  'بررسی درخواست انجام نشد؛ دوباره تلاش کنید.';

const MESSAGES = {
  INVALID_PRODUCT: 'شناسهٔ محصول معتبر نیست.',
  INVALID_REQUEST: 'شناسهٔ درخواست معتبر نیست.',
  PRODUCT_NOT_FOUND: 'محصول مورد نظر پیدا نشد.',
  REQUEST_NOT_FOUND: 'درخواست مورد نظر پیدا نشد.',
  SELLER_NOT_FOUND: 'فروشنده پیدا نشد.',
  SELLER_NOT_ACTIVE: 'حساب فروشنده فعال نیست.',
  NOT_PUBLISHED: 'فقط محصول منتشرشده را می‌توان برای انتشار در تلگرام درخواست کرد.',
  NO_IMAGE: 'این محصول تصویری ندارد؛ ابتدا تصویر اضافه کنید.',
  ALREADY_IN_PROGRESS:
    'برای این محصول درخواست انتشار تلگرام در جریان است؛ تا پایان آن درخواست تازه‌ای ثبت نمی‌شود.',
  NOT_PENDING: 'این درخواست دیگر در انتظار بررسی نیست.',
} as const;

function refusalMessages(refusal: SellerSocialRequestRefusal): {
  code: SellerSocialFailureCode;
  message: string;
} {
  switch (refusal) {
    case 'SELLER_NOT_ACTIVE':
      return { code: 'ILLEGAL_STATE', message: MESSAGES.SELLER_NOT_ACTIVE };
    case 'NOT_OWNED':
      // A store-owned or foreign product reads as absent — it must not reveal
      // that the product exists for someone else.
      return { code: 'NOT_FOUND', message: MESSAGES.PRODUCT_NOT_FOUND };
    case 'NOT_PUBLISHED':
      return { code: 'ILLEGAL_STATE', message: MESSAGES.NOT_PUBLISHED };
    case 'NO_IMAGE':
      return { code: 'VALIDATION_ERROR', message: MESSAGES.NO_IMAGE };
    case 'ALREADY_IN_PROGRESS':
      return { code: 'CONFLICT', message: MESSAGES.ALREADY_IN_PROGRESS };
  }
}

/* --------------------------------------------------------- derived reads */

interface DerivationContext {
  loaded: boolean;
  draft: SocialDraftRecord | null;
  jobs: SocialPublishJobRecord[];
}

function emptyDerivationContext(): DerivationContext {
  return { loaded: false, draft: null, jobs: [] };
}

/**
 * The seller-visible derived state of ONE request. Only the product's TELEGRAM
 * draft and TELEGRAM jobs are read, and the pure rule ignores jobs older than
 * the request's approval — an earlier cycle never speaks for this request.
 */
async function derivedStateFor(
  repository: CommerceRepository,
  request: SellerSocialRequestRecord,
  context: DerivationContext,
): Promise<SellerSocialDerivedState> {
  if (request.status !== 'APPROVED') {
    return sellerSocialDerivedState({
      request: { status: request.status, reviewedAt: request.reviewedAt },
      draft: null,
      jobs: [],
    });
  }
  if (!context.loaded) {
    context.draft = await repository.getSocialDraftByProductChannel(
      request.productId,
      SELLER_SOCIAL_CHANNEL,
    );
    const jobs = await repository.listSocialPublishJobs(request.productId, 50);
    context.jobs = jobs.filter((job) => job.channel === SELLER_SOCIAL_CHANNEL);
    context.loaded = true;
  }
  return sellerSocialDerivedState({
    request: { status: request.status, reviewedAt: request.reviewedAt },
    draft:
      context.draft === null
        ? null
        : {
            revision: context.draft.revision,
            approvedRevision: context.draft.approvedRevision,
            approvedAt: context.draft.approvedAt,
          },
    jobs: context.jobs.map((job) => ({
      status: job.status,
      deliveryMode: job.deliveryMode ?? null,
      createdAt: job.createdAt,
    })),
  });
}

export interface SellerSocialRequestView {
  id: string;
  productId: string;
  productTitle: string;
  productSlug: string;
  channel: 'TELEGRAM';
  status: SellerSocialRequestStatus;
  createdAt: Date;
  reviewedAt: Date | null;
  /** The owner's rejection reason; null unless REJECTED. */
  reason: string | null;
  derived: SellerSocialDerivedState;
}

export type SellerSocialListResult =
  | { ok: true; rows: SellerSocialRequestView[] }
  | SellerSocialFailure;

/**
 * The seller's OWN requests only — the repository carries `seller_id =
 * sellerId` in SQL. Each row is returned with its derived, read-only state.
 */
export async function listSellerSocialRequests(
  repository: CommerceRepository,
  sellerId: string,
): Promise<SellerSocialListResult> {
  try {
    const rows = await repository.listSellerSocialRequests(sellerId);
    const contexts = new Map<string, DerivationContext>();
    const views: SellerSocialRequestView[] = [];
    for (const row of rows) {
      const request = row.request;
      let context = contexts.get(request.productId);
      if (context === undefined) {
        context = emptyDerivationContext();
        contexts.set(request.productId, context);
      }
      views.push({
        id: request.id,
        productId: request.productId,
        productTitle: row.productTitle,
        productSlug: row.productSlug,
        channel: request.channel,
        status: request.status,
        createdAt: request.createdAt,
        reviewedAt: request.reviewedAt,
        reason: request.reason,
        derived: await derivedStateFor(repository, request, context),
      });
    }
    return { ok: true, rows: views };
  } catch {
    return failure('UNEXPECTED', SELLER_SOCIAL_READ_FAILED_MESSAGE);
  }
}

/** The owner's review queue: every PENDING request, oldest first (`/admin/social`). */
export type SellerSocialQueueResult =
  | { ok: true; items: SellerSocialRequestQueueItem[] }
  | SellerSocialFailure;

export async function listPendingSellerSocialRequests(
  repository: CommerceRepository,
): Promise<SellerSocialQueueResult> {
  try {
    return { ok: true, items: await repository.listPendingSellerSocialRequests() };
  } catch {
    return failure('UNEXPECTED', SELLER_SOCIAL_READ_FAILED_MESSAGE);
  }
}

/* ------------------------------------------------------------- creation */

export type SellerSocialCreateResult =
  | { ok: true; request: SellerSocialRequestRecord }
  | SellerSocialFailure;

/**
 * The seller requests a Telegram post for ONE of their own PUBLISHED products.
 *
 * Guards (all server-side, in this order):
 *  1. the payload carries a product id (the channel is fixed to TELEGRAM here);
 *  2. the seller row is a live ACTIVE seller;
 *  3. the product is the seller's OWN (`getSellerProductEditor` is scoped by
 *     `seller_id`, so another seller's product, a store-owned one and an
 *     unknown id all read as NOT_FOUND);
 *  4. the product is PUBLISHED (DRAFT — including a pending or rejected CREATE —
 *     and ARCHIVED are refused);
 *  5. the product has at least one image;
 *  6. no earlier request for this seller + product + TELEGRAM is in progress
 *     (PENDING, or APPROVED and PREPARING / READY / SCHEDULED — OD-P4-3).
 * The partial unique index backs guard 6 for the PENDING case: a lost race
 * writes nothing and answers CONFLICT.
 */
export async function createSellerSocialRequest(
  repository: CommerceRepository,
  sellerId: string,
  input: { productId?: unknown },
  now: Date = new Date(),
): Promise<SellerSocialCreateResult> {
  const productId = typeof input?.productId === 'string' ? input.productId.trim() : '';
  if (!isUuid(productId)) {
    return failure('VALIDATION_ERROR', MESSAGES.INVALID_PRODUCT);
  }

  let created: SellerSocialRequestRecord | null;
  try {
    const seller = await repository.getSellerSessionRecord(sellerId);
    if (seller === null || seller.role !== 'SELLER') {
      return failure('NOT_FOUND', MESSAGES.SELLER_NOT_FOUND);
    }
    const editor = await repository.getSellerProductEditor(sellerId, productId);
    if (editor === null) {
      return failure('NOT_FOUND', MESSAGES.PRODUCT_NOT_FOUND);
    }

    const existing = await repository.listSellerSocialRequests(sellerId);
    const context = emptyDerivationContext();
    const earlierStates: SellerSocialState[] = [];
    for (const row of existing) {
      const request = row.request;
      if (request.productId !== productId || request.channel !== SELLER_SOCIAL_CHANNEL) {
        continue;
      }
      earlierStates.push((await derivedStateFor(repository, request, context)).state);
    }

    const refusal = sellerSocialRequestRefusal({
      sellerStatus: seller.status,
      sellerId,
      productSellerId: editor.sellerId,
      productStatus: editor.status,
      imageCount: editor.images.length,
      earlierStates,
    });
    if (refusal !== null) {
      const mapped = refusalMessages(refusal);
      return failure(mapped.code, mapped.message);
    }

    created = await repository.createSellerSocialRequest({
      id: randomUUID(),
      sellerId,
      productId,
      channel: SELLER_SOCIAL_CHANNEL,
      createdAt: now,
    });
  } catch {
    return failure('UNEXPECTED', SELLER_SOCIAL_CREATE_FAILED_MESSAGE);
  }
  if (created === null) {
    // The partial unique index refused the insert: a PENDING request exists.
    return failure('CONFLICT', MESSAGES.ALREADY_IN_PROGRESS);
  }
  return { ok: true, request: created };
}

/* ------------------------------------------------------------ decisions */

function mapDraftFailure(code: SocialDraftFailureCode): SellerSocialFailureCode {
  switch (code) {
    case 'NOT_FOUND':
      return 'NOT_FOUND';
    case 'VALIDATION_ERROR':
      return 'VALIDATION_ERROR';
    case 'PREVIEW_UNAVAILABLE':
      return 'PREVIEW_UNAVAILABLE';
    case 'CONFLICT':
      return 'CONFLICT';
    default:
      return 'UNEXPECTED';
  }
}

export type SellerSocialApproveOutcome =
  | {
      ok: true;
      applied: boolean;
      already: boolean;
      requestId: string;
      /** The TELEGRAM draft that was created or reused (never a job). */
      draftId: string | null;
      /** True only when THIS call created the draft. */
      draftCreated: boolean;
    }
  | SellerSocialFailure;

/**
 * The owner approves a PENDING request: the existing TELEGRAM social draft is
 * created or reused, then the request is marked APPROVED with the reviewer and
 * the time. Nothing else is written: no `social_publish_jobs` row, no staging,
 * no ledger approval, no schedule, no dispatch (OD-P4-2).
 *
 * If the draft cannot be created or reused (e.g. the renderer is unavailable or
 * the product has no image), the refusal is returned and the request is left
 * PENDING. A retry on an already-APPROVED request is idempotent and changes
 * nothing; a REJECTED request answers NOT_PENDING.
 */
export async function approveSellerSocialRequest(
  repository: CommerceRepository,
  input: { requestId: unknown; reviewer: string; now?: Date; seeder?: SocialDraftSeeder },
): Promise<SellerSocialApproveOutcome> {
  const requestId = typeof input.requestId === 'string' ? input.requestId.trim() : '';
  if (!isUuid(requestId)) {
    return failure('NOT_FOUND', MESSAGES.REQUEST_NOT_FOUND);
  }

  try {
    const request = await repository.getSellerSocialRequest(requestId);
    if (request === null) {
      return failure('NOT_FOUND', MESSAGES.REQUEST_NOT_FOUND);
    }

    const outcome = sellerSocialDecisionOutcome(request.status, 'approve');
    if (outcome === 'already') {
      const draft = await repository.getSocialDraftByProductChannel(
        request.productId,
        SELLER_SOCIAL_CHANNEL,
      );
      return {
        ok: true,
        applied: false,
        already: true,
        requestId,
        draftId: draft?.id ?? null,
        draftCreated: false,
      };
    }
    if (outcome === 'not_pending') {
      return failure('ILLEGAL_STATE', MESSAGES.NOT_PENDING);
    }

    // Re-check the creation guards at approval time: the seller may have been
    // suspended or the product unpublished/removed since the request was filed.
    const seller = await repository.getSellerSessionRecord(request.sellerId);
    if (seller === null || seller.role !== 'SELLER') {
      return failure('NOT_FOUND', MESSAGES.SELLER_NOT_FOUND);
    }
    const editor = await repository.getSellerProductEditor(request.sellerId, request.productId);
    if (editor === null) {
      return failure('NOT_FOUND', MESSAGES.PRODUCT_NOT_FOUND);
    }
    const refusal = sellerSocialRequestRefusal({
      sellerStatus: seller.status,
      sellerId: request.sellerId,
      productSellerId: editor.sellerId,
      productStatus: editor.status,
      imageCount: editor.images.length,
      earlierStates: [],
    });
    if (refusal !== null) {
      const mapped = refusalMessages(refusal);
      return failure(mapped.code, mapped.message);
    }

    // Create or reuse ONLY the TELEGRAM draft. The existing draft row is
    // unique per (product, channel), so a draft created earlier is reused as-is.
    let draft = await repository.getSocialDraftByProductChannel(
      request.productId,
      SELLER_SOCIAL_CHANNEL,
    );
    let draftCreated = false;
    if (draft === null) {
      const seeded = await createSocialDraft(
        repository,
        { productId: request.productId, channel: SELLER_SOCIAL_CHANNEL },
        { actor: input.reviewer, seeder: input.seeder },
      );
      if (!seeded.ok) {
        if (seeded.code === 'CONFLICT') {
          // Another caller created the draft in between: reuse it.
          draft = await repository.getSocialDraftByProductChannel(
            request.productId,
            SELLER_SOCIAL_CHANNEL,
          );
        }
        if (draft === null) {
          return failure(mapDraftFailure(seeded.code), seeded.message);
        }
      } else {
        draft = seeded.draft;
        draftCreated = true;
      }
    }

    const decided = await repository.approveSellerSocialRequest(
      requestId,
      input.reviewer,
      input.now ?? new Date(),
    );
    if (!decided.ok) {
      return decided.reason === 'NOT_FOUND'
        ? failure('NOT_FOUND', MESSAGES.REQUEST_NOT_FOUND)
        : failure('ILLEGAL_STATE', MESSAGES.NOT_PENDING);
    }
    return {
      ok: true,
      applied: decided.applied,
      already: decided.already,
      requestId,
      draftId: draft.id,
      draftCreated,
    };
  } catch {
    return failure('UNEXPECTED', SELLER_SOCIAL_DECISION_FAILED_MESSAGE);
  }
}

export type SellerSocialRejectOutcome =
  | { ok: true; applied: boolean; already: boolean; requestId: string }
  | SellerSocialFailure;

/**
 * The owner rejects a PENDING request with a required 1–1000 character reason.
 * Any existing draft is untouched and no job is written. A retry on an
 * already-REJECTED request is idempotent — the FIRST reason stands; an APPROVED
 * request answers NOT_PENDING.
 */
export async function rejectSellerSocialRequest(
  repository: CommerceRepository,
  input: { requestId: unknown; reason: unknown; reviewer: string; now?: Date },
): Promise<SellerSocialRejectOutcome> {
  const requestId = typeof input.requestId === 'string' ? input.requestId.trim() : '';
  if (!isUuid(requestId)) {
    return failure('NOT_FOUND', MESSAGES.REQUEST_NOT_FOUND);
  }
  const validated = validateRejectionReason(input.reason);
  if (!validated.ok) {
    return failure('VALIDATION_ERROR', validated.message);
  }

  try {
    const request = await repository.getSellerSocialRequest(requestId);
    if (request === null) {
      return failure('NOT_FOUND', MESSAGES.REQUEST_NOT_FOUND);
    }
    const outcome = sellerSocialDecisionOutcome(request.status, 'reject');
    if (outcome === 'already') {
      return { ok: true, applied: false, already: true, requestId };
    }
    if (outcome === 'not_pending') {
      return failure('ILLEGAL_STATE', MESSAGES.NOT_PENDING);
    }
    const decided = await repository.rejectSellerSocialRequest(
      requestId,
      input.reviewer,
      validated.value,
      input.now ?? new Date(),
    );
    if (!decided.ok) {
      return decided.reason === 'NOT_FOUND'
        ? failure('NOT_FOUND', MESSAGES.REQUEST_NOT_FOUND)
        : failure('ILLEGAL_STATE', MESSAGES.NOT_PENDING);
    }
    return { ok: true, applied: decided.applied, already: decided.already, requestId };
  } catch {
    return failure('UNEXPECTED', SELLER_SOCIAL_DECISION_FAILED_MESSAGE);
  }
}
