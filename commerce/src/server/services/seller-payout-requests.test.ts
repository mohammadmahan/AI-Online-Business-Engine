import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  PAYOUT_ACTIVE_REQUEST_EXISTS_MESSAGE,
  PAYOUT_COMPLETE_SETTLEMENT_NOT_APPROVED_MESSAGE,
  PAYOUT_REJECT_SETTLEMENT_NOT_APPROVED_MESSAGE,
  PAYOUT_REQUEST_NOT_FOUND_MESSAGE,
  PAYOUT_SETTLEMENT_NOT_APPROVED_MESSAGE,
  PAYOUT_SETTLEMENT_NOT_FOUND_MESSAGE,
  completeSellerPayoutRequest,
  createSellerPayoutRequest,
  getSellerPayoutRequestForAdminActionView,
  listAdminSellerPayoutRequests,
  listPendingAdminSellerPayoutRequests,
  listSellerOwnPayoutRequests,
  rejectSellerPayoutRequest,
} from '@/server/services/seller-payout-requests';
import {
  SELLER_SETTLEMENT_ACTIVE_PAYOUT_REQUEST_MESSAGE,
  markSellerSettlementPaid,
} from '@/server/services/seller-settlements';
import { createMemoryRepository } from '@/server/repository-memory';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository, SellerSettlementRecord } from '@/server/repository';
import type { SellerSettlementStatus } from '@/lib/seller-settlements';

/**
 * D-205 Phase 6 Step 1 — payout-request service rules against the in-memory
 * repository: ownership, APPROVED-only creation, one active request, IBAN
 * validation, admin reject/complete transitions and the atomic completion
 * contract (request COMPLETED + settlement PAID or neither).
 */

const VALID_IBAN_A = 'IR820540102680020817909002';
const VALID_IBAN_B = 'IR550540102680020817909003';
const ACTOR = 'owner';

let phoneCursor = 0;
let periodCursor = 0;

async function createSeller(repo: CommerceRepository, key: string): Promise<string> {
  phoneCursor += 1;
  const created = await repo.createSellerAccount({
    phone: `09120007${String(phoneCursor).padStart(3, '0')}`,
    passwordHash: hashSellerPassword(`payout-${key}`),
    shopName: `فروشگاه پرداخت ${key}`,
    slug: `payout-shop-${key}-${phoneCursor}`,
  });
  assert.ok(created, `seller ${key} must be created`);
  return created.sellerId;
}

const BASE_PERIOD = new Date('2026-04-01T00:00:00.000Z').getTime();

async function createSettlement(
  repo: CommerceRepository,
  sellerId: string,
  status: SellerSettlementStatus,
  grossAmount = 1_000_000,
): Promise<SellerSettlementRecord> {
  periodCursor += 1;
  const periodStart = new Date(BASE_PERIOD + periodCursor * 2 * 24 * 60 * 60 * 1000);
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
  const id = created.settlement.id;
  const reviewedAt = new Date('2026-04-20T09:00:00.000Z');
  if (status === 'PENDING') {
    return created.settlement;
  }
  if (status === 'REJECTED') {
    const rejected = await repo.rejectSellerSettlement(
      id,
      ACTOR,
      reviewedAt,
      'دلیل رد تسویه',
    );
    assert.ok(rejected);
    return rejected;
  }
  const approved = await repo.approveSellerSettlement(id, ACTOR, reviewedAt);
  assert.ok(approved);
  if (status === 'APPROVED') {
    return approved;
  }
  const paid = await repo.markSellerSettlementPaid(
    id,
    ACTOR,
    new Date('2026-04-21T10:00:00.000Z'),
  );
  assert.ok(paid);
  return paid;
}

interface Harness {
  repo: CommerceRepository;
  sellerA: string;
  sellerB: string;
  approvedA: SellerSettlementRecord;
  approvedB: SellerSettlementRecord;
  pendingA: SellerSettlementRecord;
  rejectedA: SellerSettlementRecord;
  paidA: SellerSettlementRecord;
}

