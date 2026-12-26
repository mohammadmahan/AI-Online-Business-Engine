import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import SellerFinancePage from '@/app/(seller)/seller/finance/page';
import { SellerFinanceView } from '@/components/seller/seller-finance-view';
import { formatToman } from '@/lib/format';
import { summariseSellerFinances } from '@/lib/seller-finance';
import {
  SELLER_SETTLEMENT_STATUS_LABELS,
  calculateSellerSettlementSnapshot,
  type SellerSettlementStatus,
} from '@/lib/seller-settlements';
import { createAdminSessionToken, hashAdminPassword } from '@/server/auth/admin-auth';
import {
  createSellerSessionToken,
  decideSellerAccess,
  isSellerPath,
  type SellerAccessSeller,
  type SellerAuthState,
} from '@/server/auth/seller-auth';
import type { CommerceRepository, SellerSettlementRecord } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import { listSellerOwnSettlements } from '@/server/services/seller-settlements';

/**
 * D-205 Phase 5 Step 3 — `/seller/finance` wiring, guard, isolation and
 * rendering against the in-memory repository and the page's own pure view.
 *
 * Covers:
 *  - the page guard redirects an unauthenticated request to the seller login,
 *    and the existing seller guard allows only an ACTIVE seller on
 *    `/seller/finance` (an admin session is refused there);
 *  - seller A's page reads and renders ONLY A's settlements (B's rows, amounts
 *    and rejection reason are absent), and vice versa;
 *  - the page accepts no seller id from the browser (no `searchParams`), so a
 *    tampered query string cannot select another seller;
 *  - totals and the status split equal the listed rows, Persian status labels
 *    and the rejection reason render, and the view is a read-only card list
 *    with no table or controls.
 */

const SELLER_A = '11111111-1111-4111-8111-111111111111';
const SELLER_B = '22222222-2222-4222-8222-222222222222';
const USER_A = '33333333-3333-4333-8333-333333333333';
const USER_B = '44444444-4444-4444-8444-444444444444';
const SECRET = 's'.repeat(48);

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

const PAGE_SOURCE = source('src/app/(seller)/seller/finance/page.tsx');
const NAV_SOURCE = source('src/components/seller/seller-bottom-nav.tsx');

function makeSettlement(input: {
  id: string;
  sellerId?: string;
  status: SellerSettlementStatus;
  grossAmount: number;
  commissionRatePercent?: number;
  periodStart?: Date;
  periodEnd?: Date;
  rejectionReason?: string | null;
  reviewedAt?: Date | null;
  paidAt?: Date | null;
}): SellerSettlementRecord {
  const snapshot = calculateSellerSettlementSnapshot({
    grossAmount: input.grossAmount,
    commissionRatePercent: input.commissionRatePercent ?? 10,
  });
  return {
    id: input.id,
    sellerId: input.sellerId ?? SELLER_A,
    periodStart: input.periodStart ?? new Date('2026-02-28T00:00:00.000Z'),
    periodEnd: input.periodEnd ?? new Date('2026-03-02T00:00:00.000Z'),
    grossAmount: snapshot.grossAmount,
    commissionRatePercent: snapshot.commissionRatePercent,
    commissionAmount: snapshot.commissionAmount,
    payableAmount: snapshot.payableAmount,
    currency: snapshot.currency,
    status: input.status,
    reviewedBy: null,
    reviewedAt: input.reviewedAt ?? null,
    rejectionReason: input.rejectionReason ?? null,
    paidAt: input.paidAt ?? null,
    paidBy: null,
    createdAt: new Date('2026-03-02T01:00:00.000Z'),
    updatedAt: new Date('2026-03-02T01:00:00.000Z'),
  };
}

function extractText(html: string, marker: string): string | null {
  const markerIndex = html.indexOf(marker);
  if (markerIndex === -1) {
    return null;
  }
  const tagEnd = html.indexOf('>', markerIndex);
  if (tagEnd === -1) {
    return null;
  }
  const contentEnd = html.indexOf('<', tagEnd + 1);
  if (contentEnd === -1) {
    return null;
  }
  return html.slice(tagEnd + 1, contentEnd);
}

function renderView(settlements: SellerSettlementRecord[]): string {
  return renderToStaticMarkup(SellerFinanceView({ settlements }));
}

