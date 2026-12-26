import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { OrderStatus } from '@/db/schema';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import {
  ADMIN_SETTLEMENTS_READ_FAILED_MESSAGE,
  SELLER_SETTLEMENT_ACTOR_REQUIRED_MESSAGE,
  SELLER_SETTLEMENT_NOT_FOUND_MESSAGE,
  approveSellerSettlement,
  generateSellerSettlementsForPeriod,
  listAdminSellerSettlements,
  listSellerOwnSettlements,
  listSellerShopOptions,
  markSellerSettlementPaid,
  readSellerOwnSettlement,
  rejectSellerSettlement,
} from '@/server/services/seller-settlements';

/**
 * D-205 Phase 5 Step 2 — admin finance operations against the in-memory double.
 *
 * Proves the strict settlement transitions (only PENDING → APPROVED | REJECTED
 * and APPROVED → PAID), actor/timestamp recording, rejection-reason validation
 * (same 1..1000 validator as the other admin rejections), snapshot preservation,
 * admin ledger filtering with seller names, and that seller-scoped reads stay
 * isolated after admin actions.
 */

const PERIOD_START = new Date('2026-02-28T00:00:00.000Z');
const PERIOD_END = new Date('2026-03-02T00:00:00.000Z');
const PRICE = 1_500_000;
const SHIPPING_METHOD = DEFAULT_SHIPPING_METHOD_ID;

let phoneCursor = 0;

async function createSeller(repo: CommerceRepository, key: string): Promise<string> {
  phoneCursor += 1;
  const created = await repo.createSellerAccount({
    phone: `09120007${String(phoneCursor).padStart(3, '0')}`,
    passwordHash: hashSellerPassword(`password-${key}`),
    shopName: `فروشگاه ${key}`,
    slug: `finance-shop-${key}-${phoneCursor}`,
  });
  assert.ok(created);
  return created.sellerId;
}

async function createProduct(repo: CommerceRepository, sellerId: string, key: string): Promise<string> {
  const created = await repo.createProductGraph({
    product: {
      categoryId: 'cat-1',
      title: `محصول ${key}`,
      slug: `finance-${key}-${phoneCursor}`,
      basePrice: PRICE,
      discountPrice: null,
      descriptionRaw: 'توضیح آزمون مالی.',
      descriptionHtml: '<p>توضیح آزمون مالی.</p>',
      fabricType: 'کتان',
      season: 'تابستان',
      careInstructions: null,
      status: 'PUBLISHED',
      sellerId,
    },
    variants: [
      {
        sku: `FIN-${key}-${phoneCursor}`,
        colorName: 'مشکی',
        colorHex: '#111111',
        size: 'M',
        stockQuantity: 20,
        priceOverride: null,
      },
    ],
    images: [],
  });
  return created.variantIds[0] as string;
}

async function placePaidOrder(
  repo: CommerceRepository,
  variantId: string,
  quantity: number,
): Promise<string> {
  phoneCursor += 1;
  const placed = await repo.placeOrder({
    customer: {
      fullName: 'زهرا محمدی',
      phoneNumber: `0912112${String(phoneCursor).padStart(4, '0')}`,
      address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
      postalCode: '1999999999',
    },
    shippingAddress: 'تهران، خیابان ولیعصر، پلاک ۱۲',
    shippingMethodId: SHIPPING_METHOD,
    items: [{ variantId, quantity }],
    couponCode: null,
    paymentRefId: null,
    source: 'STOREFRONT',
  });
  assert.ok(placed.ok);
  const path: OrderStatus[] = ['PAID'];
  for (const status of path) {
    assert.equal(await repo.updateOrderStatus(placed.orderId, status, { source: 'PAYMENT_CALLBACK' }), true);
  }
  return placed.orderId;
}

interface Harness {
  repository: CommerceRepository;
  sellerA: string;
  sellerB: string;
  settlementA: { id: string; sellerId: string; grossAmount: number; commissionAmount: number; payableAmount: number; commissionRatePercent: number };
  settlementB: { id: string; sellerId: string; grossAmount: number; commissionAmount: number; payableAmount: number; commissionRatePercent: number };
}

async function harness(): Promise<Harness> {
  const repository = createMemoryRepository();
  const sellerA = await createSeller(repository, 'الف');
  const sellerB = await createSeller(repository, 'ب');
  const variantA = await createProduct(repository, sellerA, 'a');
  const variantB = await createProduct(repository, sellerB, 'b');
  await placePaidOrder(repository, variantA, 2); // A gross 3,000,000
  await placePaidOrder(repository, variantB, 1); // B gross 1,500,000
  const generated = await generateSellerSettlementsForPeriod(repository, {
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
  });
  assert.ok(generated.ok);
  const settlementA = generated.created.find((row) => row.sellerId === sellerA);
  const settlementB = generated.created.find((row) => row.sellerId === sellerB);
  assert.ok(settlementA && settlementB);
  return { repository, sellerA, sellerB, settlementA, settlementB };
}

