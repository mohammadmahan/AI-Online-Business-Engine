'use client';

import { ShoppingBag } from 'lucide-react';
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
 */
export function StorefrontHeader() {
  const { count, hydrated, openCart } = useCart();

  return (
    <header className="sticky top-0 z-40">
      {/*
        The strip is decorative typography only: no offer, no shipping claim and
        no discount the shop has not made. It is hidden from assistive tech
        because the same facts are stated in the page body.
      */}
      <div aria-hidden="true" className="border-b border-sf-ink/10 bg-sf-inverse text-sf-ink-inverse">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 overflow-hidden px-5 py-1.5 sm:px-8">
          <p className="sf-eyebrow sf-eyebrow-latin text-[0.5625rem] font-medium text-sf-ink-inverse/70">
            Wardrobe Edit — Autumn 1406
          </p>
          <p className="hidden text-[0.625rem] text-sf-ink-inverse/70 sm:block">
            اندازه و رنگ را انتخاب کنید؛ موجودی پیش از ثبت بررسی می‌شود.
          </p>
        </div>
      </div>

      <div className="sf-glass border-b border-sf-edge/70">
        {/* A single bronze hairline: depth without a second border. */}
        <div
          aria-hidden="true"
          className="h-px w-full bg-linear-to-l from-transparent via-sf-accent/60 to-transparent"
        />
        {/*
          The cart button grows by the count badge (e.g. «سبد خرید (۱)»), which at
          320–389px pushed this nowrap row past the viewport (measured 388>374 and
          404>390). Base density is therefore compact and the row may wrap only on
          genuinely narrow screens; from `sm` it is the single editorial row again.
        */}
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 py-3 sm:flex-nowrap sm:gap-4 sm:px-8 sm:py-4">
          <Link href="/" className="group inline-flex min-h-11 shrink-0 items-center gap-2.5 sm:gap-3">
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-sf border border-sf-ink bg-sf-ink font-display text-base font-semibold text-sf-ink-inverse transition-transform duration-500 group-hover:rotate-6 sm:size-10 sm:text-lg"
            >
              پ
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="font-display text-base font-semibold leading-none tracking-[var(--tracking-sf-tighter)] text-sf-ink sm:text-xl">
                فروشگاه پوشاک
              </span>
              <span className="sf-eyebrow sf-eyebrow-latin text-[0.5625rem] font-medium sm:text-[0.625rem]">
                Wardrobe Edit
              </span>
            </span>
          </Link>

          <nav aria-label="بخش‌های فروشگاه" className="flex shrink-0 items-center gap-1 sm:gap-3">
            <Link
              className="sf-nav-link whitespace-nowrap px-1.5 text-sf-caption font-medium"
              href="/catalog"
            >
              همهٔ محصولات
            </Link>
            <Link
              className="sf-nav-link whitespace-nowrap px-1.5 text-sf-caption font-medium"
              href="/orders/track"
            >
              پیگیری سفارش
            </Link>
            <button
              type="button"
              className={`${sfButton.pill} ms-1`}
              data-cart-trigger
              onClick={openCart}
              aria-haspopup="dialog"
              aria-label={
                hydrated && count > 0 ? `سبد خرید، ${formatCountFa(count)} کالا` : 'سبد خرید'
              }
            >
              <ShoppingBag aria-hidden="true" size={15} />
              سبد خرید
              {hydrated && count > 0 ? (
                <span className="sf-code text-sf-caption">({formatCountFa(count)})</span>
              ) : null}
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
}
