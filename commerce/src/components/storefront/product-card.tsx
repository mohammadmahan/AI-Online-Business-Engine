import Link from 'next/link';

import type { StorefrontProductCard } from '@/contracts/storefront';
import { formatCountFa, formatToman } from '@/lib/format';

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
 * set in the display face. Availability still carries BOTH a Persian label and
 * its Latin code, so state never depends on colour alone (D-171 §3.5). The
 * discount tag repeats what the price row already says, so it is decorative.
 *
 * `article > h3` remains the structure the storefront E2E script asserts, and
 * the card keeps exactly one primary link to the product.
 */
export function ProductCard({ card }: { card: StorefrontProductCard }) {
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
              loading="lazy"
              className="sf-zoom aspect-[3/4] w-full object-cover"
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
            className="absolute top-3 start-3 border border-sf-ink-inverse/25 bg-sf-inverse/85 px-2 py-1 text-[0.625rem] font-medium tracking-[0.08em] text-sf-ink-inverse backdrop-blur-sm"
          >
            تخفیف
          </span>
        ) : null}

        <ProductCardActions card={card} />

        {card.colors.length > 0 ? (
          <span className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center gap-1.5 rounded-sf-pill border border-sf-edge/60 bg-sf-surface/80 px-2 py-1.5 opacity-0 backdrop-blur-md transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100">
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

      <div className="flex flex-1 flex-col gap-1 px-0.5 pb-1 pt-4">
        <p className="sf-eyebrow">{card.categoryName}</p>
        <h3 className="break-words font-display text-lg font-semibold leading-snug text-sf-ink">
          <Link href={`/products/${card.slug}`} className="sf-link -my-2.5 inline-block py-2.5">
            {card.title}
          </Link>
        </h3>

        <p className="mt-1.5 flex flex-wrap items-baseline gap-2">
          <span className="text-sf-caption font-medium text-sf-ink">
            {formatToman(card.effectivePrice)}
          </span>
          {card.hasDiscount ? (
            <s className="text-[0.75rem] text-sf-ink-muted">{formatToman(card.basePrice)}</s>
          ) : null}
        </p>

        <p className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-3 text-[0.75rem] text-sf-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${
                card.availability === 'IN' ? 'bg-sf-accent' : 'bg-sf-edge-strong'
              }`}
            />
            {card.availability === 'IN' ? 'موجود' : 'ناموجود'}{' '}
            <span className="cp-code">{card.availability}</span>
          </span>
          {card.sizes.length > 0 ? <span aria-hidden="true">·</span> : null}
          {card.sizes.map((size) => (
            <span key={size} className="cp-code">
              {size}
            </span>
          ))}
        </p>
      </div>
    </article>
  );
}