describe('D-205 Phase 5 Step 2 — admin ledger reads', () => {
  it('lists every settlement with the seller shop name and applies status/seller filters', async () => {
    const h = await harness();
    const all = await listAdminSellerSettlements(h.repository);
    assert.ok(all.ok);
    assert.equal(all.rows.length, 2);
    assert.deepEqual(
      all.rows.map((row) => [row.sellerId, row.sellerShopName]).sort(),
      [
        [h.sellerA, 'فروشگاه الف'],
        [h.sellerB, 'فروشگاه ب'],
      ].sort(),
    );

    const pending = await listAdminSellerSettlements(h.repository, { status: 'PENDING' });
    assert.ok(pending.ok);
    assert.equal(pending.rows.length, 2);
    const paid = await listAdminSellerSettlements(h.repository, { status: 'PAID' });
    assert.ok(paid.ok);
    assert.equal(paid.rows.length, 0);

    const onlyA = await listAdminSellerSettlements(h.repository, { sellerId: h.sellerA });
    assert.ok(onlyA.ok);
    assert.deepEqual(onlyA.rows.map((row) => row.id), [h.settlementA.id]);
    const onlyB = await listAdminSellerSettlements(h.repository, {
      status: 'PENDING',
      sellerId: h.sellerB,
    });
    assert.ok(onlyB.ok);
    assert.deepEqual(onlyB.rows.map((row) => row.id), [h.settlementB.id]);

    const shops = await listSellerShopOptions(h.repository);
    assert.ok(shops.ok);
    assert.deepEqual(
      shops.shops.map((shop) => shop.shopName).sort(),
      ['فروشگاه الف', 'فروشگاه ب'].sort(),
    );
  });

  it('returns fixed messages when the repository reads fail', async () => {
    const h = await harness();
    const failingList = {
      ...h.repository,
      listSellerSettlementsForAdmin: async () => {
        throw new Error('postgresql://user:secret@host/db');
      },
    };
    const rows = await listAdminSellerSettlements(failingList);
    assert.equal(rows.ok, false);
    if (!rows.ok) {
      assert.equal(rows.message, ADMIN_SETTLEMENTS_READ_FAILED_MESSAGE);
      assert.doesNotMatch(rows.message, /postgresql:\/\/|secret/);
    }
    const failingShops = {
      ...h.repository,
      listSellerShops: async () => {
        throw new Error('convert failed');
      },
    };
    const shops = await listSellerShopOptions(failingShops);
    assert.equal(shops.ok, false);
    if (!shops.ok) {
      assert.equal(shops.message, ADMIN_SETTLEMENTS_READ_FAILED_MESSAGE);
    }
  });
});

