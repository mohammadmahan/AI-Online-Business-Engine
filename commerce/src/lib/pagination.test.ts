import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  buildPage,
  pageHref,
  parsePageRequest,
} from '@/lib/pagination';

/**
 * D-198 C6 — the pagination rule.
 *
 * The failures this guards against are the cheap ones that reach production:
 * a negative or zero page becoming a negative SQL offset, a URL asking for
 * 10 000 rows, an off-by-one in the "1 to 20 of 43" range, and a page link that
 * silently drops the filter the table was showing.
 */

const rows = <T>(value: T[]): T[] => value;

describe('D-198 C6 — parsePageRequest', () => {
  it('defaults to the first page and the default size', () => {
    assert.deepEqual(parsePageRequest({}), { page: 1, pageSize: DEFAULT_PAGE_SIZE, offset: 0 });
    assert.deepEqual(parsePageRequest(), { page: 1, pageSize: DEFAULT_PAGE_SIZE, offset: 0 });
  });

  it('reads a valid page and every offered page size', () => {
    for (const pageSize of PAGE_SIZE_OPTIONS) {
      const request = parsePageRequest({ page: '3', pageSize: String(pageSize) });
      assert.equal(request.page, 3);
      assert.equal(request.pageSize, pageSize);
      assert.equal(request.offset, 2 * pageSize);
    }
  });

  it('clamps nonsense instead of trusting the URL', () => {
    for (const page of ['0', '-4', 'abc', '1e9', '']) {
      assert.equal(parsePageRequest({ page }).page, 1, page);
      assert.equal(parsePageRequest({ page }).offset, 0, page);
    }
    for (const pageSize of ['0', '-1', '1000', '7', 'abc']) {
      assert.equal(parsePageRequest({ pageSize }).pageSize, DEFAULT_PAGE_SIZE, pageSize);
    }
    // A repeated query key takes the first value, as the router does.
    assert.equal(parsePageRequest({ page: ['2', '9'] }).page, 2);
  });
});

describe('D-198 C6 — buildPage', () => {
  it('reports an empty result without dividing by zero', () => {
    const page = buildPage(rows([]), 0, { page: 1, pageSize: 20, offset: 0 });
    assert.deepEqual(
      { total: page.total, pageCount: page.pageCount, from: page.from, to: page.to },
      { total: 0, pageCount: 1, from: 0, to: 0 },
    );
    assert.equal(page.hasPrevious, false);
    assert.equal(page.hasNext, false);
  });

  it('numbers the rows of a middle page and points both ways', () => {
    const page = buildPage(rows(['a', 'b', 'c', 'd', 'e']), 43, {
      page: 2,
      pageSize: 20,
      offset: 20,
    });
    assert.equal(page.total, 43);
    assert.equal(page.pageCount, 3);
    assert.equal(page.from, 21);
    assert.equal(page.to, 25);
    assert.equal(page.hasPrevious, true);
    assert.equal(page.hasNext, true);
  });

  it('marks the last full page as the end', () => {
    const page = buildPage(rows(['x']), 41, { page: 3, pageSize: 20, offset: 40 });
    assert.equal(page.pageCount, 3);
    assert.equal(page.hasNext, false);
    assert.equal(page.hasPrevious, true);
    assert.equal(page.from, 41);
    assert.equal(page.to, 41);
  });

  it('handles an exact multiple of the page size', () => {
    const page = buildPage(rows(['a', 'b']), 4, { page: 2, pageSize: 2, offset: 2 });
    assert.equal(page.pageCount, 2);
    assert.equal(page.hasNext, false);
  });

  it('clamps a page past the end for the navigation, not for the rows', () => {
    const page = buildPage(rows([]), 5, { page: 99, pageSize: 20, offset: 1960 });
    assert.equal(page.page, 1, '5 rows fit on one page, so page 99 clamps to 1');
    assert.equal(page.pageCount, 1);
    assert.equal(page.hasNext, false);
    assert.deepEqual(page.rows, []);
  });
});

describe('D-198 C6 — page links', () => {
  it('keeps every other query value and drops only `page`', () => {
    assert.equal(pageHref('/admin/orders', 1, { page: '2', status: 'PAID' }), '/admin/orders?status=PAID');
    assert.equal(
      pageHref('/admin/orders', 3, { page: '2', status: 'PAID' }),
      '/admin/orders?status=PAID&page=3',
    );
    assert.equal(pageHref('/admin', 2), '/admin?page=2');
    assert.equal(pageHref('/admin', 1), '/admin');
  });
});
