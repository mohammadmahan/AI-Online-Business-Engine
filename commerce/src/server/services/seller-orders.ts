import {
  SELLER_ORDER_ITEM_STATUS_LABELS,
  canSellerItemTransition,
  isSellerOrderItemStatus,
  type SellerOrderItemStatus,
} from '@/lib/seller-orders';
import { isUuid } from '@/lib/validation';

import type {
  CommerceRepository,
  ListWindow,
  OrderListItem,
  SellerItemStatusWriteResult,
  SellerOrderDetail,
} from '../repository';

/**
 * D-205 Phase 3 — the seller's orders (server half).
 *
 * The rules, in one place:
 *  - the seller id is ALWAYS an argument supplied by the caller from the
 *    verified session (`withSellerRepository`); nothing here reads a seller id
 *    from a browser payload;
 *  - a seller reads ONLY orders holding their own lines, and the detail shows
 *    ONLY their own lines (`listSellerOrders` / `getSellerOrderDetail` carry
 *    `seller_id = sellerId` in SQL); another seller's order, a store-owned
 *    order and a store-owned line (`seller_id IS NULL`) are absent for them;
 *  - the seller-facing status is PER ORDER ITEM: the closed vocabulary is
 *    `NEW` / `PREPARING` / `SHIPPED` and the only allowed moves are the
 *    adjacent, one-way ones (`NEW → PREPARING`, `PREPARING → SHIPPED`, with
 *    `SHIPPED` terminal) — the pure map in `@/lib/seller-orders`;
 *  - writing a line's status never moves the shared order: the repository
 *    writes ONLY `order_items.seller_status` (no `orders.status`, no
 *    `order_status_history` row, no `orders.tracking_code`, no stock move);
 *  - the Persian UI labels for the three states are OD-P3-1 (approved) and
 *    come from the shared display map in `@/lib/seller-orders`.
 */

export const SELLER_ORDERS_READ_FAILED_MESSAGE =
  'خواندن سفارش‌ها ممکن نشد؛ دوباره تلاش کنید.';
export const SELLER_ITEM_STATUS_UPDATE_FAILED_MESSAGE =
  'ثبت وضعیت قلم انجام نشد؛ دوباره تلاش کنید.';

/** The seller's own order list — orders containing at least one own line. */
export type ListSellerOrdersResult =
  | { ok: true; rows: OrderListItem[] }
  | { ok: false; message: string };

export async function listSellerOrders(
  repo: CommerceRepository,
  sellerId: string,
  window: ListWindow = {},
): Promise<ListSellerOrdersResult> {
  try {
    const rows = await repo.listSellerOrders(sellerId, window);
    return { ok: true, rows };
  } catch {
    return { ok: false, message: SELLER_ORDERS_READ_FAILED_MESSAGE };
  }
}

/**
 * One order's detail, limited to the seller's OWN lines; `null` when the order
 * holds none of them (another seller's order, a store-owned order or an
 * unknown/non-uuid id).
 */
export type SellerOrderDetailRead =
  | { ok: true; order: SellerOrderDetail | null }
  | { ok: false; message: string };

export async function readSellerOrderDetail(
  repo: CommerceRepository,
  sellerId: string,
  orderId: string,
): Promise<SellerOrderDetailRead> {
  if (!isUuid(orderId)) {
    return { ok: true, order: null };
  }
  try {
    return { ok: true, order: await repo.getSellerOrderDetail(sellerId, orderId) };
  } catch {
    return { ok: false, message: SELLER_ORDERS_READ_FAILED_MESSAGE };
  }
}

/* ------------------------------------------------- per-item status update */

export type SellerOrderItemStatusFailure = {
  ok: false;
  code: 'VALIDATION_ERROR' | 'NOT_FOUND' | 'ILLEGAL_TRANSITION' | 'CONFLICT' | 'UNEXPECTED';
  message: string;
};

export type UpdateSellerOrderItemStatusResult =
  | { ok: true; orderId: string; itemId: string; status: SellerOrderItemStatus }
  | SellerOrderItemStatusFailure;

/**
 * Moves ONE of the seller's own order lines to the next seller-facing status.
 *
 * Order of checks:
 *  1. the payload must carry two UUIDs and a status from the closed
 *     vocabulary (`NEW` / `PREPARING` / `SHIPPED`);
 *  2. the order must hold at least one own line (else NOT_FOUND — a foreign
 *     order must not be distinguishable from an unknown one);
 *  3. the line must be one of the seller's OWN lines in that order (else
 *     NOT_FOUND — another seller's line and a store-owned line are absent);
 *  4. the move must be an allowed adjacent, one-way transition (else
 *     ILLEGAL_TRANSITION — no skip, no back-edge, no self, nothing after
 *     `SHIPPED`);
 *  5. the write is scoped by `seller_id` AND the `from` status in SQL: a
 *     concurrent move answers CONFLICT and writes nothing.
 *
 * The write touches ONLY that line's `seller_status`: the shared order's
 * status, its history, its tracking code and stock stay exactly as they are.
 */
export async function updateSellerOrderItemStatus(
  repo: CommerceRepository,
  sellerId: string,
  input: { orderId: unknown; itemId: unknown; to: unknown },
): Promise<UpdateSellerOrderItemStatusResult> {
  const orderId = typeof input.orderId === 'string' ? input.orderId.trim() : '';
  const itemId = typeof input.itemId === 'string' ? input.itemId.trim() : '';
  const to = input.to;
  if (!isUuid(orderId) || !isUuid(itemId) || !isSellerOrderItemStatus(to)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'وضعیت درخواستی معتبر نیست.',
    };
  }

  let order: SellerOrderDetail | null;
  try {
    order = await repo.getSellerOrderDetail(sellerId, orderId);
  } catch {
    return { ok: false, code: 'UNEXPECTED', message: SELLER_ORDERS_READ_FAILED_MESSAGE };
  }
  if (order === null) {
    return { ok: false, code: 'NOT_FOUND', message: 'سفارش پیدا نشد.' };
  }
  const item = order.items.find((entry) => entry.id === itemId);
  if (item === undefined) {
    return { ok: false, code: 'NOT_FOUND', message: 'قلم سفارش پیدا نشد.' };
  }
  if (!canSellerItemTransition(item.sellerStatus, to)) {
    return {
      ok: false,
      code: 'ILLEGAL_TRANSITION',
      message: `تغییر وضعیت از «${SELLER_ORDER_ITEM_STATUS_LABELS[item.sellerStatus]}» به «${SELLER_ORDER_ITEM_STATUS_LABELS[to]}» مجاز نیست.`,
    };
  }

  let written: SellerItemStatusWriteResult;
  try {
    written = await repo.updateSellerOrderItemStatus(
      sellerId,
      orderId,
      itemId,
      item.sellerStatus,
      to,
    );
  } catch {
    return {
      ok: false,
      code: 'UNEXPECTED',
      message: SELLER_ITEM_STATUS_UPDATE_FAILED_MESSAGE,
    };
  }
  if (written.ok) {
    return { ok: true, orderId, itemId, status: to };
  }
  if (written.reason === 'STALE') {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'وضعیت این قلم هم‌زمان تغییر کرد؛ صفحه را دوباره بخوانید.',
    };
  }
  return { ok: false, code: 'NOT_FOUND', message: 'قلم سفارش پیدا نشد.' };
}
