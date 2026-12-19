'use client';

import { Heart, Minus, Plus, Ruler, Share2, ShoppingBag } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { StorefrontProductDetail } from '@/contracts/storefront';
import { MAX_DISTINCT_LINES } from '@/lib/checkout-rules';
import { formatCountFa, formatToman } from '@/lib/format';
import {
  SIZE_CHART,
  SIZE_CHART_COLUMNS,
  SIZE_CHART_NOTE,
  SIZE_CHART_UNKNOWN_NOTE,
  sizeChartRow,
} from '@/lib/size-chart';
import { normalizeFrames } from '@/lib/spin-frames';
import { STOCK_LEVEL_LABELS } from '@/lib/storefront-display';
import {
  canAddVariant,
  colorOptions,
  defaultColor,
  findVariant,
  selectionCap,
  selectionGallery,
  selectionLevel,
  selectionPrice,
  sizeOptions,
  toCartLine,
} from '@/lib/variant-selection';
import { toggleWishlist, useWishlist } from '@/lib/wishlist-store';
import { Modal } from '@/components/ui/dialog';
import { sfButton, sfChip } from '@/components/storefront/storefront-primitives';
import { cn } from '@/lib/utils';

import { useCart } from './cart-provider';
import { Product360Viewer } from './product-360-viewer';
import { ProductGallery } from './product-gallery';

/**
 * D-172 §3.3 — the interactive body of the product page.
 *
 * One client component owns the selection (colour → size → quantity) because the
 * gallery and the buy box must agree: the colour drives which photos the gallery
 * shows, which sizes are selectable, and which stock level is announced.
 *
 * Everything displayed is a LEVEL, never a quantity: `StorefrontVariantView`
 * carries `IN` / `LOW` / `OUT` from the server, so the page can say «موجودی محدود»
 * without publishing how many pieces the boutique holds (D-172 §3).
 *
 * The size buttons use the product's full published size list and DISABLE the
 * ones the chosen colour does not have, rather than hiding them: a customer who
 * came for size L learns that this colour has no L instead of wondering where the
 * button went (the roadmap's "automatic disabled state").
 *
 * The selection RULES live in `@/lib/variant-selection` so the matrix, the cap,
 * the badge's claim and the cart line can be driven by a hermetic funnel test
 * (`src/__tests__/funnel.test.ts`). This component keeps only state and markup.
 *
 * The quantity cap follows the level: a «موجودی محدود» line can only be taken up
 * to the boutique's low-stock threshold. That reduces — never guarantees — an
 * oversell; the write path re-reads the real quantity inside its transaction.
 *
 * eShop One layout: two columns from 1024px (media stage beside the buy box),
 * circular colour swatches with a ring, pill size buttons, an inline size-guide
 * link with a ruler icon, a minus/plus quantity stepper paired with the dark CTA,
 * quiet wishlist and share actions, and the phone sticky buy bar that appears
 * when the inline CTA scrolls out of view. The size-chart modal is the ONLY
 * modal on this page switched to the storefront chrome; it restores focus to its
 * trigger on close.
 */
