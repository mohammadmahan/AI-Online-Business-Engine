import { cn } from '@/lib/utils';

/**
 * D-172 §3.3 — the product grid's loading state.
 *
 * A skeleton rather than a spinner: it reserves the space the cards will occupy,
 * so the page does not jump when the data arrives. It is marked `aria-busy` and
 * carries a single Persian status line for assistive technology instead of
 * twenty invisible boxes.
 *
 * The geometry is the quiet editorial card's: a 3:4 image block, category line,
 * display-face title line, price line and stock line, with the catalog's
 * `grid-cols-2` phone rhythm and `md:grid-cols-3` tablet/desktop rhythm. A
 * skeleton with a different crop or border would shift the grid on load, which
 * is the defect this shape prevents.
 */
/** One animated placeholder block on the storefront's muted token.
 * The shared panel Skeleton hard-codes the panel's cool muted fill; using it here
 * painted blue-grey blocks on the ivory page, so the catalog owns its own
 * primitive instead of fighting the panel's colour with a second class. */
function Block({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'block rounded-sf bg-sf-muted animate-pulse motion-reduce:animate-none',
        className,
      )}
    />
  );
}

export function ProductGridSkeleton({
  count = 6,
  announce = true,
}: {
  count?: number;
  /** Turn off when the caller already renders the same visible status line. */
  announce?: boolean;
}) {
  return (
    <div aria-busy="true" className="mt-6">
      {announce ? (
        <p role="status" className="sr-only">
          در حال بارگذاری محصولات…
        </p>
      ) : null}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 md:grid-cols-3">
        {Array.from({ length: count }, (_, index) => (
          <li key={index} className="flex h-full flex-col">
            <Block className="aspect-[3/4] w-full rounded-sf" />
            <div className="flex flex-1 flex-col gap-2 pt-3.5">
              <Block className="h-3 w-1/3" />
              <Block className="h-5 w-3/4" />
              <Block className="mt-1 h-4 w-1/2" />
              <Block className="mt-auto h-3 w-2/3" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
