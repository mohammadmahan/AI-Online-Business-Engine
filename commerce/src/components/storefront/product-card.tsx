import Link from 'next/link';

import type { StorefrontProductCard } from '@/contracts/storefront';
import { formatCountFa, formatToman } from '@/lib/format';
import { STOCK_LEVEL_LABELS } from '@/lib/storefront-display';
import { cn } from '@/lib/utils';

import { ProductCardActions } from './product-card-actions';

/**
 * D-172 §3.1/§3.2 / D-177 Step 5 — the editorial product card.
 *
 * Presentational and free of state, so a page can render it on the server. It
 * shows only what the public read model carries: a stock LEVEL (never a
 * quantity), the sizes and colours the published variants actually have, and
 * the resolved price — nothing about cost, drafts or inventory counts.
 *
 * Luxury treatment: a 3:4 crop inside a hairline frame, a slow image zoom on
 * hover, floating wishlist and quick-view controls, colour dots and a caption
 * set in the display face. Availability is a Persian status badge with a tone
 * dot; no raw inventory code reaches the customer. The colour strip stays
 * visible on touch devices where hover does not exist.
 *
 * `article > h3` remains the structure the storefront E2E script asserts, and
 * the card keeps exactly one primary link to the product.
 */
export function ProductCard({ card }: { card: StorefrontProductCard }) {
  const available = card.availability === 'IN';

  return (
    <article className="sf-piece group">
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
              className="aspect-[3/4] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 group-focus-within:scale-105 motion-reduce:transform-none"
            />
          ) : (
            <span className="relative flex aspect-[3/4] w-full flex-col items-center justify-center gap-3 overflow-hidden bg-sf-muted">
              <span
                aria-hidden="true"
                className="font-display text-[4.5rem] leading-none text-sf-ink/10"
              >
                {card.title.slice(0, 1)}
              </span>
              <span className="text-[0.6875rem] text-sf-ink-muted">بدون تصویر</span>
            </span>
          )}
        </Link>

        {card.hasDiscount ? (
          <span
            aria-hidden="true"
            className="absolute top-3 start-3 inline-flex items-center gap-1.5 rounded-sf-pill border border-sf-accent-light/50 bg-sf-inverse/90 px-2.5 py-1 text-[0.625rem] font-semibold text-sf-accent-light shadow-sf-soft backdrop-blur-md"
          >
            <span className="size-1 rounded-full bg-sf-accent-light" />
            تخفیف
          </span>
        ) : null}

        <ProductCardActions card={card} />

        {card.colors.length > 0 ? (
          <span className="sf-color-strip pointer-events-none absolute inset-x-3 bottom-3 flex items-center gap-1.5 rounded-sf-pill border border-sf-edge bg-sf-surface/90 px-2.5 py-1.5 opacity-0 shadow-sf-soft backdrop-blur-md transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100">
            {card.colors.slice(0, 5).map((color) => (
              <span
                key={color.hex + color.name}
                className="size-2.5 rounded-full ring-1 ring-sf-ink/20"
                style={{ backgroundColor: color.hex }}
              />
            ))}
            <span className="ms-auto text-[0.625rem] text-sf-ink-muted">
              {formatCountFa(card.colors.length)} رنگ
            </span>
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-2 px-4 pb-4 pt-4">
        <p className="self-start inline-flex items-center gap-1.5 rounded-sf-pill border border-sf-accent/25 bg-sf-accent/10 px-2.5 py-0.5 text-[0.6875rem] font-medium text-sf-accent">
          <span aria-hidden="true" className="size-1 rounded-full bg-sf-accent" />
          {card.categoryName}
        </p>
        <h3 className="break-words font-display text-lg font-bold leading-snug text-sf-ink sm:text-xl">
          <Link href={`/products/${card.slug}`} className="sf-link -my-3 inline-block py-3">
            {card.title}
          </Link>
        </h3>

        <p className="mt-0.5 flex flex-wrap items-baseline gap-2">
          <span className="font-display text-base font-bold leading-none text-sf-ink sm:text-xl">
            {formatToman(card.effectivePrice)}
          </span>
          {card.hasDiscount ? (
            <s className="text-[0.75rem] text-sf-ink-muted decoration-sf-edge-strong">
              {formatToman(card.basePrice)}
            </s>
          ) : null}
        </p>

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-sf-edge/70 pt-3 text-[0.75rem] text-sf-ink-muted">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-sf-pill border px-2.5 py-0.5 text-[0.6875rem] font-medium',
              available
                ? 'border-sf-accent/40 bg-sf-accent/10 text-sf-ink'
                : 'border-sf-edge-strong/70 bg-sf-surface text-sf-ink-muted',
            )}
          >
            <span
              aria-hidden="true"
              className={cn('size-1.5 rounded-full', available ? 'bg-sf-accent' : 'bg-sf-edge-strong')}
            />
            {STOCK_LEVEL_LABELS[card.availability]}
          </span>
          {card.sizes.map((size) => (
            <span
              key={size}
              className="sf-code inline-flex min-h-5 items-center rounded-sf border border-sf-edge bg-sf-canvas px-1.5 text-[0.6875rem] text-sf-ink-muted"
            >
              {size}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}
