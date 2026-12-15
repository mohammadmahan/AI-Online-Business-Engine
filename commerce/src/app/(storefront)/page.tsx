import type { Metadata } from 'next';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

import { FashionHero } from '@/components/storefront/fashion-hero';
import { ProductRail } from '@/components/storefront/product-rail';
import { SectionEyebrow, sfButton } from '@/components/storefront/storefront-primitives';
import { StorefrontUnavailable } from '@/components/storefront/storefront-unavailable';
import { formatCountFa } from '@/lib/format';
import {
  HOME_RAIL_SIZE,
  buildHomeCollections,
  categoryCircleHref,
} from '@/lib/storefront-home';
import { cn } from '@/lib/utils';
import { getRepository } from '@/server/db-context';
import {
  listBestSellers,
  listPublishedProducts,
  listStorefrontCategories,
} from '@/server/services/storefront';

/**
 * D-172 §3.1 — the storefront homepage.
 *
 * A server component: it reads the published catalog once and renders the hero,
 * the editorial category showcase and the rails. Every rail is derived from real
 * data and HIDES ITSELF when it has nothing to show:
 *
 *  - «جدیدها» is the newest published products (the read path's own order);
 *  - «پیشنهادهای تخفیف‌دار» are the published products that actually carry a
 *    discount price — a "featured" badge is never invented;
 *  - «پرفروش‌ها» is quantity shipped, cancelled orders excluded.
 *
 * With an empty catalog the page says so and offers nothing else, rather than
 * rendering rails of placeholders. With no configured connection it refuses to
 * render an empty shop at all (D-171 §2.2).
 *
 * D-177 Step 5: the category circles became an asymmetric editorial grid — the
 * first category is a tall feature tile, the rest step down beside it — and the
 * sections are opened by a bronze hairline and a numbered eyebrow. Links, labels
 * and the data read are unchanged.
 */

export const metadata: Metadata = {
  // `absolute` on purpose: the root template would otherwise append the shop
  // name to the shop name and the tab would read «فروشگاه پوشاک · فروشگاه پوشاک».
  title: { absolute: 'فروشگاه پوشاک' },
  description: 'فهرست محصولات پوشاک، انتخاب رنگ و اندازه و تسویهٔ خرید.',
};

// A shop's front page is per-request by definition: stock and prices move.
export const dynamic = 'force-dynamic';

