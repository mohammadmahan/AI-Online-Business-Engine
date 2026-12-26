import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { OrderStatus } from '@/db/schema';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import { DEFAULT_SELLER_COMMISSION_PERCENT } from '@/lib/seller-settlements';
import type { CommerceRepository, SellerSettlementRecord } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import {
  SETTLEMENT_PERIOD_INVALID_MESSAGE,
  SETTLEMENT_RATE_INVALID_MESSAGE,
  generateSellerSettlementsForPeriod,
  listSellerOwnSettlements,
  readSellerOwnSettlement,
} from '@/server/services/seller-settlements';
import { hashSellerPassword } from '@/server/auth/seller-auth';

/**
 * D-205 Phase 5 — settlement calculation and creation against the in-memory
 * double with synthetic isolated data.
 *
 * Proves the Phase 5 rules:
 *  - gross = sum of the seller's OWN eligible lines only (no store-owned line,
 *    no other seller's line on a mixed order);
 *  - eligibility = orders in PAID / PROCESSING / SHIPPED / DELIVERED only;
 *    PENDING, CANCELLED, RETURNED and REFUNDED are excluded;
 *  - commission = round-half-up(gross × 10 / 100) in integer Toman and
 *    payable = gross − commission;
 *  - no settlement row for a seller with no eligible sales;
 *  - repeated runs for the same seller + period create no duplicate and never
 *    rewrite the stored snapshot (even when the rate passed later changes);
 *  - a seller only reads their own settlement history / detail.
 */

const PERIOD_START = new Date('2026-02-28T00:00:00.000Z');
const PERIOD_END = new Date('2026-03-02T00:00:00.000Z');
const EMPTY_PERIOD_START = new Date('2026-03-02T00:00:00.000Z');
const EMPTY_PERIOD_END = new Date('2026-03-03T00:00:00.000Z');
const PRICE = 1_500_000;
const SHIPPING_METHOD = DEFAULT_SHIPPING_METHOD_ID;

let phoneCursor = 0;

async function createSeller(repo: CommerceRepository, key: string): Promise<string> {
  phoneCursor += 1;
  const created = await repo.createSellerAccount({
    phone: `09120006${String(phoneCursor).padStart(3, '0')}`,
    passwordHash: hashSellerPassword(`password-${key}`),
    shopName: `فروشگاه ${key}`,
    slug: `settlement-shop-${key}-${phoneCursor}`,
  });
  assert.ok(created, `seller ${key} must be created`);
  return created.sellerId;
}

async function createProduct(
  repo: CommerceRepository,
  sellerId: string | null,
  key: string,
  basePrice = PRICE,
): Promise<string> {
  const created = await repo.createProductGraph({
    product: {
      categoryId: 'cat-1',
      title: `محصول ${key}`,
      slug: `settlement-${key}`,
      basePrice,
      discountPrice: null,
      descriptionRaw: 'توضیح آزمون تسویه.',
      descriptionHtml: '<p>توضیح آزمون تسویه.</p>',
      fabricType: 'کتان',
      season: 'تابستان',
      careInstructions: null,
      status: 'PUBLISHED',
      sellerId,
    },
    variants: [
      {
        sku: `SETTLE-${key}`,
        colorName: 'مشکی',
        colorHex: '#111111',
        size: 'M',
        stockQuantity: 100,
        priceOverride: null,
      },
    ],
    images: [],
  });
  return created.variantIds[0] as string;
}

async function placeOrder(
  repo: CommerceRepository,
  items: Array<{ variantId: string; quantity: number }>,
): Promise<string> {
  phoneCursor += 1;
  const placed = await repo.placeOrder({
    customer: {
      fullName: 'زهرا محمدی',
      phoneNumber: `0912111${String(phoneCursor).padStart(4, '0')}`,
      address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
      postalCode: '1999999999',
    },
    shippingAddress: 'تهران، خیابان ولیعصر، پلاک ۱۲',
    shippingMethodId: SHIPPING_METHOD,
    items,
    couponCode: null,
    paymentRefId: null,
    source: 'STOREFRONT',
  });
  assert.ok(placed.ok, `order must be placed: ${JSON.stringify(placed)}`);
  return placed.orderId;
}

async function moveOrder(repo: CommerceRepository, orderId: string, path: OrderStatus[]): Promise<void> {
  for (const status of path) {
    const moved = await repo.updateOrderStatus(orderId, status, {
      source: status === 'PAID' ? 'PAYMENT_CALLBACK' : 'MERCHANT_PANEL',
    });
    assert.equal(moved, true, `order ${orderId} must move to ${status}`);
  }
}

