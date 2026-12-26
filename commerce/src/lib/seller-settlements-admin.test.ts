import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PANEL_SECTIONS, isActive } from '@/components/admin/admin-nav';
import {
  SELLER_SETTLEMENT_STATUSES,
  SELLER_SETTLEMENT_STATUS_LABELS,
  SELLER_SETTLEMENT_TRANSITIONS,
  canTransitionSellerSettlement,
  nextSellerSettlementStatuses,
  type SellerSettlementStatus,
} from '@/lib/seller-settlements';

/**
 * D-205 Phase 5 Step 2 — pure admin transition vocabulary + the finance menu.
 */

describe('seller settlement admin transitions', () => {
  it('allows exactly PENDING → APPROVED | REJECTED and APPROVED → PAID', () => {
    assert.deepEqual(nextSellerSettlementStatuses('PENDING'), ['APPROVED', 'REJECTED']);
    assert.deepEqual(nextSellerSettlementStatuses('APPROVED'), ['PAID']);
    assert.deepEqual(nextSellerSettlementStatuses('PAID'), []);
    assert.deepEqual(nextSellerSettlementStatuses('REJECTED'), []);

    const allowed = new Set(['PENDING>APPROVED', 'PENDING>REJECTED', 'APPROVED>PAID']);
    for (const from of SELLER_SETTLEMENT_STATUSES) {
      for (const to of SELLER_SETTLEMENT_STATUSES) {
        assert.equal(
          canTransitionSellerSettlement(from, to),
          allowed.has(`${from}>${to}`),
          `${from} → ${to}`,
        );
      }
    }
  });

  it('covers every status in the transition map and has a Persian label for each', () => {
    assert.deepEqual(
      Object.keys(SELLER_SETTLEMENT_TRANSITIONS).sort(),
      [...SELLER_SETTLEMENT_STATUSES].sort(),
    );
    for (const status of SELLER_SETTLEMENT_STATUSES as readonly SellerSettlementStatus[]) {
      const label = SELLER_SETTLEMENT_STATUS_LABELS[status];
      assert.ok(label.length > 0, status);
    }
  });
});

describe('admin finance navigation entry', () => {
  it('links /admin/finance from the grouped sidebar with a real destination', () => {
    const items = PANEL_SECTIONS.flatMap((section) => section.items);
    const finance = items.find((item) => String(item.href) === '/admin/finance');
    assert.ok(finance, 'finance nav item exists');
    assert.equal(finance.label, 'مالی فروشندگان');
    assert.equal(finance.icon, 'finance');
    assert.equal(isActive('/admin/finance', String(finance.href)), true);
    assert.equal(isActive('/admin/orders', String(finance.href)), false);
  });

  it('keeps every sidebar item a real route (no disabled placeholder in the admin sidebar data)', () => {
    const items = PANEL_SECTIONS.flatMap((section) => section.items);
    assert.ok(items.length > 0);
    for (const item of items) {
      assert.match(item.href, /^\/admin(?:\/|$)/, item.label);
      assert.ok(item.label.length > 0, item.href);
    }
  });
});
