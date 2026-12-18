'use client';

import { ChevronDown, Minus, Plus, SlidersHorizontal, X } from 'lucide-react';
import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';

import type {
  CatalogFilters,
  CatalogSort,
  StorefrontProductCard,
} from '@/contracts/storefront';
import { EMPTY_CATALOG_FILTERS } from '@/contracts/storefront';
import {
  CATALOG_PAGE_SIZE,
  applyFilters,
  countActiveFilters,
  deriveFacets,
  paginate,
  priceStepFor,
  type CatalogFacets,
} from '@/lib/catalog-filters';
import {
  catalogFiltersEqual,
  parseCatalogFilters,
  serializeCatalogFilters,
} from '@/lib/catalog-url';
import { formatCountFa, formatToman } from '@/lib/format';
import { CATALOG_SORT_OPTIONS } from '@/lib/storefront-display';
import { Modal } from '@/components/ui/dialog';
import { sfButton, sfChip, sfField } from '@/components/storefront/storefront-primitives';
import { cn } from '@/lib/utils';
import type { StorefrontCategory } from '@/server/repository';

import { ProductCard } from './product-card';
import { ProductGridSkeleton } from './product-grid-skeleton';

/**
 * D-172 §3.2 / D-177 Step 3 — the catalog: faceted, instant, and shareable.
 *
 * The server sends the PUBLISHED cards once; every filter below runs in the
 * browser through `@/lib/catalog-filters`, so a chip is instant and costs no
 * round trip. The facets themselves are DERIVED from those cards, which is why a
 * size nobody stocks, or a colour nobody sells, never appears as an option.
 *
 * Layout: the desktop rail is a sticky sidebar from `lg` up; below `lg` the same
 * controls open in a Radix dialog bottom sheet. The two panels share all filter
 * state but keep unique field ids, so the hidden desktop rail never steals a
 * label from the open sheet.
 *
 * URL state: filter, sort and search parameters mirror in the query string via
 * the Next router and `useSearchParams`. A shared link opens filtered on SSR,
 * and browser back/forward updates the controls without a reload. Typing and
 * dragging replace the URL entry; discrete choices push one, so back returns to
 * the previous filter state.
 *
 * Filter updates run the router write inside `useTransition`, so the results
 * panel announces «در حال به‌روزرسانی نتایج…» and holds the shared 4:5 card
 * skeleton while the URL and server snapshot catch up to the new controls.
 */

/** One accordion group in the filter rail. */
function FilterSection({
  id,
  title,
  badge,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  badge?: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-sf-edge pt-4">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        className="flex min-h-12 w-full items-center justify-between gap-2 text-sf-caption font-medium text-sf-ink"
        onClick={onToggle}
      >
        <span className="flex items-center gap-2">
          {title}
          {badge ? (
            <span className="rounded-sf-pill bg-sf-muted px-2 py-0.5 text-[0.6875rem] font-normal text-sf-ink-muted">
              {badge}
            </span>
          ) : null}
        </span>
        <ChevronDown
          aria-hidden="true"
          size={16}
          className={cn(
            'shrink-0 text-sf-ink-muted transition-transform duration-300',
            open && 'rotate-180',
          )}
        />
      </button>
      {open ? (
        <div id={id} className="mt-3">
          {children}
        </div>
      ) : null}
    </div>
  );
}

type SectionKey = 'category' | 'sizes' | 'colors' | 'price';
type SectionState = Record<SectionKey, boolean>;

function toggleValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
}

/**
 * The filter form fields, shared by the desktop rail and the mobile sheet.
 * `idPrefix` keeps field/label ids unique while both panels exist in the DOM.
 */
