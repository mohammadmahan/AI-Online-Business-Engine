import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  APPROVED_COLORS,
  APPROVED_SIZES,
  SIZE_FAMILIES,
  approvedColorCode,
  approvedSizeCode,
  canonicalColorName,
  canonicalSize,
  isApprovedColorName,
  isApprovedSize,
} from '@/lib/fashion-registry';
import { validateProduct } from '@/lib/validation';
import { validProductPayload, variant } from '@/lib/validation.fixtures';
import { variantMatrixRequestSchema, variantRowSchema } from '@/lib/variant-matrix-schema';

/**
 * D-198 C5 — the approved fashion vocabulary (D-031/D-032).
 *
 * The rule is: a NEW variant must use an approved colour name and an approved
 * size; a row stored before the rule is never re-checked (an edit does not
 * resubmit it). These tests pin the registry, the codes, and both refusal
 * boundaries (the Zod matrix contract and the canonical product validation).
 */

describe('D-198 C5 — the registry', () => {
  it('holds the 25 approved colours with their D-032 codes', () => {
    assert.equal(APPROVED_COLORS.length, 25);
    assert.equal(new Set(APPROVED_COLORS.map((color) => color.name)).size, 25);
    assert.equal(new Set(APPROVED_COLORS.map((color) => color.code)).size, 25);
    assert.equal(approvedColorCode('مشکی'), 'BK');
    assert.equal(approvedColorCode('سفید'), 'WHT');
    assert.equal(approvedColorCode('زیتونی'), null, 'no alias is invented');
    assert.equal(canonicalColorName(' کرم '), 'کرم');
  });

  it('holds three size families with their D-032 codes', () => {
    assert.deepEqual(
      SIZE_FAMILIES.map((family) => family.key),
      ['alpha', 'numeric', 'pants'],
    );
    assert.equal(APPROVED_SIZES.length, 8 + 11 + 9);
    // L is out of the approved code alphabet, so its code is LG (D-032 §3).
    assert.equal(approvedSizeCode('L'), 'LG');
    assert.equal(approvedSizeCode('XL'), 'XG');
    assert.equal(approvedSizeCode('38'), '38');
    assert.equal(approvedSizeCode('م'), null);
  });

  it('accepts a size whatever its case and refuses anything else', () => {
    assert.equal(canonicalSize('m'), 'M');
    assert.equal(isApprovedSize('4XL'), true);
    assert.equal(isApprovedSize('36'), true);
    // 46 is an approved NUMERIC size (34–54 step 2), so only a value outside
    // every family is refused.
    for (const value of ['FreeSize', 'free size', '56', '', 'S/M', '۳۶']) {
      assert.equal(isApprovedSize(value), false, `${value} must be refused`);
    }
  });

  it('accepts only the exact approved colour names', () => {
    assert.equal(isApprovedColorName('سبز زیتونی'), true);
    assert.equal(isApprovedColorName('زیتونی'), false);
    assert.equal(isApprovedColorName('سیاه'), false, 'no synonym is approved');
    assert.equal(isApprovedColorName(''), false);
  });
});

describe('D-198 C5 — the write boundaries', () => {
  it('refuses an unapproved size or colour in a product submission', () => {
    const badSize = validateProduct(
      validProductPayload({ variants: [variant({ size: 'FreeSize' })] }),
    );
    assert.equal(badSize.ok, false);
    if (!badSize.ok) {
      assert.equal(badSize.issues[0]?.field, 'variants.0.size');
    }

    const badColor = validateProduct(
      validProductPayload({ variants: [variant({ colorName: 'سیاه' })] }),
    );
    assert.equal(badColor.ok, false);
    if (!badColor.ok) {
      assert.equal(badColor.issues[0]?.field, 'variants.0.colorName');
    }

    assert.deepEqual(validateProduct(validProductPayload()), { ok: true });
  });

  it('refuses an unapproved size or colour in the matrix contract', () => {
    const request = {
      skuPrefix: 'manto',
      colors: [{ name: 'مشکی', hex: '#111111' }],
      sizes: ['M'],
    };
    assert.equal(variantMatrixRequestSchema.safeParse(request).success, true);

    const badSize = variantMatrixRequestSchema.safeParse({ ...request, sizes: ['FreeSize'] });
    assert.equal(badSize.success, false);

    const badColor = variantMatrixRequestSchema.safeParse({
      ...request,
      colors: [{ name: 'زیتونی', hex: '#556B2F' }],
    });
    assert.equal(badColor.success, false);

    const row = { sku: 'MANTO-BK-M', colorName: 'مشکی', colorHex: '#111111', size: 'M' };
    assert.equal(variantRowSchema.safeParse(row).success, true);
    assert.equal(variantRowSchema.safeParse({ ...row, size: 'XXXL' }).success, false);
    assert.equal(variantRowSchema.safeParse({ ...row, colorName: 'زمردی' }).success, false);
  });
});
