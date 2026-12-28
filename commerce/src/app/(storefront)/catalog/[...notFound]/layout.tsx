import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * F-14 — throwing before the loading boundary keeps a real HTTP 404 instead of
 * a streamed 200 while still rendering the area's own not-found inside its
 * shell.
 */
export default function NotFoundCatchAllLayout({ children }: { children: ReactNode }): ReactNode {
  notFound();
  return children;
}
