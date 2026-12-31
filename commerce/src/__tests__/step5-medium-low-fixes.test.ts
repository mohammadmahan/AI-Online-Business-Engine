import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { nextRovingTabIndex } from '@/lib/roving-tabs';

/**
 * Step 5 — structural regression gates for the Medium/Low findings that could
 * be closed without a product decision (F-13–F-17, F-19–F-22, F-24, F-26,
 * F-27). Behaviour is also exercised in the browser; these tests catch a
 * refactor that drops the semantics, landmarks, keyboard wiring or copy rules.
 */

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const CSS = source('src/app/globals.css');
const PRIMITIVES = source('src/components/ui/primitives.tsx');
const TABLE_REGION = source('src/components/ui/table-scroll-region.tsx');
const ORDER_WORKSPACE = source('src/components/admin/order-workspace.tsx');
const SETTLEMENT = source('src/components/admin/settlement-manager.tsx');
const HOME_TABS = source('src/components/storefront/home-featured-tabs.tsx');
const PDP_TABS = source('src/components/storefront/product-details-tabs.tsx');

describe('Step 5 — F-13 mobile tables', () => {
  it('uses a keyboard-operable scroll region, sticks the action column from lg and stacks cards on phones', () => {
    assert.match(PRIMITIVES, /TableScrollRegion/);
    assert.match(TABLE_REGION, /role="region"/);
    assert.match(TABLE_REGION, /tabIndex=\{0\}/);
    assert.match(TABLE_REGION, /ArrowLeft/);
    assert.match(TABLE_REGION, /ArrowRight/);
    assert.match(TABLE_REGION, /Home/);
    assert.match(TABLE_REGION, /End/);
    assert.match(TABLE_REGION, /PageUp/);
    assert.match(TABLE_REGION, /PageDown/);
    assert.match(ORDER_WORKSPACE, /lg:sticky lg:end-0[^\n]*bg-surface-muted/);
    assert.match(ORDER_WORKSPACE, /lg:sticky lg:end-0[^\n]*bg-surface(?!-)/);
    assert.match(SETTLEMENT, /lg:sticky lg:end-0[^\n]*bg-surface-muted/);
    assert.match(SETTLEMENT, /lg:sticky lg:end-0[^\n]*bg-surface(?!-)/);
    assert.match(PRIMITIVES, /stackOnPhone/);
    assert.match(PRIMITIVES, /compact \? 'min-w-full' : 'min-w-0'/);
    assert.match(CSS, /\.cp-table-cards/);
    assert.match(CSS, /max-width: 39\.9375rem/);
  });
});

describe('Step 5 — F-14 404 shell and landmarks', () => {
  it('root 404 is a main with the skip-link target; each area keeps its shell', () => {
    const root = source('src/app/not-found.tsx');
    assert.match(root, /<main[\s\S]*?id="main-content"[\s\S]*?tabIndex=\{-1\}/);
    assert.match(source('src/app/admin/[...notFound]/page.tsx'), /notFound\(\)/);
    assert.match(source('src/app/admin/not-found.tsx'), /AdminNotFound/);
    assert.match(source('src/app/(seller)/seller/[...notFound]/page.tsx'), /notFound\(\)/);
    assert.match(source('src/app/(seller)/seller/not-found.tsx'), /href="\/seller"/);
    assert.match(source('src/app/(storefront)/catalog/[...notFound]/page.tsx'), /notFound\(\)/);
    assert.match(source('src/app/(storefront)/not-found.tsx'), /بازگشت به فروشگاه/);
    assert.doesNotMatch(
      source('src/app/(storefront)/layout.tsx'),
      /template: '%s · فروشگاه پوشاک'/,
      'the duplicate title template was removed from the storefront layout',
    );
  });
});

