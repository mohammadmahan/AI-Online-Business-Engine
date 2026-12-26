import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createMemoryRepository, type MemoryRepositorySeed } from '@/server/repository-memory';
import {
  clearSellerCommissionPercent,
  setSellerCommissionPercent,
} from '@/server/services/seller-commissions';
import {
  generateSellerSettlementsForPeriod,
  listSellerOwnSettlements,
} from '@/server/services/seller-settlements';

/**
 * D-205 per-seller commission rates at settlement generation time.
 *
 * Uses seeded in-memory orders in three distinct periods:
 *  - a seller with an individual override (15%) gets that snapshot rate;
 *  - a seller with no override gets the global default (10%);
 *  - changing a rate after generation leaves existing snapshots untouched and
 *    the NEXT generation uses the new rate;
 *  - clearing the override restores the 10% default for future generations.
 * Eligibility, rounding and payable math are unchanged.
 */

const SELLER_A = '11111111-1111-4111-8111-111111111111';
const SELLER_B = '22222222-2222-4222-8222-222222222222';

const P1_START = new Date('2026-01-01T00:00:00.000Z');
const P1_END = new Date('2026-01-15T00:00:00.000Z');
const P2_START = new Date('2026-02-01T00:00:00.000Z');
const P2_END = new Date('2026-02-15T00:00:00.000Z');
const P3_START = new Date('2026-03-01T00:00:00.000Z');
const P3_END = new Date('2026-03-15T00:00:00.000Z');

let orderCursor = 0;

function seedOrder(
  sellerId: string,
  quantity: number,
  unitPrice: number,
  createdAt: Date,
): NonNullable<MemoryRepositorySeed['orders']>[number] {
  orderCursor += 1;
  const id = `00000000-0000-4000-8000-${String(orderCursor).padStart(12, '0')}`;
  return {
    id,
    customerName: 'مشتری آزمون',
    customerPhone: `091200000${String(orderCursor).padStart(2, '0')}`,
    postalCode: '1999999999',
    status: 'PAID',
    totalAmount: quantity * unitPrice,
    discountAmount: 0,
    shippingAmount: 0,
    trackingCode: null,
    shippingAddress: 'تهران',
    paymentRefId: null,
    createdAt,
    items: [
      {
        sku: `SKU-${orderCursor}`,
        productTitle: 'محصول آزمون',
        size: 'M',
        colorName: 'مشکی',
        quantity,
        unitPrice,
        sellerId,
      },
    ],
  };
}

function buildRepository() {
  orderCursor = 0;
  return createMemoryRepository({
    sellers: [
      {
        sellerId: SELLER_A,
        userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        phone: '09129993001',
        shopName: 'فروشگاه نرخ اختصاصی',
        slug: 'commission-rate-a',
        status: 'ACTIVE',
        commissionPercent: 15,
      },
      {
        sellerId: SELLER_B,
        userId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        phone: '09129993002',
        shopName: 'فروشگاه نرخ پیش‌فرض',
        slug: 'commission-rate-b',
        status: 'ACTIVE',
        commissionPercent: null,
      },
    ],
    orders: [
      // Period 1: A gross 2,000,000; B gross 555,555.
      seedOrder(SELLER_A, 2, 1_000_000, new Date('2026-01-10T12:00:00.000Z')),
      seedOrder(SELLER_B, 1, 555_555, new Date('2026-01-10T12:00:00.000Z')),
      // Period 2: A gross 1,000,000; B gross 1,111,110.
      seedOrder(SELLER_A, 1, 1_000_000, new Date('2026-02-10T12:00:00.000Z')),
      seedOrder(SELLER_B, 2, 555_555, new Date('2026-02-10T12:00:00.000Z')),
      // Period 3: A gross 3,000,000; B gross 555,555.
      seedOrder(SELLER_A, 3, 1_000_000, new Date('2026-03-10T12:00:00.000Z')),
      seedOrder(SELLER_B, 1, 555_555, new Date('2026-03-10T12:00:00.000Z')),
    ],
  });
}

function snapshotOf(row: {
  id: string;
  commissionRatePercent: number;
  commissionAmount: number;
  payableAmount: number;
  grossAmount: number;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    grossAmount: row.grossAmount,
    commissionRatePercent: row.commissionRatePercent,
    commissionAmount: row.commissionAmount,
    payableAmount: row.payableAmount,
    updatedAt: row.updatedAt.toISOString(),
  };
}

