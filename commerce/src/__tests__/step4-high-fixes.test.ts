import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

/**
 * Step 4 — structural regression gates for the High findings fixed in this
 * step (F-02, F-03, F-04, F-05, F-06, F-07, F-08, F-10, F-11, F-12).
 *
 * Behaviour is proven in the browser checks; these assertions catch a refactor
 * that silently drops the semantic attributes or re-introduces the old 44px /
 * hardcoded-link / aria-label patterns.
 */

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const CSS = source('src/app/globals.css');
const HEADER = source('src/components/storefront/storefront-header.tsx');
const FOOTER = source('src/components/storefront/storefront-footer.tsx');
const HOME = source('src/app/(storefront)/page.tsx');
const CHECKOUT = source('src/components/storefront/checkout-form.tsx');
const PRIMITIVES = source('src/components/ui/primitives.tsx');
const PRODUCT_ACTIONS = source('src/components/storefront/product-card-actions.tsx');
const SELLER_LAYOUT = source('src/app/(seller)/layout.tsx');
const SELLER_NAV = source('src/components/seller/seller-bottom-nav.tsx');
const SELLER_FAB = source('src/components/seller/seller-new-product-fab.tsx');
const SELLER_PRODUCTS = source('src/app/(seller)/seller/products/page.tsx');
const SELLER_PRODUCT_FORM = source('src/components/seller/seller-product-form.tsx');
const SELLER_LOGIN = source('src/components/seller/seller-login-form.tsx');
const ADMIN_LOGIN = source('src/components/admin/admin-login-form.tsx');
const SETTLEMENT = source('src/components/admin/settlement-manager.tsx');
const SELLER_PROFILE = source('src/components/seller/seller-profile-form.tsx');

