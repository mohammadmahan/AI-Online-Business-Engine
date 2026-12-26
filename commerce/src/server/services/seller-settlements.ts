import {
  SELLER_SETTLEMENT_STATUS_LABELS,
  calculateSellerSettlementSnapshot,
  canTransitionSellerSettlement,
  isValidCommissionPercent,
  isValidSettlementPeriod,
  resolveEffectiveCommissionPercent,
  type SellerSettlementStatus,
} from '@/lib/seller-settlements';
import { validateRejectionReason } from '@/lib/seller-products';
import { isUuid } from '@/lib/validation';

import type {
  AdminSellerSettlementRow,
  CommerceRepository,
  SellerSettlementAdminFilter,
  SellerSettlementRecord,
  SellerShopOption,
} from '../repository';

/**
 * D-205 Phase 5 — seller settlement generation and seller-scoped reads
 * (server-side only; no UI in this step).
 *
 * One settlement row per seller + period, computed from the repository's
 * eligible-sales aggregate and stored as an immutable snapshot. Running the
 * same period twice is idempotent: the unique index makes the second insert a
 * no-op and the stored amounts/rate are returned unchanged. A seller with no
 * eligible lines is absent from the aggregate, so no row is created for them.
 *
 * Ownership: the seller-facing reads ALWAYS carry the seller id supplied by
 * the caller (from the verified seller session in later steps) and the
 * repository includes `seller_id = sellerId` in the query, so another seller's
 * settlement is absent (not just hidden in a page).
 */

export const SETTLEMENT_PERIOD_INVALID_MESSAGE = 'بازهٔ تسویه معتبر نیست.';
export const SETTLEMENT_RATE_INVALID_MESSAGE = 'درصد کمیسیون معتبر نیست.';
export const SETTLEMENT_GENERATION_FAILED_MESSAGE =
  'ساخت تسویه انجام نشد؛ دوباره تلاش کنید.';
export const SELLER_SETTLEMENTS_READ_FAILED_MESSAGE =
  'خواندن تسویه‌ها ممکن نشد؛ دوباره تلاش کنید.';

export interface GenerateSellerSettlementsInput {
  periodStart: Date;
  periodEnd: Date;
  /**
   * Optional explicit override for this run only. When omitted (the normal
   * admin generation path), EACH seller's effective rate is read at generation
   * time: the seller's individual override when set, otherwise the global
   * default (10%). The effective rate is stored on the snapshot either way.
   */
  commissionRatePercent?: number;
}

export type GenerateSellerSettlementsResult =
  | { ok: true; created: SellerSettlementRecord[]; existing: SellerSettlementRecord[] }
  | { ok: false; code: 'VALIDATION_ERROR' | 'UNEXPECTED'; message: string };

/**
 * Creates the missing settlement snapshots for one period.
 *
 * - validation (period bounds, integer rate 0..100) happens before any read;
 * - every seller with at least one eligible line gets one snapshot:
 *   gross = sum(own eligible line `quantity * unit_price`),
 *   commission = round-half-up(gross × rate / 100),
 *   payable = gross − commission;
 * - sellers with no eligible lines are skipped (no empty records);
 * - a repeated run returns `created: []` and the stored rows in `existing`,
 *   never a duplicate and never a rewrite of an existing snapshot.
 */
