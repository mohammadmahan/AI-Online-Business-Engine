import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  MAX_SEARCH_LENGTH,
  isCatalogFiltered,
  parseProductListFilter,
  stockBucket,
} from '@/lib/product-catalog';

/**
 * D-198 Milestone 3 (products view) — the catalog list's read rules.
 *
 * The page reports a total for the rows it shows, so these two decisions are the
 * ones that could quietly disagree with the SQL: what counts as a filter, and
 * what a product with no stock says.
 */

describe('parseProductListFilter — the catalog query string', () => {
  it('keeps a trimmed search and a known status', () => {
    assert.deepEqual(parseProductListFilter({ q: '  مانتو ', status: 'published' }), {
      search: 'مانتو',
      status: 'PUBLISHED',
    });
  });

  it('treats blank input as no filter, so the URL cannot claim one', () => {
    assert.deepEqual(parseProductListFilter({ q: '   ', status: '' }), {});
    assert.equal(isCatalogFiltered({}), false);
    assert.equal(isCatalogFiltered({ search: 'a' }), true);
  });

  it('ignores an unknown status rather than refusing the page', () => {
    assert.deepEqual(parseProductListFilter({ status: 'SOLD_OUT' }), {});
  });

  it('caps a pasted search instead of sending it to the database', () => {
    const long = 'م'.repeat(MAX_SEARCH_LENGTH + 40);
    assert.equal(parseProductListFilter({ q: long }).search?.length, MAX_SEARCH_LENGTH);
  });

  it('reads the first value of a repeated parameter', () => {
    assert.deepEqual(parseProductListFilter({ q: ['a', 'b'] }), { search: 'a' });
  });
});

describe('stockBucket — what the row badge says', () => {
  it('calls zero stock out, whether the product has variants or not', () => {
    assert.equal(stockBucket(0, 3), 'out');
    assert.equal(stockBucket(undefined, 3), 'out');
    assert.equal(stockBucket(Number.NaN, 3), 'out');
  });

  it('separates low from comfortable at the same threshold the grid uses', () => {
    assert.equal(stockBucket(1, 3), 'low');
    assert.equal(stockBucket(3, 3), 'low');
    assert.equal(stockBucket(4, 3), 'in');
  });
});
