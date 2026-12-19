'use client';

import { ArrowLeft, ShieldCheck, ShoppingBag } from 'lucide-react';
import Link from 'next/link';

import { formatCountFa, formatToman } from '@/lib/format';
import { cn } from '@/lib/utils';

import { CartLineItem } from './cart-line-item';
import { CartPageSkeleton } from './cart-skeleton';
import { useCart } from './cart-provider';
import { SectionEyebrow, sfButton } from './storefront-primitives';

/**
 * Step 4 audit / eShop One — the full `/cart` page.
 *
 * The cart lives in the same external store as the drawer, so quantity,
 * subtotal and the header badge always agree. Everything shown here is
 * display-only: the server re-resolves prices, coupons, shipping and stock at
 * checkout. The order summary sticks beside the list from 1024px up and holds
 * the dark handoff CTA to `/checkout`; coupon entry stays on the checkout form
 * where it is verified, never predicted client-side. No discount row is shown
 * because no promotion is applied in the cart store.
 */
export function CartPage() {
  const { lines, count, subtotal, hydrated } = useCart();

  if (!hydrated) {
    return <CartPageSkeleton />;
  }

  if (lines.length === 0) {
    return (
      <section
        aria-labelledby="cart-empty-title"
        data-cart-page
        data-cart-empty
        className="mx-auto mt-10 flex max-w-xl flex-col items-center gap-4 rounded-sf-lg border border-sf-edge bg-sf-surface px-6 py-14 text-center shadow-sf-soft"
      >
        <span
          aria-hidden="true"
          className="flex size-16 items-center justify-center rounded-sf-pill bg-sf-muted text-sf-ink-muted"
        >
          <ShoppingBag size={26} strokeWidth={1.25} />
        </span>
        <SectionEyebrow>سبد خرید</SectionEyebrow>
        <h2
          id="cart-empty-title"
          className="font-display text-sf-title font-bold leading-[1.35] text-sf-ink"
        >
          سبد خرید خالی است
        </h2>
        <p className="max-w-md text-sf-caption leading-relaxed text-sf-ink-muted">
          از فهرست محصولات یک رنگ و اندازه انتخاب کنید تا اینجا دیده شود.
        </p>
        <Link className={cn(sfButton.primary, 'mt-2')} href="/catalog">
          رفتن به فهرست محصولات
        </Link>
      </section>
    );
  }

  return (
    <div
      data-cart-page
      className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-14"
    >
      <section aria-labelledby="cart-items-title" className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-sf-edge pb-3">
          <h2
            id="cart-items-title"
            className="font-display text-xl font-bold leading-tight text-sf-ink sm:text-2xl"
          >
            اقلام سبد
          </h2>
          <p role="status" className="text-sf-caption text-sf-ink-muted">
            {formatCountFa(count)} قلم در سبد خرید
          </p>
        </div>

        <ul className="flex flex-col">
          {lines.map((line) => (
            <CartLineItem key={line.variantId} line={line} layout="page" />
          ))}
        </ul>

        <Link
          href="/catalog"
          className="sf-link mt-6 inline-flex min-h-12 items-center gap-1.5 text-sf-caption font-medium"
        >
          <ArrowLeft aria-hidden="true" size={15} className="rotate-180" />
          ادامهٔ خرید از فهرست محصولات
        </Link>
      </section>

      <aside aria-label="خلاصهٔ سفارش" className="min-w-0 lg:sticky lg:top-28">
        <section
          aria-labelledby="cart-summary-title"
          className="rounded-sf-lg border border-sf-edge bg-sf-surface p-5 shadow-sf-soft sm:p-7"
        >
          <SectionEyebrow>خلاصهٔ سفارش</SectionEyebrow>
          <h2
            id="cart-summary-title"
            className="mt-2 font-display text-sf-title font-semibold leading-[1.35] text-sf-ink"
          >
            جمع سبد خرید
          </h2>

          <dl className="mt-5 flex flex-col gap-3 border-t border-sf-edge pt-4 text-sf-caption">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-sf-ink-muted">تعداد اقلام</dt>
              <dd className="sf-code text-[0.75rem] text-sf-ink">{formatCountFa(lines.length)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-t border-sf-edge pt-3">
              <dt className="text-sf-caption text-sf-ink-muted">جمع کالاها (نمایشی)</dt>
              <dd className="whitespace-nowrap font-display text-xl font-bold text-sf-ink sm:text-2xl">
                {formatToman(subtotal)}
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-[0.75rem] leading-relaxed text-sf-ink-muted">
            هزینهٔ ارسال، تخفیف و مبلغ نهایی پس از بررسی سبد روی سرور محاسبه می‌شود. کد تخفیف را
            در مرحلهٔ پرداخت وارد می‌کنید؛ اعتبار آن روی سرور بررسی می‌شود.
          </p>

          <Link className={cn(sfButton.primary, 'mt-5 w-full')} href="/checkout">
            تکمیل خرید
            <ArrowLeft aria-hidden="true" size={16} />
          </Link>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[0.75rem] text-sf-ink-muted">
            <ShieldCheck aria-hidden="true" size={14} className="text-sf-accent" />
            ضمانت بازگشت ۷ روزه · پرداخت امن
          </p>
          <p className="mt-2 text-center text-[0.75rem] leading-relaxed text-sf-ink-muted">
            با ثبت سفارش، سفارش با وضعیت «در انتظار پرداخت» ثبت می‌شود.
          </p>
        </section>
      </aside>
    </div>
  );
}
