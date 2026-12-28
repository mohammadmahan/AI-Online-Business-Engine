'use client';

import { Eye, Heart } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import type { StorefrontProductCard } from '@/contracts/storefront';
import { formatToman } from '@/lib/format';
import { toggleWishlist, useWishlist } from '@/lib/wishlist-store';
import { cn } from '@/lib/utils';
import { Modal } from '@/components/ui/dialog';
import { useOpenerFocusReturn } from '@/components/ui/use-opener-focus';

import { sfButton } from './storefront-primitives';

/**
 * D-177 Step 5 — the floating controls on a product card.
 *
 * Wishlist and quick view are client-only because they hold state; the card
 * around them stays a server component. Nothing here touches the cart, the
 * catalog filters or any API: quick view shows the SAME fields the card already
 * received, and the wishlist stores product ids in `localStorage`
 * (`@/lib/wishlist-store`).
 *
 * Both controls are real buttons with a 48px target and a name that includes the
 * product, so a screen reader hears which piece a heart or an eye belongs to.
 * The quick-view dialog has no Radix Trigger, so it uses the shared opener focus
 * hook to return focus to its eye button after Escape/close (F-08).
 */
export function ProductCardActions({ card }: { card: StorefrontProductCard }) {
  const savedIds = useWishlist();
  const saved = savedIds.includes(card.id);
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const quickViewFocus = useOpenerFocusReturn();

  return (
    <>
      <div className="sf-piece-actions">
        <button
          type="button"
          className="sf-piece-action"
          aria-pressed={saved}
          aria-label={saved ? `حذف ${card.title} از علاقه‌مندی‌ها` : `افزودن ${card.title} به علاقه‌مندی‌ها`}
          onClick={() => toggleWishlist(card.id)}
        >
          <Heart aria-hidden="true" size={16} fill={saved ? 'currentColor' : 'none'} />
        </button>
        <button
          type="button"
          className="sf-piece-action"
          aria-label={`نمای سریع ${card.title}`}
          aria-haspopup="dialog"
          onClick={() => setQuickViewOpen(true)}
        >
          <Eye aria-hidden="true" size={16} />
        </button>
      </div>

      <Modal
        open={quickViewOpen}
        onOpenChange={setQuickViewOpen}
        title={card.title}
        description={card.categoryName}
        surface="storefront"
        onOpenAutoFocus={quickViewFocus.onOpenAutoFocus}
        onCloseAutoFocus={quickViewFocus.onCloseAutoFocus}
      >
        <div className="flex flex-col gap-5">
          <div className="flex justify-center overflow-hidden border border-sf-edge bg-sf-muted">
            {card.primaryImageUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element -- the media host is an open owner decision (D-172 G-5). */
              <img
                src={card.primaryImageUrl}
                alt={card.title}
                width={600}
                height={800}
                className="aspect-[3/4] max-h-[40vh] w-auto object-cover"
              />
            ) : (
              <p className="flex aspect-[3/4] max-h-[40vh] w-full items-center justify-center text-sf-caption text-sf-ink-muted">
                بدون تصویر
              </p>
            )}
          </div>

          <p className="flex flex-wrap items-baseline gap-2">
            <span className="font-display text-2xl font-semibold text-sf-ink">
              {formatToman(card.effectivePrice)}
            </span>
            {card.hasDiscount ? (
              <s className="text-sf-caption text-sf-ink-muted">{formatToman(card.basePrice)}</s>
            ) : null}
          </p>

          {card.sizes.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {card.sizes.map((size) => (
                <span
                  key={size}
                  className="sf-code inline-flex min-w-9 items-center justify-center border border-sf-edge-strong px-2 py-1 text-[0.75rem] text-sf-ink"
                >
                  {size}
                </span>
              ))}
            </div>
          ) : null}

          <p className={cn('text-sf-caption', card.availability === 'IN' ? 'text-sf-ink' : 'text-sf-ink-muted')}>
            {card.availability === 'IN' ? 'موجود در انبار' : 'در حال حاضر ناموجود'}
          </p>

          <Link
            className={cn(sfButton.primary, 'w-full')}
            href={`/products/${card.slug}`}
            onClick={() => setQuickViewOpen(false)}
          >
            دیدن جزئیات و انتخاب اندازه
          </Link>
        </div>
      </Modal>
    </>
  );
}
