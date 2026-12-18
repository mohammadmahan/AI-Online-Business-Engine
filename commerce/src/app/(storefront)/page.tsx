import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

import { FashionHero } from '@/components/storefront/fashion-hero';
import { HomeCatalogSkeleton } from '@/components/storefront/home-catalog-skeleton';
import { HomeProductRow } from '@/components/storefront/home-product-row';
import { sfButton } from '@/components/storefront/storefront-primitives';
import { StorefrontUnavailable } from '@/components/storefront/storefront-unavailable';
import type { StorefrontProductCard } from '@/contracts/storefront';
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
 * A server component: it reads the published catalog once and renders the
 * homepage prototype composition: a split editorial hero, a curated collection
 * first, the category showcase and quiet 4:5 product rows. Every row is derived
 * from real data and HIDES ITSELF when it has nothing to show:
 *
 *  - «منتخب فصل» is a curated pick from published products (real slugs);
 *  - «جدیدها» is the newest published products (the read path's own order);
 *  - «پیشنهادهای تخفیف‌دار» are the published products that actually carry a
 *    discount price — a "featured" badge is never invented;
 *  - «پرفروش‌ها» is quantity shipped, cancelled orders excluded.
 *
 * With an empty catalog the page says so and offers nothing else, rather than
 * rendering rows of placeholders. With no configured connection it refuses to
 * render an empty shop at all (D-171 §2.2).
 */

export const metadata: Metadata = {
  // `absolute` on purpose: the root template would otherwise append the shop
  // name to the shop name and the tab would read «فروشگاه پوشاک · فروشگاه پوشاک».
  title: { absolute: 'فروشگاه پوشاک' },
  description: 'فهرست محصولات پوشاک، انتخاب رنگ و اندازه و تسویهٔ خرید.',
};

// A shop's front page is per-request by definition: stock and prices move.
export const dynamic = 'force-dynamic';

/** Curated homepage edit, in display order. Unknown slugs are skipped. */
const CURATED_SLUGS = [
  'palto-kashmir-blend',
  'manto-katan-linen-long',
  'shomiz-abrishami-yaghe-gard',
  'shal-kashmir-tarhdar',
] as const;

const CURATED_SIZE = 4;

function selectCurated(cards: StorefrontProductCard[]): StorefrontProductCard[] {
  const bySlug = new Map(cards.map((card) => [card.slug, card]));
  const picked: StorefrontProductCard[] = [];
  for (const slug of CURATED_SLUGS) {
    const card = bySlug.get(slug);
    if (card) picked.push(card);
  }
  if (picked.length < CURATED_SIZE) {
    for (const card of cards) {
      if (picked.length >= CURATED_SIZE) break;
      if (!picked.includes(card)) picked.push(card);
    }
  }
  return picked.slice(0, CURATED_SIZE);
}

type StorefrontRepository = NonNullable<ReturnType<typeof getRepository>>;

export default function StorefrontHomePage() {
  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <StorefrontUnavailable what="فهرست محصولات" />
      </>
    );
  }

  return (
    <div className="sf-home">
      <FashionHero />
      {/* The hero paints at once; the catalog section streams in behind a
          geometry-matched skeleton while the published catalog is read. */}
      <Suspense fallback={<HomeCatalogSkeleton />}>
        <HomeCatalog repository={repository} />
      </Suspense>
    </div>
  );
}

