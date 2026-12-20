import type { OrderStatus } from '@/db/schema';
import { ORDER_SHIPPED_KIND, SMS_CHANNEL } from '@/lib/notification-rules';
import { buildPage, type Page, type PageRequest } from '@/lib/pagination';
import {
  ABANDONED_ORDER_TIMEOUT_MINUTES,
  TRACKING_ALLOWED_STATUSES,
  canTransition,
} from '@/lib/order-rules';
import { isUuid, issuesToMessage, validateTrackingCode } from '@/lib/validation';

import type {
  CommerceRepository,
  OrderDetail,
  OrderListItem,
  OrderNotificationIntent,
  OrderStatusHistoryEntry,
  OrderTransitionTrigger,
  PublicOrderTracking,
} from '../repository';

/**
 * D-172 §2.3 — fulfillment service (server half).
 *
 * The lifecycle map and the slip arithmetic live in `@/lib/order-rules` because
 * the browser reads the same map to build the status dropdown; this module owns
 * the WRITES and re-checks every rule before touching the database.
 */

/**
 * The trigger a MERCHANT-PANEL transition uses.
 *
 * Exported so the panel action and the tests that simulate an owner's click name
 * the same actor instead of each spelling the literal, and so the async callback
 * path cannot borrow the panel's identity by accident: a transition always has to
 * say who asked, and this constant only ever means "the owner did this".
 */
export const MERCHANT_TRANSITION: OrderTransitionTrigger = { source: 'MERCHANT_PANEL' };

export type OrderMutationResult =
  | { ok: true }
  | {
      ok: false;
      code: 'VALIDATION_ERROR' | 'NOT_FOUND' | 'ILLEGAL_TRANSITION' | 'ILLEGAL_STATE';
      message: string;
      issues?: Array<{ field: string; message: string }>;
    };

export async function listOrders(repo: CommerceRepository) {
  return repo.listOrders();
}

/**
 * D-198 C6 — one page of the orders table.
 *
 * The full list stays available for the analytics run (revenue and status
 * counts need every order), while the table itself reads only its page.
 */
export async function listOrdersPage(
  repo: CommerceRepository,
  request: PageRequest,
  status?: OrderStatus,
): Promise<Page<OrderListItem>> {
  const [rows, total] = await Promise.all([
    repo.listOrders({ limit: request.pageSize, offset: request.offset }, status),
    repo.countOrders(status),
  ]);
  return buildPage(rows, total, request);
}

/**
 * D-198 B8 — release the stock of abandoned unpaid orders.
 *
 * The rule is plain: an `ONLINE` order still `PENDING` after the timeout never
 * got its payment, so its reserved stock is holding the shelf hostage. The
 * repository performs the cancellation, restock and `SYSTEM` audit row in one
 * transaction; this function only decides the cutoff.
 *
 * The timeout is validated here rather than trusted: a zero or negative window
 * would sweep brand-new checkouts, which is the one failure this must not have.
 */
export async function releaseAbandonedOrderStock(
  repo: CommerceRepository,
  options: { now?: Date; timeoutMinutes?: number } = {},
): Promise<{ orderIds: string[]; cutoff: Date }> {
  const now = options.now ?? new Date();
  const timeoutMinutes = options.timeoutMinutes ?? ABANDONED_ORDER_TIMEOUT_MINUTES;
  if (!Number.isFinite(timeoutMinutes) || timeoutMinutes <= 0) {
    throw new RangeError('the abandoned-order timeout must be a positive number of minutes');
  }
  const cutoff = new Date(now.getTime() - timeoutMinutes * 60_000);
  const orderIds = await repo.releaseAbandonedOrders(cutoff, now);
  return { orderIds, cutoff };
}

/**
 * D-198 A4 — the public tracking lookup.
 *
 * Both values are required and both are checked by the repository. Nothing is
 * guessed here: an unknown pair answers `null`, which the page shows as the
 * same "not found" message whatever the reason.
 */
