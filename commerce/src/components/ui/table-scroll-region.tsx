'use client';

import type { ReactNode } from 'react';

/**
 * F-13 — a keyboard-operable horizontal scroll region for data tables.
 *
 * A wide table on a 360px screen used to need ~18 ArrowLeft presses to reach
 * its last columns (each native step scrolls only 40px). When the region itself
 * has focus, ArrowLeft/Right now move three-quarters of a viewport, PageUp/Down
 * move a full viewport, and Home/End jump to the two edges. Keys pressed inside
 * form controls in the table keep their native meaning.
 */
export function TableScrollRegion({
  label,
  className,
  children,
}: {
  label: string;
  className: string;
  children: ReactNode;
}) {
  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) {
      return;
    }
    const el = event.currentTarget;
    const rtl = getComputedStyle(el).direction === 'rtl';
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const end = rtl ? -max : max;
    const step = Math.max(160, Math.round(el.clientWidth * 0.8));
    let next: number | null = null;
    if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = end;
    } else if (event.key === 'ArrowLeft') {
      next = el.scrollLeft - step;
    } else if (event.key === 'ArrowRight') {
      next = el.scrollLeft + step;
    } else if (event.key === 'PageUp') {
      next = el.scrollLeft + (rtl ? el.clientWidth : -el.clientWidth);
    } else if (event.key === 'PageDown') {
      next = el.scrollLeft + (rtl ? -el.clientWidth : el.clientWidth);
    }
    if (next === null) {
      return;
    }
    event.preventDefault();
    el.scrollTo({ left: next });
  }

  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className={className}
      style={{ contain: 'paint' }}
    >
      {children}
    </div>
  );
}