function FilterFields({
  idPrefix,
  filters,
  categories,
  facets,
  ceiling,
  priceStep,
  sections,
  activeCount,
  minSlider,
  maxSlider,
  onToggleSection,
  onUpdate,
  onClearAll,
  onMinSliderChange,
  onMaxSliderChange,
}: {
  idPrefix: string;
  filters: CatalogFilters;
  categories: StorefrontCategory[];
  facets: CatalogFacets;
  ceiling: number;
  priceStep: number;
  sections: SectionState;
  activeCount: number;
  minSlider: number;
  maxSlider: number;
  onToggleSection: (key: SectionKey) => void;
  onUpdate: (patch: Partial<CatalogFilters>, options?: { replace?: boolean }) => void;
  onClearAll: () => void;
  onMinSliderChange: (next: number) => void;
  onMaxSliderChange: (next: number) => void;
}) {
  const fieldId = (name: string) => `${idPrefix}catalog-${name}`;
  const minProps = {
    min: 0,
    max: ceiling,
    step: priceStep,
    value: minSlider,
    autoComplete: 'off',
    className: 'h-12 w-full accent-sf-ink',
  } as const;
  const maxProps = {
    min: 0,
    max: ceiling,
    step: priceStep,
    value: maxSlider,
    autoComplete: 'off',
    className: 'h-12 w-full accent-sf-ink',
  } as const;

  return (
    <>
      <div className="flex flex-col gap-2">
        <label htmlFor={fieldId('search')} className="text-sf-caption font-medium text-sf-ink">
          جست‌وجو
        </label>
        <input
          id={fieldId('search')}
          name="q"
          type="search"
          className={sfField}
          value={filters.query}
          placeholder="نام محصول یا دسته"
          autoComplete="off"
          onChange={(event) => onUpdate({ query: event.target.value }, { replace: true })}
        />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={fieldId('sort')} className="text-sf-caption font-medium text-sf-ink">
          ترتیب نمایش
        </label>
        <div className="relative">
          <select
            id={fieldId('sort')}
            name="sort"
            className={cn(sfField, 'appearance-none pe-10')}
            value={filters.sort}
            autoComplete="off"
            onChange={(event) =>
              onUpdate({ sort: event.target.value as CatalogSort })
            }
          >
            {CATALOG_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden="true"
            size={16}
            className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-sf-ink-muted"
          />
        </div>
      </div>

      <FilterSection
        id={fieldId('facet-category')}
        title="دسته‌بندی"
        badge={categories.length > 0 ? formatCountFa(categories.length) : undefined}
        open={sections.category}
        onToggle={() => onToggleSection('category')}
      >
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={filters.category === null}
            className={cn(
              sfChip.base,
              filters.category === null ? sfChip.active : sfChip.rest,
            )}
            onClick={() => onUpdate({ category: null })}
          >
            همه
          </button>
          {categories.map((category) => (
            <button
              key={category.slug}
              type="button"
              aria-pressed={filters.category === category.name}
              className={cn(
                sfChip.base,
                filters.category === category.name ? sfChip.active : sfChip.rest,
              )}
              onClick={() => onUpdate({ category: category.name })}
            >
              {category.name}
              <span className="text-sf-caption">{formatCountFa(category.productCount)}</span>
            </button>
          ))}
        </div>
      </FilterSection>

      {facets.sizes.length > 0 ? (
        <FilterSection
          id={fieldId('facet-size')}
          title="اندازه"
          badge={filters.sizes.length > 0 ? formatCountFa(filters.sizes.length) : undefined}
          open={sections.sizes}
          onToggle={() => onToggleSection('sizes')}
        >
          <div className="flex flex-wrap gap-2">
            {facets.sizes.map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={filters.sizes.includes(size)}
                className={cn(
                  sfChip.base,
                  'px-4',
                  filters.sizes.includes(size) ? sfChip.active : sfChip.rest,
                )}
                onClick={() => onUpdate({ sizes: toggleValue(filters.sizes, size) })}
              >
                <span className="sf-code">{size}</span>
              </button>
            ))}
          </div>
        </FilterSection>
      ) : null}

      {facets.colors.length > 0 ? (
        <FilterSection
          id={fieldId('facet-color')}
          title="رنگ"
          badge={filters.colors.length > 0 ? formatCountFa(filters.colors.length) : undefined}
          open={sections.colors}
          onToggle={() => onToggleSection('colors')}
        >
          <div className="flex flex-wrap gap-2">
            {facets.colors.map((color) => (
              <button
                key={color.name}
                type="button"
                aria-pressed={filters.colors.includes(color.name)}
                className={cn(
                  sfChip.base,
                  filters.colors.includes(color.name) ? sfChip.active : sfChip.rest,
                )}
                onClick={() => onUpdate({ colors: toggleValue(filters.colors, color.name) })}
              >
                <span
                  aria-hidden="true"
                  className="inline-block size-4 rounded-full border border-sf-edge-strong"
                  style={{ backgroundColor: color.hex }}
                />
                {color.name}
              </button>
            ))}
          </div>
        </FilterSection>
      ) : null}

      {ceiling > 0 ? (
        <FilterSection
          id={fieldId('facet-price')}
          title="محدودهٔ قیمت"
          open={sections.price}
          onToggle={() => onToggleSection('price')}
        >
          <div className="flex flex-col gap-2">
            <label
              htmlFor={fieldId('price-min')}
              className="flex items-center justify-between text-sf-caption text-sf-ink-muted"
            >
              <span>از</span>
              <span className="text-sf-ink">{formatToman(minSlider)}</span>
            </label>
            {idPrefix === '' ? (
              <input
                id="catalog-price-min"
                type="range"
                name="minPrice"
                aria-describedby="catalog-price-bounds"
                {...minProps}
                onChange={(event) =>
                  onMinSliderChange(Math.min(Number(event.target.value), maxSlider))
                }
              />
            ) : (
              <input
                id={`${idPrefix}price-min`}
                type="range"
                name="minPrice"
                aria-describedby={`${idPrefix}price-bounds`}
                {...minProps}
                onChange={(event) =>
                  onMinSliderChange(Math.min(Number(event.target.value), maxSlider))
                }
              />
            )}
            <label
              htmlFor={fieldId('price-max')}
              className="flex items-center justify-between text-sf-caption text-sf-ink-muted"
            >
              <span>تا</span>
              <span className="text-sf-ink">{formatToman(maxSlider)}</span>
            </label>
            {idPrefix === '' ? (
              <input
                id="catalog-price-max"
                type="range"
                name="maxPrice"
                aria-describedby="catalog-price-bounds"
                {...maxProps}
                onChange={(event) =>
                  onMaxSliderChange(Math.max(Number(event.target.value), minSlider))
                }
              />
            ) : (
              <input
                id={`${idPrefix}price-max`}
                type="range"
                name="maxPrice"
                aria-describedby={`${idPrefix}price-bounds`}
                {...maxProps}
                onChange={(event) =>
                  onMaxSliderChange(Math.max(Number(event.target.value), minSlider))
                }
              />
            )}
            <p id={fieldId('price-bounds')} className="text-sf-caption text-sf-ink-muted">
              کم‌ترین و بیش‌ترین قیمت منتشرشده: {formatToman(facets.minPrice)} تا{' '}
              {formatToman(facets.maxPrice)}
            </p>
          </div>
        </FilterSection>
      ) : null}

      <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 border-t border-sf-edge pt-4">
        <span className="flex flex-col gap-0.5">
          <span className="text-sf-caption font-medium text-sf-ink">فقط کالاهای موجود</span>
          <span className="text-[0.6875rem] text-sf-ink-muted">
            کالاهای ناموجود از فهرست پنهان می‌شوند.
          </span>
        </span>
        <input
          type="checkbox"
          name="onlyAvailable"
          className="sf-checkbox"
          checked={filters.onlyAvailable}
          autoComplete="off"
          onChange={(event) => onUpdate({ onlyAvailable: event.target.checked })}
        />
      </label>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sf-edge pt-4 text-sf-caption text-sf-ink-muted">
        <span>
          فیلترهای فعال: <span className="text-sf-ink">{formatCountFa(activeCount)}</span>
        </span>
        {activeCount > 0 ? (
          <button type="button" className="sf-link min-h-12 text-sf-caption" onClick={onClearAll}>
            پاک کردن فیلترها
          </button>
        ) : null}
      </div>
    </>
  );
}

