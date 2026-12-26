import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sellerSettlementStatus } from '@/db/schema';
import {
  DEFAULT_SELLER_COMMISSION_PERCENT,
  SELLER_COMMISSION_RATE_INVALID_MESSAGE,
  SELLER_COMMISSION_RATE_REQUIRED_MESSAGE,
  SELLER_SETTLEMENT_CURRENCY,
  SELLER_SETTLEMENT_STATUSES,
  SETTLEMENT_ELIGIBLE_ORDER_STATUSES,
  calculateSellerCommission,
  calculateSellerSettlementSnapshot,
  isEligibleSettlementOrderStatus,
  isSellerSettlementStatus,
  isValidCommissionPercent,
  isValidSettlementPeriod,
  resolveEffectiveCommissionPercent,
  validateSellerCommissionRateInput,
} from '@/lib/seller-settlements';

/**
 * D-205 Phase 5 — the pure settlement rules: closed vocabulary mirror,
 * eligibility statuses, integer-Toman half-up commission rounding and the
 * immutable snapshot shape. No database or UI involved.
 */

describe('seller settlement vocabulary mirror', () => {
  it('matches the database enum exactly', () => {
    assert.deepEqual(
      [...SELLER_SETTLEMENT_STATUSES].sort(),
      [...sellerSettlementStatus.enumValues].sort(),
    );
  });

  it('keeps the temporary default rate and currency in one config constant', () => {
    assert.equal(DEFAULT_SELLER_COMMISSION_PERCENT, 10);
    assert.equal(SELLER_SETTLEMENT_CURRENCY, 'IRT');
  });

  it('refuses anything outside the closed status set', () => {
    for (const status of SELLER_SETTLEMENT_STATUSES) {
      assert.equal(isSellerSettlementStatus(status), true);
    }
    assert.equal(isSellerSettlementStatus('REQUESTED'), false);
    assert.equal(isSellerSettlementStatus('paid'), false);
    assert.equal(isSellerSettlementStatus(null), false);
  });
});

describe('settlement eligibility statuses', () => {
  it('counts exactly PAID, PROCESSING, SHIPPED and DELIVERED', () => {
    assert.deepEqual([...SETTLEMENT_ELIGIBLE_ORDER_STATUSES].sort(), [
      'DELIVERED',
      'PAID',
      'PROCESSING',
      'SHIPPED',
    ]);
  });

  it('excludes PENDING, CANCELLED, RETURNED and REFUNDED', () => {
    for (const status of ['PENDING', 'CANCELLED', 'RETURNED', 'REFUNDED'] as const) {
      assert.equal(isEligibleSettlementOrderStatus(status), false, status);
    }
    for (const status of ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'] as const) {
      assert.equal(isEligibleSettlementOrderStatus(status), true, status);
    }
  });
});

describe('commission math — integer Toman, round-half-up', () => {
  it('rounds 10% half-up at every Toman boundary', () => {
    // 4 × 10 / 100 = 0.4 → 0; 5 × 10 / 100 = 0.5 → 1 (tie rounds up).
    assert.equal(calculateSellerCommission(0, 10), 0);
    assert.equal(calculateSellerCommission(4, 10), 0);
    assert.equal(calculateSellerCommission(5, 10), 1);
    assert.equal(calculateSellerCommission(6, 10), 1);
    assert.equal(calculateSellerCommission(14, 10), 1);
    assert.equal(calculateSellerCommission(15, 10), 2);
    assert.equal(calculateSellerCommission(1_500_000, 10), 150_000);
    assert.equal(calculateSellerCommission(123_457, 10), 12_346);
  });

  it('handles 0% and 100% and large safe integers without floats', () => {
    assert.equal(calculateSellerCommission(987_654, 0), 0);
    assert.equal(calculateSellerCommission(987_654, 100), 987_654);
    // 1,000,000,000,000,005 × 10 / 100 = 100,000,000,000,000.5 → half-up.
    assert.equal(calculateSellerCommission(1_000_000_000_000_005, 10), 100_000_000_000_001);
  });

  it('refuses invalid amounts and rates', () => {
    assert.throws(() => calculateSellerCommission(-1, 10), RangeError);
    assert.throws(() => calculateSellerCommission(10.5, 10), RangeError);
    assert.throws(() => calculateSellerCommission(100, -1), RangeError);
    assert.throws(() => calculateSellerCommission(100, 101), RangeError);
    assert.throws(() => calculateSellerCommission(100, 10.5), RangeError);
  });
});

