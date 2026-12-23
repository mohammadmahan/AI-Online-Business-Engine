import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import type { SellerOrderItemStatus } from '@/lib/seller-orders';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository, SellerOrderDetail } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import {
  SELLER_ORDERS_READ_FAILED_MESSAGE,
  listSellerOrders,
  readSellerOrderDetail,
  updateSellerOrderItemStatus,
} from '@/server/services/seller-orders';

/**
 * D-205 Phase 3 — the seller's orders and the per-item seller status, against
 * the in-memory double.
 *
 * The promises stated here are the Phase 3 rules:
 *  - a seller lists ONLY the orders holding one of their own lines, and the
 *    count is their own quantities only;
 *  - the detail shows ONLY their own items, including on a mixed-seller order;
 *  - another seller's order, a store-owned order and a store-owned line are
 *    absent even when the URL / ids are guessed;
 *  - the seller-facing status is PER LINE, closed to NEW / PREPARING / SHIPPED,
 *    and moves only NEW → PREPARING → SHIPPED (no skip, no back-edge, no
 *    self-transition, nothing after SHIPPED);
 *  - a status write never changes the shared order: status, history, tracking
 *    code and stock stay exactly as they are.
 *
 * The live PostgreSQL suite (`__tests__/live-db/d205-phase3-live.test.ts`)
 * proves the same SQL predicates against real PostgreSQL.
 */

const PHONE_A = '09120003001';
const PHONE_B = '09120003002';

interface Harness {
  repository: CommerceRepository;
  sellerA: string;
  sellerB: string;
  productA: string;
  productB: string;
  productStore: string;
  variantA1: string;
  variantA2: string;
  variantB1: string;
  variantStore: string;
  /** A-only order: one own line (variantA1, quantity 2). */
  orderA: string;
  /** A-only order with TWO own lines (variantA1 and variantA2). */
  orderAMulti: string;
  /** B-only order. */
  orderB: string;
  /** Store-owned order (no seller line at all). */
  orderStore: string;
  /** Mixed order: A's line (variantA2) and B's line (variantB1, quantity 3). */
  orderMixed: string;
}

async function createProduct(
  repo: CommerceRepository,
  sellerId: string | null,
  key: string,
  variantKeys: string[],
): Promise<{ productId: string; variantIds: string[] }> {
  const created = await repo.createProductGraph({
    product: {
      categoryId: 'cat-1',
      title: `محصول ${key}`,
      slug: `product-${key}`,
      basePrice: 1_500_000,
      discountPrice: null,
      descriptionRaw: 'توضیح آزمون.',
      descriptionHtml: '<p>توضیح آزمون.</p>',
      fabricType: 'کتان',
      season: 'تابستان',
      careInstructions: null,
      status: 'PUBLISHED',
      sellerId,
    },
    variants: variantKeys.map((variantKey, index) => ({
      sku: `SKU-${variantKey}`,
      colorName: 'مشکی',
      colorHex: '#111111',
      // The matrix is unique per (product, size, colour): one size per row.
      size: ['M', 'L', 'XL'][index] ?? 'XXL',
      stockQuantity: 10,
      priceOverride: null,
    })),
    images: [],
  });
  return { productId: created.productId, variantIds: created.variantIds };
}

async function placeOrder(
  repo: CommerceRepository,
  items: Array<{ variantId: string; quantity: number }>,
  phoneNumber: string,
): Promise<string> {
  const placed = await repo.placeOrder({
    customer: {
      fullName: 'زهرا محمدی',
      phoneNumber,
      address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
      postalCode: '1999999999',
    },
    shippingAddress: 'تهران، خیابان ولیعصر، پلاک ۱۲',
    shippingMethodId: DEFAULT_SHIPPING_METHOD_ID,
    items,
    couponCode: null,
    paymentRefId: null,
    source: 'STOREFRONT',
  });
  assert.ok(placed.ok, `the fixture order must be written: ${JSON.stringify(placed)}`);
  return placed.orderId;
}

