import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool, type PoolClient } from 'pg';

import { createCommerceDb, type CommerceDb } from '@/db';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository, SellerSettlementRecord } from '@/server/repository';
import { createPostgresRepository } from '@/server/repository';
import {
  completeSellerPayoutRequest,
  createSellerPayoutRequest,
  listAdminSellerPayoutRequests,
  listSellerOwnPayoutRequests,
  rejectSellerPayoutRequest,
} from '@/server/services/seller-payout-requests';
import { markSellerSettlementPaid } from '@/server/services/seller-settlements';

/**
 * D-205 Phase 6 Step 1 — payout requests against REAL PostgreSQL.
 *
 * Proves what only the database can: migration 0027's enum, table, checks,
 * composite (settlement_id, seller_id) FK and partial unique index (one
 * REQUIREMENT per settlement, released by rejection); seller-scoped reads;
 * and the single-transaction completion that moves request → COMPLETED and
 * settlement → PAID together, refusing without partial writes when either side
 * is in a wrong state.
 *
 * ISOLATION: this suite DROPS AND RE-MIGRATES its target schema, so it REFUSES
 * the shared harness database `/commerce_smoke`; point COMMERCE_DATABASE_URL at
 * an isolated disposable database on the same loopback instance.
 */

const TARGET_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function skipReason(): string | undefined {
  if (!TARGET_URL) {
    return 'COMMERCE_DATABASE_URL not set — live Phase 6 payout suite skipped (fail-closed)';
  }
  try {
    const target = new URL(TARGET_URL);
    if (!LOOPBACK_HOSTS.has(target.hostname)) {
      return `COMMERCE_DATABASE_URL host "${target.hostname}" is not loopback — refusing a non-local instance`;
    }
    if (target.pathname === '/commerce_smoke') {
      return 'this suite resets its target schema — refusing the shared harness DB `/commerce_smoke`; point COMMERCE_DATABASE_URL at an isolated database';
    }
  } catch {
    return 'COMMERCE_DATABASE_URL is not a parseable URL — skipped';
  }
  return undefined;
}

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const IBAN_A = 'IR820540102680020817909002';
const IBAN_B = 'IR550540102680020817909003';
const ACTOR = 'owner';