describe('D-205 Phase 5 Step 2 — strict admin transitions', () => {
  it('approves PENDING → APPROVED with reviewer/time and leaves the snapshot untouched', async () => {
    const h = await harness();
    const now = new Date('2026-03-05T10:00:00.000Z');
    const approved = await approveSellerSettlement(h.repository, {
      settlementId: h.settlementA.id,
      reviewedBy: 'owner',
      now,
    });
    assert.ok(approved.ok);
    assert.equal(approved.settlement.status, 'APPROVED');
    assert.equal(approved.settlement.reviewedBy, 'owner');
    assert.equal(approved.settlement.reviewedAt?.getTime(), now.getTime());
    assert.equal(approved.settlement.rejectionReason, null);
    assert.equal(approved.settlement.paidBy, null);
    assert.equal(approved.settlement.paidAt, null);
    // Snapshot amounts, rate, period and currency are immutable.
    assert.equal(approved.settlement.grossAmount, h.settlementA.grossAmount);
    assert.equal(approved.settlement.commissionAmount, h.settlementA.commissionAmount);
    assert.equal(approved.settlement.payableAmount, h.settlementA.payableAmount);
    assert.equal(approved.settlement.commissionRatePercent, h.settlementA.commissionRatePercent);
    assert.equal(approved.settlement.currency, 'IRT');
    assert.equal(approved.settlement.periodStart.getTime(), PERIOD_START.getTime());
    assert.equal(approved.settlement.periodEnd.getTime(), PERIOD_END.getTime());

    const read = await h.repository.getSellerSettlementById(h.settlementA.id);
    assert.equal(read?.status, 'APPROVED');
    assert.equal(read?.reviewedBy, 'owner');
  });

  it('rejects PENDING → REJECTED only with a valid 1..1000 character reason', async () => {
    const h = await harness();
    const now = new Date('2026-03-05T11:00:00.000Z');

    for (const [reason, expected] of [
      ['', 'دلیل رد را وارد کنید.'],
      ['   ', 'دلیل رد را وارد کنید.'],
      ['x'.repeat(1001), 'دلیل رد بیش از ۱۰۰۰ نویسه است.'],
    ] as const) {
      const invalid = await rejectSellerSettlement(h.repository, {
        settlementId: h.settlementA.id,
        reviewedBy: 'owner',
        reason,
        now,
      });
      assert.equal(invalid.ok, false, JSON.stringify(reason.slice(0, 10)));
      if (!invalid.ok) {
        assert.equal(invalid.code, 'VALIDATION_ERROR');
        assert.equal(invalid.message, expected);
      }
      // A refused rejection changes nothing.
      const still = await h.repository.getSellerSettlementById(h.settlementA.id);
      assert.equal(still?.status, 'PENDING');
    }

    const rejected = await rejectSellerSettlement(h.repository, {
      settlementId: h.settlementA.id,
      reviewedBy: '  owner  ',
      reason: '  مبلغ با سفارش هم‌خوان نبود  ',
      now,
    });
    assert.ok(rejected.ok);
    assert.equal(rejected.settlement.status, 'REJECTED');
    assert.equal(rejected.settlement.reviewedBy, 'owner');
    assert.equal(rejected.settlement.reviewedAt?.getTime(), now.getTime());
    assert.equal(rejected.settlement.rejectionReason, 'مبلغ با سفارش هم‌خوان نبود');
    assert.equal(rejected.settlement.paidAt, null);
    assert.equal(rejected.settlement.grossAmount, h.settlementA.grossAmount);
    assert.equal(rejected.settlement.commissionAmount, h.settlementA.commissionAmount);
    assert.equal(rejected.settlement.payableAmount, h.settlementA.payableAmount);
  });

  it('marks APPROVED → PAID only, preserves the reviewer, and records payer/time', async () => {
    const h = await harness();
    const approvedAt = new Date('2026-03-05T12:00:00.000Z');
    const paidAt = new Date('2026-03-06T09:00:00.000Z');

    // Direct PENDING → PAID is refused.
    const tooEarly = await markSellerSettlementPaid(h.repository, {
      settlementId: h.settlementA.id,
      paidBy: 'owner',
      now: paidAt,
    });
    assert.equal(tooEarly.ok, false);
    if (!tooEarly.ok) assert.equal(tooEarly.code, 'ILLEGAL_TRANSITION');
    assert.equal((await h.repository.getSellerSettlementById(h.settlementA.id))?.status, 'PENDING');

    const approved = await approveSellerSettlement(h.repository, {
      settlementId: h.settlementA.id,
      reviewedBy: 'owner',
      now: approvedAt,
    });
    assert.ok(approved.ok);

    const paid = await markSellerSettlementPaid(h.repository, {
      settlementId: h.settlementA.id,
      paidBy: 'owner-2',
      now: paidAt,
    });
    assert.ok(paid.ok);
    assert.equal(paid.settlement.status, 'PAID');
    assert.equal(paid.settlement.paidBy, 'owner-2');
    assert.equal(paid.settlement.paidAt?.getTime(), paidAt.getTime());
    assert.equal(paid.settlement.reviewedBy, 'owner');
    assert.equal(paid.settlement.reviewedAt?.getTime(), approvedAt.getTime());
    assert.equal(paid.settlement.grossAmount, h.settlementA.grossAmount);
    assert.equal(paid.settlement.payableAmount, h.settlementA.payableAmount);
  });

  it('rejects every transition outside PENDING → APPROVED|REJECTED and APPROVED → PAID', async () => {
    const h = await harness();
    const now = new Date('2026-03-07T08:00:00.000Z');

    // B: PENDING → APPROVED, then every other move from APPROVED is illegal except PAID.
    const approvedB = await approveSellerSettlement(h.repository, {
      settlementId: h.settlementB.id,
      reviewedBy: 'owner',
      now,
    });
    assert.ok(approvedB.ok);

    const approveAgain = await approveSellerSettlement(h.repository, {
      settlementId: h.settlementB.id,
      reviewedBy: 'owner',
      now,
    });
    assert.equal(approveAgain.ok, false);
    if (!approveAgain.ok) assert.equal(approveAgain.code, 'ILLEGAL_TRANSITION');

    const rejectApproved = await rejectSellerSettlement(h.repository, {
      settlementId: h.settlementB.id,
      reviewedBy: 'owner',
      reason: 'دلیل',
      now,
    });
    assert.equal(rejectApproved.ok, false);
    if (!rejectApproved.ok) assert.equal(rejectApproved.code, 'ILLEGAL_TRANSITION');

    const paidB = await markSellerSettlementPaid(h.repository, {
      settlementId: h.settlementB.id,
      paidBy: 'owner',
      now,
    });
    assert.ok(paidB.ok);

    for (const attempt of [
      approveSellerSettlement(h.repository, { settlementId: h.settlementB.id, reviewedBy: 'owner', now }),
      rejectSellerSettlement(h.repository, {
        settlementId: h.settlementB.id,
        reviewedBy: 'owner',
        reason: 'دلیل',
        now,
      }),
      markSellerSettlementPaid(h.repository, { settlementId: h.settlementB.id, paidBy: 'owner', now }),
    ]) {
      const result = await attempt;
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, 'ILLEGAL_TRANSITION');
    }

    // A: PENDING → REJECTED then no further move.
    const rejectedA = await rejectSellerSettlement(h.repository, {
      settlementId: h.settlementA.id,
      reviewedBy: 'owner',
      reason: 'دلیل رد',
      now,
    });
    assert.ok(rejectedA.ok);
    for (const attempt of [
      approveSellerSettlement(h.repository, { settlementId: h.settlementA.id, reviewedBy: 'owner', now }),
      rejectSellerSettlement(h.repository, {
        settlementId: h.settlementA.id,
        reviewedBy: 'owner',
        reason: 'دلیل دیگر',
        now,
      }),
      markSellerSettlementPaid(h.repository, { settlementId: h.settlementA.id, paidBy: 'owner', now }),
    ]) {
      const result = await attempt;
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, 'ILLEGAL_TRANSITION');
    }
  });

  it('refuses unknown/malformed ids and an empty actor; repository guards stale status', async () => {
    const h = await harness();
    const now = new Date('2026-03-07T09:00:00.000Z');

    for (const settlementId of [
      '00000000-0000-4000-8000-000000000000',
      'not-a-uuid',
    ]) {
      const result = await approveSellerSettlement(h.repository, {
        settlementId,
        reviewedBy: 'owner',
        now,
      });
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.code, 'NOT_FOUND');
        assert.equal(result.message, SELLER_SETTLEMENT_NOT_FOUND_MESSAGE);
      }
    }

    const noActor = await approveSellerSettlement(h.repository, {
      settlementId: h.settlementA.id,
      reviewedBy: '   ',
      now,
    });
    assert.equal(noActor.ok, false);
    if (!noActor.ok) {
      assert.equal(noActor.code, 'VALIDATION_ERROR');
      assert.equal(noActor.message, SELLER_SETTLEMENT_ACTOR_REQUIRED_MESSAGE);
    }

    // Repository-level conditional updates write nothing on a wrong `from` status.
    assert.equal(
      await h.repository.markSellerSettlementPaid(h.settlementA.id, 'owner', now),
      null,
    );
    assert.equal((await h.repository.getSellerSettlementById(h.settlementA.id))?.status, 'PENDING');

    assert.ok(
      (
        await approveSellerSettlement(h.repository, {
          settlementId: h.settlementA.id,
          reviewedBy: 'owner',
          now,
        })
      ).ok,
    );
    assert.equal(await h.repository.approveSellerSettlement(h.settlementA.id, 'owner', now), null);
    assert.equal(
      await h.repository.rejectSellerSettlement(h.settlementA.id, 'owner', now, 'دلیل'),
      null,
    );
    assert.equal((await h.repository.getSellerSettlementById(h.settlementA.id))?.status, 'APPROVED');
  });
});

