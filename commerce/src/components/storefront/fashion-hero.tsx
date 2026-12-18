import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

import { sfButton } from './storefront-primitives';

/**
 * Homepage editorial hero (prototype).
 *
 * A split composition on desktop: the licensed on-model campaign still
 * (`/editorial/hero.jpg`) sits beside a charcoal type panel. On a phone the
 * panels stack: photograph first, then the headline and the single primary CTA.
 *
 * The headline keeps the phrase the storefront E2E harness waits for, and the
 * primary CTA keeps the exact accessible name it clicks. One CTA only, pointed
 * at the existing catalog route.
 */
export function FashionHero() {
  return (
    <section aria-labelledby="storefront-hero-title" className="sf-home-hero -mx-5 sm:-mx-8">
      <div className="grid lg:grid-cols-12">
        <div className="relative aspect-[5/4] overflow-hidden bg-sf-inverse sm:aspect-[16/10] md:aspect-[2/1] lg:col-span-7 lg:aspect-auto lg:min-h-[41rem]">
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

        <div className="sf-home-hero-panel relative flex flex-col justify-between gap-10 p-6 sm:p-10 lg:col-span-5 lg:p-12">
          <div>
            <h1
              id="storefront-hero-title"
              className="font-display text-[clamp(2.25rem,1.4rem+3.4vw,4rem)] font-bold leading-[1.25] text-sf-ink-inverse"
            >
              اندازهٔ درست، <span className="sf-home-accent-soft">رنگ دلخواه.</span>
            </h1>
            <span aria-hidden="true" className="sf-home-rule mt-6 block w-20" />
            <p className="mt-6 max-w-md text-[1.0625rem] leading-8 text-sf-ink-inverse/85">
              از کتان و کشمیر تا ابریشم؛ رنگ و اندازه را انتخاب کنید و سفارش را در یک مرحله ثبت
              کنید.
            </p>
            <p className="mt-8">
              <Link className={`${sfButton.invert} group`} href="/catalog">
                دیدن همهٔ محصولات
                <ArrowLeft
                  aria-hidden="true"
                  size={16}
                  className="transition-transform duration-300 group-hover:-translate-x-0.5 motion-reduce:transform-none"
                />
              </Link>
            </p>
          </div>

          <ul className="grid gap-2 border-t border-sf-ink-inverse/15 pt-5 text-sf-caption leading-relaxed text-sf-ink-inverse/80 sm:grid-cols-2">
            <li>موجودی پیش از ثبت سفارش بررسی می‌شود.</li>
            <li>مبلغ نهایی روی سرور محاسبه می‌شود.</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
