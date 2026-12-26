import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { summariseSellerFinances } from '@/lib/seller-finance';
import {
  SELLER_SETTLEMENT_STATUSES,
  type SellerSettlementStatus,
} from '@/lib/seller-settlements';

/**
 * D-205 Phase 5 Step 3 — the seller finance summary math (pure).
 *
 * The summary is computed ONLY from the rows the caller passes (the page passes
 * the verified session's own settlements), every total is the plain sum of
 * those rows, and the status split always accounts for the full payable total.
 */

function row(
  status: SellerSettlementStatus,
  grossAmount: number,
  commissionAmount: number,
): { status: SellerSettlementStatus; grossAmount: number; commissionAmount: number; payableAmount: number } {
  return {
    status,
    grossAmount,
    commissionAmount,
    payableAmount: grossAmount - commissionAmount,
  };
}

describe('D-205 Phase 5 Step 3 — seller finance summary', () => {
  it('returns zero totals and every status bucket for an empty history', () => {
    const summary = summariseSellerFinances([]);
    assert.equal(summary.count, 0);
    assert.equal(summary.totalGross, 0);
    assert.equal(summary.totalCommission, 0);
    assert.equal(summary.totalPayable, 0);
    assert.deepEqual(Object.keys(summary.byStatus).sort(), [...SELLER_SETTLEMENT_STATUSES].sort());
    for (const status of SELLER_SETTLEMENT_STATUSES) {
      assert.deepEqual(summary.byStatus[status], { count: 0, payableAmount: 0 }, status);
    }
  });

  it('totals equal the sum of the listed rows and split payable by every status', () => {
    const rows = [
      row('PENDING', 1_000_000, 100_000),
      row('PENDING', 500_000, 50_000),
      row('APPROVED', 2_000_000, 200_000),
      row('PAID', 3_000_000, 300_000),
      row('REJECTED', 700_000, 70_000),
    ];
    const summary = summariseSellerFinances(rows);

    const expectedGross = rows.reduce((sum, entry) => sum + entry.grossAmount, 0);
    const expectedCommission = rows.reduce((sum, entry) => sum + entry.commissionAmount, 0);
    const expectedPayable = rows.reduce((sum, entry) => sum + entry.payableAmount, 0);

    assert.equal(summary.count, 5);
    assert.equal(summary.totalGross, expectedGross);
    assert.equal(summary.totalCommission, expectedCommission);
    assert.equal(summary.totalPayable, expectedPayable);
    assert.equal(summary.totalGross, 7_200_000);
    assert.equal(summary.totalCommission, 720_000);
    assert.equal(summary.totalPayable, 6_480_000);
    assert.equal(summary.totalCommission + summary.totalPayable, summary.totalGross);

    assert.deepEqual(summary.byStatus.PENDING, { count: 2, payableAmount: 1_350_000 });
    assert.deepEqual(summary.byStatus.APPROVED, { count: 1, payableAmount: 1_800_000 });
    assert.deepEqual(summary.byStatus.PAID, { count: 1, payableAmount: 2_700_000 });
    assert.deepEqual(summary.byStatus.REJECTED, { count: 1, payableAmount: 630_000 });

    const splitPayable = SELLER_SETTLEMENT_STATUSES.reduce(
      (sum, status) => sum + summary.byStatus[status].payableAmount,
      0,
    );
    const splitCount = SELLER_SETTLEMENT_STATUSES.reduce(
      (sum, status) => sum + summary.byStatus[status].count,
      0,
    );
    assert.equal(splitPayable, summary.totalPayable);
    assert.equal(splitCount, summary.count);
  });

  it('keeps a zero-payable (100%) row in its own status bucket without inflating others', () => {
    const summary = summariseSellerFinances([
      row('APPROVED', 250_000, 250_000),
      row('REJECTED', 0, 0),
    ]);
    assert.equal(summary.totalGross, 250_000);
    assert.equal(summary.totalCommission, 250_000);
    assert.equal(summary.totalPayable, 0);
    assert.deepEqual(summary.byStatus.APPROVED, { count: 1, payableAmount: 0 });
    assert.deepEqual(summary.byStatus.REJECTED, { count: 1, payableAmount: 0 });
    assert.deepEqual(summary.byStatus.PENDING, { count: 0, payableAmount: 0 });
    assert.deepEqual(summary.byStatus.PAID, { count: 0, payableAmount: 0 });
  });

  it('does not mutate the rows it reads', () => {
    const rows = [row('PENDING', 1_000_000, 100_000)];
    const snapshot = JSON.stringify(rows);
    summariseSellerFinances(rows);
    assert.equal(JSON.stringify(rows), snapshot);
  });
});