describe('D-205 settlement generation with per-seller commission rates', () => {
  it('uses the seller override (15%) and the global default (10%) for different sellers', async () => {
    const repo = buildRepository();
    const generated = await generateSellerSettlementsForPeriod(repo, {
      periodStart: P1_START,
      periodEnd: P1_END,
    });
    assert.ok(generated.ok);
    assert.equal(generated.created.length, 2);
    const a = generated.created.find((row) => row.sellerId === SELLER_A);
    const b = generated.created.find((row) => row.sellerId === SELLER_B);
    assert.ok(a && b);

    assert.equal(a.grossAmount, 2_000_000);
    assert.equal(a.commissionRatePercent, 15);
    assert.equal(a.commissionAmount, 300_000);
    assert.equal(a.payableAmount, 1_700_000);

    // 555,555 × 10% = 55,555.5 → round-half-up 55,556; payable 499,999.
    assert.equal(b.grossAmount, 555_555);
    assert.equal(b.commissionRatePercent, 10);
    assert.equal(b.commissionAmount, 55_556);
    assert.equal(b.payableAmount, 499_999);
    assert.equal(a.currency, 'IRT');
  });

  it('leaves existing snapshots untouched when a rate changes and uses the new rate next time', async () => {
    const repo = buildRepository();
    const first = await generateSellerSettlementsForPeriod(repo, {
      periodStart: P1_START,
      periodEnd: P1_END,
    });
    assert.ok(first.ok);
    const originalA = first.created.find((row) => row.sellerId === SELLER_A);
    const originalB = first.created.find((row) => row.sellerId === SELLER_B);
    assert.ok(originalA && originalB);
    const beforeA = snapshotOf(originalA);
    const beforeB = snapshotOf(originalB);

    const changed = await setSellerCommissionPercent(repo, {
      sellerId: SELLER_A,
      commissionPercent: 20,
    });
    assert.ok(changed.ok);

    // Re-running the same period never rewrites the stored 15%/10% snapshots.
    const replay = await generateSellerSettlementsForPeriod(repo, {
      periodStart: P1_START,
      periodEnd: P1_END,
    });
    assert.ok(replay.ok);
    assert.equal(replay.created.length, 0);
    assert.equal(replay.existing.length, 2);
    assert.deepEqual(
      snapshotOf(replay.existing.find((row) => row.sellerId === SELLER_A)!),
      beforeA,
    );
    assert.deepEqual(
      snapshotOf(replay.existing.find((row) => row.sellerId === SELLER_B)!),
      beforeB,
    );

    // The NEXT period uses A's new 20% override; B still falls back to 10%.
    const second = await generateSellerSettlementsForPeriod(repo, {
      periodStart: P2_START,
      periodEnd: P2_END,
    });
    assert.ok(second.ok);
    const a2 = second.created.find((row) => row.sellerId === SELLER_A);
    const b2 = second.created.find((row) => row.sellerId === SELLER_B);
    assert.ok(a2 && b2);
    assert.equal(a2.commissionRatePercent, 20);
    assert.equal(a2.grossAmount, 1_000_000);
    assert.equal(a2.commissionAmount, 200_000);
    assert.equal(a2.payableAmount, 800_000);
    assert.equal(b2.commissionRatePercent, 10);
    assert.equal(b2.grossAmount, 1_111_110);
    assert.equal(b2.commissionAmount, 111_111);
    assert.equal(b2.payableAmount, 999_999);

    // Period 1 snapshots are STILL the old 15%/10% rows, unchanged.
    const ownA = await listSellerOwnSettlements(repo, SELLER_A);
    const ownB = await listSellerOwnSettlements(repo, SELLER_B);
    assert.ok(ownA.ok && ownB.ok);
    const storedA1 = ownA.settlements.find((row) => row.id === originalA.id);
    const storedB1 = ownB.settlements.find((row) => row.id === originalB.id);
    assert.ok(storedA1 && storedB1);
    assert.deepEqual(snapshotOf(storedA1), beforeA);
    assert.deepEqual(snapshotOf(storedB1), beforeB);
    assert.equal(storedA1.commissionRatePercent, 15);
    assert.equal(storedA1.commissionAmount, 300_000);
  });

  it('clearing the override restores the global 10% default for future generations only', async () => {
    const repo = buildRepository();
    const first = await generateSellerSettlementsForPeriod(repo, {
      periodStart: P1_START,
      periodEnd: P1_END,
    });
    assert.ok(first.ok);
    const originalA = first.created.find((row) => row.sellerId === SELLER_A);
    assert.ok(originalA);
    assert.equal(originalA.commissionRatePercent, 15);
    const beforeA = snapshotOf(originalA);

    const cleared = await clearSellerCommissionPercent(repo, { sellerId: SELLER_A });
    assert.ok(cleared.ok);
    assert.equal(cleared.setting.commissionPercent, null);
    assert.equal(cleared.effectiveCommissionPercent, 10);

    // The already-generated period-1 snapshot stays at 15%.
    const stillOld = await listSellerOwnSettlements(repo, SELLER_A);
    assert.ok(stillOld.ok);
    const storedA1 = stillOld.settlements.find((row) => row.id === originalA.id);
    assert.ok(storedA1);
    assert.deepEqual(snapshotOf(storedA1), beforeA);
    assert.equal(storedA1.commissionRatePercent, 15);

    // The next generation uses the fallback 10% again.
    const second = await generateSellerSettlementsForPeriod(repo, {
      periodStart: P2_START,
      periodEnd: P2_END,
    });
    assert.ok(second.ok);
    const a2 = second.created.find((row) => row.sellerId === SELLER_A);
    assert.ok(a2);
    assert.equal(a2.grossAmount, 1_000_000);
    assert.equal(a2.commissionRatePercent, 10);
    assert.equal(a2.commissionAmount, 100_000);
    assert.equal(a2.payableAmount, 900_000);

    const third = await generateSellerSettlementsForPeriod(repo, {
      periodStart: P3_START,
      periodEnd: P3_END,
    });
    assert.ok(third.ok);
    const a3 = third.created.find((row) => row.sellerId === SELLER_A);
    const b3 = third.created.find((row) => row.sellerId === SELLER_B);
    assert.ok(a3 && b3);
    assert.equal(a3.commissionRatePercent, 10);
    assert.equal(a3.grossAmount, 3_000_000);
    assert.equal(a3.commissionAmount, 300_000);
    assert.equal(a3.payableAmount, 2_700_000);
    assert.equal(b3.commissionRatePercent, 10);
    assert.equal(b3.commissionAmount, 55_556);

    // Period 1 snapshot survived the rate change + clear.
    const finalA = await listSellerOwnSettlements(repo, SELLER_A);
    assert.ok(finalA.ok);
    const finalStoredA1 = finalA.settlements.find((row) => row.id === originalA.id);
    assert.ok(finalStoredA1);
    assert.deepEqual(snapshotOf(finalStoredA1), beforeA);
  });
});
