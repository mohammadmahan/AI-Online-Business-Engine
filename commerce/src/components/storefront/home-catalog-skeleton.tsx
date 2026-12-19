/**
 * Homepage loading state (streamed below the hero and trust bar).
 *
 * Reserves the featured-tabs geometry at every breakpoint: an underline tab row
 * and borderless 4:5 card frames in 2 columns on phones and 4 columns from 768px
 * up. The animated blocks are hidden from assistive tech; one `role="status"`
 * line announces the wait in Persian. Animation stops under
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
      aria-labelledby="storefront-featured-loading"
      aria-busy="true"
      data-home-loading
      className="mt-12 sm:mt-16"
    >
      <h2
        id="storefront-featured-loading"
        className="font-display text-[clamp(1.5rem,1.15rem+1.2vw,2rem)] font-semibold leading-[1.35] text-sf-ink"
      >
        محصولات ویژه
      </h2>
      <p role="status" className="mt-2 text-sf-caption text-sf-ink-muted">
        در حال بارگذاری محصولات…
      </p>

      <div aria-hidden="true" className="mt-5 flex gap-6 border-b border-sf-edge">
        {Array.from({ length: 4 }, (_, index) => (
          <Block key={index} className="mb-2 h-4 w-16 animate-pulse" />
        ))}
      </div>

      <ul aria-hidden="true" className="mt-8 grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <li key={index} className="flex flex-col">
            <Block className="aspect-[4/5] w-full animate-pulse" />
            <div className="flex flex-col gap-2 pt-3">
              <Block className="h-3 w-1/3 animate-pulse" />
              <Block className="h-4 w-3/4 animate-pulse" />
              <Block className="h-4 w-1/2 animate-pulse" />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