export async function generateSellerSettlementsForPeriod(
  repository: CommerceRepository,
  input: GenerateSellerSettlementsInput,
): Promise<GenerateSellerSettlementsResult> {
  const overrideRate = input.commissionRatePercent;
  if (!isValidSettlementPeriod(input.periodStart, input.periodEnd)) {
    return { ok: false, code: 'VALIDATION_ERROR', message: SETTLEMENT_PERIOD_INVALID_MESSAGE };
  }
  if (overrideRate !== undefined && !isValidCommissionPercent(overrideRate)) {
    return { ok: false, code: 'VALIDATION_ERROR', message: SETTLEMENT_RATE_INVALID_MESSAGE };
  }

  try {
    const summaries = await repository.listEligibleSellerSalesForSettlement(
      input.periodStart,
      input.periodEnd,
    );
    let effectiveRates: Map<string, number> | null = null;
    if (overrideRate === undefined && summaries.length > 0) {
      // Read every seller's individual override at generation time; a NULL
      // override resolves to the global default (10%).
      const settings = await repository.listSellerCommissionSettings();
      effectiveRates = new Map(
        settings.map((setting) => [
          setting.sellerId,
          resolveEffectiveCommissionPercent(setting.commissionPercent),
        ]),
      );
    }
    const created: SellerSettlementRecord[] = [];
    const existing: SellerSettlementRecord[] = [];
    for (const summary of summaries) {
      const commissionRatePercent =
        overrideRate ??
        effectiveRates?.get(summary.sellerId) ??
        resolveEffectiveCommissionPercent(null);
      const snapshot = calculateSellerSettlementSnapshot({
        grossAmount: summary.grossAmount,
        commissionRatePercent,
      });
      const result = await repository.createSellerSettlementIfAbsent({
        sellerId: summary.sellerId,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        grossAmount: snapshot.grossAmount,
        commissionRatePercent: snapshot.commissionRatePercent,
        commissionAmount: snapshot.commissionAmount,
        payableAmount: snapshot.payableAmount,
        currency: snapshot.currency,
      });
      if (result.created) {
        created.push(result.settlement);
      } else {
        existing.push(result.settlement);
      }
    }
    return { ok: true, created, existing };
  } catch {
    return { ok: false, code: 'UNEXPECTED', message: SETTLEMENT_GENERATION_FAILED_MESSAGE };
  }
}

export type SellerSettlementsRead =
  | { ok: true; settlements: SellerSettlementRecord[] }
  | { ok: false; message: string };

/** The seller's OWN settlement history (ownership enforced in the repository). */
export async function listSellerOwnSettlements(
  repository: CommerceRepository,
  sellerId: string,
): Promise<SellerSettlementsRead> {
  try {
    return { ok: true, settlements: await repository.listSellerSettlements(sellerId) };
  } catch {
    return { ok: false, message: SELLER_SETTLEMENTS_READ_FAILED_MESSAGE };
  }
}

export type SellerSettlementRead =
  | { ok: true; settlement: SellerSettlementRecord | null }
  | { ok: false; message: string };

/**
 * One settlement by id, scoped to the seller. A malformed id is a plain `null`
 * (the same contract as the seller-order detail), and another seller's id is
 * `null` because the repository's WHERE carries `seller_id = sellerId`.
 */
export async function readSellerOwnSettlement(
  repository: CommerceRepository,
  sellerId: string,
  settlementId: string,
): Promise<SellerSettlementRead> {
  if (!isUuid(settlementId)) {
    return { ok: true, settlement: null };
  }
  try {
    return { ok: true, settlement: await repository.getSellerSettlement(sellerId, settlementId) };
  } catch {
    return { ok: false, message: SELLER_SETTLEMENTS_READ_FAILED_MESSAGE };
  }
}


/* ------------------------------------------- D-205 Phase 5 Step 2 — admin */

export const ADMIN_SETTLEMENTS_READ_FAILED_MESSAGE =
  'خواندن فهرست تسویه‌ها ممکن نشد؛ دوباره تلاش کنید.';
export const SELLER_SETTLEMENT_NOT_FOUND_MESSAGE = 'تسویهٔ مورد نظر پیدا نشد.';
export const SELLER_SETTLEMENT_ACTOR_REQUIRED_MESSAGE = 'نام کاربری مدیر معتبر نیست.';
export const SELLER_SETTLEMENT_ACTION_FAILED_MESSAGE =
  'ثبت تغییر وضعیت تسویه انجام نشد؛ دوباره تلاش کنید.';
export const SELLER_SETTLEMENT_CONFLICT_MESSAGE =
  'وضعیت این تسویه هم‌زمان تغییر کرد؛ صفحه را دوباره بخوانید.';
