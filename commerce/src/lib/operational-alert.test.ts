import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  OPERATIONAL_ALERT_DEFAULT_SEVERITY,
  OPERATIONAL_ALERT_KIND_LABELS,
  OPERATIONAL_ALERT_KINDS,
  OPERATIONAL_ALERT_SEVERITIES,
  OPERATIONAL_ALERT_STATUSES,
  isOperationalAlertKind,
  isOperationalAlertSeverity,
  isOperationalAlertStatus,
  notificationTerminalFailureAlert,
  paymentVerificationFailureAlert,
  socialJobDeadLetterAlert,
  validateOperationalAlert,
} from '@/lib/operational-alert';

/**
 * D-198 Milestone 2 — the pure alert vocabulary and builders.
 *
 * These tests pin the closed kind/severity vocabulary, the dedupe key shape,
 * the safe metadata allow-list and the severity defaults the three failure
 * hooks rely on. The repository/storage behaviour is tested separately.
 */

describe('D-198 operational alert vocabulary', () => {
  it('keeps closed vocabularies and refuses unknown kind or severity', () => {
    assert.deepEqual(OPERATIONAL_ALERT_KINDS, [
      'SOCIAL_JOB_DEAD_LETTER',
      'NOTIFICATION_DELIVERY_FAILED',
      'PAYMENT_VERIFICATION_FAILED',
    ]);
    assert.deepEqual(OPERATIONAL_ALERT_SEVERITIES, ['WARNING', 'ERROR', 'CRITICAL']);
    assert.deepEqual(OPERATIONAL_ALERT_STATUSES, ['OPEN', 'RESOLVED']);

    assert.equal(isOperationalAlertKind('SOCIAL_JOB_DEAD_LETTER'), true);
    assert.equal(isOperationalAlertKind('UNKNOWN_ALERT'), false);
    assert.equal(isOperationalAlertSeverity('WARNING'), true);
    assert.equal(isOperationalAlertSeverity('FATAL'), false);
    assert.equal(isOperationalAlertStatus('OPEN'), true);
    assert.equal(isOperationalAlertStatus('CLOSED'), false);

    const unknownKind = validateOperationalAlert({
      kind: 'UNKNOWN_ALERT',
      dedupeKey: 'social-job:job-1',
    });
    assert.deepEqual(unknownKind, { ok: false, code: 'UNKNOWN_KIND' });

    const unknownSeverity = validateOperationalAlert({
      kind: 'SOCIAL_JOB_DEAD_LETTER',
      severity: 'FATAL',
      dedupeKey: 'social-job:job-1',
    });
    assert.deepEqual(unknownSeverity, { ok: false, code: 'UNKNOWN_SEVERITY' });

    for (const kind of OPERATIONAL_ALERT_KINDS) {
      assert.ok(OPERATIONAL_ALERT_KIND_LABELS[kind].length > 0);
      assert.ok(OPERATIONAL_ALERT_DEFAULT_SEVERITY[kind]);
    }
  });

  it('defaults severity per kind and accepts a valid explicit severity', () => {
    const decided = validateOperationalAlert({
      kind: 'PAYMENT_VERIFICATION_FAILED',
      dedupeKey: 'payment:order-1:AMOUNT_MISMATCH',
    });
    assert.equal(decided.ok, true);
    if (!decided.ok) return;
    assert.equal(decided.value.severity, 'CRITICAL');

    const explicit = validateOperationalAlert({
      kind: 'SOCIAL_JOB_DEAD_LETTER',
      severity: 'ERROR',
      dedupeKey: 'social-job:job-1',
    });
    assert.equal(explicit.ok, true);
    if (!explicit.ok) return;
    assert.equal(explicit.value.severity, 'ERROR');
  });

  it('refuses an empty, oversized or unsafe dedupe key', () => {
    for (const bad of ['', '   ', 'bad key', 'a'.repeat(201), ':leading-colon']) {
      const result = validateOperationalAlert({
        kind: 'SOCIAL_JOB_DEAD_LETTER',
        dedupeKey: bad,
      });
      assert.deepEqual(result, { ok: false, code: 'INVALID_DEDUPE_KEY' }, JSON.stringify(bad));
    }
  });

  it('accepts only safe primitive context from the closed key allow-list', () => {
    const ok = validateOperationalAlert({
      kind: 'NOTIFICATION_DELIVERY_FAILED',
      dedupeKey: 'notification:n-1:invalid_recipient',
      metadata: {
        notificationId: 'n-1',
        orderId: 'order-1',
        channel: 'SMS',
        attempts: 3,
        failureCode: 'invalid_recipient',
        status: null,
      },
    });
    assert.equal(ok.ok, true);
    if (!ok.ok) return;
    assert.deepEqual(ok.value.metadata, {
      notificationId: 'n-1',
      orderId: 'order-1',
      channel: 'SMS',
      attempts: 3,
      failureCode: 'invalid_recipient',
      status: null,
    });

    const secret = validateOperationalAlert({
      kind: 'SOCIAL_JOB_DEAD_LETTER',
      dedupeKey: 'social-job:job-1',
      metadata: { apiToken: 'super-secret' },
    });
    assert.deepEqual(secret, { ok: false, code: 'INVALID_METADATA' });

    const rawPayload = validateOperationalAlert({
      kind: 'PAYMENT_VERIFICATION_FAILED',
      dedupeKey: 'payment:order-1:VERIFICATION_FAILED',
      metadata: { failureCode: { provider: 'raw', body: 'x' } },
    });
    assert.deepEqual(rawPayload, { ok: false, code: 'INVALID_METADATA' });

    const sentence = validateOperationalAlert({
      kind: 'PAYMENT_VERIFICATION_FAILED',
      dedupeKey: 'payment:order-1:VERIFICATION_FAILED',
      metadata: { failureCode: 'raw provider body with spaces' },
    });
    assert.deepEqual(sentence, { ok: false, code: 'INVALID_METADATA' });

    const notObject = validateOperationalAlert({
      kind: 'PAYMENT_VERIFICATION_FAILED',
      dedupeKey: 'payment:order-1:VERIFICATION_FAILED',
      metadata: ['not', 'an', 'object'],
    });
    assert.deepEqual(notObject, { ok: false, code: 'INVALID_METADATA' });
  });

  it('builds one safe alert per connected failure path', () => {
    const social = socialJobDeadLetterAlert({
      id: 'job-1',
      productId: 'product-1',
      channel: 'TELEGRAM',
      attempts: 3,
    });
    assert.deepEqual(social, {
      kind: 'SOCIAL_JOB_DEAD_LETTER',
      severity: 'WARNING',
      dedupeKey: 'social-job:job-1',
      metadata: {
        jobId: 'job-1',
        productId: 'product-1',
        channel: 'TELEGRAM',
        attempts: 3,
        failureCode: 'DEAD_LETTER',
      },
    });
    assert.equal(validateOperationalAlert(social).ok, true);

    const notification = notificationTerminalFailureAlert(
      {
        id: 'notification-1',
        orderId: 'order-1',
        channel: 'SMS',
        attempts: 3,
      },
      'invalid_recipient',
    );
    assert.deepEqual(notification, {
      kind: 'NOTIFICATION_DELIVERY_FAILED',
      severity: 'ERROR',
      dedupeKey: 'notification:notification-1:invalid_recipient',
      metadata: {
        notificationId: 'notification-1',
        orderId: 'order-1',
        channel: 'SMS',
        attempts: 3,
        failureCode: 'invalid_recipient',
      },
    });
    assert.equal(validateOperationalAlert(notification).ok, true);

    const payment = paymentVerificationFailureAlert({
      orderId: 'order-1',
      authority: 'A-1',
      failureCode: 'ILLEGAL_TRANSITION',
      source: 'SIGNED_WEBHOOK',
      status: 'PAID',
    });
    assert.deepEqual(payment, {
      kind: 'PAYMENT_VERIFICATION_FAILED',
      severity: 'CRITICAL',
      dedupeKey: 'payment:order-1:ILLEGAL_TRANSITION',
      metadata: {
        failureCode: 'ILLEGAL_TRANSITION',
        source: 'SIGNED_WEBHOOK',
        orderId: 'order-1',
        status: 'PAID',
      },
    });
    assert.equal(validateOperationalAlert(payment).ok, true);

    const unknownAuthority = paymentVerificationFailureAlert({
      authority: 'A-unknown',
      failureCode: 'UNKNOWN_AUTHORITY',
      source: 'BROWSER_RETURN',
    });
    assert.equal(
      unknownAuthority.dedupeKey,
      'payment:authority:A-unknown:UNKNOWN_AUTHORITY',
    );
    assert.deepEqual(unknownAuthority.metadata, {
      failureCode: 'UNKNOWN_AUTHORITY',
      source: 'BROWSER_RETURN',
    });
    assert.equal(validateOperationalAlert(unknownAuthority).ok, true);
  });

  it('normalises unsafe path segments instead of writing a secret-like key', () => {
    const alert = paymentVerificationFailureAlert({
      orderId: 'order 1/with spaces',
      authority: 'A',
      failureCode: 'VERIFICATION_FAILED',
      source: 'BROWSER_RETURN',
    });
    assert.equal(validateOperationalAlert(alert).ok, true);
    assert.equal(alert.dedupeKey, 'payment:order-1-with-spaces:VERIFICATION_FAILED');
    assert.equal(JSON.stringify(alert).includes('secret'), false);
  });
});
