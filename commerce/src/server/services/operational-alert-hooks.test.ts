import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';

import type { ProductCreatePayload } from '@/contracts/catalog';
import type { CheckoutDraft } from '@/contracts/storefront';
import {
  ORDER_CONFIRMED_KIND,
  SMS_CHANNEL,
  orderReference,
} from '@/lib/notification-rules';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import { buildIdempotencyKey } from '@/lib/social-schedule';
import { mockPaymentGateway } from '@/server/payments/gateway';
import { ZARINPAL_PROVIDER } from '@/server/payments/zarinpal';
import { dispatchNotifications } from '@/server/notifications/dispatcher';
import type { SmsMessage, SmsSendResult } from '@/server/notifications/sms';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import { placeCheckoutOrder } from '@/server/services/checkout';
import {
  MERCHANT_TRANSITION,
  transitionOrder,
} from '@/server/services/orders';
import { handleZarinPalCallback } from '@/server/services/payment-callback';
import { applyPaymentCallback } from '@/server/services/payment-webhook';
import { createProduct } from '@/server/services/products';
import { retrySocialPublication } from '@/server/services/social-schedule';
import { runDueSocialJobs } from '@/server/services/social-job-worker';
import { resolveOperationalAlert } from '@/server/services/operational-alerts';

/**
 * D-198 Milestone 2 — the three connected failure hooks.
 *
 * Every test drives the REAL service path on the in-memory repository and then
 * reads the alert through the repository. The assertions pin:
 *
 *  - only the stated failures create alerts (no transient retry, no success);
 *  - the dedupe key and safe metadata are the pure builders' values;
 *  - a second occurrence updates the same open alert instead of adding a row;
 *  - a later success never resolves an alert automatically;
 *  - a throwing alert write never changes the primary failure outcome.
 */

let fixtureSequence = 0;

const DUE = new Date('2026-12-20T08:00:00.000Z');
const NOW = new Date('2026-12-20T09:00:00.000Z');
const T0 = new Date('2026-12-21T09:00:00.000Z');
const minutes = (count: number) => new Date(T0.getTime() + count * 60_000);

function productPayload(slug: string): ProductCreatePayload {
  return {
    categoryId: 'cat-1',
    title: 'مانتو کتان هشدار',
    slug,
    basePrice: 1_500_000,
    discountPrice: null,
    descriptionRaw: 'مانتو کتان برای آزمون هشدار عملیاتی.',
    descriptionHtml: '<p>مانتو کتان</p>',
    fabricType: 'کتان',
    season: 'تابستان',
    status: 'PUBLISHED',
    variants: [
      {
        sku: `${slug}-M`,
        colorName: 'مشکی',
        colorHex: '#111111',
        size: 'M',
        stockQuantity: 5,
      },
    ],
    images: [],
  };
}

function checkoutDraft(variantId: string): CheckoutDraft {
  return {
    customer: {
      fullName: 'زهرا محمدی',
      phoneNumber: '09123456789',
      address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
      postalCode: '1999999999',
    },
    couponCode: null,
    shippingMethodId: DEFAULT_SHIPPING_METHOD_ID,
    lines: [{ variantId, quantity: 1 }],
    idempotencyKey: randomUUID(),
  };
}

async function seedProduct(repository: CommerceRepository): Promise<string> {
  fixtureSequence += 1;
  const created = await createProduct(
    repository,
    productPayload(`alert-hook-${fixtureSequence}`),
  );
  assert.equal(created.ok, true, JSON.stringify(created));
  if (!created.ok) {
    throw new Error('fixture product refused');
  }
  return created.productId;
}

