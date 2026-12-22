import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { ProductCreatePayload } from '@/contracts/catalog';
import type { CheckoutDraft } from '@/contracts/storefront';
import { ABANDONED_ORDER_TIMEOUT_MINUTES } from '@/lib/order-rules';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import { STOCK_MOVEMENT_REASONS } from '@/lib/stock-ledger';
import { mockPaymentGateway } from '@/server/payments/gateway';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import { placeCheckoutOrder } from '@/server/services/checkout';
import {
  RECENT_STOCK_MOVEMENT_LIMIT,
  listOrderStockMovements,
  listRecentStockMovements,
  updateStock,
} from '@/server/services/inventory';
import {
  MERCHANT_TRANSITION,
  releaseAbandonedOrderStock,
  transitionOrder,
} from '@/server/services/orders';
import { createProduct } from '@/server/services/products';

/**
 * D-198 Milestone 2 — stock history / restock ledger on the service paths.
 *
 * Every movement is produced by a real stock-changing path on the in-memory
 * double; the assertions pin the delta, resulting stock, source/reason, order
 * link, replay behaviour and the read models the admin screens use.
 */

let fixtureSequence = 0;

function productPayload(slug: string): ProductCreatePayload {
  return {
    categoryId: 'cat-1',
    title: 'مانتو کتان دفترچه',
    slug,
    basePrice: 1_500_000,
    discountPrice: null,
    descriptionRaw: 'مانتو کتان برای آزمون دفترچهٔ موجودی.',
    descriptionHtml: '<p>مانتو کتان</p>',
    fabricType: 'کتان',
    season: 'تابستان',
    status: 'PUBLISHED',
    variants: [
      {
        sku: `${slug}-M`,
        colorName: 'مشکی',
        colorHex: '#111111',
        size: 'M',
        stockQuantity: 5,
      },
      {
        sku: `${slug}-L`,
        colorName: 'سفید',
        colorHex: '#FFFFFF',
        size: 'L',
        stockQuantity: 4,
      },
    ],
    images: [],
  };
}

function checkoutDraft(
  lines: Array<{ variantId: string; quantity: number }>,
  idempotencyKey: string = crypto.randomUUID(),
): CheckoutDraft {
  return {
    customer: {
      fullName: 'زهرا محمدی',
      phoneNumber: '09123456789',
      address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
      postalCode: '1999999999',
    },
    couponCode: null,
    shippingMethodId: DEFAULT_SHIPPING_METHOD_ID,
    lines,
    idempotencyKey,
  };
}

async function seedProduct(
  repository: CommerceRepository,
): Promise<{ variantM: string; variantL: string }> {
  fixtureSequence += 1;
  const created = await createProduct(
    repository,
    productPayload(`stock-ledger-${fixtureSequence}`),
  );
  assert.equal(created.ok, true, JSON.stringify(created));
  if (!created.ok) {
    throw new Error('fixture product refused');
  }
  return {
    variantM: created.variantIds[0] as string,
    variantL: created.variantIds[1] as string,
  };
}

async function stockOf(repository: CommerceRepository, variantId: string): Promise<number> {
  const row = (await repository.listInventory()).find(
    (entry) => entry.variantId === variantId,
  );
  assert.ok(row);
  return row.stockQuantity;
}

describe('D-198 stock ledger — checkout reservation', () => {
  it('writes one RESERVATION per variant atomically with the stock decrement and dedupes a replay', async () => {
    const repository = createMemoryRepository();
    const { variantM, variantL } = await seedProduct(repository);
    const idempotencyKey = crypto.randomUUID();

    const placed = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      checkoutDraft(
        [
          { variantId: variantM, quantity: 2 },
          { variantId: variantL, quantity: 1 },
        ],
        idempotencyKey,
      ),
    );
    assert.equal(placed.ok, true, JSON.stringify(placed));
    if (!placed.ok) return;

    assert.equal(await stockOf(repository, variantM), 3);
    assert.equal(await stockOf(repository, variantL), 3);

    const movements = await listOrderStockMovements(repository, placed.orderId);
    assert.equal(movements.length, 2);
    const byVariant = new Map(movements.map((row) => [row.variantId, row]));
    const first = byVariant.get(variantM);
    assert.ok(first);
    assert.equal(first.movementKind, 'RESERVATION');
    assert.equal(first.quantityDelta, -2);
    assert.equal(first.resultingStock, 3);
    assert.equal(first.orderId, placed.orderId);
    assert.equal(first.source, 'STOREFRONT');
    assert.equal(first.reason, STOCK_MOVEMENT_REASONS.CHECKOUT_RESERVATION);
    const second = byVariant.get(variantL);
    assert.ok(second);
    assert.equal(second.quantityDelta, -1);
    assert.equal(second.resultingStock, 3);
    assert.equal(second.sku.endsWith('-L'), true);

    // A replay of the SAME intent changes neither stock nor the ledger.
    const replay = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      checkoutDraft(
        [
          { variantId: variantM, quantity: 2 },
          { variantId: variantL, quantity: 1 },
        ],
        idempotencyKey,
      ),
    );
    assert.equal(replay.ok, true);
    assert.equal(replay.ok && replay.replayed, true);
    assert.equal(await stockOf(repository, variantM), 3);
    assert.equal(await stockOf(repository, variantL), 3);
    assert.equal((await listOrderStockMovements(repository, placed.orderId)).length, 2);

    // A refused oversell writes neither stock nor a movement.
    const refused = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      checkoutDraft([{ variantId: variantM, quantity: 4 }]),
    );
    assert.equal(refused.ok, false);
    assert.equal(refused.ok ? '' : refused.code, 'STOCK_INSUFFICIENT');
    assert.equal(await stockOf(repository, variantM), 3);
    const all = await listRecentStockMovements(repository, 50);
    assert.equal(all.length, 2);
  });
});

