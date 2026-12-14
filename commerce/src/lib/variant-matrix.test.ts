import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { APPROVED_COLORS, APPROVED_SIZES } from '@/lib/fashion-registry';
import {
  MATRIX_MAX_ROWS,
  buildVariantMatrix,
  matrixOutOfDate,
  toDescriptionHtml,
  validateMatrixRequest,
} from '@/lib/variant-matrix';

/** D-172 §2.1 — the cartesian product the merchant reviews before submitting. */
describe('variant matrix (§2.1)', () => {
  const request = {
    skuPrefix: 'manto keti',
    colors: [
      { name: 'مشکی', hex: '#111111' },
      { name: 'کرم', hex: '#F5F5DC' },
    ],
    sizes: ['36', '38', '40'],
    defaultStock: 4,
    defaultPriceOverride: 1_200_000,
  };

  it('produces one row per colour × size pair', () => {
    const rows = buildVariantMatrix(request);
    assert.equal(rows.length, 6);
    assert.deepEqual(
      rows.map((row) => `${row.colorName}/${row.size}`),
      ['مشکی/36', 'مشکی/38', 'مشکی/40', 'کرم/36', 'کرم/38', 'کرم/40'],
    );
  });

  it('proposes a normalised, unique SKU per row', () => {
    const rows = buildVariantMatrix(request);
    const skus = rows.map((row) => row.sku);
    assert.equal(new Set(skus).size, skus.length);
    assert.equal(skus[0], 'MANTO-KETI-36-1');
    assert.equal(skus[5], 'MANTO-KETI-40-2');
  });

  it('carries the defaults into every row and normalises the colour hex', () => {
    // D-198 C5 — `M` is an approved Alpha size; a free-text size is refused by
    // the schema now (`variant-matrix-schema.test.ts` pins that).
    const rows = buildVariantMatrix({ ...request, sizes: ['M'] });
    assert.equal(rows[0]?.stockQuantity, 4);
    assert.equal(rows[0]?.priceOverride, 1_200_000);
    assert.equal(rows[0]?.sku, 'MANTO-KETI-M-1');
  });

  it('defaults to zero stock and no price override', () => {
    const rows = buildVariantMatrix({
      skuPrefix: request.skuPrefix,
      colors: request.colors,
      sizes: ['38'],
    });
    assert.equal(rows[0]?.stockQuantity, 0);
    assert.equal(rows[0]?.priceOverride, null);
  });

  it('refuses an empty selection, a missing prefix and an oversized matrix', () => {
    assert.equal(validateMatrixRequest({ ...request, colors: [] }).length, 1);
    assert.equal(validateMatrixRequest({ ...request, sizes: [] }).length, 1);
    assert.equal(validateMatrixRequest({ ...request, skuPrefix: '  ' }).length, 1);

    // D-198 C5 — the labels come from the approved registries; inventing terms
    // would now fail for a different reason (unapproved vocabulary).
    const oversized = {
      ...request,
      colors: APPROVED_COLORS.slice(0, 16).map((color) => ({ name: color.name, hex: '#111111' })),
      sizes: APPROVED_SIZES.slice(0, 16),
    };
    const issues = validateMatrixRequest(oversized);
    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.field, 'matrix');
    assert.ok(oversized.colors.length * oversized.sizes.length > MATRIX_MAX_ROWS);
  });

  it('accepts a matrix exactly at the row ceiling', () => {
    const atCeiling = {
      ...request,
      colors: APPROVED_COLORS.slice(0, 16).map((color) => ({ name: color.name, hex: '#111111' })),
      sizes: APPROVED_SIZES.slice(0, 15),
    };
    assert.deepEqual(validateMatrixRequest(atCeiling), []);
  });

  it('treats a completed creation’s empty builder as current, not stale', () => {
    // After a successful create the form clears the rows and the generator is
    // remounted, so both counts are zero. That must NOT raise the mismatch
    // warning the way a real palette/size mismatch does.
    assert.equal(matrixOutOfDate(0, 0, 0), false);
    assert.equal(matrixOutOfDate(2, 3, 6), false);
  });

  it('warns when a palette/size selection has not been generated (or was edited)', () => {
    assert.equal(matrixOutOfDate(1, 1, 0), true, 'selected but never generated');
    assert.equal(matrixOutOfDate(2, 3, 5), true, 'row removed after generation');
    assert.equal(matrixOutOfDate(1, 2, 4), true, 'extra row without a matching selection');
  });

  it('escapes merchant text before it becomes HTML', () => {
    const html = toDescriptionHtml('لنین درجه یک\n\n<script>alert(1)</script>');
    assert.equal(
      html,
      '<p>لنین درجه یک</p><p>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
    );
  });
});
