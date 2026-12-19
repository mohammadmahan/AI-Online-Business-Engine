import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

import { CartPage } from '@/components/storefront/cart-page';
import { SectionEyebrow } from '@/components/storefront/storefront-primitives';

/**
 * Step 4 audit / eShop One — the `/cart` route shell.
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
      <nav
        aria-label="مسیر صفحه"
        className="flex flex-wrap items-center gap-x-0.5 text-sf-caption text-sf-ink-muted"
      >
        <Link href="/" className="sf-link inline-flex min-h-12 items-center px-1">
          خانه
        </Link>
        <ChevronLeft aria-hidden="true" size={14} className="shrink-0 text-sf-edge-strong" />
        <span aria-current="page" className="inline-flex min-h-12 items-center break-words px-1 text-sf-ink">
          سبد خرید
        </span>
      </nav>

      <header className="mt-6">
        <SectionEyebrow>سبد خرید</SectionEyebrow>
        <h1 className="mt-2 max-w-3xl break-words font-display text-sf-title font-bold leading-[1.25] text-sf-ink">
          سبد خرید
        </h1>
      </header>
      <div aria-hidden="true" className="sf-rule-gold mt-5" />

      <CartPage />
    </article>
  );
}