describe('D-198 stock ledger — manual inventory adjustment', () => {
  it('records delta/resulting stock and skips a no-op or refused adjustment', async () => {
    const repository = createMemoryRepository();
    const { variantM } = await seedProduct(repository);

    assert.deepEqual(await updateStock(repository, variantM, 9), {
      ok: true,
      variantId: variantM,
    });
    let rows = await listRecentStockMovements(repository, 10);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.movementKind, 'MANUAL_ADJUST');
    assert.equal(rows[0]?.quantityDelta, 4);
    assert.equal(rows[0]?.resultingStock, 9);
    assert.equal(rows[0]?.orderId, null);
    assert.equal(rows[0]?.source, 'MERCHANT_PANEL');
    assert.equal(rows[0]?.reason, STOCK_MOVEMENT_REASONS.MANUAL_ADJUSTMENT);
    assert.equal(rows[0]?.productTitle, 'مانتو کتان دفترچه');

    // Saving the same quantity is a no-op, not a second movement.
    assert.equal((await updateStock(repository, variantM, 9)).ok, true);
    assert.equal((await listRecentStockMovements(repository, 10)).length, 1);

    assert.equal((await updateStock(repository, variantM, 2)).ok, true);
    rows = await listRecentStockMovements(repository, 10);
    assert.equal(rows.length, 2);
    assert.equal(rows[0]?.quantityDelta, -7);
    assert.equal(rows[0]?.resultingStock, 2);
    assert.equal(rows[1]?.quantityDelta, 4);
    assert.equal(rows[1]?.resultingStock, 9);
    assert.equal(await stockOf(repository, variantM), 2);

    // Refusals leave both the shelf and the ledger untouched.
    assert.equal((await updateStock(repository, variantM, -1)).ok, false);
    assert.equal(
      (await updateStock(repository, '00000000-0000-4000-8000-000000000000', 1)).ok,
      false,
    );
    assert.equal((await listRecentStockMovements(repository, 10)).length, 2);
  });
});

describe('D-198 stock ledger — cancel and return restocks', () => {
  it('writes CANCEL on cancellation and prevents double posting on a replayed transition', async () => {
    const repository = createMemoryRepository();
    const { variantM } = await seedProduct(repository);
    const placed = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      checkoutDraft([{ variantId: variantM, quantity: 2 }]),
    );
    assert.equal(placed.ok, true);
    if (!placed.ok) return;
    assert.equal(await stockOf(repository, variantM), 3);

    const cancelled = await transitionOrder(
      repository,
      placed.orderId,
      'CANCELLED',
      MERCHANT_TRANSITION,
    );
    assert.deepEqual(cancelled, { ok: true });
    assert.equal(await stockOf(repository, variantM), 5);

    let rows = await listOrderStockMovements(repository, placed.orderId);
    assert.deepEqual(
      rows.map((row) => [row.movementKind, row.quantityDelta, row.resultingStock]),
      [
        ['RESERVATION', -2, 3],
        ['CANCEL', 2, 5],
      ],
    );
    const cancel = rows[1];
    assert.ok(cancel);
    assert.equal(cancel.source, 'MERCHANT_PANEL');
    assert.equal(cancel.reason, STOCK_MOVEMENT_REASONS.ORDER_CANCELLED);

    // Direct repository replay of the same target status is a no-op.
    assert.equal(
      await repository.updateOrderStatus(
        placed.orderId,
        'CANCELLED',
        MERCHANT_TRANSITION,
      ),
      true,
    );
    rows = await listOrderStockMovements(repository, placed.orderId);
    assert.equal(rows.length, 2);
    assert.equal(await stockOf(repository, variantM), 5);
  });

  it('writes RETURN on a returned parcel and prevents double posting on replay', async () => {
    const repository = createMemoryRepository();
    const { variantM } = await seedProduct(repository);
    const placed = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      checkoutDraft([{ variantId: variantM, quantity: 1 }]),
    );
    assert.equal(placed.ok, true);
    if (!placed.ok) return;
    assert.equal(await stockOf(repository, variantM), 4);

    for (const next of ['PAID', 'PROCESSING', 'SHIPPED', 'RETURNED'] as const) {
      const moved = await transitionOrder(
        repository,
        placed.orderId,
        next,
        MERCHANT_TRANSITION,
      );
      assert.deepEqual(moved, { ok: true }, `must reach ${next}`);
    }
    assert.equal(await stockOf(repository, variantM), 5);

    let rows = await listOrderStockMovements(repository, placed.orderId);
    assert.deepEqual(
      rows.map((row) => [row.movementKind, row.quantityDelta, row.resultingStock]),
      [
        ['RESERVATION', -1, 4],
        ['RETURN', 1, 5],
      ],
    );
    const returned = rows[1];
    assert.ok(returned);
    assert.equal(returned.source, 'MERCHANT_PANEL');
    assert.equal(returned.reason, STOCK_MOVEMENT_REASONS.ORDER_RETURNED);

    assert.equal(
      await repository.updateOrderStatus(
        placed.orderId,
        'RETURNED',
        MERCHANT_TRANSITION,
      ),
      true,
    );
    rows = await listOrderStockMovements(repository, placed.orderId);
    assert.equal(rows.length, 2);
    assert.equal(await stockOf(repository, variantM), 5);
  });
});

