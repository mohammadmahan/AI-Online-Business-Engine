import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { orderItemSellerStatus } from '@/db/schema';
import {
  SELLER_ITEM_TRANSITIONS,
  SELLER_ORDER_ITEM_STATUS_LABELS,
  SELLER_ORDER_ITEM_STATUSES,
  canSellerItemTransition,
  isSellerItemTerminal,
  isSellerOrderItemStatus,
  nextSellerItemStatuses,
  type SellerOrderItemStatus,
} from '@/lib/seller-orders';

/**
 * D-205 Phase 3 — the per-item seller status vocabulary and its transitions.
 *
 * The browser-safe vocabulary must stay identical to the database enum (the
 * schema is the authority), and the transition map is the single source of
 * truth for the buttons the seller sees AND the refusal the server returns.
 */

describe('seller order item status mirror', () => {
  it('matches the database enum exactly', () => {
    assert.deepEqual(
      [...SELLER_ORDER_ITEM_STATUSES].sort(),
      [...orderItemSellerStatus.enumValues].sort(),
    );
  });

  it('refuses anything outside the closed vocabulary', () => {
    for (const status of SELLER_ORDER_ITEM_STATUSES) {
      assert.equal(isSellerOrderItemStatus(status), true);
    }
    assert.equal(isSellerOrderItemStatus('CANCELLED'), false);
    assert.equal(isSellerOrderItemStatus('PROCESSING'), false);
    assert.equal(isSellerOrderItemStatus('new'), false);
    assert.equal(isSellerOrderItemStatus(null), false);
    assert.equal(isSellerOrderItemStatus(undefined), false);
  });
});

describe('seller item transitions — one-way, adjacent step only', () => {
  it('covers every status in the vocabulary', () => {
    assert.deepEqual(
      Object.keys(SELLER_ITEM_TRANSITIONS).sort(),
      [...SELLER_ORDER_ITEM_STATUSES].sort(),
    );
  });

  it('allows exactly NEW → PREPARING and PREPARING → SHIPPED', () => {
    assert.deepEqual(nextSellerItemStatuses('NEW'), ['PREPARING']);
    assert.deepEqual(nextSellerItemStatuses('PREPARING'), ['SHIPPED']);
    assert.deepEqual(nextSellerItemStatuses('SHIPPED'), []);
    assert.equal(canSellerItemTransition('NEW', 'PREPARING'), true);
    assert.equal(canSellerItemTransition('PREPARING', 'SHIPPED'), true);
  });

  it('refuses skips, back-edges, self-transitions and terminal moves', () => {
    const all: SellerOrderItemStatus[] = [...SELLER_ORDER_ITEM_STATUSES];
    const allowed = new Set(['NEW>PREPARING', 'PREPARING>SHIPPED']);
    for (const from of all) {
      for (const to of all) {
        assert.equal(
          canSellerItemTransition(from, to),
          allowed.has(`${from}>${to}`),
          `${from} → ${to}`,
        );
      }
    }
    // Explicitly: no skipping NEW → SHIPPED, no back-edges, no self.
    assert.equal(canSellerItemTransition('NEW', 'SHIPPED'), false);
    assert.equal(canSellerItemTransition('PREPARING', 'NEW'), false);
    assert.equal(canSellerItemTransition('SHIPPED', 'PREPARING'), false);
    assert.equal(canSellerItemTransition('SHIPPED', 'SHIPPED'), false);
    assert.equal(canSellerItemTransition('NEW', 'NEW'), false);
  });

  it('marks only SHIPPED terminal', () => {
    assert.equal(isSellerItemTerminal('NEW'), false);
    assert.equal(isSellerItemTerminal('PREPARING'), false);
    assert.equal(isSellerItemTerminal('SHIPPED'), true);
  });
});

describe('OD-P3-1 — shared Persian display labels', () => {
  it('covers every stored status code with a distinct Persian label', () => {
    assert.deepEqual(
      Object.keys(SELLER_ORDER_ITEM_STATUS_LABELS).sort(),
      [...SELLER_ORDER_ITEM_STATUSES].sort(),
    );
    const labels = SELLER_ORDER_ITEM_STATUSES.map((status) => SELLER_ORDER_ITEM_STATUS_LABELS[status]);
    for (const [status, label] of Object.entries(SELLER_ORDER_ITEM_STATUS_LABELS)) {
      assert.ok(label.length > 0, status);
      assert.notEqual(label, status, `${status} must not display its raw code`);
      assert.match(label, /[\u0600-\u06FF]/, `${status} must be Persian`);
    }
    assert.equal(new Set(labels).size, labels.length);
    assert.deepEqual(SELLER_ORDER_ITEM_STATUS_LABELS, {
      NEW: 'جدید',
      PREPARING: 'در حال آماده‌سازی',
      SHIPPED: 'ارسال‌شده',
    });
  });
});
