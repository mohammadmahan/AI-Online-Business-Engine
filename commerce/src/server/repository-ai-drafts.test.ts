import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createMemoryRepository } from '@/server/repository-memory';

describe('repository — scoped AI draft facts read', () => {
  it('returns the canonical active SKU scoped to the product and sorts deterministically', async () => {
    const repository = createMemoryRepository();
    const first = await repository.createProductGraph({
      product: {
        categoryId: 'cat-1',
        title: 'محصول الف',
        slug: 'product-a',
        basePrice: 1_000_000,
        discountPrice: null,
        descriptionRaw: 'توضیح الف',
        descriptionHtml: '<p>الف</p>',
        fabricType: 'کتان',
        season: 'تابستان',
        careInstructions: null,
        status: 'PUBLISHED',
      },
      variants: [
        { sku: 'A-Z-S', colorName: 'زرد', colorHex: '#ffff00', size: 'S', stockQuantity: 1, priceOverride: null },
        { sku: 'A-B-M', colorName: 'آبی', colorHex: '#0000ff', size: 'M', stockQuantity: 2, priceOverride: null },
        { sku: 'A-A-M', colorName: 'آبی', colorHex: '#0000ff', size: 'L', stockQuantity: 3, priceOverride: null },
      ],
      images: [],
    });
    const second = await repository.createProductGraph({
      product: {
        categoryId: 'cat-1',
        title: 'محصول ب',
        slug: 'product-b',
        basePrice: 1_000_000,
        discountPrice: null,
        descriptionRaw: 'توضیح ب',
        descriptionHtml: '<p>ب</p>',
        fabricType: 'کتان',
        season: 'تابستان',
        careInstructions: null,
        status: 'PUBLISHED',
      },
      variants: [
        { sku: 'B-ONLY-S', colorName: 'مشکی', colorHex: '#000000', size: 'S', stockQuantity: 4, priceOverride: null },
      ],
      images: [],
    });
    assert.equal(await repository.getProductPrimaryVariantSku(first.productId), 'A-A-M');
    assert.equal(await repository.getProductPrimaryVariantSku(second.productId), 'B-ONLY-S');
    assert.equal(
      await repository.getProductPrimaryVariantSku('00000000-0000-4000-8000-000000000000'),
      null,
    );
    const totals = await repository.listProductStockTotals([first.productId]);
    assert.equal(totals[first.productId], 6);
  });

  it('deleting a draft product cascades its AI drafts in the memory double', async () => {
    const repository = createMemoryRepository({
      sellers: [{ phone: '09120009999', shopName: 'فروشگاه', slug: 'shop-cascade', status: 'ACTIVE' }],
    });
    const seller = await repository.findSellerLogin('09120009999');
    assert.ok(seller);
    const created = await repository.createProductGraph({
      product: {
        categoryId: 'cat-1',
        title: 'محصول فروشنده',
        slug: 'seller-product',
        basePrice: 1_000_000,
        discountPrice: null,
        descriptionRaw: 'توضیح',
        descriptionHtml: '<p>توضیح</p>',
        fabricType: 'کتان',
        season: 'تابستان',
        careInstructions: null,
        status: 'DRAFT',
        sellerId: seller.sellerId,
      },
      variants: [
        { sku: 'SELLER-1', colorName: 'مشکی', colorHex: '#000000', size: 'S', stockQuantity: 4, priceOverride: null },
      ],
      images: [],
    });
    await repository.createAiDraft({
      id: '11111111-1111-4111-8111-111111111111',
      productId: created.productId,
      text: 'متن',
      mode: 'deterministic',
      facts: { productName: 'محصول فروشنده', priceText: '۱٬۰۰۰٬۰۰۰', stockText: '۴', sku: 'SELLER-1' },
      model: '',
      createdBy: 'admin',
      createdAt: new Date('2026-12-31T10:00:00.000Z'),
      updatedAt: new Date('2026-12-31T10:00:00.000Z'),
    });
    assert.equal((await repository.listAiDraftsByProduct(created.productId)).length, 1);
    assert.equal(await repository.deleteSellerDraftProduct(seller.sellerId, created.productId), true);
    assert.equal((await repository.listAiDraftsByProduct(created.productId)).length, 0);
  });
});
