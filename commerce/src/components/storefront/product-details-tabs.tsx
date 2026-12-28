'use client';

import Link from 'next/link';
import { useState } from 'react';

import { nextRovingTabIndex } from '@/lib/roving-tabs';
import { cn } from '@/lib/utils';

export interface ProductSpec {
  label: string;
  value: string;
}

const TABS = [
  { id: 'story', label: 'توضیحات' },
  { id: 'specs', label: 'مشخصات' },
  { id: 'shipping', label: 'ارسال و بازگشت' },
] as const;

type TabId = (typeof TABS)[number]['id'];

/**
 * eShop One product details tabs.
 *
 * Three quiet panels — description, specifications, shipping and returns — on a
 * single hairline rule, with the active tab marked by an ink underline (never
 * colour-only: `aria-selected` carries the state). Only the published data of
 * the product is shown; no measurement, shipping time or material is invented.
 * The shipping panel states only what the checkout actually does.
 *
 * F-15: roving tabindex, direction-aware arrow keys, Home/End, and one rendered
 * panel per tab hidden with `hidden` so every `aria-controls` resolves.
 */
export function ProductDetailsTabs({
  paragraphs,
  specs,
}: {
  paragraphs: string[];
  specs: ProductSpec[];
}) {
  const [activeId, setActiveId] = useState<TabId>('story');

  function selectTab(index: number) {
    const tab = TABS[index];
    if (tab === undefined) {
      return;
    }
    setActiveId(tab.id);
    document.getElementById(`pdp-tab-${tab.id}`)?.focus();
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label="جزئیات محصول"
        className="-mx-1 flex items-center gap-7 overflow-x-auto border-b border-sf-edge px-1 sm:gap-9"
      >
        {TABS.map((tab, index) => {
          const selected = tab.id === activeId;
          return (
            <button
              key={tab.id}
              id={`pdp-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`pdp-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveId(tab.id)}
              onKeyDown={(event) => {
                const next = nextRovingTabIndex(
                  event.key,
                  index,
                  TABS.length,
                  getComputedStyle(event.currentTarget).direction === 'rtl',
                );
                if (next === null) {
                  return;
                }
                event.preventDefault();
                selectTab(next);
              }}
              className={cn(
                '-mb-px inline-flex min-h-12 shrink-0 items-center justify-center whitespace-nowrap border-b-2 bg-transparent px-0.5 text-sm font-medium transition-colors duration-200',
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

      {TABS.map((tab) => {
        const selected = tab.id === activeId;
        return (
          <div
            key={tab.id}
            id={`pdp-panel-${tab.id}`}
            role="tabpanel"
            aria-labelledby={`pdp-tab-${tab.id}`}
            tabIndex={0}
            hidden={!selected}
            className="pt-6"
          >
            {tab.id === 'story' ? (
              paragraphs.length === 0 ? (
                <p className="max-w-3xl text-sf-body leading-8 text-sf-ink-muted">
                  برای این محصول توضیحی ثبت نشده است.
                </p>
              ) : (
                <div className="flex max-w-3xl flex-col gap-4">
                  {paragraphs.map((paragraph, index) => (
                    <p
                      key={index}
                      className="whitespace-pre-line text-sf-body leading-8 text-sf-ink"
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>
              )
            ) : null}

            {tab.id === 'specs' ? (
              specs.length === 0 ? (
                <p className="max-w-3xl text-sf-body leading-8 text-sf-ink-muted">
                  مشخصاتی برای این محصول ثبت نشده است.
                </p>
              ) : (
                <dl className="grid max-w-3xl grid-cols-1 border-t border-sf-edge sm:grid-cols-2 sm:gap-x-10">
                  {specs.map((spec) => (
                    <div
                      key={spec.label}
                      className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-sf-edge py-3.5"
                    >
                      <dt className="text-sf-caption text-sf-ink-muted">{spec.label}</dt>
                      <dd className="break-words text-sf-caption font-medium text-sf-ink">
                        {spec.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )
            ) : null}

            {tab.id === 'shipping' ? (
              <ul className="flex max-w-3xl flex-col border-t border-sf-edge">
                <li className="border-b border-sf-edge py-4">
                  <h3 className="text-sf-caption font-semibold text-sf-ink">روش و هزینهٔ ارسال</h3>
                  <p className="mt-1.5 text-sf-caption leading-7 text-sf-ink-muted">
                    روش ارسال و هزینهٔ آن را در مرحلهٔ تسویهٔ خرید انتخاب می‌کنید. موجودی و هزینهٔ
                    نهایی روی سرور بررسی و محاسبه می‌شود.
                  </p>
                </li>
                <li className="border-b border-sf-edge py-4">
                  <h3 className="text-sf-caption font-semibold text-sf-ink">بازگشت کالا</h3>
                  <p className="mt-1.5 text-sf-caption leading-7 text-sf-ink-muted">
                    کالای خریداری‌شده تا ۷ روز ضمانت بازگشت دارد. برای ثبت درخواست بازگشت با
                    پشتیبانی فروشگاه تماس بگیرید.
                  </p>
                </li>
                <li className="border-b border-sf-edge py-4">
                  <h3 className="text-sf-caption font-semibold text-sf-ink">پرداخت و پیگیری</h3>
                  <p className="mt-1.5 text-sf-caption leading-7 text-sf-ink-muted">
                    پرداخت آنلاین هنوز متصل نیست؛ سفارش با وضعیت «در انتظار پرداخت» ثبت می‌شود و
                    فروشگاه آن را بررسی می‌کند.
                  </p>
                  <Link
                    href="/orders/track"
                    className="sf-link mt-2 inline-flex min-h-12 items-center text-sf-caption font-medium"
                  >
                    پیگیری سفارش
                  </Link>
                </li>
              </ul>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
