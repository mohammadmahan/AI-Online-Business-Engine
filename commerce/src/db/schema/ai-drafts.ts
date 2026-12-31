import { sql } from 'drizzle-orm';
import { check, index, jsonb, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import type { AiDraftFacts } from '../../lib/ai-draft';
import { products } from './catalog';
import { aiDraftMode, aiDraftStatus } from './enums';
import { commerce } from './schema';

/**
 * Batch-5b — offline-AI drafts awaiting a human decision.
 *
 * Draft-only: the row stores the exact deterministic facts snapshot (the model
 * never writes a fact), the final text, and the honest mode/model provenance.
 * A DRAFT is approved or rejected once; APPROVED and REJECTED are terminal and
 * neither writes any outbox, publish job or scheduler row. No publication
 * consumer exists for this table in Batch-5b.
 */
export const aiDrafts = commerce.table(
  'ai_drafts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    /** Final text (deterministic or validated AI paraphrase). */
    text: text('text').notNull(),
    mode: aiDraftMode('mode').notNull(),
    /** Immutable snapshot of the exact DB display strings, never recalculated. */
    facts: jsonb('facts').$type<AiDraftFacts>().notNull(),
    /** Empty exactly when mode is `deterministic` (no model call made). */
    model: text('model').notNull().default(''),
    status: aiDraftStatus('status').notNull().default('DRAFT'),
    createdBy: text('created_by').notNull(),
    approvedBy: text('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    rejectedBy: text('rejected_by'),
    rejectedAt: timestamp('rejected_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('ai_drafts_product_created_idx').on(table.productId, table.createdAt.desc()),
    index('ai_drafts_status_created_idx').on(table.status, table.createdAt.desc()),
    check('ai_drafts_text_length', sql`char_length(${table.text}) between 1 and 4096`),
    check('ai_drafts_facts_object', sql`jsonb_typeof(${table.facts}) = 'object'`),
    check('ai_drafts_created_by_nonempty', sql`btrim(${table.createdBy}) <> ''`),
    // APPROVED, REJECTED and DRAFT each have exactly their own audit fields.
    check(
      'ai_drafts_decision_fields',
      sql`(${table.status} = 'DRAFT' and ${table.approvedBy} is null and ${table.approvedAt} is null and ${table.rejectedBy} is null and ${table.rejectedAt} is null and ${table.rejectionReason} is null) or (${table.status} = 'APPROVED' and ${table.approvedBy} is not null and btrim(${table.approvedBy}) <> '' and ${table.approvedAt} is not null and ${table.rejectedBy} is null and ${table.rejectedAt} is null and ${table.rejectionReason} is null) or (${table.status} = 'REJECTED' and ${table.approvedBy} is null and ${table.approvedAt} is null and ${table.rejectedBy} is not null and btrim(${table.rejectedBy}) <> '' and ${table.rejectedAt} is not null and ${table.rejectionReason} is not null and char_length(btrim(${table.rejectionReason})) between 1 and 500)`,
    ),
    check('ai_drafts_updated_after_created', sql`${table.updatedAt} >= ${table.createdAt}`),
    // Provenance honesty: deterministic means no model was called.
    check(
      'ai_drafts_model_honest',
      sql`(${table.mode} = 'deterministic' and ${table.model} = '') or (${table.mode} <> 'deterministic' and btrim(${table.model}) <> '')`,
    ),
  ],
);