async function harness(): Promise<Harness> {
  const repo = createMemoryRepository();
  const sellerA = await createSeller(repo, 'a');
  const sellerB = await createSeller(repo, 'b');
  return {
    repo,
    sellerA,
    sellerB,
    approvedA: await createSettlement(repo, sellerA, 'APPROVED', 1_000_000),
    approvedB: await createSettlement(repo, sellerB, 'APPROVED', 2_000_000),
    pendingA: await createSettlement(repo, sellerA, 'PENDING', 500_000),
    rejectedA: await createSettlement(repo, sellerA, 'REJECTED', 700_000),
    paidA: await createSettlement(repo, sellerA, 'PAID', 800_000),
  };
}

function snapshotOf(settlement: SellerSettlementRecord) {
  return {
    id: settlement.id,
    sellerId: settlement.sellerId,
    periodStart: settlement.periodStart.toISOString(),
    periodEnd: settlement.periodEnd.toISOString(),
    grossAmount: settlement.grossAmount,
    commissionRatePercent: settlement.commissionRatePercent,
    commissionAmount: settlement.commissionAmount,
    payableAmount: settlement.payableAmount,
    currency: settlement.currency,
    createdAt: settlement.createdAt.toISOString(),
  };
}

describe('D-205 Phase 6 Step 1 — seller creates a payout request', () => {
  it('creates a REQUESTED request for the seller’s own APPROVED settlement and leaves it APPROVED', async () => {
    const h = await harness();
    const before = snapshotOf(h.approvedA);
    const created = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: 'ir82 0540 1026 8002 0817 9090 02',
      note: '  حساب اصلی  ',
    });
    assert.ok(created.ok);
    assert.equal(created.request.settlementId, h.approvedA.id);
    assert.equal(created.request.sellerId, h.sellerA);
    assert.equal(created.request.iban, VALID_IBAN_A);
    assert.equal(created.request.note, 'حساب اصلی');
    assert.equal(created.request.status, 'REQUESTED');
    assert.equal(created.request.reviewedBy, null);
    assert.equal(created.request.reviewedAt, null);
    assert.equal(created.request.rejectionReason, null);
    assert.equal(created.request.completedBy, null);
    assert.equal(created.request.completedAt, null);

    const afterSettlement = await h.repo.getSellerSettlementById(h.approvedA.id);
    assert.ok(afterSettlement);
    assert.equal(afterSettlement.status, 'APPROVED');
    assert.deepEqual(snapshotOf(afterSettlement), before);
    assert.equal(afterSettlement.updatedAt.toISOString(), h.approvedA.updatedAt.toISOString());
  });

  it('validates IBAN and note server-side before writing anything', async () => {
    const h = await harness();
    const badIban = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: 'IR830540102680020817909002',
      note: null,
    });
    assert.equal(badIban.ok, false);
    assert.equal(badIban.code, 'VALIDATION_ERROR');
    assert.equal(badIban.field, 'iban');
    assert.ok(badIban.message.includes('شبا'));

    const badNote = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: 'ن'.repeat(501),
    });
    assert.equal(badNote.ok, false);
    assert.equal(badNote.code, 'VALIDATION_ERROR');
    assert.equal(badNote.field, 'note');

    const listed = await listSellerOwnPayoutRequests(h.repo, h.sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.requests.length, 0);
    const active = await h.repo.getActiveSellerPayoutRequest(h.approvedA.id);
    assert.equal(active, null);
  });

  it('refuses PENDING, REJECTED and PAID settlements with ILLEGAL_TRANSITION', async () => {
    const h = await harness();
    for (const settlement of [h.pendingA, h.rejectedA, h.paidA]) {
      const result = await createSellerPayoutRequest(h.repo, {
        sellerId: h.sellerA,
        settlementId: settlement.id,
        iban: VALID_IBAN_A,
        note: null,
      });
      assert.equal(result.ok, false, settlement.status);
      assert.equal(result.code, 'ILLEGAL_TRANSITION', settlement.status);
      assert.equal(result.message, PAYOUT_SETTLEMENT_NOT_APPROVED_MESSAGE);
      assert.equal(await h.repo.getActiveSellerPayoutRequest(settlement.id), null);
    }
  });

  it('refuses another seller’s settlement and malformed ids as NOT_FOUND', async () => {
    const h = await harness();
    const foreign = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerB,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_B,
      note: null,
    });
    assert.equal(foreign.ok, false);
    assert.equal(foreign.code, 'NOT_FOUND');
    assert.equal(foreign.message, PAYOUT_SETTLEMENT_NOT_FOUND_MESSAGE);

    const malformed = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: 'not-a-uuid',
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.equal(malformed.ok, false);
    assert.equal(malformed.code, 'NOT_FOUND');
    assert.equal(await h.repo.getActiveSellerPayoutRequest(h.approvedA.id), null);
  });

  it('refuses a duplicate active request, then allows a new one after rejection', async () => {
    const h = await harness();
    const first = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.ok(first.ok);
    const duplicate = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_B,
      note: null,
    });
    assert.equal(duplicate.ok, false);
    assert.equal(duplicate.code, 'CONFLICT');
    assert.equal(duplicate.message, PAYOUT_ACTIVE_REQUEST_EXISTS_MESSAGE);

    const beforeReject = await listSellerOwnPayoutRequests(h.repo, h.sellerA);
    assert.ok(beforeReject.ok);
    assert.equal(beforeReject.requests.length, 1);
    assert.equal(beforeReject.requests[0]?.id, first.request.id);

    const rejected = await rejectSellerPayoutRequest(h.repo, {
      requestId: first.request.id,
      reviewedBy: ACTOR,
      reason: 'شبا نیاز به اصلاح دارد',
      now: new Date('2026-04-22T12:00:00.000Z'),
    });
    assert.ok(rejected.ok);

    const second = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_B,
      note: 'شبا اصلاح‌شده',
    });
    assert.ok(second.ok);
    assert.notEqual(second.request.id, first.request.id);
    assert.equal(second.request.status, 'REQUESTED');
    assert.equal(second.request.iban, VALID_IBAN_B);

    const listed = await listSellerOwnPayoutRequests(h.repo, h.sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.requests.length, 2);
    assert.deepEqual(
      listed.requests.map((row) => row.status).sort(),
      ['REJECTED', 'REQUESTED'],
    );
    const active = await h.repo.getActiveSellerPayoutRequest(h.approvedA.id);
    assert.equal(active?.id, second.request.id);
    const settlement = await h.repo.getSellerSettlementById(h.approvedA.id);
    assert.equal(settlement?.status, 'APPROVED');
  });
});