/** The admin detail's line id for one SKU (the test's only way to name a line). */
async function itemIdBySku(
  repo: CommerceRepository,
  orderId: string,
  sku: string,
): Promise<string> {
  const detail = await repo.getOrderDetail(orderId);
  const item = detail?.items.find((entry) => entry.sku === sku);
  assert.ok(item, `line ${sku} must exist on order ${orderId}`);
  return item.id;
}

async function harness(): Promise<Harness> {
  const repository = createMemoryRepository({
    sellers: [
      {
        phone: PHONE_A,
        passwordHash: hashSellerPassword('a-password'),
        shopName: 'فروشگاه الف',
        slug: 'shop-a',
        status: 'ACTIVE',
      },
      {
        phone: PHONE_B,
        passwordHash: hashSellerPassword('b-password'),
        shopName: 'فروشگاه ب',
        slug: 'shop-b',
        status: 'ACTIVE',
      },
    ],
  });
  const loginA = await repository.findSellerLogin(PHONE_A);
  const loginB = await repository.findSellerLogin(PHONE_B);
  assert.ok(loginA && loginB);

  const productA = await createProduct(repository, loginA.sellerId, 'a', ['A-1', 'A-2']);
  const productB = await createProduct(repository, loginB.sellerId, 'b', ['B-1']);
  const productStore = await createProduct(repository, null, 'store', ['S-1']);

  const [variantA1, variantA2] = productA.variantIds;
  const [variantB1] = productB.variantIds;
  const [variantStore] = productStore.variantIds;
  assert.ok(variantA1 && variantA2 && variantB1 && variantStore);

  const orderA = await placeOrder(repository, [{ variantId: variantA1, quantity: 2 }], '09121110011');
  const orderAMulti = await placeOrder(
    repository,
    [
      { variantId: variantA1, quantity: 1 },
      { variantId: variantA2, quantity: 1 },
    ],
    '09121110012',
  );
  const orderB = await placeOrder(repository, [{ variantId: variantB1, quantity: 1 }], '09121110013');
  const orderStore = await placeOrder(repository, [{ variantId: variantStore, quantity: 1 }], '09121110014');
  const orderMixed = await placeOrder(
    repository,
    [
      { variantId: variantA2, quantity: 1 },
      { variantId: variantB1, quantity: 3 },
    ],
    '09121110015',
  );

  return {
    repository,
    sellerA: loginA.sellerId,
    sellerB: loginB.sellerId,
    productA: productA.productId,
    productB: productB.productId,
    productStore: productStore.productId,
    variantA1,
    variantA2,
    variantB1,
    variantStore,
    orderA,
    orderAMulti,
    orderB,
    orderStore,
    orderMixed,
  };
}

function repositoryWith(
  base: CommerceRepository,
  overrides: Partial<CommerceRepository>,
): CommerceRepository {
  return { ...base, ...overrides };
}

describe('D-205 Phase 3 — seller order list: own orders only', () => {
  it('lists only the orders holding the seller’s own lines, with own quantities', async () => {
    const h = await harness();

    const listedA = await listSellerOrders(h.repository, h.sellerA);
    assert.ok(listedA.ok);
    assert.deepEqual(
      listedA.rows.map((row) => row.id).sort(),
      [h.orderA, h.orderAMulti, h.orderMixed].sort(),
    );
    // The mixed order's count is A's OWN quantities (1), never the order's 4.
    assert.equal(listedA.rows.find((row) => row.id === h.orderMixed)?.itemCount, 1);
    assert.equal(listedA.rows.find((row) => row.id === h.orderA)?.itemCount, 2);

    const listedB = await listSellerOrders(h.repository, h.sellerB);
    assert.ok(listedB.ok);
    assert.deepEqual(
      listedB.rows.map((row) => row.id).sort(),
      [h.orderB, h.orderMixed].sort(),
    );
    assert.equal(listedB.rows.find((row) => row.id === h.orderMixed)?.itemCount, 3);

    // Neither seller sees the other's only order or the store's own order.
    assert.equal(listedA.rows.some((row) => row.id === h.orderB), false);
    assert.equal(listedA.rows.some((row) => row.id === h.orderStore), false);
    assert.equal(listedB.rows.some((row) => row.id === h.orderA), false);
    assert.equal(listedB.rows.some((row) => row.id === h.orderStore), false);
  });

  it('answers a fixed failure message when the read fails, never fabricated rows', async () => {
    const h = await harness();
    const failing = repositoryWith(h.repository, {
      async listSellerOrders() {
        throw new Error('connection string postgresql://user:secret@host/db');
      },
    });
    const listed = await listSellerOrders(failing, h.sellerA);
    assert.equal(listed.ok, false);
    if (listed.ok) return;
    assert.equal(listed.message, SELLER_ORDERS_READ_FAILED_MESSAGE);
    // The driver's text (which can echo the connection string) never leaks.
    assert.equal(listed.message.includes('postgresql://'), false);
  });
});

