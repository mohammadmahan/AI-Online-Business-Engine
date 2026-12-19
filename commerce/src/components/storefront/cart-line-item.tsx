'use client';

import { Minus, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';

import type { CartLine } from '@/contracts/storefront';
import { canDecrementLine } from '@/lib/cart-rules';
import { MAX_LINE_QUANTITY } from '@/lib/checkout-rules';
import { formatCountFa, formatToman } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useCart } from './cart-provider';

/**
 * Step 4 audit / eShop One — one cart line, shared by the slide-over drawer and
 * `/cart`.
 *
 * Both surfaces must show the same facts with the same controls: a 4:5 image
 * crop matching the editorial cards, the product title in the Persian face
 * (Vazirmatn), the selected colour and size as quiet pills, a compact 48px
 * minus/plus stepper, the display-only line price, and a subtle icon-only
 * remove action. Accessible names are identical in both layouts so a keyboard
 * or screen-reader user hears which line each control changes.
 *
 * `layout="drawer"` is the compact row inside the drawer; `layout="page"` gives
 * the same row more breathing room on the full cart page. Quantity rules stay
 * in `@/lib/cart-rules`; this component only renders and calls the store.
 */
export function CartLineItem({
  line,
  layout,
  onNavigate,
}: {
  line: CartLine;
  layout: 'drawer' | 'page';
  onNavigate?: () => void;
}) {
  const { setQuantity, remove } = useCart();
  const isPage = layout === 'page';

  return (
    <li
      data-cart-line
      className={cn(
        isPage
          ? 'border-b border-sf-edge py-6 last:border-b-0'
          : 'border-b border-sf-edge py-4 first:pt-0 last:border-b-0',
      )}
    >
      <div className={cn('flex gap-3', isPage && 'items-start gap-4 sm:gap-5')}>
        {line.imageUrl ? (
          <Link
            href={`/products/${line.productSlug}`}
            tabIndex={-1}
            aria-hidden="true"
            onClick={onNavigate}
            className={cn(
              'block shrink-0 self-start overflow-hidden rounded-sf bg-sf-muted',
              isPage ? 'w-24 sm:w-32' : 'w-20 sm:w-24',
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- the media host is an open owner decision (D-172 G-5); same call as the admin uploader. */}
            <img
              src={line.imageUrl}
              alt=""
              width={320}
              height={400}
              loading="lazy"
              decoding="async"
              className="aspect-[4/5] w-full object-cover"
            />
          </Link>
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'flex aspect-[4/5] shrink-0 self-start items-center justify-center rounded-sf bg-sf-muted px-1 text-center text-[0.625rem] leading-tight text-sf-ink-muted',
              isPage ? 'w-24 sm:w-32' : 'w-20 sm:w-24',
            )}
          >
            بدون تصویر
          </span>
        )}

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/products/${line.productSlug}`}
              onClick={onNavigate}
              className={cn(
                'inline-flex min-h-11 min-w-0 items-center break-words font-display font-semibold leading-snug text-sf-ink underline-offset-4 hover:underline',
                isPage ? 'text-base sm:text-lg' : 'text-sm sm:text-base',
              )}
            >
              {line.productTitle}
            </Link>
            <button
              type="button"
              className="-me-2 inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-sf-pill text-sf-ink-muted transition-colors duration-200 hover:bg-sf-muted hover:text-sf-ink"
              aria-label={`حذف ${line.productTitle} از سبد خرید`}
              onClick={() => remove(line.variantId)}
            >
              <Trash2 aria-hidden="true" size={15} strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-sf-pill border border-sf-edge bg-sf-surface px-2.5 py-1 text-[0.6875rem] text-sf-ink-muted">
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-sf-pill border border-sf-edge-strong"
                style={{ backgroundColor: line.colorHex }}
              />
              رنگ: <span className="text-sf-ink">{line.colorName}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-sf-pill border border-sf-edge bg-sf-surface px-2.5 py-1 text-[0.6875rem] text-sf-ink-muted">
              اندازه: <span className="sf-code text-sf-ink">{line.size}</span>
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {/* In RTL the first control sits on the RIGHT, so the plus leads
                and the minus follows — «بیشتر» before «کمتر». */}
            <div className="sf-stepper">
              <button
                type="button"
                className="sf-stepper-button"
                aria-label={`افزودن یک عدد به ${line.productTitle}`}
                disabled={line.quantity >= MAX_LINE_QUANTITY}
                onClick={() => setQuantity(line.variantId, line.quantity + 1)}
              >
                <Plus aria-hidden="true" size={16} />
              </button>
              <span
                className="min-w-8 text-center text-sf-caption font-semibold tabular-nums text-sf-ink"
                aria-live="polite"
              >
                {formatCountFa(line.quantity)}
              </span>
              <button
                type="button"
                className="sf-stepper-button"
                aria-label={`کاهش تعداد ${line.productTitle}`}
                /* At one piece the control is honest: lowering the quantity is
                   impossible, and deleting the line stays on the explicitly
                   labelled remove button instead of behind a decrement that
                   silently removes it. */
                disabled={!canDecrementLine(line.quantity)}
                onClick={() => setQuantity(line.variantId, line.quantity - 1)}
              >
                <Minus aria-hidden="true" size={16} />
              </button>
            </div>

            <p
              className={cn(
                'shrink-0 whitespace-nowrap font-display font-bold text-sf-ink',
                isPage ? 'text-base sm:text-lg' : 'text-sm sm:text-base',
              )}
            >
              {formatToman(line.unitPrice * line.quantity)}
            </p>
          </div>
        </div>
      </div>
    </li>
  );
}
