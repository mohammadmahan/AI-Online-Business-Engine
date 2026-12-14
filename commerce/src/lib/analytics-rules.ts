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
