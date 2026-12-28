'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Headphones, RotateCcw, ShieldCheck, Truck } from 'lucide-react';

import { categoryCircleHref } from '@/lib/storefront-home';

const QUICK_LINKS = [
  { href: '/', label: 'صفحهٔ اصلی' },
  { href: '/catalog', label: 'همهٔ محصولات' },
  { href: '/orders/track', label: 'پیگیری سفارش' },
  { href: '/cart', label: 'سبد خرید' },
] as const;

const SERVICE_FACTS = [
  { icon: Truck, label: 'ارسال سریع به سراسر ایران' },
  { icon: ShieldCheck, label: 'پرداخت امن' },
  { icon: Headphones, label: 'پشتیبانی ۲۴ ساعته' },
  { icon: RotateCcw, label: 'ضمانت بازگشت ۷ روزه' },
] as const;

/**
 * eShop One storefront footer: four columns on desktop, two on phones.
 *
 * Only the product detail page has a phone purchase bar fixed to the bottom
 * edge, so only there does the footer reserve space (`pb-28`). Every other page
 * keeps the ordinary rhythm.
 *
 * F-12 — the category column is built from the real categories that carry at
 * least one published product (passed by the layout), never from hardcoded
 * names that could lead to an empty catalog. Every link keeps a 48px target.
 */
export function StorefrontFooter({
  categories = [],
}: {
  /** Real categories with at least one published product (F-12). */
  categories?: Array<{ name: string }>;
}) {
  const pathname = usePathname();
  const isProductDetail = pathname?.startsWith('/products/') ?? false;

  return (
    <footer className="mt-16 border-t border-sf-edge bg-sf-surface">
      <div
        className={`mx-auto w-full max-w-6xl px-5 pt-12 sm:px-8 ${
          isProductDetail ? 'pb-28 lg:pb-10' : 'pb-10'
        }`}
      >
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4">
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="inline-flex min-h-12 items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex size-10 items-center justify-center rounded-sf bg-sf-inverse font-display text-lg font-bold text-sf-ink-inverse"
              >
                پ
              </span>
              <span className="font-display text-lg font-semibold text-sf-ink">فروشگاه پوشاک</span>
            </Link>
            <p className="mt-3 max-w-xs text-sf-caption leading-relaxed text-sf-ink-muted">
              انتخاب رنگ و اندازه، بررسی موجودی و ثبت سفارش در یک مرحله.
            </p>
          </div>

          <nav aria-labelledby="footer-quick-links">
            <h2 id="footer-quick-links" className="text-sm font-bold text-sf-ink">
              دسترسی سریع
            </h2>
            <ul className="mt-3 flex flex-col gap-1">
              {QUICK_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-12 items-center px-1 text-sf-caption text-sf-ink-muted transition-colors hover:text-sf-ink"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {categories.length > 0 ? (
            <nav aria-labelledby="footer-categories">
              <h2 id="footer-categories" className="text-sm font-bold text-sf-ink">
                دسته‌بندی‌ها
              </h2>
              <ul className="mt-3 flex flex-col gap-1">
                {categories.map((category) => (
                  <li key={category.name}>
                    <Link
                      href={categoryCircleHref(category.name)}
                      className="inline-flex min-h-12 items-center px-1 text-sf-caption text-sf-ink-muted transition-colors hover:text-sf-ink"
                    >
                      {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          <div>
            <h2 className="text-sm font-bold text-sf-ink">خدمات مشتریان</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {SERVICE_FACTS.map((fact) => (
                <li
                  key={fact.label}
                  className="flex items-start gap-2 text-sf-caption leading-relaxed text-sf-ink-muted"
                >
                  <fact.icon aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-sf-accent" />
                  {fact.label}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-sf-edge pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[0.75rem] text-sf-ink-muted">© فروشگاه پوشاک — همهٔ حقوق محفوظ است.</p>
          <p className="max-w-xl text-[0.75rem] leading-relaxed text-sf-ink-muted">
            پرداخت آنلاین هنوز متصل نیست؛ سفارش‌ها با وضعیت «در انتظار پرداخت» ثبت می‌شوند و توسط
            فروشگاه بررسی می‌گردند.
          </p>
        </div>
      </div>
    </footer>
  );
}