describe('D-198 stock ledger — abandoned order sweep and reads', () => {
  it('writes one SYSTEM CANCEL on the sweep and none on a second sweep', async () => {
    const repository = createMemoryRepository();
    const { variantM } = await seedProduct(repository);
    const placed = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      checkoutDraft([{ variantId: variantM, quantity: 2 }]),
    );
    assert.equal(placed.ok, true);
    if (!placed.ok) return;
    assert.equal(await stockOf(repository, variantM), 3);

    const placedAt = new Date('2026-03-01T00:00:00.000Z');
    const sweepNow = new Date(
      placedAt.getTime() + ABANDONED_ORDER_TIMEOUT_MINUTES * 60_000 + 60_000,
    );
    const first = await releaseAbandonedOrderStock(repository, { now: sweepNow });
    assert.deepEqual(first.orderIds, [placed.orderId]);
    assert.equal(await stockOf(repository, variantM), 5);

    const rows = await listOrderStockMovements(repository, placed.orderId);
    assert.equal(rows.length, 2);
    assert.equal(rows[1]?.movementKind, 'CANCEL');
    assert.equal(rows[1]?.quantityDelta, 2);
    assert.equal(rows[1]?.resultingStock, 5);
    assert.equal(rows[1]?.source, 'SYSTEM');
    assert.equal(rows[1]?.reason, STOCK_MOVEMENT_REASONS.ABANDONED_PENDING_TIMEOUT);

    const second = await releaseAbandonedOrderStock(repository, { now: sweepNow });
    assert.deepEqual(second.orderIds, []);
    assert.equal((await listOrderStockMovements(repository, placed.orderId)).length, 2);
    assert.equal(await stockOf(repository, variantM), 5);
  });

  it('reads newest-first with a limit, and an order ledger newest-chronological', async () => {
    const repository = createMemoryRepository();
    const { variantM, variantL } = await seedProduct(repository);
    const placed = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      checkoutDraft([
        { variantId: variantM, quantity: 2 },
        { variantId: variantL, quantity: 1 },
      ]),
    );
    assert.equal(placed.ok, true);
    if (!placed.ok) return;
    await updateStock(repository, variantM, 8);

    const recent = await listRecentStockMovements(repository, 2);
    assert.equal(recent.length, 2);
    assert.equal(recent[0]?.movementKind, 'MANUAL_ADJUST');
    assert.equal(recent[1]?.movementKind, 'RESERVATION');
    assert.equal(RECENT_STOCK_MOVEMENT_LIMIT, 25);
    assert.equal((await listRecentStockMovements(repository, 0)).length, 0);

    const forOrder = await listOrderStockMovements(repository, placed.orderId);
    assert.equal(forOrder.length, 2);
    assert.equal(forOrder[0]?.movementKind, 'RESERVATION');
    assert.equal(forOrder[1]?.movementKind, 'RESERVATION');

    assert.deepEqual(
      await listOrderStockMovements(repository, '00000000-0000-4000-8000-000000000000'),
      [],
    );
    assert.deepEqual(await listOrderStockMovements(repository, 'not-a-uuid'), []);
  });

  it('keeps every variant history chain consistent with its current stock', async () => {
    const repository = createMemoryRepository();
    const { variantM } = await seedProduct(repository);
    const initial = 5;

    const first = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      checkoutDraft([{ variantId: variantM, quantity: 2 }]),
    );
    assert.equal(first.ok, true);
    await updateStock(repository, variantM, 6);
    if (first.ok) {
      await transitionOrder(repository, first.orderId, 'CANCELLED', MERCHANT_TRANSITION);
    }
    const second = await placeCheckoutOrder(
      repository,
      mockPaymentGateway,
      checkoutDraft([{ variantId: variantM, quantity: 1 }]),
    );
    assert.equal(second.ok, true);
    await updateStock(repository, variantM, 4);

    const recent = await listRecentStockMovements(repository, 100);
    const chain = recent
      .filter((row) => row.variantId === variantM)
      .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
    assert.equal(chain.length, 5);
    let running = initial;
    for (const row of chain) {
      running += row.quantityDelta;
      assert.equal(row.resultingStock, running);
    }
    assert.equal(running, await stockOf(repository, variantM));
    assert.equal(running, 4);
  });
});
