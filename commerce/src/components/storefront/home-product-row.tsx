import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

import type { StorefrontProductCard } from '@/contracts/storefront';
import { formatToman } from '@/lib/format';
import { STOCK_LEVEL_LABELS } from '@/lib/storefront-display';
import { cn } from '@/lib/utils';

/**
 * Homepage prototype — the quiet product row.
 *
 * Scoped to the homepage: the catalog and PDP keep the shared 3:4 editorial
 * card. Every image here uses one consistent 3:4 frame with explicit
 * width/height, names are set in the Persian display face, and the price,
 * discount, stock level and sizes stay visible.
 */
export function HomeProductCard({ card }: { card: StorefrontProductCard }) {
  const available = card.availability === 'IN';

  return (
    <article className="group flex h-full flex-col">
      <Link
        href={`/products/${card.slug}`}
        tabIndex={-1}
        aria-hidden="true"
        className="block overflow-hidden rounded-sf bg-sf-muted"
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

      <div className="flex flex-1 flex-col gap-1 pt-3.5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.75rem] text-sf-ink-muted">
          <span>{card.categoryName}</span>
          {card.hasDiscount ? (
            <span className="sf-home-accent-ink font-semibold">تخفیف</span>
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

export function HomeProductRow({
  id,
  title,
  description,
  cards,
  layout = 'rail',
  action,
}: {
  id: string;
  title: string;
  description?: string;
  cards: StorefrontProductCard[];
  layout?: 'grid' | 'rail';
  action?: string;
}) {
  if (cards.length === 0) {
    return null;
  }

  const grid = layout === 'grid';

  return (
    <section aria-labelledby={id} className="mt-16 sm:mt-20">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2
            id={id}
            className="font-display text-[clamp(1.5rem,1.15rem+1.2vw,2.15rem)] font-semibold leading-[1.35] text-sf-ink"
          >
            {title}
          </h2>
          {description ? (
            <p className="mt-2 max-w-lg text-sf-caption leading-relaxed text-sf-ink-muted">
              {description}
            </p>
          ) : null}
        </div>
        {action ? (
          <Link
            className="sf-link inline-flex min-h-12 items-center gap-1.5 text-sf-caption"
            href="/catalog"
          >
            {action}
            <ArrowUpRight aria-hidden="true" size={14} />
          </Link>
        ) : null}
      </div>
      <div aria-hidden="true" className="sf-home-rule mt-6" />

      {grid ? (
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-4">
          {cards.map((card) => (
            <li key={card.id}>
              <HomeProductCard card={card} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="sf-stagger mt-8 grid snap-x snap-mandatory grid-flow-col auto-cols-[10.5rem] gap-4 overflow-x-auto pb-3 sm:auto-cols-[14.5rem] sm:gap-6">
          {cards.map((card) => (
            <li key={card.id} className="snap-start">
              <HomeProductCard card={card} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
