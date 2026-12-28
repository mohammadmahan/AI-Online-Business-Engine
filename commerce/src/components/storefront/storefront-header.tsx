'use client';

import { Heart, Search, ShoppingBag } from 'lucide-react';
import Link from 'next/link';

import { formatCountFa } from '@/lib/format';
import { useWishlist } from '@/lib/wishlist-store';

import { useCart } from './cart-provider';

/**
 * eShop One storefront header.
 *
 * A slim announcement bar sits above a sticky white masthead (h-16 on phones,
 * h-20 on desktop): wordmark, minimalist text navigation, a single-bottom-border
 * search line, and quiet icon actions for wishlist and cart. Each icon carries a
 * tiny numeric badge, and each keeps a full accessible name.
 *
 * The cart count appears only after the stored basket has been read
 * (`hydrated`), so the server-rendered markup and the first client render agree.
 * The `data-cart-trigger` hook and the accessible cart name stay unchanged, so
 * the cart drawer and the storefront E2E script keep the same contract.
 *
 * Phone layout: logo and icons on the first row, the search line on its own row.
 */
export function StorefrontHeader() {
  const { count, hydrated, openCart } = useCart();
  const savedCount = useWishlist().length;

  return (
    <>
      {/* Slim announcement bar (not sticky). F-16: its own named landmark so
          content outside the masthead still belongs to a region. */}
      <section aria-label="اطلاعیه" className="border-b border-sf-edge bg-sf-surface">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-2 text-xs text-sf-ink-muted sm:px-8">
          <p className="font-medium">کالکشن پاییز ۱۴۰۶ — ارسال به سراسر ایران</p>
          <p className="hidden md:block">
            اندازه و رنگ را انتخاب کنید؛ موجودی پیش از ثبت بررسی می‌شود.
          </p>
        </div>
      </section>

      <header className="sticky top-0 z-40 border-b border-sf-edge bg-sf-surface/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 px-4 sm:px-8 lg:h-20 lg:flex-nowrap lg:gap-x-6">
          <Link
            href="/"
            className="group inline-flex h-16 shrink-0 items-center gap-2 sm:gap-2.5 lg:h-20"
          >
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-sf bg-sf-inverse font-display text-lg font-bold text-sf-ink-inverse transition-transform duration-300 group-hover:-translate-y-0.5 motion-reduce:transform-none sm:size-10"
            >
              پ
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="font-display text-base font-bold leading-none text-sf-ink sm:text-xl">
                فروشگاه پوشاک
              </span>
              <span className="sf-eyebrow-latin hidden text-xs font-semibold text-sf-accent sm:block">
                Wardrobe Edit
              </span>
            </span>
          </Link>

          <nav
            aria-label="بخش‌های فروشگاه"
            className="hidden items-center gap-7 lg:flex"
          >
            <Link
              href="/"
              className="sf-nav-link inline-flex items-center text-sm font-medium transition-colors duration-200 hover:text-sf-accent"
            >
              خانه
            </Link>
            <Link
              href="/catalog"
              className="sf-nav-link inline-flex items-center text-sm font-medium transition-colors duration-200 hover:text-sf-accent"
            >
              همهٔ محصولات
            </Link>
            <Link
              href="/orders/track"
              className="sf-nav-link inline-flex items-center text-sm font-medium transition-colors duration-200 hover:text-sf-accent"
            >
              پیگیری سفارش
            </Link>
          </nav>

          {/* Minimalist search line: one bottom border, no box. */}
          <form
            role="search"
            action="/catalog"
            method="get"
            className="order-last w-full border-b border-sf-edge-strong transition-colors duration-200 focus-within:border-sf-ink lg:order-none lg:mx-auto lg:max-w-md lg:flex-1"
          >
            <label htmlFor="storefront-header-search" className="sr-only">
              جست‌وجوی محصولات
            </label>
            <div className="relative">
              <input
                id="storefront-header-search"
                type="text"
                name="q"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                placeholder="جست‌وجوی محصولات…"
                aria-label="جست‌وجوی محصولات"
                className="min-h-12 w-full border-0 bg-transparent pe-12 ps-1 text-sm text-sf-ink outline-none placeholder:text-sf-ink-muted"
              />
              <button
                type="submit"
                aria-label="جست‌وجو"
                className="absolute inset-y-0 end-0 inline-flex size-12 items-center justify-center text-sf-ink transition-colors duration-200 hover:text-sf-accent"
              >
                <Search aria-hidden="true" size={18} strokeWidth={1.5} />
              </button>
            </div>
          </form>

          <div className="ms-auto flex items-center gap-1 lg:me-0 lg:ms-0">
            <Link
              href="/catalog"
              aria-label={
                savedCount > 0
                  ? `علاقه‌مندی‌ها، ${formatCountFa(savedCount)} کالا`
                  : 'علاقه‌مندی‌ها'
              }
              title="علاقه‌مندی‌ها"
              className="relative inline-flex size-12 items-center justify-center text-sf-ink transition-colors duration-200 hover:bg-sf-muted hover:text-sf-accent"
            >
              <Heart aria-hidden="true" size={20} strokeWidth={1.5} />
              {savedCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="sf-code absolute top-1.5 end-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-sf-pill bg-sf-accent px-1 text-[0.6875rem] font-bold leading-none text-sf-ink-inverse"
                >
                  {formatCountFa(savedCount)}
                </span>
              ) : null}
            </Link>

            <button
              type="button"
              className="relative inline-flex size-12 items-center justify-center text-sf-ink transition-colors duration-200 hover:bg-sf-muted hover:text-sf-accent"
              data-cart-trigger
              onClick={openCart}
              aria-haspopup="dialog"
              aria-label={
                hydrated && count > 0 ? `سبد خرید، ${formatCountFa(count)} کالا` : 'سبد خرید'
              }
            >
              <ShoppingBag aria-hidden="true" size={20} strokeWidth={1.5} />
              {hydrated && count > 0 ? (
                <span
                  aria-hidden="true"
                  className="sf-code absolute top-1.5 end-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-sf-pill bg-sf-accent px-1 text-[0.6875rem] font-bold leading-none text-sf-ink-inverse"
                >
                  {formatCountFa(count)}
                </span>
              ) : null}
            </button>
          </div>
        </div>
      </header>
    </>
  );
}
