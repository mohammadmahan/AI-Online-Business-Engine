import type { OrderPaymentMethod, OrderStatus } from '@/db/schema';
import { LOW_STOCK_THRESHOLD, isLowStock } from '@/lib/inventory-rules';
import { REVENUE_STATUSES } from '@/lib/order-rules';

import type { InventoryRow, OrderListItem, TopSellingProduct } from '@/server/repository';

/**
 * D-198 A9 — the overview dashboard's arithmetic, as a PURE module.
 *
 * The dashboard is the first thing the owner opens, so every number must mean
 * one thing and must be computed where it can be tested:
 *
 *  - REVENUE is money the shop may keep. An order counts only after it is paid
 *    and before it came back: `PAID`, `PROCESSING`, `SHIPPED`, `DELIVERED`.
 *    `PENDING` (no money yet), `CANCELLED`, `RETURNED` and `REFUNDED` are
 *    excluded, and the split by payment route is the same rule applied to each
 *    route. A COD parcel still in transit therefore counts as revenue it has
 *    been promised — stated as such on the card, never presented as cash on hand.
 *  - ORDERS BY STATE is a count of EVERY order, including the ones excluded from
 *    revenue, so the two cards answer different questions.
 *  - LOW STOCK is the same threshold and the same rule the inventory grid uses
 *    (`LOW_STOCK_THRESHOLD` / `isLowStock`), so the alert can never disagree with
 *    the badge the merchant sees on the row.
 *  - TOP MOVERS are quantities sold from the same revenue-bearing orders, ranked
 *    by the repository aggregate.
 */

/** Re-exported so the dashboard reads one constant (`@/lib/order-rules`). */
export { REVENUE_STATUSES };

export const TOP_SELLER_LIMIT = 5;
export const LOW_STOCK_ALERT_LIMIT = 5;

export interface RevenueBreakdown {
  online: number;
  cashOnDelivery: number;
  total: number;
  /** Orders that contributed to the figures above. */
  orderCount: number;
}

export interface AnalyticsOverview {
  revenue: RevenueBreakdown;
  orderCount: number;
  ordersByStatus: Record<OrderStatus, number>;
  lowStock: {
    threshold: number;
    count: number;
    out: number;
    /** The most urgent low/out rows, cheapest stock first. */
    items: InventoryRow[];
  };
  topSellers: TopSellingProduct[];
}

const ZERO_COUNTS: Record<OrderStatus, number> = {
  PENDING: 0,
  PAID: 0,
  PROCESSING: 0,
  SHIPPED: 0,
  CANCELLED: 0,
  DELIVERED: 0,
  RETURNED: 0,
  REFUNDED: 0,
};

function isRevenueStatus(status: OrderStatus): boolean {
  return REVENUE_STATUSES.includes(status);
}

/**
 * Builds the dashboard from the rows the repository already reads.
 *
 * Edge cases that the tests pin: no orders at all (zeros, never NaN), orders
 * whose payment route is mixed, an order with a zero total (counted as revenue
 * with a zero amount, because the money is real and the zero is the fact), and a
 * paginated order read — the caller must pass the FULL set, not one page, or the
 * revenue would silently be a page's worth.
 */
export function buildAnalyticsOverview(input: {
  orders: OrderListItem[];
  inventory: InventoryRow[];
  topSellers: TopSellingProduct[];
  threshold?: number;
  lowStockLimit?: number;
}): AnalyticsOverview {
  const threshold = input.threshold ?? LOW_STOCK_THRESHOLD;
  const lowStockLimit = input.lowStockLimit ?? LOW_STOCK_ALERT_LIMIT;

  const ordersByStatus: Record<OrderStatus, number> = { ...ZERO_COUNTS };
  const revenue: RevenueBreakdown = { online: 0, cashOnDelivery: 0, total: 0, orderCount: 0 };

  for (const order of input.orders) {
    ordersByStatus[order.status] = (ordersByStatus[order.status] ?? 0) + 1;
    if (!isRevenueStatus(order.status)) {
      continue;
    }
    const amount = Number.isFinite(order.totalAmount) ? order.totalAmount : 0;
    addRevenue(revenue, order.paymentMethod, amount);
  }

  const lowRows = input.inventory
    .filter((row) => isLowStock(row, threshold))
    .sort(
      (left, right) =>
        left.stockQuantity - right.stockQuantity || left.productTitle.localeCompare(right.productTitle),
    );
  const outCount = input.inventory.filter((row) => row.stockQuantity <= 0).length;

  return {
    revenue,
    orderCount: input.orders.length,
    ordersByStatus,
    lowStock: {
      threshold,
      count: lowRows.length,
      out: outCount,
      items: lowRows.slice(0, Math.max(0, lowStockLimit)),
    },
    topSellers: input.topSellers.slice(0, TOP_SELLER_LIMIT),
  };
}

function addRevenue(
  revenue: RevenueBreakdown,
  method: OrderPaymentMethod,
  amount: number,
): void {
  if (method === 'CASH_ON_DELIVERY') {
    revenue.cashOnDelivery += amount;
  } else {
    revenue.online += amount;
  }
  revenue.total += amount;
  revenue.orderCount += 1;
}

/** The statuses a table shows, in lifecycle order, with their Persian labels. */
export const ORDER_STATUS_ROWS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'PENDING', label: 'در انتظار پرداخت' },
  { status: 'PAID', label: 'پرداخت‌شده' },
  { status: 'PROCESSING', label: 'در حال پردازش' },
  { status: 'SHIPPED', label: 'ارسال‌شده' },
  { status: 'DELIVERED', label: 'تحویل‌شده' },
  { status: 'RETURNED', label: 'مرجوع‌شده' },
  { status: 'REFUNDED', label: 'بازپرداخت‌شده' },
  { status: 'CANCELLED', label: 'لغوشده' },
];

