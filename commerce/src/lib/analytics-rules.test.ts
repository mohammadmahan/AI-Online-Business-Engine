import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ORDER_STATUS_ROWS,
  buildActivityWindow,
  buildAnalyticsOverview,
  computeTrend,
} from '@/lib/analytics-rules';
import type { InventoryRow, OrderListItem, TopSellingProduct } from '@/server/repository';

/**
 * D-198 A9 — the dashboard's arithmetic.
 *
 * The numbers decide what the owner believes about the shop, so each rule is
 * pinned separately: which orders count as revenue, that the split adds up to
 * the total, that every lifecycle state is counted (including zero), and that
 * an empty shop renders zeros instead of NaN.
 */

let sequence = 0;

function order(overrides: Partial<OrderListItem> = {}): OrderListItem {
  sequence += 1;
  return {
    id: `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
    customerName: 'زهرا محمدی',
    customerPhone: '09123456789',
    status: 'PAID',
    paymentMethod: 'ONLINE',
    totalAmount: 100_000,
    discountAmount: 0,
    shippingAmount: 45_000,
    carrierId: null,
    carrierName: null,
    trackingCode: null,
    itemCount: 1,
    createdAt: new Date('2026-12-01T09:00:00.000Z'),
    ...overrides,
  };
}

function inventoryRow(overrides: Partial<InventoryRow> = {}): InventoryRow {
  return {
    variantId: '11111111-1111-4111-8111-111111111111',
    productId: '22222222-2222-4222-8222-222222222222',
    productTitle: 'مانتو کتان',
    productSlug: 'manto-katan',
    sku: 'MANTO-BK-M',
    size: 'M',
    colorName: 'مشکی',
    colorHex: '#111111',
    stockQuantity: 2,
    priceOverride: null,
    basePrice: 1_250_000,
    isActive: true,
    ...overrides,
  };
}

describe('D-198 A9 — revenue', () => {
  it('counts paid-through-delivered orders and splits them by payment route', () => {
    const overview = buildAnalyticsOverview({
      orders: [
        order({ status: 'PAID', paymentMethod: 'ONLINE', totalAmount: 100_000 }),
        order({ status: 'SHIPPED', paymentMethod: 'CASH_ON_DELIVERY', totalAmount: 250_000 }),
        order({ status: 'DELIVERED', paymentMethod: 'CASH_ON_DELIVERY', totalAmount: 50_000 }),
        order({ status: 'PROCESSING', paymentMethod: 'ONLINE', totalAmount: 25_000 }),
      ],
      inventory: [],
      topSellers: [],
    });

    assert.deepEqual(overview.revenue, {
      online: 125_000,
      cashOnDelivery: 300_000,
      total: 425_000,
      orderCount: 4,
    });
    assert.equal(overview.orderCount, 4);
  });

  it('excludes pending, cancelled, returned and refunded money', () => {
    const overview = buildAnalyticsOverview({
      orders: [
        order({ status: 'PENDING', totalAmount: 999_000 }),
        order({ status: 'CANCELLED', totalAmount: 500_000 }),
        order({ status: 'RETURNED', totalAmount: 700_000 }),
        order({ status: 'REFUNDED', totalAmount: 300_000 }),
      ],
      inventory: [],
      topSellers: [],
    });

    assert.deepEqual(overview.revenue, { online: 0, cashOnDelivery: 0, total: 0, orderCount: 0 });
    // ...but every one of them is still counted in the lifecycle table.
    assert.equal(overview.orderCount, 4);
    assert.equal(overview.ordersByStatus.PENDING, 1);
    assert.equal(overview.ordersByStatus.CANCELLED, 1);
    assert.equal(overview.ordersByStatus.RETURNED, 1);
    assert.equal(overview.ordersByStatus.REFUNDED, 1);
  });

  it('renders zeros for an empty shop, never NaN', () => {
    const overview = buildAnalyticsOverview({ orders: [], inventory: [], topSellers: [] });
    assert.deepEqual(overview.revenue, { online: 0, cashOnDelivery: 0, total: 0, orderCount: 0 });
    assert.equal(overview.orderCount, 0);
    for (const row of ORDER_STATUS_ROWS) {
      assert.equal(overview.ordersByStatus[row.status], 0, row.status);
    }
    assert.deepEqual(overview.lowStock.items, []);
    assert.deepEqual(overview.topSellers, []);
  });

  it('sums zero-value orders without dropping them from the count', () => {
    const overview = buildAnalyticsOverview({
      orders: [order({ status: 'PAID', totalAmount: 0 })],
      inventory: [],
      topSellers: [],
    });
    assert.equal(overview.revenue.total, 0);
    assert.equal(overview.revenue.orderCount, 1, 'a free order is still an order');
  });
});

describe('D-198 A9 — low stock and top sellers', () => {
  it('uses the inventory threshold and ranks the weakest stock first', () => {
    const overview = buildAnalyticsOverview({
      orders: [],
      inventory: [
        inventoryRow({ sku: 'A', stockQuantity: 10 }),
        inventoryRow({ sku: 'B', stockQuantity: 3 }),
        inventoryRow({ sku: 'C', stockQuantity: 1 }),
        inventoryRow({ sku: 'D', stockQuantity: 0 }),
      ],
      topSellers: [],
      threshold: 3,
    });

    assert.equal(overview.lowStock.threshold, 3);
    assert.equal(overview.lowStock.count, 2, '3 and 1 are low; 0 is out, 10 is fine');
    assert.equal(overview.lowStock.out, 1);
    assert.deepEqual(
      overview.lowStock.items.map((row) => row.sku),
      ['C', 'B'],
    );
  });

  it('bounds the alert list without losing the totals', () => {
    const overview = buildAnalyticsOverview({
      orders: [],
      inventory: Array.from({ length: 9 }, (_, index) =>
        inventoryRow({ sku: `S${index}`, stockQuantity: 1 }),
      ),
      topSellers: [],
      lowStockLimit: 2,
    });
    assert.equal(overview.lowStock.items.length, 2);
    assert.equal(overview.lowStock.count, 9);
  });

  it('keeps the top-seller order the repository returned, capped at five', () => {
    const sellers: TopSellingProduct[] = Array.from({ length: 7 }, (_, index) => ({
      productId: `product-${index}`,
      productTitle: `محصول ${index}`,
      quantity: 10 - index,
    }));
    const overview = buildAnalyticsOverview({ orders: [], inventory: [], topSellers: sellers });
    assert.equal(overview.topSellers.length, 5);
    assert.equal(overview.topSellers[0]?.quantity, 10);
  });
});

/**
 * D-198 Milestone 3 (redesign) — the activity window and its deltas.
 *
 * A trend badge is a claim, so these cases pin the three things that make it
 * honest: whole-day buckets that never overlap, a previous window of the same
 * length, and no percentage at all on a base too small to mean anything.
 */
function orderOn(createdAt: Date, overrides: Partial<OrderListItem> = {}): OrderListItem {
  return {
    id: `o-${createdAt.getTime()}-${Math.round(createdAt.getMilliseconds())}`,
    customerName: 'مشتری آزمون',
    customerPhone: '09120000000',
    status: 'PAID',
    paymentMethod: 'ONLINE',
    totalAmount: 1_000_000,
    discountAmount: 0,
    shippingAmount: 0,
    carrierId: null,
    carrierName: null,
    trackingCode: null,
    itemCount: 1,
    createdAt,
    ...overrides,
  };
}

describe('buildActivityWindow — trailing whole days', () => {
  const now = new Date(2026, 11, 20, 15, 30);

  it('buckets by local day, oldest first, ending today', () => {
    const window = buildActivityWindow(
      [
        orderOn(new Date(2026, 11, 20, 9, 0)),
        orderOn(new Date(2026, 11, 20, 11, 0)),
        orderOn(new Date(2026, 11, 18, 8, 0)),
      ],
      { now, days: 7 },
    );
    assert.equal(window.days.length, 7);
    assert.equal(window.current.orders, 3);
    assert.equal(window.days[6]?.orders, 2, 'today holds both of today’s orders');
    assert.equal(window.days[4]?.orders, 1);
    assert.equal(window.peak?.orders, 2);
  });

  it('counts revenue only from revenue-bearing statuses', () => {
    const window = buildActivityWindow(
      [
        orderOn(new Date(2026, 11, 20, 9, 0), { status: 'PAID', totalAmount: 2_000_000 }),
        orderOn(new Date(2026, 11, 19, 9, 0), { status: 'CANCELLED', totalAmount: 9_000_000 }),
        orderOn(new Date(2026, 11, 19, 10, 0), { status: 'REFUNDED', totalAmount: 9_000_000 }),
      ],
      { now, days: 7 },
    );
    assert.equal(window.current.orders, 3, 'every order counts in the volume');
    assert.equal(window.current.revenue, 2_000_000, 'only the paid one is revenue');
  });

  it('compares against the same number of days immediately before', () => {
    const window = buildActivityWindow(
      [
        orderOn(new Date(2026, 11, 20, 9, 0)),
        // Previous window: 7 days before today, through yesterday-6.
        orderOn(new Date(2026, 11, 13, 9, 0)),
        orderOn(new Date(2026, 11, 12, 9, 0)),
      ],
      { now, days: 7 },
    );
    assert.equal(window.current.orders, 1);
    assert.equal(window.previous.orders, 2);
  });

  it('ignores orders outside the window instead of clamping them in', () => {
    const window = buildActivityWindow(
      [
        orderOn(new Date(2026, 10, 1, 9, 0)),
        orderOn(new Date(2027, 0, 5, 9, 0)),
        orderOn(new Date(2026, 11, 20, 9, 0)),
      ],
      { now, days: 7 },
    );
    assert.equal(window.current.orders, 1);
    assert.equal(window.previous.orders, 0);
  });

  it('reports no peak on an empty window', () => {
    const window = buildActivityWindow([], { now, days: 7 });
    assert.equal(window.peak, null);
    assert.equal(window.current.orders, 0);
    assert.equal(window.current.revenue, 0);
  });
});

describe('computeTrend — a delta that refuses to shout', () => {
  it('gives no percentage when the base is too small, and keeps the value', () => {
    const trend = computeTrend(9, 1);
    assert.deepEqual(trend, { direction: 'insufficient', percent: null, previous: 1 });
  });

  it('computes a real percentage once the base clears the floor', () => {
    assert.deepEqual(computeTrend(12, 10), { direction: 'up', percent: 20, previous: 10 });
    assert.deepEqual(computeTrend(8, 10), { direction: 'down', percent: -20, previous: 10 });
  });

  it('calls an unchanged value flat rather than up', () => {
    assert.deepEqual(computeTrend(10, 10), { direction: 'flat', percent: 0, previous: 10 });
  });
});

describe('computeTrend — the base is not always the compared value', () => {
  it('suppresses a revenue delta when last week held too few orders', () => {
    // Money can be compared, but only on enough orders to mean something.
    const trend = computeTrend(40_000_000, 1_000_000, 2);
    assert.equal(trend.direction, 'insufficient');
    assert.equal(trend.percent, null);
    assert.equal(trend.previous, 1_000_000);
  });

  it('reports a revenue delta once the order base clears the floor', () => {
    const trend = computeTrend(4_000_000, 2_000_000, 9);
    assert.deepEqual(trend, { direction: 'up', percent: 100, previous: 2_000_000 });
  });

  it('refuses to divide by a zero previous value even on a large base', () => {
    const trend = computeTrend(5_000_000, 0, 12);
    assert.equal(trend.direction, 'insufficient');
    assert.equal(trend.percent, null);
  });
});
