import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { sellerPayoutStatus, sellerStatus, userRole } from './enums';
import { commerce } from './schema';

/**
 * D-205 Phase 0 — seller identity (`users` + `sellers`) and payouts.
 *
 * Why a `users` table exists at all: the plan names `sellers.user_id` as an FK
 * to `users` and adds a `SELLER` role — but until Phase 0 the commerce track
 * had no user table at all (the single merchant admin is environment-based,
 * `src/server/auth/admin-auth.ts`). This is the smallest table that gives that
 * FK a real target and the role a real column: one row per seller login
 * identity, phone + scrypt hash, `role = SELLER`. The environment-based admin
 * identity is untouched and is not migrated here.
 *
 * One seller account = one shop: `sellers.user_id` is UNIQUE. A seller's shop
 * row carries the shop profile, its `seller_status` and an OPTIONAL individual
 * commission percent (0..100, NULL = no override, so the global default in
 * `@/lib/seller-settlements` applies). Products and order items point at
 * `sellers.id` through a NULLABLE `seller_id`: NULL means the store's own row
 * (the existing 7 PUBLISHED products stay NULL and untouched).
 */

/** The seller login identity: phone + scrypt hash + the SELLER role. */
export const users = commerce.table('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  role: userRole('role').notNull().default('SELLER'),
  /** Normalised Iranian mobile (`09…`); the login identity, unique. */
  phone: varchar('phone', { length: 32 }).notNull().unique(),
  /** `scrypt:N:r:p:saltHex:keyHex` (see `hashSellerPassword`). */
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** The seller's shop: one per login account, PENDING until the owner approves. */
export const sellers = commerce.table(
  'sellers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'restrict' }),
    shopName: varchar('shop_name', { length: 255 }).notNull(),
    /** Storefront/panel shop slug; unique latin lowercase. */
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    /** The shop's contact phone (the login phone at creation). */
    phone: varchar('phone', { length: 32 }).notNull(),
    status: sellerStatus('status').notNull().default('PENDING'),
    /**
     * Optional individual commission override (whole percent 0..100).
     * NULL = no override: the global default commission applies. Only FUTURE
     * settlement snapshots use this value; existing snapshots keep the rate
     * stored on `seller_settlements.commission_rate_percent`.
     */
    commissionPercent: integer('commission_percent'),
    /**
     * D-205 Phase 1 — the shop profile the seller edits in `/seller/onboarding`.
     *
     * All four are NULLABLE: every row created before Phase 1 (and every seller
     * who has not completed the profile yet) keeps NULL, and the panel shows
     * the safe empty state instead of a fabricated value. `image_path` +
     * `image_url` are a stored media reference (the check below keeps them
     * both absent or both present); the URL is validated against the configured
     * media prefix by `validateStoredImageReference` before it is written.
     */
    description: text('description'),
    address: text('address'),
    imagePath: text('image_path'),
    imageUrl: text('image_url'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('sellers_status_idx').on(table.status),
    check(
      'sellers_commission_percent_range',
      sql`${table.commissionPercent} >= 0 and ${table.commissionPercent} <= 100`,
    ),
    check(
      'sellers_image_reference_complete',
      sql`(${table.imagePath} is null and ${table.imageUrl} is null) or (${table.imagePath} is not null and ${table.imagePath} <> '' and ${table.imageUrl} is not null and ${table.imageUrl} <> '')`,
    ),
  ],
);

/**
 * D-205 Phase 0 — a seller's payout request against their own sales.
 *
 * Money is integer Toman (D-010) and positive. The owner approves and records
 * payment later (`/admin/payouts`); Phase 0 only creates the table.
 */
export const sellerPayouts = commerce.table(
  'seller_payouts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sellerId: uuid('seller_id')
      .notNull()
      .references(() => sellers.id, { onDelete: 'cascade' }),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    status: sellerPayoutStatus('status').notNull().default('REQUESTED'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('seller_payouts_seller_id_idx').on(table.sellerId),
    check('seller_payouts_amount_positive', sql`${table.amount} > 0`),
  ],
);
