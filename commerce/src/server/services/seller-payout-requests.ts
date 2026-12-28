import {
  SELLER_PAYOUT_REQUEST_STATUS_LABELS,
  latestPayoutRequestBySettlement,
  validateIranianIban,
  validateSellerPayoutNote,
  type SellerPayoutRequestStatus,
} from '@/lib/seller-payout-requests';
import { validateRejectionReason } from '@/lib/seller-products';
import { isUuid } from '@/lib/validation';

import type {
  AdminSellerPayoutRequestRow,
  CommerceRepository,
  SellerPayoutRequestRecord,
  SellerSettlementRecord,
} from '../repository';

/**
 * D-205 Phase 6 Step 1 — seller payout requests (server half).
 *
 *  - A seller opens a REQUESTED payout for ONE of their OWN settlements, and
 *    only while that settlement is APPROVED. The seller id comes from the
 *    verified session; the repository scopes the settlement read by it. The
 *    settlement row itself is untouched (it stays APPROVED).
 *  - One active (REQUESTED) request per settlement: the partial unique index is
 *    the storage boundary and the service reports a CONFLICT. A REJECTED
 *    request frees the slot for a fresh request; COMPLETED is final.
 *  - Admin complete: ONE transaction moves request REQUESTED → COMPLETED
 *    (completed_by/at) and settlement APPROVED → PAID (paid_by/at). If either
 *    row is missing or in a wrong state, nothing is written.
 *  - Admin reject: REQUESTED → REJECTED with the shared 1..1000 rejection
 *    reason (trimmed); the settlement stays APPROVED and can be requested
 *    again. No money moves anywhere — these are record-only transitions.
 */

export type SellerPayoutFailureCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'ILLEGAL_TRANSITION'
  | 'CONFLICT'
  | 'UNEXPECTED';

export interface SellerPayoutFailure {
  ok: false;
  code: SellerPayoutFailureCode;
  message: string;
  field?: string;
}

export type CreateSellerPayoutRequestResult =
  | { ok: true; request: SellerPayoutRequestRecord }
  | SellerPayoutFailure;

export type SellerPayoutRequestActionResult =
  | { ok: true; request: SellerPayoutRequestRecord }
  | SellerPayoutFailure;

export type CompleteSellerPayoutRequestResult =
  | { ok: true; request: SellerPayoutRequestRecord; settlement: SellerSettlementRecord }
  | SellerPayoutFailure;

export const PAYOUT_REQUESTS_READ_FAILED_MESSAGE =
  'خواندن درخواست‌های پرداخت ممکن نشد؛ دوباره تلاش کنید.';
export const PAYOUT_REQUEST_CREATE_FAILED_MESSAGE =
  'ثبت درخواست پرداخت انجام نشد؛ دوباره تلاش کنید.';
export const PAYOUT_REQUEST_ACTION_FAILED_MESSAGE =
  'بررسی درخواست پرداخت انجام نشد؛ دوباره تلاش کنید.';
export const PAYOUT_SETTLEMENT_NOT_FOUND_MESSAGE = 'تسویهٔ مورد نظر پیدا نشد.';
export const PAYOUT_REQUEST_NOT_FOUND_MESSAGE = 'درخواست پرداخت مورد نظر پیدا نشد.';
export const PAYOUT_ACTOR_REQUIRED_MESSAGE = 'نام کاربری مدیر معتبر نیست.';
export const PAYOUT_ACTIVE_REQUEST_EXISTS_MESSAGE =
  'برای این تسویه درخواست پرداخت فعالی وجود دارد؛ تا بررسی آن درخواست تازه‌ای ثبت نمی‌شود.';
export const PAYOUT_SETTLEMENT_NOT_APPROVED_MESSAGE =
  'فقط برای تسویهٔ تأییدشده می‌توان درخواست پرداخت ثبت کرد.';
export const PAYOUT_COMPLETE_SETTLEMENT_NOT_APPROVED_MESSAGE =
  'تسویه در وضعیت تأییدشده نیست؛ تکمیل درخواست پرداخت ممکن نیست.';
export const PAYOUT_REJECT_SETTLEMENT_NOT_APPROVED_MESSAGE =
  'تسویه در وضعیت تأییدشده نیست؛ رد درخواست پرداخت ممکن نیست.';
export const PAYOUT_REQUEST_CONFLICT_MESSAGE =
  'وضعیت درخواست پرداخت هم‌زمان تغییر کرد؛ صفحه را دوباره بخوانید.';

