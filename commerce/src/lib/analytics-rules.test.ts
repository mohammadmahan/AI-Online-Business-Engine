import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ORDER_STATUS_ROWS, buildAnalyticsOverview } from '@/lib/analytics-rules';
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
