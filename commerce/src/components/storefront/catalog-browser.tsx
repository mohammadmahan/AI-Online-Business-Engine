'use client';

import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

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
  withCategory,
} from '@/lib/catalog-filters';
import { formatCountFa, formatToman } from '@/lib/format';
import { CATALOG_SORT_OPTIONS } from '@/lib/storefront-display';
import { sfButton, sfChip, sfField } from '@/components/storefront/storefront-primitives';
import { cn } from '@/lib/utils';
import type { StorefrontCategory } from '@/server/repository';

import { ProductCard } from './product-card';

/**
 * D-172 §3.2 / D-177 Step 3 — the catalog: faceted, instant, and entirely
 * client-side.
 *
 * The server sends the PUBLISHED cards once; every filter below runs in the
 * browser through `@/lib/catalog-filters`, so a chip is instant and costs no
 * round trip. The facets themselves are DERIVED from those cards, which is why a
 * size nobody stocks, or a colour nobody sells, never appears as an option.
 *
 * Layout: one form does both jobs. It is the sticky sidebar from `lg` up and a
 * bottom sheet on a phone (the same DOM, so there is no duplicated id and the
 * filter state cannot diverge between two copies). Facets are disclosures, so
 * the rail stays short now that it carries four groups.
 *
 * The active filters are also printed above the results as dismissible tags.
 * Filtering itself is unchanged: same rules, same card order, same page size,
 * same `?category=` seed, and the same "nothing matched" state.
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
        className="flex min-h-11 w-full items-center justify-between gap-2 text-sf-caption font-medium text-sf-ink"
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

export function CatalogBrowser({
  cards,
  categories,
  initialCategory = null,
}: {
  cards: StorefrontProductCard[];
  categories: StorefrontCategory[];
  initialCategory?: string | null;
}) {
  const [filters, setFilters] = useState<CatalogFilters>({
    ...EMPTY_CATALOG_FILTERS,
    category: initialCategory,
  });
  const [page, setPage] = useState(1);
  // Closed on a phone so the grid is visible on arrival; the `lg:` rail is
  // always shown regardless of this state.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sections, setSections] = useState({
    category: true,
    sizes: true,
    colors: true,
    price: true,
  });
  /** The tag currently fading out before its filter is removed. */
  const [dismissing, setDismissing] = useState<string | null>(null);
  const panelRef = useRef<HTMLFormElement>(null);

  const facets = useMemo(() => deriveFacets(cards), [cards]);
  const ceiling = facets.maxPrice > 0 ? facets.maxPrice : 0;
  // The rail can only offer multiples of `step`, so a fixed step would leave a
  // ceiling that is not a multiple of it unreachable (`@/lib/catalog-filters`).
  const priceStep = priceStepFor(ceiling);

  // The two sliders hold their own values so a drag stays smooth; only a value
  // that actually narrows the range is written into the filter state.
  const [minSlider, setMinSlider] = useState(0);
  const [maxSlider, setMaxSlider] = useState(ceiling);

  const filtered = useMemo(() => applyFilters(cards, filters), [cards, filters]);
  const visible = paginate(filtered, page, CATALOG_PAGE_SIZE);
  const activeCount = countActiveFilters(filters);

  // A category can arrive AFTER the first render: `/catalog?category=…` is the
  // homepage's category-circle target, and the App Router keeps this component
  // mounted when only a search parameter changes (back/forward, or another
  // category link while the catalog is already open). The prop only seeds state,
  // so it is re-applied here during render — React's own pattern for state
  // derived from a prop, and cheaper than an effect, which would paint the stale
  // list once first. Paging resets because the result list is a new one. Choosing
  // a chip on this page changes state, never the URL, so `appliedCategory` and
  // the incoming prop stay equal and the customer's own choice is never undone.
  const [appliedCategory, setAppliedCategory] = useState<string | null>(initialCategory);
  if (appliedCategory !== initialCategory) {
    setAppliedCategory(initialCategory);
    setFilters((current) => withCategory(current, initialCategory));
    setPage(1);
  }

  /** Every filter change resets paging: results are a new list, not a longer one. */
  function update(patch: Partial<CatalogFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  }

  function clearAll() {
    setFilters(EMPTY_CATALOG_FILTERS);
    setMinSlider(0);
    setMaxSlider(ceiling);
    setPage(1);
  }

  function toggle(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
  }

  function toggleSection(key: keyof typeof sections) {
    setSections((current) => ({ ...current, [key]: !current[key] }));
  }

  /** Let the tag shrink for one beat, then remove the filter. */
  function dismissTag(key: string, action: () => void) {
    setDismissing(key);
    window.setTimeout(() => {
      setDismissing(null);
      action();
    }, 140);
  }

  // The sheet covers the page on a phone: lock the document behind it while it
  // is open, and hand focus to the first field so the keyboard can start typing.
  useEffect(() => {
    if (!filtersOpen) {
      return undefined;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.querySelector<HTMLInputElement>('#catalog-search')?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, [filtersOpen]);

  const filterPanelId = 'catalog-filters';

  /** The chips shown above the results. Each one removes exactly one filter. */
  const activeTags: Array<{ key: string; label: string; remove: () => void }> = [];
  if (filters.query.trim() !== '') {
    activeTags.push({
      key: 'query',
      label: `جست‌وجو: ${filters.query.trim()}`,
      remove: () => update({ query: '' }),
    });
  }
  if (filters.category !== null) {
    activeTags.push({
      key: 'category',
      label: filters.category,
      remove: () => update({ category: null }),
    });
  }
  for (const size of filters.sizes) {
    activeTags.push({
      key: `size-${size}`,
      label: `اندازه ${size}`,
      remove: () => update({ sizes: filters.sizes.filter((entry) => entry !== size) }),
    });
  }
  for (const color of filters.colors) {
    activeTags.push({
      key: `color-${color}`,
      label: `رنگ ${color}`,
      remove: () => update({ colors: filters.colors.filter((entry) => entry !== color) }),
    });
  }
  if (filters.onlyAvailable) {
    activeTags.push({
      key: 'available',
      label: 'فقط موجود',
      remove: () => update({ onlyAvailable: false }),
    });
  }
  if (filters.minPrice !== null || filters.maxPrice !== null) {
    activeTags.push({
      key: 'price',
      label: `قیمت ${formatToman(filters.minPrice ?? 0)} تا ${formatToman(filters.maxPrice ?? ceiling)}`,
      remove: () => {
        setMinSlider(0);
        setMaxSlider(ceiling);
        update({ minPrice: null, maxPrice: null });
      },
    });
  }

  return (
    <div className="mt-10 flex flex-col gap-8 lg:flex-row lg:items-start">
      <div className="flex flex-wrap items-center gap-3 lg:hidden">
        <button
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
          <span aria-hidden="true" className="text-base leading-none">
            {filtersOpen ? '−' : '+'}
          </span>
        </button>
        {activeCount > 0 ? (
          <button type="button" className="sf-link text-sf-caption" onClick={clearAll}>
            پاک کردن فیلترها
          </button>
        ) : null}
      </div>

      {filtersOpen ? (
        <button
          type="button"
          aria-label="بستن پنل فیلترها"
          className="sf-fade-in fixed inset-0 z-40 bg-sf-inverse/40 backdrop-blur-sm lg:hidden"
          onClick={() => setFiltersOpen(false)}
        />
      ) : null}

      <form
        ref={panelRef}
        id={filterPanelId}
        aria-label="فیلترهای فهرست محصولات"
        // A non-modal dialog: the sheet is announced as a dialog, but focus is
        // not trapped (the page behind is dimmed, not inert), so `aria-modal`
        // would overstate what the markup does.
        role={filtersOpen ? 'dialog' : undefined}
        className={cn(
          'sf-scroll w-full flex-col gap-5',
          'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-50 max-lg:max-h-[85dvh] max-lg:overflow-y-auto max-lg:rounded-t-sf-xl max-lg:border-t max-lg:border-sf-edge max-lg:bg-sf-surface max-lg:p-5 max-lg:pb-8 max-lg:shadow-sf-float',
          // A sticky rail taller than the viewport can hide its own footer, so
          // the desktop column scrolls inside itself instead of running off.
          'lg:sticky lg:top-24 lg:flex lg:max-h-[calc(100dvh-7rem)] lg:w-80 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:rounded-sf-lg lg:border lg:border-sf-edge lg:bg-sf-surface lg:p-5 lg:shadow-sf-soft',
          filtersOpen ? 'flex sf-sheet-up' : 'hidden lg:flex',
        )}
        onSubmit={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && filtersOpen) {
            setFiltersOpen(false);
          }
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 font-display text-lg font-semibold text-sf-ink">
            <SlidersHorizontal aria-hidden="true" size={16} className="text-sf-ink-muted" />
            فیلتر و جست‌وجو
          </p>
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-sf border border-sf-edge text-sf-ink transition-colors hover:bg-sf-muted lg:hidden"
            aria-label="بستن پنل فیلترها"
            onClick={() => setFiltersOpen(false)}
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="catalog-search" className="text-sf-caption font-medium text-sf-ink">
            جست‌وجو
          </label>
          <input
            id="catalog-search"
            type="search"
            className={sfField}
            value={filters.query}
            placeholder="نام محصول یا دسته"
            onChange={(event) => update({ query: event.target.value })}
          />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="catalog-sort" className="text-sf-caption font-medium text-sf-ink">
            ترتیب نمایش
          </label>
          <div className="relative">
            <select
              id="catalog-sort"
              className={cn(sfField, 'appearance-none pe-10')}
              value={filters.sort}
              onChange={(event) => update({ sort: event.target.value as CatalogSort })}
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
          id="catalog-facet-category"
          title="دسته‌بندی"
          badge={categories.length > 0 ? formatCountFa(categories.length) : undefined}
          open={sections.category}
          onToggle={() => toggleSection('category')}
        >
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={filters.category === null}
              className={cn(
                sfChip.base,
                filters.category === null ? sfChip.active : sfChip.rest,
              )}
              onClick={() => update({ category: null })}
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
                onClick={() => update({ category: category.name })}
              >
                {category.name}
                <span className="text-sf-caption">{formatCountFa(category.productCount)}</span>
              </button>
            ))}
          </div>
        </FilterSection>

        {facets.sizes.length > 0 ? (
          <FilterSection
            id="catalog-facet-size"
            title="اندازه"
            badge={filters.sizes.length > 0 ? formatCountFa(filters.sizes.length) : undefined}
            open={sections.sizes}
            onToggle={() => toggleSection('sizes')}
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
                  onClick={() => update({ sizes: toggle(filters.sizes, size) })}
                >
                  <span className="sf-code">{size}</span>
                </button>
              ))}
            </div>
          </FilterSection>
        ) : null}

        {facets.colors.length > 0 ? (
          <FilterSection
            id="catalog-facet-color"
            title="رنگ"
            badge={filters.colors.length > 0 ? formatCountFa(filters.colors.length) : undefined}
            open={sections.colors}
            onToggle={() => toggleSection('colors')}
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
                  onClick={() => update({ colors: toggle(filters.colors, color.name) })}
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
            id="catalog-facet-price"
            title="محدودهٔ قیمت"
            open={sections.price}
            onToggle={() => toggleSection('price')}
          >
            <div className="flex flex-col gap-2">
              <label
                htmlFor="catalog-price-min"
                className="flex items-center justify-between text-sf-caption text-sf-ink-muted"
              >
                <span>از</span>
                <span className="text-sf-ink">{formatToman(minSlider)}</span>
              </label>
              <input
                id="catalog-price-min"
                type="range"
                min={0}
                max={ceiling}
                step={priceStep}
                value={minSlider}
                aria-describedby="catalog-price-bounds"
                className="h-11 w-full accent-sf-ink"
                onChange={(event) => {
                  const next = Math.min(Number(event.target.value), maxSlider);
                  setMinSlider(next);
                  update({ minPrice: next === 0 ? null : next });
                }}
              />
              <label
                htmlFor="catalog-price-max"
                className="flex items-center justify-between text-sf-caption text-sf-ink-muted"
              >
                <span>تا</span>
                <span className="text-sf-ink">{formatToman(maxSlider)}</span>
              </label>
              <input
                id="catalog-price-max"
                type="range"
                min={0}
                max={ceiling}
                step={priceStep}
                value={maxSlider}
                aria-describedby="catalog-price-bounds"
                className="h-11 w-full accent-sf-ink"
                onChange={(event) => {
                  const next = Math.max(Number(event.target.value), minSlider);
                  setMaxSlider(next);
                  update({ maxPrice: next >= ceiling ? null : next });
                }}
              />
              <p id="catalog-price-bounds" className="text-sf-caption text-sf-ink-muted">
                کم‌ترین و بیش‌ترین قیمت منتشرشده: {formatToman(facets.minPrice)} تا{' '}
                {formatToman(facets.maxPrice)}
              </p>
            </div>
          </FilterSection>
        ) : null}

        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 border-t border-sf-edge pt-4">
          <span className="flex flex-col gap-0.5">
            <span className="text-sf-caption font-medium text-sf-ink">فقط کالاهای موجود</span>
            <span className="text-[0.6875rem] text-sf-ink-muted">
              کالاهای ناموجود از فهرست پنهان می‌شوند.
            </span>
          </span>
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-sf-ink"
            checked={filters.onlyAvailable}
            onChange={(event) => update({ onlyAvailable: event.target.checked })}
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sf-edge pt-4 text-sf-caption text-sf-ink-muted">
          <span>
            فیلترهای فعال: <span className="text-sf-ink">{formatCountFa(activeCount)}</span>
          </span>
          {activeCount > 0 ? (
            <button type="button" className="sf-link text-sf-caption" onClick={clearAll}>
              پاک کردن فیلترها
            </button>
          ) : null}
        </div>

        <button
          type="button"
          className={cn(sfButton.primary, 'w-full lg:hidden')}
          onClick={() => setFiltersOpen(false)}
        >
          نمایش {formatCountFa(visible.total)} محصول
        </button>
      </form>

      <div className="min-w-0 flex-1">
        {activeTags.length > 0 ? (
          <ul aria-label="فیلترهای فعال" className="mb-4 flex flex-wrap items-center gap-2">
            {activeTags.map((tag) => (
              <li key={tag.key}>
                <button
                  type="button"
                  aria-label={`حذف فیلتر ${tag.label}`}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-sf-pill border border-sf-edge-strong/70 bg-sf-surface px-3 text-[0.75rem] text-sf-ink transition-all duration-150 hover:border-sf-ink hover:bg-sf-muted',
                    dismissing === tag.key && 'scale-90 opacity-0',
                  )}
                  onClick={() => dismissTag(tag.key, tag.remove)}
                >
                  {tag.label}
                  <X aria-hidden="true" size={12} className="text-sf-ink-muted" />
                </button>
              </li>
            ))}
            <li>
              <button
                type="button"
                className="inline-flex min-h-11 items-center px-1 text-[0.75rem] text-sf-ink-muted underline underline-offset-4 hover:text-sf-ink"
                onClick={clearAll}
              >
                پاک کردن همه
              </button>
            </li>
          </ul>
        ) : null}

        <p role="status" className="text-sf-caption text-sf-ink-muted">
          {visible.total === 0
            ? 'محصولی با این فیلترها پیدا نشد.'
            : `${formatCountFa(visible.total)} محصول، نمایش ${formatCountFa(visible.items.length)} مورد`}
        </p>

        {visible.items.length === 0 ? (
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
            <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 sf-stagger lg:grid-cols-3">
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
