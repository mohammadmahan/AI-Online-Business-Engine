import { sql } from 'drizzle-orm';
import {
  check,
  index,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { products } from './catalog';
import { productApprovalAction, productApprovalStatus } from './enums';
import { commerce } from './schema';

/**
 * D-205 Phase 0 — the owner's review queue for seller product changes.
 *
 * Plan: `product_approvals id, product_id, action (create/edit_price/edit_stock),
 * status (pending/approved/rejected), reviewed_by, created_at`. One row records
 * one seller request the owner must review; a seller never publishes directly
 * (golden rule in D-205), so every path is
 * `Draft → Pending Approval → Published (with admin approval)`.
 *
 * `product_id` is NOT NULL and cascades with its product: the product row
 * already exists as `DRAFT` while a `CREATE` request waits (the plan's seller
 * flow is "create product → sent for approval"), so the request can always name
 * the row it is about. `reviewed_by` is the owner's admin username (the admin
 * identity is environment-based) and is NULL exactly while the row is PENDING:
 * the check below makes "approved/rejected without a reviewer" impossible.
 */
export const productApprovals = commerce.table(
  'product_approvals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    action: productApprovalAction('action').notNull(),
    status: productApprovalStatus('status').notNull().default('PENDING'),
    reviewedBy: varchar('reviewed_by', { length: 255 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('product_approvals_product_id_idx').on(table.productId),
    index('product_approvals_status_idx').on(table.status),
    check(
      'product_approvals_review_consistent',
      sql`(${table.status} = 'PENDING' and ${table.reviewedBy} is null) or (${table.status} <> 'PENDING' and ${table.reviewedBy} is not null)`,
    ),
  ],
);