describe('D-205 Phase 6 Step 1 — seller isolation and visibility', () => {
  it('keeps A and B payout requests isolated in seller and admin reads', async () => {
    const h = await harness();
    const a = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: 'الف',
    });
    const b = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerB,
      settlementId: h.approvedB.id,
      iban: VALID_IBAN_B,
      note: 'ب',
    });
    assert.ok(a.ok && b.ok);

    const listedA = await listSellerOwnPayoutRequests(h.repo, h.sellerA);
    const listedB = await listSellerOwnPayoutRequests(h.repo, h.sellerB);
    assert.ok(listedA.ok && listedB.ok);
    assert.deepEqual(listedA.requests.map((row) => row.id), [a.request.id]);
    assert.deepEqual(listedB.requests.map((row) => row.id), [b.request.id]);
    assert.equal(listedA.requests.some((row) => row.id === b.request.id), false);
    assert.equal(listedB.requests.some((row) => row.id === a.request.id), false);

    const onlyA = await listAdminSellerPayoutRequests(h.repo, [h.approvedA.id]);
    assert.ok(onlyA.ok);
    assert.equal(onlyA.rows.length, 1);
    assert.equal(onlyA.rows[0]?.id, a.request.id);
    assert.equal(onlyA.rows[0]?.sellerShopName, 'فروشگاه پرداخت a');
    assert.equal(onlyA.rows[0]?.settlementPeriodStart.toISOString(), h.approvedA.periodStart.toISOString());
    assert.equal(onlyA.rows[0]?.settlementPayableAmount, h.approvedA.payableAmount);
    assert.equal(onlyA.rows[0]?.settlementCurrency, 'IRT');
    assert.equal(onlyA.rows[0]?.settlementStatus, 'APPROVED');

    const emptyScope = await listAdminSellerPayoutRequests(h.repo, []);
    assert.ok(emptyScope.ok);
    assert.deepEqual(emptyScope.rows, []);
    const malformedScope = await listAdminSellerPayoutRequests(h.repo, ['nope']);
    assert.ok(malformedScope.ok);
    assert.deepEqual(malformedScope.rows, []);
    const all = await listAdminSellerPayoutRequests(h.repo);
    assert.ok(all.ok);
    assert.equal(all.rows.length, 2);
  });
});

