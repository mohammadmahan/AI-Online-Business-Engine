import type { CatalogFilters, CatalogSort } from '@/contracts/storefront';
import { EMPTY_CATALOG_FILTERS } from '@/contracts/storefront';

/**
 * URL contract for the catalog filters.
 *
 * The catalog itself stays client-side; the URL is the shareable, SSR-safe
 * snapshot of that state. Keys are short and stable so a copied link restores
 * the same search, sort, facets and price bounds on first paint.
 */

const SORTS: readonly CatalogSort[] = ['popular', 'newest', 'price-asc', 'price-desc'];

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function readList(params: URLSearchParams, key: string): string[] {
  return unique(
    params
      .getAll(key)
      .flatMap((value) => value.split(','))
      .map((value) => value.trim())
      .filter((value) => value.length > 0),
  );
}

function readBound(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') {
    return null;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.trunc(value);
}

function readCategory(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed === '' ? null : trimmed;
}

/** Parse a query string (or any `URLSearchParams`) into catalog filter state. */
export function parseCatalogFilters(params: URLSearchParams): CatalogFilters {
  const sortParam = params.get('sort');
  const sort = SORTS.find((value) => value === sortParam) ?? EMPTY_CATALOG_FILTERS.sort;
  const available = params.get('available');
  const minPrice = readBound(params.get('min'));
  return {
    category: readCategory(params.get('category')),
    sizes: readList(params, 'size'),
    colors: readList(params, 'color'),
    // `min=0` means "no lower bound", the same as omitting the key.
    minPrice: minPrice === 0 ? null : minPrice,
    maxPrice: readBound(params.get('max')),
    onlyAvailable: available === '1' || available === 'true',
    query: (params.get('q') ?? params.get('search') ?? '').trim(),
    sort,
  };
}

/** Serialise filter state into a clean, deterministic query string. */
export function serializeCatalogFilters(filters: CatalogFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.category !== null) {
    params.set('category', filters.category);
  }
  const query = filters.query.trim();
  if (query !== '') {
    params.set('q', query);
  }
  if (filters.sort !== EMPTY_CATALOG_FILTERS.sort) {
    params.set('sort', filters.sort);
  }
  for (const size of filters.sizes) {
    params.append('size', size);
  }
  for (const color of filters.colors) {
    params.append('color', color);
  }
  if (filters.minPrice !== null) {
    params.set('min', String(filters.minPrice));
  }
  if (filters.maxPrice !== null) {
    params.set('max', String(filters.maxPrice));
  }
  if (filters.onlyAvailable) {
    params.set('available', '1');
  }
  return params;
}

export function catalogFiltersEqual(left: CatalogFilters, right: CatalogFilters): boolean {
  return (
    left.category === right.category &&
    left.query === right.query &&
    left.sort === right.sort &&
    left.onlyAvailable === right.onlyAvailable &&
    left.minPrice === right.minPrice &&
    left.maxPrice === right.maxPrice &&
    left.sizes.length === right.sizes.length &&
    left.sizes.every((size, index) => size === right.sizes[index]) &&
    left.colors.length === right.colors.length &&
    left.colors.every((color, index) => color === right.colors[index])
  );
}
