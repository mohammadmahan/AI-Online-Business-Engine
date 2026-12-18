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
 * Step 4 audit — one cart line, shared by the slide-over drawer and `/cart`.
 *
 * Both surfaces must show the same facts with the same controls: a 4:5 image
 * crop matching the editorial cards, the product title link, colour and size,
 * the display-only unit and line prices, a 48px stepper, and an explicit
 * remove button. Accessible names are identical in both layouts so a keyboard
 * or screen-reader user hears which line each control changes.
 *
 * `layout="drawer"` is the compact receipt row; `layout="page"` gives the same
 * row more breathing room on the full cart page. Quantity rules stay in
 * `@/lib/cart-rules`; this component only renders and calls the store.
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
          : 'border-b border-dashed border-sf-edge-strong/70 py-4 first:pt-0 last:border-b-0',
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
              isPage ? 'w-20 sm:w-28' : 'w-16 sm:w-20',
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
              isPage ? 'w-20 sm:w-28' : 'w-16 sm:w-20',
            )}
          >
            بدون تصویر
          </span>
        )}

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <Link
              href={`/products/${line.productSlug}`}
              onClick={onNavigate}
              className="inline-flex min-h-12 min-w-0 items-center break-words font-display text-base font-semibold leading-snug text-sf-ink underline-offset-4 hover:underline"
            >
              {line.productTitle}
            </Link>
            <p
              className={cn(
                'shrink-0 whitespace-nowrap pt-3 font-semibold text-sf-ink',
                isPage ? 'text-sf-caption' : 'text-[0.8125rem] font-medium',
              )}
            >
              {formatToman(line.unitPrice * line.quantity)}
            </p>
          </div>

          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sf-caption text-sf-ink-muted">
            <span
              aria-hidden="true"
              className="inline-block size-3 shrink-0 rounded-full border border-sf-edge-strong"
              style={{ backgroundColor: line.colorHex }}
            />
            <span>
              اندازه <span className="sf-code text-sf-ink">{line.size}</span> · رنگ {line.colorName}
            </span>
          </p>

          <p className="text-[0.75rem] text-sf-ink-muted">
            <span className="sf-code">{formatCountFa(line.quantity)}</span> ×{' '}
            <span className="sf-code">{formatToman(line.unitPrice)}</span>
          </p>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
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
                   impossible, and deleting the line stays on the labelled «حذف»
                   button instead of behind a decrement that silently removes it. */
                disabled={!canDecrementLine(line.quantity)}
                onClick={() => setQuantity(line.variantId, line.quantity - 1)}
              >
                <Minus aria-hidden="true" size={16} />
              </button>
            </div>

            <button
              type="button"
              className="inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-sf px-2 text-[0.75rem] text-sf-ink-muted underline-offset-4 transition-colors hover:text-sf-ink hover:underline"
              aria-label={`حذف ${line.productTitle} از سبد خرید`}
              onClick={() => remove(line.variantId)}
            >
              <Trash2 aria-hidden="true" size={14} />
              حذف
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}
