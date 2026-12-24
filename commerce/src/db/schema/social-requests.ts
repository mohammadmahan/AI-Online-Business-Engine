import { sql } from 'drizzle-orm';
import {
  check,
  index,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { products } from './catalog';
import { sellerSocialRequestStatus, socialChannel } from './enums';
import { commerce } from './schema';
import { sellers } from './sellers';

/**
 * D-205 Phase 4 — the seller's request to publish ONE of their own products on
 * the store's Telegram channel.
 *
 * The request is the seller's ONLY social write: it is a review item for the
 * owner, separate from the admin-edited `social_drafts` row and the publish
 * queue (`social_publish_jobs`). A seller never publishes directly — the
 * request has three states only (PENDING → APPROVED | REJECTED) and it carries
 * NO publication state: what the seller sees about publication is DERIVED from
 * the existing draft/job rows (`@/lib/seller-social`).
 *
 * Phase 4 is Telegram-only: the channel check pins `TELEGRAM`, so Instagram (or
 * any later channel) cannot gain a seller path without a migration. One PENDING
 * request per (seller, product, channel) is enforced by the partial unique
 * index; the rejected row stays as audit and a later request is a new row.
 *
 * Approval creates or reuses only the existing TELEGRAM `social_drafts` row
 * (the admin workspace then stages, approves and schedules as before); the
 * request never creates a `social_publish_jobs` row. `reviewed_by` is the
 * owner's admin username and is NULL exactly while the row is PENDING, mirroring
 * `product_approvals`.
 */
export const sellerSocialRequests = commerce.table(
  'seller_social_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sellerId: uuid('seller_id')
      .notNull()
      .references(() => sellers.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    /** Phase 4 is Telegram-only (the check below enforces it). */
    channel: socialChannel('channel').notNull().default('TELEGRAM'),
    status: sellerSocialRequestStatus('status').notNull().default('PENDING'),
    /** The owner's admin username; NULL exactly while PENDING. */
    reviewedBy: varchar('reviewed_by', { length: 255 }),
    /** When the owner decided the request; NULL exactly while PENDING. */
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    /** The owner's rejection reason: required (1..1000 chars) exactly when REJECTED. */
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('seller_social_requests_seller_created_idx').on(table.sellerId, table.createdAt),
    index('seller_social_requests_product_channel_idx').on(table.productId, table.channel),
    index('seller_social_requests_status_idx').on(table.status),
    // Phase 4 admits Telegram requests only.
    check('seller_social_requests_channel_telegram', sql`${table.channel} = 'TELEGRAM'`),
    // `reviewed_by` and `reviewed_at` move together, and only off PENDING.
    check(
      'seller_social_requests_review_consistent',
      sql`(${table.status} = 'PENDING' and ${table.reviewedBy} is null and ${table.reviewedAt} is null) or (${table.status} <> 'PENDING' and ${table.reviewedBy} is not null and ${table.reviewedAt} is not null)`,
    ),
    // A rejection must carry a non-empty reason within the shared 1..1000 bound.
    check(
      'seller_social_requests_rejection_reason',
      sql`${table.status} <> 'REJECTED' or (${table.reason} is not null and btrim(${table.reason}) <> '' and char_length(${table.reason}) <= 1000)`,
    ),
    // ONE pending request per seller, product and channel: a double submit
    // cannot open two review items for the same product (the second insert is
    // refused). A decided row no longer occupies the slot.
    uniqueIndex('seller_social_requests_one_pending')
      .on(table.sellerId, table.productId, table.channel)
      .where(sql`${table.status} = 'PENDING'`),
  ],
);
