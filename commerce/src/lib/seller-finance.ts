import {
  SELLER_SETTLEMENT_STATUSES,
  type SellerSettlementStatus,
} from './seller-settlements';

/**
 * D-205 Phase 5 Step 3 — the seller finance page's pure summary arithmetic.
 *
 * The caller passes ONLY the logged-in seller's own settlements (the page hands
 * it the verified session's rows from `listSellerOwnSettlements`). Totals are
 * simple sums of the listed rows — so the summary can never disagree with the
 * cards below it — and every amount stays integer Toman (D-010).
 */

export interface SellerFinanceSettlementLike {
  status: SellerSettlementStatus;
  grossAmount: number;
  commissionAmount: number;
  payableAmount: number;
}

export interface SellerFinanceStatusSummary {
  count: number;
  payableAmount: number;
}

export interface SellerFinanceSummary {
  count: number;
  totalGross: number;
  totalCommission: number;
  totalPayable: number;
  byStatus: Record<SellerSettlementStatus, SellerFinanceStatusSummary>;
}

function emptyByStatus(): Record<SellerSettlementStatus, SellerFinanceStatusSummary> {
  return Object.fromEntries(
    SELLER_SETTLEMENT_STATUSES.map((status) => [status, { count: 0, payableAmount: 0 }]),
  ) as Record<SellerSettlementStatus, SellerFinanceStatusSummary>;
}

/**
 * Totals and per-status payable split for one seller's settlements.
 *
 * `byStatus` carries ALL four closed-vocabulary statuses (including REJECTED)
 * so the status split always adds up to `totalPayable` and to the listed rows,
 * with zero-count buckets present even when a status has no rows.
 */
export function summariseSellerFinances(
  settlements: readonly SellerFinanceSettlementLike[],
): SellerFinanceSummary {
  const byStatus = emptyByStatus();
  let totalGross = 0;
  let totalCommission = 0;
  let totalPayable = 0;

  for (const settlement of settlements) {
    totalGross += settlement.grossAmount;
    totalCommission += settlement.commissionAmount;
    totalPayable += settlement.payableAmount;
    const bucket = byStatus[settlement.status];
    bucket.count += 1;
    bucket.payableAmount += settlement.payableAmount;
  }

  return {
    count: settlements.length,
    totalGross,
    totalCommission,
    totalPayable,
    byStatus,
  };
}