export const SELLER_SETTLEMENT_ACTIVE_PAYOUT_REQUEST_MESSAGE =
  'برای این تسویه درخواست پرداخت فعالی وجود دارد؛ ابتدا آن را تکمیل یا رد کنید.';

export type AdminSellerSettlementsRead =
  | { ok: true; rows: AdminSellerSettlementRow[] }
  | { ok: false; message: string };

/** Owner-only ledger read (seller name + all settlement fields; status/seller filters). */
export async function listAdminSellerSettlements(
  repository: CommerceRepository,
  filter: SellerSettlementAdminFilter = {},
): Promise<AdminSellerSettlementsRead> {
  try {
    return { ok: true, rows: await repository.listSellerSettlementsForAdmin(filter) };
  } catch {
    return { ok: false, message: ADMIN_SETTLEMENTS_READ_FAILED_MESSAGE };
  }
}

export type SellerShopOptionsRead =
  | { ok: true; shops: SellerShopOption[] }
  | { ok: false; message: string };

export async function listSellerShopOptions(
  repository: CommerceRepository,
): Promise<SellerShopOptionsRead> {
  try {
    return { ok: true, shops: await repository.listSellerShops() };
  } catch {
    return { ok: false, message: ADMIN_SETTLEMENTS_READ_FAILED_MESSAGE };
  }
}

export type SellerSettlementAdminFailureCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'ILLEGAL_TRANSITION'
  | 'CONFLICT'
  | 'UNEXPECTED';

export interface SellerSettlementAdminFailure {
  ok: false;
  code: SellerSettlementAdminFailureCode;
  message: string;
}

export type SellerSettlementAdminResult =
  | { ok: true; settlement: SellerSettlementRecord }
  | SellerSettlementAdminFailure;

function failure(
  code: SellerSettlementAdminFailureCode,
  message: string,
): SellerSettlementAdminFailure {
  return { ok: false, code, message };
}

function illegalTransitionMessage(
  from: SellerSettlementStatus,
  to: SellerSettlementStatus,
): string {
  return `تغییر وضعیت تسویه از «${SELLER_SETTLEMENT_STATUS_LABELS[from]}» به «${SELLER_SETTLEMENT_STATUS_LABELS[to]}» مجاز نیست.`;
}

function actorFailure(actor: unknown): SellerSettlementAdminFailure | null {
  if (typeof actor !== 'string' || actor.trim() === '') {
    return failure('VALIDATION_ERROR', SELLER_SETTLEMENT_ACTOR_REQUIRED_MESSAGE);
  }
  return null;
}

async function loadSettlementForAdmin(
  repository: CommerceRepository,
  settlementId: string,
): Promise<{ ok: true; settlement: SellerSettlementRecord } | SellerSettlementAdminFailure> {
  if (!isUuid(settlementId)) {
    return failure('NOT_FOUND', SELLER_SETTLEMENT_NOT_FOUND_MESSAGE);
  }
  try {
    const settlement = await repository.getSellerSettlementById(settlementId);
    if (settlement === null) {
      return failure('NOT_FOUND', SELLER_SETTLEMENT_NOT_FOUND_MESSAGE);
    }
    return { ok: true, settlement };
  } catch {
    return failure('UNEXPECTED', SELLER_SETTLEMENT_ACTION_FAILED_MESSAGE);
  }
}

/**
 * PENDING → APPROVED: records reviewed_by/reviewed_at and leaves every
 * snapshot amount/rate untouched. Any other source status is refused.
 */
export async function approveSellerSettlement(
  repository: CommerceRepository,
  input: { settlementId: string; reviewedBy: string; now?: Date },
): Promise<SellerSettlementAdminResult> {
  const actorProblem = actorFailure(input?.reviewedBy);
  if (actorProblem !== null) {
    return actorProblem;
  }
  const loaded = await loadSettlementForAdmin(repository, input?.settlementId);
  if (!loaded.ok) {
    return loaded;
  }
  if (!canTransitionSellerSettlement(loaded.settlement.status, 'APPROVED')) {
    return failure(
      'ILLEGAL_TRANSITION',
      illegalTransitionMessage(loaded.settlement.status, 'APPROVED'),
    );
  }
  try {
    const updated = await repository.approveSellerSettlement(
      loaded.settlement.id,
      input.reviewedBy.trim(),
      input.now ?? new Date(),
    );
    return updated === null
      ? failure('CONFLICT', SELLER_SETTLEMENT_CONFLICT_MESSAGE)
      : { ok: true, settlement: updated };
  } catch {
    return failure('UNEXPECTED', SELLER_SETTLEMENT_ACTION_FAILED_MESSAGE);
  }
}

