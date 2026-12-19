'use client';

import { Search, ZoomIn, ZoomOut } from 'lucide-react';
import { useState } from 'react';

import type { StorefrontImageRef } from '@/contracts/storefront';
import { cn } from '@/lib/utils';

/**
 * D-172 §3.3 — the PDP gallery.
 *
 * Three parts of the roadmap live here: a swipeable strip (the thumbnail rail
 * scrolls horizontally and snaps, so a phone swipes it), a client-side viewer
 * with zoom (no image service, no request: the browser scales what it already
 * has), and colour awareness — the parent passes only the photos that belong to
 * the selected colour, and the `key` it sets on this component resets the viewer
 * when the colour changes so a stale index can never point past the new list.
 *
 * The rendered source is whatever URL the catalog stored; nothing is proxied or
 * resized here, because the media host is still an open owner decision
 * (D-172 G-5) and inventing a transform pipeline would imply one.
 *
 * eShop One layout: one quiet 4:5 stage with a hairline frame, the image counter
 * and zoom control overlaid as glass pills, and a swipeable 4:5 thumbnail rail
 * below where the selected thumbnail is marked with an ink border plus
 * `aria-current` (so it is never colour-only). The empty state is an editorial
 * placeholder rather than a dashed admin box.
 */
export function ProductGallery({
  images,
  title,
  colorLabel,
}: {
  images: StorefrontImageRef[];
  title: string;
  colorLabel: string | null;
}) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });

  const current = images[index < images.length ? index : 0];

  if (!current) {
    return (
      <div className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 rounded-sf-lg border border-sf-edge bg-sf-surface px-6 text-center">
        <p className="font-display text-sf-title font-semibold text-sf-ink">بدون تصویر</p>
        <p className="max-w-xs text-sf-caption leading-relaxed text-sf-ink-muted">
          برای این محصول هنوز تصویری ثبت نشده است.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-sf-lg border border-sf-edge bg-sf-muted">
        {/* eslint-disable-next-line @next/next/no-img-element -- the media host is an open owner decision (D-172 G-5); next/image would need a remotePatterns entry for a host that does not exist yet. */}
        <img
          src={current.url}
          alt={
            colorLabel
              ? `${title} — رنگ ${colorLabel} — تصویر ${index + 1}`
              : `${title} — تصویر ${index + 1}`
          }
          width={600}
          height={750}
          className={cn(
            'aspect-[4/5] w-full object-cover transition-transform duration-300 ease-out',
            zoom && 'scale-[2]',
          )}
          style={zoom ? { transformOrigin: `${origin.x}% ${origin.y}%` } : undefined}
          onMouseMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            setOrigin({
              x: ((event.clientX - box.left) / box.width) * 100,
              y: ((event.clientY - box.top) / box.height) * 100,
            });
          }}
        />

        <p className="absolute top-3 start-3 inline-flex items-center gap-1.5 rounded-sf-pill bg-sf-surface/85 px-2.5 py-1 text-[0.75rem] text-sf-ink backdrop-blur-sm">
          <Search aria-hidden="true" size={13} strokeWidth={1.5} />
          تصویر <span className="sf-code">{index + 1}</span> از{' '}
          <span className="sf-code">{images.length}</span>
        </p>

        <button
          type="button"
          className="absolute bottom-3 end-3 inline-flex min-h-11 items-center gap-1.5 rounded-sf-pill border border-sf-ink-inverse/25 bg-sf-ink/80 px-3.5 text-[0.75rem] font-medium text-sf-ink-inverse backdrop-blur-sm transition-colors duration-200 hover:bg-sf-ink"
          aria-pressed={zoom}
          onClick={() => setZoom((current) => !current)}
        >
          {zoom ? (
            <ZoomOut aria-hidden="true" size={15} strokeWidth={1.5} />
          ) : (
            <ZoomIn aria-hidden="true" size={15} strokeWidth={1.5} />
          )}
          {zoom ? 'بستن بزرگ‌نمایی' : 'بزرگ‌نمایی'}
        </button>
      </div>

      {images.length > 1 ? (
        <ul className="grid snap-x snap-mandatory grid-flow-col auto-cols-[4.5rem] gap-2.5 overflow-x-auto pb-2">
          {images.map((image, imageIndex) => (
            <li key={`${image.url}-${imageIndex}`} className="snap-start">
              <button
                type="button"
                className={cn(
                  'block w-[4.5rem] overflow-hidden rounded-sf border-2 bg-sf-muted transition-[border-color,opacity] duration-200',
                  imageIndex === index
                    ? 'border-sf-ink opacity-100'
                    : 'border-transparent opacity-65 hover:opacity-100',
                )}
                aria-label={`نمایش تصویر ${imageIndex + 1}`}
                aria-current={imageIndex === index}
                onClick={() => {
                  setIndex(imageIndex);
                  setZoom(false);
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- see above. */}
                <img
                  src={image.url}
                  alt=""
                  width={300}
                  height={375}
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/5] w-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
