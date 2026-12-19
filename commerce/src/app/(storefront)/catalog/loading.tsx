import { CatalogPageHeader } from '@/components/storefront/catalog-page-header';
import { ProductGridSkeleton } from '@/components/storefront/product-grid-skeleton';

/**
 * D-177 Phase 3 / eShop One — the catalog's route-level loading state.
 *
 * The static header is shared with the page, so the breadcrumb, display type
 * and hairline rule do not move when the data arrives. Below 1024px the filter
 * trigger bar is reserved; from 1024px up the sticky sidebar's width, search
 * field, accordion rows, horizontal rules and switch rows are reserved so the
 * grid does not jump from full-width to beside a rail. `ProductGridSkeleton`
 * reserves the first page's nine 4:5 borderless cards in the 2/3-column grid.
 *
 * Every placeholder is hidden from assistive tech; the single visible status
 * line is the only live announcement (`announce={false}` prevents a duplicate).
 * Animation stops under `prefers-reduced-motion`.
 */
function Block({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block animate-pulse rounded-sf bg-sf-muted motion-reduce:animate-none ${className ?? ''}`}
    />
  );
}

export default function CatalogLoading() {
  return (
    <div aria-busy="true">
      <CatalogPageHeader />

      <div className="mt-10 flex flex-col gap-8 lg:flex-row lg:items-start">
        <div className="flex flex-wrap items-center gap-3 lg:hidden" aria-hidden="true">
          <span className="block h-12 flex-1 animate-pulse rounded-sf-pill border border-sf-edge-strong bg-sf-muted motion-reduce:animate-none" />
        </div>

        <div
          aria-hidden="true"
          className="hidden w-full shrink-0 flex-col gap-5 rounded-sf-lg border border-sf-edge bg-sf-surface p-5 shadow-sf-soft lg:sticky lg:top-28 lg:flex lg:w-72 lg:self-start"
        >
          <div className="flex items-center gap-2">
            <Block className="size-4" />
            <Block className="h-5 w-28" />
          </div>

          <div className="flex flex-col gap-2">
            <Block className="h-4 w-16" />
            <Block className="h-12 w-full" />
          </div>

          <div className="border-t border-sf-edge pt-4">
            <div className="flex min-h-12 items-center justify-between">
              <Block className="h-4 w-20" />
              <Block className="size-4" />
            </div>
            <div className="mt-2 flex flex-col gap-1.5">
              <Block className="h-10 w-full" />
              <Block className="h-10 w-full" />
              <Block className="h-10 w-full" />
              <Block className="h-10 w-full" />
            </div>
          </div>

          <div className="border-t border-sf-edge pt-4">
            <div className="flex min-h-12 items-center justify-between">
              <Block className="h-4 w-20" />
              <Block className="size-4" />
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Block className="h-12 w-12" />
              <Block className="h-12 w-12" />
              <Block className="h-12 w-12" />
              <Block className="h-12 w-12" />
            </div>
          </div>

          <div className="border-t border-sf-edge pt-4">
            <div className="flex min-h-12 items-center justify-between">
              <Block className="h-4 w-14" />
              <Block className="size-4" />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Block className="h-10 w-full" />
              <Block className="h-10 w-full" />
              <Block className="h-10 w-full" />
              <Block className="h-10 w-full" />
            </div>
          </div>

          <div className="border-t border-sf-edge pt-4">
            <div className="flex min-h-12 items-center justify-between">
              <Block className="h-4 w-24" />
              <Block className="size-4" />
            </div>
            <div className="mt-3 flex flex-col gap-3">
              <Block className="h-12 w-full" />
              <Block className="h-12 w-full" />
            </div>
          </div>

          <div className="flex min-h-12 items-center justify-between gap-3 border-t border-sf-edge pt-4">
            <div className="flex flex-col gap-1.5">
              <Block className="h-4 w-28" />
              <Block className="h-3 w-40" />
            </div>
            <Block className="h-7 w-12 rounded-sf-pill" />
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div aria-hidden="true" className="flex flex-wrap items-end justify-between gap-4 border-b border-sf-edge pb-4">
            <div className="flex flex-col gap-2">
              <Block className="h-3 w-16" />
              <Block className="h-5 w-24" />
            </div>
            <div className="flex items-center gap-4">
              <Block className="h-4 w-28" />
              <Block className="h-11 w-40" />
            </div>
          </div>
          <p role="status" className="mt-4 text-sf-caption text-sf-ink-muted">
            در حال بارگذاری محصولات…
          </p>
          <ProductGridSkeleton count={9} announce={false} />
        </div>
      </div>
    </div>
  );
}