describe('D-205 Phase 5 Step 3 — /seller/finance guard', () => {
  it('redirects to the seller login when there is no seller session', async () => {
    await assert.rejects(
      async () => SellerFinancePage(),
      (error: unknown) => {
        const digest =
          typeof error === 'object' && error !== null && 'digest' in error
            ? String((error as { digest: unknown }).digest)
            : '';
        return digest.includes('NEXT_REDIRECT') && digest.includes('/seller/login');
      },
    );
  });

  it('uses the existing seller guard: anonymous, admin session and non-active sellers are refused, ACTIVE seller allowed', () => {
    const now = 1_700_000_000_000;
    const state: SellerAuthState = { configured: true, config: { sessionSecret: SECRET } };
    const activeSeller: SellerAccessSeller = {
      sellerId: SELLER_A,
      userId: USER_A,
      status: 'ACTIVE',
      role: 'SELLER',
    };

    assert.equal(isSellerPath('/seller/finance'), true);
    assert.deepEqual(decideSellerAccess({ pathname: '/seller/finance', state, now }), {
      action: 'login',
      next: '/seller/finance',
      reason: 'signed_out',
    });

    // An admin session cookie/token is not a seller session.
    const adminToken = createAdminSessionToken(
      {
        username: 'owner',
        passwordHash: hashAdminPassword(
          'owner-password',
          Buffer.from('00112233445566778899aabbccddeeff', 'hex'),
        ),
        sessionSecret: 'a'.repeat(48),
      },
      { now },
    ).token;
    assert.deepEqual(
      decideSellerAccess({
        pathname: '/seller/finance',
        sessionToken: adminToken,
        state,
        now,
        seller: activeSeller,
      }),
      { action: 'login', next: '/seller/finance', reason: 'signed_out' },
    );

    const sellerToken = createSellerSessionToken(
      { sessionSecret: SECRET },
      { sellerId: SELLER_A, userId: USER_A },
      { now },
    ).token;

    for (const seller of [
      { ...activeSeller, status: 'PENDING' as const },
      { ...activeSeller, status: 'SUSPENDED' as const },
      null,
      { ...activeSeller, userId: USER_B },
    ]) {
      assert.deepEqual(
        decideSellerAccess({
          pathname: '/seller/finance',
          sessionToken: sellerToken,
          state,
          now,
          seller,
        }),
        { action: 'login', next: '/seller/finance', reason: 'inactive' },
        JSON.stringify(seller),
      );
    }

    assert.deepEqual(
      decideSellerAccess({
        pathname: '/seller/finance',
        sessionToken: sellerToken,
        state,
        now,
        seller: activeSeller,
      }),
      { action: 'allow' },
    );
  });
});

describe('D-205 Phase 5 Step 3 — seller isolation and page wiring', () => {
  it('reads only the session seller’s own settlements and never accepts a seller id from the browser', () => {
    assert.match(PAGE_SOURCE, /const session = await getSellerSession\(\);/);
    assert.match(PAGE_SOURCE, /listSellerOwnSettlements\(repository, session\.sellerId\)/);
    assert.doesNotMatch(PAGE_SOURCE, /searchParams|useSearchParams|URLSearchParams/);
    assert.doesNotMatch(PAGE_SOURCE, /getSellerSession\([^)]/);
  });

  it('keeps seller A and seller B isolated through the service and the rendered page', async () => {
    const repository: CommerceRepository = createMemoryRepository();
    const createdA = await repository.createSellerSettlementIfAbsent({
      sellerId: SELLER_A,
      periodStart: new Date('2026-02-28T00:00:00.000Z'),
      periodEnd: new Date('2026-03-02T00:00:00.000Z'),
      grossAmount: 1_000_000,
      commissionRatePercent: 10,
      commissionAmount: 100_000,
      payableAmount: 900_000,
      currency: 'IRT',
    });
    assert.equal(createdA.created, true);
    const createdB = await repository.createSellerSettlementIfAbsent({
      sellerId: SELLER_B,
      periodStart: new Date('2026-02-28T00:00:00.000Z'),
      periodEnd: new Date('2026-03-02T00:00:00.000Z'),
      grossAmount: 7_000_000,
      commissionRatePercent: 10,
      commissionAmount: 700_000,
      payableAmount: 6_300_000,
      currency: 'IRT',
    });
    assert.equal(createdB.created, true);
    const rejectedB = await repository.rejectSellerSettlement(
      createdB.settlement.id,
      'owner',
      new Date('2026-03-03T10:00:00.000Z'),
      'دلیل خصوصی فروشندهٔ ب',
    );
    assert.ok(rejectedB);

    const listedA = await listSellerOwnSettlements(repository, SELLER_A);
    const listedB = await listSellerOwnSettlements(repository, SELLER_B);
    assert.ok(listedA.ok && listedB.ok);
    assert.deepEqual(listedA.settlements.map((row) => row.id), [createdA.settlement.id]);
    assert.deepEqual(listedB.settlements.map((row) => row.id), [createdB.settlement.id]);

    const htmlA = renderView(listedA.settlements);
    const htmlB = renderView(listedB.settlements);
    assert.ok(htmlA.includes(formatToman(900_000)));
    assert.equal(htmlA.includes(formatToman(6_300_000)), false);
    assert.equal(htmlA.includes(createdB.settlement.id), false);
    assert.equal(htmlA.includes('دلیل خصوصی فروشندهٔ ب'), false);
    assert.ok(htmlB.includes(formatToman(6_300_000)));
    assert.equal(htmlB.includes(formatToman(900_000)), false);
    assert.equal(htmlB.includes(createdA.settlement.id), false);
    assert.ok(htmlB.includes('دلیل خصوصی فروشندهٔ ب'));
    assert.ok(htmlB.includes(SELLER_SETTLEMENT_STATUS_LABELS.REJECTED));
  });
});