async function HomeCatalog({ repository }: { repository: StorefrontRepository }) {
  const [cards, categories, bestSellers] = await Promise.all([
    listPublishedProducts(repository),
    listStorefrontCategories(repository),
    listBestSellers(repository, HOME_RAIL_SIZE),
  ]);

  const collections = buildHomeCollections({ cards, bestSellers });
  const curated = selectCurated(cards);

  return (
    <>
      {collections.isEmpty ? (
        <div className="mt-12 border border-sf-edge bg-sf-surface p-6 text-sf-caption leading-relaxed text-sf-ink-muted">
          هنوز محصول منتشرشده‌ای در فروشگاه وجود ندارد. پس از انتشار محصول در پنل مدیریت، در همین صفحه
          نمایش داده می‌شود.
        </div>
      ) : (
        <>
          <HomeProductRow
            id="storefront-curated"
            title="منتخب فصل"
            description="چند قلم انتخاب‌شده از محصولات منتشرشدهٔ فروشگاه."
            cards={curated}
            layout="grid"
            action="همهٔ محصولات"
          />

          {categories.length > 0 ? (
            <section aria-labelledby="storefront-categories" className="mt-16 sm:mt-20">
              <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
                <div>
                  <p className="sf-eyebrow font-medium">مجموعه‌ها</p>
                  <h2
                    id="storefront-categories"
                    className="mt-2 font-display text-[clamp(1.5rem,1.15rem+1.2vw,2.15rem)] font-semibold leading-[1.35] text-sf-ink"
                  >
                    دسته‌بندی‌ها
                  </h2>
                </div>
                <Link className="sf-link inline-flex min-h-12 items-center gap-1.5 text-sf-caption" href="/catalog">
                  همهٔ مجموعه‌ها
                  <ArrowUpRight aria-hidden="true" size={14} />
                </Link>
              </div>
              <div aria-hidden="true" className="sf-rule-gold mt-6" />

              <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:auto-rows-[minmax(10.5rem,auto)] md:grid-cols-4">
                {categories.map((category, index) => {
                  const feature = index === 0;
                  return (
                    <li
                      key={category.slug}
                      className={cn(
                        feature && 'col-span-2 row-span-2',
                        !feature && index === 1 && 'col-span-2',
                        !feature && index > 1 && 'col-span-1',
                      )}
                    >
                      <Link
                        href={categoryCircleHref(category.name)}
                        className={cn(
                          'sf-tile group h-full text-sf-ink',
                          feature ? 'min-h-[19rem] md:min-h-[22rem]' : 'min-h-[10.5rem]',
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            'pointer-events-none absolute -top-4 end-2 select-none font-display font-semibold leading-none text-sf-ink/[0.06] transition-colors duration-500 group-hover:text-sf-ink-inverse/10 group-focus-visible:text-sf-ink-inverse/10',
                            feature ? 'text-[10rem]' : 'text-[7rem]',
                          )}
                        >
                          {category.name.slice(0, 1)}
                        </span>
                        <span className="flex items-end justify-between gap-3">
                          <span className="flex flex-col gap-1">
                            <span
                              className={cn(
                                'font-display font-semibold leading-tight text-sf-ink transition-colors group-hover:text-sf-ink-inverse group-focus-visible:text-sf-ink-inverse',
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
                            className="shrink-0 text-sf-ink-muted transition-[transform,color] duration-500 group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-sf-ink-inverse motion-reduce:transform-none group-focus-visible:text-sf-ink-inverse"
                          />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          <HomeProductRow
            id="storefront-new-arrivals"
            title="جدیدها"
            description="تازه‌ترین محصولات منتشرشده در فروشگاه."
            cards={collections.newArrivals}
          />

          <HomeProductRow
            id="storefront-discounted"
            title="پیشنهادهای تخفیف‌دار"
            description="محصولاتی که قیمت تخفیف‌دار فعال دارند."
            cards={collections.discounted}
          />

          <HomeProductRow
            id="storefront-best-sellers"
            title="پرفروش‌ها"
            description="بر پایهٔ تعداد فروخته‌شده؛ سفارش‌های لغوشده حساب نمی‌شوند."
            cards={bestSellers}
          />

          <p className="mt-14">
            <Link className={sfButton.primary} href="/catalog">
              دیدن همهٔ محصولات با فیلتر اندازه، رنگ و قیمت
            </Link>
          </p>
        </>
      )}
    </>
  );
}