export default async function StorefrontHomePage() {
  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <StorefrontUnavailable what="فهرست محصولات" />
      </>
    );
  }

  const [cards, categories, bestSellers] = await Promise.all([
    listPublishedProducts(repository),
    listStorefrontCategories(repository),
    listBestSellers(repository, HOME_RAIL_SIZE),
  ]);

  const collections = buildHomeCollections({ cards, bestSellers });

  return (
    <>
      <FashionHero />

      {collections.isEmpty ? (
        <div className="mt-12 border border-sf-edge bg-sf-surface p-6 text-sf-caption leading-relaxed text-sf-ink-muted">
          هنوز محصول منتشرشده‌ای در فروشگاه وجود ندارد. پس از انتشار محصول در پنل مدیریت، در همین صفحه
          نمایش داده می‌شود.
        </div>
      ) : (
        <>
          {categories.length > 0 ? (
            <section aria-labelledby="storefront-categories" className="mt-20 sm:mt-24">
              <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
                <div>
                  <SectionEyebrow>مجموعه‌ها — ۰۱</SectionEyebrow>
                  <h2
                    id="storefront-categories"
                    className="mt-3 font-display text-sf-title font-semibold leading-tight tracking-[var(--tracking-sf-tighter)] text-sf-ink"
                  >
                    دسته‌بندی‌ها
                  </h2>
                </div>
                <Link className="sf-link inline-flex min-h-11 items-center gap-1.5 text-sf-caption" href="/catalog">
                  همهٔ مجموعه‌ها
                  <ArrowUpRight aria-hidden="true" size={14} />
                </Link>
              </div>
              <div aria-hidden="true" className="sf-rule-gold mt-5" />

              <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:auto-rows-[minmax(10.5rem,auto)]">
                {categories.map((category, index) => {
                  const feature = index === 0;
                  return (
                    <li
                      key={category.slug}
                      className={cn(
                        feature && 'col-span-2 row-span-2 lg:col-span-2 lg:row-span-2',
                        !feature && index === 1 && 'col-span-2 lg:col-span-2',
                        !feature && index > 1 && 'col-span-1',
                      )}
                    >
                      <Link
                        href={categoryCircleHref(category.name)}
                        className={cn(
                          'sf-tile group h-full text-sf-ink',
                          feature ? 'min-h-[19rem] lg:min-h-[22rem]' : 'min-h-[10.5rem]',
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            'pointer-events-none absolute -top-4 end-2 select-none font-display font-semibold leading-none text-sf-ink/[0.06] transition-colors duration-500 group-hover:text-sf-ink-inverse/10',
                            feature ? 'text-[10rem]' : 'text-[7rem]',
                          )}
                        >
                          {category.name.slice(0, 1)}
                        </span>
                        <span
                          aria-hidden="true"
                          className="sf-code absolute top-4 start-4 text-[0.6875rem] text-sf-ink-muted transition-colors group-hover:text-sf-ink-inverse/70"
                        >
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span className="flex items-end justify-between gap-3">
                          <span className="flex flex-col gap-1">
                            <span
                              className={cn(
                                'font-display font-semibold leading-tight text-sf-ink transition-colors group-hover:text-sf-ink-inverse',
                                feature ? 'text-[clamp(1.75rem,1.2rem+2vw,3rem)]' : 'text-xl sm:text-2xl',
                              )}
                            >
                              {category.name}
                            </span>
                            <span className="sf-tile-muted text-sf-caption text-sf-ink-muted">
                              {formatCountFa(category.productCount)} محصول
                            </span>
                          </span>
                          <ArrowUpRight
                            aria-hidden="true"
                            size={feature ? 22 : 16}
                            className="shrink-0 text-sf-ink-muted transition-[transform,color] duration-500 group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-sf-ink-inverse"
                          />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="storefront-lookbook" className="mt-20 sm:mt-24">
            <div className="grid items-stretch gap-0 border border-sf-edge bg-sf-surface lg:grid-cols-12">
              <div className="relative overflow-hidden lg:col-span-5">
                {/* eslint-disable-next-line @next/next/no-img-element -- the lookbook still is a local static file. */}
                <img
                  src="/editorial/lookbook.jpg"
                  alt="چیدمان پارچهٔ کتان و لینن در نور روز"
                  loading="lazy"
                  className="h-full min-h-[18rem] w-full object-cover"
                />
              </div>
              <div className="flex flex-col justify-between gap-8 p-6 sm:p-10 lg:col-span-7">
                <div>
                  <SectionEyebrow>لوک‌بوک — ۰۲</SectionEyebrow>
                  <h2
                    id="storefront-lookbook"
                    className="mt-3 max-w-xl font-display text-sf-title font-semibold leading-tight tracking-[var(--tracking-sf-tighter)] text-sf-ink"
                  >
                    یک فصل، چند لایه؛ پارچه‌هایی که با هم کار می‌کنند
                  </h2>
                  <p className="mt-4 max-w-xl text-sf-body leading-relaxed text-sf-ink-muted">
                    کتان، لینن و پشم با رنگ‌های سنگی و شیری. هر قلم را می‌توانید جدا ببینید و اندازه و
                    رنگ آن را پیش از افزودن به سبد انتخاب کنید.
                  </p>
                </div>
                <p>
                  <Link className={sfButton.quiet} href="/catalog">
                    دیدن مجموعهٔ کامل
                  </Link>
                </p>
              </div>
            </div>
          </section>

          <ProductRail
            id="storefront-new-arrivals"
            title="جدیدها"
            description="تازه‌ترین محصولات منتشرشده در فروشگاه."
            cards={collections.newArrivals}
          />

          <ProductRail
            id="storefront-discounted"
            title="پیشنهادهای تخفیف‌دار"
            description="محصولاتی که قیمت تخفیف‌دار فعال دارند."
            cards={collections.discounted}
          />

          <ProductRail
            id="storefront-best-sellers"
            title="پرفروش‌ها"
            description="بر پایهٔ تعداد فروخته‌شده؛ سفارش‌های لغوشده حساب نمی‌شوند."
            cards={bestSellers}
          />

          <p className="mt-16">
            <Link className={sfButton.primary} href="/catalog">
              دیدن همهٔ محصولات با فیلتر اندازه، رنگ و قیمت
            </Link>
          </p>
        </>
      )}
    </>
  );
}
