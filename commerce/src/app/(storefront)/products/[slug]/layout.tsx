import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { getRepository } from '@/server/db-context';
import { getPublishedProduct } from '@/server/services/storefront';

/**
 * Step 3 audit — the product segment's existence gate.
 *
 * `loading.tsx` streams its skeleton as soon as the route matches. Without a
 * check above that Suspense boundary, an unknown slug would flush the shell
 * with HTTP 200 before `notFound()` ran (a soft 404). The layout renders before
 * the loading boundary, so resolving the slug here keeps the hard 404 while
 * the page below can still use the route-level skeleton. When the database is
 * not configured the page's own fail-closed notice still renders (HTTP 200),
 * matching the rest of the storefront.
 */
export default async function ProductLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const repository = getRepository();
  if (repository !== null) {
    const product = await getPublishedProduct(repository, slug);
    if (product === null) {
      notFound();
    }
  }
  return children;
}
