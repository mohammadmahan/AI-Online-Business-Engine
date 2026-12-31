'use client';

import { Plus } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * D-205 Phase 2 — the mobile floating «+ محصول جدید» button.
 *
 * Shown above the bottom navigation on the seller pages where "add a product"
 * makes sense; hidden on the login screen, on the create form itself and on a
 * product's edit page (the button would point at the page it is already on).
 * At least 48px tall and kept clear of the phone's bottom safe area.
 *
 * F-16 — the fixed action lives in its own labelled landmark so it is never an
 * orphan in the accessibility tree (axe `region`).
 */
export function SellerNewProductFab() {
  const pathname = usePathname();
  // F-11 — shown only on the product list (the list page owns "add a product").
  // Other seller pages keep their primary CTAs unobstructed; F-10 hides it on
  // desktop, where the list header carries the same action.
  if (pathname !== '/seller/products') {
    return null;
  }
  return (
    <aside
      aria-label="اقدام سریع"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] start-4 z-30 lg:hidden"
    >
      <Link
        href={'/seller/products/new' as Route}
        data-seller-new-product-fab
        className="seller-target inline-flex min-h-12 items-center gap-2 rounded-cp-sm border border-primary bg-primary px-4 text-cp-label font-semibold text-on-primary shadow-elevation-3"
      >
        <Plus aria-hidden="true" size={18} strokeWidth={2} />
        <span>محصول جدید</span>
      </Link>
    </aside>
  );
}
