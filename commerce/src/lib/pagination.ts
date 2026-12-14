/**
 * D-198 C6 — one pagination rule for every admin table.
 *
 * The panel used to read whole tables and render every row, so an order history
 * that grew by a few rows a day would eventually ship the full table to the
 * browser on each visit. The rule here is deliberately small and pure:
 *
 *  - the page number is clamped to at least 1, so `?page=-4` cannot become a
 *    negative SQL offset;
 *  - the page size is one of the offered options (10 / 20 / 50); any other value
 *    falls back to the default instead of letting a URL ask for 10 000 rows;
 *  - `buildPage` clamps the page to the last page that exists, so a deleted row
 *    that empties the current page does not show an empty table;
 *  - the range a page covers is reported (`from`/`to`) so the UI can say
 *    «۱ تا ۲۰ از ۴۳» instead of only a page number.
 */

export const DEFAULT_PAGE_SIZE = 20;
export const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];
export const MAX_PAGE_SIZE = Math.max(...PAGE_SIZE_OPTIONS);

export interface PageRequest {
  page: number;
  pageSize: number;
  offset: number;
}

export interface Page<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  hasPrevious: boolean;
  hasNext: boolean;
  /** 1-based index of the first row on this page; 0 when the page is empty. */
  from: number;
  /** 1-based index of the last row on this page; 0 when the page is empty. */
  to: number;
}

export type RawPageParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Reads `page` and `pageSize` from a route's search params.
 *
 * `Number(' 3 ')` is 3, but `Number('3abc')` is NaN, so a nonsense value falls
 * back to the default instead of producing an offset SQL would reject.
 */
export function parsePageRequest(params: RawPageParams = {}): PageRequest {
  // Digits only: `Number('1e9')` is a valid number and would ask the database
  // for page one billion, so the shape is checked before the value is trusted.
  const pageText = firstValue(params.page) ?? '1';
  const sizeText = firstValue(params.pageSize) ?? String(DEFAULT_PAGE_SIZE);
  const rawPage = /^\d+$/.test(pageText.trim()) ? Number(pageText) : 1;
  const rawSize = /^\d+$/.test(sizeText.trim()) ? Number(sizeText) : DEFAULT_PAGE_SIZE;
  const page = Number.isSafeInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
  const pageSize = (PAGE_SIZE_OPTIONS as readonly number[]).includes(rawSize)
    ? rawSize
    : DEFAULT_PAGE_SIZE;
  return { page, pageSize, offset: (page - 1) * pageSize };
}

/**
 * Wraps a page of rows with its navigation facts.
 *
 * `rows` must already be the slice for `request.page`; this function does not
 * re-slice, because the repository is the only place that knows the ordering.
 * When the requested page is past the end, the page number is clamped for the
 * UI (so the "previous" link points at a page that exists) while the empty rows
 * are kept: an empty table plus "page 3 of 2" would be a lie.
 */
export function buildPage<T>(rows: T[], total: number, request: PageRequest): Page<T> {
  const safeTotal = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  const pageSize = request.pageSize > 0 ? request.pageSize : DEFAULT_PAGE_SIZE;
  const pageCount = safeTotal === 0 ? 1 : Math.ceil(safeTotal / pageSize);
  const page = Math.min(Math.max(1, request.page), pageCount);
  const start = (page - 1) * pageSize;
  const from = safeTotal === 0 || rows.length === 0 ? 0 : start + 1;
  const to = rows.length === 0 ? 0 : start + rows.length;
  return {
    rows,
    total: safeTotal,
    page,
    pageSize,
    pageCount,
    hasPrevious: page > 1,
    hasNext: page < pageCount,
    from,
    to,
  };
}

/**
 * A link to another page, keeping every other query value.
 *
 * Built as a string rather than an object because Next's typed routes validate
 * a literal pathname, not a query; the component casts the result once.
 */
export function pageHref(basePath: string, page: number, params: RawPageParams = {}): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === 'page') {
      continue;
    }
    const single = firstValue(value);
    if (single !== undefined && single !== '') {
      query.set(key, single);
    }
  }
  if (page > 1) {
    query.set('page', String(page));
  }
  const suffix = query.toString();
  return suffix === '' ? basePath : `${basePath}?${suffix}`;
}
