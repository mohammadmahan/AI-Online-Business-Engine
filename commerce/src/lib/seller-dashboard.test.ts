import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { REVENUE_STATUSES } from '@/lib/order-rules';
import {
  SELLER_DAY_MS,
  SELLER_NEW_ORDER_STATUSES,
  SELLER_TODAY_SALES_STATUSES,
  TEHRAN_OFFSET_MINUTES,
  isSellerNewOrderStatus,
  tehranDayWindow,
} from '@/lib/seller-dashboard';

/**
 * D-205 Phase 1 — the seller dashboard's pure rules, offline.
 *
 * The Tehran day window is arithmetic on an EXPLICIT fixed offset (UTC+03:30,
 * no DST): the tests pin the exact UTC instants at both midnight boundaries,
 * so the window can never drift with the host's time zone or a timezone
 * database. The status rules are the shared ones: revenue statuses for
 * today's sales, PENDING/PAID for "new orders".
 */

describe('D-205 Phase 1 — seller dashboard: Tehran day window', () => {
  it('uses the fixed UTC+03:30 Tehran offset (no DST, no host time zone)', () => {
    assert.equal(TEHRAN_OFFSET_MINUTES, 210);
    assert.equal(SELLER_DAY_MS, 24 * 60 * 60 * 1000);
  });

  it('returns the half-open UTC window of the Tehran calendar day', () => {
    // 2026-12-23 10:00 UTC is 13:30 Tehran — same day.
    const window = tehranDayWindow(new Date('2026-12-23T10:00:00.000Z'));
    assert.equal(window.start.toISOString(), '2026-12-22T20:30:00.000Z');
    assert.equal(window.end.toISOString(), '2026-12-23T20:30:00.000Z');
    assert.equal(window.end.getTime() - window.start.getTime(), SELLER_DAY_MS);
  });

  it('keeps one second before Tehran midnight in the same day and moves the next instant on', () => {
    // 20:29:59 UTC is 23:59:59 Tehran — still Dec 23.
    const beforeMidnight = tehranDayWindow(new Date('2026-12-23T20:29:59.000Z'));
    assert.equal(beforeMidnight.start.toISOString(), '2026-12-22T20:30:00.000Z');
    assert.equal(beforeMidnight.end.toISOString(), '2026-12-23T20:30:00.000Z');

    // 20:30:00 UTC is 00:00:00 Tehran — Dec 24 starts exactly here.
    const atMidnight = tehranDayWindow(new Date('2026-12-23T20:30:00.000Z'));
    assert.equal(atMidnight.start.toISOString(), '2026-12-23T20:30:00.000Z');
    assert.equal(atMidnight.end.toISOString(), '2026-12-24T20:30:00.000Z');
  });

  it('treats the window as start-inclusive and end-exclusive', () => {
    const window = tehranDayWindow(new Date('2026-12-23T10:00:00.000Z'));
    const at = (iso: string) => new Date(iso).getTime();
    const inside = (iso: string) =>
      at(iso) >= window.start.getTime() && at(iso) < window.end.getTime();

    assert.equal(inside('2026-12-22T20:29:59.999Z'), false);
    assert.equal(inside('2026-12-22T20:30:00.000Z'), true);
    assert.equal(inside('2026-12-23T20:29:59.999Z'), true);
    assert.equal(inside('2026-12-23T20:30:00.000Z'), false);
  });
});

describe('D-205 Phase 1 — seller dashboard: status rules', () => {
  it('uses the shared revenue statuses for today sales (never PENDING/cancelled/returned/refunded)', () => {
    assert.deepEqual(SELLER_TODAY_SALES_STATUSES, REVENUE_STATUSES);
    assert.deepEqual([...SELLER_TODAY_SALES_STATUSES].sort(), [
      'DELIVERED',
      'PAID',
      'PROCESSING',
      'SHIPPED',
    ]);
  });

  it('treats only PENDING and PAID orders as new', () => {
    assert.deepEqual(SELLER_NEW_ORDER_STATUSES, ['PENDING', 'PAID']);
    for (const status of ['PENDING', 'PAID'] as const) {
      assert.equal(isSellerNewOrderStatus(status), true, status);
    }
    for (const status of [
      'PROCESSING',
      'SHIPPED',
      'CANCELLED',
      'DELIVERED',
      'RETURNED',
      'REFUNDED',
    ] as const) {
      assert.equal(isSellerNewOrderStatus(status), false, status);
    }
  });
});
