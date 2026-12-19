import { CheckoutFormSkeleton } from '@/components/storefront/checkout-skeleton';

/**
 * Step 5 audit — the checkout route's loading shell.
 *
 * The header is a geometry-matching placeholder made of muted blocks, with no
 * heading element: the page itself owns the single top-level heading, so the
 * streamed shell adds no duplicate heading to the document. The form and summary below reserve their final
 * geometry with a quiet skeleton; animation stops under
 * `prefers-reduced-motion`.
 */
export default function CheckoutLoading() {
  return (
    <>
      <div aria-hidden="true" className="border-b border-sf-edge pb-7">
        <span className="block h-3 w-40 animate-pulse rounded-sf bg-sf-muted motion-reduce:animate-none" />
        <span className="mt-3 block h-9 w-48 max-w-full animate-pulse rounded-sf bg-sf-muted motion-reduce:animate-none" />
        <span className="mt-3 block h-4 w-full max-w-2xl animate-pulse rounded-sf bg-sf-muted motion-reduce:animate-none" />
        <span className="mt-2 block h-4 w-2/3 max-w-xl animate-pulse rounded-sf bg-sf-muted motion-reduce:animate-none" />
        <span className="mt-6 block h-6 w-64 max-w-full animate-pulse rounded-sf bg-sf-muted motion-reduce:animate-none" />
      </div>
      <CheckoutFormSkeleton />
    </>
  );
}
