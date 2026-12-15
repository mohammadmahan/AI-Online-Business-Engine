'use client';

import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { SectionEyebrow, sfButton } from './storefront-primitives';

/**
 * D-177 Step 5 — the editorial hero.
 *
 * A full-bleed campaign frame: one photograph, a slow ken-burns drift, an
 * obsidian veil so every line of type clears AA, and numbered lookbook markers
 * that open a short editorial note. All text, both link targets and both button
 * labels stay the ones the homepage already published, so the storefront E2E
 * script keeps driving the same page.
 *
 * The markers are real buttons with `aria-expanded` / `aria-controls`, not
 * hover-only decorations: a keyboard and a screen reader reach them, and the
 * note they open is ordinary text. They are hidden on a phone, where the
 * photograph is a band rather than a full stage, and the same three notes are
 * printed in the text column instead.
 */

const HERO_NOTES = [
  'بررسی موجودی پیش از ثبت',
  'محاسبهٔ مبلغ روی سرور',
  'ثبت سفارش در یک مرحله',
] as const;

/**
 * Editorial markers. Each one names a LOOK, not a product, and links to the
 * catalog it points at — so nothing here claims stock, a price or a product
 * that the shop has not published.
 */
const MARKERS = [
  {
    id: 'layer',
    index: '۰۱',
    label: 'لایهٔ کتان',
    note: 'کتان و لینن با برش آزاد؛ پایهٔ یک ظاهر روزانه.',
    top: '30%',
    left: '19%',
  },
  {
    id: 'palette',
    index: '۰۲',
    label: 'پالت خنثی',
    note: 'شیری، سنگی و ذغالی؛ رنگ‌هایی که با هم کار می‌کنند.',
    top: '57%',
    left: '31%',
  },
  {
    id: 'tailoring',
    index: '۰۳',
    label: 'برش ساختاری',
    note: 'خط شانه و آستین بلند، برای ظاهر رسمی‌تر.',
    top: '21%',
    left: '41%',
  },
] as const;

export function FashionHero() {
  const [openMarker, setOpenMarker] = useState<string | null>(null);

  return (
    <section aria-labelledby="storefront-hero-title" className="sf-hero-frame -mx-5 sm:-mx-8">
      {/* eslint-disable-next-line @next/next/no-img-element -- the campaign image is a local static file; next/image would only add a second loader for one asset. */}
      <img
        src="/editorial/hero.jpg"
        alt=""
        aria-hidden="true"
        className="sf-hero-print"
        fetchPriority="high"
      />
      <span aria-hidden="true" className="sf-hero-veil" />
      <span aria-hidden="true" className="sf-hero-grain" />

      <div className="relative mx-auto flex min-h-[42rem] w-full max-w-6xl flex-col justify-between gap-12 px-4 py-8 text-sf-ink-inverse sm:min-h-[46rem] sm:px-8 sm:py-10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sf-ink-inverse/20 pb-4">
          <p className="sf-eyebrow sf-eyebrow-latin text-[0.625rem] font-medium text-sf-ink-inverse/75">
            {/* `.sf-eyebrow` sets its own ink colour and wins over a utility on
                the same element, so the inverse colour goes on an inner span. */}
            <span className="text-sf-ink-inverse/75">Wardrobe Edit — Autumn 1406</span>
          </p>
          <p className="text-sf-caption text-sf-ink-inverse/75">مجموعهٔ پوشاک زنانه</p>
        </div>

        <div className="sf-rise max-w-3xl">
          <SectionEyebrow>
            <span className="text-sf-ink-inverse/80">پوشاک زنانه — انتخاب رنگ و اندازه</span>
          </SectionEyebrow>
          <h1
            id="storefront-hero-title"
            className="mt-5 max-w-[22ch] font-display text-sf-hero font-semibold leading-[1.02] tracking-[var(--tracking-sf-tighter)]"
          >
            اندازهٔ درست، رنگ دلخواه، سفارش در{' '}
            <span className="italic text-sf-ink-inverse/90">یک مرحله</span>
          </h1>
          <p className="mt-6 max-w-xl text-sf-body leading-relaxed text-sf-ink-inverse/80">
            موجودی هر ترکیب رنگ و اندازه پیش از ثبت سفارش بررسی می‌شود و مبلغ نهایی روی سرور محاسبه
            می‌گردد. کد پستی و شمارهٔ تماس فقط برای همین سفارش استفاده می‌شود.
          </p>
          <p className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              className={`${sfButton.invert} group`}
              href="/catalog"
            >
              دیدن همهٔ محصولات
              <ArrowUpRight
                aria-hidden="true"
                size={16}
                className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </Link>
            <Link className={sfButton.ghostInverse} href="/checkout">
              تسویهٔ سبد خرید
            </Link>
          </p>
        </div>

        <ul className="grid gap-3 border-t border-sf-ink-inverse/20 pt-6 text-sf-caption text-sf-ink-inverse/75 sm:grid-cols-3">
          {HERO_NOTES.map((note, index) => (
            <li key={note} className="flex items-center gap-2.5">
              <span className="sf-code text-[0.625rem] text-sf-ink-inverse/50">
                0{index + 1}
              </span>
              {note}
            </li>
          ))}
        </ul>
      </div>

      {/* Lookbook markers: desktop stage only. */}
      <div aria-label="نشانه‌های لوک‌بوک" className="hidden lg:block">
        {MARKERS.map((marker) => {
          const open = openMarker === marker.id;
          return (
            <div
              key={marker.id}
              className="absolute z-10"
              style={{ top: marker.top, left: marker.left }}
            >
              <button
                type="button"
                className="sf-hotspot"
                aria-expanded={open}
                aria-controls={`hero-marker-${marker.id}`}
                aria-label={`${marker.label} — نمایش توضیح`}
                onClick={() => setOpenMarker(open ? null : marker.id)}
              >
                <span className="sf-code">{marker.index}</span>
              </button>
              {open ? (
                <div id={`hero-marker-${marker.id}`} className="sf-hotspot-card mt-3">
                  <p className="font-display text-base font-semibold">{marker.label}</p>
                  <p className="mt-1.5 text-[0.75rem] leading-relaxed text-sf-ink-inverse/75">
                    {marker.note}
                  </p>
                  <Link
                    href="/catalog"
                    className="mt-3 inline-flex items-center gap-1.5 border-t border-sf-ink-inverse/25 pt-2 text-[0.75rem] underline underline-offset-4"
                  >
                    دیدن در فهرست
                    <ArrowUpRight aria-hidden="true" size={12} />
                  </Link>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
