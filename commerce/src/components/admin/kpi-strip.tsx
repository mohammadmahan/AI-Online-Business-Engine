import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { Trend } from '@/lib/analytics-rules';
import { formatCountFa } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * D-198 Milestone 3 (panel redesign) — the dashboard's headline tiles.
 *
 * Four tiles, one card, hairline dividers: the skill's KPI strip. Each tile is
 * label · big value · one baseline line, and the baseline is the honest part:
 *
 *  - a delta appears ONLY when the comparison window holds at least
 *    `MIN_TREND_BASE` orders; below that the tile says «دیروز: N» in grey words
 *    instead of a ±100% badge computed from one order;
 *  - the percentage is `null` in that case, so no component can render a fake
 *    "0%" or a shouting "−100%";
 *  - money and traffic keep separate hues (the skill's colour-follows-entity
 *    rule): revenue is the money hue, orders/jobs/stock stay ink or the warning
 *    hue when they need attention.
 */

export type KpiTone = 'neutral' | 'money' | 'warning' | 'danger';

export interface KpiTile {
  id: string;
  label: string;
  /** The value line, already formatted (Persian digits, unit included). */
  value: string;
  /** Exact value for the tooltip when the tile shows a compact number. */
  exact?: string;
  icon: ReactNode;
  tone?: KpiTone;
  /**
   * The trailing-window fact a delta belongs to: the delta sits on the SAME
   * line, immediately after the number it measures. A tile whose big value is an
   * all-time total must never wear a week-over-week percentage next to it — that
   * would read as "the total grew 427%", which is the honesty failure this shape
   * exists to prevent.
   */
  window?: { label: string; value: string; trend?: Trend };
  /** A second muted fact, e.g. «۳ سفارش در کل». */
  note?: string;
  /** A typed route, so a typo cannot ship as a dead KPI link. */
  href?: Route;
}

const TONE_TEXT: Record<KpiTone, string> = {
  neutral: 'text-ink',
  money: 'text-success-ink',
  warning: 'text-warning-ink',
  danger: 'text-danger-ink',
};

const TONE_ICON: Record<KpiTone, string> = {
  neutral: 'border-edge bg-surface-muted text-ink-muted',
  money: 'border-success-ink/20 bg-success-soft text-success-ink',
  warning: 'border-warning-ink/20 bg-warning-soft text-warning-ink',
  danger: 'border-danger-ink/20 bg-danger-soft text-danger-ink',
};

function TrendBadge({ trend }: { trend: Trend }) {
  if (trend.direction === 'insufficient') {
    // Not enough base to shout: say nothing rather than invent a percentage.
    // The window's own number is already printed beside this badge.
    return (
      <span className="text-cp-caption text-ink-muted" data-kpi-trend="insufficient">
        پایهٔ کافی برای درصد نیست
      </span>
    );
  }
  const sign = trend.direction === 'up' ? '▲' : trend.direction === 'down' ? '▼' : '±';
  const percent = trend.percent ?? 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-cp-caption font-medium',
        // Volume is neutral by nature: an increase in orders is neither good nor
        // bad on its own, so the badge stays grey (the skill's delta rule).
        trend.direction === 'flat' ? 'text-ink-muted' : 'text-ink',
      )}
      data-kpi-trend={trend.direction}
    >
      <span aria-hidden="true">{sign}</span>
      {formatCountFa(Math.abs(percent))}٪
    </span>
  );
}

function Tile({ tile }: { tile: KpiTile }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-cp-caption font-medium leading-5 text-ink-muted">
          <span
            aria-hidden="true"
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-cp-sm border',
              TONE_ICON[tile.tone ?? 'neutral'],
            )}
          >
            {tile.icon}
          </span>
          {tile.label}
        </span>
        {/* No extra dot: the value's own hue and the note carry the attention
            (the skill's "red and green never carry meaning alone" cuts both
            ways). */}

      </div>
      <p
        className={cn('cp-stat mt-2', TONE_TEXT[tile.tone ?? 'neutral'])}
        title={tile.exact ?? tile.value}
        data-kpi-value={tile.id}
      >
        {tile.value}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        {tile.window === undefined ? null : (
          <>
            <span className="text-cp-caption text-ink-muted">{tile.window.label}</span>
            <span className="text-cp-caption font-medium tabular-nums text-ink">
              {tile.window.value}
            </span>
            {tile.window.trend === undefined ? null : <TrendBadge trend={tile.window.trend} />}
          </>
        )}
        {tile.note === undefined ? null : (
          <span className="text-cp-caption text-ink-muted">
            {tile.window === undefined ? '' : '· '}
            {tile.note}
          </span>
        )}
      </div>
    </>
  );

  return tile.href === undefined ? (
    <div className="min-w-0 bg-surface p-3 sm:p-4">{body}</div>
  ) : (
    <Link
      href={tile.href}
      className="group block min-w-0 bg-surface p-3 transition-colors duration-150 hover:bg-surface-muted/60 sm:p-4"
      data-kpi-tile={tile.id}
    >
      {body}
    </Link>
  );
}

export function KpiStrip({ tiles }: { tiles: readonly KpiTile[] }) {
  return (
    <section
      aria-label="شاخص‌های کلیدی"
      // Hairlines come from the 1px grid GAP over an edge-coloured background,
      // not from per-child border rules: those produced a double line between
      // neighbouring tiles and a stray full box around the first one (measured
      // at 1280). One mechanism, every breakpoint.
      className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-cp border border-edge bg-edge shadow-elevation-2 lg:grid-cols-4"
    >
      {tiles.map((tile) => (
        <Tile key={tile.id} tile={tile} />
      ))}
    </section>
  );
}
