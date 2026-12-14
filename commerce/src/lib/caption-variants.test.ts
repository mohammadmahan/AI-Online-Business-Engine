import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CAPTION_ANGLES,
  angleForIteration,
  buildCaptionVariant,
  buildCaptionVariants,
  captionForIteration,
  isDuplicateCaption,
  nextAngle,
  nextVariantIndex,
  variantIndexForIteration,
  type CaptionProductInput,
} from '@/lib/caption-variants';

/**
 * D-198 C7 — the creative variation engine.
 *
 * A recurrence chain must not post the same words twice in a row. These tests
 * pin the rotation (iteration → angle), the determinism (same input, same text,
 * so a retried send cannot reword itself) and the honest limits: three angles,
 * then the cycle repeats.
 */

const PRODUCT: CaptionProductInput = {
  title: 'مانتو کتان',
  fabricType: 'کتان درجه یک',
  season: 'بهار و پاییز',
  careInstructions: 'شستشوی ملایم',
  priceToman: 1_250_000,
  inStock: true,
  purchaseUrl: 'https://shop.example/products/manto-katan',
  hashtags: ['#مد', '#مانتو', 'بدون_هشتگ'],
};

describe('D-198 C7 — rotation', () => {
  it('maps iteration 1..3 to the three angles and repeats after a full cycle', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6].map(angleForIteration), [
      'FEATURE',
      'STYLING',
      'SCARCITY',
      'FEATURE',
      'STYLING',
      'SCARCITY',
    ]);
    assert.deepEqual([1, 2, 3].map(variantIndexForIteration), [0, 1, 2]);
    assert.equal(variantIndexForIteration(0), 0, 'a bad iteration is treated as the first');
    assert.equal(nextAngle(1), 'STYLING');
    assert.equal(nextAngle(3), 'FEATURE');
    assert.equal(nextVariantIndex(2), 0);
  });

  it('never gives two neighbouring iterations the same angle', () => {
    for (let iteration = 1; iteration < 20; iteration += 1) {
      assert.notEqual(angleForIteration(iteration), angleForIteration(iteration + 1));
    }
  });

  it('produces three different captions for one product', () => {
    const variants = buildCaptionVariants(PRODUCT);
    assert.equal(variants.length, CAPTION_ANGLES.length);
    assert.deepEqual(
      variants.map((variant) => variant.angle),
      [...CAPTION_ANGLES],
    );
    const texts = new Set(variants.map((variant) => variant.text));
    assert.equal(texts.size, 3, 'each angle must read differently');
    for (const variant of variants) {
      assert.ok(variant.text.includes(PRODUCT.title));
      assert.equal(variant.chars, variant.text.length);
    }
  });

  it('is deterministic: the same iteration always sends the same text', () => {
    const first = captionForIteration(PRODUCT, 2);
    const again = captionForIteration(PRODUCT, 2);
    assert.equal(first.text, again.text);
    assert.equal(first.angle, 'STYLING');
    assert.equal(isDuplicateCaption(first.text, `${again.text}  `), true);
    assert.equal(isDuplicateCaption(first.text, buildCaptionVariant(PRODUCT, 0).text), false);
  });
});

describe('D-198 C7 — the copy', () => {
  it('uses the fabric and the price in the feature angle', () => {
    const text = buildCaptionVariant(PRODUCT, 0).text;
    assert.match(text, /کتان درجه یک/);
    assert.match(text, /قیمت:/);
  });

  it('uses the season in the styling angle and the stock state in scarcity', () => {
    assert.match(buildCaptionVariant(PRODUCT, 1).text, /بهار و پاییز/);

    const inStock = buildCaptionVariant({ ...PRODUCT, inStock: true }, 2).text;
    assert.match(inStock, /موجودی محدود/);

    const outOfStock = buildCaptionVariant({ ...PRODUCT, inStock: false }, 2).text;
    assert.match(outOfStock, /تمام شده/);
    assert.doesNotMatch(outOfStock, /موجودی محدود/);
  });

  it('omits a price that is missing and keeps only real hashtags', () => {
    const text = buildCaptionVariant(
      { title: 'شال ترمه', hashtags: ['#ترمه', 'ترمه'] },
      0,
    ).text;
    assert.doesNotMatch(text, /قیمت:/);
    assert.match(text, /#ترمه/);
    assert.doesNotMatch(text, /ترمه ترمه/);
    assert.doesNotMatch(text, /خرید:/, 'no link means no purchase line');
  });

  it('adds the purchase link when the product has one', () => {
    assert.match(buildCaptionVariant(PRODUCT, 0).text, /خرید: https:\/\/shop\.example/);
  });

  it('treats a negative index as a wrap instead of crashing', () => {
    assert.equal(buildCaptionVariant(PRODUCT, -1).angle, 'SCARCITY');
    assert.equal(buildCaptionVariant(PRODUCT, 7).angle, 'STYLING');
  });
});