async function seedOrder(
  repository: CommerceRepository,
): Promise<{ orderId: string; variantId: string }> {
  fixtureSequence += 1;
  const created = await createProduct(
    repository,
    productPayload(`alert-order-${fixtureSequence}`),
  );
  assert.equal(created.ok, true, JSON.stringify(created));
  if (!created.ok) {
    throw new Error('fixture product refused');
  }
  const variantId = created.variantIds[0] as string;
  const placed = await placeCheckoutOrder(
    repository,
    mockPaymentGateway,
    checkoutDraft(variantId),
  );
  assert.equal(placed.ok, true, JSON.stringify(placed));
  if (!placed.ok) {
    throw new Error('fixture order refused');
  }
  return { orderId: placed.orderId, variantId };
}

function failingDispatch(reason = 'telegram: 403 raw-provider-secret') {
  return async () => ({ status: 'FAILED' as const, error: reason });
}

function scriptedSmsChannel(results: SmsSendResult[]) {
  const calls: Array<{ to: string; body: string }> = [];
  const channel = {
    id: 'mock' as const,
    mode: 'MOCK' as const,
    async send(message: SmsMessage): Promise<SmsSendResult> {
      calls.push({ to: message.to, body: message.body });
      return (
        results.shift() ?? {
          ok: true as const,
          providerMessageId: 'SCRIPTED-ALERT-1',
        }
      );
    },
  };
  return { calls, channel };
}

describe('D-198 operational alerts — social job dead-letter hook', () => {
  it('alerts only when the job dead-letters, dedupes a second dead-letter and keeps safe context', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const jobId = randomUUID();
    const created = await repository.createSocialPublishJob({
      id: jobId,
      productId,
      channel: 'TELEGRAM',
      scheduledAt: DUE,
      repeatCount: 1,
      intervalHours: null,
      idempotencyKey: buildIdempotencyKey(jobId, 1, DUE),
    });
    assert.equal(created.status, 'PENDING');

    let clock = NOW;
    const failing = failingDispatch();
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const report = await runDueSocialJobs(repository, { now: clock, dispatch: failing });
      assert.equal(report.retried, 1);
      assert.equal(report.deadLettered, 0);
      assert.equal((await repository.countOpenOperationalAlerts()), 0);
      const row = await repository.getSocialPublishJob(jobId);
      assert.ok(row);
      clock = new Date(row.scheduledAt.getTime());
    }

    const third = await runDueSocialJobs(repository, { now: clock, dispatch: failing });
    assert.equal(third.deadLettered, 1);
    assert.equal(third.lost, 0);

    const alerts = await repository.listOpenOperationalAlerts(5);
    assert.equal(alerts.length, 1);
    const alert = alerts[0];
    assert.ok(alert);
    assert.equal(alert.kind, 'SOCIAL_JOB_DEAD_LETTER');
    assert.equal(alert.severity, 'WARNING');
    assert.equal(alert.dedupeKey, `social-job:${jobId}`);
    assert.equal(alert.status, 'OPEN');
    assert.equal(alert.occurrences, 1);
    assert.deepEqual(alert.metadata, {
      jobId,
      productId,
      channel: 'TELEGRAM',
      attempts: 3,
      failureCode: 'DEAD_LETTER',
    });
    assert.equal(JSON.stringify(alert).includes('raw-provider-secret'), false);
    assert.equal(JSON.stringify(alert).includes('lastError'), false);

    // The merchant retries, the job spends its budget again and dead-letters
    // again while the alert is still open: ONE row, occurrences 2.
    const retried = await retrySocialPublication(repository, jobId, clock);
    assert.equal(retried.ok, true);
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const report = await runDueSocialJobs(repository, { now: clock, dispatch: failing });
      if (attempt < 3) {
        assert.equal(report.retried, 1);
        const row = await repository.getSocialPublishJob(jobId);
        assert.ok(row);
        clock = new Date(row.scheduledAt.getTime());
      } else {
        assert.equal(report.deadLettered, 1);
      }
    }

    const after = await repository.listOpenOperationalAlerts(5);
    assert.equal(after.length, 1);
    assert.equal(after[0]?.id, alert.id);
    assert.equal(after[0]?.occurrences, 2);
  });

  it('keeps the dead-letter outcome when the alert store throws', async () => {
    const base = createMemoryRepository();
    const productId = await seedProduct(base);
    const jobId = randomUUID();
    await base.createSocialPublishJob({
      id: jobId,
      productId,
      channel: 'TELEGRAM',
      scheduledAt: DUE,
      repeatCount: 1,
      intervalHours: null,
      idempotencyKey: buildIdempotencyKey(jobId, 1, DUE),
    });
    const failingRepository: CommerceRepository = {
      ...base,
      async recordOperationalAlert() {
        throw new Error('alert table unavailable');
      },
    };

    let clock = NOW;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const report = await runDueSocialJobs(failingRepository, {
        now: clock,
        dispatch: failingDispatch(),
      });
      if (attempt < 3) {
        const row = await base.getSocialPublishJob(jobId);
        assert.ok(row);
        clock = new Date(row.scheduledAt.getTime());
      } else {
        assert.equal(report.deadLettered, 1);
        assert.equal(report.lost, 0);
      }
    }
    assert.equal((await base.getSocialPublishJob(jobId))?.status, 'DEAD_LETTER');
  });
});