describe('D-205 Phase 3 — seller order detail: own items only', () => {
  it('shows only the seller’s own items on a mixed-seller order', async () => {
    const h = await harness();

    const mixedA = await readSellerOrderDetail(h.repository, h.sellerA, h.orderMixed);
    assert.ok(mixedA.ok);
    assert.ok(mixedA.order);
    assert.deepEqual(
      mixedA.order.items.map((item) => item.sku),
      ['SKU-A-2'],
    );
    assert.equal(mixedA.order.itemCount, 1);
    // Every line starts at the default seller-facing status.
    assert.equal(mixedA.order.items[0]?.sellerStatus, 'NEW');

    const mixedB = await readSellerOrderDetail(h.repository, h.sellerB, h.orderMixed);
    assert.ok(mixedB.ok);
    assert.ok(mixedB.order);
    assert.deepEqual(
      mixedB.order.items.map((item) => item.sku),
      ['SKU-B-1'],
    );
    // B's line is a different row, never A's.
    assert.notEqual(mixedB.order.items[0]?.id, mixedA.order.items[0]?.id);

    // The admin detail still reads BOTH lines of the mixed order.
    const adminMixed = await h.repository.getOrderDetail(h.orderMixed);
    assert.equal(adminMixed?.items.length, 2);
    assert.equal(adminMixed?.itemCount, 4);
  });

  it('reads another seller’s order, a store-owned order and a bad id as absent', async () => {
    const h = await harness();

    assert.deepEqual(await readSellerOrderDetail(h.repository, h.sellerA, h.orderB), {
      ok: true,
      order: null,
    });
    assert.deepEqual(await readSellerOrderDetail(h.repository, h.sellerA, h.orderStore), {
      ok: true,
      order: null,
    });
    assert.deepEqual(await readSellerOrderDetail(h.repository, h.sellerA, 'not-a-uuid'), {
      ok: true,
      order: null,
    });
    assert.deepEqual(
      await readSellerOrderDetail(h.repository, h.sellerA, '00000000-0000-4000-8000-000000000000'),
      { ok: true, order: null },
    );
  });

  it('answers a fixed failure message when the detail read fails', async () => {
    const h = await harness();
    const failing = repositoryWith(h.repository, {
      async getSellerOrderDetail() {
        throw new Error('boom');
      },
    });
    const read = await readSellerOrderDetail(failing, h.sellerA, h.orderA);
    assert.equal(read.ok, false);
    if (read.ok) return;
    assert.equal(read.message, SELLER_ORDERS_READ_FAILED_MESSAGE);
  });
});

