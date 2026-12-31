import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

/**
 * Owner decisions (2026-12-28) — F-18 Persian order-status labels and F-25
 * unified primary-action token. Structural gates complement the browser check.
 */
const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const CSS = source('src/app/globals.css');
const SELLER_CONTROL = source('src/components/seller/seller-order-item-status-control.tsx');
const SELLER_LIST = source('src/app/(seller)/seller/orders/page.tsx');
const SELLER_DETAIL = source('src/app/(seller)/seller/orders/[id]/page.tsx');
const ADMIN_WORKSPACE = source('src/components/admin/order-workspace.tsx');
const ADMIN_ORDERS = source('src/app/admin/orders/page.tsx');
const ADMIN_SLIP = source('src/components/admin/packing-slip.tsx');
const SETTLEMENT_MANAGER = source('src/components/admin/settlement-manager.tsx');
const PAYOUT_REQUEST_MANAGER = source('src/components/admin/payout-request-manager.tsx');
const PAYOUT_APPROVAL_QUEUE = source('src/components/admin/payout-approval-queue.tsx');
const JOB_LOG_TABLE = source('src/components/admin/job-log-table.tsx');
const SELLER_SERVICE = source('src/server/services/seller-orders.ts');

describe('F-18 — Persian order-status labels across seller and admin', () => {
  it('seller status control uses labels, the existing Modal, and one-way wording', () => {
    assert.match(SELLER_CONTROL, /SELLER_ORDER_ITEM_STATUS_LABELS/);
    assert.match(SELLER_CONTROL, /<Modal/);
    assert.match(SELLER_CONTROL, /useOpenerFocusReturn/);
    assert.match(SELLER_CONTROL, /یک‌طرفه/);
    assert.match(SELLER_CONTROL, /بازگشت به وضعیت پیشین/);
    assert.doesNotMatch(SELLER_CONTROL, /<span className="cp-code"/);
    assert.doesNotMatch(SELLER_CONTROL, /تغییر وضعیت به <span/);
  });

  it('order lists/details render Persian labels only — no raw status codes', () => {
    assert.match(SELLER_LIST, /ORDER_STATUS_LABELS\[row\.status\]/);
    assert.doesNotMatch(SELLER_LIST, /<span className="cp-code">\{row\.status\}<\/span>/);
    assert.match(SELLER_DETAIL, /ORDER_STATUS_LABELS\[order\.status\]/);
    assert.match(SELLER_DETAIL, /SELLER_ORDER_ITEM_STATUS_LABELS\[item\.sellerStatus\]/);
    assert.doesNotMatch(SELLER_DETAIL, /<span className="cp-code">\{order\.status\}<\/span>/);
    assert.doesNotMatch(SELLER_DETAIL, /\{item\.sellerStatus\}\s*<\/span>/);

    assert.match(ADMIN_WORKSPACE, /ORDER_STATUS_LABELS\[effectiveStatus\]/);
    assert.doesNotMatch(ADMIN_WORKSPACE, /\{effectiveStatus\}<\/span>/);
    assert.doesNotMatch(ADMIN_WORKSPACE, /\{status\}\)/);
    assert.doesNotMatch(ADMIN_WORKSPACE, /\{pendingChange\.status\}<\/span>/);
    assert.doesNotMatch(ADMIN_ORDERS, /cp-code[\s\S]{0,160}\{row\.status\}/);
    assert.doesNotMatch(ADMIN_SLIP, /\{order\.status\}<\/span>/);
    for (const [name, text] of [
      ['settlement-manager', SETTLEMENT_MANAGER],
      ['payout-request-manager', PAYOUT_REQUEST_MANAGER],
      ['payout-approval-queue', PAYOUT_APPROVAL_QUEUE],
      ['job-log-table', JOB_LOG_TABLE],
    ] as const) {
      assert.doesNotMatch(
        text,
        /<Code>\{row\.status\}<\/Code>/,
        `${name} repeats no raw Latin status beside its badge`,
      );
    }
    assert.match(SELLER_SERVICE, /SELLER_ORDER_ITEM_STATUS_LABELS\[item\.sellerStatus\]/);
    assert.match(SELLER_SERVICE, /SELLER_ORDER_ITEM_STATUS_LABELS\[to\]/);
  });
});

describe('F-25 — unified primary-action token', () => {
  it('one token is defined once and aliased on every surface', () => {
    assert.equal((CSS.match(/#1e40af/gi) ?? []).length, 1);
    assert.match(CSS, /--primary-action:\s*#1e40af;/);
    assert.match(CSS, /--primary-action-ink:\s*#ffffff;/);
    assert.match(CSS, /--cp-primary:\s*var\(--primary-action\);/);
    assert.match(CSS, /--sf-primary:\s*var\(--primary-action\);/);
    assert.match(CSS, /--sf-primary-ink:\s*var\(--primary-action-ink\);/);
    assert.match(CSS, /--color-sf-primary:\s*var\(--sf-primary\);/);
  });

  it('primary buttons use the shared token in storefront, admin and seller', () => {
    const primitives = source('src/components/storefront/storefront-primitives.tsx');
    const primaryLine = primitives.slice(primitives.indexOf('primary:'), primitives.indexOf('invert:'));
    assert.match(primaryLine, /bg-sf-primary/);
    assert.match(primaryLine, /text-sf-primary-ink/);
    assert.doesNotMatch(primaryLine, /bg-sf-ink|text-sf-ink-inverse/);
    assert.match(primaryLine, /px-6 py-3/, 'the shared primary CTA keeps the locked 12/24 padding');
    for (const file of [
      'src/components/storefront/fashion-hero.tsx',
      'src/app/(storefront)/page.tsx',
    ]) {
      const text = source(file);
      assert.match(text, /sfButton\.primary/, `${file} primary CTA uses the shared primary button`);
      assert.doesNotMatch(text, /SOLID_CTA/, `${file} carries no local primary CTA copy`);
    }
    assert.match(
      source('src/app/(storefront)/not-found.tsx'),
      /bg-sf-primary[^\n]*text-sf-primary-ink/,
      'the not-found primary CTA uses the unified token',
    );
    assert.match(source('src/components/ui/primitives.tsx'), /primary: `\$\{buttonBase\} border-primary bg-primary text-on-primary/);
    assert.match(
      source('src/components/seller/seller-new-product-fab.tsx'),
      /border-primary bg-primary[^\n]*text-on-primary/,
    );
    const product = source('../PRODUCT.md');
    assert.match(product, /--primary-action.*#1e40af/);
    const report = source('../docs/reports/admin-design-system-2026-12-24.md');
    assert.match(report, /--primary-action/);
    assert.doesNotMatch(report, /green primary/i);
  });
});
