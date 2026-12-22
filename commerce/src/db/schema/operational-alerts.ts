import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import {
  operationalAlertKind,
  operationalAlertSeverity,
  operationalAlertStatus,
} from './enums';
import { commerce } from './schema';

/**
 * D-198 Milestone 2 — durable operational failure alerts.
 *
 * One row is one failure KEY while it is open:
 *
 *  - the failure hooks call `recordOperationalAlert`, which INSERTS an `OPEN`
 *    row or UPDATES the existing open row with the same `dedupe_key`;
 *  - the partial unique index below is the storage rule behind that upsert, so
 *    a race cannot leave two open rows for one key;
 *  - resolving is explicit (`resolveOperationalAlert`), never a side effect of
 *    a later success. Once resolved, a new failure with the same key opens a
 *    new row, because the partial index only covers `OPEN` rows;
 *  - `metadata` is the closed safe-context allow-list from
 *    `@/lib/operational-alert`: no credentials, no secrets, no customer PII
 *    and no raw provider payload.
 *
 * What is deliberately NOT here: no external pager/email/SMS delivery, no
 * automatic resolution rule, no general audit log and no stock ledger.
 */
export const operationalAlerts = commerce.table(
  'operational_alerts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: operationalAlertKind('kind').notNull(),
    severity: operationalAlertSeverity('severity').notNull(),
    /** The failure key; one OPEN row per key (partial unique index below). */
    dedupeKey: varchar('dedupe_key', { length: 200 }).notNull(),
    status: operationalAlertStatus('status').notNull().default('OPEN'),
    /** Safe context only: bounded scalars from a closed key allow-list. */
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    /** How many occurrences this open alert has seen (first write is 1). */
    occurrences: integer('occurrences').notNull().default(1),
    /** The latest failure occurrence, moved only while the alert is OPEN. */
    lastOccurredAt: timestamp('last_occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    /** Set exactly when `status` is `RESOLVED` (the check below). */
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (table) => [
    // One OPEN alert per failure key; resolved rows leave the index so a later
    // occurrence opens a fresh row instead of reopening history.
    uniqueIndex('operational_alerts_open_dedupe_key_unique')
      .on(table.dedupeKey)
      .where(sql`${table.status} = 'OPEN'`),
    index('operational_alerts_open_last_occurred_idx').on(
      table.status,
      table.lastOccurredAt,
    ),
    check(
      'operational_alerts_dedupe_key_length',
      sql`char_length(${table.dedupeKey}) between 1 and 200`,
    ),
    check('operational_alerts_occurrences_positive', sql`${table.occurrences} >= 1`),
    check(
      'operational_alerts_resolution_consistent',
      sql`(${table.status} = 'RESOLVED') = (${table.resolvedAt} is not null)`,
    ),
    check(
      'operational_alerts_metadata_is_object',
      sql`jsonb_typeof(${table.metadata}) = 'object'`,
    ),
  ],
);
