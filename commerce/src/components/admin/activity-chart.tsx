import { BarChart3 } from 'lucide-react';

import { EmptyState } from '@/components/ui/primitives';
import { formatCountFa, formatDateFa, formatToman } from '@/lib/format';

/**
 * The x label is the DAY, not the formatted date: seven full Persian dates read
 * "۲۹ آذر ۱۴۰۵" seven times and tell the eye nothing (measured on the first
 * render). A day number is unique inside a week and needs no legend.
 */
const DAY_FORMAT = new Intl.DateTimeFormat('fa-IR', { day: 'numeric' });
import type { ActivityWindow } from '@/lib/analytics-rules';
import { cn } from '@/lib/utils';

/**
 * D-198 Milestone 3 (panel redesign) — the dashboard's activity chart.
 *
 * A CSS bar chart, not a chart library: the panel adds no dependency for eight
 * bars, and the bars are real `<div>`s so they scale with the RTL layout and the
 * text around them without a canvas.
 *
 * Honesty rules this file follows:
 *  - the y axis is scaled to the window's peak, and the peak is labelled with its
 *    real value, so the bar heights mean something without a legend;
 *  - every bar carries its exact figures in `title` and in a visually-hidden line,
 *    because a bar alone is not readable by a screen reader;
 *  - an empty window renders "no orders in this window" — never a flat row of
 *    zero-height bars that reads as "activity collapsed".
 *  - the trailing edge is today, marked, so "is this rising?" has an anchor.
 */

export function ActivityChart({ window }: { window: ActivityWindow }) {
  const peakOrders = window.peak?.orders ?? 0;
  const hasActivity = peakOrders > 0;
  // Bars are sized against the peak, with a 6% floor so a non-empty day is
  // always visible; a zero day stays a flat baseline.
  const height = (orders: number): string =>
    orders === 0 ? '0%' : `${Math.max(6, Math.round((orders / peakOrders) * 100))}%`;

  return (
    <div className="flex min-w-0 flex-col">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-cp-label font-semibold text-ink">
          {formatCountFa(window.current.orders)} سفارش در{' '}
          {formatCountFa(window.days.length)} روز
        </p>
        <p className="text-cp-caption text-ink-muted">
          اوج: {window.peak === null ? '—' : `${formatCountFa(window.peak.orders)} سفارش`}
          {window.peak === null ? '' : ` · ${formatDateFa(window.peak.start)}`}
        </p>
      </div>

      {hasActivity ? (
        <div className="flex items-end gap-1.5" role="img" aria-label="سفارش‌های روزانهٔ هفت روز گذشته">
          {window.days.map((day, index) => {
            const isToday = index === window.days.length - 1;
            return (
              <div key={day.start.toISOString()} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="text-cp-caption tabular-nums text-ink-muted">
                  {day.orders === 0 ? '' : formatCountFa(day.orders)}
                </span>
                <div
                  className="flex h-28 w-full flex-col justify-end overflow-hidden rounded-cp-sm bg-surface-muted"
                  title={`${formatDateFa(day.start)} · ${formatCountFa(day.orders)} سفارش · ${formatToman(
                    day.revenue,
                  )}`}
                >
                  <div
                    className="w-full rounded-t-cp-sm bg-primary/80 transition-[height] duration-300"
                    style={{ height: height(day.orders) }}
                    data-activity-bar={day.start.toISOString()}
                    data-activity-orders={day.orders}
                  />
                </div>
                {/*
                  Today is incomplete, so it is marked rather than outlined: a
                  dashed rule on the baseline plus the label in the accent. A
                  dashed box around the whole track read as "an empty bar"
                  (measured at 1280).
                */}
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-0 w-full border-t',
                    isToday ? 'border-dashed border-primary' : 'border-transparent',
                  )}
                  data-activity-today={isToday ? 'true' : undefined}
                />
                <span
                  className={cn(
                    'text-cp-caption',
                    isToday ? 'font-semibold text-primary' : 'text-ink-muted',
                  )}
                >
                  {DAY_FORMAT.format(day.start)}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div data-activity-empty>
          <EmptyState
            icon={<BarChart3 size={20} strokeWidth={1.7} />}
            title="در این بازه سفارشی ثبت نشده است"
            description="نمودار با نخستین سفارش پر می‌شود."
          />
        </div>
      )}

      <ul className="sr-only">
        {window.days.map((day) => (
          <li key={`sr-${day.start.toISOString()}`}>
            {formatDateFa(day.start)}: {formatCountFa(day.orders)} سفارش، {formatToman(day.revenue)}
          </li>
        ))}
      </ul>
    </div>
  );
}