describe('Step 5 — F-15 ARIA tabs', () => {
  it('moves with direction-aware arrows, wraps and jumps Home/End', () => {
    assert.equal(nextRovingTabIndex('ArrowLeft', 0, 3, true), 1);
    assert.equal(nextRovingTabIndex('ArrowRight', 0, 3, true), 2);
    assert.equal(nextRovingTabIndex('ArrowLeft', 0, 3, false), 2);
    assert.equal(nextRovingTabIndex('ArrowRight', 0, 3, false), 1);
    assert.equal(nextRovingTabIndex('Home', 2, 3, true), 0);
    assert.equal(nextRovingTabIndex('End', 0, 3, true), 2);
    assert.equal(nextRovingTabIndex('Enter', 0, 3, true), null);
    assert.equal(nextRovingTabIndex('ArrowLeft', 0, 1, true), 0);
    assert.equal(nextRovingTabIndex('ArrowLeft', 0, 0, true), null);
  });

  it('uses roving tabindex, arrow key handlers and resolves every panel', () => {
    for (const file of [HOME_TABS, PDP_TABS]) {
      assert.match(file, /tabIndex=\{selected \? 0 : -1\}/);
      assert.match(file, /nextRovingTabIndex\(/);
      assert.match(file, /getComputedStyle\(event\.currentTarget\)\.direction === 'rtl'/);
      assert.match(file, /hidden=\{!selected\}/);
      assert.match(file, /tabIndex=\{0\}/);
    }
  });
});

describe('Step 5 — F-16 landmarks', () => {
  it('announcement bar is a named region, seller FAB is in an aside, stats are a section', () => {
    assert.match(
      source('src/components/storefront/storefront-header.tsx'),
      /<section aria-label="اطلاعیه"/,
    );
    assert.match(
      source('src/components/seller/seller-new-product-fab.tsx'),
      /<aside[\s\S]*?aria-label="اقدام سریع"[\s\S]*?lg:hidden/,
    );
    assert.match(
      source('src/app/(seller)/seller/page.tsx'),
      /<section className="flex flex-col gap-3" aria-label="آمار امروز فروشگاه">/,
    );
  });
});

describe('Step 5 — F-17 title and heading alignment', () => {
  it('promotions h1 matches nav/title and seller dashboard uses داشبورد as h1', () => {
    const promotions = source('src/app/admin/promotions/page.tsx');
    assert.equal((promotions.match(/title="تخفیف‌ها"/g) ?? []).length, 2);
    assert.doesNotMatch(promotions, /title="کدهای تخفیف"/);
    const seller = source('src/app/(seller)/seller/page.tsx');
    assert.match(seller, /title="داشبورد"/);
    assert.match(seller, /eyebrow=\{session\.shopName\}/);
  });
});

describe('Step 5 — F-19 focus first invalid', () => {
  it('finance generate and both login forms move focus on refusal', () => {
    assert.match(SETTLEMENT, /firstInvalidFieldId/);
    assert.match(SETTLEMENT, /focusFieldById/);
    assert.match(SETTLEMENT, /error=\{periodErrors\.start\}/);
    assert.match(SETTLEMENT, /error=\{periodErrors\.end\}/);
    assert.match(SETTLEMENT, /id="finance-generate-error" tabIndex=\{-1\}/);
    for (const file of [
      source('src/components/seller/seller-login-form.tsx'),
      source('src/components/admin/admin-login-form.tsx'),
    ]) {
      assert.match(file, /focusFieldById/);
      assert.match(file, /tabIndex=\{-1\}/);
    }
  });
});

describe('Step 5 — F-20 finance information architecture', () => {
  it('orders sections, adds in-page anchors, collapses commissions and drops the unit column', () => {
    const page = source('src/app/admin/finance/page.tsx');
    const settlementsAt = page.indexOf('id="finance-settlements"');
    const payoutsAt = page.indexOf('id="finance-payouts"');
    const commissionsAt = page.indexOf('id="finance-commissions"');
    assert.ok(settlementsAt > 0 && payoutsAt > settlementsAt && commissionsAt > payoutsAt);
    assert.match(page, /aria-label="بخش‌های مالی"/);
    assert.match(page, /href="#finance-commissions"/);
    const manager = source('src/components/admin/seller-commission-manager.tsx');
    assert.match(manager, /<details/);
    assert.match(manager, /<summary className="min-h-12 cursor-pointer">/);
    assert.doesNotMatch(SETTLEMENT, /<Th>واحد<\/Th>/);
    assert.doesNotMatch(SETTLEMENT, /<Code>\{row\.currency\}<\/Code>/);
    assert.doesNotMatch(SETTLEMENT, /<Code>\{row\.status\}<\/Code>/);
  });
});

describe('Step 5 — F-21 caption readability', () => {
  it('raises Persian captions and storefront small type floors', () => {
    assert.match(CSS, /--text-cp-caption: 0\.8125rem;/);
    assert.match(CSS, /--text-sf-eyebrow: 0\.75rem;/);
    assert.match(CSS, /\.sf-sale-badge\s*\{[\s\S]*?font-size: var\(--text-sf-eyebrow\);[\s\S]*?font-weight: 600;/);
    assert.match(CSS, /\.sf-home-hero-caption\s*\{[\s\S]*?font-size: 0\.75rem;/);
    const sellerFiles = [
      'src/components/seller/seller-finance-view.tsx',
      'src/components/seller/seller-payout-request-control.tsx',
      'src/components/seller/seller-social-entry.tsx',
      'src/app/(seller)/seller/page.tsx',
    ];
    for (const file of sellerFiles) {
      assert.doesNotMatch(source(file), /leading-5/);
    }
    assert.doesNotMatch(
      source('src/components/storefront/storefront-header.tsx'),
      /0\.5625rem|0\.625rem/,
    );
    assert.doesNotMatch(source('src/components/storefront/catalog-browser.tsx'), /0\.6875rem/);
  });
});

describe('Step 5 — F-22 upload-disabled copy', () => {
  it('shows one consistent upload warning and hides the storage promise', () => {
    const picker = source('src/components/seller/seller-image-picker.tsx');
    assert.match(picker, /\{uploadAllowed \? \(\s*<p className="text-cp-caption leading-6 text-ink-muted">/);
    assert.match(picker, /\) : \(\s*<Banner tone="warning" title="بارگذاری تصویر در این نصب فعال نیست">/);
    const spin = source('src/components/admin/spin-uploader.tsx');
    assert.match(spin, /showBlockedBanner = true/);
    assert.match(spin, /\{uploadBlocked && showBlockedBanner \? \(/);
    assert.match(
      source('src/components/admin/product-ingestion-form.tsx'),
      /<SpinUploader[\s\S]*?showBlockedBanner=\{false\}/,
    );
  });
});

describe('Step 5 — F-24 heading order', () => {
  it('uses an h2 for the current gallery after the page h1', () => {
    const editor = source('src/components/admin/product-image-editor.tsx');
    assert.match(editor, /<h2 className="mb-2 text-cp-label font-semibold text-ink">/);
    assert.doesNotMatch(editor, /<h3 className="mb-2 text-cp-label font-semibold text-ink">/);
  });
});

describe('Step 5 — F-26 favicon', () => {
  it('ships a real multi-size favicon in the app root', () => {
    const path = resolve(process.cwd(), 'src/app/favicon.ico');
    assert.equal(existsSync(path), true);
    assert.ok(statSync(path).size > 100);
    const bytes = readFileSync(path);
    assert.equal(bytes.readUInt16LE(0), 0);
    assert.equal(bytes.readUInt16LE(2), 1);
    assert.ok(bytes.readUInt16LE(4) >= 1);
  });
});

describe('Step 5 — F-27 date hint and format', () => {
  it('labels both datetime fields as Gregorian/local and formats with Persian separator + ساعت', () => {
    assert.match(SETTLEMENT, /hint="میلادی و به وقت محلی مرورگر؛ بازه به‌صورت \[شروع، پایان\) اعمال می‌شود\."/);
    assert.match(SETTLEMENT, /hint="میلادی و به وقت محلی مرورگر\."/);
    assert.match(source('src/lib/format.ts'), /، ساعت \$\{time\}/);
  });
});
