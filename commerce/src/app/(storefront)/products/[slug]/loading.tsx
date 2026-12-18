/**
 * Step 3 audit — the product detail route's loading state.
 *
 * Reserves the final geometry: the breadcrumb, the editorial header, the
 * two-column split from 1024px (4:5 gallery stage beside the quiet buy box),
 * the description block and the related rail's 4:5 card track. A skeleton that
 * matches the real layout means the page does not jump when the product data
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
        <Block className="h-3 w-2" />
        <Block className="h-4 w-24" />
        <Block className="h-3 w-2" />
        <Block className="h-4 w-28" />
      </div>

      <header aria-hidden="true" className="mt-6 border-b border-sf-edge pb-8">
        <Block className="h-3 w-40" />
        <Block className="mt-3 h-9 w-3/4 max-w-xl" />
      </header>

      <p role="status" className="sr-only">
        در حال بارگذاری محصول…
      </p>

      <div
        aria-hidden="true"
        className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-14"
      >
        <div className="flex min-w-0 flex-col gap-4">
          <Block className="aspect-[4/5] w-full" />
          <div className="flex items-center justify-between gap-2">
            <Block className="h-4 w-24" />
            <Block className="h-12 w-28" />
          </div>
          <div className="flex gap-2">
            <Block className="aspect-[4/5] w-20" />
            <Block className="aspect-[4/5] w-20" />
            <Block className="aspect-[4/5] w-20" />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          <div className="flex flex-col gap-3">
            <Block className="h-8 w-40" />
            <Block className="h-5 w-56 max-w-full" />
          </div>

          <div className="flex flex-col gap-3">
            <Block className="h-4 w-10" />
            <div className="flex flex-wrap gap-2">
              <Block className="h-12 w-24" />
              <Block className="h-12 w-20" />
              <Block className="h-12 w-24" />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <Block className="h-4 w-12" />
              <Block className="h-12 w-28" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Block className="size-12" />
              <Block className="size-12" />
              <Block className="size-12" />
              <Block className="size-12" />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Block className="h-4 w-12" />
            <Block className="h-12 w-24" />
          </div>

          <Block className="h-12 w-full" />
        </div>
      </div>

      <section aria-hidden="true" className="mt-16 border-t border-sf-edge pt-10">
        <Block className="h-8 w-28" />
        <Block className="mt-4 h-4 w-full max-w-2xl" />
        <Block className="mt-2 h-4 w-full max-w-xl" />
        <Block className="mt-2 h-4 w-2/3 max-w-md" />
        <div className="mt-10 grid gap-6 border-t border-sf-edge pt-6 sm:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Block className="h-3 w-12" />
            <Block className="h-4 w-24" />
          </div>
          <div className="flex flex-col gap-2">
            <Block className="h-3 w-12" />
            <Block className="h-4 w-20" />
          </div>
          <div className="flex flex-col gap-2">
            <Block className="h-3 w-28" />
            <Block className="h-4 w-40" />
          </div>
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
