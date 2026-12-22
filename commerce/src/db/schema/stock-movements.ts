import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { productVariants } from './catalog';
import { stockMovementKind, stockMovementSource } from './enums';
import { orders } from './ordering';
import { commerce } from './schema';

/**
 * D-198 Milestone 2 — the stock history / restock ledger.
 *
 * One row is one STOCK CHANGE and is append-only:
 *
 *  - `variant_id` is the stock row that moved;
 *  - `order_id` is present for order-driven movements (reservation, cancel,
 *    return) and NULL for a merchant's manual adjustment;
 *  - `movement_kind` is the closed operation (`RESERVATION`, `CANCEL`,
 *    `RETURN`, `MANUAL_ADJUST`);
 *  - `quantity_delta` is the signed change (`-2` reserved, `+2` returned);
 *  - `resulting_stock` is what the variant held immediately after it;
 *  - `source` is the actor family and `reason` is the stable rule token;
 *  - `created_at` is the unique row timestamp.
 *
 * The partial unique index is the replay guard: one reservation, one cancel
 * and one return per order line can ever be posted, no matter how often a
 * transition is replayed or two sweeps race. A manual adjustment has no order
 * id, so the merchant may adjust the same variant as often as needed.
 *
 * Writes live INSIDE the same transaction as the stock update they describe,
 * so the ledger and the quantity can never commit apart. Resolving an order
 * that is later deleted keeps the ledger row (`order_id` becomes NULL) because
 * a history is append-only; deleting a variant with history is restricted.
 */
export const stockMovements = commerce.table(
  'stock_movements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    movementKind: stockMovementKind('movement_kind').notNull(),
    quantityDelta: integer('quantity_delta').notNull(),
    resultingStock: integer('resulting_stock').notNull(),
    source: stockMovementSource('source').notNull(),
    reason: varchar('reason', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // One reservation, one cancel and one return per order line, even under a
    // replayed transition or two racing writers.
    uniqueIndex('stock_movements_order_driven_unique')
      .on(table.orderId, table.variantId, table.movementKind)
      .where(
        sql`${table.orderId} is not null and ${table.movementKind} in ('RESERVATION', 'CANCEL', 'RETURN')`,
      ),
    index('stock_movements_variant_created_idx').on(table.variantId, table.createdAt),
    index('stock_movements_order_created_idx').on(table.orderId, table.createdAt),
    index('stock_movements_created_idx').on(table.createdAt),
    check(
      'stock_movements_resulting_stock_non_negative',
      sql`${table.resultingStock} >= 0`,
    ),
    check(
      'stock_movements_quantity_delta_non_zero',
      sql`${table.quantityDelta} <> 0`,
    ),
    check(
      'stock_movements_reason_length',
      sql`char_length(${table.reason}) between 1 and 64`,
    ),
  ],
);
