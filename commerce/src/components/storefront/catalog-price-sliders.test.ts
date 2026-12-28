import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import { FilterFields } from '@/components/storefront/catalog-browser';
import { EMPTY_CATALOG_FILTERS } from '@/contracts/storefront';
import { formatToman } from '@/lib/format';
import type { StorefrontCategory } from '@/server/repository';

/**
 * F-01 — the price sliders in the catalog filter fields (desktop rail and
 * mobile filter sheet) must have matching label/input ids, explicit Persian
 * accessible names and a readable current value (aria-valuetext), and their
 * aria-describedby must resolve to the bounds hint.
 */

const CEILING = 1_600_000;
const MIN = 50_000;
const MAX = 1_600_000;
const STEP = 50_000;

const CATEGORIES: StorefrontCategory[] = [];

function renderPrefix(prefix: string): string {
  return renderToStaticMarkup(
    createElement(FilterFields, {
      idPrefix: prefix,
      filters: EMPTY_CATALOG_FILTERS,
      categories: CATEGORIES,
      facets: { sizes: [], colors: [], minPrice: 0, maxPrice: CEILING },
      ceiling: CEILING,
      priceStep: STEP,
      sections: { category: true, sizes: true, colors: true, price: true },
      activeCount: 0,
      minSlider: MIN,
      maxSlider: MAX,
      onToggleSection: () => {},
      onUpdate: () => {},
      onClearAll: () => {},
      onMinSliderChange: () => {},
      onMaxSliderChange: () => {},
    }),
  );
}

function hasLabelFor(html: string, htmlFor: string): boolean {
  return new RegExp(`<label\\b(?=[^>]*\\bfor="${htmlFor}")[^>]*>`).test(html);
}

function inputWithId(html: string, id: string): string {
  const match = html.match(new RegExp(`<input\\b(?=[^>]*\\bid="${id}")[^>]*>`));
  assert.ok(match, `input #${id} must exist`);
  return match[0];
}

for (const { label, prefix } of [
  { label: 'mobile sheet variant', prefix: 'sheet-' },
  { label: 'desktop rail variant', prefix: '' },
]) {
  describe(`F-01 — catalog price sliders (${label})`, () => {
    const html = renderPrefix(prefix);
    const id = (name: string) => `${prefix}catalog-${name}`;

    it('associates each visible label with its real range input id', () => {
      assert.equal(hasLabelFor(html, id('price-min')), true, 'min label htmlFor target');
      assert.equal(hasLabelFor(html, id('price-max')), true, 'max label htmlFor target');
      assert.ok(html.includes(`id="${id('price-min')}"`), 'min input id');
      assert.ok(html.includes(`id="${id('price-max')}"`), 'max input id');
      // The old drifted ids must not come back.
      assert.equal(html.includes(`id="${prefix}price-min"`), false);
      assert.equal(html.includes(`id="${prefix}price-max"`), false);
      const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
      assert.equal(new Set(ids).size, ids.length, 'rendered ids are unique');
    });

    it('gives both sliders Persian accessible names, readable values and a valid hint reference', () => {
      const minInput = inputWithId(html, id('price-min'));
      const maxInput = inputWithId(html, id('price-max'));

      assert.match(minInput, /\btype="range"/);
      assert.match(maxInput, /\btype="range"/);
      assert.match(minInput, /\baria-label="حداقل قیمت"/);
      assert.match(maxInput, /\baria-label="حداکثر قیمت"/);
      assert.ok(minInput.includes(`aria-valuetext="${formatToman(MIN)}"`), 'min value text');
      assert.ok(maxInput.includes(`aria-valuetext="${formatToman(MAX)}"`), 'max value text');
      assert.ok(
        minInput.includes(`aria-describedby="${id('price-bounds')}"`),
        'min describedby',
      );
      assert.ok(
        maxInput.includes(`aria-describedby="${id('price-bounds')}"`),
        'max describedby',
      );
      assert.ok(html.includes(`id="${id('price-bounds')}"`), 'bounds hint exists');
      assert.match(minInput, /\bh-12\b/, '48px touch height on min slider');
      assert.match(maxInput, /\bh-12\b/, '48px touch height on max slider');
    });
  });
}