function failure(
  code: SellerPayoutFailureCode,
  message: string,
  field?: string,
): SellerPayoutFailure {
  return field === undefined ? { ok: false, code, message } : { ok: false, code, message, field };
}

function illegalRequestTransitionMessage(
  from: SellerPayoutRequestStatus,
  to: SellerPayoutRequestStatus,
): string {
  return `تغییر وضعیت درخواست پرداخت از «${SELLER_PAYOUT_REQUEST_STATUS_LABELS[from]}» به «${SELLER_PAYOUT_REQUEST_STATUS_LABELS[to]}» مجاز نیست.`;
}

function actorFailure(actor: unknown): SellerPayoutFailure | null {
  if (typeof actor !== 'string' || actor.trim() === '') {
    return failure('VALIDATION_ERROR', PAYOUT_ACTOR_REQUIRED_MESSAGE);
  }
  return null;
}

/* ------------------------------------------------------------ seller create */

export interface CreateSellerPayoutRequestInput {
  sellerId: string;
  settlementId: unknown;
  iban: unknown;
  note?: unknown;
}

/**
 * Seller opens a payout request for one OWN APPROVED settlement.
 *
 * The seller id is supplied by the verified session (never the browser); the
 * settlement is read through `getSellerSettlement(sellerId, settlementId)` so
 * another seller's settlement is indistinguishable from an absent one.
 */
export async function createSellerPayoutRequest(
  repository: CommerceRepository,
  input: CreateSellerPayoutRequestInput,
): Promise<CreateSellerPayoutRequestResult> {
  const sellerId = typeof input?.sellerId === 'string' ? input.sellerId.trim() : '';
  const settlementId = typeof input?.settlementId === 'string' ? input.settlementId.trim() : '';
  if (!isUuid(sellerId) || !isUuid(settlementId)) {
    return failure('NOT_FOUND', PAYOUT_SETTLEMENT_NOT_FOUND_MESSAGE);
  }

  const iban = validateIranianIban(input?.iban);
  if (!iban.ok) {
    return failure('VALIDATION_ERROR', iban.message, 'iban');
  }
  const note = validateSellerPayoutNote(input?.note);
  if (!note.ok) {
    return failure('VALIDATION_ERROR', note.message, 'note');
  }

  let settlement: SellerSettlementRecord | null;
  try {
    settlement = await repository.getSellerSettlement(sellerId, settlementId);
  } catch {
    return failure('UNEXPECTED', PAYOUT_REQUEST_CREATE_FAILED_MESSAGE);
  }
  if (settlement === null) {
    return failure('NOT_FOUND', PAYOUT_SETTLEMENT_NOT_FOUND_MESSAGE);
  }
  if (settlement.status !== 'APPROVED') {
    return failure('ILLEGAL_TRANSITION', PAYOUT_SETTLEMENT_NOT_APPROVED_MESSAGE);
  }

  try {
    const active = await repository.getActiveSellerPayoutRequest(settlement.id);
    if (active !== null) {
      return failure('CONFLICT', PAYOUT_ACTIVE_REQUEST_EXISTS_MESSAGE);
    }
    const created = await repository.createSellerPayoutRequest({
      settlementId: settlement.id,
      sellerId: settlement.sellerId,
      iban: iban.value,
      note: note.value,
    });
    if (created === null) {
      return failure('CONFLICT', PAYOUT_ACTIVE_REQUEST_EXISTS_MESSAGE);
    }
    return { ok: true, request: created };
  } catch {
    return failure('UNEXPECTED', PAYOUT_REQUEST_CREATE_FAILED_MESSAGE);
  }
}

/* -------------------------------------------------------------- seller read */

export type SellerPayoutRequestsRead =
  | { ok: true; requests: SellerPayoutRequestRecord[] }
  | { ok: false; message: string };

/** The seller's OWN payout requests (ownership enforced in the repository). */
export async function listSellerOwnPayoutRequests(
  repository: CommerceRepository,
  sellerId: string,
): Promise<SellerPayoutRequestsRead> {
  try {
    return { ok: true, requests: await repository.listSellerPayoutRequests(sellerId) };
  } catch {
    return { ok: false, message: PAYOUT_REQUESTS_READ_FAILED_MESSAGE };
  }
}

export type AdminSellerPayoutRequestsRead =
  | { ok: true; rows: AdminSellerPayoutRequestRow[] }
  | { ok: false; message: string };