describe('D-205 Phase 3 — ownership on writes (guessed ids)', () => {
  it('refuses another seller’s line, a store-owned line and an unknown id', async () => {
    const h = await harness();
    const aOnMixed = await itemIdBySku(h.repository, h.orderMixed, 'SKU-A-2');
    const bOnMixed = await itemIdBySku(h.repository, h.orderMixed, 'SKU-B-1');
    const bItem = await itemIdBySku(h.repository, h.orderB, 'SKU-B-1');
    const storeItem = await itemIdBySku(h.repository, h.orderStore, 'SKU-S-1');

    // A sends B's line ids, store-owned ids and a random id — all NOT_FOUND.
    const attempts = [
      { orderId: h.orderB, itemId: bItem },
      { orderId: h.orderStore, itemId: storeItem },
      { orderId: h.orderMixed, itemId: bOnMixed },
      { orderId: h.orderA, itemId: bOnMixed },
      { orderId: h.orderA, itemId: '00000000-0000-4000-8000-0000000000aa' },
      { orderId: '00000000-0000-4000-8000-0000000000bb', itemId: aOnMixed },
    ];
    for (const attempt of attempts) {
      const result = await updateSellerOrderItemStatus(h.repository, h.sellerA, {
        ...attempt,
        to: 'PREPARING',
      });
      assert.equal(result.ok, false, JSON.stringify(attempt));
      if (result.ok) continue;
      assert.equal(result.code, 'NOT_FOUND', JSON.stringify(attempt));
    }

    // Nothing was written: every line is still NEW and the admin detail is whole.
    const adminMixed = await h.repository.getOrderDetail(h.orderMixed);
    assert.equal(adminMixed?.items.length, 2);
    const bDetail = await readSellerOrderDetail(h.repository, h.sellerB, h.orderB);
    assert.ok(bDetail.ok && bDetail.order);
    assert.equal(bDetail.order.items[0]?.sellerStatus, 'NEW');
    const bMixed = await readSellerOrderDetail(h.repository, h.sellerB, h.orderMixed);
    assert.ok(bMixed.ok && bMixed.order);
    assert.equal(bMixed.order.items[0]?.sellerStatus, 'NEW');
  });

  it('refuses malformed payloads before any read', async () => {
    const h = await harness();
    const aOnMixed = await itemIdBySku(h.repository, h.orderMixed, 'SKU-A-2');
    let reads = 0;
    const counting = repositoryWith(h.repository, {
      async getSellerOrderDetail(sellerId, orderId) {
        reads += 1;
        return h.repository.getSellerOrderDetail(sellerId, orderId);
      },
    });
    const malformed = [
      { orderId: 'not-a-uuid', itemId: aOnMixed, to: 'PREPARING' },
      { orderId: h.orderMixed, itemId: 'not-a-uuid', to: 'PREPARING' },
      { orderId: h.orderMixed, itemId: aOnMixed, to: 'CANCELLED' },
      { orderId: h.orderMixed, itemId: aOnMixed, to: 'preparing' },
      { orderId: h.orderMixed, itemId: aOnMixed, to: null },
      { orderId: h.orderMixed, itemId: aOnMixed, to: undefined },
      { orderId: 7, itemId: aOnMixed, to: 'PREPARING' },
    ];
    for (const payload of malformed) {
      const result = await updateSellerOrderItemStatus(counting, h.sellerA, payload);
      assert.equal(result.ok, false, JSON.stringify(payload));
      if (result.ok) continue;
      assert.equal(result.code, 'VALIDATION_ERROR', JSON.stringify(payload));
    }
    assert.equal(reads, 0);
    // Nothing was written by any malformed call either.
    const detail = await readSellerOrderDetail(h.repository, h.sellerA, h.orderMixed);
    assert.ok(detail.ok && detail.order);
    assert.equal(detail.order.items[0]?.sellerStatus, 'NEW');
  });
});

