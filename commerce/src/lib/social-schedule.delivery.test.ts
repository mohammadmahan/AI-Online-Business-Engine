import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  SOCIAL_JOB_DELIVERY_LABELS,
  isSocialJobDeliveryMode,
  socialJobStatusLabel,
  toSocialPublishJobView,
  type SocialPublishJobRecord,
} from '@/lib/social-schedule';

/**
 * D-197 Phase 3 — a completed job says HOW it was delivered.
 *
 * The rule the panel must never break: a local (mock) receipt is not a
 * publication, so `COMPLETED` alone may not read «منتشر شد». A row that finished
 * before the mode was recorded is «نامشخص» — the honest answer — rather than a
 * guess from today's environment flag.
 */

function record(overrides: Partial<SocialPublishJobRecord> = {}): SocialPublishJobRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    parentJobId: null,
    productId: '22222222-2222-4222-8222-222222222222',
    bundleId: 'social-bundle|abc',
    channel: 'TELEGRAM',
    scheduledAt: new Date('2026-12-21T11:00:00Z'),
    status: 'COMPLETED',
    repeatCount: 1,
    currentIteration: 1,
    intervalHours: null,
    idempotencyKey: 'k',
    lastError: null,
    lastErrorStack: null,
    attempts: 0,
    deliveryMode: null,
    createdAt: new Date('2026-12-21T10:00:00Z'),
    updatedAt: new Date('2026-12-21T11:00:00Z'),
    ...overrides,
  };
}

describe('socialJobStatusLabel — delivery is part of the status', () => {
  it('never calls a mock completion «منتشر شد»', () => {
    const label = socialJobStatusLabel('COMPLETED', 'mock');
    assert.equal(label, SOCIAL_JOB_DELIVERY_LABELS.mock);
    assert.equal(label, 'ثبت آزمایشی');
    assert.notEqual(label, 'منتشر شد');
  });

  it('calls a live completion «منتشر شد»', () => {
    assert.equal(socialJobStatusLabel('COMPLETED', 'live'), 'منتشر شد');
  });

  it('says «نامشخص» for a completion whose mode was never recorded', () => {
    assert.equal(socialJobStatusLabel('COMPLETED', null), 'ثبت‌شده (نامشخص)');
    assert.match(socialJobStatusLabel('COMPLETED'), /نامشخص/);
  });

  it('leaves every other status untouched by the delivery', () => {
    for (const status of [
      'PENDING',
      'RUNNING',
      'FAILED',
      'CANCELLED',
      'SKIPPED_OUT_OF_STOCK',
      'DEAD_LETTER',
    ] as const) {
      assert.equal(
        socialJobStatusLabel(status, 'mock'),
        socialJobStatusLabel(status, 'live'),
        status,
      );
      assert.equal(socialJobStatusLabel(status, 'mock'), socialJobStatusLabel(status, null), status);
    }
  });
});

describe('delivery mode values', () => {
  it('accepts only the two real modes', () => {
    assert.equal(isSocialJobDeliveryMode('mock'), true);
    assert.equal(isSocialJobDeliveryMode('live'), true);
    assert.equal(isSocialJobDeliveryMode('unknown'), false);
    assert.equal(isSocialJobDeliveryMode(null), false);
    assert.equal(isSocialJobDeliveryMode(undefined), false);
    assert.equal(isSocialJobDeliveryMode('MOCK'), false);
  });

  it('carries the mode into the JSON view a client component reads', () => {
    assert.equal(toSocialPublishJobView(record({ deliveryMode: 'mock' })).deliveryMode, 'mock');
    assert.equal(toSocialPublishJobView(record({ deliveryMode: 'live' })).deliveryMode, 'live');
    // An absent/unknown mode stays null rather than becoming "mock" by default.
    assert.equal(toSocialPublishJobView(record({ deliveryMode: null })).deliveryMode, null);
    assert.equal(toSocialPublishJobView(record({ deliveryMode: undefined })).deliveryMode, null);
  });
});
