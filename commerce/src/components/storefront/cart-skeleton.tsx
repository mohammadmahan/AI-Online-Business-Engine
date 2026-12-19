import { cn } from '@/lib/utils';

/**
 * Step 4 audit — cart loading skeletons for the drawer and the cart page.
 *
 * Both reserve the final geometry: a 4:5 image block, title row, variant pill
 * row, stepper + line price row, and the summary footer/card. Animation uses
 * the storefront's muted token and stops under `prefers-reduced-motion`. Each
 * region is marked `aria-busy` and carries one Persian `role="status"` line
 * instead of many placeholder boxes.
 */
function Block({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'block animate-pulse rounded-sf bg-sf-muted motion-reduce:animate-none',
        className,
      )}
    />
  );
}

function CartLineSkeleton({ layout }: { layout: 'drawer' | 'page' }) {
  const isPage = layout === 'page';
  return (
    <li
      aria-hidden="true"
      className={cn(
        isPage
          ? 'border-b border-sf-edge py-6 last:border-b-0'
          : 'border-b border-sf-edge py-4 first:pt-0 last:border-b-0',
      )}
    >
      <div className={cn('flex gap-3', isPage && 'gap-4 sm:gap-5')}>
        <Block
          className={cn(
            'aspect-[4/5] shrink-0 self-start',
            isPage ? 'w-24 sm:w-32' : 'w-20 sm:w-24',
          )}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start justify-between gap-3">
            <Block className="h-5 w-2/3" />
            <Block className="size-8 shrink-0 rounded-sf-pill" />
          </div>
          <div className="flex gap-1.5">
            <Block className="h-6 w-20 rounded-sf-pill" />
            <Block className="h-6 w-16 rounded-sf-pill" />
          </div>
          <div className="mt-1 flex items-center justify-between gap-3">
            <Block className="h-12 w-32 rounded-sf-pill" />
            <Block className="h-5 w-20" />
          </div>
        </div>
      </div>
    </li>
  );
}

export function CartDrawerSkeleton() {
  return (
    <div aria-busy="true" data-cart-loading className="flex min-h-0 flex-1 flex-col">
      <p role="status" className="text-sf-caption text-sf-ink-muted">
        در حال خواندن سبد خرید…
      </p>
      <ul aria-hidden="true" className="mt-3 flex flex-col gap-1">
        <CartLineSkeleton layout="drawer" />
        <CartLineSkeleton layout="drawer" />
        <CartLineSkeleton layout="drawer" />
      </ul>
      <div
        aria-hidden="true"
        className="-mx-6 -mb-[calc(1.5rem+env(safe-area-inset-bottom))] mt-auto border-t border-sf-edge bg-sf-surface px-6 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:-mx-7 sm:-mb-[calc(1.75rem+env(safe-area-inset-bottom))] sm:px-7 sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-between gap-4">
          <Block className="h-4 w-20" />
          <Block className="h-4 w-10" />
        </div>
        <div className="mt-3 flex items-center justify-between gap-4">
          <Block className="h-5 w-32" />
          <Block className="h-7 w-28" />
        </div>
        <Block className="mt-4 h-12 w-full" />
        <Block className="mx-auto mt-3 h-3 w-40" />
      </div>
    </div>
  );
}

export function CartPageSkeleton() {
  return (
    <div aria-busy="true" data-cart-page-loading className="mt-10">
      <p role="status" className="text-sf-caption text-sf-ink-muted">
        در حال خواندن سبد خرید…
      </p>
      <div
        aria-hidden="true"
        className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-14"
      >
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3 border-b border-sf-edge pb-3">
            <Block className="h-7 w-28" />
            <Block className="h-4 w-24" />
          </div>
          <ul className="flex flex-col">
            <CartLineSkeleton layout="page" />
            <CartLineSkeleton layout="page" />
            <CartLineSkeleton layout="page" />
          </ul>
        </div>
        <div
          className={cn(
            'flex min-w-0 flex-col gap-3 rounded-sf-lg border border-sf-edge',
            'bg-sf-surface p-5 shadow-sf-soft sm:p-7',
          )}
        >
          <Block className="h-3 w-24" />
          <Block className="h-7 w-40" />
          <div className="mt-3 flex items-center justify-between gap-4">
            <Block className="h-4 w-24" />
            <Block className="h-4 w-10" />
          </div>
          <div className="flex items-center justify-between gap-4">
            <Block className="h-5 w-32" />
            <Block className="h-7 w-28" />
          </div>
          <Block className="mt-2 h-12 w-full" />
          <Block className="mx-auto h-3 w-40" />
        </div>
      </div>
    </div>
  );
}
