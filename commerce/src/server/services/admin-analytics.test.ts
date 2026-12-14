import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { NewProductGraph, OrderListItem } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import { getAnalyticsOverview } from '@/server/services/analytics';
import { listInventoryPage } from '@/server/services/inventory';
import { listOrdersPage } from '@/server/services/orders';
import { listProductsPage } from '@/server/services/products';

/**
 * D-198 A9 / C6 — the admin dashboard against a real repository.
 *
 * The pure rules are pinned in `@/lib/analytics-rules.test.ts`; this file proves
 * the READS the dashboard actually uses: the repository's top-seller aggregate,
 * the per-order payment route, and the LIMIT/OFFSET pagination of the three
 * tables. The in-memory double applies the same slice the SQL does.
 */

const ORDER_ONE = '11111111-1111-4111-8111-111111111111';
const ORDER_TWO = '22222222-2222-4222-8222-222222222222';
const ORDER_THREE = '33333333-3333-4333-8333-333333333333';

function graph(slug: string, title: string, stocks: number[]): NewProductGraph {
  return {
    product: {
      categoryId: 'cat-1',
      title,
      slug,
      basePrice: 1_000_000,
      discountPrice: null,
      descriptionRaw: 'توضیح محصول.',
      descriptionHtml: '<p>توضیح محصول.</p>',
      fabricType: 'کتان',
      season: 'بهاره',
      careInstructions: null,
      status: 'PUBLISHED',
    },
    variants: stocks.map((stock, index) => ({
      sku: `${slug}-${index}`,
      colorName: 'مشکی',
      colorHex: '#111111',
      size: ['M', 'L', '36'][index] ?? '38',
      stockQuantity: stock,
      priceOverride: null,
    })),
    images: [],
  };
}

function repository() {
  return createMemoryRepository({
    categories: [{ id: 'cat-1', name: 'پوشاک زنانه', slug: 'women' }],
    productGraphs: [
      graph('manto-katan', 'مانتو کتان', [10, 2, 1]),
      graph('shal-terme', 'شال ترمه', [0]),
    ],
    orders: [
      {
        id: ORDER_ONE,
        customerName: 'زهرا محمدی',
        customerPhone: '09123456789',
        postalCode: '1999999999',
        status: 'DELIVERED',
        paymentMethod: 'ONLINE',
        totalAmount: 1_200_000,
        discountAmount: 0,
        shippingAmount: 45_000,
        trackingCode: null,
        shippingAddress: 'تهران، تهران، خیابان ولیعصر',
        paymentRefId: 'REF-1',
        createdAt: new Date('2026-12-03T10:00:00.000Z'),
        items: [
          {
            sku: 'manto-katan-0',
            productTitle: 'مانتو کتان',
            size: 'M',
            colorName: 'مشکی',
            quantity: 2,
            unitPrice: 550_000,
          },
        ],
      },
      {
        id: ORDER_TWO,
        customerName: 'مینا رضایی',
        customerPhone: '09121234567',
        postalCode: '1234567890',
        status: 'SHIPPED',
        paymentMethod: 'CASH_ON_DELIVERY',
        totalAmount: 800_000,
        discountAmount: 0,
        shippingAmount: 45_000,
        trackingCode: 'TRK-2',
        shippingAddress: 'فارس، شیراز، خیابان زند',
        paymentRefId: null,
        createdAt: new Date('2026-12-04T10:00:00.000Z'),
        items: [
          {
            sku: 'manto-katan-1',
            productTitle: 'مانتو کتان',
            size: 'L',
            colorName: 'مشکی',
            quantity: 5,
            unitPrice: 160_000,
          },
        ],
      },
      {
        id: ORDER_THREE,
        customerName: 'سارا احمدی',
        customerPhone: '09129876543',
        postalCode: '1999999999',
        status: 'PENDING',
        paymentMethod: 'ONLINE',
        totalAmount: 999_000,
        discountAmount: 0,
        shippingAmount: 45_000,
        trackingCode: null,
        shippingAddress: 'تهران، تهران، خیابان انقلاب',
        paymentRefId: null,
        createdAt: new Date('2026-12-05T10:00:00.000Z'),
        items: [
          {
            sku: 'shal-terme-0',
            productTitle: 'شال ترمه',
            size: '38',
            colorName: 'مشکی',
            quantity: 9,
            unitPrice: 111_000,
          },
        ],
      },
    ],
  });
}

