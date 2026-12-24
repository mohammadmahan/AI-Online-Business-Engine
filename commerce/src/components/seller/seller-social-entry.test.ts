import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import {
  SellerDashboardSocialEntry,
  SellerProductSocialEntry,
} from '@/components/seller/seller-social-entry';
import { SELLER_SOCIAL_PAGE_TITLE } from '@/lib/seller-social-ui';

/**
 * D-205 Phase 4 (Step 3) — the two entry points to /seller/social (OD-P4-5).
 *
 * The dashboard card is always rendered for the signed-in ACTIVE seller. The
 * product-detail entry appears ONLY for the seller's own PUBLISHED product
 * with an image; draft, archived, rejected, store-owned, foreign, image-less
 * and suspended-seller cases render no link at all.
 */

describe('dashboard entry point', () => {
  it('renders a mobile-friendly link to /seller/social labelled انتشار در تلگرام', () => {
    const html = renderToStaticMarkup(SellerDashboardSocialEntry());
    assert.match(html, /href="\/seller\/social"/);
    assert.equal(html.includes(SELLER_SOCIAL_PAGE_TITLE), true);
    assert.match(html, /min-h-12/);
    assert.match(html, /seller-target/);
    assert.match(html, /data-seller-social-entry/);
  });
});

describe('product-detail entry point', () => {
  const base = {
    sellerId: 'seller-a',
    productSellerId: 'seller-a',
    productStatus: 'PUBLISHED' as const,
    imageCount: 1,
  };

  it('renders the link for the seller’s own PUBLISHED product with an image', () => {
    const html = renderToStaticMarkup(SellerProductSocialEntry(base));
    assert.match(html, /href="\/seller\/social"/);
    assert.equal(html.includes(SELLER_SOCIAL_PAGE_TITLE), true);
    assert.match(html, /min-h-12/);
    assert.match(html, /seller-target/);
  });

  it('renders nothing for draft, archived, rejected (DRAFT) and image-less products', () => {
    for (const input of [
      { ...base, productStatus: 'DRAFT' as const },
      { ...base, productStatus: 'ARCHIVED' as const },
      { ...base, productStatus: 'DRAFT' as const, imageCount: 1 },
      { ...base, imageCount: 0 },
    ]) {
      const html = renderToStaticMarkup(SellerProductSocialEntry(input));
      assert.equal(html.includes('/seller/social'), false, JSON.stringify(input));
      assert.equal(html.includes(SELLER_SOCIAL_PAGE_TITLE), false, JSON.stringify(input));
    }
  });

  it('renders nothing for a store-owned, foreign or suspended-seller product', () => {
    for (const input of [
      { ...base, productSellerId: null },
      { ...base, productSellerId: 'seller-b' },
      { ...base, sellerStatus: 'SUSPENDED' as const },
      { ...base, sellerStatus: null },
    ]) {
      const html = renderToStaticMarkup(SellerProductSocialEntry(input));
      assert.equal(html.includes('/seller/social'), false, JSON.stringify(input));
    }
  });
});
