'use client';

import { useState } from 'react';

import type { StorefrontProductCard } from '@/contracts/storefront';
import { cn } from '@/lib/utils';

import { HomeProductCard } from './home-product-row';

export interface FeaturedTab {
  id: string;
  label: string;
  cards: StorefrontProductCard[];
}

/**
 * eShop One tabbed featured products.
 *
 * Tabs switch between the collections the homepage already derives from real
 * data (curated, new arrivals, discounted, best sellers). A tab with no cards
 * is hidden rather than shown empty. The active tab is a minimal underline on a
 * single hairline rule — no filled pill and no heavy container border — and the
 * product grid is the shared 4:5 homepage card.
 */
export function HomeFeaturedTabs({ tabs }: { tabs: FeaturedTab[] }) {
  const visible = tabs.filter((tab) => tab.cards.length > 0);
  const [activeId, setActiveId] = useState(visible[0]?.id ?? '');

  if (visible.length === 0) {
    return null;
  }

  const active = visible.find((tab) => tab.id === activeId) ?? visible[0]!;

  return (
    <section aria-labelledby="storefront-featured-title" className="mt-12 sm:mt-16">
      <div>
        <p className="sf-eyebrow font-medium">منتخب فروشگاه</p>
        <h2
          id="storefront-featured-title"
          className="mt-1 font-display text-[clamp(1.5rem,1.15rem+1.2vw,2rem)] font-semibold leading-[1.35] text-sf-ink"
        >
          محصولات ویژه
        </h2>
      </div>

      <div
        role="tablist"
        aria-label="دسته‌بندی محصولات ویژه"
        className="-mx-1 mt-5 flex items-center gap-6 overflow-x-auto border-b border-sf-edge px-1"
      >
        {visible.map((tab) => {
          const selected = tab.id === active.id;
          return (
            <button
              key={tab.id}
              id={`home-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`home-panel-${tab.id}`}
              onClick={() => setActiveId(tab.id)}
              className={cn(
                '-mb-px inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap border-b-2 bg-transparent px-0.5 text-sm font-medium transition-colors duration-200',
                selected
                  ? 'border-sf-ink text-sf-ink'
                  : 'border-transparent text-sf-ink-muted hover:border-sf-edge-strong hover:text-sf-ink',
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        id={`home-panel-${active.id}`}
        role="tabpanel"
        aria-labelledby={`home-tab-${active.id}`}
        className="mt-8"
      >
        <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-5 md:grid-cols-4">
          {active.cards.map((card) => (
            <li key={card.id}>
              <HomeProductCard card={card} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
