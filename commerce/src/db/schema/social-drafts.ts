import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { products } from './catalog';
import { socialChannel } from './enums';
import { commerce } from './schema';

/**
 * D-197 Phase 2 — the merchant's editable social draft.
 *
 * One row is the working text for ONE product on ONE channel. It is the
 * workspace's own record and is deliberately separate from the queue:
 *
 *  - `commerce.social_publish_jobs` stays the attempt/queue table and carries no
 *    text, so a job still points at the canonical bundle (D-197 Phase 1);
 *  - the draft carries the text the merchant is EDITING, and `revision` is the
 *    unit of approval. An edit bumps `revision` and clears `staged_*` and
 *    `approved_*` in the same UPDATE, so an approval can never come to describe
 *    a version the merchant did not approve (the SQL invariant below expresses
 *    the same rule the service enforces).
 *
 * What is deliberately NOT here: no approval state machine (the canonical
 * M2 lifecycle owns that), no rendered snapshot, no credential, no chat id and
 * no provider response. `staged_bundle_id` is a pointer to the ledger's record,
 * never a copy of it.
 *
 * `(product_id, channel)` is unique: one working draft per product per channel,
 * so the workspace list can never show two rows a merchant cannot tell apart.
 * Two text bodies exist because the canonical bundle pins BOTH channels' text at
 * stage time; the draft's `channel` decides which one a scheduled job sends.
 */
export const socialDrafts = commerce.table(
  'social_drafts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    /** The channel this draft is for; a scheduled job must use exactly this one. */
    channel: socialChannel('channel').notNull(),
    /** Instagram caption, sent verbatim when the channel is Instagram. */
    caption: text('caption').notNull().default(''),
    /** Telegram body, sent verbatim when the channel is Telegram. */
    telegramText: text('telegram_text').notNull().default(''),
    /** Stored without the leading `#`, the shape the bundle contract uses. */
    hashtags: jsonb('hashtags').$type<string[]>().notNull().default([]),
    /** 50..160 characters, the bundle schema's bound. */
    metaDescription: text('meta_description').notNull().default(''),
    seoKeywords: jsonb('seo_keywords').$type<string[]>().notNull().default([]),
    /** Product image ids in publish order (1..10). */
    imageIds: jsonb('image_ids').$type<string[]>().notNull().default([]),
    /** `1:1` / `4:5` / `16:9`, the D-069 closed set. */
    aspectRatio: text('aspect_ratio').notNull().default('4:5'),
    /** Increments on every content edit; the unit of approval. */
    revision: integer('revision').notNull().default(1),
    /** The exact approved-candidate bundle, or NULL when nothing is staged. */
    stagedBundleId: text('staged_bundle_id'),
    /** The slot the staged bundle was built for; the bundle key includes it. */
    stagedSlot: timestamp('staged_slot', { withTimezone: true }),
    /** The revision that produced `staged_bundle_id`. */
    stagedRevision: integer('staged_revision'),
    /** The revision the canonical ledger accepted, or NULL. */
    approvedRevision: integer('approved_revision'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedBy: text('approved_by'),
    createdBy: text('created_by').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('social_drafts_product_channel_unique').on(table.productId, table.channel),
    index('social_drafts_channel_updated_idx').on(table.channel, table.updatedAt),
    // Only the two channels the canonical ledger can publish through.
    check(
      'social_drafts_channel_phase1',
      sql`${table.channel} in ('TELEGRAM', 'INSTAGRAM')`,
    ),
    check('social_drafts_revision_positive', sql`${table.revision} >= 1`),
    check(
      'social_drafts_aspect_ratio_closed',
      sql`${table.aspectRatio} in ('1:1', '4:5', '16:9')`,
    ),
    check('social_drafts_caption_length', sql`char_length(${table.caption}) <= 2200`),
    check(
      'social_drafts_telegram_length',
      sql`char_length(${table.telegramText}) <= 1024`,
    ),
    check(
      'social_drafts_meta_length',
      sql`char_length(${table.metaDescription}) <= 160`,
    ),
    // Staging is all-or-nothing, and it may not point past the current revision.
    check(
      'social_drafts_staging_consistent',
      sql`(${table.stagedBundleId} is null) = (${table.stagedSlot} is null) and (${table.stagedBundleId} is null) = (${table.stagedRevision} is null)`,
    ),
    check(
      'social_drafts_staged_revision_current',
      sql`${table.stagedRevision} is null or ${table.stagedRevision} <= ${table.revision}`,
    ),
    // Approval is a timestamp + revision pair, and it never runs ahead of the text.
    check(
      'social_drafts_approval_consistent',
      sql`(${table.approvedAt} is null) = (${table.approvedRevision} is null)`,
    ),
    check(
      'social_drafts_approved_revision_current',
      sql`${table.approvedRevision} is null or ${table.approvedRevision} <= ${table.revision}`,
    ),
    check(
      'social_drafts_hashtags_is_array',
      sql`jsonb_typeof(${table.hashtags}) = 'array'`,
    ),
    check(
      'social_drafts_seo_keywords_is_array',
      sql`jsonb_typeof(${table.seoKeywords}) = 'array'`,
    ),
    check(
      'social_drafts_image_ids_is_array',
      sql`jsonb_typeof(${table.imageIds}) = 'array'`,
    ),
  ],
);
