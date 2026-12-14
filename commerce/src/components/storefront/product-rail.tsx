import type { StorefrontProductCard } from '@/contracts/storefront';

import { ProductCard } from './product-card';
import { SectionTitle } from './storefront-primitives';

/**
 * D-172 §3.1 / D-177 Step 5 — a carousel rail (New Arrivals / Best Sellers).
 *
 * A horizontally scrollable list rather than a JavaScript carousel: native
 * scroll-snap works with a trackpad, a touch swipe, a keyboard and a screen
 * reader, and it degrades to a plain row when scrolling is unavailable. A rail
 * with nothing in it renders NOTHING — an empty "پرفروش‌ها" heading would be a
 * claim about the shop that is not true yet.
 *
 * Editorial: the heading sits above a bronze hairline, the track is bled to the
 * page gutter so the first and last card align with the text column, and the
 * cards enter in a short stagger (positional, so the markup stays clean).
 */
export function ProductRail({
  id,
  title,
  description,
  cards,
}: {
  id: string;
  title: string;
  description?: string;
  cards: StorefrontProductCard[];
}) {
  if (cards.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={id} className="mt-20 sm:mt-24">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <SectionTitle id={id}>{title}</SectionTitle>
        {description ? (
          <p className="max-w-sm text-sf-caption leading-relaxed text-sf-ink-muted">{description}</p>
        ) : null}
      </div>
      <div aria-hidden="true" className="sf-rule-gold mt-4" />
      {/* Fixed track width: with `1fr`, a rail holding a single card stretched
          that card across the whole page (measured on Best Sellers). */}
      <ul className="sf-stagger mt-7 grid snap-x snap-mandatory grid-flow-col auto-cols-[13rem] gap-6 overflow-x-auto pb-3 sm:auto-cols-[17rem]">
        {cards.map((card) => (
          <li key={card.id} className="snap-start">
            <ProductCard card={card} />
          </li>
        ))}
      </ul>
    </section>
  );
}
