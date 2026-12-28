import { notFound } from 'next/navigation';

/**
 * F-14 — every unmatched `/admin/**` URL throws `notFound()` inside the admin
 * segment so the admin shell and its own 404 UI are kept instead of falling
 * through to the root storefront 404.
 */
export default function AdminNotFoundCatchAll(): never {
  notFound();
}