export function CatalogBrowser({
  cards,
  categories,
  initialFilters,
}: {
  cards: StorefrontProductCard[];
  categories: StorefrontCategory[];
  initialFilters: CatalogFilters;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();
  const pendingQueries = useRef<string[]>([]);
  const filtersToggleRef = useRef<HTMLButtonElement>(null);
  const [isPending, startTransition] = useTransition();

  const facets = useMemo(() => deriveFacets(cards), [cards]);
  const ceiling = facets.maxPrice > 0 ? facets.maxPrice : 0;
  // The rail can only offer multiples of `step`, so a fixed step would leave a
  // ceiling that is not a multiple of it unreachable (`@/lib/catalog-filters`).
  const priceStep = priceStepFor(ceiling);

  const [filters, setFilters] = useState<CatalogFilters>(initialFilters);
  const [page, setPage] = useState(1);
  // Closed on a phone so the grid is visible on arrival; the `lg:` rail is
  // always shown regardless of this state.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sections, setSections] = useState<SectionState>({
    category: true,
    sizes: true,
    colors: true,
    price: true,
  });
  /** The tag currently fading out before its filter is removed. */
  const [dismissing, setDismissing] = useState<string | null>(null);
  // The two sliders hold their own values so a drag stays smooth; only a value
  // that actually narrows the range is written into the filter state.
  const [minSlider, setMinSlider] = useState(() => initialFilters.minPrice ?? 0);
  const [maxSlider, setMaxSlider] = useState(() => initialFilters.maxPrice ?? ceiling);

  const filtered = useMemo(() => applyFilters(cards, filters), [cards, filters]);
  const visible = paginate(filtered, page, CATALOG_PAGE_SIZE);
  const activeCount = countActiveFilters(filters);

  // URL -> state. Our own router writes are skipped through `pendingQueries`;
  // any other query change (back/forward, a shared link, a category link) is
  // parsed back into the controls.
  useEffect(() => {
    const pending = pendingQueries.current;
    const pendingIndex = pending.indexOf(queryString);
    if (pendingIndex !== -1) {
      pendingQueries.current = pending.slice(pendingIndex + 1);
      return;
    }
    pendingQueries.current = [];
    const parsed = parseCatalogFilters(new URLSearchParams(queryString));
    setFilters((current) => (catalogFiltersEqual(current, parsed) ? current : parsed));
    setMinSlider(parsed.minPrice ?? 0);
    setMaxSlider(parsed.maxPrice ?? ceiling);
    setPage(1);
  }, [queryString, ceiling]);

  function writeQuery(next: CatalogFilters, mode: 'push' | 'replace') {
    const nextQuery = serializeCatalogFilters(next).toString();
    if (nextQuery === queryString) {
      return;
    }
    pendingQueries.current.push(nextQuery);
    const href = (nextQuery === '' ? pathname : `${pathname}?${nextQuery}`) as Route;
    startTransition(() => {
      if (mode === 'replace') {
        router.replace(href, { scroll: false });
      } else {
        router.push(href, { scroll: false });
      }
    });
  }

  /** Every filter change resets paging: results are a new list, not a longer one. */
  function commit(next: CatalogFilters, mode: 'push' | 'replace' = 'push') {
    setFilters(next);
    setPage(1);
    writeQuery(next, mode);
  }

  function update(patch: Partial<CatalogFilters>, options?: { replace?: boolean }) {
    commit({ ...filters, ...patch }, options?.replace ? 'replace' : 'push');
  }

  function clearAll() {
    setMinSlider(0);
    setMaxSlider(ceiling);
    commit({ ...EMPTY_CATALOG_FILTERS });
  }

  function changeMinSlider(next: number) {
    setMinSlider(next);
    update({ minPrice: next === 0 ? null : next }, { replace: true });
  }

  function changeMaxSlider(next: number) {
    setMaxSlider(next);
    update({ maxPrice: next >= ceiling ? null : next }, { replace: true });
  }

  function toggleSection(key: SectionKey) {
    setSections((current) => ({ ...current, [key]: !current[key] }));
  }

  type ActiveTag = {
    key: string;
    label: string;
    kind: 'query' | 'category' | 'size' | 'color' | 'available' | 'price';
    value?: string;
  };

  function removeTag(tag: ActiveTag) {
    switch (tag.kind) {
      case 'query':
        update({ query: '' });
        break;
      case 'category':
        update({ category: null });
        break;
      case 'size':
        update({ sizes: filters.sizes.filter((entry) => entry !== tag.value) });
        break;
      case 'color':
        update({ colors: filters.colors.filter((entry) => entry !== tag.value) });
        break;
      case 'available':
        update({ onlyAvailable: false });
        break;
      case 'price':
        setMinSlider(0);
        setMaxSlider(ceiling);
        update({ minPrice: null, maxPrice: null });
        break;
    }
  }

  /** Let the tag shrink for one beat, then remove the filter. */
  function dismissTag(tag: ActiveTag) {
    setDismissing(tag.key);
    window.setTimeout(() => {
      setDismissing(null);
      removeTag(tag);
    }, 140);
  }

  const filterPanelId = 'catalog-filters-sheet';

  /** The chips shown above the results. Each one removes exactly one filter. */
  const activeTags: ActiveTag[] = [];
  if (filters.query.trim() !== '') {
    activeTags.push({
      key: 'query',
      kind: 'query',
      label: `جست‌وجو: ${filters.query.trim()}`,
    });
  }
  if (filters.category !== null) {
    activeTags.push({ key: 'category', kind: 'category', label: filters.category });
  }
  for (const size of filters.sizes) {
    activeTags.push({ key: `size-${size}`, kind: 'size', value: size, label: `اندازه ${size}` });
  }
  for (const color of filters.colors) {
    activeTags.push({ key: `color-${color}`, kind: 'color', value: color, label: `رنگ ${color}` });
  }
  if (filters.onlyAvailable) {
    activeTags.push({ key: 'available', kind: 'available', label: 'فقط موجود' });
  }
  if (filters.minPrice !== null || filters.maxPrice !== null) {
    activeTags.push({
      key: 'price',
      kind: 'price',
      label: `قیمت ${formatToman(filters.minPrice ?? 0)} تا ${formatToman(filters.maxPrice ?? ceiling)}`,
    });
  }

  return (
    <div className="mt-10 flex flex-col gap-8 lg:flex-row lg:items-start">
      <div className="flex flex-wrap items-center gap-3 lg:hidden">
        <button
          ref={filtersToggleRef}
          type="button"
          aria-expanded={filtersOpen}
          aria-controls={filterPanelId}
          className={cn(sfButton.quiet, 'flex-1 justify-between')}
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal aria-hidden="true" size={15} />
            فیلترها
            {activeCount > 0 ? (
              <span className="rounded-sf-pill bg-sf-ink px-2 py-0.5 text-[0.6875rem] text-sf-ink-inverse">
                {formatCountFa(activeCount)}
              </span>
            ) : null}
          </span>
          {filtersOpen ? (
            <Minus aria-hidden="true" size={16} />
          ) : (
            <Plus aria-hidden="true" size={16} />
          )}
        </button>
        {activeCount > 0 ? (
          <button type="button" className="sf-link min-h-12 text-sf-caption" onClick={clearAll}>
            پاک کردن فیلترها
          </button>
        ) : null}
      </div>

      <form
        aria-label="فیلترهای فهرست محصولات"
        className={cn(
          'sf-scroll hidden w-full flex-col gap-5 overscroll-contain lg:sticky lg:top-28 lg:flex lg:max-h-[calc(100dvh-8rem)] lg:w-80 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:rounded-sf-lg lg:border lg:border-sf-edge lg:bg-sf-surface lg:p-5 lg:shadow-sf-soft',
        )}
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 font-display text-lg font-semibold text-sf-ink">
            <SlidersHorizontal aria-hidden="true" size={16} className="text-sf-ink-muted" />
            فیلتر و جست‌وجو
          </p>
        </div>

        <FilterFields
          idPrefix=""
          filters={filters}
          categories={categories}
          facets={facets}
          ceiling={ceiling}
          priceStep={priceStep}
          sections={sections}
          activeCount={activeCount}
          minSlider={minSlider}
          maxSlider={maxSlider}
          onToggleSection={toggleSection}
          onUpdate={update}
          onClearAll={clearAll}
          onMinSliderChange={changeMinSlider}
          onMaxSliderChange={changeMaxSlider}
        />
      </form>

      {/* Mobile sheet: a modal Radix dialog provides focus trapping, Escape and
          focus return to the trigger. The apply button stays pinned to the
          sheet's bottom edge while the controls scroll underneath it. */}
      <Modal
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="فیلترهای فهرست محصولات"
        description="فیلترها و جست‌وجو را تغییر دهید؛ نتایج بی‌درنگ به‌روز می‌شوند."
        surface="storefront"
        layout="sheet"
        modal={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const restore = () => filtersToggleRef.current?.focus();
          restore();
          requestAnimationFrame(() => {
            if (document.activeElement === document.body) {
              restore();
            }
          });
        }}
      >
        <form
          id={filterPanelId}
          aria-label="فیلترهای فهرست محصولات"
          className="flex flex-col gap-5"
          onSubmit={(event) => event.preventDefault()}
        >
          <FilterFields
            idPrefix="sheet-"
            filters={filters}
            categories={categories}
            facets={facets}
            ceiling={ceiling}
            priceStep={priceStep}
            sections={sections}
            activeCount={activeCount}
            minSlider={minSlider}
            maxSlider={maxSlider}
            onToggleSection={toggleSection}
            onUpdate={update}
            onClearAll={clearAll}
            onMinSliderChange={changeMinSlider}
            onMaxSliderChange={changeMaxSlider}
          />
          <div className="sticky bottom-0 z-10 -mx-5 border-t border-sf-edge bg-sf-surface px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:px-6">
            <button
              type="button"
              className={cn(sfButton.primary, 'w-full')}
              onClick={() => setFiltersOpen(false)}
            >
              نمایش {formatCountFa(visible.total)} محصول
            </button>
          </div>
        </form>
      </Modal>

      <div className="min-w-0 flex-1" aria-busy={isPending}>
        <h2 className="sr-only">نتایج محصولات</h2>
        {activeTags.length > 0 ? (
          <ul aria-label="فیلترهای فعال" className="mb-4 flex flex-wrap items-center gap-2">
            {activeTags.map((tag) => (
              <li key={tag.key}>
                <button
                  type="button"
                  aria-label={`حذف فیلتر ${tag.label}`}
                  className={cn(
                    'inline-flex min-h-12 items-center gap-1.5 rounded-sf-pill border border-sf-edge-strong/70 bg-sf-surface px-3 text-[0.75rem] text-sf-ink transition-[transform,opacity,border-color,background-color] duration-150 hover:border-sf-ink hover:bg-sf-muted',
                    dismissing === tag.key && 'scale-90 opacity-0',
                  )}
                  onClick={() => dismissTag(tag)}
                >
                  {tag.label}
                  <X aria-hidden="true" size={12} className="text-sf-ink-muted" />
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                className="inline-flex min-h-12 min-w-12 items-center px-1 text-[0.75rem] text-sf-ink-muted underline underline-offset-4 hover:text-sf-ink"
                onClick={clearAll}
              >
                پاک کردن همه
              </button>
            </li>
          </ul>
        ) : null}

        <p role="status" className="text-sf-caption text-sf-ink-muted">
          {isPending
            ? 'در حال به‌روزرسانی نتایج…'
            : visible.total === 0
              ? 'محصولی با این فیلترها پیدا نشد.'
              : `${formatCountFa(visible.total)} محصول، نمایش ${formatCountFa(visible.items.length)} مورد`}
        </p>

        {isPending ? (
          <ProductGridSkeleton
            count={Math.min(Math.max(visible.items.length, 3), CATALOG_PAGE_SIZE)}
            announce={false}
          />
        ) : visible.items.length === 0 ? (
          <div className="mt-6 rounded-sf-lg border border-sf-edge bg-sf-surface p-8 shadow-sf-soft">
            <p className="font-display text-xl font-semibold text-sf-ink">نتیجه‌ای پیدا نشد</p>
            <p className="mt-2 max-w-md text-sf-caption leading-relaxed text-sf-ink-muted">
              هیچ محصولی با این ترکیب فیلترها مطابقت ندارد. یکی از فیلترها را بردارید یا همه را پاک
              کنید.
            </p>
            <button type="button" className={cn(sfButton.primary, 'mt-5')} onClick={clearAll}>
              پاک کردن فیلترها
            </button>
          </div>
        ) : (
          <>
            <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 md:grid-cols-3">
              {visible.items.map((card) => (
                <li key={card.id}>
                  <ProductCard card={card} />
                </li>
              ))}
            </ul>
            {visible.hasMore ? (
              <div className="mt-12">
                <button
                  type="button"
                  className={sfButton.primary}
                  onClick={() => setPage((current) => current + 1)}
                >
                  نمایش محصولات بیشتر ({formatCountFa(visible.total - visible.items.length)} مورد
                  باقی‌مانده)
                </button>
              </div>
            ) : visible.total > CATALOG_PAGE_SIZE ? (
              <p className="mt-10 text-sf-caption text-sf-ink-muted">
                همهٔ محصولات نمایش داده شد.
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
