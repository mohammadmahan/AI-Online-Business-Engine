import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';

import {
  ProductDetailsTabs,
  type ProductSpec,
} from '@/components/storefront/product-details-tabs';
import { ProductExperience } from '@/components/storefront/product-experience';
import { ProductRail } from '@/components/storefront/product-rail';
import { SectionEyebrow } from '@/components/storefront/storefront-primitives';
import { StorefrontUnavailable } from '@/components/storefront/storefront-unavailable';
import { categoryCircleHref } from '@/lib/storefront-home';
import { getRepository } from '@/server/db-context';
import { getPublishedProduct, listPublishedProducts } from '@/server/services/storefront';

/**
 * D-172 §3.3 — the product detail page.
 *
 * The page itself is a server component: it resolves the product by slug and
 * renders the copy. The interactive part (gallery, colour × size matrix, stock
 * level, add to cart, size chart) is `ProductExperience`, the one client
 * component that owns the selection.
 *
 * Two deliberate choices:
 *
 *  - the DESCRIPTION is rendered from `descriptionRaw` as plain text (React
 *    escapes it), never from the `descriptionHtml` column, which is accepted
 *    verbatim from the merchant form and would need a sanitizer before it could
 *    be published to customers;
 *  - related products are the OTHER published products of the same category,
 *    computed from the same public read path — never a "you may also like"
 *    guess, and the rail hides itself when there is nothing to show.
 *
 * `generateMetadata` re-reads the product: one extra indexed lookup by slug for a
 * correct title, which is a trade this page accepts rather than shipping an
 * untitled product page.
 *
 * eShop One layout: a quiet breadcrumb (home → category → product), the
 * two-column purchase split rendered by `ProductExperience`, and the tabbed
 * details section (description / specifications / shipping and returns) below
 * it. The purchase controls still come BEFORE the long description in document
 * order, so a phone does not have to scroll through the story to reach the CTA.
 */

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const repository = getRepository();
  if (repository === null) {
    return { title: 'صفحهٔ محصول' };
  }
  const product = await getPublishedProduct(repository, slug);
  if (product === null) {
    // Resolve the missing product BEFORE streaming starts. Returning a title
    // alone lets the loading boundary flush a 200 shell, producing a soft 404.
    notFound();
  }
  // D-191: a merchant-approved SEO description wins over the derived snippet.
  // The fallback keeps every product written before the column existed readable.
  const metaDescription =
    product.metaDescription !== null && product.metaDescription.trim() !== ''
      ? product.metaDescription.trim()
      : product.descriptionRaw.replace(/\s+/g, ' ').trim().slice(0, 160);
  return {
    title: product.title,
    description: metaDescription,
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <header className="border-b border-sf-edge pb-8">
          <SectionEyebrow>فروشگاه پوشاک · محصول</SectionEyebrow>
          <h1 className="mt-2 font-display text-sf-title font-bold leading-[1.25] text-sf-ink">
            صفحهٔ محصول
          </h1>
        </header>
        <div className="mt-8">
          <StorefrontUnavailable what="صفحهٔ محصول" />
        </div>
      </>
    );
  }

  const product = await getPublishedProduct(repository, slug);
  if (product === null) {
    notFound();
  }

  const cards = await listPublishedProducts(repository);
  const related = cards
    .filter((card) => card.categoryName === product.categoryName && card.slug !== product.slug)
    .slice(0, 4);

  const paragraphs = product.descriptionRaw
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);

  const specs: ProductSpec[] = [
    { label: 'دسته‌بندی', value: product.categoryName },
    { label: 'پارچه', value: product.fabricType },
    { label: 'فصل', value: product.season },
    {
      label: 'سایزهای موجود',
      value: product.sizes.length > 0 ? product.sizes.join(' · ') : 'ثبت نشده است.',
    },
    {
      label: 'نگه‌داری و شست‌وشو',
      value: product.careInstructions ?? 'توضیحی ثبت نشده است.',
    },
  ].filter((spec) => spec.value.trim().length > 0);

  return (
    <article>
      <nav
        aria-label="مسیر صفحه"
        className="flex flex-wrap items-center gap-x-1 text-sf-caption text-sf-ink-muted"
      >
        <Link href="/" className="sf-link inline-flex min-h-12 items-center px-1">
          خانه
        </Link>
        <ChevronLeft aria-hidden="true" size={14} className="shrink-0 text-sf-edge-strong" />
        <Link
          href={categoryCircleHref(product.categoryName)}
          className="sf-link inline-flex min-h-12 items-center px-1"
        >
          {product.categoryName || 'همهٔ محصولات'}
        </Link>
        <ChevronLeft aria-hidden="true" size={14} className="shrink-0 text-sf-edge-strong" />
        <span aria-current="page" className="break-words px-1 text-sf-ink">
          {product.title}
        </span>
      </nav>

      <ProductExperience product={product} />

      <section
        id="pdp-description"
        aria-label="جزئیات محصول"
        className="mt-14 border-t border-sf-edge pt-6 sm:mt-16"
      >
        <ProductDetailsTabs paragraphs={paragraphs} specs={specs} />
      </section>

      <ProductRail
        id="pdp-related"
        title="محصولات مرتبط"
        description={`محصولات منتشرشدهٔ دیگر در دستهٔ ${product.categoryName}.`}
        cards={related}
      />
    </article>
  );
}
