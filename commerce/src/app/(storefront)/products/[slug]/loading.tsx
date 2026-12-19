/**
 * Step 3 audit — the product detail route's loading state.
 *
 * Reserves the final geometry of the eShop One PDP: the quiet breadcrumb, the
 * two-column split from 1024px (4:5 gallery stage beside the buy box), the tab
 * strip and its first panel, and the related rail's 3:4 card track. A skeleton
 * that matches the real layout means the page does not jump when the product data
 * arrives. Every placeholder is hidden from assistive tech; one visible status
 * line is the only announcement. Animation stops under `prefers-reduced-motion`.
 */
function Block({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block animate-pulse rounded-sf bg-sf-muted motion-reduce:animate-none ${className ?? ''}`}
    />
  );
}

export default function ProductLoading() {
  return (
    <div aria-busy="true" data-pdp-loading>
      <div aria-hidden="true" className="flex min-h-12 flex-wrap items-center gap-2">
        <Block className="h-4 w-12" />
        <Block className="h-3 w-3" />
        <Block className="h-4 w-24" />
        <Block className="h-3 w-3" />
        <Block className="h-4 w-28" />
      </div>

      <p role="status" className="sr-only">
        در حال بارگذاری محصول…
      </p>

      <div
        aria-hidden="true"
        className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-12"
      >
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex gap-2">
            <Block className="h-12 w-28" />
            <Block className="h-12 w-28" />
          </div>
          <Block className="aspect-[4/5] w-full rounded-sf-lg" />
          <div className="flex gap-2.5">
            <Block className="aspect-[4/5] w-[4.5rem]" />
            <Block className="aspect-[4/5] w-[4.5rem]" />
            <Block className="aspect-[4/5] w-[4.5rem]" />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-7">
          <div className="flex flex-col gap-3">
            <Block className="h-3 w-32" />
            <Block className="h-9 w-3/4 max-w-sm" />
            <Block className="h-8 w-40" />
            <Block className="h-7 w-40 rounded-sf-pill" />
          </div>

          <div className="flex flex-col gap-3">
            <Block className="h-4 w-12" />
            <div className="flex gap-2.5">
              <Block className="size-11 rounded-sf-pill" />
              <Block className="size-11 rounded-sf-pill" />
              <Block className="size-11 rounded-sf-pill" />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <Block className="h-4 w-12" />
              <Block className="h-11 w-28" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Block className="h-12 w-24 rounded-sf-pill" />
              <Block className="h-12 w-24 rounded-sf-pill" />
              <Block className="h-12 w-24 rounded-sf-pill" />
              <Block className="h-12 w-24 rounded-sf-pill" />
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Block className="h-12 w-32 rounded-sf-pill" />
            <Block className="h-12 w-full flex-1" />
          </div>

          <div className="flex gap-2">
            <Block className="h-11 w-36 rounded-sf-pill" />
            <Block className="h-11 w-28 rounded-sf-pill" />
          </div>
        </div>
      </div>

      <section aria-hidden="true" className="mt-14 border-t border-sf-edge pt-6 sm:mt-16">
        <div className="flex items-center gap-7 border-b border-sf-edge">
          <span
            aria-hidden="true"
            className="-mb-px inline-flex h-12 w-16 items-end pb-2 motion-reduce:animate-none"
          >
            <span className="block h-0.5 w-16 animate-pulse bg-sf-ink motion-reduce:animate-none" />
          </span>
          <Block className="h-4 w-20 bg-transparent" />
          <Block className="h-4 w-28 bg-transparent" />
        </div>
        <div className="flex max-w-3xl flex-col gap-3 pt-6">
          <Block className="h-4 w-full" />
          <Block className="h-4 w-full max-w-xl" />
          <Block className="h-4 w-2/3 max-w-md" />
        </div>
      </section>

      <section aria-hidden="true" className="mt-20 sm:mt-24">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <Block className="h-8 w-40" />
          <Block className="h-4 w-56 max-w-full" />
        </div>
        <div className="sf-rule-gold mt-4" />
        <ul className="mt-7 grid snap-x snap-mandatory grid-flow-col auto-cols-[13rem] gap-6 overflow-hidden pb-3 sm:auto-cols-[17rem]">
          {Array.from({ length: 4 }, (_, index) => (
            <li key={index} className="flex flex-col">
              <Block className="aspect-[3/4] w-full" />
              <Block className="mt-3.5 h-3 w-1/3" />
              <Block className="mt-2 h-5 w-3/4" />
              <Block className="mt-2.5 h-4 w-1/2" />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