export async function lookupOrderForTracking(
  repo: CommerceRepository,
  input: { orderNumber: string; phoneNumber: string },
): Promise<PublicOrderTracking | null> {
  return repo.findOrderForTracking({
    orderNumber: input.orderNumber.trim(),
    phoneNumber: input.phoneNumber.trim(),
  });
}

export async function getOrder(
  repo: CommerceRepository,
  orderId: string,
): Promise<OrderDetail | null> {
  // A malformed id is not a database error. The page promises a 404 for an
  // unusual id, and passing it to Postgres would raise 22P02 (a 500) instead of
  // the same honest "not found" as an unknown order.
  if (!isUuid(orderId)) {
    return null;
  }
  return repo.getOrderDetail(orderId);
}

/**
 * Moves an order's status. `trigger` is REQUIRED (D-172 Phase 4 transition):
 * every transition states who asked for it, because the audit row this writes is
 * read by a human investigating a parcel, and defaulting the actor would make
 * the trail quietly wrong exactly when it matters. The trigger is not validated
 * beyond its type — it is attribution, not authority.
 *
 * The refusal of a status the order is already in happens HERE (a clear Persian
 * message for the panel), while the repository's no-op branch covers a direct
 * caller and a retried callback.
 *
 * `notifications` (§6.2) are queued by the SAME write that moves the status, so
 * a crash between "status changed" and "buyer told" is not a state this can
 * reach. Passing an explicit list overrides the default; otherwise a move to
 * `SHIPPED` announces the shipment to the buyer and every other move announces
 * nothing (a cancellation is not a message the roadmap asks for).
 */
export async function transitionOrder(
  repo: CommerceRepository,
  orderId: string,
  next: OrderStatus,
  trigger: OrderTransitionTrigger,
  notifications: OrderNotificationIntent[] = [],
): Promise<OrderMutationResult> {
  const order = await repo.getOrderDetail(orderId);
  if (!order) {
    return { ok: false, code: 'NOT_FOUND', message: 'سفارش پیدا نشد.' };
  }
  if (order.status === next) {
    return { ok: false, code: 'ILLEGAL_TRANSITION', message: 'سفارش در همین وضعیت است.' };
  }
  if (!canTransition(order.status, next)) {
    return {
      ok: false,
      code: 'ILLEGAL_TRANSITION',
      message: `تغییر وضعیت از «${order.status}» به «${next}» مجاز نیست.`,
    };
  }
  const intents =
    notifications.length > 0
      ? notifications
      : next === 'SHIPPED'
        ? [{ kind: ORDER_SHIPPED_KIND, channel: SMS_CHANNEL }]
        : [];
  const updated = await repo.updateOrderStatus(orderId, next, trigger, intents);
  return updated
    ? { ok: true }
    : { ok: false, code: 'NOT_FOUND', message: 'سفارش پیدا نشد.' };
}

/** Phase 4 transition — the order's audit trail, oldest first. */
export async function listOrderStatusHistory(
  repo: CommerceRepository,
  orderId: string,
): Promise<OrderStatusHistoryEntry[]> {
  return repo.listOrderStatusHistory(orderId);
}

export async function setTrackingCode(
  repo: CommerceRepository,
  orderId: string,
  trackingCode: string,
): Promise<OrderMutationResult> {
  const order = await repo.getOrderDetail(orderId);
  if (!order) {
    return { ok: false, code: 'NOT_FOUND', message: 'سفارش پیدا نشد.' };
  }
  if (!TRACKING_ALLOWED_STATUSES.includes(order.status)) {
    return {
      ok: false,
      code: 'ILLEGAL_STATE',
      message: 'کد رهگیری فقط برای سفارش‌های در حال پردازش یا ارسال‌شده ثبت می‌شود.',
    };
  }
  const validation = validateTrackingCode(trackingCode);
  if (!validation.ok) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: issuesToMessage(validation.issues),
      issues: validation.issues,
    };
  }
  const updated = await repo.updateOrderTracking(orderId, trackingCode.trim());
  return updated
    ? { ok: true }
    : { ok: false, code: 'NOT_FOUND', message: 'سفارش پیدا نشد.' };
}
