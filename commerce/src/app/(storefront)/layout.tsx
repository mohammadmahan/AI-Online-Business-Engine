import type { ReactNode } from 'react';

import { CartDrawer } from '@/components/storefront/cart-drawer';
import { CartProvider } from '@/components/storefront/cart-provider';
import { StorefrontFooter } from '@/components/storefront/storefront-footer';
import { StorefrontHeader } from '@/components/storefront/storefront-header';
import { populatedCategories } from '@/lib/storefront-home';
import { getRepository } from '@/server/db-context';
import { listStorefrontCategories } from '@/server/services/storefront';

/**
 * D-172 §3 — the customer storefront's chrome.
 *
 * The cart provider wraps the header, the pages and the drawer, so the badge, the
 * add-to-cart buttons and the checkout form all read ONE basket. The root layout
 * (D-172 Phase 3) no longer carries the admin navigation, so this shell is the
 * whole public surface.
 *
 * `data-surface="storefront"` marks the editorial visual system (see the `--sf-*`
 * block in `globals.css`): the merchant panel keeps the D-171 §3 measured tokens
 * untouched, and no storefront utility leaks into an admin page.
 */

export const dynamic = 'force-dynamic';

export default async function StorefrontLayout({ children }: { children: ReactNode }) {
  const repository = getRepository();
  let footerCategories: Array<{ name: string }> = [];
  if (repository !== null) {
    try {
      const categories = await listStorefrontCategories(repository);
      footerCategories = populatedCategories(categories).map((category) => ({
        name: category.name,
      }));
    } catch {
      footerCategories = [];
    }
  }

  return (
    <CartProvider>
      <div
        data-surface="storefront"
        className="flex min-h-dvh flex-col bg-sf-canvas text-sf-ink"
      >
        <StorefrontHeader />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-8 sm:py-12"
        >
          {children}
        </main>
        <StorefrontFooter categories={footerCategories} />
        <CartDrawer />
      </div>
    </CartProvider>
  );
}
