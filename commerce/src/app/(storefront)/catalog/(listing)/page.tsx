import type { Metadata } from 'next';

import { CatalogBrowser } from '@/components/storefront/catalog-browser';
import { CatalogPageHeader } from '@/components/storefront/catalog-page-header';
import { StorefrontUnavailable } from '@/components/storefront/storefront-unavailable';
import { parseCatalogFilters } from '@/lib/catalog-url';
import { getRepository } from '@/server/db-context';
import {
  listBestSellers,
  listPublishedProducts,
  listStorefrontCategories,
} from '@/server/services/storefront';

/**
 * D-172 §3.2 — the catalog.
 *
 * The server reads the PUBLISHED cards and the category counts; the facets, the
 * search and the paging all run in the browser (`CatalogBrowser`), which is what
 * makes a filter instant. Search, sort and filter parameters are parsed here
 * first so a shared URL renders its filtered state on the server, then the
 * client keeps the query string in sync through the Next router.
 *
 * The best-seller ranking (quantity shipped, cancelled orders excluded — the
 * same aggregate the homepage rail uses) is passed as a slug order so the
 * «محبوب‌ترین» sort is real data and never a guessed popularity score.
 *
 * A category that matches nothing is NOT corrected or silently dropped: the
 * browser says nothing matched and offers to clear the filters, because quietly
 * showing the whole catalog would answer a question the customer did not ask.
 *
 * eShop One layout: breadcrumb and title header, a clean top bar with the
 * active category, live counter and sort dropdown, a sticky filter rail beside
 * a 2/3-column 4:5 card grid, and an elegant empty state.
 */

export const metadata: Metadata = {
  title: 'همهٔ محصولات',
  description: 'فیلتر محصولات بر پایهٔ اندازه، رنگ، محدودهٔ قیمت و موجودی.',
};

export const dynamic = 'force-dynamic';

function toUrlSearchParams(
  params: Record<string, string | string[] | undefined>,
): URLSearchParams {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string') {
      search.set(key, value);
    } else if (Array.isArray(value)) {
      for (const entry of value) {
        search.append(key, entry);
      }
    }
  }
  return search;
}

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const initialFilters = parseCatalogFilters(toUrlSearchParams(params));

  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <CatalogPageHeader />
        <div className="mt-8">
          <StorefrontUnavailable what="فهرست محصولات" />
        </div>
      </>
    );
  }

  const [cards, categories] = await Promise.all([
    listPublishedProducts(repository),
    listStorefrontCategories(repository),
  ]);
  // Rank at most one entry per published product: enough to order any catalog.
  const bestSellers = cards.length > 0 ? await listBestSellers(repository, cards.length) : [];
  const popularSlugs = bestSellers.map((card) => card.slug);

  return (
    <>
      <CatalogPageHeader />

      {cards.length === 0 ? (
        <div className="mt-10 flex flex-col items-center rounded-sf-lg border border-sf-edge bg-sf-surface px-6 py-14 text-center">
          <p className="font-display text-xl font-bold text-sf-ink">هنوز محصولی نیست</p>
          <p className="mt-2 max-w-md text-sf-caption leading-relaxed text-sf-ink-muted">
            هنوز محصول منتشرشده‌ای وجود ندارد. محصول‌های پیش‌نویس در فروشگاه نمایش داده نمی‌شوند.
          </p>
        </div>
      ) : (
        <CatalogBrowser
          cards={cards}
          categories={categories}
          initialFilters={initialFilters}
          popularSlugs={popularSlugs}
        />
      )}
    </>
  );
}
