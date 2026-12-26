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
 * Global default commission (owner decision): 10% applies whenever a seller
 * has no individual override (`sellers.commission_percent IS NULL`).
 *
 * Per-seller overrides are set by the admin in `/admin/finance` and stored on
 * `sellers.commission_percent` (integer 0..100). Every settlement snapshot
 * stores the EFFECTIVE rate used when it was generated, so changing the
 * default or a seller override later never rewrites history.
 */
export const DEFAULT_SELLER_COMMISSION_PERCENT = 10;

/** Persian validation messages for the admin's seller commission override. */
export const SELLER_COMMISSION_RATE_REQUIRED_MESSAGE = 'نرخ کمیسیون را وارد کنید.';
export const SELLER_COMMISSION_RATE_INVALID_MESSAGE =
  'نرخ کمیسیون باید عدد صحیح بین ۰ تا ۱۰۰ باشد.';

function normalizeCommissionDigits(value: string): string {
  return value
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

/**
 * The effective commission rate for a seller at generation time: their
 * individual `commission_percent` when set (not NULL), otherwise the global
 * default (10%). No other rule is applied here.
 */
export function resolveEffectiveCommissionPercent(
  sellerCommissionPercent: number | null | undefined,
): number {
  return sellerCommissionPercent === null || sellerCommissionPercent === undefined
    ? DEFAULT_SELLER_COMMISSION_PERCENT
    : sellerCommissionPercent;
}

export type SellerCommissionRateValidation =
  | { ok: true; value: number }
  | { ok: false; message: string };

/**
 * Server-side validation for the admin's per-seller override input.
 * Accepts a whole number 0..100 (number or numeric string, Persian/Arabic
 * digits accepted and outer whitespace trimmed) and refuses everything else:
 * empty, non-numeric, fractional, negative or above 100.
 */
export function validateSellerCommissionRateInput(
  raw: unknown,
): SellerCommissionRateValidation {
  let value: number;
  if (typeof raw === 'number') {
    value = raw;
  } else if (typeof raw === 'string') {
    const normalized = normalizeCommissionDigits(raw).trim();
    if (normalized === '') {
      return { ok: false, message: SELLER_COMMISSION_RATE_REQUIRED_MESSAGE };
    }
    if (!/^-?\d+$/.test(normalized)) {
      return { ok: false, message: SELLER_COMMISSION_RATE_INVALID_MESSAGE };
    }
    value = Number(normalized);
  } else if (raw === null || raw === undefined) {
    return { ok: false, message: SELLER_COMMISSION_RATE_REQUIRED_MESSAGE };
  } else {
    return { ok: false, message: SELLER_COMMISSION_RATE_INVALID_MESSAGE };
  }
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    return { ok: false, message: SELLER_COMMISSION_RATE_INVALID_MESSAGE };
  }
  return { ok: true, value };
}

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
