import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { sellerSettlementStatus } from './enums';
import { commerce } from './schema';
import { sellers } from './sellers';

/**
 * D-205 Phase 5 — the seller settlement ledger.
 *
 * ONE row per (seller, settlement period): the immutable snapshot of the gross
 * eligible sales, the commission withheld and the seller's payable amount, with
 * the commission rate and currency that produced them. The unique index makes
 * a repeated settlement run idempotent — the second insert is refused/ignored
 * and never rewrites the stored amounts or rate.
 *
 * Why a new table instead of the existing `seller_payouts` (Phase 0):
 *  - `seller_payouts` is a payout-request row (amount + REQUESTED/APPROVED/PAID)
 *    with no period, gross, commission, rate, currency or rejection state; it
 *    is not calculated from eligible sales and is still unused;
 *  - a settlement snapshot has different invariants (period bounds, gross =
 *    commission + payable, review/paid consistency) and its own lifecycle
 *    (`PENDING → APPROVED → PAID | REJECTED`). Leaving `seller_payouts`
 *    untouched keeps Phase 0 behaviour intact.
 *
 * Money is integer Toman (D-010); `currency = 'IRT'` is stored on each row so
 * the unit is auditable even if the panel adds another currency later.
 * `reviewed_by`/`reviewed_at`/`rejection_reason` and `paid_by`/`paid_at` are
 * the structure future admin actions (approve, reject, mark paid) will write;
 * no UI or admin write path is built in this step.
 */
export const sellerSettlements = commerce.table(
  'seller_settlements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sellerId: uuid('seller_id')
      .notNull()
      .references(() => sellers.id, { onDelete: 'cascade' }),
    /** Half-open period `[periodStart, periodEnd)` on `orders.created_at`. */
    periodStart: timestamp('period_start', { withTimezone: true }).notNull(),
    periodEnd: timestamp('period_end', { withTimezone: true }).notNull(),
    /** Sum of eligible own lines' `quantity * unit_price` (integer Toman). */
    grossAmount: bigint('gross_amount', { mode: 'number' }).notNull(),
    /** The commission rate actually used for this snapshot (whole percent). */
    commissionRatePercent: integer('commission_rate_percent').notNull(),
    /** `round(gross * rate / 100)` in integer Toman (round-half-up). */
    commissionAmount: bigint('commission_amount', { mode: 'number' }).notNull(),
    /** `gross - commission`, integer Toman. */
    payableAmount: bigint('payable_amount', { mode: 'number' }).notNull(),
    /** Integer Toman code (`IRT`); the check pins the only unit of this phase. */
    currency: varchar('currency', { length: 3 }).notNull().default('IRT'),
    status: sellerSettlementStatus('status').notNull().default('PENDING'),
    /** The admin username that approved or rejected; NULL while PENDING. */
    reviewedBy: varchar('reviewed_by', { length: 255 }),
    /** When the admin approved or rejected; NULL while PENDING. */
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    /** Required (1..1000 chars) exactly when REJECTED. */
    rejectionReason: text('rejection_reason'),
    /** Recorded when the payout is marked PAID; NULL before PAID. */
    paidBy: varchar('paid_by', { length: 255 }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // One immutable snapshot per seller + period: a duplicate run cannot create
    // a second row (and can never rewrite the first).
    uniqueIndex('seller_settlements_seller_period_unique').on(
      table.sellerId,
      table.periodStart,
      table.periodEnd,
    ),
    // Target of the payout-request composite FK: a request's seller id must
    // equal the linked settlement's seller id (migration 0027).
    uniqueIndex('seller_settlements_id_seller_unique').on(table.id, table.sellerId),
    index('seller_settlements_seller_created_idx').on(table.sellerId, table.createdAt),
    index('seller_settlements_status_idx').on(table.status),
    check(
      'seller_settlements_period_valid',
      sql`${table.periodEnd} > ${table.periodStart}`,
    ),
    check('seller_settlements_gross_non_negative', sql`${table.grossAmount} >= 0`),
    check(
      'seller_settlements_rate_range',
      sql`${table.commissionRatePercent} >= 0 and ${table.commissionRatePercent} <= 100`,
    ),
    check(
      'seller_settlements_commission_non_negative',
      sql`${table.commissionAmount} >= 0`,
    ),
    check(
      'seller_settlements_payable_non_negative',
      sql`${table.payableAmount} >= 0`,
    ),
    check(
      'seller_settlements_amounts_reconcile',
      sql`${table.commissionAmount} + ${table.payableAmount} = ${table.grossAmount}`,
    ),
    check('seller_settlements_currency_irt', sql`${table.currency} = 'IRT'`),
    // The whole review/payout state moves together: PENDING has no decision or
    // payment, APPROVED has a reviewer but no payment, REJECTED adds a reason,
    // and PAID adds payer + timestamp to an approved snapshot.
    check(
      'seller_settlements_status_consistent',
      sql`(${table.status} = 'PENDING' and ${table.reviewedBy} is null and ${table.reviewedAt} is null and ${table.rejectionReason} is null and ${table.paidBy} is null and ${table.paidAt} is null) or (${table.status} = 'APPROVED' and ${table.reviewedBy} is not null and ${table.reviewedAt} is not null and ${table.rejectionReason} is null and ${table.paidBy} is null and ${table.paidAt} is null) or (${table.status} = 'REJECTED' and ${table.reviewedBy} is not null and ${table.reviewedAt} is not null and ${table.rejectionReason} is not null and btrim(${table.rejectionReason}) <> '' and char_length(${table.rejectionReason}) <= 1000 and ${table.paidBy} is null and ${table.paidAt} is null) or (${table.status} = 'PAID' and ${table.reviewedBy} is not null and ${table.reviewedAt} is not null and ${table.rejectionReason} is null and ${table.paidBy} is not null and ${table.paidAt} is not null)`,
    ),
  ],
);