/**
 * D-198 Milestone 3 (redesign) — the dashboard's honest time window.
 *
 * A trend badge is a claim about a comparison, so the comparison has to exist:
 * the dashboard reads every order anyway, and this module turns those rows into
 * a fixed trailing window of whole days. Three rules keep it honest:
 *
 *  - the window is measured in WHOLE days ending yesterday-plus-today, so
 *    "today so far" is never compared with a full day (the skill's partial-period
 *    trap) — `days` counts back from the start of today, inclusive;
 *  - the previous window is the same number of days immediately before it, so
 *    the two spans never overlap;
 *  - a base under `MIN_TREND_BASE` produces NO delta at all. A ±100% badge from
 *    one order is noise, and the tile says "was N" instead.
 *
 * Revenue follows the same rule as the cards: only revenue-bearing statuses count.
 */
export const ACTIVITY_WINDOW_DAYS = 7;

/** Below this many orders in the previous window, a percentage is noise. */
export const MIN_TREND_BASE = 5;

export interface ActivityDay {
  /** Midnight, local time, for this bucket. */
  start: Date;
  orders: number;
  revenue: number;
}

export interface ActivityWindow {
  /** One entry per day, oldest first, length = days. */
  days: ActivityDay[];
  /** Totals for the current window (the last `days` buckets). */
  current: { orders: number; revenue: number };
  /** The same totals for the `days` buckets before it. */
  previous: { orders: number; revenue: number };
  /** Busiest day in the current window, or `null` when every day is empty. */
  peak: ActivityDay | null;
}

function startOfDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

/**
 * Buckets the given orders into `days` trailing days, oldest first.
 *
 * `now` is injectable so a test can pin the window; the page passes the request
 * time. Orders outside the window are ignored rather than clamped, so a stray
 * future timestamp cannot invent activity in the last bucket.
 */
export function buildActivityWindow(
  orders: readonly OrderListItem[],
  options: { now?: Date; days?: number } = {},
): ActivityWindow {
  const days = Math.max(1, Math.trunc(options.days ?? ACTIVITY_WINDOW_DAYS));
  const now = options.now ?? new Date();
  const todayStart = startOfDay(now);
  const windowStart = new Date(todayStart);
  windowStart.setDate(windowStart.getDate() - (days - 1));

  const buckets: ActivityDay[] = [];
  for (let index = 0; index < days; index += 1) {
    const start = new Date(windowStart);
    start.setDate(start.getDate() + index);
    buckets.push({ start, orders: 0, revenue: 0 });
  }

  let currentOrders = 0;
  let currentRevenue = 0;

  for (const order of orders) {
    const created = order.createdAt;
    if (!(created instanceof Date) || Number.isNaN(created.getTime())) {
      continue;
    }
    const dayStart = startOfDay(created);
    const offset = Math.round(
      (dayStart.getTime() - windowStart.getTime()) / (24 * 60 * 60 * 1000),
    );
    if (offset < 0 || offset >= days) {
      continue;
    }
    const bucket = buckets[offset]!;
    bucket.orders += 1;
    currentOrders += 1;
    if (REVENUE_STATUSES.includes(order.status)) {
      bucket.revenue += order.totalAmount;
      currentRevenue += order.totalAmount;
    }
  }

  // The previous window is outside the buckets above, so it takes its own pass.
  let previousOrders = 0;
  let previousRevenue = 0;
  const previousStart = new Date(windowStart);
  previousStart.setDate(previousStart.getDate() - days);
  for (const order of orders) {
    const created = order.createdAt;
    if (!(created instanceof Date) || Number.isNaN(created.getTime())) {
      continue;
    }
    const dayStart = startOfDay(created);
    if (dayStart < previousStart || dayStart >= windowStart) {
      continue;
    }
    previousOrders += 1;
    if (REVENUE_STATUSES.includes(order.status)) {
      previousRevenue += order.totalAmount;
    }
  }

  const peak = buckets.reduce<ActivityDay | null>(
    (best, day) => (day.orders === 0 ? best : best === null || day.orders > best.orders ? day : best),
    null,
  );

  return {
    days: buckets,
    current: { orders: currentOrders, revenue: currentRevenue },
    previous: { orders: previousOrders, revenue: previousRevenue },
    peak,
  };
}

export type TrendDirection = 'up' | 'down' | 'flat' | 'insufficient';

export interface Trend {
  direction: TrendDirection;
  /** Percentage change, whole numbers; absent when the base is too small. */
  percent: number | null;
  /** The comparison value, always present so "was N" can be rendered. */
  previous: number;
}

/**
 * A delta that refuses to shout about a tiny base.
 *
 * `insufficient` means: show the previous value in grey words, never a
 * percentage. `flat` is a real 0% on a large enough base.
 */
export function computeTrend(current: number, previous: number, base = previous): Trend {
  // `base` is the count the comparison rests on, which is NOT always the value
  // being compared: a 7-day revenue figure is only trustworthy when the previous
  // week held enough ORDERS, even though the numbers differ are Toman.
  if (!Number.isFinite(base) || base < MIN_TREND_BASE) {
    return { direction: 'insufficient', percent: null, previous };
  }
  if (previous === 0) {
    return { direction: 'insufficient', percent: null, previous };
  }
  if (current === previous) {
    return { direction: 'flat', percent: 0, previous };
  }
  const percent = Math.round(((current - previous) / previous) * 100);
  return { direction: percent > 0 ? 'up' : 'down', percent, previous };
}
