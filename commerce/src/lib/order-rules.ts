import type { OrderStatus } from '@/db/schema';
import type { OrderDetail } from '@/server/repository';

/**
 * D-172 §2.3 — order lifecycle rules, as a PURE module.
 *
 * D-198 A3 extends the D-172 chain with the states a parcel reaches after it
 * leaves the shop. The map stays one-way: money arrives before processing, a
 * parcel ships before it is delivered, a delivered parcel may come back, and a
 * returned parcel may be refunded. Cancellation is allowed only while the
 * parcel is still in the merchant's hands. `SHIPPED` is therefore no longer
 * terminal — `DELIVERED` (or a carrier return) follows it.
 *
 * The dropdown in the browser and the refusal on the server both read THIS map,
 * so the UI can never offer a transition the server would reject.
 */

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['PAID', 'CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED', 'RETURNED'],
  DELIVERED: ['RETURNED'],
  RETURNED: ['REFUNDED'],
  REFUNDED: [],
  CANCELLED: [],
};

/** Statuses in which a postal tracking code may be recorded (§2.3). */
export const TRACKING_ALLOWED_STATUSES: OrderStatus[] = [
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
];

/**
 * Statuses that put the goods BACK on the shelf, and therefore return the stock
 * the order consumed. Cancellation and a return both do it; a refund is only
 * money and never restocks on its own (the return that precedes it did).
 */
export const RESTOCKING_STATUSES: OrderStatus[] = ['CANCELLED', 'RETURNED'];

/**
 * D-198 A9 — the statuses whose money the shop may keep.
 *
 * Money is counted after it is paid and before the goods came back, so the
 * dashboard's revenue and its "top movers" read the same set. It lives here
 * (next to the lifecycle) because the repository's aggregate query needs the
 * constant and must not import the analytics module that imports the repository.
 */
export const REVENUE_STATUSES: OrderStatus[] = ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'در انتظار پرداخت',
  PAID: 'پرداخت‌شده',
  PROCESSING: 'در حال پردازش',
  SHIPPED: 'ارسال‌شده',
  CANCELLED: 'لغوشده',
  DELIVERED: 'تحویل‌شده',
  RETURNED: 'مرجوع‌شده',
  REFUNDED: 'بازپرداخت‌شده',
};

/**
 * D-198 B8 — how long an unpaid ONLINE order may stay `PENDING` before the
 * sweep releases its reserved stock. Deliberately a single reviewed constant:
 * the timeout is policy, and a policy read from one place is testable.
 */
export const ABANDONED_ORDER_TIMEOUT_MINUTES = 60;

/**
 * D-198 A4 — a buyer-facing order number is the first eight characters of the
 * order id, upper-cased; the same reference the SMS body uses
 * (`orderReference`). A lookup requires the phone number too, so knowing a
 * short reference alone reveals nothing.
 */
export const ORDER_NUMBER_LENGTH = 8;

/** `abcd-1234…` → `ABCD1234`; anything shorter than the reference is `null`. */
export function normalizeOrderNumber(raw: string): string | null {
  const compact = String(raw ?? '')
    .replace(/[^0-9a-zA-Z]/g, '')
    .toUpperCase();
  return compact.length >= ORDER_NUMBER_LENGTH
    ? compact.slice(0, ORDER_NUMBER_LENGTH)
    : null;
}

export function nextStatuses(current: OrderStatus): OrderStatus[] {
  return ORDER_TRANSITIONS[current] ?? [];
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return nextStatuses(from).includes(to);
}

export function isTerminal(status: OrderStatus): boolean {
  return nextStatuses(status).length === 0;
}

export function canSetTracking(status: OrderStatus): boolean {
  return TRACKING_ALLOWED_STATUSES.includes(status);
}

export interface TransitionConfirmation {
  title: string;
  body: string;
  /** The destructive confirmation is styled as danger, not as a plain move. */
  danger: boolean;
}

/**
 * Confirmation copy for a status change.
 *
 * The roadmap's merchant-panel requirement is that every irreversible action
 * carries a confirmation (roadmap §UI/UX → merchant-panel-specific). In THIS
 * lifecycle every transition is one-way — the map above has no back-edges and
 * refuses self-transitions — so every status change is confirmed, and
 * cancellation is additionally styled as destructive.
 *
 * The copy states only what the panel actually does. As of the Phase 4
 * transition work, a status change DOES leave a record — the previous status, the
 * new status, the actor and the time are appended to `order_status_history` in
 * the same transaction as the move — so the copy says exactly that and nothing
 * stronger. It must not promise machinery the track does not write (canonical
 * provenance, notifications) nor repeat the older claim that only the row's
 * update timestamp moves, which this change made false (`PROJECT_RULES.md` §37).
 * The order remains unrecoverable to its previous status.
 */
export function transitionConfirmation(to: OrderStatus): TransitionConfirmation {
  if (to === 'CANCELLED') {
    return {
      title: 'لغو سفارش — این کار بازگشت‌پذیر نیست',
      body: 'لغو، وضعیت پایانی سفارش است و بازگرداندن آن به وضعیت پیشین از این پنل ممکن نیست. موجودی رزروشده به انبار برمی‌گردد. پس از ثبت، این تغییر در تاریخچه سفارش ثبت می‌شود.',
      danger: true,
    };
  }
  if (to === 'RETURNED') {
    return {
      title: 'ثبت مرجوعی — این کار بازگشت‌پذیر نیست',
      body: 'مرجوعی، وضعیت پایانی این مسیر است و بازگرداندن سفارش به وضعیت پیشین از این پنل ممکن نیست. موجودی کالا به انبار برمی‌گردد. پس از ثبت، این تغییر در تاریخچه سفارش ثبت می‌شود.',
      danger: true,
    };
  }
  if (to === 'REFUNDED') {
    return {
      title: 'ثبت بازپرداخت — این کار بازگشت‌پذیر نیست',
      body: 'بازپرداخت، وضعیت پایانی سفارش است و بازگرداندن آن به وضعیت پیشین از این پنل ممکن نیست. بازپرداخت وجه بیرون از این پنل و توسط فروشنده انجام می‌شود. پس از ثبت، این تغییر در تاریخچه سفارش ثبت می‌شود.',
      danger: true,
    };
  }
  return {
    title: `تغییر وضعیت به «${ORDER_STATUS_LABELS[to]}»`,
    body: 'مسیر وضعیت سفارش یک‌طرفه است؛ پس از ثبت، بازگشت به وضعیت پیشین ممکن نیست. پس از ثبت، این تغییر در تاریخچه سفارش ثبت می‌شود.',
    danger: false,
  };
}

export interface OrderTotals {
  itemsTotal: number;
  discountAmount: number;
  shippingAmount: number;
  payable: number;
  storedTotal: number;
  consistent: boolean;
}

/**
 * Packing-slip arithmetic. `storedTotal` is what the SSOT holds; `payable` is
 * recomputed from the lines. They must agree — when they do not, the slip says
 * so instead of printing a number nobody can reconcile.
 */
export function computeTotals(order: OrderDetail): OrderTotals {
  const itemsTotal = order.items.reduce(
    (total, item) => total + item.quantity * item.unitPrice,
    0,
  );
  const payable = itemsTotal - order.discountAmount + order.shippingAmount;
  return {
    itemsTotal,
    discountAmount: order.discountAmount,
    shippingAmount: order.shippingAmount,
    payable,
    storedTotal: order.totalAmount,
    consistent: payable === order.totalAmount,
  };
}
