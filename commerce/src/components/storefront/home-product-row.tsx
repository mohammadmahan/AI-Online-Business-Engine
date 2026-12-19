import Link from 'next/link';

import type { StorefrontProductCard } from '@/contracts/storefront';
import { formatCountFa, formatToman } from '@/lib/format';

import { ProductCardActions } from './product-card-actions';

/**
 * eShop One featured product card for the homepage.
 *
 * A borderless, frame-free card: one consistent 4:5 image frame on a neutral
 * placeholder, a tiny pill discount badge when the product carries a real
 * discount price, and clean type beneath — muted category, medium-weight title,
 * accent current price beside the light struck-through original price. Wishlist
 * and quick-view actions float over the image and fade in on hover or focus.
 *
 * It shows only what the public read model carries: a stock LEVEL (never a
 * quantity), the sizes the published variants actually have, and the resolved
 * price.
 */
export function HomeProductCard({ card }: { card: StorefrontProductCard }) {
  const available = card.availability === 'IN';
  const discountPercent =
    card.hasDiscount && card.basePrice > 0
      ? Math.round(((card.basePrice - card.effectivePrice) / card.basePrice) * 100)
      : 0;

  return (
    <article className="sf-piece group h-full">
      <div className="relative overflow-hidden rounded-sf bg-sf-muted">
        <Link
          href={`/products/${card.slug}`}
          tabIndex={-1}
          aria-hidden="true"
          className="block overflow-hidden"
        >
          {card.primaryImageUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element -- the media host is an open owner decision (D-172 G-5); next/image would need a remotePatterns entry for a host that does not exist yet. */
            <img
              src={card.primaryImageUrl}
              alt=""
              width={600}
              height={750}
              loading="lazy"
              className="aspect-[4/5] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] group-focus-within:scale-[1.03] motion-reduce:transform-none"
            />
          ) : (
            <span className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 bg-sf-muted text-[0.75rem] text-sf-ink-muted">
              <span
                aria-hidden="true"
                className="font-display text-5xl leading-none text-sf-ink/10"
              >
                {card.title.slice(0, 1)}
              </span>
              بدون تصویر
            </span>
          )}
        </Link>

        {discountPercent > 0 ? (
          <span className="sf-sale-badge absolute top-3 start-3 z-10">
            {formatCountFa(discountPercent)}٪ تخفیف
          </span>
        ) : null}

        {!available ? (
          <span className="absolute top-3 end-3 z-10 rounded-sf-pill bg-sf-inverse/85 px-2 py-0.5 text-[0.625rem] font-semibold text-sf-ink-inverse">
            ناموجود
          </span>
        ) : null}

        <ProductCardActions card={card} />
      </div>

      <div className="flex flex-1 flex-col gap-1 pt-3">
        <p className="sf-eyebrow text-[0.6875rem] text-sf-ink-muted">{card.categoryName}</p>

        <h3 className="break-words text-sm font-semibold leading-6 text-sf-ink sm:text-base">
          <Link
            href={`/products/${card.slug}`}
            className="sf-link -my-2 inline-flex min-h-11 items-center py-2"
          >
            {card.title}
          </Link>
        </h3>

        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-sm font-semibold leading-tight text-sf-accent sm:text-base">
            {formatToman(card.effectivePrice)}
          </span>
          {card.hasDiscount ? (
            <s className="text-xs text-sf-ink-muted decoration-sf-edge-strong">
              {formatToman(card.basePrice)}
            </s>
          ) : null}
        </p>
      </div>
    </article>
  );
}