describe('D-205 Phase 5 Step 2 — seller isolation stays intact', () => {
  it('never exposes another seller’s settlement after admin actions', async () => {
    const h = await harness();
    const now = new Date('2026-03-08T08:00:00.000Z');
    assert.ok(
      (
        await approveSellerSettlement(h.repository, {
          settlementId: h.settlementA.id,
          reviewedBy: 'owner',
          now,
        })
      ).ok,
    );
    assert.ok(
      (
        await rejectSellerSettlement(h.repository, {
          settlementId: h.settlementB.id,
          reviewedBy: 'owner',
          reason: 'دلیل رد',
          now,
        })
      ).ok,
    );

    const listedA = await listSellerOwnSettlements(h.repository, h.sellerA);
    const listedB = await listSellerOwnSettlements(h.repository, h.sellerB);
    assert.ok(listedA.ok && listedB.ok);
    assert.deepEqual(listedA.settlements.map((row) => row.id), [h.settlementA.id]);
    assert.deepEqual(listedB.settlements.map((row) => row.id), [h.settlementB.id]);

    const bFromA = await readSellerOwnSettlement(h.repository, h.sellerA, h.settlementB.id);
    assert.ok(bFromA.ok);
    assert.equal(bFromA.settlement, null);
    const aFromB = await readSellerOwnSettlement(h.repository, h.sellerB, h.settlementA.id);
    assert.ok(aFromB.ok);
    assert.equal(aFromB.settlement, null);
  });
});
