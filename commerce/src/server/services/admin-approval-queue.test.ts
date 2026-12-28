import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { hashSellerPassword } from '@/server/auth/seller-auth';
import { maskIranianIban } from '@/lib/seller-payout-requests';
import type { CommerceRepository, NewProductGraph, SellerSettlementRecord } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import { loadAdminApprovalQueue } from '@/server/services/admin-approval-queue';
import {
  completeSellerPayoutRequest,
  createSellerPayoutRequest,
  rejectSellerPayoutRequest,
} from '@/server/services/seller-payout-requests';

/**
 * B-02 — the combined `/admin/approvals` queue covers EVERY pending request:
 * product approvals (including a PENDING row on a store-owned product, which
 * previously vanished) and REQUESTED payout requests. COMPLETED / REJECTED
 * payouts do not count as pending, counts match the listed rows, and the
 * payout list payload carries only the masked IBAN.
 */

const VALID_IBAN = 'IR820540102680020817909002';
const ACTOR = 'owner';

let cursor = 0;
let periodCursor = 0;

async function createSeller(repo: CommerceRepository, key: string): Promise<string> {
  cursor += 1;
  const created = await repo.createSellerAccount({
    phone: `09120008${String(cursor).padStart(3, '0')}`,
    passwordHash: hashSellerPassword(`approval-queue-${key}`),
    shopName: `فروشگاه صف ${key}`,
    slug: `approval-queue-shop-${key}-${cursor}`,
  });
  assert.ok(created, `seller ${key} must be created`);
  return created.sellerId;
}

async function approvedSettlement(
  repo: CommerceRepository,
  sellerId: string,
  grossAmount: number,
): Promise<SellerSettlementRecord> {
  periodCursor += 1;
  const periodStart = new Date(
    Date.UTC(2026, 5, 1) + periodCursor * 2 * 24 * 60 * 60 * 1000,
  );
  const periodEnd = new Date(periodStart.getTime() + 24 * 60 * 60 * 1000);
  const created = await repo.createSellerSettlementIfAbsent({
    sellerId,
    periodStart,
    periodEnd,
    grossAmount,
    commissionRatePercent: 10,
    commissionAmount: Math.floor(grossAmount / 10),
    payableAmount: grossAmount - Math.floor(grossAmount / 10),
    currency: 'IRT',
  });
  assert.equal(created.created, true);
  const approved = await repo.approveSellerSettlement(
    created.settlement.id,
    ACTOR,
    new Date('2026-06-20T09:00:00.000Z'),
  );
  assert.ok(approved);
  return approved;
}

async function pendingApproval(
  repo: CommerceRepository,
  options: { sellerId: string | null; key: string },
): Promise<{ productId: string; approvalId: string }> {
  const graph: NewProductGraph = {
    product: {
      categoryId: 'cat-1',
      title: `محصول ${options.key}`,
      slug: `approval-queue-${options.key}`,
      basePrice: 1_200_000,
      discountPrice: null,
      descriptionRaw: 'توضیح محصول.',
      descriptionHtml: '<p>توضیح محصول.</p>',
      fabricType: 'کتان',
      season: 'تابستان',
      careInstructions: null,
      status: 'DRAFT',
      sellerId: options.sellerId,
    },
    variants: [
      {
        sku: `AQ-${options.key}`,
        colorName: 'مشکی',
        colorHex: '#111111',
        size: 'M',
        stockQuantity: 4,
        priceOverride: null,
      },
    ],
    images: [],
  };
  const created = await repo.createProductGraph(graph);
  const approval = await repo.createProductApproval({
    productId: created.productId,
    action: 'CREATE',
    payload: null,
  });
  assert.ok(approval);
  return { productId: created.productId, approvalId: approval.id };
}