describe('D-198 operational alerts — notification terminal failure hook', () => {
  it('alerts a permanent refusal and never a transient retry or a success', async () => {
    const repository = createMemoryRepository();
    const { orderId } = await seedOrder(repository);
    const paid = await applyPaymentCallback(repository, {
      orderId,
      status: 'PAID',
      reference: 'ZP-REF-ALERT-1',
    });
    assert.equal(paid.ok, true);

    const [notification] = await repository.listOrderNotifications(orderId);
    assert.ok(notification);
    assert.equal(notification.status, 'PENDING');

    const transient = scriptedSmsChannel([
      { ok: false, code: 'provider_unavailable', retryable: true },
      { ok: true, providerMessageId: 'SMS-ALERT-1' },
    ]);
    const first = await dispatchNotifications(repository, transient.channel, {
      now: () => T0,
    });
    assert.deepEqual(first, { claimed: 1, sent: 0, retried: 1, failed: 0, skipped: 0 });
    assert.equal(await repository.countOpenOperationalAlerts(), 0);

    const second = await dispatchNotifications(repository, transient.channel, {
      now: () => minutes(2),
    });
    assert.deepEqual(second, { claimed: 1, sent: 1, retried: 0, failed: 0, skipped: 0 });
    assert.equal(await repository.countOpenOperationalAlerts(), 0);

    const other = await seedOrder(repository);
    await applyPaymentCallback(repository, {
      orderId: other.orderId,
      status: 'PAID',
      reference: 'ZP-REF-ALERT-2',
    });
    const [otherNotification] = await repository.listOrderNotifications(other.orderId);
    assert.ok(otherNotification);

    const permanent = scriptedSmsChannel([
      { ok: false, code: 'invalid_recipient', retryable: false },
    ]);
    const failed = await dispatchNotifications(repository, permanent.channel, {
      now: () => T0,
    });
    assert.deepEqual(failed, { claimed: 1, sent: 0, retried: 0, failed: 1, skipped: 0 });

    const alerts = await repository.listOpenOperationalAlerts(5);
    assert.equal(alerts.length, 1);
    const alert = alerts[0];
    assert.ok(alert);
    assert.equal(alert.kind, 'NOTIFICATION_DELIVERY_FAILED');
    assert.equal(alert.severity, 'ERROR');
    assert.equal(
      alert.dedupeKey,
      `notification:${otherNotification.id}:invalid_recipient`,
    );
    assert.deepEqual(alert.metadata, {
      notificationId: otherNotification.id,
      orderId: other.orderId,
      channel: SMS_CHANNEL,
      attempts: 1,
      failureCode: 'invalid_recipient',
    });
    assert.equal(JSON.stringify(alert).includes('09123456789'), false);
    assert.equal(JSON.stringify(alert).includes(orderReference(other.orderId)), false);
    assert.equal(JSON.stringify(alert).includes('سفارش'), false);
  });

  it('alerts when the attempt budget is spent', async () => {
    const repository = createMemoryRepository();
    const { orderId } = await seedOrder(repository);
    await applyPaymentCallback(repository, {
      orderId,
      status: 'PAID',
      reference: 'ZP-REF-ALERT-3',
    });
    const channel = scriptedSmsChannel([
      { ok: false, code: 'provider_unavailable', retryable: true },
      { ok: false, code: 'provider_unavailable', retryable: true },
      { ok: false, code: 'provider_unavailable', retryable: true },
    ]);
    assert.equal(
      (await dispatchNotifications(repository, channel.channel, { now: () => T0 })).retried,
      1,
    );
    assert.equal(
      (await dispatchNotifications(repository, channel.channel, { now: () => minutes(2) }))
        .retried,
      1,
    );
    assert.equal(await repository.countOpenOperationalAlerts(), 0);

    const last = await dispatchNotifications(repository, channel.channel, {
      now: () => minutes(10),
    });
    assert.equal(last.failed, 1);
    const alerts = await repository.listOpenOperationalAlerts(5);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0]?.metadata.failureCode, 'provider_unavailable');
    assert.equal(alerts[0]?.metadata.attempts, 3);
  });

  it('alerts a pre-send permanent refusal such as an unusable recipient', async () => {
    const orderId = '00000000-0000-4000-8000-000000000201';
    const repository = createMemoryRepository({
      orders: [
        {
          id: orderId,
          customerName: 'مشتری بدون شماره',
          customerPhone: 'user-42-sms',
          postalCode: '1999999999',
          status: 'PENDING',
          totalAmount: 900_000,
          discountAmount: 0,
          shippingAmount: 0,
          trackingCode: null,
          shippingAddress: 'تهران',
          paymentRefId: null,
          createdAt: new Date('2026-12-01T00:00:00.000Z'),
          items: [
            {
              sku: 'no-phone-M',
              productTitle: 'مانتو',
              size: 'M',
              colorName: 'مشکی',
              quantity: 1,
              unitPrice: 900_000,
            },
          ],
        },
      ],
    });
    const moved = await transitionOrder(
      repository,
      orderId,
      'PAID',
      MERCHANT_TRANSITION,
      [{ kind: ORDER_CONFIRMED_KIND, channel: SMS_CHANNEL }],
    );
    assert.deepEqual(moved, { ok: true });
    const [notification] = await repository.listOrderNotifications(orderId);
    assert.ok(notification);

    const channel = scriptedSmsChannel([]);
    const report = await dispatchNotifications(repository, channel.channel, {
      now: () => T0,
    });
    assert.deepEqual(report, { claimed: 1, sent: 0, retried: 0, failed: 0, skipped: 1 });
    assert.equal(channel.calls.length, 0);

    const alerts = await repository.listOpenOperationalAlerts(5);
    assert.equal(alerts.length, 1);
    assert.equal(
      alerts[0]?.dedupeKey,
      `notification:${notification.id}:invalid_recipient`,
    );
    assert.equal(alerts[0]?.metadata.failureCode, 'invalid_recipient');
  });

  it('keeps the dispatch failure when the alert write throws', async () => {
    const base = createMemoryRepository();
    const { orderId } = await seedOrder(base);
    await applyPaymentCallback(base, {
      orderId,
      status: 'PAID',
      reference: 'ZP-REF-ALERT-4',
    });
    const failingRepository: CommerceRepository = {
      ...base,
      async recordOperationalAlert() {
        throw new Error('alert table unavailable');
      },
    };
    const channel = scriptedSmsChannel([
      { ok: false, code: 'invalid_recipient', retryable: false },
    ]);
    const report = await dispatchNotifications(failingRepository, channel.channel, {
      now: () => T0,
    });
    assert.deepEqual(report, { claimed: 1, sent: 0, retried: 0, failed: 1, skipped: 0 });
    const [row] = await base.listOrderNotifications(orderId);
    assert.equal(row?.status, 'FAILED');
  });
});

