import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { SellerBottomNav, SellerDesktopNav } from '@/components/seller/seller-bottom-nav';
import { SellerNewProductFab } from '@/components/seller/seller-new-product-fab';

/**
 * D-205 Phase 0 — the seller panel's OWN route group and layout.
 *
 * `(seller)` is a route group, so it adds no URL segment: the pages inside it
 * are `/seller/**`. It is separate from `src/app/admin/layout.tsx` in code and
 * in UI — its own chrome, mobile first (a single ~360px column, no sidebar),
 * with a bottom-safe main area (`env(safe-area-inset-bottom)` and a generous
 * floor) and no admin link, admin name or admin branding anywhere.
 *
 * The root layout still owns `<html>`, the RTL direction and the font; this
 * layout owns only what is true for every seller page. `robots: noindex` lives
 * here because a seller back office must never be indexed.
 */

export const metadata: Metadata = {
  title: {
    default: 'پنل فروشنده',
    template: '%s · پنل فروشنده',
  },
  robots: { index: false, follow: false },
};

export default function SellerLayout({ children }: { children: ReactNode }) {
  return (
    <div data-surface="seller" className="flex min-h-dvh flex-col bg-canvas text-ink">
      <header className="border-b border-edge bg-surface">
        <div className="mx-auto flex w-full max-w-md flex-wrap items-center justify-between gap-3 px-4 py-3 lg:max-w-[var(--shell-max)] lg:px-8">
          <span className="text-cp-label font-semibold text-ink">پنل فروشنده</span>
          <SellerDesktopNav />
          <span className="text-cp-caption text-ink-muted">فروشگاه پوشاک</span>
        </div>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-md flex-1 px-4 pb-[calc(8.5rem+env(safe-area-inset-bottom))] pt-5 lg:max-w-[var(--shell-max)] lg:px-8 lg:pb-10 lg:pt-8"
      >
        {children}
      </main>
      <SellerNewProductFab />
      <SellerBottomNav />
    </div>
  );
}
