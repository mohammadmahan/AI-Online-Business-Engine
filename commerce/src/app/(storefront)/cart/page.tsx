import type { Metadata } from 'next';
import Link from 'next/link';

import { CartPage } from '@/components/storefront/cart-page';
import { SectionEyebrow } from '@/components/storefront/storefront-primitives';

/**
 * Step 4 audit — the `/cart` route shell.
 *
 * The heading and breadcrumb are server-rendered so the page always has one
 * `h1` and a route back home before the client cart store hydrates. The client
 * `CartPage` below owns the hydrated skeleton, empty state and line controls.
 */
export const metadata: Metadata = {
  title: 'سبد خرید',
};

export default function CartRoute() {
  return (
    <article>
      <nav aria-label="مسیر صفحه" className="text-sf-caption text-sf-ink-muted">
        <Link href="/" className="sf-link inline-flex min-h-12 min-w-12 items-center justify-center">
          خانه
        </Link>
        <span aria-hidden="true"> / </span>
        <span className="inline-flex min-h-12 items-center break-words text-sf-ink">سبد خرید</span>
      </nav>

      <header className="mt-6 border-b border-sf-edge pb-8">
        <SectionEyebrow>سبد خرید</SectionEyebrow>
        <h1 className="mt-3 max-w-3xl break-words font-display text-sf-title font-semibold leading-[1.25] text-sf-ink">
          سبد خرید
        </h1>
      </header>

      <CartPage />
    </article>
  );
}
