import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { StockLedgerTable } from '@/components/admin/stock-ledger-table';
import { formatCountFa, formatDateTimeFa } from '@/lib/format';
import { STOCK_MOVEMENT_REASONS } from '@/lib/stock-ledger';
import type { StockMovementLedgerRow } from '@/server/repository';

/**
 * D-198 Milestone 2 — the read-only ledger table rendered server-side.
 *
 * Pins the empty state, signed deltas, Persian labels, accessible table
 * caption/region, optional order link and the absence of write controls.
 */

const T0 = new Date('2026-12-21T09:00:00.000Z');
const T1 = new Date('2026-12-21T09:05:00.000Z');
const ORDER_ID = '11111111-1111-4111-8111-111111111111';

function row(overrides: Partial<StockMovementLedgerRow> = {}): StockMovementLedgerRow {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    variantId: '33333333-3333-4333-8333-333333333333',
    orderId: ORDER_ID,
    movementKind: 'RESERVATION',
    quantityDelta: -2,
    resultingStock: 3,
    source: 'STOREFRONT',
    reason: STOCK_MOVEMENT_REASONS.CHECKOUT_RESERVATION,
    createdAt: T0,
    productId: '44444444-4444-4444-8444-444444444444',
    productTitle: 'مانتو کتان',
    sku: 'MANTO-BLK-M',
    size: 'M',
    colorName: 'مشکی',
    ...overrides,
  };
}

describe('StockLedgerTable — read-only stock history', () => {
  it('shows an honest empty ledger state and no write controls', () => {
    const html = renderToStaticMarkup(
      createElement(StockLedgerTable, {
        rows: [],
        title: 'دفترچهٔ تغییرات موجودی',
        description: 'توضیح',
        emptyMessage: 'هنوز هیچ تغییری ثبت نشده است.',
        caption: 'دفترچهٔ تغییرات موجودی',
      }),
    );
    assert.match(html, /data-stock-ledger-count="0"/);
    assert.match(html, /data-stock-ledger-empty/);
    assert.match(html, /هنوز هیچ تغییری ثبت نشده است/);
    assert.doesNotMatch(html, /data-stock-movement-row=/);
    assert.doesNotMatch(html, /<button/);
    assert.doesNotMatch(html, /<form/);
  });

  it('renders signed deltas, labels, order link and timeline attributes', () => {
    const manual = row({
      id: '55555555-5555-4555-8555-555555555555',
      orderId: null,
      movementKind: 'MANUAL_ADJUST',
      quantityDelta: 4,
      resultingStock: 9,
      source: 'MERCHANT_PANEL',
      reason: STOCK_MOVEMENT_REASONS.MANUAL_ADJUSTMENT,
      createdAt: T1,
    });
    const html = renderToStaticMarkup(
      createElement(StockLedgerTable, {
        rows: [manual, row()],
        title: 'دفترچهٔ تغییرات موجودی',
        description: 'توضیح',
        emptyMessage: 'خالی',
        caption: 'دفترچهٔ تغییرات موجودی',
        showOrderLink: true,
      }),
    );

    assert.match(html, /data-stock-ledger-count="2"/);
    assert.match(html, /role="region"/);
    assert.match(html, /aria-label="دفترچهٔ تغییرات موجودی"/);
    assert.match(html, /data-stock-movement-kind="MANUAL_ADJUST"/);
    assert.match(html, /data-stock-movement-kind="RESERVATION"/);
    assert.match(html, /data-stock-movement-delta="-2"/);
    assert.match(html, /data-stock-movement-delta="4"/);
    assert.match(html, /−۲/);
    assert.match(html, /\+۴/);
    assert.match(html, /رزرو سفارش/);
    assert.match(html, /اصلاح دستی/);
    assert.match(html, /پنل مدیریت/);
    assert.match(html, /اصلاح دستی در پنل موجودی/);
    assert.match(html, new RegExp(formatDateTimeFa(T1)));
    assert.match(html, new RegExp(formatCountFa(9)));
    assert.match(html, /MANTO-BLK-M/);
    assert.match(html, new RegExp(`/admin/orders/${ORDER_ID}/slip`));
    assert.doesNotMatch(html, /<button/);
    assert.doesNotMatch(html, /<form/);
  });

  it('hides the order column and links on an order-detail ledger', () => {
    const html = renderToStaticMarkup(
      createElement(StockLedgerTable, {
        rows: [row()],
        title: 'گردش موجودی این سفارش',
        description: 'توضیح',
        emptyMessage: 'خالی',
        caption: 'گردش موجودی سفارش',
      }),
    );
    assert.match(html, /aria-label="گردش موجودی سفارش"/);
    assert.doesNotMatch(html, /\/admin\/orders\//);
    assert.doesNotMatch(html, /<a\s/);
    assert.doesNotMatch(html, /<button/);
  });
});
