import { cn } from '@/lib/utils';

/**
 * Step 5 audit — the checkout form loading skeleton, shared by the route-level
 * `loading.tsx` and the client form's pre-hydration state.
 *
 * Reserves the final geometry: the 7-to-5 desktop split (form on the inline
 * start, pinned summary beside it), two-column paired fields from `sm` up,
 * 48px inputs, a 96px address box, 3 carrier cards, the payment card, the
 * summary's 4:5 line thumbnails, totals, full-width CTA and trust row. The
 * single `role="status"` line is the only announcement; the placeholder blocks
 * are hidden from assistive tech.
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

export function CheckoutFormSkeleton() {
  return (
    <div aria-busy="true" data-checkout-loading>
      <p role="status" className="sr-only">
        در حال بارگذاری فرم تسویهٔ خرید…
      </p>
      <div
        aria-hidden="true"
        className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-10"
      >
        <div className="min-w-0 flex flex-col gap-6 rounded-sf-lg border border-sf-edge bg-sf-surface p-5 shadow-sf-soft sm:p-8">
          <div className="flex flex-col gap-2 border-b border-sf-edge pb-5">
            <Block className="h-3 w-24" />
            <Block className="h-8 w-40" />
            <Block className="h-4 w-full max-w-md" />
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Block className="h-4 w-28" />
              <Block className="h-12 w-full" />
            </div>
            <div className="flex flex-col gap-2">
              <Block className="h-4 w-24" />
              <Block className="h-12 w-full" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Block className="h-4 w-12" />
              <Block className="h-12 w-full" />
            </div>
            <div className="flex flex-col gap-2">
              <Block className="h-4 w-10" />
              <Block className="h-12 w-full" />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Block className="h-4 w-14" />
            <Block className="h-24 w-full" />
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Block className="h-4 w-16" />
              <Block className="h-12 w-full" />
            </div>
            <div className="flex flex-col gap-2">
              <Block className="h-4 w-20" />
              <Block className="h-12 w-full" />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <Block className="h-4 w-20" />
            <Block className="min-h-[4.25rem] w-full rounded-sf-lg" />
            <Block className="min-h-[4.25rem] w-full rounded-sf-lg" />
            <Block className="min-h-[4.25rem] w-full rounded-sf-lg" />
          </div>

          <div className="flex flex-col gap-3">
            <Block className="h-4 w-20" />
            <Block className="min-h-[5.5rem] w-full rounded-sf-lg" />
          </div>
        </div>

        <div className="min-w-0 flex flex-col gap-6">
          <div className="flex flex-col gap-3 rounded-sf-lg border border-sf-edge bg-sf-surface p-5 shadow-sf-card sm:p-6">
            <Block className="h-3 w-24" />
            <Block className="h-8 w-40" />
            <div className="mt-2 flex flex-col gap-3 border-t border-sf-edge pt-4">
              <div className="flex items-start gap-3">
                <Block className="aspect-[4/5] w-14 shrink-0" />
                <div className="flex flex-1 flex-col gap-2">
                  <Block className="h-4 w-2/3" />
                  <Block className="h-3 w-1/2" />
                  <Block className="h-4 w-20" />
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Block className="aspect-[4/5] w-14 shrink-0" />
                <div className="flex flex-1 flex-col gap-2">
                  <Block className="h-4 w-3/5" />
                  <Block className="h-3 w-1/2" />
                  <Block className="h-4 w-20" />
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-4">
              <Block className="h-4 w-20" />
              <Block className="h-4 w-24" />
            </div>
            <div className="flex items-center justify-between gap-4">
              <Block className="h-4 w-20" />
              <Block className="h-4 w-16" />
            </div>
            <div className="flex items-center justify-between gap-4">
              <Block className="h-4 w-20" />
              <Block className="h-4 w-16" />
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-sf-edge pt-3">
              <Block className="h-5 w-24" />
              <Block className="h-5 w-28" />
            </div>
            <Block className="h-12 w-full" />
            <div className="flex items-center justify-center gap-4">
              <Block className="h-4 w-20" />
              <Block className="h-4 w-24" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