export function ProductExperience({ product }: { product: StorefrontProductDetail }) {
  const { add, openCart } = useCart();
  const savedIds = useWishlist();
  const saved = savedIds.includes(product.id);

  const colors = useMemo(() => colorOptions(product.variants), [product.variants]);
  const [selectedColor, setSelectedColor] = useState<string | null>(() =>
    defaultColor(product.variants),
  );
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  /** D-177 Step 2 — the stage shows either the photo gallery or the 360° turn. */
  const [imageView, setImageView] = useState<'gallery' | 'spin'>('gallery');
  /** Only real product-specific frames enable the 360° tab. */
  const spinFrames = useMemo(() => normalizeFrames(product.spinFrames), [product.spinFrames]);
  const hasSpin = spinFrames.length > 1;
  const activeView = hasSpin ? imageView : 'gallery';
  const sizeGuideRef = useRef<HTMLButtonElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  /** Phone-only purchase bar: shown when the inline CTA scrolls out of view. */
  const [showStickyBar, setShowStickyBar] = useState(false);

  const sizes = useMemo(
    () => sizeOptions(product.sizes, product.variants, selectedColor),
    [product.sizes, product.variants, selectedColor],
  );
  const selectedVariant = findVariant(product.variants, selectedColor, selectedSize);
  const gallery = selectionGallery(product, selectedColor);

  // The level answers about the chosen variant when there is one, and about the
  // colour as a whole before a size is picked — never a claim the data cannot
  // support.
  const level = selectionLevel(product.variants, selectedColor, selectedSize);
  const cap = selectionCap(level);
  const canAdd = canAddVariant(selectedVariant);
  const price = selectionPrice(product, selectedVariant);
  const chartRow = selectedSize === null ? null : sizeChartRow(selectedSize);
  const shownQuantity = Math.min(quantity, Math.max(cap, 1));

  useEffect(() => {
    const button = addButtonRef.current;
    if (button === null) {
      return undefined;
    }
    // The bar exists only below the desktop split. It appears only after the
    // primary in-page CTA has been scrolled fully past the top of the viewport,
    // never on first paint while that CTA is still visible.
    const phone = window.matchMedia('(max-width: 1023px)');
    let frame = 0;
    const measure = () => {
      frame = 0;
      const rect = button.getBoundingClientRect();
      setShowStickyBar(phone.matches && rect.bottom <= 0);
    };
    const onScrollOrResize = () => {
      if (frame !== 0) {
        return;
      }
      frame = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize);
    phone.addEventListener('change', onScrollOrResize);
    return () => {
      if (frame !== 0) {
        window.cancelAnimationFrame(frame);
      }
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      phone.removeEventListener('change', onScrollOrResize);
    };
  }, []);

  function addToCart() {
    if (!selectedVariant) {
      return;
    }
    const added = add(toCartLine(product, selectedVariant, shownQuantity));
    if (!added) {
      // The basket already holds MAX_DISTINCT_LINES variants; say so rather than
      // letting the click disappear.
      setCartNotice(
        `سبد خرید حداکثر ${formatCountFa(MAX_DISTINCT_LINES)} ردیف دارد؛ برای افزودن این گونه ابتدا یک ردیف را حذف کنید.`,
      );
      return;
    }
    setCartNotice(null);
    openCart();
  }

  async function shareProduct() {
    const url = window.location.href;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: product.title, url });
        setShareNotice(null);
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNotice('پیوند محصول کپی شد.');
    } catch {
      setShareNotice('اشتراک‌گذاری انجام نشد.');
    }
  }

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-12 xl:gap-16">
      <div className="flex min-w-0 flex-col gap-4">
        {/* The 360° view is offered only when real turntable frames exist for
            this product. Without them the stage shows the gallery alone, and
            the purchase controls below never move. */}
        {hasSpin ? (
          <div role="group" aria-label="نمای تصویر محصول" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={activeView === 'gallery'}
              className={cn(sfChip.base, activeView === 'gallery' ? sfChip.active : sfChip.rest)}
              onClick={() => setImageView('gallery')}
            >
              گالری تصاویر
            </button>
            <button
              type="button"
              aria-pressed={activeView === 'spin'}
              className={cn(sfChip.base, activeView === 'spin' ? sfChip.active : sfChip.rest)}
              onClick={() => setImageView('spin')}
            >
              نمای ۳۶۰ درجه
            </button>
          </div>
        ) : null}

        {activeView === 'gallery' ? (
          /* The colour is part of the key: switching colour resets the viewer, so
             a stale index can never point past the new photo list. */
          <ProductGallery
            key={selectedColor ?? 'all'}
            images={gallery}
            title={product.title}
            colorLabel={selectedColor}
          />
        ) : (
          <Product360Viewer
            key={`spin-${selectedColor ?? 'all'}`}
            title={product.title}
            colorLabel={selectedColor}
            frames={spinFrames}
          />
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-7">
        <div className="flex flex-col gap-3">
          <p className="sf-eyebrow font-medium text-sf-ink-muted">
            {product.categoryName}
            {product.fabricType ? (
              <>
                <span aria-hidden="true" className="mx-1.5 text-sf-edge-strong">
                  /
                </span>
                {product.fabricType}
              </>
            ) : null}
          </p>
          <h1 className="break-words font-display text-sf-title font-semibold leading-[1.3] text-sf-ink">
            {product.title}
          </h1>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-display text-2xl font-bold leading-none text-sf-accent sm:text-[1.75rem]">
              {formatToman(price)}
            </span>
            {product.hasDiscount ? (
              <s className="text-sf-caption text-sf-ink-muted decoration-sf-edge-strong">
                {formatToman(product.basePrice)}
              </s>
            ) : null}
          </div>

          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-sf-pill border px-3 py-1 text-[0.75rem] font-medium',
                level === 'IN'
                  ? 'border-sf-accent/40 bg-sf-accent/10 text-sf-ink'
                  : level === 'LOW'
                    ? 'border-sf-edge-strong bg-sf-muted text-sf-ink'
                    : 'border-sf-edge-strong/70 bg-sf-surface text-sf-ink-muted',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'size-1.5 rounded-sf-pill',
                  level === 'IN'
                    ? 'bg-sf-accent'
                    : level === 'LOW'
                      ? 'bg-sf-ink-muted'
                      : 'bg-sf-edge-strong',
                )}
              />
              {STOCK_LEVEL_LABELS[level]}
            </span>
            {selectedVariant === null ? (
              <span className="text-sf-caption text-sf-ink-muted">یک اندازه انتخاب کنید.</span>
            ) : selectedVariant.level === 'OUT' ? (
              <span className="text-sf-caption text-sf-ink-muted">
                این ترکیب رنگ و اندازه موجود نیست.
              </span>
            ) : selectedVariant.level === 'LOW' ? (
              <span className="text-sf-caption text-sf-ink-muted">
                از این ترکیب فقط تعداد کمی باقی مانده است.
              </span>
            ) : null}
          </p>
        </div>

        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">رنگ</legend>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span aria-hidden="true" className="text-sf-caption font-medium text-sf-ink">
              رنگ
            </span>
            {selectedColor === null ? null : (
              <span className="text-sf-caption text-sf-ink-muted">{selectedColor}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {colors.map((color) => {
              const isSelected = selectedColor === color.name;
              const sellable = color.sellable;
              return (
                <button
                  key={color.name}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={sellable ? color.name : `${color.name} — ناموجود`}
                  disabled={!sellable}
                  title={sellable ? color.name : 'این رنگ ناموجود است'}
                  className={cn(
                    'inline-flex size-11 items-center justify-center rounded-sf-pill border transition-all duration-200',
                    isSelected
                      ? 'border-sf-ink ring-1 ring-sf-ink ring-offset-2 ring-offset-sf-canvas'
                      : 'border-transparent hover:border-sf-edge-strong',
                    !sellable && 'cursor-not-allowed opacity-40',
                  )}
                  onClick={() => {
                    setSelectedColor(color.name);
                    setSelectedSize(null);
                    setQuantity(1);
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="block size-8 rounded-sf-pill border border-sf-edge-strong"
                    style={{ backgroundColor: color.hex }}
                  />
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p id="pdp-size-label" className="text-sf-caption font-medium text-sf-ink">
              اندازه
            </p>
            <button
              ref={sizeGuideRef}
              type="button"
              className="sf-link inline-flex min-h-12 items-center gap-1.5 text-sf-caption"
              onClick={() => setSizeChartOpen(true)}
            >
              <Ruler aria-hidden="true" size={14} />
              راهنمای اندازه
            </button>
          </div>
          <div role="group" aria-labelledby="pdp-size-label" className="flex flex-wrap gap-2">
            {sizes.map(({ size, variant, available }) => (
              <button
                key={size}
                type="button"
                aria-pressed={selectedSize === size}
                disabled={!available}
                title={available ? undefined : 'این اندازه برای رنگ انتخابی ناموجود است'}
                className={cn(
                  'inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-sf-pill border px-4 text-sf-caption transition-[background-color,border-color,color] duration-200',
                  selectedSize === size
                    ? 'border-sf-ink bg-sf-ink text-sf-ink-inverse hover:bg-sf-ink'
                    : 'border-sf-edge-strong bg-transparent text-sf-ink hover:border-sf-ink hover:bg-sf-surface',
                  !available &&
                    'disabled:cursor-not-allowed disabled:border-sf-edge disabled:bg-sf-canvas disabled:text-sf-ink-muted disabled:opacity-60',
                )}
                onClick={() => {
                  setSelectedSize(size);
                  setQuantity(1);
                }}
              >
                <span className="sf-code">{size}</span>
                {variant === null ? (
                  <span className="text-sf-caption">—</span>
                ) : (
                  <span className="text-sf-caption">{STOCK_LEVEL_LABELS[variant.level]}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {cap > 0 ? (
              <div className="flex shrink-0 items-center self-start rounded-sf-pill border border-sf-edge-strong bg-sf-surface sm:self-auto">
                <button
                  type="button"
                  className="sf-stepper-button disabled:opacity-30"
                  aria-label="کاهش تعداد"
                  disabled={shownQuantity <= 1}
                  onClick={() => setQuantity(Math.max(1, shownQuantity - 1))}
                >
                  <Minus aria-hidden="true" size={16} />
                </button>
                <label htmlFor="pdp-quantity" className="sr-only">
                  تعداد
                </label>
                <select
                  id="pdp-quantity"
                  name="quantity"
                  className="h-12 w-14 appearance-none bg-transparent text-center text-sf-caption font-semibold text-sf-ink outline-none"
                  value={shownQuantity}
                  autoComplete="off"
                  onChange={(event) => setQuantity(Number(event.target.value))}
                >
                  {Array.from({ length: cap }, (_, index) => index + 1).map((value) => (
                    <option key={value} value={value}>
                      {formatCountFa(value)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="sf-stepper-button disabled:opacity-30"
                  aria-label="افزایش تعداد"
                  disabled={shownQuantity >= cap}
                  onClick={() => setQuantity(Math.min(cap, shownQuantity + 1))}
                >
                  <Plus aria-hidden="true" size={16} />
                </button>
              </div>
            ) : null}

            <button
              ref={addButtonRef}
              type="button"
              className={cn(sfButton.primary, 'min-h-12 w-full flex-1 disabled:opacity-40')}
              disabled={!canAdd}
              onClick={addToCart}
            >
              <ShoppingBag aria-hidden="true" size={16} />
              افزودن به سبد خرید
            </button>
          </div>
          {level === 'LOW' && cap > 0 ? (
            <p className="text-sf-caption text-sf-ink-muted">
              حداکثر {formatCountFa(cap)} عدد از این ترکیب قابل سفارش است.
            </p>
          ) : null}
          {cartNotice === null ? null : (
            <p
              role="status"
              className="border-s-2 border-sf-ink ps-3 text-sf-caption font-medium text-sf-ink"
            >
              {cartNotice}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={saved}
            className="inline-flex min-h-11 items-center gap-2 rounded-sf-pill border border-sf-edge-strong bg-transparent px-4 text-sf-caption font-medium text-sf-ink transition-colors duration-200 hover:border-sf-ink hover:bg-sf-surface"
            onClick={() => toggleWishlist(product.id)}
          >
            <Heart aria-hidden="true" size={15} fill={saved ? 'currentColor' : 'none'} />
            {saved ? 'در علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-2 rounded-sf-pill border border-sf-edge-strong bg-transparent px-4 text-sf-caption font-medium text-sf-ink transition-colors duration-200 hover:border-sf-ink hover:bg-sf-surface"
            onClick={() => void shareProduct()}
          >
            <Share2 aria-hidden="true" size={15} />
            اشتراک‌گذاری
          </button>
          {shareNotice === null ? null : (
            <span role="status" className="text-sf-caption text-sf-ink-muted">
              {shareNotice}
            </span>
          )}
        </div>

        <Modal
          open={sizeChartOpen}
          onOpenChange={setSizeChartOpen}
          title="راهنمای اندازه"
          description="اندازه‌ها تقریبی و بر حسب سانتی‌متر است."
          surface="storefront"
          onCloseAutoFocus={(event) => {
            // Radix has no Trigger here (the guide is a plain button), so its
            // default would drop focus on <body>. Return it to the control that
            // opened the chart. If unmounting wins the same frame, re-assert on
            // the next frame only when focus was actually lost.
            event.preventDefault();
            const restore = () => sizeGuideRef.current?.focus();
            restore();
            requestAnimationFrame(() => {
              if (document.activeElement === document.body) restore();
            });
          }}
        >
          <table className="w-full border-collapse text-start text-sf-caption">
            <caption className="sr-only">راهنمای اندازهٔ لباس</caption>
            <thead>
              <tr className="border-b border-sf-edge">
                <th scope="col" className="px-2 py-3 text-start font-medium text-sf-ink">
                  اندازه
                </th>
                {SIZE_CHART_COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className="px-2 py-3 text-start font-medium text-sf-ink"
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SIZE_CHART.map((row) => (
                <tr
                  key={row.size}
                  className={cn(
                    'border-b border-sf-edge',
                    chartRow?.size === row.size && 'bg-sf-muted',
                  )}
                >
                  <th scope="row" className="px-2 py-3 text-start font-normal text-sf-ink">
                    <span className="sf-code">{row.size}</span>
                  </th>
                  {SIZE_CHART_COLUMNS.map((column) => (
                    <td key={column.key} className="px-2 py-3 text-sf-ink">
                      <span className="sf-code">{formatCountFa(row[column.key])}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4 text-sf-caption leading-relaxed text-sf-ink-muted">{SIZE_CHART_NOTE}</p>
          {selectedSize !== null && chartRow === null ? (
            <p className="mt-2 text-sf-caption leading-relaxed text-sf-ink-muted">
              {SIZE_CHART_UNKNOWN_NOTE}
            </p>
          ) : null}
        </Modal>
      </div>

      <div
        data-pdp-sticky-bar
        data-visible={showStickyBar ? 'true' : 'false'}
        className="sf-pdp-bar sf-glass-strong fixed inset-x-0 bottom-0 z-30 border-t border-sf-edge-strong/60 pt-3 shadow-sf-float lg:hidden"
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="break-words font-display text-base font-semibold leading-tight text-sf-ink sm:text-lg">
              {formatToman(price)}
            </span>
            <span className="break-words text-sf-caption leading-snug text-sf-ink-muted">
              {selectedSize === null
                ? 'یک اندازه انتخاب کنید.'
                : !canAdd
                  ? 'این ترکیب موجود نیست.'
                  : `رنگ ${selectedColor ?? '—'} · اندازه ${selectedSize}`}
            </span>
          </div>
          <button
            type="button"
            className={cn(sfButton.primary, 'min-h-12 shrink-0 px-5 disabled:opacity-40')}
            disabled={!canAdd}
            aria-label={`افزودن ${product.title} به سبد خرید`}
            onClick={addToCart}
          >
            <ShoppingBag aria-hidden="true" size={16} />
            افزودن به سبد
          </button>
        </div>
      </div>
    </div>
  );
}