describe('D-205 Phase 3 — per-item transitions: adjacent, one-way only', () => {
  it('allows NEW → PREPARING and PREPARING → SHIPPED, and refuses everything else', async () => {
    const h = await harness();
    const itemId = await itemIdBySku(h.repository, h.orderA, 'SKU-A-1');

    // NEW → SHIPPED (skipping PREPARING) is refused.
    const skip = await updateSellerOrderItemStatus(h.repository, h.sellerA, {
      orderId: h.orderA,
      itemId,
      to: 'SHIPPED',
    });
    assert.equal(skip.ok, false);
    if (!skip.ok) assert.equal(skip.code, 'ILLEGAL_TRANSITION');

    // NEW → NEW (self-transition) is refused.
    const self = await updateSellerOrderItemStatus(h.repository, h.sellerA, {
      orderId: h.orderA,
      itemId,
      to: 'NEW',
    });
    assert.equal(self.ok, false);
    if (!self.ok) assert.equal(self.code, 'ILLEGAL_TRANSITION');

    // NEW → PREPARING succeeds.
    const preparing = await updateSellerOrderItemStatus(h.repository, h.sellerA, {
      orderId: h.orderA,
      itemId,
      to: 'PREPARING',
    });
    assert.ok(preparing.ok);
    if (preparing.ok) {
      assert.equal(preparing.status, 'PREPARING');
      assert.equal(preparing.orderId, h.orderA);
      assert.equal(preparing.itemId, itemId);
    }

    // PREPARING → NEW (back-edge) and PREPARING → PREPARING are refused.
    const back = await updateSellerOrderItemStatus(h.repository, h.sellerA, {
      orderId: h.orderA,
      itemId,
      to: 'NEW',
    });
    assert.equal(back.ok, false);
    if (!back.ok) assert.equal(back.code, 'ILLEGAL_TRANSITION');
    const again = await updateSellerOrderItemStatus(h.repository, h.sellerA, {
      orderId: h.orderA,
      itemId,
      to: 'PREPARING',
    });
    assert.equal(again.ok, false);
    if (!again.ok) assert.equal(again.code, 'ILLEGAL_TRANSITION');

    // PREPARING → SHIPPED succeeds; SHIPPED is terminal (every move refused).
    const shipped = await updateSellerOrderItemStatus(h.repository, h.sellerA, {
      orderId: h.orderA,
      itemId,
      to: 'SHIPPED',
    });
    assert.ok(shipped.ok);
    for (const to of ['NEW', 'PREPARING', 'SHIPPED'] as SellerOrderItemStatus[]) {
      const terminal = await updateSellerOrderItemStatus(h.repository, h.sellerA, {
        orderId: h.orderA,
        itemId,
        to,
      });
      assert.equal(terminal.ok, false, `SHIPPED → ${to}`);
      if (!terminal.ok) assert.equal(terminal.code, 'ILLEGAL_TRANSITION', `SHIPPED → ${to}`);
    }

    const detail = await readSellerOrderDetail(h.repository, h.sellerA, h.orderA);
    assert.ok(detail.ok && detail.order);
    assert.equal(detail.order.items[0]?.sellerStatus, 'SHIPPED');
  });

  it('moves ONE line only — another own line in the same order is untouched', async () => {
    const h = await harness();
    const first = await itemIdBySku(h.repository, h.orderAMulti, 'SKU-A-1');
    const second = await itemIdBySku(h.repository, h.orderAMulti, 'SKU-A-2');
    assert.notEqual(first, second);

    const moved = await updateSellerOrderItemStatus(h.repository, h.sellerA, {
      orderId: h.orderAMulti,
      itemId: first,
      to: 'PREPARING',
    });
    assert.ok(moved.ok);

    const detail = await readSellerOrderDetail(h.repository, h.sellerA, h.orderAMulti);
    assert.ok(detail.ok && detail.order);
    const byId = new Map(detail.order.items.map((item) => [item.id, item.sellerStatus]));
    assert.equal(byId.get(first), 'PREPARING');
    assert.equal(byId.get(second), 'NEW');
  });

  it('answers CONFLICT and writes nothing when the line moved concurrently', async () => {
    const h = await harness();
    const itemId = await itemIdBySku(h.repository, h.orderA, 'SKU-A-1');
    // The line really moves to PREPARING behind the service's back.
    const real = await h.repository.updateSellerOrderItemStatus(
      h.sellerA,
      h.orderA,
      itemId,
      'NEW',
      'PREPARING',
    );
    assert.deepEqual(real, { ok: true });

    // The service's read still says NEW (a read that raced the other writer):
    // its NEW → PREPARING write finds the line already PREPARING → STALE.
    const staleRead = repositoryWith(h.repository, {
      async getSellerOrderDetail(sellerId, orderId): Promise<SellerOrderDetail | null> {
        const detail = await h.repository.getSellerOrderDetail(sellerId, orderId);
        if (detail === null) return null;
        return {
          ...detail,
          items: detail.items.map((item) =>
            item.id === itemId ? { ...item, sellerStatus: 'NEW' as const } : item,
          ),
        };
      },
    });
    const result = await updateSellerOrderItemStatus(staleRead, h.sellerA, {
      orderId: h.orderA,
      itemId,
      to: 'PREPARING',
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'CONFLICT');

    const detail = await readSellerOrderDetail(h.repository, h.sellerA, h.orderA);
    assert.ok(detail.ok && detail.order);
    assert.equal(detail.order.items[0]?.sellerStatus, 'PREPARING');
  });

  it('answers a fixed message when the write itself throws', async () => {
    const h = await harness();
    const itemId = await itemIdBySku(h.repository, h.orderA, 'SKU-A-1');
    const failing = repositoryWith(h.repository, {
      async updateSellerOrderItemStatus() {
        throw new Error('boom');
      },
    });
    const result = await updateSellerOrderItemStatus(failing, h.sellerA, {
      orderId: h.orderA,
      itemId,
      to: 'PREPARING',
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNEXPECTED');
  });
});

describe('D-205 Phase 3 — a line’s status never moves the shared order', () => {
  it('leaves order status, history, tracking code and stock untouched', async () => {
    const h = await harness();
    const itemId = await itemIdBySku(h.repository, h.orderMixed, 'SKU-A-2');
    // A shared tracking code and a moved order make any accidental write visible.
    assert.equal(await h.repository.updateOrderTracking(h.orderMixed, 'TRK-MIXED-0001'), true);
    assert.equal(
      await h.repository.updateOrderStatus(h.orderMixed, 'PAID', {
        source: 'MERCHANT_PANEL',
      }),
      true,
    );

    const before = await h.repository.getOrderDetail(h.orderMixed);
    const historyBefore = await h.repository.listOrderStatusHistory(h.orderMixed);
    const ledgerBefore = await h.repository.listOrderStockMovements(h.orderMixed);
    const stockBefore = await h.repository.listProductStockTotals([h.productA, h.productB]);
    assert.ok(before);
    assert.ok(historyBefore.length > 0);
    assert.ok(ledgerBefore.length > 0);

    const preparing = await updateSellerOrderItemStatus(h.repository, h.sellerA, {
      orderId: h.orderMixed,
      itemId,
      to: 'PREPARING',
    });
    assert.ok(preparing.ok);
    const shipped = await updateSellerOrderItemStatus(h.repository, h.sellerA, {
      orderId: h.orderMixed,
      itemId,
      to: 'SHIPPED',
    });
    assert.ok(shipped.ok);

    const after = await h.repository.getOrderDetail(h.orderMixed);
    assert.ok(after);
    assert.equal(after.status, before.status);
    assert.equal(after.status, 'PAID');
    assert.equal(after.trackingCode, before.trackingCode);
    assert.equal(after.trackingCode, 'TRK-MIXED-0001');
    assert.equal(after.totalAmount, before.totalAmount);
    assert.equal(after.itemCount, before.itemCount);
    // The admin detail still carries BOTH lines, byte for byte.
    assert.deepEqual(after.items, before.items);
    // No status-history row was appended; the order-level trail is unchanged.
    assert.deepEqual(await h.repository.listOrderStatusHistory(h.orderMixed), historyBefore);
    // No stock moved and no ledger row was written.
    assert.deepEqual(await h.repository.listOrderStockMovements(h.orderMixed), ledgerBefore);
    assert.deepEqual(await h.repository.listProductStockTotals([h.productA, h.productB]), stockBefore);
    // The item itself DID move — only its seller-facing status changed.
    const detailA = await readSellerOrderDetail(h.repository, h.sellerA, h.orderMixed);
    assert.ok(detailA.ok && detailA.order);
    assert.equal(detailA.order.items[0]?.sellerStatus, 'SHIPPED');
    // B's line on the same order is still NEW.
    const detailB = await readSellerOrderDetail(h.repository, h.sellerB, h.orderMixed);
    assert.ok(detailB.ok && detailB.order);
    assert.equal(detailB.order.items[0]?.sellerStatus, 'NEW');
  });
});
