import type { OrderStatus } from '@/db/schema';
import { REVENUE_STATUSES } from '@/lib/order-rules';

/**
 * D-205 Phase 1 — the seller dashboard's rules, as a PURE module.
 *
 * The dashboard shows three read-only figures, each with ONE stated meaning:
 *
 *  - TODAY'S SALES is the seller's own lines' gross value
 *    (`quantity * unit_price`) in orders whose status is revenue-bearing
 *    (`PAID`, `PROCESSING`, `SHIPPED`, `DELIVERED` — the same
 *    `REVENUE_STATUSES` the admin dashboard uses) and whose `created_at` falls
 *    inside TODAY in Tehran. The store's commission is NOT subtracted here
 *    (commission/settlement is Phase 5), and a `PENDING` order (no money yet),
 *    `CANCELLED`, `RETURNED` or `REFUNDED` does not count. This is an order
 *    figure, not cash on hand.
 *  - NEW ORDERS is the count of DISTINCT orders holding one of the seller's
 *    lines that still await fulfilment: `PENDING` or `PAID`. It is a count of
 *    orders, not of items, and it excludes every order that already moved to
 *    `PROCESSING` or beyond.
 *  - OUT-OF-STOCK PRODUCTS is the count of the seller's PUBLISHED products
 *    that have no ACTIVE variant with a positive quantity — the exact
 *    inverse of the storefront's own in-stock rule (`productHasStock`).
 *    Draft and archived products are not counted.
 *
 * "TODAY" is Iran's calendar day, and the time zone rule is EXPLICIT: Tehran
 * is UTC+03:30 all year (Iran has had no DST since 2022), so the window is
 * computed with plain arithmetic — no timezone database, no host-local time,
 * deterministic in tests. Orders are stored as UTC `timestamptz`.
 */

/** The revenue-bearing statuses are the shop's existing rule, not a second set. */
export const SELLER_TODAY_SALES_STATUSES: OrderStatus[] = REVENUE_STATUSES;

/** An order awaiting fulfilment counts as "new" while it is PENDING or PAID. */
export const SELLER_NEW_ORDER_STATUSES: OrderStatus[] = ['PENDING', 'PAID'];

/** Tehran is UTC+03:30 all year (no DST since 2022). */
export const TEHRAN_OFFSET_MINUTES = 3 * 60 + 30;
export const SELLER_DAY_MS = 24 * 60 * 60 * 1000;

export interface TehranDayWindow {
  /** The first instant of today in Tehran, as a UTC Date (inclusive). */
  start: Date;
  /** The first instant of tomorrow in Tehran, as a UTC Date (exclusive). */
  end: Date;
}

/** The Tehran calendar day that contains `now`, as a half-open UTC window. */
export function tehranDayWindow(now: Date = new Date()): TehranDayWindow {
  const offsetMs = TEHRAN_OFFSET_MINUTES * 60_000;
  const localMs = now.getTime() + offsetMs;
  const startLocalMs = Math.floor(localMs / SELLER_DAY_MS) * SELLER_DAY_MS;
  const startMs = startLocalMs - offsetMs;
  return { start: new Date(startMs), end: new Date(startMs + SELLER_DAY_MS) };
}

export function isSellerNewOrderStatus(status: OrderStatus): boolean {
  return SELLER_NEW_ORDER_STATUSES.includes(status);
}

/** The three read-only dashboard figures. */
export interface SellerDashboardSummary {
  todaySales: number;
  newOrders: number;
  outOfStockProducts: number;
}
