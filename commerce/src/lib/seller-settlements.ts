import type { OrderStatus } from '@/db/schema';
import { REVENUE_STATUSES } from '@/lib/order-rules';

/**
 * D-205 Phase 5 — seller finance & settlement rules, as a PURE module.
 *
 * Money is integer Toman (D-010) and every calculation is integer arithmetic
 * (BigInt internally so even a large amount cannot lose a Toman to floating
 * point). The settlement snapshot is immutable: the commission rate used is
 * stored on each record, so changing the default later never rewrites history.
 *
 * ELIGIBILITY (audited against the existing schema on 2026-12-25):
 *  - only order lines explicitly owned by a seller (`order_items.seller_id IS
 *    NOT NULL`); store-owned lines (`NULL`) are never settled to a seller;
 *  - only orders whose status is `REVENUE_STATUSES` — `PAID`, `PROCESSING`,
 *    `SHIPPED`, `DELIVERED` — i.e. a real paid sale that has not been
 *    cancelled (`CANCELLED`), returned (`RETURNED`) or refunded (`REFUNDED`);
 *    `PENDING` has no money yet and is excluded;
 *  - the period is half-open `[periodStart, periodEnd)` on `orders.created_at`
 *    (the only sale timestamp every order carries; the seller dashboard uses
 *    the same timestamp for "today").
 *  - the seller-facing `order_items.seller_status` (`NEW` / `PREPARING` /
 *    `SHIPPED`) is a fulfilment hint and does NOT gate settlement: an order
 *    already PAID/SHIPPED/DELIVERED is a completed sale even if the seller
 *    has not advanced the line's display status.
 *
 * COMMISSION:
 *  - `commission = round(gross × rate / 100)` with round-half-up
 *    (`floor((gross * rate + 50) / 100)` in integer arithmetic);
 *  - `payable = gross − commission`;
 *  - a seller with no eligible lines gets no settlement row at all.
 */

/**
 * Temporary fixed commission for every seller (owner decision, 2026-12-25).
 *
 * The only place the rate is configured in Phase 5 (no per-seller or
 * per-category settings are built in this step). Historical settlements keep
 * the rate they were created with, so changing this constant never rewrites a
 * stored snapshot.
 */
// TODO(OD-P5-1): confirm the permanent commission rate and rounding rules with the owner.
export const DEFAULT_SELLER_COMMISSION_PERCENT = 10;

/** Integer Toman (D-010) — stored on every snapshot so a currency change is auditable. */
export const SELLER_SETTLEMENT_CURRENCY = 'IRT' as const;
export type SellerSettlementCurrency = typeof SELLER_SETTLEMENT_CURRENCY;

/** The closed settlement lifecycle for Phase 5 (admin actions arrive in a later step). */
export const SELLER_SETTLEMENT_STATUSES = ['PENDING', 'APPROVED', 'PAID', 'REJECTED'] as const;
export type SellerSettlementStatus = (typeof SELLER_SETTLEMENT_STATUSES)[number];

/** Persian status labels for the admin finance page (closed vocabulary). */
export const SELLER_SETTLEMENT_STATUS_LABELS: Record<SellerSettlementStatus, string> = {
  PENDING: 'در انتظار بررسی',
  APPROVED: 'تأییدشده',
  PAID: 'پرداخت‌شده',
  REJECTED: 'ردشده',
};

/**
 * D-205 Phase 5 Step 2 — the ONLY settlement status transitions the admin may
 * perform: PENDING → APPROVED | REJECTED, and APPROVED → PAID. PAID and
 * REJECTED are terminal; every other move is refused server-side.
 */
export const SELLER_SETTLEMENT_TRANSITIONS: Record<
  SellerSettlementStatus,
  readonly SellerSettlementStatus[]
> = {
  PENDING: ['APPROVED', 'REJECTED'],
  APPROVED: ['PAID'],
  PAID: [],
  REJECTED: [],
};

export function nextSellerSettlementStatuses(
  status: SellerSettlementStatus,
): readonly SellerSettlementStatus[] {
  return SELLER_SETTLEMENT_TRANSITIONS[status] ?? [];
}

export function canTransitionSellerSettlement(
  from: SellerSettlementStatus,
  to: SellerSettlementStatus,
): boolean {
  return nextSellerSettlementStatuses(from).includes(to);
}

/**
 * The order statuses that form a completed/shippable sale. Reuses the shop's
 * existing revenue rule (the same set the dashboard reports as revenue and the
 * seller dashboard calls today's sales) instead of inventing a second one.
 */
export const SETTLEMENT_ELIGIBLE_ORDER_STATUSES: readonly OrderStatus[] = REVENUE_STATUSES;

export function isSellerSettlementStatus(value: unknown): value is SellerSettlementStatus {
  return (
    typeof value === 'string' &&
    (SELLER_SETTLEMENT_STATUSES as readonly string[]).includes(value)
  );
}

export function isEligibleSettlementOrderStatus(status: OrderStatus): boolean {
  return SETTLEMENT_ELIGIBLE_ORDER_STATUSES.includes(status);
}

/** Whole-percent commission rate within the schema's 0..100 bound. */
export function isValidCommissionPercent(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 100
  );
}

/** A valid half-open period: both real dates and `start < end`. */
export function isValidSettlementPeriod(periodStart: unknown, periodEnd: unknown): boolean {
  return (
    periodStart instanceof Date &&
    periodEnd instanceof Date &&
    Number.isFinite(periodStart.getTime()) &&
    Number.isFinite(periodEnd.getTime()) &&
    periodStart.getTime() < periodEnd.getTime()
  );
}

/**
 * Commission on a gross amount, in integer Toman.
 *
 * `round(gross × rate / 100)` is implemented with BigInt and round-half-up:
 * `(gross * rate + 50) / 100` using integer division (non-negative inputs).
 * Ties round up (5 Toman at 10% → 1 Toman; 4 Toman → 0 Toman).
 */
export function calculateSellerCommission(
  grossAmount: number,
  commissionRatePercent: number,
): number {
  if (!Number.isSafeInteger(grossAmount) || grossAmount < 0) {
    throw new RangeError('grossAmount must be a non-negative safe integer (integer Toman)');
  }
  if (!isValidCommissionPercent(commissionRatePercent)) {
    throw new RangeError('commissionRatePercent must be an integer between 0 and 100');
  }
  const commission = (BigInt(grossAmount) * BigInt(commissionRatePercent) + 50n) / 100n;
  const result = Number(commission);
  if (!Number.isSafeInteger(result)) {
    throw new RangeError('commission exceeds the safe integer range');
  }
  return result;
}

export interface SellerSettlementSnapshot {
  grossAmount: number;
  commissionRatePercent: number;
  commissionAmount: number;
  payableAmount: number;
  currency: SellerSettlementCurrency;
}

/**
 * The immutable snapshot amounts for one seller + one period. The caller
 * stores ALL of these fields, so a later commission-rate change never touches
 * an existing settlement.
 */
export function calculateSellerSettlementSnapshot(input: {
  grossAmount: number;
  commissionRatePercent?: number;
}): SellerSettlementSnapshot {
  const commissionRatePercent =
    input.commissionRatePercent ?? DEFAULT_SELLER_COMMISSION_PERCENT;
  const grossAmount = input.grossAmount;
  const commissionAmount = calculateSellerCommission(grossAmount, commissionRatePercent);
  return {
    grossAmount,
    commissionRatePercent,
    commissionAmount,
    payableAmount: grossAmount - commissionAmount,
    currency: SELLER_SETTLEMENT_CURRENCY,
  };
}
