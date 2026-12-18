import Link from 'next/link';

import type { StorefrontProductCard } from '@/contracts/storefront';
import { formatToman } from '@/lib/format';
import { STOCK_LEVEL_LABELS } from '@/lib/storefront-display';
import { cn } from '@/lib/utils';

import { ProductCardActions } from './product-card-actions';

/**
 * D-172 §3.1/§3.2 / D-177 Step 5 — the quiet editorial product card.
 *
 * Shares the homepage card's language: one consistent 3:4 image frame with an
 * explicit 600×800 size, no card frame or shadow, category and discount as a
 * quiet caption line, the title in the Persian display face, and price, stock
 * and sizes as plain readable text. Wishlist and quick-view stay available as
 * 48px floating controls over the image; colour dots belong to the product page,
 * not the card.
 *
 * It shows only what the public read model carries: a stock LEVEL (never a
 * quantity), the sizes the published variants actually have, and the resolved
 * price — nothing about cost, drafts or inventory counts.
 *
 * `article > h3` remains the structure the storefront E2E script asserts, and
 * the card keeps exactly one primary link to the product.
 */
export function ProductCard({ card }: { card: StorefrontProductCard }) {
  const available = card.availability === 'IN';

  return (
    <article className="sf-piece group flex h-full flex-col">
      <div className="sf-piece-media">
        <Link
          href={`/products/${card.slug}`}
          className="block overflow-hidden"
          tabIndex={-1}
          aria-hidden="true"
        >
          {card.primaryImageUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element -- the media host is an open owner decision (D-172 G-5); next/image would need a remotePatterns entry for a host that does not exist yet. */
            <img
              src={card.primaryImageUrl}
              alt=""
              width={600}
              height={800}
              loading="lazy"
              className="aspect-[3/4] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] group-focus-within:scale-[1.03] motion-reduce:transform-none"
            />
          ) : (
            <span className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 bg-sf-muted text-[0.75rem] text-sf-ink-muted">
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

        <ProductCardActions card={card} />
      </div>

      <div className="flex flex-1 flex-col gap-1 pt-3.5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.75rem] text-sf-ink-muted">
          <span>{card.categoryName}</span>
          {card.hasDiscount ? (
            <span className="font-semibold text-sf-accent">تخفیف</span>
          ) : null}
        </p>

        <h3 className="break-words font-display text-[1.0625rem] font-semibold leading-[1.6] text-sf-ink sm:text-lg">
          <Link
            href={`/products/${card.slug}`}
            className="sf-link -my-2 inline-flex min-h-11 items-center py-2"
          >
            {card.title}
          </Link>
        </h3>

        <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-display text-base font-bold leading-tight text-sf-ink sm:text-[1.0625rem]">
            {formatToman(card.effectivePrice)}
          </span>
          {card.hasDiscount ? (
            <s className="text-[0.75rem] text-sf-ink-muted decoration-sf-edge-strong">
              {formatToman(card.basePrice)}
            </s>
          ) : null}
        </p>

        <div className="mt-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-2 text-[0.75rem] text-sf-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn(
                'size-1.5 rounded-full',
                available ? 'bg-sf-accent' : 'bg-sf-edge-strong',
              )}
            />
            {STOCK_LEVEL_LABELS[card.availability]}
          </span>
          {card.sizes.length > 0 ? (
            <span className="break-words">
              سایز: <span className="sf-code">{card.sizes.join(' · ')}</span>
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