describe('B-02 — pending payout requests for /admin/approvals', () => {
  it('returns only REQUESTED requests, with masked IBAN and no full-IBAN field', async () => {
    const h = await harness();
    const requested = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.ok(requested.ok);

    const completedSeed = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerB,
      settlementId: h.approvedB.id,
      iban: VALID_IBAN_B,
      note: null,
    });
    assert.ok(completedSeed.ok);
    const completed = await completeSellerPayoutRequest(h.repo, {
      requestId: completedSeed.request.id,
      completedBy: ACTOR,
    });
    assert.ok(completed.ok);

    const rejectedSettlement = await createSettlement(h.repo, h.sellerA, 'APPROVED', 400_000);
    const rejectedSeed = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: rejectedSettlement.id,
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.ok(rejectedSeed.ok);
    const rejected = await rejectSellerPayoutRequest(h.repo, {
      requestId: rejectedSeed.request.id,
      reviewedBy: ACTOR,
      reason: 'دلیل آزمون',
    });
    assert.ok(rejected.ok);

    const pending = await listPendingAdminSellerPayoutRequests(h.repo);
    assert.ok(pending.ok);
    assert.equal(pending.rows.length, 1);
    const row = pending.rows[0];
    assert.ok(row);
    assert.equal(row.id, requested.request.id);
    assert.equal(row.status, 'REQUESTED');
    assert.equal(row.sellerShopName, 'فروشگاه پرداخت a');
    assert.equal(row.settlementPayableAmount, 900_000);
    assert.equal(row.ibanMasked, 'IR••••••••••••••••••••9002');
    assert.equal('iban' in row, false);
    assert.equal(JSON.stringify(row).includes(VALID_IBAN_A), false);
    assert.equal(pending.rows.some((entry) => entry.id === completedSeed.request.id), false);
    assert.equal(pending.rows.some((entry) => entry.id === rejectedSeed.request.id), false);
  });

  it('returns an empty list when no payout request is pending', async () => {
    const h = await harness();
    const pending = await listPendingAdminSellerPayoutRequests(h.repo);
    assert.ok(pending.ok);
    assert.deepEqual(pending.rows, []);
  });
});

