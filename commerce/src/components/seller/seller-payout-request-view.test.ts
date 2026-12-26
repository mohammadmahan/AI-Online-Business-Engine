import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import { SellerFinanceView } from '@/components/seller/seller-finance-view';
import { maskIranianIban } from '@/lib/seller-payout-requests';
import {
  calculateSellerSettlementSnapshot,
  type SellerSettlementStatus,
} from '@/lib/seller-settlements';
import type { SellerPayoutRequestRecord, SellerSettlementRecord } from '@/server/repository';

/**
 * D-205 Phase 6 Step 1 — `/seller/finance` payout-request UI wiring.
 *
 * The server view renders the initial state:
 *  - APPROVED with no request → «درخواست پرداخت» button;
 *  - APPROVED + REQUESTED → status/masked IBAN, no second action;
 *  - APPROVED + REJECTED → reason + «درخواست پرداخت دوباره» button;
 *  - COMPLETED (or PAID + completed request) → final, no action;
 *  - no request on PENDING/PAID/REJECTED → no payout control;
 *  - the full IBAN is never in the rendered page (masked to the last 4 digits).
 */

const VALID_IBAN = 'IR820540102680020817909002';
const MASKED_IBAN = maskIranianIban(VALID_IBAN);

function makeSettlement(
  id: string,
  status: SellerSettlementStatus,
  grossAmount = 1_000_000,
): SellerSettlementRecord {
  const snapshot = calculateSellerSettlementSnapshot({ grossAmount });
  return {
    id,
    sellerId: '11111111-1111-4111-8111-111111111111',
    periodStart: new Date('2026-04-01T00:00:00.000Z'),
    periodEnd: new Date('2026-04-08T00:00:00.000Z'),
    grossAmount: snapshot.grossAmount,
    commissionRatePercent: snapshot.commissionRatePercent,
    commissionAmount: snapshot.commissionAmount,
    payableAmount: snapshot.payableAmount,
    currency: snapshot.currency,
    status,
    reviewedBy: status === 'PENDING' ? null : 'owner',
    reviewedAt: status === 'PENDING' ? null : new Date('2026-04-09T10:00:00.000Z'),
    rejectionReason: status === 'REJECTED' ? 'دلیل رد تسویه' : null,
    paidBy: status === 'PAID' ? 'owner' : null,
    paidAt: status === 'PAID' ? new Date('2026-04-10T11:00:00.000Z') : null,
    createdAt: new Date('2026-04-08T12:00:00.000Z'),
    updatedAt: new Date('2026-04-10T11:00:00.000Z'),
  };
}

function makeRequest(
  settlementId: string,
  overrides: Partial<SellerPayoutRequestRecord> = {},
): SellerPayoutRequestRecord {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    settlementId,
    sellerId: '11111111-1111-4111-8111-111111111111',
    iban: VALID_IBAN,
    note: 'توضیح فروشنده',
    status: 'REQUESTED',
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
    completedBy: null,
    completedAt: null,
    createdAt: new Date('2026-04-11T08:00:00.000Z'),
    updatedAt: new Date('2026-04-11T08:00:00.000Z'),
    ...overrides,
  };
}

function render(
  settlements: SellerSettlementRecord[],
  payoutRequests: SellerPayoutRequestRecord[] = [],
  payoutRequestsError: string | null = null,
): string {
  return renderToStaticMarkup(
    SellerFinanceView({ settlements, payoutRequests, payoutRequestsError }),
  );
}