describe('settlement snapshot', () => {
  it('stores gross, rate, commission, payable and currency with payable = gross − commission', () => {
    const snapshot = calculateSellerSettlementSnapshot({ grossAmount: 123_457 });
    assert.deepEqual(snapshot, {
      grossAmount: 123_457,
      commissionRatePercent: 10,
      commissionAmount: 12_346,
      payableAmount: 111_111,
      currency: 'IRT',
    });
    assert.equal(snapshot.commissionAmount + snapshot.payableAmount, snapshot.grossAmount);
  });

  it('uses the explicit rate passed for this snapshot (so a later rate change cannot rewrite it)', () => {
    const atTen = calculateSellerSettlementSnapshot({ grossAmount: 1_000_000 });
    const atTwentyFive = calculateSellerSettlementSnapshot({
      grossAmount: 1_000_000,
      commissionRatePercent: 25,
    });
    assert.equal(atTen.commissionRatePercent, 10);
    assert.equal(atTen.commissionAmount, 100_000);
    assert.equal(atTwentyFive.commissionRatePercent, 25);
    assert.equal(atTwentyFive.commissionAmount, 250_000);
    assert.equal(atTwentyFive.payableAmount, 750_000);
    // The first snapshot object is untouched by the second calculation.
    assert.equal(atTen.payableAmount, 900_000);
  });

  it('validates rates and periods', () => {
    assert.equal(isValidCommissionPercent(0), true);
    assert.equal(isValidCommissionPercent(100), true);
    assert.equal(isValidCommissionPercent(101), false);
    assert.equal(isValidCommissionPercent(10.5), false);
    assert.equal(isValidCommissionPercent(null), false);
    const start = new Date('2026-03-01T00:00:00.000Z');
    assert.equal(isValidSettlementPeriod(start, new Date('2026-03-02T00:00:00.000Z')), true);
    assert.equal(isValidSettlementPeriod(start, start), false);
    assert.equal(isValidSettlementPeriod(start, new Date('2026-02-28T00:00:00.000Z')), false);
    assert.equal(isValidSettlementPeriod(start, new Date('invalid')), false);
  });
});

describe('effective commission rate and admin rate validation', () => {
  it('uses the seller override when set (not null), otherwise the global default 10%', () => {
    assert.equal(DEFAULT_SELLER_COMMISSION_PERCENT, 10);
    assert.equal(resolveEffectiveCommissionPercent(null), 10);
    assert.equal(resolveEffectiveCommissionPercent(undefined), 10);
    assert.equal(resolveEffectiveCommissionPercent(15), 15);
    assert.equal(resolveEffectiveCommissionPercent(0), 0);
    assert.equal(resolveEffectiveCommissionPercent(100), 100);
  });

  it('accepts only whole percent inputs 0..100 (number or numeric string)', () => {
    for (const value of [0, 1, 10, 15, 100, '0', '15', '100', ' 15 ', '۱۵']) {
      const result = validateSellerCommissionRateInput(value);
      assert.equal(result.ok, true, JSON.stringify(value));
      assert.equal(result.ok ? result.value : -1, Number(String(value).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).trim()));
    }
    assert.deepEqual(validateSellerCommissionRateInput(''), {
      ok: false,
      message: SELLER_COMMISSION_RATE_REQUIRED_MESSAGE,
    });
    assert.deepEqual(validateSellerCommissionRateInput(null), {
      ok: false,
      message: SELLER_COMMISSION_RATE_REQUIRED_MESSAGE,
    });
    assert.deepEqual(validateSellerCommissionRateInput(undefined), {
      ok: false,
      message: SELLER_COMMISSION_RATE_REQUIRED_MESSAGE,
    });
  });

  it('refuses negative, above-100, fractional and non-numeric rates', () => {
    for (const value of [
      -1,
      '-5',
      101,
      '101',
      10.5,
      '10.5',
      '1e2',
      'abc',
      '15%',
      NaN,
      Infinity,
      true,
      {},
      [],
    ]) {
      const result = validateSellerCommissionRateInput(value);
      assert.equal(result.ok, false, JSON.stringify(value));
      assert.equal(
        result.ok ? '' : result.message,
        SELLER_COMMISSION_RATE_INVALID_MESSAGE,
        JSON.stringify(value),
      );
    }
  });
});
