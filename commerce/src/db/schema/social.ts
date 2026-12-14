import { sql } from 'drizzle-orm';
import { check, index, jsonb, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { socialChannel, socialPostStatus } from './enums';
import { products } from './catalog';
import { commerce } from './schema';

/**
 * B7 social publishing — the LOCAL social outbox.
 *
 * Why a queue and not a publisher call: the B7 engine is deterministic and
 * offline. It formats a post; it does not know an Instagram or Telegram
 * credential and must never reach the network (D-176/D-181). The row is the
 * hand-off point for a future publisher, exactly like `notification_outbox` is
 * for SMS — but here the only publisher that exists is a local mock, so a row
 * can reach `SENT_MOCK` and nothing claims a real delivery.
 *
 * Why `(product_id, channel)` is unique: applying copy to the same product
 * twice must update the two rows the merchant already has, not grow a new pair
 * on every click. The queue is "the current post per channel" until a real
 * publisher exists.
 *
 * What is deliberately NOT here:
 *  - NO credentials and NO account ids — there is no live channel;
 *  - NO customer or order data — a social post is about the product only;
 *  - NO attempt counter or retry clock — nothing is being delivered.
 */
export const socialPostOutbox = commerce.table(
  'social_post_outbox',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    channel: socialChannel('channel').notNull(),
    status: socialPostStatus('status').notNull().default('DRAFT'),
    /**
     * The exact text a publisher would send, produced by the pure formatter in
     * `@/lib/social-copy`. Stored rather than re-rendered so a queue entry is a
     * snapshot of what the merchant approved.
     */
    content: text('content').notNull(),
    /** Non-secret provenance: source draft, hashtags, alt text, length. */
    payload: jsonb('payload').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    /** Set exactly when `status` is `SENT_MOCK` (the check below). */
    sentAt: timestamp('sent_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('social_post_outbox_product_channel_unique').on(
      table.productId,
      table.channel,
    ),
    index('social_post_outbox_status_created_idx').on(table.status, table.createdAt),
    check(
      'social_post_outbox_content_length',
      sql`char_length(${table.content}) between 1 and 4096`,
    ),
    check(
      'social_post_outbox_delivery_consistent',
      sql`(${table.status} = 'SENT_MOCK') = (${table.sentAt} is not null)`,
    ),
    check(
      'social_post_outbox_payload_is_object',
      sql`jsonb_typeof(${table.payload}) = 'object'`,
    ),
  ],
);
