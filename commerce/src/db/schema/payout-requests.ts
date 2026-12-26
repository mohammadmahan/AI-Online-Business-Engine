import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { sellerPayoutRequestStatus } from './enums';
import { commerce } from './schema';
import { sellerSettlements } from './settlements';
import { sellers } from './sellers';

/**
 * D-205 Phase 6 Step 1 — seller payout requests against APPROVED settlements.
 *
 * A request names ONE settlement and carries the seller id as a snapshot; the
 * composite FK on (settlement_id, seller_id) makes it impossible for a request
 * to point at another seller's settlement. The partial unique index enforces
 * ONE active (REQUESTED) request per settlement: once a request is REJECTED the
 * seller may submit another, and a COMPLETED request is final (the linked
 * settlement becomes PAID in the same transaction).
 *
 * The IBAN is stored canonically (IR + 24 digits) and constrained by format at
 * the storage level as well as by mod-97 validation in the pure rule module.
 * No money moves here: COMPLETED records the actor and timestamp only.
 */
export const sellerPayoutRequests = commerce.table(
  'seller_payout_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    settlementId: uuid('settlement_id').notNull(),
    sellerId: uuid('seller_id')
      .notNull()
      .references(() => sellers.id, { onDelete: 'cascade' }),
    /** Canonical Iranian IBAN (`IR` + 24 digits), validated before insert. */
    iban: varchar('iban', { length: 26 }).notNull(),
    /** Optional seller note (trimmed; NULL when absent), at most 500 chars. */
    note: text('note'),
    status: sellerPayoutRequestStatus('status').notNull().default('REQUESTED'),
    /** Recorded only on REJECTED; NULL while REQUESTED or COMPLETED. */
    reviewedBy: varchar('reviewed_by', { length: 255 }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    /** Required (1..1000 chars) exactly when REJECTED. */
    rejectionReason: text('rejection_reason'),
    /** Recorded only on COMPLETED (the settlement is PAID in the same tx). */
    completedBy: varchar('completed_by', { length: 255 }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // A request can never belong to a different seller than its settlement.
    foreignKey({
      name: 'seller_payout_requests_settlement_seller_fk',
      columns: [table.settlementId, table.sellerId],
      foreignColumns: [sellerSettlements.id, sellerSettlements.sellerId],
    }).onDelete('cascade'),
    // ONE active request per settlement; a rejected request leaves the slot.
    uniqueIndex('seller_payout_requests_one_active')
      .on(table.settlementId)
      .where(sql`${table.status} = 'REQUESTED'`),
    index('seller_payout_requests_settlement_created_idx').on(
      table.settlementId,
      table.createdAt,
    ),
    index('seller_payout_requests_seller_created_idx').on(table.sellerId, table.createdAt),
    index('seller_payout_requests_status_idx').on(table.status),
    check('seller_payout_requests_iban_format', sql`${table.iban} ~ '^IR[0-9]{24}$'`),
    check(
      'seller_payout_requests_note_valid',
      sql`${table.note} is null or (btrim(${table.note}) <> '' and char_length(${table.note}) <= 500)`,
    ),
    // The whole review/completion state moves together: REQUESTED has no
    // decision or completion; REJECTED carries reviewer/time + reason;
    // COMPLETED carries completer/time and no rejection.
    check(
      'seller_payout_requests_status_consistent',
      sql`(${table.status} = 'REQUESTED' and ${table.reviewedBy} is null and ${table.reviewedAt} is null and ${table.rejectionReason} is null and ${table.completedBy} is null and ${table.completedAt} is null) or (${table.status} = 'REJECTED' and ${table.reviewedBy} is not null and ${table.reviewedAt} is not null and ${table.rejectionReason} is not null and btrim(${table.rejectionReason}) <> '' and char_length(${table.rejectionReason}) <= 1000 and ${table.completedBy} is null and ${table.completedAt} is null) or (${table.status} = 'COMPLETED' and ${table.completedBy} is not null and ${table.completedAt} is not null and ${table.reviewedBy} is null and ${table.reviewedAt} is null and ${table.rejectionReason} is null)`,
    ),
  ],
);