describe('Step 4 High fixes — storefront names and targets', () => {
  it('F-02 / F-03: brand and checkout submit take their name from visible text', () => {
    assert.doesNotMatch(HEADER, /aria-label="فروشگاه پوشاک"/);
    assert.match(HEADER, /فروشگاه پوشاک/);
    assert.doesNotMatch(CHECKOUT, /aria-label="ثبت سفارش"/);
    assert.match(CHECKOUT, /ثبت نهایی و پرداخت/);
  });

  it('F-04: primary storefront controls and footer links are 48px', () => {
    assert.match(HEADER, /min-h-12 w-full/);
    assert.match(HEADER, /size-12 items-center justify-center/);
    assert.match(source('src/components/storefront/home-featured-tabs.tsx'), /min-h-12/);
    assert.match(source('src/components/storefront/product-experience.tsx'), /size-12/);
    assert.match(source('src/components/storefront/product-card.tsx'), /min-h-12/);
    assert.match(source('src/components/storefront/home-product-row.tsx'), /min-h-12/);
    assert.match(FOOTER, /min-h-12 items-center px-1/);
    assert.doesNotMatch(FOOTER, /min-h-9/);
    for (const file of [
      'src/components/storefront/catalog-browser.tsx',
      'src/components/storefront/product-experience.tsx',
      'src/components/storefront/product-card.tsx',
      'src/components/storefront/home-product-row.tsx',
      'src/components/storefront/home-featured-tabs.tsx',
      'src/components/storefront/cart-line-item.tsx',
      'src/components/storefront/cart-drawer.tsx',
      'src/components/storefront/product-gallery.tsx',
      'src/components/storefront/product-details-tabs.tsx',
      'src/components/storefront/checkout-page-header.tsx',
      'src/components/storefront/catalog-page-header.tsx',
    ]) {
      const text = source(file);
      assert.equal(/\bmin-h-11\b|\bsize-11\b/.test(text), false, `${file} still has a 44px control`);
    }
    assert.match(CHECKOUT, /min-h-12 cursor-pointer/);
    assert.match(CSS, /\.sf-radio\s*\{[\s\S]*?width: 1\.25rem;[\s\S]*?height: 1\.25rem;/);
    assert.match(CSS, /\.sf-checkbox\s*\{[\s\S]*?width: 1\.25rem;[\s\S]*?height: 1\.25rem;/);
  });

  it('F-05: the control-boundary token is dark enough for 3:1 and used by forms/search', () => {
    assert.match(CSS, /--sf-edge-strong:\s*#6b7280;/);
    assert.match(HEADER, /border-b border-sf-edge-strong/);
    assert.match(source('src/components/storefront/storefront-primitives.tsx'), /border-sf-edge-strong/);
  });
});

describe('Step 4 High fixes — seller and admin surfaces', () => {
  it('F-06: ghostDanger uses the darker danger ink', () => {
    assert.match(PRIMITIVES, /ghostDanger:[^\n]*text-danger-ink/);
    assert.doesNotMatch(PRIMITIVES, /ghostDanger:[^\n]*text-danger\b(?!-)/);
  });

  it('F-07: Field injects required/describedby/invalid, and named forms refuse natively', () => {
    assert.match(PRIMITIVES, /aria-required/);
    assert.match(PRIMITIVES, /aria-invalid/);
    assert.match(PRIMITIVES, /aria-describedby/);
    assert.match(PRIMITIVES, /merged\.required = true/);
    for (const form of [ADMIN_LOGIN, SELLER_LOGIN, SELLER_PRODUCT_FORM, SELLER_PROFILE]) {
      assert.match(form, /<form[\s\S]*?noValidate/);
    }
    assert.match(ADMIN_LOGIN, /id="admin-login-error"/);
    assert.match(SELLER_LOGIN, /id="seller-login-error"/);
    assert.match(SETTLEMENT, /id="finance-generate-error"/);
    assert.match(SETTLEMENT, /generateResult\?\.tone === 'danger'/);
  });

  it('F-08: Quick View restores focus to its opener', () => {
    assert.match(PRODUCT_ACTIONS, /useOpenerFocusReturn/);
    assert.match(PRODUCT_ACTIONS, /onOpenAutoFocus=\{quickViewFocus\.onOpenAutoFocus\}/);
    assert.match(PRODUCT_ACTIONS, /onCloseAutoFocus=\{quickViewFocus\.onCloseAutoFocus\}/);
  });

  it('F-10 / F-11: seller desktop shell, desktop nav and route-scoped mobile FAB', () => {
    assert.match(SELLER_LAYOUT, /SellerDesktopNav/);
    assert.equal((SELLER_LAYOUT.match(/lg:max-w-\[var\(--shell-max\)\]/g) ?? []).length, 2);
    assert.match(SELLER_LAYOUT, /lg:px-8/);
    assert.match(SELLER_NAV, /lg:hidden/);
    assert.match(SELLER_NAV, /export function SellerDesktopNav/);
    assert.match(SELLER_FAB, /pathname !== '\/seller\/products'/);
    assert.match(SELLER_FAB, /lg:hidden/);
    assert.match(SELLER_PRODUCTS, /min-h-12 max-lg:hidden/);
    assert.match(SELLER_FAB, /data-seller-new-product-fab/);
    assert.match(SELLER_FAB, /rounded-cp-sm/, 'the FAB uses the 10px control radius');
    assert.doesNotMatch(SELLER_FAB, /rounded-full/, 'the FAB is not a pill');
  });

  it('F-12: footer/promo links come from real populated categories, dead links removed', () => {
    assert.doesNotMatch(FOOTER, /CATEGORY_LINKS/);
    assert.doesNotMatch(FOOTER, /'پالتو'|'شومیز'|'شال و روسری'/);
    assert.match(FOOTER, /categories\.map/);
    assert.match(HOME, /populatedCategories\(categories\)/);
    assert.match(HOME, /categoryCircleHref\(promoCategory\)/);
    assert.doesNotMatch(HOME, /categoryCircleHref\('پالتو'\)/);
    assert.match(HOME, /hasDiscounts \?/);
  });
});
