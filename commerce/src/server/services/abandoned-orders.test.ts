import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { ProductCreatePayload } from '@/contracts/catalog';
import type { CheckoutDraft } from '@/contracts/storefront';
import { ABANDONED_ORDER_TIMEOUT_MINUTES, RESTOCKING_STATUSES } from '@/lib/order-rules';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import { mockPaymentGateway } from '@/server/payments/gateway';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import { placeCheckoutOrder } from '@/server/services/checkout';
import {
  getOrder,
  listOrderStatusHistory,
  releaseAbandonedOrderStock,
} from '@/server/services/orders';
import { createProduct } from '@/server/services/products';

/**
 * D-198 B8 — abandoned PENDING orders must give their stock back.
 *
 * An online order that never completes payment keeps its variant reserved
 * forever today. The sweep cancels it after the timeout, returns exactly the
 * quantity it took, and records a SYSTEM audit row. A COD order is deliberately
 * NOT swept: it is pending because the carrier has not collected yet.
 */

const PRODUCT_PAYLOAD: ProductCreatePayload = {
  categoryId: 'cat-1',
  title: 'مانتو کتان',
  slug: 'manto-sweep',
  basePrice: 2_000_000,
  discountPrice: null,
  descriptionRaw: 'مانتو کتان.',
  descriptionHtml: '<p>مانتو کتان</p>',
  fabricType: 'کتان',
  season: 'تابستان',
  status: 'PUBLISHED',
  variants: [
    { sku: 'SWEEP-BLK-M', colorName: 'مشکی', colorHex: '#111111', size: 'M', stockQuantity: 6 },
  ],
  images: [],
};

async function harness() {
  const repository = createMemoryRepository();
  const created = await createProduct(repository, PRODUCT_PAYLOAD);
  assert.ok(created.ok, `the fixture product must be written: ${JSON.stringify(created)}`);
  return { repository, variantId: created.variantIds[0] as string };
}

function draft(variantId: string, shippingMethodId: string): CheckoutDraft {
  return {
    customer: {
      fullName: 'زهرا محمدی',
      phoneNumber: '09123456789',
      address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
      postalCode: '1999999999',
    },
    couponCode: null,
    shippingMethodId,
    lines: [{ variantId, quantity: 2 }],
    idempotencyKey: crypto.randomUUID(),
  };
}

async function stockOf(repository: CommerceRepository, variantId: string): Promise<number> {
  const row = (await repository.listInventory()).find((entry) => entry.variantId === variantId);
  assert.ok(row);
  return row.stockQuantity;
}

/** The double stamps a placed order at 2026-03-01T00:00:00Z. */
const PLACED_AT = new Date('2026-03-01T00:00:00.000Z');

describe('abandoned-order stock release (D-198 B8)', () => {
  it('cancels an unpaid ONLINE order past the timeout and returns its stock', async () => {
    const { repository, variantId } = await harness();
    const placed = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      draft(variantId, DEFAULT_SHIPPING_METHOD_ID),
    );
    assert.ok(placed.ok);
    assert.equal(await stockOf(repository, variantId), 4, 'the order reserved two pieces');

    const sweep = await releaseAbandonedOrderStock(repository, {
      now: new Date(PLACED_AT.getTime() + ABANDONED_ORDER_TIMEOUT_MINUTES * 60_000 + 60_000),
    });
    assert.deepEqual(sweep.orderIds, [placed.orderId]);
    assert.equal(await stockOf(repository, variantId), 6, 'the reserved stock came back');

    const order = await getOrder(repository, placed.orderId);
    assert.equal(order?.status, 'CANCELLED');

    const history = await listOrderStatusHistory(repository, placed.orderId);
    assert.equal(history.length, 2);
    assert.deepEqual(
      { from: history[1]?.fromStatus, to: history[1]?.toStatus, source: history[1]?.source },
      { from: 'PENDING', to: 'CANCELLED', source: 'SYSTEM' },
    );
    assert.deepEqual(history[1]?.metadata, { reason: 'ABANDONED_PENDING_TIMEOUT' });
  });

  it('leaves a young order alone', async () => {
    const { repository, variantId } = await harness();
    const placed = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      draft(variantId, DEFAULT_SHIPPING_METHOD_ID),
    );
    assert.ok(placed.ok);

    const sweep = await releaseAbandonedOrderStock(repository, {
      now: new Date(PLACED_AT.getTime() + 5 * 60_000),
    });
    assert.deepEqual(sweep.orderIds, []);
    assert.equal((await getOrder(repository, placed.orderId))?.status, 'PENDING');
    assert.equal(await stockOf(repository, variantId), 4);
  });

  it('never sweeps a cash-on-delivery order', async () => {
    const { repository, variantId } = await harness();
    const placed = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      draft(variantId, 'TIPAX_PAY_ON_DELIVERY'),
    );
    assert.ok(placed.ok);
    assert.equal(placed.paymentMethod, 'CASH_ON_DELIVERY');

    const sweep = await releaseAbandonedOrderStock(repository, {
      now: new Date(PLACED_AT.getTime() + 48 * 60 * 60_000),
    });
    assert.deepEqual(sweep.orderIds, []);
    assert.equal((await getOrder(repository, placed.orderId))?.status, 'PENDING');
    assert.equal(await stockOf(repository, variantId), 4);
  });

  it('refuses a non-positive timeout instead of sweeping fresh checkouts', async () => {
    const { repository } = await harness();
    await assert.rejects(
      () => releaseAbandonedOrderStock(repository, { timeoutMinutes: 0 }),
      RangeError,
    );
  });

  it('states which statuses restock, so a return and a cancel share one rule', () => {
    assert.deepEqual(RESTOCKING_STATUSES, ['CANCELLED', 'RETURNED']);
  });
});