describe('D-205 Phase 6 Step 1 — admin rejects a payout request', () => {
  it('requires a valid reason and leaves the request REQUESTED + settlement APPROVED', async () => {
    const h = await harness();
    const created = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.ok(created.ok);
    for (const reason of ['', '   ', null, 42, 'ن'.repeat(1001)]) {
      const rejected = await rejectSellerPayoutRequest(h.repo, {
        requestId: created.request.id,
        reviewedBy: ACTOR,
        reason,
      });
      assert.equal(rejected.ok, false, String(reason));
      assert.equal(rejected.code, 'VALIDATION_ERROR');
      assert.equal(rejected.field, 'reason');
    }
    const still = await h.repo.getSellerPayoutRequestById(created.request.id);
    assert.equal(still?.status, 'REQUESTED');
    assert.equal((await h.repo.getSellerSettlementById(h.approvedA.id))?.status, 'APPROVED');
  });

  it('records reviewed_by/at + trimmed reason and never touches the settlement', async () => {
    const h = await harness();
    const created = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.ok(created.ok);
    const before = snapshotOf(h.approvedA);
    const now = new Date('2026-04-23T08:30:00.000Z');
    const rejected = await rejectSellerPayoutRequest(h.repo, {
      requestId: created.request.id,
      reviewedBy: `  ${ACTOR}  `,
      reason: '  اطلاعات شبا کامل نیست  ',
      now,
    });
    assert.ok(rejected.ok);
    assert.equal(rejected.request.status, 'REJECTED');
    assert.equal(rejected.request.reviewedBy, ACTOR);
    assert.equal(rejected.request.reviewedAt?.toISOString(), now.toISOString());
    assert.equal(rejected.request.rejectionReason, 'اطلاعات شبا کامل نیست');
    assert.equal(rejected.request.completedBy, null);
    assert.equal(rejected.request.completedAt, null);
    assert.equal(rejected.request.iban, VALID_IBAN_A);

    const settlement = await h.repo.getSellerSettlementById(h.approvedA.id);
    assert.ok(settlement);
    assert.deepEqual(snapshotOf(settlement), before);
    assert.equal(settlement.status, 'APPROVED');
    assert.equal(settlement.updatedAt.toISOString(), h.approvedA.updatedAt.toISOString());

    const again = await rejectSellerPayoutRequest(h.repo, {
      requestId: created.request.id,
      reviewedBy: ACTOR,
      reason: 'تلاش دوم',
    });
    assert.equal(again.ok, false);
    assert.equal(again.code, 'ILLEGAL_TRANSITION');
  });

  it('refuses rejecting when the linked settlement is not APPROVED, writing nothing', async () => {
    const h = await harness();
    const created = await h.repo.createSellerPayoutRequest({
      settlementId: h.pendingA.id,
      sellerId: h.sellerA,
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.ok(created);
    const rejected = await rejectSellerPayoutRequest(h.repo, {
      requestId: created.id,
      reviewedBy: ACTOR,
      reason: 'دلیل آزمایشی',
    });
    assert.equal(rejected.ok, false);
    assert.equal(rejected.code, 'ILLEGAL_TRANSITION');
    assert.equal(rejected.message, PAYOUT_REJECT_SETTLEMENT_NOT_APPROVED_MESSAGE);
    assert.equal((await h.repo.getSellerPayoutRequestById(created.id))?.status, 'REQUESTED');
    assert.equal((await h.repo.getSellerSettlementById(h.pendingA.id))?.status, 'PENDING');
  });

  it('refuses blank actors and unknown/malformed request ids', async () => {
    const h = await harness();
    const created = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.ok(created.ok);
    for (const actor of ['', '   ', null, undefined]) {
      const result = await rejectSellerPayoutRequest(h.repo, {
        requestId: created.request.id,
        reviewedBy: actor,
        reason: 'دلیل',
      });
      assert.equal(result.ok, false);
      assert.equal(result.code, 'VALIDATION_ERROR');
    }
    for (const requestId of ['not-a-uuid', '00000000-0000-4000-8000-000000000000']) {
      const result = await rejectSellerPayoutRequest(h.repo, {
        requestId,
        reviewedBy: ACTOR,
        reason: 'دلیل',
      });
      assert.equal(result.ok, false);
      assert.equal(result.code, 'NOT_FOUND');
      assert.equal(result.message, PAYOUT_REQUEST_NOT_FOUND_MESSAGE);
    }
  });
});

describe('D-205 Phase 6 Step 1 — admin completes a payout request', () => {
  it('atomically marks the request COMPLETED and the settlement PAID with actor/timestamps', async () => {
    const h = await harness();
    const created = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: 'توضیح',
    });
    assert.ok(created.ok);
    const before = snapshotOf(h.approvedA);
    const now = new Date('2026-04-24T14:45:00.000Z');
    const completed = await completeSellerPayoutRequest(h.repo, {
      requestId: created.request.id,
      completedBy: `  ${ACTOR}  `,
      now,
    });
    assert.ok(completed.ok);
    assert.equal(completed.request.status, 'COMPLETED');
    assert.equal(completed.request.completedBy, ACTOR);
    assert.equal(completed.request.completedAt?.toISOString(), now.toISOString());
    assert.equal(completed.request.reviewedBy, null);
    assert.equal(completed.request.reviewedAt, null);
    assert.equal(completed.request.rejectionReason, null);
    assert.equal(completed.request.iban, VALID_IBAN_A);
    assert.equal(completed.request.note, 'توضیح');

    assert.equal(completed.settlement.status, 'PAID');
    assert.equal(completed.settlement.paidBy, ACTOR);
    assert.equal(completed.settlement.paidAt?.toISOString(), now.toISOString());
    assert.equal(completed.settlement.reviewedBy, h.approvedA.reviewedBy);
    assert.equal(
      completed.settlement.reviewedAt?.toISOString(),
      h.approvedA.reviewedAt?.toISOString(),
    );
    assert.equal(completed.settlement.rejectionReason, null);
    assert.deepEqual(snapshotOf(completed.settlement), before);

    const storedSettlement = await h.repo.getSellerSettlementById(h.approvedA.id);
    const storedRequest = await h.repo.getSellerPayoutRequestById(created.request.id);
    assert.equal(storedSettlement?.status, 'PAID');
    assert.equal(storedSettlement?.paidBy, ACTOR);
    assert.equal(storedRequest?.status, 'COMPLETED');
    assert.equal(storedRequest?.completedBy, ACTOR);

    const admin = await listAdminSellerPayoutRequests(h.repo, [h.approvedA.id]);
    assert.ok(admin.ok);
    assert.equal(admin.rows[0]?.status, 'COMPLETED');
    assert.equal(admin.rows[0]?.settlementStatus, 'PAID');
  });

  it('refuses wrong-state completion without partial writes', async () => {
    const h = await harness();
    const created = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.ok(created.ok);
    const first = await completeSellerPayoutRequest(h.repo, {
      requestId: created.request.id,
      completedBy: ACTOR,
      now: new Date('2026-04-24T10:00:00.000Z'),
    });
    assert.ok(first.ok);
    const paidSnapshot = snapshotOf(await h.repo.getSellerSettlementById(h.approvedA.id).then((row) => row as SellerSettlementRecord));
    const requestAfterFirst = await h.repo.getSellerPayoutRequestById(created.request.id);

    const second = await completeSellerPayoutRequest(h.repo, {
      requestId: created.request.id,
      completedBy: 'another-admin',
    });
    assert.equal(second.ok, false);
    assert.equal(second.code, 'ILLEGAL_TRANSITION');
    const replay = await h.repo.getSellerSettlementById(h.approvedA.id);
    assert.ok(replay);
    assert.deepEqual(snapshotOf(replay), paidSnapshot);
    assert.equal(replay.status, 'PAID');
    assert.equal(replay.paidBy, ACTOR);
    assert.deepEqual(
      await h.repo.getSellerPayoutRequestById(created.request.id),
      requestAfterFirst,
    );

    const rejected = await rejectSellerPayoutRequest(h.repo, {
      requestId: created.request.id,
      reviewedBy: 'another-admin',
      reason: 'تلاش برای رد',
    });
    assert.equal(rejected.ok, false);
    assert.equal(rejected.code, 'ILLEGAL_TRANSITION');
  });

  it('refuses completion when the linked settlement is in a wrong state (AND no partial write)', async () => {
    const h = await harness();
    for (const wrong of [h.pendingA, h.rejectedA, h.paidA]) {
      const created = await h.repo.createSellerPayoutRequest({
        settlementId: wrong.id,
        sellerId: h.sellerA,
        iban: VALID_IBAN_A,
        note: null,
      });
      assert.ok(created);
      const beforeRequest = await h.repo.getSellerPayoutRequestById(created.id);
      const beforeSettlement = await h.repo.getSellerSettlementById(wrong.id);
      assert.ok(beforeSettlement);

      const result = await completeSellerPayoutRequest(h.repo, {
        requestId: created.id,
        completedBy: ACTOR,
      });
      assert.equal(result.ok, false, wrong.status);
      assert.equal(result.code, 'ILLEGAL_TRANSITION');
      assert.equal(result.message, PAYOUT_COMPLETE_SETTLEMENT_NOT_APPROVED_MESSAGE);

      // Repository-level transaction contract: both rows untouched.
      const direct = await h.repo.completeSellerPayoutRequest(
        created.id,
        ACTOR,
        new Date('2026-04-24T11:00:00.000Z'),
      );
      assert.equal(direct, null, wrong.status);
      assert.deepEqual(await h.repo.getSellerPayoutRequestById(created.id), beforeRequest);
      assert.deepEqual(await h.repo.getSellerSettlementById(wrong.id), beforeSettlement);
    }
  });

  it('refuses direct mark-paid while a payout request is active, then completes through the request', async () => {
    const h = await harness();
    const created = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.ok(created.ok);
    const directPaid = await markSellerSettlementPaid(h.repo, {
      settlementId: h.approvedA.id,
      paidBy: ACTOR,
    });
    assert.equal(directPaid.ok, false);
    assert.equal(directPaid.code, 'ILLEGAL_TRANSITION');
    assert.equal(directPaid.message, SELLER_SETTLEMENT_ACTIVE_PAYOUT_REQUEST_MESSAGE);
    assert.equal((await h.repo.getSellerSettlementById(h.approvedA.id))?.status, 'APPROVED');

    const completed = await completeSellerPayoutRequest(h.repo, {
      requestId: created.request.id,
      completedBy: ACTOR,
    });
    assert.ok(completed.ok);
    assert.equal(completed.settlement.status, 'PAID');
  });

  it('refuses blank actors and unknown/malformed request ids', async () => {
    const h = await harness();
    const created = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.ok(created.ok);
    for (const actor of ['', '  ', null, undefined]) {
      const result = await completeSellerPayoutRequest(h.repo, {
        requestId: created.request.id,
        completedBy: actor,
      });
      assert.equal(result.ok, false);
      assert.equal(result.code, 'VALIDATION_ERROR');
    }
    for (const requestId of ['nope', '00000000-0000-4000-8000-000000000000']) {
      const result = await completeSellerPayoutRequest(h.repo, {
        requestId,
        completedBy: ACTOR,
      });
      assert.equal(result.ok, false);
      assert.equal(result.code, 'NOT_FOUND');
      assert.equal(result.message, PAYOUT_REQUEST_NOT_FOUND_MESSAGE);
    }
  });
});