function request(page: number, pageSize: number) {
  return { page, pageSize, offset: (page - 1) * pageSize };
}

describe('D-198 A9 — the dashboard read', () => {
  it('splits revenue by payment route and counts every order', async () => {
    const overview = await getAnalyticsOverview(repository());
    assert.deepEqual(overview.revenue, {
      online: 1_200_000,
      cashOnDelivery: 800_000,
      total: 2_000_000,
      orderCount: 2,
    });
    assert.equal(overview.orderCount, 3);
    assert.equal(overview.ordersByStatus.DELIVERED, 1);
    assert.equal(overview.ordersByStatus.SHIPPED, 1);
    assert.equal(overview.ordersByStatus.PENDING, 1);
    assert.equal(overview.ordersByStatus.CANCELLED, 0);
  });

  it('ranks top sellers from revenue-bearing orders only', async () => {
    const overview = await getAnalyticsOverview(repository());
    assert.deepEqual(
      overview.topSellers.map((row) => ({ title: row.productTitle, quantity: row.quantity })),
      [
        { title: 'مانتو کتان', quantity: 7 },
        // The PENDING order's 9 شال ترمه is deliberately NOT revenue.
      ],
    );
  });

  it('reports the low-stock rows with the shared threshold', async () => {
    const overview = await getAnalyticsOverview(repository());
    assert.equal(overview.lowStock.threshold, 3);
    assert.deepEqual(
      overview.lowStock.items.map((row) => row.stockQuantity),
      [1, 2],
    );
    assert.equal(overview.lowStock.out, 1);
  });

  it('reads an empty shop as zeros', async () => {
    const overview = await getAnalyticsOverview(createMemoryRepository());
    assert.equal(overview.revenue.total, 0);
    assert.equal(overview.orderCount, 0);
    assert.deepEqual(overview.topSellers, []);
    assert.deepEqual(overview.lowStock.items, []);
  });
});

describe('D-198 C6 — paginated admin tables', () => {
  it('slices orders and reports the total, not the page size', async () => {
    const repo = repository();
    const first = await listOrdersPage(repo, request(1, 2));
    assert.equal(first.total, 3);
    assert.equal(first.pageCount, 2);
    assert.equal(first.rows.length, 2);
    assert.equal(first.from, 1);
    assert.equal(first.to, 2);
    assert.equal(first.hasNext, true);
    assert.equal(first.hasPrevious, false);

    const second = await listOrdersPage(repo, request(2, 2));
    assert.equal(second.rows.length, 1);
    assert.equal(second.hasNext, false);
    assert.equal(second.hasPrevious, true);

    // The pages together are every order exactly once, whatever the ordering:
    // the SQL path orders by created_at, and that is proven on live PostgreSQL,
    // not here (the double keeps its insertion order on purpose).
    assert.deepEqual(
      [...first.rows, ...second.rows].map((row: OrderListItem) => row.id).sort(),
      [ORDER_ONE, ORDER_TWO, ORDER_THREE].sort(),
    );
  });

  it('paginates products and inventory without changing their order', async () => {
    const repo = repository();

    const productPage = await listProductsPage(repo, request(1, 1));
    assert.equal(productPage.total, 2);
    assert.equal(productPage.rows.length, 1);
    assert.equal(productPage.pageCount, 2);
    assert.equal(productPage.rows[0]?.slug, 'manto-katan');
    const productPageTwo = await listProductsPage(repo, request(2, 1));
    assert.equal(productPageTwo.rows[0]?.slug, 'shal-terme');

    const inventoryPage = await listInventoryPage(repo, request(1, 2));
    assert.equal(inventoryPage.total, 4);
    assert.equal(inventoryPage.rows.length, 2);
    assert.equal(inventoryPage.pageCount, 2);
    const inventoryPageTwo = await listInventoryPage(repo, request(2, 2));
    assert.equal(inventoryPageTwo.rows.length, 2);
    assert.equal(inventoryPageTwo.hasNext, false);
  });

  it('returns an empty page past the end without losing the total', async () => {
    const page = await listOrdersPage(repository(), request(5, 2));
    assert.deepEqual(page.rows, []);
    assert.equal(page.total, 3);
    assert.equal(page.page, 2, 'the navigation clamps to the last real page');
    assert.equal(page.hasNext, false);
  });
});
