import { notFound } from 'next/navigation';

/**
 * F-14 — every unmatched `/seller/**` URL throws `notFound()` inside the seller
 * segment so the seller shell and its own 404 UI are kept.
 */
export default function SellerNotFoundCatchAll(): never {
  notFound();
}