describe(
  'D-205 Phase 6 Step 1 — seller payout requests (live PostgreSQL)',
  { skip: skipReason() },
  () => {
    let pool!: Pool;
    let db!: CommerceDb;
    let repo!: CommerceRepository;
    let sellerA = '';
    let sellerB = '';
    let settlementComplete: SellerSettlementRecord;
    let settlementReject: SellerSettlementRecord;
    let settlementPending: SellerSettlementRecord;
    let settlementB: SellerSettlementRecord;

    async function createSettlement(
      sellerId: string,
      periodStart: string,
      grossAmount: number,
      approve: boolean,
    ): Promise<SellerSettlementRecord> {
      const created = await repo.createSellerSettlementIfAbsent({
        sellerId,
        periodStart: new Date(periodStart),
        periodEnd: new Date(new Date(periodStart).getTime() + 24 * 60 * 60 * 1000),
        grossAmount,
        commissionRatePercent: 10,
        commissionAmount: Math.floor(grossAmount / 10),
        payableAmount: grossAmount - Math.floor(grossAmount / 10),
        currency: 'IRT',
      });
      assert.equal(created.created, true);
      if (!approve) {
        return created.settlement;
      }
      const approved = await repo.approveSellerSettlement(
        created.settlement.id,
        ACTOR,
        new Date('2026-04-10T09:00:00.000Z'),
      );
      assert.ok(approved);
      return approved;
    }

    function snapshot(settlement: SellerSettlementRecord) {
      return {
        id: settlement.id,
        sellerId: settlement.sellerId,
        periodStart: settlement.periodStart.toISOString(),
        periodEnd: settlement.periodEnd.toISOString(),
        grossAmount: settlement.grossAmount,
        commissionRatePercent: settlement.commissionRatePercent,
        commissionAmount: settlement.commissionAmount,
        payableAmount: settlement.payableAmount,
        currency: settlement.currency,
        createdAt: settlement.createdAt.toISOString(),
      };
    }

    async function withSavepoint(
      client: PoolClient,
      action: () => Promise<void>,
    ): Promise<Error> {
      await client.query('savepoint payout_check');
      try {
        await action();
        assert.fail('expected the SQL statement to be refused');
      } catch (error) {
        if (error instanceof assert.AssertionError) {
          throw error;
        }
        await client.query('rollback to savepoint payout_check');
        return error as Error;
      }
    }

    before(async () => {
      const handle = createCommerceDb(TARGET_URL as string);
      pool = handle.pool;
      db = handle.db;
      repo = createPostgresRepository(db);

      await pool.query('drop schema if exists "commerce" cascade');
      const journal = await pool.query<{ schema: string; table: string }>(
        `select schemaname as schema, tablename as table from pg_tables
          where tablename = '__drizzle_migrations' order by schemaname limit 1`,
      );
      const found = journal.rows[0];
      if (found) {
        await pool.query(`delete from "${found.schema}"."${found.table}"`);
      }
      assert.ok(existsSync(`${MIGRATIONS_FOLDER}/meta/_journal.json`));
      await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

      const a = await repo.createSellerAccount({
        phone: '09120009101',
        passwordHash: hashSellerPassword('live-phase6-a'),
        shopName: 'فروشگاه فاز شش الف',
        slug: 'd205p6-shop-a',
      });
      const b = await repo.createSellerAccount({
        phone: '09120009102',
        passwordHash: hashSellerPassword('live-phase6-b'),
        shopName: 'فروشگاه فاز شش ب',
        slug: 'd205p6-shop-b',
      });
      assert.ok(a && b);
      sellerA = a.sellerId;
      sellerB = b.sellerId;

      settlementComplete = await createSettlement(
        sellerA,
        '2026-04-01T00:00:00.000Z',
        1_000_000,
        true,
      );
      settlementReject = await createSettlement(
        sellerA,
        '2026-04-02T00:00:00.000Z',
        1_500_000,
        true,
      );
      settlementPending = await createSettlement(
        sellerA,
        '2026-04-03T00:00:00.000Z',
        500_000,
        false,
      );
      settlementB = await createSettlement(
        sellerB,
        '2026-04-01T00:00:00.000Z',
        2_000_000,
        true,
      );
    });

    after(async () => {
      await pool.end();
    });

    it('applies migration 0027: enum, table, checks, composite FK and one-active unique index', async () => {
      const enumRows = await pool.query<{ labels: string }>(
        `select enum_range(null::commerce.seller_payout_request_status)::text as labels`,
      );
      assert.equal(enumRows.rows[0]?.labels, '{REQUESTED,COMPLETED,REJECTED}');

      const columns = await pool.query<{ column_name: string }>(
        `select column_name from information_schema.columns
          where table_schema = 'commerce' and table_name = 'seller_payout_requests'
          order by column_name`,
      );
      assert.deepEqual(
        columns.rows.map((row) => row.column_name),
        [
          'completed_at',
          'completed_by',
          'created_at',
          'iban',
          'id',
          'note',
          'rejection_reason',
          'reviewed_at',
          'reviewed_by',
          'seller_id',
          'settlement_id',
          'status',
          'updated_at',
        ],
      );

      const client = await pool.connect();
      try {
        await client.query('begin');
        await client.query(
          `insert into commerce.seller_payout_requests (settlement_id, seller_id, iban, note)
           values ($1, $2, $3, $4)`,
          [settlementReject.id, sellerA, IBAN_A, 'توضیح'],
        );

        const duplicate = await withSavepoint(client, async () => {
          await client.query(
            `insert into commerce.seller_payout_requests (settlement_id, seller_id, iban)
             values ($1, $2, $3)`,
            [settlementReject.id, sellerA, IBAN_B],
          );
        });
        assert.equal((duplicate as { code?: string }).code, '23505');
        assert.equal(
          (duplicate as { constraint?: string }).constraint,
          'seller_payout_requests_one_active',
        );

        const wrongSeller = await withSavepoint(client, async () => {
          await client.query(
            `insert into commerce.seller_payout_requests (settlement_id, seller_id, iban)
             values ($1, $2, $3)`,
            [settlementB.id, sellerA, IBAN_A],
          );
        });
        assert.equal((wrongSeller as { code?: string }).code, '23503');
        assert.equal(
          (wrongSeller as { constraint?: string }).constraint,
          'seller_payout_requests_settlement_seller_fk',
        );

        for (const [sql, params] of [
          [
            `insert into commerce.seller_payout_requests (settlement_id, seller_id, iban)
             values ($1, $2, $3)`,
            // Shape-invalid at the DB level (too short); checksum is the service rule.
            [settlementB.id, sellerB, 'IR83054010268002081790900'],
          ],
          [
            `insert into commerce.seller_payout_requests (settlement_id, seller_id, iban, note)
             values ($1, $2, $3, $4)`,
            [settlementB.id, sellerB, IBAN_A, 'ن'.repeat(501)],
          ],
          [
            `insert into commerce.seller_payout_requests
               (settlement_id, seller_id, iban, status, reviewed_by, reviewed_at)
             values ($1, $2, $3, 'REJECTED', 'owner', now())`,
            [settlementB.id, sellerB, IBAN_A],
          ],
          [
            `insert into commerce.seller_payout_requests
               (settlement_id, seller_id, iban, status, completed_by)
             values ($1, $2, $3, 'COMPLETED', 'owner')`,
            [settlementB.id, sellerB, IBAN_A],
          ],
          [
            `insert into commerce.seller_payout_requests
               (settlement_id, seller_id, iban, status, reviewed_by)
             values ($1, $2, $3, 'REQUESTED', 'owner')`,
            [settlementB.id, sellerB, IBAN_A],
          ],
        ] as const) {
          const error = await withSavepoint(client, async () => {
            await client.query(sql, [...params]);
          });
          assert.equal((error as { code?: string }).code, '23514', sql);
        }

        // Rejecting the active request frees the slot for a fresh one.
        await client.query(
          `update commerce.seller_payout_requests
              set status = 'REJECTED', reviewed_by = 'owner', reviewed_at = now(),
                  rejection_reason = 'دلیل رد'
            where settlement_id = $1 and status = 'REQUESTED'`,
          [settlementReject.id],
        );
        await client.query(
          `insert into commerce.seller_payout_requests (settlement_id, seller_id, iban)
           values ($1, $2, $3)`,
          [settlementReject.id, sellerA, IBAN_B],
        );
        await client.query('rollback');
      } catch (error) {
        await client.query('rollback').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    });

    it('creates, rejects and re-requests through the real service + SQL', async () => {
      const created = await createSellerPayoutRequest(repo, {
        sellerId: sellerA,
        settlementId: settlementReject.id,
        iban: 'ir55 0540 1026 8002 0817 9090 03',
        note: '  یادداشت آزمون  ',
      });
      assert.ok(created.ok);
      assert.equal(created.request.status, 'REQUESTED');
      assert.equal(created.request.iban, IBAN_B);
      assert.equal(created.request.note, 'یادداشت آزمون');

      const fromDb = await repo.getSellerPayoutRequestById(created.request.id);
      assert.ok(fromDb);
      assert.equal(fromDb.iban, IBAN_B);
      assert.equal(fromDb.sellerId, sellerA);
      const settlementAfterCreate = await repo.getSellerSettlementById(settlementReject.id);
      assert.equal(settlementAfterCreate?.status, 'APPROVED');

      const duplicate = await createSellerPayoutRequest(repo, {
        sellerId: sellerA,
        settlementId: settlementReject.id,
        iban: IBAN_A,
        note: null,
      });
      assert.equal(duplicate.ok, false);
      assert.equal(duplicate.code, 'CONFLICT');

      const foreign = await createSellerPayoutRequest(repo, {
        sellerId: sellerB,
        settlementId: settlementReject.id,
        iban: IBAN_B,
        note: null,
      });
      assert.equal(foreign.ok, false);
      assert.equal(foreign.code, 'NOT_FOUND');

      const invalidIban = await createSellerPayoutRequest(repo, {
        sellerId: sellerA,
        settlementId: settlementComplete.id,
        iban: 'IR830540102680020817909002',
        note: null,
      });
      assert.equal(invalidIban.ok, false);
      assert.equal(invalidIban.code, 'VALIDATION_ERROR');

      const rejected = await rejectSellerPayoutRequest(repo, {
        requestId: created.request.id,
        reviewedBy: ACTOR,
        reason: '  شبا نیاز به اصلاح دارد  ',
        now: new Date('2026-04-15T09:30:00.000Z'),
      });
      assert.ok(rejected.ok);
      assert.equal(rejected.request.status, 'REJECTED');
      assert.equal(rejected.request.reviewedBy, ACTOR);
      assert.equal(rejected.request.rejectionReason, 'شبا نیاز به اصلاح دارد');
      assert.equal(
        (await repo.getSellerSettlementById(settlementReject.id))?.status,
        'APPROVED',
      );

      const second = await createSellerPayoutRequest(repo, {
        sellerId: sellerA,
        settlementId: settlementReject.id,
        iban: IBAN_A,
        note: 'درخواست دوم',
      });
      assert.ok(second.ok);
      assert.notEqual(second.request.id, created.request.id);

      const rows = await pool.query<{ status: string; iban: string }>(
        `select status::text as status, iban from commerce.seller_payout_requests
          where settlement_id = $1 order by created_at`,
        [settlementReject.id],
      );
      assert.deepEqual(
        rows.rows.map((row) => row.status).sort(),
        ['REJECTED', 'REQUESTED'],
      );
    });

    it('completes request + settlement atomically with audit fields and immutable snapshot', async () => {
      const created = await createSellerPayoutRequest(repo, {
        sellerId: sellerA,
        settlementId: settlementComplete.id,
        iban: IBAN_A,
        note: null,
      });
      assert.ok(created.ok);
      const beforeSnapshot = snapshot(settlementComplete);
      const now = new Date('2026-04-16T11:15:00.000Z');
      const completed = await completeSellerPayoutRequest(repo, {
        requestId: created.request.id,
        completedBy: ACTOR,
        now,
      });
      assert.ok(completed.ok);
      assert.equal(completed.request.status, 'COMPLETED');
      assert.equal(completed.request.completedBy, ACTOR);
      assert.equal(completed.request.completedAt?.toISOString(), now.toISOString());
      assert.equal(completed.settlement.status, 'PAID');
      assert.equal(completed.settlement.paidBy, ACTOR);
      assert.equal(completed.settlement.paidAt?.toISOString(), now.toISOString());
      assert.deepEqual(snapshot(completed.settlement), beforeSnapshot);

      const stored = await pool.query<{
        request_status: string;
        completed_by: string | null;
        completed_at: Date | null;
        settlement_status: string;
        paid_by: string | null;
        paid_at: Date | null;
        gross_amount: string;
        commission_amount: string;
        payable_amount: string;
        commission_rate_percent: number;
      }>(
        `select r.status::text as request_status, r.completed_by, r.completed_at,
                s.status::text as settlement_status, s.paid_by, s.paid_at,
                s.gross_amount::text as gross_amount,
                s.commission_amount::text as commission_amount,
                s.payable_amount::text as payable_amount,
                s.commission_rate_percent
           from commerce.seller_payout_requests r
           join commerce.seller_settlements s on s.id = r.settlement_id
          where r.id = $1`,
        [created.request.id],
      );
      assert.equal(stored.rows[0]?.request_status, 'COMPLETED');
      assert.equal(stored.rows[0]?.completed_by, ACTOR);
      assert.ok(stored.rows[0]?.completed_at);
      assert.equal(stored.rows[0]?.settlement_status, 'PAID');
      assert.equal(stored.rows[0]?.paid_by, ACTOR);
      assert.ok(stored.rows[0]?.paid_at);
      assert.equal(stored.rows[0]?.gross_amount, String(settlementComplete.grossAmount));
      assert.equal(
        stored.rows[0]?.commission_amount,
        String(settlementComplete.commissionAmount),
      );
      assert.equal(stored.rows[0]?.payable_amount, String(settlementComplete.payableAmount));
      assert.equal(stored.rows[0]?.commission_rate_percent, 10);

      // A second completion is refused and writes nothing.
      const replay = await completeSellerPayoutRequest(repo, {
        requestId: created.request.id,
        completedBy: 'other-admin',
      });
      assert.equal(replay.ok, false);
      assert.equal(replay.code, 'ILLEGAL_TRANSITION');
      const afterReplay = await repo.getSellerPayoutRequestById(created.request.id);
      assert.equal(afterReplay?.completedBy, ACTOR);
    });

    it('refuses completion when the settlement is in a wrong state — both rows untouched', async () => {
      const created = await repo.createSellerPayoutRequest({
        settlementId: settlementPending.id,
        sellerId: sellerA,
        iban: IBAN_A,
        note: null,
      });
      assert.ok(created);
      const beforeSettlement = await repo.getSellerSettlementById(settlementPending.id);
      assert.ok(beforeSettlement);
      const beforeRequest = await repo.getSellerPayoutRequestById(created.id);
      assert.ok(beforeRequest);

      const refused = await completeSellerPayoutRequest(repo, {
        requestId: created.id,
        completedBy: ACTOR,
      });
      assert.equal(refused.ok, false);
      assert.equal(refused.code, 'ILLEGAL_TRANSITION');

      const direct = await repo.completeSellerPayoutRequest(
        created.id,
        ACTOR,
        new Date('2026-04-17T12:00:00.000Z'),
      );
      assert.equal(direct, null);

      assert.deepEqual(await repo.getSellerPayoutRequestById(created.id), beforeRequest);
      assert.deepEqual(await repo.getSellerSettlementById(settlementPending.id), beforeSettlement);
      assert.equal(beforeSettlement.status, 'PENDING');
    });

    it('keeps SQL seller isolation and blocks direct mark-paid while a payout request is active', async () => {
      const requestB = await createSellerPayoutRequest(repo, {
        sellerId: sellerB,
        settlementId: settlementB.id,
        iban: IBAN_B,
        note: 'فروشندهٔ ب',
      });
      assert.ok(requestB.ok);

      const ownA = await listSellerOwnPayoutRequests(repo, sellerA);
      const ownB = await listSellerOwnPayoutRequests(repo, sellerB);
      assert.ok(ownA.ok && ownB.ok);
      assert.equal(
        ownA.requests.some((row) => row.id === requestB.request.id),
        false,
      );
      assert.ok(ownA.requests.every((row) => row.sellerId === sellerA));
      assert.deepEqual(ownB.requests.map((row) => row.id), [requestB.request.id]);

      const admin = await listAdminSellerPayoutRequests(repo, [settlementB.id]);
      assert.ok(admin.ok);
      assert.equal(admin.rows.length, 1);
      assert.equal(admin.rows[0]?.sellerShopName, 'فروشگاه فاز شش ب');
      assert.equal(admin.rows[0]?.settlementPayableAmount, settlementB.payableAmount);
      assert.equal(admin.rows[0]?.settlementStatus, 'APPROVED');

      const directPaid = await markSellerSettlementPaid(repo, {
        settlementId: settlementB.id,
        paidBy: ACTOR,
      });
      assert.equal(directPaid.ok, false);
      assert.equal(directPaid.code, 'ILLEGAL_TRANSITION');
      assert.equal(
        (await repo.getSellerSettlementById(settlementB.id))?.status,
        'APPROVED',
      );
      assert.equal(
        (await repo.getSellerPayoutRequestById(requestB.request.id))?.status,
        'REQUESTED',
      );
    });
  },
);