describe('D-205 Phase 5 Step 3 — seller finance view', () => {
  it('renders a Persian empty state with no summary, list or table', () => {
    const html = renderView([]);
    assert.ok(html.includes('هنوز تسویه‌ای ندارید'));
    assert.equal(html.includes('data-seller-settlements'), false);
    assert.equal(html.includes('data-seller-finance-summary'), false);
    assert.equal(html.includes('<table'), false);
    assert.equal(html.includes('<button'), false);
  });

  it('renders totals equal to the listed rows and the payable split by status', () => {
    const settlements = [
      makeSettlement({ id: 'settlement-1', status: 'PENDING', grossAmount: 1_000_000 }),
      makeSettlement({ id: 'settlement-2', status: 'APPROVED', grossAmount: 2_000_000 }),
      makeSettlement({ id: 'settlement-3', status: 'PAID', grossAmount: 3_000_000 }),
      makeSettlement({
        id: 'settlement-4',
        status: 'REJECTED',
        grossAmount: 700_000,
        rejectionReason: 'مغایرت در بازهٔ فروش',
      }),
    ];
    const summary = summariseSellerFinances(settlements);
    assert.equal(
      summary.totalGross,
      settlements.reduce((sum, row) => sum + row.grossAmount, 0),
    );
    assert.equal(
      summary.totalCommission,
      settlements.reduce((sum, row) => sum + row.commissionAmount, 0),
    );
    assert.equal(
      summary.totalPayable,
      settlements.reduce((sum, row) => sum + row.payableAmount, 0),
    );

    const html = renderView(settlements);
    assert.equal(
      extractText(html, 'data-seller-finance-total="gross"'),
      formatToman(summary.totalGross),
    );
    assert.equal(
      extractText(html, 'data-seller-finance-total="commission"'),
      formatToman(summary.totalCommission),
    );
    assert.equal(
      extractText(html, 'data-seller-finance-total="payable"'),
      formatToman(summary.totalPayable),
    );
    for (const status of ['PENDING', 'APPROVED', 'PAID', 'REJECTED'] as const) {
      assert.equal(
        extractText(html, `data-seller-finance-status-payable="${status}"`),
        formatToman(summary.byStatus[status].payableAmount),
        status,
      );
    }
    assert.equal((html.match(/data-seller-settlement-id=/g) ?? []).length, settlements.length);
    for (const status of ['PENDING', 'APPROVED', 'PAID', 'REJECTED'] as const) {
      assert.ok(html.includes(SELLER_SETTLEMENT_STATUS_LABELS[status]), status);
    }
  });

  it('shows Persian status labels, timestamps and the rejection reason only for rejected rows', () => {
    const reviewedAt = new Date('2026-03-03T10:00:00.000Z');
    const paidAt = new Date('2026-03-04T11:00:00.000Z');
    const settlements = [
      makeSettlement({
        id: 'settlement-paid',
        status: 'PAID',
        grossAmount: 1_500_000,
        reviewedAt,
        paidAt,
      }),
      makeSettlement({
        id: 'settlement-rejected',
        status: 'REJECTED',
        grossAmount: 500_000,
        reviewedAt,
        rejectionReason: 'مغایرت در بازهٔ فروش',
      }),
    ];
    const html = renderView(settlements);

    for (const status of ['PAID', 'REJECTED'] as const) {
      assert.ok(html.includes(SELLER_SETTLEMENT_STATUS_LABELS[status]), status);
    }
    assert.ok(html.includes('دلیل رد شدن'));
    assert.ok(html.includes('مغایرت در بازهٔ فروش'));
    assert.equal((html.match(/data-settlement-rejection-reason/g) ?? []).length, 1);
    assert.equal((html.match(/data-seller-settlement-id="settlement-rejected"/g) ?? []).length, 1);
    assert.match(html, /data-settlement-paid-at/);
    assert.match(html, /data-settlement-reviewed-at/);
    assert.match(html, /data-settlement-created-at/);
    // Persian digits for the commission rate snapshot (10% → ۱۰٪).
    const rate = extractText(html, 'data-settlement-commission-rate');
    assert.equal(rate, '۱۰٪');
    // Mobile-first card list: no table and no controls on this read-only page.
    assert.equal(html.includes('<table'), false);
    assert.equal(html.includes('<button'), false);
    assert.equal(html.includes('<form'), false);
    assert.equal(html.includes('<input'), false);
  });
});

describe('D-205 Phase 5 Step 3 — seller bottom navigation', () => {
  it('activates «مالی» as a real /seller/finance link and leaves no upcoming placeholder', () => {
    assert.match(NAV_SOURCE, /href: '\/seller\/finance'/);
    assert.match(NAV_SOURCE, /label: 'مالی'/);
    assert.match(NAV_SOURCE, /pathname === '\/seller\/finance'/);
    assert.doesNotMatch(NAV_SOURCE, /kind: 'upcoming'|به‌زودی/);
  });
});
