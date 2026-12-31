import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import { PayoutApprovalQueue } from '@/components/admin/payout-approval-queue';
import { formatDateTimeFa, formatToman } from '@/lib/format';
import { maskIranianIban } from '@/lib/seller-payout-requests';
import type { AdminSellerPayoutRequestRow } from '@/server/repository';

/**
 * B-02 — the pending payout-request cards on `/admin/approvals`.
 *
 * Each card must identify the request type, show seller, payable amount and
 * the masked IBAN, and link to the existing action view on `/admin/finance`.
 * The full IBAN must never appear in the list markup.
 */

const IBAN_FULL = 'IR820540102680020817909002';
const IBAN_MASKED = maskIranianIban(IBAN_FULL);
const AT = new Date('2026-12-26T10:00:00.000Z');

function row(
  overrides: Partial<AdminSellerPayoutRequestRow> = {},
): AdminSellerPayoutRequestRow {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    settlementId: '22222222-2222-4222-8222-222222222222',
    sellerId: '33333333-3333-4333-8333-333333333333',
    note: null,
    status: 'REQUESTED',
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
    completedBy: null,
    completedAt: null,
    createdAt: AT,
    updatedAt: AT,
    ibanMasked: IBAN_MASKED,
    sellerShopName: 'فروشگاه الف',
    settlementPeriodStart: new Date('2026-12-23T00:00:00.000Z'),
    settlementPeriodEnd: new Date('2026-12-24T00:00:00.000Z'),
    settlementPayableAmount: 1_350_000,
    settlementCurrency: 'IRT',
    settlementStatus: 'APPROVED',
    ...overrides,
  };
}

function markup(rows: AdminSellerPayoutRequestRow[]): string {
  return renderToStaticMarkup(createElement(PayoutApprovalQueue, { rows }));
}

describe('PayoutApprovalQueue — pending payout requests on /admin/approvals', () => {
  it('shows type, seller, payable amount, masked IBAN and a link to /admin/finance', () => {
    const html = markup([row()]);
    assert.equal(html.includes('درخواست پرداخت'), true);
    assert.equal(html.includes('در انتظار بررسی'), true);
    assert.equal(
      html.includes('REQUESTED'),
      false,
      'the raw Latin status code is not repeated beside the Persian badge',
    );
    assert.equal(html.includes('فروشگاه الف'), true);
    assert.equal(html.includes(formatToman(1_350_000)), true);
    assert.equal(html.includes(IBAN_MASKED), true);
    assert.equal(html.includes(IBAN_FULL), false);
    assert.equal(html.includes('IR550540102680020817909003'), false);
    assert.match(html, /data-approval-type="PAYOUT_REQUEST"/);
    assert.match(html, /data-payout-approval-id="11111111-1111-4111-8111-111111111111"/);
    assert.match(html, /data-payout-approval-iban-masked/);
    assert.match(html, /data-payout-approval-amount/);
    assert.match(
      html,
      /<a\b(?=[^>]*href="\/admin\/finance")(?=[^>]*data-payout-approval-action-link="11111111-1111-4111-8111-111111111111")[^>]*>/,
    );
    assert.equal(html.includes('بررسی و اقدام در مالی فروشندگان'), true);
    assert.equal(html.includes('min-h-12'), true);
    assert.equal(html.includes('seller-target'), true);
    assert.equal(html.includes(formatDateTimeFa(AT)), true);
    assert.equal(html.includes('<button'), false);
  });

  it('shows a zero-count empty state when no payout request is pending', () => {
    const html = markup([]);
    assert.equal(html.includes('درخواست پرداخت در انتظاری نیست'), true);
    assert.equal(html.includes('data-payout-approval-queue'), false);
    assert.equal(html.includes('<a'), false);
    assert.equal(html.includes('<button'), false);
  });
});
