/**
 * Homepage loading state (streamed below the hero).
 *
 * Reserves the curated section's geometry at every breakpoint: the same heading
 * scale, hairline rule and 3:4 card frames in 2 columns on phones and 4 columns
 * from 768px up. The animated blocks are hidden from assistive tech; one
 * `role="status"` line announces the wait in Persian. Animation stops under
 * `prefers-reduced-motion`.
 */
function Block({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block rounded-sf bg-sf-muted motion-reduce:animate-none ${className ?? ''}`}
    />
  );
}

export function HomeCatalogSkeleton() {
  return (
    <section
      aria-labelledby="storefront-curated-loading"
      aria-busy="true"
      data-home-loading
      className="mt-16 sm:mt-20"
    >
      <h2
        id="storefront-curated-loading"
        className="font-display text-[clamp(1.5rem,1.15rem+1.2vw,2.15rem)] font-semibold leading-[1.35] text-sf-ink"
      >
        منتخب فصل
      </h2>
      <p role="status" className="mt-2 text-sf-caption text-sf-ink-muted">
        در حال بارگذاری محصولات…
      </p>
      <div aria-hidden="true" className="sf-home-rule mt-6" />

      <ul
        aria-hidden="true"
        className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-4"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <li key={index} className="flex flex-col">
            <Block className="aspect-[3/4] w-full animate-pulse rounded-sf" />
            <Block className="mt-3.5 h-3 w-1/3 animate-pulse" />
            <Block className="mt-2 h-5 w-3/4 animate-pulse" />
            <Block className="mt-2.5 h-4 w-1/2 animate-pulse" />
            <Block className="mt-2.5 h-3 w-2/3 animate-pulse" />
          </li>
        ))}
      </ul>
    </section>
  );
}