describe('D-205 Phase 6 Step 1 — seller payout-request view', () => {
  it('offers the payout form button on an APPROVED settlement with no request', () => {
    const settlement = makeSettlement('settlement-approved', 'APPROVED');
    const html = render([settlement]);
    assert.ok(html.includes('درخواست پرداخت'));
    assert.match(html, /data-seller-payout-open="settlement-approved"/);
    assert.match(html, /data-seller-payout-control="settlement-approved"/);
    assert.equal(html.includes('data-seller-payout-form='), false);
    assert.equal(html.includes('<table'), false);
  });

  it('shows REQUESTED status and only the masked IBAN, with no second active action', () => {
    const settlement = makeSettlement('settlement-approved', 'APPROVED');
    const html = render([settlement], [makeRequest(settlement.id)]);
    assert.match(html, /data-seller-payout-request-status="REQUESTED"/);
    assert.ok(html.includes('در انتظار بررسی'));
    assert.ok(html.includes(MASKED_IBAN));
    assert.equal(html.includes(VALID_IBAN), false);
    assert.equal(html.includes('data-seller-payout-open='), false);
    assert.equal(html.includes('data-seller-payout-form='), false);
    assert.equal(html.includes('دلیل رد درخواست'), false);
  });

  it('shows a rejected reason and the retry button on an APPROVED settlement', () => {
    const settlement = makeSettlement('settlement-approved', 'APPROVED');
    const html = render(
      [settlement],
      [
        makeRequest(settlement.id, {
          status: 'REJECTED',
          reviewedBy: 'owner',
          reviewedAt: new Date('2026-04-12T09:00:00.000Z'),
          rejectionReason: 'شبا با نام فروشنده هم‌خوانی ندارد',
        }),
      ],
    );
    assert.match(html, /data-seller-payout-request-status="REJECTED"/);
    assert.ok(html.includes('درخواست پرداخت دوباره'));
    assert.match(html, /data-seller-payout-open="settlement-approved"/);
    assert.ok(html.includes('دلیل رد درخواست'));
    assert.ok(html.includes('شبا با نام فروشنده هم‌خوانی ندارد'));
    assert.ok(html.includes(MASKED_IBAN));
    assert.equal(html.includes(VALID_IBAN), false);
  });

  it('treats COMPLETED as final (no further request button), including on a PAID settlement', () => {
    const approved = makeSettlement('settlement-approved', 'APPROVED');
    const completedHtml = render(
      [approved],
      [
        makeRequest(approved.id, {
          status: 'COMPLETED',
          completedBy: 'owner',
          completedAt: new Date('2026-04-13T10:00:00.000Z'),
        }),
      ],
    );
    assert.match(completedHtml, /data-seller-payout-request-status="COMPLETED"/);
    assert.ok(completedHtml.includes('تکمیل‌شده'));
    assert.equal(completedHtml.includes('data-seller-payout-open='), false);

    const paid = makeSettlement('settlement-paid', 'PAID');
    const paidHtml = render(
      [paid],
      [
        makeRequest(paid.id, {
          status: 'COMPLETED',
          completedBy: 'owner',
          completedAt: new Date('2026-04-13T10:00:00.000Z'),
        }),
      ],
    );
    assert.match(paidHtml, /data-seller-payout-request-status="COMPLETED"/);
    assert.equal(paidHtml.includes('data-seller-payout-open='), false);
    assert.equal(paidHtml.includes(VALID_IBAN), false);
  });

  it('renders no payout control for PENDING/REJECTED/PAID settlements without a request', () => {
    const html = render([
      makeSettlement('settlement-pending', 'PENDING'),
      makeSettlement('settlement-rejected', 'REJECTED'),
      makeSettlement('settlement-paid', 'PAID'),
    ]);
    assert.equal(html.includes('data-seller-payout-control='), false);
    assert.equal(html.includes('درخواست پرداخت'), false);
  });

  it('uses only the latest request per settlement when history exists', () => {
    const settlement = makeSettlement('settlement-approved', 'APPROVED');
    const oldRejected = makeRequest(settlement.id, {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      status: 'REJECTED',
      reviewedBy: 'owner',
      reviewedAt: new Date('2026-04-12T09:00:00.000Z'),
      rejectionReason: 'دلیل قدیمی',
      createdAt: new Date('2026-04-11T08:00:00.000Z'),
    });
    const newerRequested = makeRequest(settlement.id, {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
      status: 'REQUESTED',
      createdAt: new Date('2026-04-14T08:00:00.000Z'),
    });
    const html = render([settlement], [newerRequested, oldRejected]);
    assert.match(html, /data-seller-payout-request-status="REQUESTED"/);
    assert.equal(html.includes('data-seller-payout-request-status="REJECTED"'), false);
    assert.equal(html.includes('دلیل قدیمی'), false);
    assert.equal(html.includes('data-seller-payout-open='), false);
  });

  it('shows a read error banner without hiding the settlement cards', () => {
    const settlement = makeSettlement('settlement-approved', 'APPROVED');
    const html = render([settlement], [], 'خواندن درخواست‌ها ممکن نشد.');
    assert.ok(html.includes('خواندن درخواست‌های پرداخت ممکن نشد'));
    assert.ok(html.includes('خواندن درخواست‌ها ممکن نشد.'));
    assert.match(html, /data-seller-settlement-id="settlement-approved"/);
  });

  it('keeps 48px touch targets on the payout form controls (source contract)', () => {
    const control = readFileSync(
      resolve(process.cwd(), 'src/components/seller/seller-payout-request-control.tsx'),
      'utf8',
    );
    assert.match(control, /data-seller-payout-open[\s\S]*?min-h-12 seller-target/);
    assert.match(control, /data-seller-payout-submit/);
    assert.match(control, /min-h-12 seller-target/);
    assert.match(control, /data-seller-payout-iban-input/);
    assert.match(control, /data-seller-payout-note-input/);
    assert.doesNotMatch(control, /payoutRequest\.iban\b/);
  });
});