describe('B-01 — admin list rows are masked; full IBAN is on-demand only', () => {
  it('admin list rows carry ibanMasked and no full iban field', async () => {
    const h = await harness();
    const created = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: 'یادداشت',
    });
    assert.ok(created.ok);
    const listed = await listAdminSellerPayoutRequests(h.repo, [h.approvedA.id]);
    assert.ok(listed.ok);
    assert.equal(listed.rows.length, 1);
    const row = listed.rows[0];
    assert.ok(row);
    assert.equal('iban' in row, false);
    assert.match(row.ibanMasked, /^IR•+9002$/);
    assert.equal(JSON.stringify(row).includes(VALID_IBAN_A), false);
  });

  it('returns the full IBAN for the admin action view only while REQUESTED', async () => {
    const h = await harness();
    const created = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: 'یادداشت فروشنده',
    });
    assert.ok(created.ok);

    const detail = await getSellerPayoutRequestForAdminActionView(h.repo, {
      requestId: created.request.id,
    });
    assert.ok(detail.ok);
    assert.equal(detail.request.iban, VALID_IBAN_A);
    assert.equal(detail.request.note, 'یادداشت فروشنده');

    const rejected = await rejectSellerPayoutRequest(h.repo, {
      requestId: created.request.id,
      reviewedBy: ACTOR,
      reason: 'شبا اصلاح شود',
    });
    assert.ok(rejected.ok);
    const afterReject = await getSellerPayoutRequestForAdminActionView(h.repo, {
      requestId: created.request.id,
    });
    assert.equal(afterReject.ok, false);
    if (!afterReject.ok) {
      assert.equal(afterReject.code, 'NOT_FOUND');
      assert.equal(afterReject.message, PAYOUT_REQUEST_NOT_FOUND_MESSAGE);
    }
    for (const requestId of ['nope', null, undefined, '00000000-0000-4000-8000-000000000000']) {
      const bad = await getSellerPayoutRequestForAdminActionView(h.repo, { requestId });
      assert.equal(bad.ok, false);
      if (!bad.ok) assert.equal(bad.code, 'NOT_FOUND');
    }
  });

  it('refuses the full IBAN once the request is COMPLETED', async () => {
    const h = await harness();
    const created = await createSellerPayoutRequest(h.repo, {
      sellerId: h.sellerA,
      settlementId: h.approvedA.id,
      iban: VALID_IBAN_A,
      note: null,
    });
    assert.ok(created.ok);
    const completed = await completeSellerPayoutRequest(h.repo, {
      requestId: created.request.id,
      completedBy: ACTOR,
    });
    assert.ok(completed.ok);
    const detail = await getSellerPayoutRequestForAdminActionView(h.repo, {
      requestId: created.request.id,
    });
    assert.equal(detail.ok, false);
    if (!detail.ok) assert.equal(detail.code, 'NOT_FOUND');
  });
});
