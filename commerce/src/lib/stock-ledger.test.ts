import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  STOCK_MOVEMENT_KIND_LABELS,
  STOCK_MOVEMENT_KIND_TONES,
  STOCK_MOVEMENT_KINDS,
  STOCK_MOVEMENT_REASONS,
  STOCK_MOVEMENT_REASON_LABELS,
  STOCK_MOVEMENT_SOURCES,
  STOCK_MOVEMENT_SOURCE_LABELS,
  isStockMovementKind,
  isStockMovementSource,
  stockMovementKindForRestock,
  stockMovementReasonLabel,
  stockMovementSourceLabel,
} from '@/lib/stock-ledger';

/**
 * D-198 Milestone 2 — the pure stock-ledger vocabulary and display helpers.
 *
 * The database enums, repository writers and admin ledger table all read these
 * lists, so an unknown movement kind/source cannot drift between them.
 */

describe('D-198 stock ledger vocabulary', () => {
  it('keeps the closed movement kinds and sources', () => {
    assert.deepEqual(STOCK_MOVEMENT_KINDS, [
      'RESERVATION',
      'CANCEL',
      'RETURN',
      'MANUAL_ADJUST',
    ]);
    assert.deepEqual(STOCK_MOVEMENT_SOURCES, [
      'STOREFRONT',
      'MERCHANT_PANEL',
      'PAYMENT_CALLBACK',
      'SYSTEM',
    ]);

    for (const kind of STOCK_MOVEMENT_KINDS) {
      assert.equal(isStockMovementKind(kind), true);
      assert.ok(STOCK_MOVEMENT_KIND_LABELS[kind].length > 0);
      assert.ok(STOCK_MOVEMENT_KIND_TONES[kind].length > 0);
    }
    for (const source of STOCK_MOVEMENT_SOURCES) {
      assert.equal(isStockMovementSource(source), true);
      assert.ok(STOCK_MOVEMENT_SOURCE_LABELS[source].length > 0);
    }

    assert.equal(isStockMovementKind('UNKNOWN_KIND'), false);
    assert.equal(isStockMovementSource('UNKNOWN_SOURCE'), false);
  });

  it('maps restocking statuses to ledger kinds and leaves others alone', () => {
    assert.equal(stockMovementKindForRestock('CANCELLED'), 'CANCEL');
    assert.equal(stockMovementKindForRestock('RETURNED'), 'RETURN');
    assert.equal(stockMovementKindForRestock('PAID'), null);
    assert.equal(stockMovementKindForRestock('SHIPPED'), null);
    assert.equal(stockMovementKindForRestock('UNKNOWN'), null);
  });

  it('labels every closed reason and falls back to a stored token', () => {
    for (const reason of Object.values(STOCK_MOVEMENT_REASONS)) {
      assert.ok(STOCK_MOVEMENT_REASON_LABELS[reason].length > 0);
      assert.equal(stockMovementReasonLabel(reason), STOCK_MOVEMENT_REASON_LABELS[reason]);
    }
    assert.equal(stockMovementReasonLabel('FUTURE_REASON'), 'FUTURE_REASON');
    assert.equal(stockMovementSourceLabel('FUTURE_SOURCE'), 'FUTURE_SOURCE');
  });
});
