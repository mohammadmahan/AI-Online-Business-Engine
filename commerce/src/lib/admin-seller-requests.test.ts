import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildAdminSellerSocialRequestRows,
  type AdminSellerSocialRequestSource,
} from '@/lib/admin-seller-requests';

/**
 * D-205 Phase 4 (Step 4) — the admin queue row mapping.
 *
 * Only PENDING Telegram seller requests enter the decision queue. The row
 * carries the seller/shop name, product title/slug/status, submission time and
 * the two lookups the page supplies: the product preview image and whether a
 * TELEGRAM draft already exists (approval reuses it).
 */

const AT = new Date('2026-12-23T10:00:00.000Z');

function source(
  overrides: Partial<AdminSellerSocialRequestSource> = {},
): AdminSellerSocialRequestSource {
  return {
    request: {
      id: '11111111-1111-4111-8111-111111111111',
      channel: 'TELEGRAM',
      status: 'PENDING',
      createdAt: AT,
    },
    product: {
      id: '22222222-2222-4222-8222-222222222222',
      title: 'مانتو کتان',
      slug: 'manto-katan',
      status: 'PUBLISHED',
    },
    seller: {
      sellerId: '33333333-3333-4333-8333-333333333333',
      shopName: 'فروشگاه الف',
      phone: '09120000001',
    },
    ...overrides,
  };
}

describe('buildAdminSellerSocialRequestRows', () => {
  it('maps a pending request with seller, product, image and existing draft', () => {
    const rows = buildAdminSellerSocialRequestRows([source()], {
      imageByProduct: new Map([['22222222-2222-4222-8222-222222222222', '/media/p.jpg']]),
      telegramDraftByProduct: new Map([
        ['22222222-2222-4222-8222-222222222222', '44444444-4444-4444-8444-444444444444'],
      ]),
    });
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0], {
      id: '11111111-1111-4111-8111-111111111111',
      productId: '22222222-2222-4222-8222-222222222222',
      productTitle: 'مانتو کتان',
      productSlug: 'manto-katan',
      productStatus: 'PUBLISHED',
      productImageUrl: '/media/p.jpg',
      channel: 'TELEGRAM',
      createdAt: AT,
      sellerShopName: 'فروشگاه الف',
      sellerPhone: '09120000001',
      existingDraftId: '44444444-4444-4444-8444-444444444444',
    });
  });

  it('keeps only PENDING TELEGRAM requests in the decision queue', () => {
    const rows = buildAdminSellerSocialRequestRows(
      [
        source(),
        source({ request: { ...source().request, id: 'r-approved', status: 'APPROVED' } }),
        source({ request: { ...source().request, id: 'r-rejected', status: 'REJECTED' } }),
      ],
      { imageByProduct: new Map(), telegramDraftByProduct: new Map() },
    );
    assert.deepEqual(
      rows.map((row) => row.id),
      ['11111111-1111-4111-8111-111111111111'],
    );
  });

  it('handles a vanished seller, no image and no existing draft', () => {
    const rows = buildAdminSellerSocialRequestRows([source({ seller: null })], {
      imageByProduct: new Map(),
      telegramDraftByProduct: new Map(),
    });
    assert.equal(rows[0]?.sellerShopName, null);
    assert.equal(rows[0]?.sellerPhone, null);
    assert.equal(rows[0]?.productImageUrl, null);
    assert.equal(rows[0]?.existingDraftId, null);
  });
});