interface Harness {
  repository: CommerceRepository;
  sellerA: string;
  sellerB: string;
  sellerC: string; // no orders
  sellerD: string; // only ineligible orders
  settlementA?: SellerSettlementRecord;
  settlementB?: SellerSettlementRecord;
}

async function harness(): Promise<Harness> {
  const repository = createMemoryRepository();
  const sellerA = await createSeller(repository, 'a');
  const sellerB = await createSeller(repository, 'b');
  const sellerC = await createSeller(repository, 'c');
  const sellerD = await createSeller(repository, 'd');

  const variantA = await createProduct(repository, sellerA, 'a');
  const variantB = await createProduct(repository, sellerB, 'b');
  const variantStore = await createProduct(repository, null, 'store');

  // Seller A: 2×PAID + 1×PROCESSING + 1×SHIPPED + 1×DELIVERED + 1 mixed PAID
  // = (2 + 1 + 1 + 1 + 1) × 1,500,000 = 9,000,000 eligible.
  const aPaid = await placeOrder(repository, [{ variantId: variantA, quantity: 2 }]);
  await moveOrder(repository, aPaid, ['PAID']);
  const aProcessing = await placeOrder(repository, [{ variantId: variantA, quantity: 1 }]);
  await moveOrder(repository, aProcessing, ['PAID', 'PROCESSING']);
  const aShipped = await placeOrder(repository, [{ variantId: variantA, quantity: 1 }]);
  await moveOrder(repository, aShipped, ['PAID', 'PROCESSING', 'SHIPPED']);
  const aDelivered = await placeOrder(repository, [{ variantId: variantA, quantity: 1 }]);
  await moveOrder(repository, aDelivered, ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED']);

  // Seller A ineligible orders: PENDING, CANCELLED, RETURNED, REFUNDED.
  await placeOrder(repository, [{ variantId: variantA, quantity: 4 }]);
  const aCancelled = await placeOrder(repository, [{ variantId: variantA, quantity: 1 }]);
  await moveOrder(repository, aCancelled, ['CANCELLED']);
  const aReturned = await placeOrder(repository, [{ variantId: variantA, quantity: 2 }]);
  await moveOrder(repository, aReturned, ['PAID', 'PROCESSING', 'SHIPPED', 'RETURNED']);
  const aRefunded = await placeOrder(repository, [{ variantId: variantA, quantity: 1 }]);
  await moveOrder(repository, aRefunded, [
    'PAID',
    'PROCESSING',
    'SHIPPED',
    'RETURNED',
    'REFUNDED',
  ]);

  // Mixed order (A qty 1 + B qty 2), PAID: each seller settles only own line.
  const mixed = await placeOrder(repository, [
    { variantId: variantA, quantity: 1 },
    { variantId: variantB, quantity: 2 },
  ]);
  await moveOrder(repository, mixed, ['PAID']);

  // Seller B: 3×PAID + own 2 lines of mixed PAID = 7,500,000 eligible;
  // cancelled B order is excluded.
  const bPaid = await placeOrder(repository, [{ variantId: variantB, quantity: 3 }]);
  await moveOrder(repository, bPaid, ['PAID']);
  const bCancelled = await placeOrder(repository, [{ variantId: variantB, quantity: 1 }]);
  await moveOrder(repository, bCancelled, ['CANCELLED']);

  // Store-owned PAID order: no seller line, so no settlement for anyone.
  const storePaid = await placeOrder(repository, [{ variantId: variantStore, quantity: 2 }]);
  await moveOrder(repository, storePaid, ['PAID']);

  // Seller D: only ineligible sales (PENDING + CANCELLED).
  const variantD = await createProduct(repository, sellerD, 'd');
  await placeOrder(repository, [{ variantId: variantD, quantity: 1 }]);
  const dCancelled = await placeOrder(repository, [{ variantId: variantD, quantity: 1 }]);
  await moveOrder(repository, dCancelled, ['CANCELLED']);

  return { repository, sellerA, sellerB, sellerC, sellerD };
}

describe('D-205 Phase 5 — settlement generation', () => {
  it('creates one PENDING snapshot per seller with eligible sales, with integer math', async () => {
    const h = await harness();
    const result = await generateSellerSettlementsForPeriod(h.repository, {
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
    });
    assert.ok(result.ok);
    assert.equal(result.created.length, 2);
    assert.equal(result.existing.length, 0);

    const a = result.created.find((row) => row.sellerId === h.sellerA);
    const b = result.created.find((row) => row.sellerId === h.sellerB);
    assert.ok(a && b);
    assert.equal(result.created.some((row) => row.sellerId === h.sellerC), false);
    assert.equal(result.created.some((row) => row.sellerId === h.sellerD), false);

    // A: own lines only — 9,000,000 gross; 10% = 900,000; payable 8,100,000.
    assert.equal(a.grossAmount, 9_000_000);
    assert.equal(a.commissionRatePercent, DEFAULT_SELLER_COMMISSION_PERCENT);
    assert.equal(a.commissionAmount, 900_000);
    assert.equal(a.payableAmount, 8_100_000);
    assert.equal(a.commissionAmount + a.payableAmount, a.grossAmount);
    assert.equal(a.currency, 'IRT');
    assert.equal(a.status, 'PENDING');
    assert.equal(a.periodStart.getTime(), PERIOD_START.getTime());
    assert.equal(a.periodEnd.getTime(), PERIOD_END.getTime());
    assert.equal(a.reviewedBy, null);
    assert.equal(a.reviewedAt, null);
    assert.equal(a.rejectionReason, null);
    assert.equal(a.paidBy, null);
    assert.equal(a.paidAt, null);

    // B: own lines only (3×PAID + 2×mixed PAID) = 7,500,000; commission 750,000.
    assert.equal(b.grossAmount, 7_500_000);
    assert.equal(b.commissionAmount, 750_000);
    assert.equal(b.payableAmount, 6_750_000);
  });

  it('rounds the commission half-up at real order amounts', async () => {
    const repository = createMemoryRepository();
    const sellerOdd = await createSeller(repository, 'odd');
    const sellerTie = await createSeller(repository, 'tie');
    const variantOdd = await createProduct(repository, sellerOdd, 'odd', 123_457);
    const variantTie = await createProduct(repository, sellerTie, 'tie', 5);

    const oddOrder = await placeOrder(repository, [{ variantId: variantOdd, quantity: 1 }]);
    await moveOrder(repository, oddOrder, ['PAID']);
    const tieOrder = await placeOrder(repository, [{ variantId: variantTie, quantity: 1 }]);
    await moveOrder(repository, tieOrder, ['PAID']);

    const result = await generateSellerSettlementsForPeriod(repository, {
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
    });
    assert.ok(result.ok);
    const odd = result.created.find((row) => row.sellerId === sellerOdd);
    const tie = result.created.find((row) => row.sellerId === sellerTie);
    assert.ok(odd && tie);
    // 123,457 × 10 / 100 = 12,345.7 → 12,346; payable = 111,111.
    assert.equal(odd.commissionAmount, 12_346);
    assert.equal(odd.payableAmount, 111_111);
    // 5 × 10 / 100 = 0.5 → 1 (half-up); payable = 4.
    assert.equal(tie.commissionAmount, 1);
    assert.equal(tie.payableAmount, 4);
  });

  it('creates no settlement for a seller with no eligible sales', async () => {
    const h = await harness();
    const result = await generateSellerSettlementsForPeriod(h.repository, {
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
    });
    assert.ok(result.ok);
    const c = await listSellerOwnSettlements(h.repository, h.sellerC);
    const d = await listSellerOwnSettlements(h.repository, h.sellerD);
    assert.ok(c.ok && d.ok);
    assert.deepEqual(c.settlements, []);
    assert.deepEqual(d.settlements, []);
  });

  it('is idempotent for the same seller and period — no duplicate row', async () => {
    const h = await harness();
    const first = await generateSellerSettlementsForPeriod(h.repository, {
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
    });
    assert.ok(first.ok);
    assert.equal(first.created.length, 2);

    const second = await generateSellerSettlementsForPeriod(h.repository, {
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
    });
    assert.ok(second.ok);
    assert.equal(second.created.length, 0);
    assert.equal(second.existing.length, 2);
    assert.deepEqual(
      second.existing.map((row) => row.id).sort(),
      first.created.map((row) => row.id).sort(),
    );

    for (const sellerId of [h.sellerA, h.sellerB]) {
      const listed = await listSellerOwnSettlements(h.repository, sellerId);
      assert.ok(listed.ok);
      assert.equal(listed.settlements.length, 1);
    }
  });

  it('keeps the historical snapshot unchanged when the commission rate changes', async () => {
    const h = await harness();
    const first = await generateSellerSettlementsForPeriod(h.repository, {
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
    });
    assert.ok(first.ok);
    const originalA = first.created.find((row) => row.sellerId === h.sellerA);
    assert.ok(originalA);
    assert.equal(originalA.commissionRatePercent, 10);
    assert.equal(originalA.commissionAmount, 900_000);

    // Simulate changing the default rate (a later run with 25%) for the SAME
    // period: the existing row is returned untouched, not recomputed.
    const changedRateRun = await generateSellerSettlementsForPeriod(h.repository, {
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
      commissionRatePercent: 25,
    });
    assert.ok(changedRateRun.ok);
    assert.equal(changedRateRun.created.length, 0);
    const keptA = changedRateRun.existing.find((row) => row.sellerId === h.sellerA);
    assert.ok(keptA);
    assert.equal(keptA.id, originalA.id);
    assert.equal(keptA.commissionRatePercent, 10);
    assert.equal(keptA.commissionAmount, 900_000);
    assert.equal(keptA.payableAmount, 8_100_000);

    const stored = await readSellerOwnSettlement(h.repository, h.sellerA, originalA.id);
    assert.ok(stored.ok && stored.settlement);
    assert.equal(stored.settlement.commissionRatePercent, 10);
    assert.equal(stored.settlement.commissionAmount, 900_000);
  });

  it('applies the half-open period to orders.created_at (end exclusive)', async () => {
    const h = await harness();
    // The memory double stamps every placed order at 2026-03-01T00:00:00Z.
    const outside = await generateSellerSettlementsForPeriod(h.repository, {
      periodStart: EMPTY_PERIOD_START,
      periodEnd: EMPTY_PERIOD_END,
    });
    assert.ok(outside.ok);
    assert.equal(outside.created.length, 0);

    // A period whose end equals the order timestamp excludes it ([start, end)).
    const endAtOrder = await generateSellerSettlementsForPeriod(h.repository, {
      periodStart: new Date('2026-02-01T00:00:00.000Z'),
      periodEnd: new Date('2026-03-01T00:00:00.000Z'),
    });
    assert.ok(endAtOrder.ok);
    assert.equal(endAtOrder.created.length, 0);
  });

  it('rejects an invalid period or rate before reading or writing anything', async () => {
    const h = await harness();
    const badPeriod = await generateSellerSettlementsForPeriod(h.repository, {
      periodStart: PERIOD_END,
      periodEnd: PERIOD_START,
    });
    assert.equal(badPeriod.ok, false);
    assert.ok(!badPeriod.ok && badPeriod.code === 'VALIDATION_ERROR');
    assert.ok(!badPeriod.ok && badPeriod.message === SETTLEMENT_PERIOD_INVALID_MESSAGE);

    const badRate = await generateSellerSettlementsForPeriod(h.repository, {
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
      commissionRatePercent: 101,
    });
    assert.equal(badRate.ok, false);
    assert.ok(!badRate.ok && badRate.code === 'VALIDATION_ERROR');
    assert.ok(!badRate.ok && badRate.message === SETTLEMENT_RATE_INVALID_MESSAGE);

    const listed = await listSellerOwnSettlements(h.repository, h.sellerA);
    assert.ok(listed.ok);
    assert.deepEqual(listed.settlements, []);
  });
});

describe('D-205 Phase 5 — seller ownership of settlement reads', () => {
  it('keeps seller A and seller B isolated in history and detail reads', async () => {
    const h = await harness();
    const generated = await generateSellerSettlementsForPeriod(h.repository, {
      periodStart: PERIOD_START,
      periodEnd: PERIOD_END,
    });
    assert.ok(generated.ok);
    const settlementA = generated.created.find((row) => row.sellerId === h.sellerA);
    const settlementB = generated.created.find((row) => row.sellerId === h.sellerB);
    assert.ok(settlementA && settlementB);

    const listedA = await listSellerOwnSettlements(h.repository, h.sellerA);
    const listedB = await listSellerOwnSettlements(h.repository, h.sellerB);
    assert.ok(listedA.ok && listedB.ok);
    assert.deepEqual(listedA.settlements.map((row) => row.id), [settlementA.id]);
    assert.deepEqual(listedB.settlements.map((row) => row.id), [settlementB.id]);

    // A can read its own settlement; B's id answers null for A.
    const ownA = await readSellerOwnSettlement(h.repository, h.sellerA, settlementA.id);
    assert.ok(ownA.ok && ownA.settlement);
    assert.equal(ownA.settlement.id, settlementA.id);

    const bFromA = await readSellerOwnSettlement(h.repository, h.sellerA, settlementB.id);
    assert.ok(bFromA.ok);
    assert.equal(bFromA.settlement, null);

    const aFromB = await readSellerOwnSettlement(h.repository, h.sellerB, settlementA.id);
    assert.ok(aFromB.ok);
    assert.equal(aFromB.settlement, null);

    // Repository-level enforcement mirrors the future server-side reads.
    assert.equal(await h.repository.getSellerSettlement(h.sellerA, settlementB.id), null);
    assert.equal(await h.repository.getSellerSettlement(h.sellerB, settlementA.id), null);

    // A malformed id is a plain null without reaching the driver.
    const malformed = await readSellerOwnSettlement(h.repository, h.sellerA, 'not-a-uuid');
    assert.ok(malformed.ok);
    assert.equal(malformed.settlement, null);
  });
});