/**
 * PENDING → REJECTED: requires a non-empty reason within the same 1..1000
 * character bound the other admin rejections use (`validateRejectionReason`).
 * The reason is trimmed before it is stored.
 */
export async function rejectSellerSettlement(
  repository: CommerceRepository,
  input: { settlementId: string; reviewedBy: string; reason: unknown; now?: Date },
): Promise<SellerSettlementAdminResult> {
  const actorProblem = actorFailure(input?.reviewedBy);
  if (actorProblem !== null) {
    return actorProblem;
  }
  if (!isUuid(input?.settlementId)) {
    return failure('NOT_FOUND', SELLER_SETTLEMENT_NOT_FOUND_MESSAGE);
  }
  const validatedReason = validateRejectionReason(input?.reason);
  if (!validatedReason.ok) {
    return failure('VALIDATION_ERROR', validatedReason.message);
  }
  const loaded = await loadSettlementForAdmin(repository, input.settlementId);
  if (!loaded.ok) {
    return loaded;
  }
  if (!canTransitionSellerSettlement(loaded.settlement.status, 'REJECTED')) {
    return failure(
      'ILLEGAL_TRANSITION',
      illegalTransitionMessage(loaded.settlement.status, 'REJECTED'),
    );
  }
  try {
    const updated = await repository.rejectSellerSettlement(
      loaded.settlement.id,
      input.reviewedBy.trim(),
      input.now ?? new Date(),
      validatedReason.value,
    );
    return updated === null
      ? failure('CONFLICT', SELLER_SETTLEMENT_CONFLICT_MESSAGE)
      : { ok: true, settlement: updated };
  } catch {
    return failure('UNEXPECTED', SELLER_SETTLEMENT_ACTION_FAILED_MESSAGE);
  }
}

/**
 * APPROVED → PAID: records paid_by/paid_at only. This is a status/timestamp
 * record; no real payment, bank transfer, wallet or SMS is triggered.
 */
export async function markSellerSettlementPaid(
  repository: CommerceRepository,
  input: { settlementId: string; paidBy: string; now?: Date },
): Promise<SellerSettlementAdminResult> {
  const actorProblem = actorFailure(input?.paidBy);
  if (actorProblem !== null) {
    return actorProblem;
  }
  const loaded = await loadSettlementForAdmin(repository, input?.settlementId);
  if (!loaded.ok) {
    return loaded;
  }
  if (!canTransitionSellerSettlement(loaded.settlement.status, 'PAID')) {
    return failure(
      'ILLEGAL_TRANSITION',
      illegalTransitionMessage(loaded.settlement.status, 'PAID'),
    );
  }
  try {
    // Phase 6: while a payout request is active, PAID is reached only by
    // completing that request (request COMPLETED + settlement PAID atomically).
    const activePayoutRequest = await repository.getActiveSellerPayoutRequest(
      loaded.settlement.id,
    );
    if (activePayoutRequest !== null) {
      return failure('ILLEGAL_TRANSITION', SELLER_SETTLEMENT_ACTIVE_PAYOUT_REQUEST_MESSAGE);
    }
    const updated = await repository.markSellerSettlementPaid(
      loaded.settlement.id,
      input.paidBy.trim(),
      input.now ?? new Date(),
    );
    return updated === null
      ? failure('CONFLICT', SELLER_SETTLEMENT_CONFLICT_MESSAGE)
      : { ok: true, settlement: updated };
  } catch {
    return failure('UNEXPECTED', SELLER_SETTLEMENT_ACTION_FAILED_MESSAGE);
  }
}
