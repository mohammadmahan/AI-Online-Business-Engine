import type { Metadata } from 'next';
import { Suspense } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Gem,
  Headphones,
  Layers,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  Watch,
} from 'lucide-react';
import Link from 'next/link';

import { FashionHero } from '@/components/storefront/fashion-hero';
import { HomeCatalogSkeleton } from '@/components/storefront/home-catalog-skeleton';
import { HomeFeaturedTabs } from '@/components/storefront/home-featured-tabs';
import { StorefrontUnavailable } from '@/components/storefront/storefront-unavailable';
import type { StorefrontProductCard } from '@/contracts/storefront';
import { formatCountFa } from '@/lib/format';
import {
  HOME_RAIL_SIZE,
  buildHomeCollections,
  categoryCircleHref,
  populatedCategories,
} from '@/lib/storefront-home';
import { getRepository } from '@/server/db-context';
import {
  listBestSellers,
  listPublishedProducts,
  listStorefrontCategories,
} from '@/server/services/storefront';

/**
 * D-172 §3.1 — the storefront homepage, eShop One layout.
 *
 * A server component: it reads the published catalog once and renders the hero
 * banner, the trust-badge bar, the real category tiles with their counts, the
 * tabbed featured product grid (4:5 cards), the seasonal promo banners and the
 * four-column footer. Every catalog-driven section hides itself when it has
 * nothing to show:
 *
 *  - «منتخب فصل» is a curated pick from published products (real slugs);
 *  - «جدیدها» is the newest published products (the read path's own order);
 *  - «پیشنهادهای تخفیف‌دار» are the published products that actually carry a
 *    discount price — a "featured" badge is never invented;
 *  - «پرفروش‌ها» is quantity shipped, cancelled orders excluded.
 *
 * With an empty catalog the page says so and offers nothing else. With no
 * configured connection it refuses to render an empty shop at all (D-171 §2.2).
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

const SOLID_CTA =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-sf bg-sf-inverse px-7 py-3 text-sf-caption font-semibold text-sf-ink-inverse shadow-sf-soft transition-all duration-300 hover:bg-sf-inverse-hover active:scale-[0.98]';

const TRUST_BADGES = [
  { icon: Truck, title: 'ارسال سریع', note: 'به سراسر ایران' },
  { icon: ShieldCheck, title: 'پرداخت امن', note: 'مبلغ روی سرور بررسی می‌شود' },
  { icon: Headphones, title: 'پشتیبانی ۲۴/۷', note: 'پاسخ‌گویی در همهٔ ساعت‌ها' },
  { icon: RotateCcw, title: 'ضمانت ۷ روزه', note: 'بازگشت کالا تا ۷ روز' },
] as const;

const CATEGORY_ICONS = [Shirt, Sparkles, Layers, Gem, ShoppingBag, Tag, Scissors, Watch] as const;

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

function TrustBadges() {
  return (
    <section aria-label="مزایای خرید" className="mt-8 sm:mt-10">
      <ul className="sf-home-trust grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
        {TRUST_BADGES.map((badge) => (
          <li key={badge.title} className="flex items-center justify-center gap-3 sm:justify-start">
            <badge.icon
              aria-hidden="true"
              size={28}
              strokeWidth={1.25}
              className="shrink-0 text-sf-ink"
            />
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-bold leading-5 text-sf-ink">{badge.title}</span>
              <span className="text-xs leading-relaxed text-sf-ink-muted">{badge.note}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PromoBanners({
  promoCategory,
  hasDiscounts,
}: {
  promoCategory: string | null;
  hasDiscounts: boolean;
}) {
  return (
    <section aria-labelledby="storefront-promos-title" className="mt-14 sm:mt-20">
      <p className="sf-eyebrow font-medium">پیشنهادهای ویژه</p>
      <h2
        id="storefront-promos-title"
        className="mt-1 font-display text-[clamp(1.5rem,1.15rem+1.2vw,2rem)] font-semibold leading-[1.35] text-sf-ink"
      >
        پیشنهادهای فصلی
      </h2>
      <div aria-hidden="true" className="sf-home-rule mt-5" />

      <div className="mt-6 grid gap-4 md:grid-cols-12 md:gap-5">
        <article className="sf-home-on-dark relative flex min-h-[20rem] flex-col justify-end gap-5 overflow-hidden rounded-sf-lg p-6 sm:p-9 md:col-span-7">
          {/* eslint-disable-next-line @next/next/no-img-element -- local static editorial photo; next/image would add a second loader for one asset. */}
          <img
            src="/editorial/lookbook.jpg"
            alt=""
            aria-hidden="true"
            width={1392}
            height={752}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div aria-hidden="true" className="sf-home-promo-veil" />
          <div className="relative z-10 max-w-md">
            <p className="sf-eyebrow font-semibold text-sf-accent-light">جشنوارهٔ پایان فصل</p>
            <h3 className="mt-2 font-display text-3xl font-bold leading-[1.35] text-sf-ink-inverse sm:text-4xl">
              تا ۵۰٪ تخفیف روی منتخب‌ها
            </h3>
            <p className="mt-3 text-sf-caption leading-relaxed text-sf-ink-inverse/85">
              محصولاتی که قیمت تخفیف‌دار فعال دارند؛ اندازه و رنگ را انتخاب کنید و موجودی را پیش
              از ثبت ببینید.
            </p>
          </div>
          {hasDiscounts ? (
            <p className="relative z-10">
              <Link
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-sf border border-sf-ink-inverse/70 bg-transparent px-7 py-3 text-sf-caption font-semibold text-sf-ink-inverse transition-all duration-300 hover:bg-sf-ink-inverse hover:text-sf-inverse"
                href="/catalog"
              >
                دیدن تخفیف‌ها
                <ArrowLeft aria-hidden="true" size={16} />
              </Link>
            </p>
          ) : null}
        </article>

        <article className="sf-home-promo-soft relative flex min-h-[20rem] flex-col justify-between gap-6 overflow-hidden rounded-sf-lg p-6 sm:p-9 md:col-span-5">
          <div>
            <p className="sf-eyebrow font-semibold text-sf-accent">کالکشن پاییز ۱۴۰۶</p>
            <h3 className="mt-2 font-display text-2xl font-bold leading-[1.4] text-sf-ink sm:text-3xl">
              منتخب پاییز، برای روزهای سرد
            </h3>
            <p className="mt-3 max-w-md text-sf-caption leading-relaxed text-sf-ink-muted">
              انتخاب‌شده از پارچه‌های گرم و رنگ‌های آرام؛ اندازه را انتخاب کنید و موجودی را پیش از
              ثبت ببینید.
            </p>
          </div>
          {promoCategory === null ? null : (
            <p>
              <Link className={SOLID_CTA} href={categoryCircleHref(promoCategory)}>
                دیدن کالکشن {promoCategory}
                <ArrowLeft aria-hidden="true" size={16} />
              </Link>
            </p>
          )}
        </article>
      </div>
    </section>
  );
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
      <TrustBadges />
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
  const visibleCategories = populatedCategories(categories);
  const promoCategory = visibleCategories[0]?.name ?? null;
  const hasDiscounts = collections.discounted.length > 0;

  if (collections.isEmpty) {
    return (
      <div className="mt-12 border border-sf-edge bg-sf-surface p-6 text-sf-caption leading-relaxed text-sf-ink-muted">
        هنوز محصول منتشرشده‌ای در فروشگاه وجود ندارد. پس از انتشار محصول در پنل مدیریت، در همین صفحه
        نمایش داده می‌شود.
      </div>
    );
  }

  return (
    <>
      {visibleCategories.length > 0 ? (
        <section
          aria-labelledby="storefront-categories-title"
          id="storefront-categories"
          className="mt-12 scroll-mt-32 sm:mt-16"
        >
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
            <div>
              <p className="sf-eyebrow font-medium">مجموعه‌ها</p>
              <h2
                id="storefront-categories-title"
                className="mt-1 font-display text-[clamp(1.5rem,1.15rem+1.2vw,2rem)] font-semibold leading-[1.35] text-sf-ink"
              >
                دسته‌بندی‌ها
              </h2>
            </div>
            <Link
              className="sf-link inline-flex min-h-12 items-center gap-1.5 text-sf-caption"
              href="/catalog"
            >
              همهٔ مجموعه‌ها
              <ArrowUpRight aria-hidden="true" size={14} />
            </Link>
          </div>
          <div aria-hidden="true" className="sf-home-rule mt-5" />

          <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
            {visibleCategories.map((category, index) => {
              const Icon = CATEGORY_ICONS[index % CATEGORY_ICONS.length] ?? Shirt;
              return (
                <li key={category.slug}>
                  <Link
                    href={categoryCircleHref(category.name)}
                    className="group flex flex-col items-center gap-3 text-center"
                  >
                    <span
                      aria-hidden="true"
                      className="flex size-16 shrink-0 items-center justify-center rounded-sf-pill bg-sf-muted text-sf-ink transition-colors duration-300 group-hover:bg-sf-inverse group-hover:text-sf-ink-inverse"
                    >
                      <Icon size={24} strokeWidth={1.25} />
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="break-words text-sm font-medium leading-6 text-sf-ink">
                        {category.name}
                      </span>
                      <span className="text-xs text-sf-ink-muted">
                        {formatCountFa(category.productCount)} محصول
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <HomeFeaturedTabs
        tabs={[
          { id: 'curated', label: 'منتخب فصل', cards: curated },
          { id: 'new-arrivals', label: 'جدیدها', cards: collections.newArrivals },
          { id: 'discounted', label: 'تخفیف‌دار', cards: collections.discounted },
          { id: 'best-sellers', label: 'پرفروش‌ها', cards: bestSellers },
        ]}
      />

      <PromoBanners promoCategory={promoCategory} hasDiscounts={hasDiscounts} />
    </>
  );
}