/**
 * Owner-only payout-request read; optional settlement ids scope it to the
 * settlements currently shown on `/admin/finance` (an empty list reads no rows).
 */
export async function listAdminSellerPayoutRequests(
  repository: CommerceRepository,
  settlementIds?: string[],
): Promise<AdminSellerPayoutRequestsRead> {
  let ids: string[] | undefined;
  if (settlementIds !== undefined) {
    ids = settlementIds.filter((id) => isUuid(id));
    if (ids.length === 0) {
      return { ok: true, rows: [] };
    }
  }
  try {
    return { ok: true, rows: await repository.listAdminSellerPayoutRequests(ids) };
  } catch {
    return { ok: false, message: PAYOUT_REQUESTS_READ_FAILED_MESSAGE };
  }
}

/**
 * Pending (REQUESTED) payout requests for the `/admin/approvals` queue.
 *
 * Reuses the admin list read — whose rows carry the masked IBAN only — and
 * narrows to REQUESTED so COMPLETED / REJECTED requests never count as pending.
 */
export async function listPendingAdminSellerPayoutRequests(
  repository: CommerceRepository,
): Promise<AdminSellerPayoutRequestsRead> {
  try {
    const rows = await repository.listAdminSellerPayoutRequests();
    return { ok: true, rows: rows.filter((row) => row.status === 'REQUESTED') };
  } catch {
    return { ok: false, message: PAYOUT_REQUESTS_READ_FAILED_MESSAGE };
  }
}

/* ------------------------------------------------------ admin action view */

export type AdminSellerPayoutRequestDetailRead =
  | { ok: true; request: SellerPayoutRequestRecord }
  | SellerPayoutFailure;

/**
 * Owner-only on-demand read for the admin completion action view.
 *
 * The list payload deliberately carries only the masked IBAN; the full value is
 * fetched only when the owner opens «بررسی و اقدام» for a REQUESTED request.
 * Anything else (absent, malformed or already decided) is reported as NOT_FOUND
 * so the full IBAN cannot be pulled for terminal requests.
 */
export async function getSellerPayoutRequestForAdminActionView(
  repository: CommerceRepository,
  input: { requestId: unknown },
): Promise<AdminSellerPayoutRequestDetailRead> {
  const requestId = typeof input?.requestId === 'string' ? input.requestId.trim() : '';
  if (!isUuid(requestId)) {
    return failure('NOT_FOUND', PAYOUT_REQUEST_NOT_FOUND_MESSAGE);
  }
  let request: SellerPayoutRequestRecord | null;
  try {
    request = await repository.getSellerPayoutRequestById(requestId);
  } catch {
    return failure('UNEXPECTED', PAYOUT_REQUEST_ACTION_FAILED_MESSAGE);
  }
  if (request === null || request.status !== 'REQUESTED') {
    return failure('NOT_FOUND', PAYOUT_REQUEST_NOT_FOUND_MESSAGE);
  }
  return { ok: true, request };
}

/* ----------------------------------------------------------- admin complete */

export interface CompleteSellerPayoutRequestInput {
  requestId: unknown;
  completedBy: unknown;
  now?: Date;
}

/**
 * REQUESTED request + APPROVED settlement → COMPLETED request + PAID settlement
 * in ONE transaction (repository). If either side is in a wrong state the
 * pre-check refuses without a write, and the transaction itself re-checks both
 * rows under row locks so a concurrent change rolls the whole pair back.
 */
