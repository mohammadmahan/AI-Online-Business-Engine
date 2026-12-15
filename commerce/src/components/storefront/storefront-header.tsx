'use client';

import { LayoutGrid, ShoppingBag, Truck } from 'lucide-react';
import Link from 'next/link';

import { formatCountFa } from '@/lib/format';

import { useCart } from './cart-provider';
import { sfButton } from './storefront-primitives';

/**
 * D-172 §3 / D-177 Step 5 — the customer masthead.
 *
 * The cart count appears only after the stored basket has been read
 * (`hydrated`), so the server-rendered markup and the first client render agree
 * and no zero silently turns into a real number.
 *
 * Editorial treatment: a thin campaign strip above a glass masthead, a display
 * wordmark with a monogram seal, rules that grow under the navigation links and
 * a glass cart pill. Labels, roles, the `data-cart-trigger` hook and the
 * accessible cart name are unchanged from the pre-redesign header, so the
 * storefront E2E script keeps driving the same contract.
 *
 * Phone layout: one compact row (monogram seal, icon navigation and the cart
 * pill with its count), with 48px touch targets. The campaign strip is desktop
 * and tablet only, and the full wordmark returns at `sm` where there is room.
 */
export function StorefrontHeader() {
  const { count, hydrated, openCart } = useCart();

  return (
    <header className="sticky top-0 z-40">
      {/*
        The strip is decorative typography only: no offer, no shipping claim and
        no discount the shop has not made. It is hidden from assistive tech
        because the same facts are stated in the page body. The high-contrast
        colour sits on inner spans because `.sf-eyebrow` owns the muted colour.
      */}
      <div
        aria-hidden="true"
        className="hidden border-b border-sf-ink/10 bg-sf-inverse text-sf-ink-inverse sm:block"
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 overflow-hidden px-5 py-1.5 sm:px-8">
          <p className="sf-eyebrow sf-eyebrow-latin text-[0.5625rem] font-medium">
            <span className="text-sf-ink-inverse/90">Wardrobe Edit — Autumn 1406</span>
          </p>
          <p className="hidden text-[0.625rem] sm:block">
            <span className="text-sf-ink-inverse/90">
              اندازه و رنگ را انتخاب کنید؛ موجودی پیش از ثبت بررسی می‌شود.
            </span>
          </p>
        </div>
      </div>

      <div className="border-b border-sf-border bg-sf-surface/90 shadow-sf-soft backdrop-blur-md supports-[backdrop-filter]:bg-sf-surface/85">
        {/* A single bronze hairline: depth without a second border. */}
        <div
          aria-hidden="true"
          className="h-px w-full bg-linear-to-l from-transparent via-sf-accent/70 to-transparent"
        />
        <div className="mx-auto flex w-full max-w-6xl flex-nowrap items-center justify-between gap-2 px-4 py-2.5 sm:gap-4 sm:px-8 sm:py-3.5">
          <Link
            href="/"
            aria-label="فروشگاه پوشاک"
            className="group inline-flex min-h-12 min-w-12 shrink-0 items-center gap-2.5 sm:gap-3"
          >
            <span
              aria-hidden="true"
              className="flex size-12 items-center justify-center rounded-sf border border-sf-ink bg-sf-inverse font-display text-xl font-bold text-sf-ink-inverse shadow-sf-soft ring-1 ring-sf-accent/40 ring-offset-2 ring-offset-sf-surface transition-[transform,box-shadow] duration-500 group-hover:rotate-6 group-hover:shadow-sf-card sm:size-11"
            >
              پ
            </span>
            <span className="hidden flex-col gap-0.5 sm:flex">
              <span className="font-display text-lg font-bold leading-none text-sf-ink sm:text-2xl">
                فروشگاه پوشاک
              </span>
              <span className="sf-eyebrow sf-eyebrow-latin text-[0.5625rem] font-semibold text-sf-accent sm:text-[0.625rem]">
                <span className="text-sf-accent">Wardrobe Edit</span>
              </span>
            </span>
          </Link>

          <nav aria-label="بخش‌های فروشگاه" className="flex min-w-0 items-center gap-1 sm:gap-3">
            <Link
              href="/catalog"
              aria-label="همهٔ محصولات"
              className="sf-nav-link inline-flex min-h-12 min-w-12 items-center justify-center px-0 text-sf-caption font-semibold hover:text-sf-accent sm:px-1.5"
            >
              <LayoutGrid aria-hidden="true" size={19} className="sm:hidden" />
              <span className="hidden whitespace-nowrap sm:inline">همهٔ محصولات</span>
            </Link>
            <Link
              href="/orders/track"
              aria-label="پیگیری سفارش"
              className="sf-nav-link inline-flex min-h-12 min-w-12 items-center justify-center px-0 text-sf-caption font-semibold hover:text-sf-accent sm:px-1.5"
            >
              <Truck aria-hidden="true" size={19} className="sm:hidden" />
              <span className="hidden whitespace-nowrap sm:inline">پیگیری سفارش</span>
            </Link>
            <button
              type="button"
              className={`${sfButton.pill} min-h-12 min-w-12 ms-0 sm:ms-1`}
              data-cart-trigger
              onClick={openCart}
              aria-haspopup="dialog"
              aria-label={
                hydrated && count > 0 ? `سبد خرید، ${formatCountFa(count)} کالا` : 'سبد خرید'
              }
            >
              <ShoppingBag aria-hidden="true" size={17} className="text-sf-accent-light" />
              <span className="hidden sm:inline">سبد خرید</span>
              {hydrated && count > 0 ? (
                <span
                  aria-hidden="true"
                  className="sf-code inline-flex min-w-6 items-center justify-center rounded-sf-pill bg-sf-accent-light px-1.5 py-0.5 text-[0.6875rem] font-bold leading-none text-sf-inverse"
                >
                  {formatCountFa(count)}
                </span>
              ) : null}
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
}