describe('B-02 — combined approval queue data', () => {
  it('lists product approvals (store-owned included) and REQUESTED payouts with matching counts', async () => {
    const repo = createMemoryRepository();
    const sellerA = await createSeller(repo, 'الف');
    const sellerB = await createSeller(repo, 'ب');

    const sellerProduct = await pendingApproval(repo, { sellerId: sellerA, key: 'seller' });
    const storeProduct = await pendingApproval(repo, { sellerId: null, key: 'store' });

    const requestedSettlement = await approvedSettlement(repo, sellerA, 1_000_000);
    const requested = await createSellerPayoutRequest(repo, {
      sellerId: sellerA,
      settlementId: requestedSettlement.id,
      iban: VALID_IBAN,
      note: null,
    });
    assert.ok(requested.ok);

    // COMPLETED request — must not count as pending.
    const completedSettlement = await approvedSettlement(repo, sellerB, 2_000_000);
    const completedSeed = await createSellerPayoutRequest(repo, {
      sellerId: sellerB,
      settlementId: completedSettlement.id,
      iban: VALID_IBAN,
      note: null,
    });
    assert.ok(completedSeed.ok);
    const completed = await completeSellerPayoutRequest(repo, {
      requestId: completedSeed.request.id,
      completedBy: ACTOR,
    });
    assert.ok(completed.ok);

    // REJECTED request — must not count as pending either.
    const rejectedSettlement = await approvedSettlement(repo, sellerA, 500_000);
    const rejectedSeed = await createSellerPayoutRequest(repo, {
      sellerId: sellerA,
      settlementId: rejectedSettlement.id,
      iban: VALID_IBAN,
      note: null,
    });
    assert.ok(rejectedSeed.ok);
    const rejected = await rejectSellerPayoutRequest(repo, {
      requestId: rejectedSeed.request.id,
      reviewedBy: ACTOR,
      reason: 'دلیل آزمون',
    });
    assert.ok(rejected.ok);

    const queue = await loadAdminApprovalQueue(repo);
    assert.equal(queue.productsFailed, false);
    assert.equal(queue.payoutsFailed, false);
    assert.deepEqual(queue.counts, { products: 2, payouts: 1, total: 3 });

    assert.equal(queue.productApprovals.length, 2);
    const listedSellerProduct = queue.productApprovals.find(
      (item) => item.approval.id === sellerProduct.approvalId,
    );
    assert.ok(listedSellerProduct);
    assert.equal(listedSellerProduct.seller?.shopName, 'فروشگاه صف الف');
    const listedStoreProduct = queue.productApprovals.find(
      (item) => item.approval.id === storeProduct.approvalId,
    );
    assert.ok(listedStoreProduct, 'store-owned pending approval must be listed');
    assert.equal(listedStoreProduct.seller, null);

    assert.equal(queue.payoutRequests.length, 1);
    const payout = queue.payoutRequests[0];
    assert.ok(payout);
    assert.equal(payout.id, requested.request.id);
    assert.equal(payout.status, 'REQUESTED');
    assert.equal(payout.sellerShopName, 'فروشگاه صف الف');
    assert.equal(payout.settlementPayableAmount, 900_000);
    assert.equal(payout.ibanMasked, maskIranianIban(VALID_IBAN));
    assert.equal('iban' in payout, false);
    assert.equal(JSON.stringify(queue).includes(VALID_IBAN), false);
    assert.equal(queue.payoutRequests.some((row) => row.id === completedSeed.request.id), false);
    assert.equal(queue.payoutRequests.some((row) => row.id === rejectedSeed.request.id), false);
  });

  it('returns zero counts and empty lists when nothing is pending', async () => {
    const repo = createMemoryRepository();
    const queue = await loadAdminApprovalQueue(repo);
    assert.equal(queue.productsFailed, false);
    assert.equal(queue.payoutsFailed, false);
    assert.deepEqual(queue.counts, { products: 0, payouts: 0, total: 0 });
    assert.deepEqual(queue.productApprovals, []);
    assert.deepEqual(queue.payoutRequests, []);
  });

  it('keeps product approvals visible when the payout read fails, and vice versa', async () => {
    const repo = createMemoryRepository();
    const seller = await createSeller(repo, 'ج');
    await pendingApproval(repo, { sellerId: seller, key: 'keep-visible' });

    const payoutFails = {
      ...repo,
      listAdminSellerPayoutRequests: async () => {
        throw new Error('payout read failed');
      },
    } as CommerceRepository;
    const whenPayoutFails = await loadAdminApprovalQueue(payoutFails);
    assert.equal(whenPayoutFails.productsFailed, false);
    assert.equal(whenPayoutFails.payoutsFailed, true);
    assert.equal(whenPayoutFails.counts.products, 1);
    assert.equal(whenPayoutFails.counts.payouts, 0);

    const productFails = {
      ...repo,
      listPendingProductApprovals: async () => {
        throw new Error('product read failed');
      },
    } as CommerceRepository;
    const whenProductFails = await loadAdminApprovalQueue(productFails);
    assert.equal(whenProductFails.productsFailed, true);
    assert.equal(whenProductFails.payoutsFailed, false);
    assert.equal(whenProductFails.counts.products, 0);
    assert.equal(whenProductFails.counts.payouts, 0);
  });
});
