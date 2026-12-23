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
 */
export function SellerNewProductFab() {
  const pathname = usePathname();
  if (pathname === '/seller/login') {
    return null;
  }
  if (pathname === '/seller/products/new') {
    return null;
  }
  if (pathname.startsWith('/seller/products/')) {
    return null;
  }
  return (
    <Link
      href={'/seller/products/new' as Route}
      className="seller-target fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] start-4 z-30 inline-flex min-h-12 items-center gap-2 rounded-full border border-primary bg-primary px-4 text-cp-label font-semibold text-on-primary shadow-md"
    >
      <Plus aria-hidden="true" size={18} strokeWidth={2} />
      <span>محصول جدید</span>
    </Link>
  );
}
