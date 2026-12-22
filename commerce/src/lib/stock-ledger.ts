/**
 * D-198 Milestone 2 — the stock history / restock ledger vocabulary.
 *
 * The ledger is APPEND-ONLY: one row records one quantity change and the stock
 * left after it. The vocabulary is closed so a database enum, a repository
 * write and a merchant-facing screen cannot disagree about what a movement is:
 *
 *  - `RESERVATION` — checkout consumed stock for an order line (negative);
 *  - `CANCEL`      — a cancelled order put its reserved stock back (positive);
 *  - `RETURN`      — a returned parcel put its goods back (positive);
 *  - `MANUAL_ADJUST` — the merchant set a new quantity in the admin grid.
 *
 * `source` is the actor family, mirroring the order audit's own vocabulary:
 * `STOREFRONT`, `MERCHANT_PANEL`, `PAYMENT_CALLBACK` or `SYSTEM`.
 *
 * Order-driven movements carry an `order_id`; the partial unique index on
 * `(order_id, variant_id, movement_kind)` makes a replayed transition a
 * duplicate refusal at the storage layer, not a second stock change.
 *
 * No database, clock, environment or network is imported here: this module is
 * safe for the server, the tests and the UI labels.
 */

export const STOCK_MOVEMENT_KINDS = [
  'RESERVATION',
  'CANCEL',
  'RETURN',
  'MANUAL_ADJUST',
] as const;
export type StockMovementKind = (typeof STOCK_MOVEMENT_KINDS)[number];

export const STOCK_MOVEMENT_SOURCES = [
  'STOREFRONT',
  'MERCHANT_PANEL',
  'PAYMENT_CALLBACK',
  'SYSTEM',
] as const;
export type StockMovementSource = (typeof STOCK_MOVEMENT_SOURCES)[number];

export const STOCK_MOVEMENT_REASONS = {
  CHECKOUT_RESERVATION: 'CHECKOUT_RESERVATION',
  ORDER_CANCELLED: 'ORDER_CANCELLED',
  ORDER_RETURNED: 'ORDER_RETURNED',
  ABANDONED_PENDING_TIMEOUT: 'ABANDONED_PENDING_TIMEOUT',
  MANUAL_ADJUSTMENT: 'MANUAL_ADJUSTMENT',
} as const;
export type StockMovementReason =
  (typeof STOCK_MOVEMENT_REASONS)[keyof typeof STOCK_MOVEMENT_REASONS];

export const STOCK_MOVEMENT_KIND_LABELS: Record<StockMovementKind, string> = {
  RESERVATION: 'رزرو سفارش',
  CANCEL: 'لغو سفارش',
  RETURN: 'مرجوعی',
  MANUAL_ADJUST: 'اصلاح دستی',
};

export const STOCK_MOVEMENT_SOURCE_LABELS: Record<StockMovementSource, string> = {
  STOREFRONT: 'فروشگاه',
  MERCHANT_PANEL: 'پنل مدیریت',
  PAYMENT_CALLBACK: 'بازگشت پرداخت',
  SYSTEM: 'سامانه',
};

export const STOCK_MOVEMENT_REASON_LABELS: Record<StockMovementReason, string> = {
  CHECKOUT_RESERVATION: 'رزرو هنگام ثبت سفارش',
  ORDER_CANCELLED: 'بازگشت موجودی با لغو سفارش',
  ORDER_RETURNED: 'بازگشت موجودی با مرجوعی',
  ABANDONED_PENDING_TIMEOUT: 'لغو خودکار سفارش رهاشده',
  MANUAL_ADJUSTMENT: 'اصلاح دستی در پنل موجودی',
};

export const STOCK_MOVEMENT_KIND_TONES: Record<
  StockMovementKind,
  'neutral' | 'warning' | 'success'
> = {
  RESERVATION: 'warning',
  CANCEL: 'success',
  RETURN: 'success',
  MANUAL_ADJUST: 'neutral',
};

export function isStockMovementKind(value: unknown): value is StockMovementKind {
  return (
    typeof value === 'string' &&
    (STOCK_MOVEMENT_KINDS as readonly string[]).includes(value)
  );
}

export function isStockMovementSource(value: unknown): value is StockMovementSource {
  return (
    typeof value === 'string' &&
    (STOCK_MOVEMENT_SOURCES as readonly string[]).includes(value)
  );
}

/**
 * The order-driven movement kind a restocking transition writes, or `null` when
 * the target status does not move stock. The repository uses this one rule for
 * both the quantity update and its ledger row.
 */
export function stockMovementKindForRestock(
  status: string,
): 'CANCEL' | 'RETURN' | null {
  if (status === 'CANCELLED') {
    return 'CANCEL';
  }
  if (status === 'RETURNED') {
    return 'RETURN';
  }
  return null;
}

/** A known reason's Persian label, or the stored token unchanged. */
export function stockMovementReasonLabel(reason: string): string {
  return (STOCK_MOVEMENT_REASON_LABELS as Record<string, string>)[reason] ?? reason;
}

/** A known source's Persian label, or the stored token unchanged. */
export function stockMovementSourceLabel(source: string): string {
  return (STOCK_MOVEMENT_SOURCE_LABELS as Record<string, string>)[source] ?? source;
}