describe('D-198 operational alerts — payment verification and transition hook', () => {
  it('alerts a verification failure, updates one deduped row and does not auto-resolve on success', async () => {
    const repository = createMemoryRepository();
    const { orderId } = await seedOrder(repository);
    const order = await repository.getOrderDetail(orderId);
    assert.ok(order);

    const wrong = await applyPaymentCallback(repository, {
      orderId,
      status: 'PAID',
      reference: 'ZP-REF-RAW-NOT-STORED',
      amount: order.totalAmount - 1,
    });
    assert.equal(wrong.ok, false);
    if (wrong.ok) return;
    assert.equal(wrong.code, 'AMOUNT_MISMATCH');
    assert.equal((await repository.getOrderDetail(orderId))?.status, 'PENDING');

    const alerts = await repository.listOpenOperationalAlerts(5);
    assert.equal(alerts.length, 1);
    const alert = alerts[0];
    assert.ok(alert);
    assert.equal(alert.kind, 'PAYMENT_VERIFICATION_FAILED');
    assert.equal(alert.severity, 'CRITICAL');
    assert.equal(alert.dedupeKey, `payment:${orderId}:AMOUNT_MISMATCH`);
    assert.deepEqual(alert.metadata, {
      failureCode: 'AMOUNT_MISMATCH',
      source: 'SIGNED_WEBHOOK',
      orderId,
      status: 'PAID',
    });
    assert.equal(JSON.stringify(alert).includes('ZP-REF-RAW-NOT-STORED'), false);

    const repeated = await applyPaymentCallback(repository, {
      orderId,
      status: 'PAID',
      reference: 'ZP-REF-RAW-NOT-STORED',
      amount: order.totalAmount - 1,
    });
    assert.equal(repeated.ok, false);
    const deduped = await repository.listOpenOperationalAlerts(5);
    assert.equal(deduped.length, 1);
    assert.equal(deduped[0]?.id, alert.id);
    assert.equal(deduped[0]?.occurrences, 2);

    // A later SUCCESS does not resolve the alert on its own.
    const paid = await applyPaymentCallback(repository, {
      orderId,
      status: 'PAID',
      reference: 'ZP-REF-OK-1',
      amount: order.totalAmount,
    });
    assert.equal(paid.ok, true);
    assert.equal((await repository.listOpenOperationalAlerts(5)).length, 1);

    // Only the explicit path resolves it.
    assert.deepEqual(
      await resolveOperationalAlert(repository, alert.id, minutes(5)),
      { ok: true },
    );
    assert.equal(await repository.countOpenOperationalAlerts(), 0);
  });

  it('alerts an illegal transition without changing the order or its audit trail', async () => {
    const repository = createMemoryRepository();
    const { orderId } = await seedOrder(repository);
    for (const next of ['PAID', 'PROCESSING', 'SHIPPED'] as const) {
      const moved = await transitionOrder(
        repository,
        orderId,
        next,
        MERCHANT_TRANSITION,
      );
      assert.equal(moved.ok, true);
    }
    const before = await repository.listOrderStatusHistory(orderId);

    const late = await applyPaymentCallback(repository, {
      orderId,
      status: 'PAID',
      reference: 'ZP-REF-LATE',
    });
    assert.equal(late.ok, false);
    if (late.ok) return;
    assert.equal(late.code, 'ILLEGAL_TRANSITION');
    assert.equal((await repository.getOrderDetail(orderId))?.status, 'SHIPPED');
    assert.equal((await repository.listOrderStatusHistory(orderId)).length, before.length);

    const alerts = await repository.listOpenOperationalAlerts(5);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0]?.kind, 'PAYMENT_VERIFICATION_FAILED');
    assert.equal(alerts[0]?.severity, 'CRITICAL');
    assert.equal(alerts[0]?.dedupeKey, `payment:${orderId}:ILLEGAL_TRANSITION`);
    assert.equal(alerts[0]?.metadata.failureCode, 'ILLEGAL_TRANSITION');
  });

  it('alerts early browser-return verification failures before the shared pipeline', async () => {
    const repository = createMemoryRepository();
    const unknownRequest = new Request(
      'http://localhost/api/payments/zarinpal/callback?Authority=A-ALERT-MISSING&Status=OK',
    );
    const unknown = await handleZarinPalCallback(unknownRequest, {
      getRepository: () => repository,
      gateway: mockPaymentGateway,
    });
    assert.equal(unknown.status, 404);
    const unknownBody = (await unknown.json()) as Record<string, unknown>;
    assert.equal(unknownBody.code, 'UNKNOWN_AUTHORITY');

    const unknownAlerts = await repository.listOpenOperationalAlerts(5);
    assert.equal(unknownAlerts.length, 1);
    assert.equal(
      unknownAlerts[0]?.dedupeKey,
      'payment:authority:A-ALERT-MISSING:UNKNOWN_AUTHORITY',
    );
    assert.deepEqual(unknownAlerts[0]?.metadata, {
      failureCode: 'UNKNOWN_AUTHORITY',
      source: 'BROWSER_RETURN',
    });

    const { orderId } = await seedOrder(repository);
    const order = await repository.getOrderDetail(orderId);
    assert.ok(order);
    const authority = 'A-ALERT-DECLINED';
    assert.equal(
      await repository.recordPaymentAuthorization({
        orderId,
        provider: ZARINPAL_PROVIDER,
        authority,
        amount: order.totalAmount,
      }),
      true,
    );
    const decliningGateway = {
      ...mockPaymentGateway,
      id: 'declining-alert-test',
      async verifyCallback() {
        return {
          status: 'DECLINED' as const,
          code: 'TEST_DECLINED',
          message: 'پرداخت تأیید نشد.',
          reference: null,
        };
      },
    };
    const declinedRequest = new Request(
      `http://localhost/api/payments/zarinpal/callback?Authority=${authority}&Status=OK`,
    );
    const declined = await handleZarinPalCallback(declinedRequest, {
      getRepository: () => repository,
      gateway: decliningGateway,
    });
    assert.equal(declined.status, 402);
    const declinedBody = (await declined.json()) as Record<string, unknown>;
    assert.equal(declinedBody.code, 'VERIFICATION_FAILED');

    const alerts = await repository.listOpenOperationalAlerts(5);
    assert.equal(alerts.length, 2);
    const failedAlert = alerts.find(
      (alert) => alert.dedupeKey === `payment:${orderId}:VERIFICATION_FAILED`,
    );
    assert.ok(failedAlert);
    assert.deepEqual(failedAlert.metadata, {
      failureCode: 'VERIFICATION_FAILED',
      source: 'BROWSER_RETURN',
      orderId,
      status: 'PAID',
    });
    assert.equal((await repository.getOrderDetail(orderId))?.status, 'PENDING');
  });

  it('keeps the callback refusal and untouched order when the alert store throws', async () => {
    const base = createMemoryRepository();
    const { orderId } = await seedOrder(base);
    const order = await base.getOrderDetail(orderId);
    assert.ok(order);
    const failing: CommerceRepository = {
      ...base,
      async recordOperationalAlert() {
        throw new Error('alert table unavailable');
      },
    };
    const before = await base.listOrderStatusHistory(orderId);

    const result = await applyPaymentCallback(failing, {
      orderId,
      status: 'PAID',
      reference: 'ZP-REF-ALERT-FAIL',
      amount: order.totalAmount - 1,
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'AMOUNT_MISMATCH');
    assert.equal((await base.getOrderDetail(orderId))?.status, 'PENDING');
    assert.equal((await base.listOrderStatusHistory(orderId)).length, before.length);
  });
});
