import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

/**
 * eShop One homepage hero: a full-bleed high-fashion campaign banner.
 *
 * The campaign photograph runs edge to edge of the content area. Beside it, a
 * plain white panel holds the large display headline, a short lead, one sharp
 * dark CTA (hover: the darker neutral) and a quiet secondary text link.
 *
 * The headline keeps the exact phrase the storefront E2E harness waits for and
 * the primary CTA keeps the exact accessible name it clicks. One primary CTA
 * only, pointed at the existing catalog route.
 */
const SOLID_CTA =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-sf bg-sf-inverse px-8 py-3 text-sf-caption font-semibold text-sf-ink-inverse shadow-sf-soft transition-all duration-300 hover:bg-sf-inverse-hover active:scale-[0.98]';

export function FashionHero() {
  return (
    <section
      aria-labelledby="storefront-hero-title"
      className="sf-home-hero -mx-5 -mt-8 sm:-mx-8 sm:-mt-12"
    >
      <div className="grid lg:grid-cols-12">
        <div className="relative aspect-[4/5] overflow-hidden bg-sf-muted sm:aspect-[16/10] lg:col-span-7 lg:aspect-auto lg:min-h-[38rem]">
          {/* eslint-disable-next-line @next/next/no-img-element -- the campaign image is a local static file; next/image would only add a second loader for one asset. */}
          <img
            src="/editorial/hero.jpg"
            alt="مدل با پالتوی کرم و شلوار ذغالی در راهروی سنگی تراورتن"
            width={1392}
            height={752}
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover object-[50%_28%]"
          />
          <span className="sf-home-hero-caption">کالکشن پاییز ۱۴۰۶</span>
        </div>

        <div className="flex flex-col justify-center gap-6 bg-sf-surface px-6 py-10 sm:px-10 lg:col-span-5 lg:px-12 lg:py-16">
          <p className="sf-eyebrow font-semibold text-sf-accent">پیشنهاد ویژهٔ فصل</p>
          <h1
            id="storefront-hero-title"
            className="font-display text-[clamp(2.4rem,1.5rem+3.6vw,4.25rem)] font-bold leading-[1.25] text-sf-ink"
          >
            اندازهٔ درست، <span className="sf-home-accent-ink">رنگ دلخواه.</span>
          </h1>
          <p className="max-w-md text-base leading-8 text-sf-ink-muted sm:text-[1.0625rem]">
            از کتان و کشمیر تا ابریشم؛ رنگ و اندازه را انتخاب کنید و سفارش را در یک مرحله ثبت
            کنید.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link className={SOLID_CTA} href="/catalog">
              دیدن همهٔ محصولات
              <ArrowLeft aria-hidden="true" size={16} />
            </Link>
            <Link
              className="sf-link inline-flex min-h-12 items-center text-sf-caption font-medium"
              href="#storefront-categories"
            >
              مرور دسته‌بندی‌ها
            </Link>
          </div>
          <ul className="grid gap-2 border-t border-sf-edge pt-5 text-sf-caption leading-relaxed text-sf-ink-muted sm:grid-cols-2">
            <li>موجودی پیش از ثبت سفارش بررسی می‌شود.</li>
            <li>مبلغ نهایی روی سرور محاسبه می‌شود.</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
