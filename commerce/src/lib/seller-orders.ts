/**
 * D-205 Phase 3 — the seller's order rules, as a PURE module.
 *
 * One place states the seller-facing status of an order LINE (never the shared
 * order):
 *  - the closed vocabulary `NEW` / `PREPARING` / `SHIPPED` is the approved one
 *    (D-205 Phase 3 amendment). The database enum is the authority
 *    (`order_item_seller_status`), and `seller-orders.test.ts` asserts the two
 *    lists are identical, so a migration that adds a state cannot leave the
 *    page unable to show it;
 *  - the allowed transitions are one-way and adjacent-step only — `NEW →
 *    PREPARING`, `PREPARING → SHIPPED` — with `SHIPPED` terminal for the
 *    seller. No back-edge, no self-transition, no skipping, and the seller
 *    never sets an order-level status;
 *  - changing a line's status never moves the shared order: no
 *    `orders.status`, no `order_status_history` row, no `orders.tracking_code`
 *    and no stock movement (D-205 Phase 3 amendment §1).
 *
 * The Persian UI labels for the three states are OD-P3-1 (an open owner
 * decision), so none is invented here: the pages show the approved canonical
 * code (`NEW` / `PREPARING` / `SHIPPED`) with the project's Latin machine-code
 * style until the owner approves labels.
 */

export const SELLER_ORDER_ITEM_STATUSES = ['NEW', 'PREPARING', 'SHIPPED'] as const;

export type SellerOrderItemStatus = (typeof SELLER_ORDER_ITEM_STATUSES)[number];

/**
 * The allowed seller-facing transitions: one-way, adjacent step only.
 * `SHIPPED` is terminal for the seller (delivery, return and refund are
 * order-level facts and are not seller transitions).
 */
export const SELLER_ITEM_TRANSITIONS: Record<
  SellerOrderItemStatus,
  SellerOrderItemStatus[]
> = {
  NEW: ['PREPARING'],
  PREPARING: ['SHIPPED'],
  SHIPPED: [],
};

export function isSellerOrderItemStatus(value: unknown): value is SellerOrderItemStatus {
  return (
    typeof value === 'string' &&
    (SELLER_ORDER_ITEM_STATUSES as readonly string[]).includes(value)
  );
}

export function nextSellerItemStatuses(
  current: SellerOrderItemStatus,
): SellerOrderItemStatus[] {
  return SELLER_ITEM_TRANSITIONS[current] ?? [];
}

export function canSellerItemTransition(
  from: SellerOrderItemStatus,
  to: SellerOrderItemStatus,
): boolean {
  return nextSellerItemStatuses(from).includes(to);
}

export function isSellerItemTerminal(status: SellerOrderItemStatus): boolean {
  return nextSellerItemStatuses(status).length === 0;
}
