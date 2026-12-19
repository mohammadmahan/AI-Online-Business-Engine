import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';

import { SectionEyebrow } from './storefront-primitives';

/**
 * eShop One catalog header, shared by the page and its `loading.tsx` boundary.
 *
 * A quiet breadcrumb (home → catalog), the editorial title and one short lead
 * sit above a hairline bronze rule. Keeping one definition means the skeleton
 * reserves the exact same type and rule as the loaded page instead of
 * approximating them (and drifting). The active category and the live product
 * counter are rendered by `CatalogBrowser`, because they follow the URL state.
 */
export function CatalogPageHeader() {
  return (
    <header>
      <nav
        aria-label="مسیر صفحه"
        className="flex flex-wrap items-center gap-x-0.5 text-sf-caption text-sf-ink-muted"
      >
        <Link href="/" className="sf-link inline-flex min-h-11 items-center px-1">
          خانه
        </Link>
        <ChevronLeft aria-hidden="true" size={14} className="shrink-0 text-sf-edge-strong" />
        <span aria-current="page" className="px-1 text-sf-ink">
          همهٔ محصولات
        </span>
      </nav>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <SectionEyebrow>فروشگاه پوشاک · کاتالوگ</SectionEyebrow>
          <h1 className="mt-2 font-display text-sf-title font-bold leading-[1.25] text-sf-ink">
            همهٔ محصولات
          </h1>
        </div>
        <p className="max-w-md text-sf-caption leading-relaxed text-sf-ink-muted">
          فیلترها بی‌درنگ روی محصولات منتشرشده اعمال می‌شوند؛ تعداد محصولات هر دسته از همین فهرست
          محاسبه شده است.
        </p>
      </div>
      <div aria-hidden="true" className="sf-rule-gold mt-5" />
    </header>
  );
}
