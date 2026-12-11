import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { toDescriptionHtml } from '@/lib/variant-matrix';
import { validProductPayload } from '@/lib/validation.fixtures';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import {
  MAX_META_DESCRIPTION_CHARS,
  applyProductCopy,
} from '@/server/services/product-copy';
import { createProduct } from '@/server/services/products';

/**
 * D-191 — "Apply to Product" writes the generated copy into the catalog.
 *
 * These tests pin the boundary the feature promises: the description and the
 * SEO meta description change, everything else (price, discount, status, title,
 * category, variants, stock, media) does not, and a refusal leaves the row as it
 * was.
 */

async function seedProduct(repository: CommerceRepository): Promise<string> {
  const created = await createProduct(repository, validProductPayload(), {
    NODE_ENV: 'development',
    MEDIA_PROVIDER: 'local',
    MEDIA_LOCAL_DIR: '/tmp/commerce-product-copy-test',
  });
  assert.equal(created.ok, true);
  if (!created.ok) {
    throw new Error('fixture product was refused');
  }
  return created.productId;
}

describe('applyProductCopy (D-191)', () => {
  it('writes the description, its derived html and the meta description only', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const before = await repository.getProductForEdit(productId);
    const beforeInventory = await repository.listInventory();
    const beforeImages = await repository.getProductImageEditor(productId);

    const result = await applyProductCopy(repository, productId, {
      descriptionRaw: 'شومیز ابریشمی با یقهٔ گرد؛ مناسب مهمانی‌های عصرانه.',
      metaDescription: 'شومیز ابریشمی یقه گرد، خرید آنلاین با ارسال سریع.',
    });
    assert.deepEqual(result, { ok: true, productId });

    const after = await repository.getProductForEdit(productId);
    assert.equal(
      after?.descriptionRaw,
      'شومیز ابریشمی با یقهٔ گرد؛ مناسب مهمانی‌های عصرانه.',
    );
    assert.equal(
      after?.descriptionHtml,
      toDescriptionHtml('شومیز ابریشمی با یقهٔ گرد؛ مناسب مهمانی‌های عصرانه.'),
    );
    assert.equal(after?.metaDescription, 'شومیز ابریشمی یقه گرد، خرید آنلاین با ارسال سریع.');

    // Everything the feature must NOT touch stays byte-for-byte the same.
    assert.equal(after?.basePrice, before?.basePrice);
    assert.equal(after?.discountPrice, before?.discountPrice);
    assert.equal(after?.status, before?.status);
    assert.equal(after?.title, before?.title);
    assert.equal(after?.categoryId, before?.categoryId);
    assert.deepEqual(await repository.listInventory(), beforeInventory);
    assert.deepEqual(await repository.getProductImageEditor(productId), beforeImages);
  });

  it('clears the meta description when the generated field is empty', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    await applyProductCopy(repository, productId, {
      descriptionRaw: 'متن تازه',
      metaDescription: 'متای پیشین',
    });
    const result = await applyProductCopy(repository, productId, {
      descriptionRaw: 'متن تازه‌تر',
      metaDescription: '   ',
    });

    assert.equal(result.ok, true);
    assert.equal((await repository.getProductForEdit(productId))?.metaDescription, null);
  });

  it('normalises CRLF and control characters before writing', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    await applyProductCopy(repository, productId, {
      descriptionRaw: '  خط اول\r\nخط دوم\u0000  ',
      metaDescription: '\t متای تمیز \n',
    });

    const after = await repository.getProductForEdit(productId);
    assert.equal(after?.descriptionRaw, 'خط اول\nخط دوم');
    assert.equal(after?.metaDescription, 'متای تمیز');
  });

  it('refuses a malformed or unknown product id and writes nothing', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    const malformed = await applyProductCopy(repository, 'not-a-uuid', {
      descriptionRaw: 'متن',
      metaDescription: '',
    });
    assert.equal(malformed.ok, false);
    if (!malformed.ok) assert.equal(malformed.code, 'NOT_FOUND');

    const unknown = await applyProductCopy(
      repository,
      '00000000-0000-4000-8000-000000000000',
      { descriptionRaw: 'متن', metaDescription: '' },
    );
    assert.equal(unknown.ok, false);
    if (!unknown.ok) assert.equal(unknown.code, 'NOT_FOUND');

    // The seeded product was not the target and must be unchanged.
    const after = await repository.getProductForEdit(productId);
    assert.equal(after?.metaDescription, null);
  });

  it('refuses empty copy, an oversized meta and a non-object body', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const before = await repository.getProductForEdit(productId);

    const empty = await applyProductCopy(repository, productId, {
      descriptionRaw: '   ',
      metaDescription: 'م',
    });
    assert.equal(empty.ok, false);
    if (!empty.ok) {
      assert.equal(empty.code, 'VALIDATION_ERROR');
      assert.equal(empty.field, 'descriptionRaw');
    }

    const longMeta = await applyProductCopy(repository, productId, {
      descriptionRaw: 'متن',
      metaDescription: 'م'.repeat(MAX_META_DESCRIPTION_CHARS + 1),
    });
    assert.equal(longMeta.ok, false);
    if (!longMeta.ok) {
      assert.equal(longMeta.code, 'VALIDATION_ERROR');
      assert.equal(longMeta.field, 'metaDescription');
    }

    const badBody = await applyProductCopy(repository, productId, null);
    assert.equal(badBody.ok, false);

    assert.deepEqual(await repository.getProductForEdit(productId), before);
  });
});
