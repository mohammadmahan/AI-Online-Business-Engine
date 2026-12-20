/**
 * D-198 Milestone 3 (products view) — the catalog list's read rules.
 *
 * The filter arrives as a query string, so it is parsed rather than trusted: an
 * unknown status becomes "no status filter" (the whole catalog, never an error),
 * and a search that is only whitespace becomes "no search" so the URL cannot
 * carry a filter that matches everything but claims to be one.
 *
 * Kept pure and unit tested because the page's honest totals depend on it: the
 * rows and the count must be filtered identically.
 */

import { PRODUCT_STATUSES, type MerchantProductStatus } from '@/lib/product-status';
import type { ProductListFilter } from '@/server/repository';

export type RawCatalogParams = Record<string, string | string[] | undefined>;

/** A search longer than this is a paste accident, not a query. */
export const MAX_SEARCH_LENGTH = 120;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseProductListFilter(params: RawCatalogParams = {}): ProductListFilter {
  const rawSearch = firstValue(params.q)?.trim() ?? '';
  const search = rawSearch === '' ? '' : rawSearch.slice(0, MAX_SEARCH_LENGTH);
  const statusText = (firstValue(params.status) ?? '').trim().toUpperCase();
  const status = PRODUCT_STATUSES.find((value) => value === statusText) as
    | MerchantProductStatus
    | undefined;
  return {
    ...(search === '' ? {} : { search }),
    ...(status === undefined ? {} : { status }),
  };
}

/** Whether the list is narrowed, so the toolbar can offer a reset. */
export function isCatalogFiltered(filter: ProductListFilter): boolean {
  return filter.search !== undefined || filter.status !== undefined;
}

export type StockBucket = 'out' | 'low' | 'in';

/**
 * How a product's stock reads in the list.
 *
 * A product with no variants has no stock to speak of, which is the same problem
 * as "sold out" for a merchant deciding what to publish — so both read `out`,
 * and the label distinguishes them in words rather than inventing a fourth
 * colour.
 */
export function stockBucket(total: number | undefined, threshold: number): StockBucket {
  const stock = typeof total === 'number' && Number.isFinite(total) ? total : 0;
  if (stock <= 0) {
    return 'out';
  }
  return stock <= threshold ? 'low' : 'in';
}
