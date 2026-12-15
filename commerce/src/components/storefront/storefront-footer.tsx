'use client';

import { usePathname } from 'next/navigation';

/**
 * Storefront footer.
 *
 * Only the product detail page has a phone purchase bar fixed to the bottom
 * edge, so only there does the footer reserve space (`pb-28`). Every other page
 * keeps the ordinary `pb-10` rhythm and does not end with a stray gap.
 */
export function StorefrontFooter() {
  const pathname = usePathname();
  const isProductDetail = pathname?.startsWith('/products/') ?? false;

  return (
    <footer className="mt-16 border-t border-sf-edge">
      <div
        className={`mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 pt-10 sm:px-8 sm:flex-row sm:items-start sm:justify-between ${
          isProductDetail ? 'pb-28 lg:pb-10' : 'pb-10'
        }`}
      >
        <div>
          <p className="font-display text-lg font-semibold text-sf-ink">فروشگاه پوشاک</p>
          <p className="mt-1 text-sf-caption text-sf-ink-muted">
            انتخاب رنگ و اندازه، بررسی موجودی و ثبت سفارش در یک مرحله.
          </p>
        </div>
        <p className="max-w-md text-sf-caption leading-relaxed text-sf-ink-muted">
          پرداخت آنلاین هنوز متصل نیست؛ سفارش‌ها با وضعیت «در انتظار پرداخت» ثبت می‌شوند و توسط
          فروشگاه بررسی می‌گردند.
        </p>
      </div>
    </footer>
  );
}