export async function completeSellerPayoutRequest(
  repository: CommerceRepository,
  input: CompleteSellerPayoutRequestInput,
): Promise<CompleteSellerPayoutRequestResult> {
  const actorProblem = actorFailure(input?.completedBy);
  if (actorProblem !== null) {
    return actorProblem;
  }
  const requestId = typeof input?.requestId === 'string' ? input.requestId.trim() : '';
  if (!isUuid(requestId)) {
    return failure('NOT_FOUND', PAYOUT_REQUEST_NOT_FOUND_MESSAGE);
  }
  const completedBy = (input.completedBy as string).trim();

  let request: SellerPayoutRequestRecord | null;
  try {
    request = await repository.getSellerPayoutRequestById(requestId);
  } catch {
    return failure('UNEXPECTED', PAYOUT_REQUEST_ACTION_FAILED_MESSAGE);
  }
  if (request === null) {
    return failure('NOT_FOUND', PAYOUT_REQUEST_NOT_FOUND_MESSAGE);
  }
  if (request.status !== 'REQUESTED') {
    return failure(
      'ILLEGAL_TRANSITION',
      illegalRequestTransitionMessage(request.status, 'COMPLETED'),
    );
  }

  let settlement: SellerSettlementRecord | null;
  try {
    settlement = await repository.getSellerSettlementById(request.settlementId);
  } catch {
    return failure('UNEXPECTED', PAYOUT_REQUEST_ACTION_FAILED_MESSAGE);
  }
  if (settlement === null) {
    return failure('NOT_FOUND', PAYOUT_SETTLEMENT_NOT_FOUND_MESSAGE);
  }
  if (settlement.status !== 'APPROVED') {
    return failure('ILLEGAL_TRANSITION', PAYOUT_COMPLETE_SETTLEMENT_NOT_APPROVED_MESSAGE);
  }

  try {
    const completed = await repository.completeSellerPayoutRequest(
      request.id,
      completedBy,
      input.now ?? new Date(),
    );
    if (completed === null) {
      return failure('CONFLICT', PAYOUT_REQUEST_CONFLICT_MESSAGE);
    }
    return {
      ok: true,
      request: completed.request,
      settlement: completed.settlement,
    };
  } catch {
    return failure('UNEXPECTED', PAYOUT_REQUEST_ACTION_FAILED_MESSAGE);
  }
}

/* ------------------------------------------------------------- admin reject */

export interface RejectSellerPayoutRequestInput {
  requestId: unknown;
  reviewedBy: unknown;
  reason: unknown;
  now?: Date;
}

/**
 * REQUESTED request → REJECTED with the shared 1..1000 rejection reason
 * (trimmed). The settlement must still be APPROVED and is left untouched, so
 * the seller can submit a new request afterwards.
 */
export async function rejectSellerPayoutRequest(
  repository: CommerceRepository,
  input: RejectSellerPayoutRequestInput,
): Promise<SellerPayoutRequestActionResult> {
  const actorProblem = actorFailure(input?.reviewedBy);
  if (actorProblem !== null) {
    return actorProblem;
  }
  const requestId = typeof input?.requestId === 'string' ? input.requestId.trim() : '';
  if (!isUuid(requestId)) {
    return failure('NOT_FOUND', PAYOUT_REQUEST_NOT_FOUND_MESSAGE);
  }
  const validatedReason = validateRejectionReason(input?.reason);
  if (!validatedReason.ok) {
    return failure('VALIDATION_ERROR', validatedReason.message, 'reason');
  }
  const reviewedBy = (input.reviewedBy as string).trim();

  let request: SellerPayoutRequestRecord | null;
  try {
    request = await repository.getSellerPayoutRequestById(requestId);
  } catch {
    return failure('UNEXPECTED', PAYOUT_REQUEST_ACTION_FAILED_MESSAGE);
  }
  if (request === null) {
    return failure('NOT_FOUND', PAYOUT_REQUEST_NOT_FOUND_MESSAGE);
  }
  if (request.status !== 'REQUESTED') {
    return failure(
      'ILLEGAL_TRANSITION',
      illegalRequestTransitionMessage(request.status, 'REJECTED'),
    );
  }

  let settlement: SellerSettlementRecord | null;
  try {
    settlement = await repository.getSellerSettlementById(request.settlementId);
  } catch {
    return failure('UNEXPECTED', PAYOUT_REQUEST_ACTION_FAILED_MESSAGE);
  }
  if (settlement === null) {
    return failure('NOT_FOUND', PAYOUT_SETTLEMENT_NOT_FOUND_MESSAGE);
  }
  if (settlement.status !== 'APPROVED') {
    return failure('ILLEGAL_TRANSITION', PAYOUT_REJECT_SETTLEMENT_NOT_APPROVED_MESSAGE);
  }

  try {
    const updated = await repository.rejectSellerPayoutRequest(
      request.id,
      reviewedBy,
      input.now ?? new Date(),
      validatedReason.value,
    );
    if (updated === null) {
      return failure('CONFLICT', PAYOUT_REQUEST_CONFLICT_MESSAGE);
    }
    return { ok: true, request: updated };
  } catch {
    return failure('UNEXPECTED', PAYOUT_REQUEST_ACTION_FAILED_MESSAGE);
  }
}

/* -------------------------------------------------------------- view helper */

/** Latest request per settlement for the seller cards (service-side helper). */
export function groupLatestPayoutRequests(
  requests: readonly SellerPayoutRequestRecord[],
): Map<string, SellerPayoutRequestRecord> {
  return latestPayoutRequestBySettlement(requests);
}

