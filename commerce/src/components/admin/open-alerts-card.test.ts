import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { OpenAlertsCard } from '@/components/admin/open-alerts-card';
import { formatCountFa, formatDateTimeFa } from '@/lib/format';
import type { OperationalAlertRecord } from '@/server/repository';

/**
 * D-198 Milestone 2 — the dashboard's open-alert card, rendered server-side.
 *
 * The card is read-only, so the test pins the count, the machine attributes,
 * the Persian labels, the safe failure code and the absence of any write
 * control or dead link.
 */

const T0 = new Date('2026-12-21T09:00:00.000Z');
const T1 = new Date('2026-12-21T09:05:00.000Z');

function alert(overrides: Partial<OperationalAlertRecord>): OperationalAlertRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    kind: 'SOCIAL_JOB_DEAD_LETTER',
    severity: 'WARNING',
    dedupeKey: 'social-job:job-1',
    status: 'OPEN',
    metadata: { failureCode: 'DEAD_LETTER' },
    occurrences: 1,
    lastOccurredAt: T0,
    createdAt: T0,
    updatedAt: T0,
    resolvedAt: null,
    ...overrides,
  };
}

describe('OpenAlertsCard — read-only open alerts on the admin dashboard', () => {
  it('shows an honest empty state with a zero count', () => {
    const html = renderToStaticMarkup(
      createElement(OpenAlertsCard, { count: 0, rows: [] }),
    );
    assert.match(html, /data-open-alert-count="0"/);
    assert.match(html, /data-open-alerts-empty/);
    assert.match(html, /هیچ هشدار عملیاتی بازی ثبت نشده است/);
    assert.doesNotMatch(html, /data-open-alert-row=/);
    assert.doesNotMatch(html, /<button/);
    assert.doesNotMatch(html, /<a\s/);
  });

  it('renders count, labels, safe failure code and latest occurrence time', () => {
    const social = alert({});
    const payment = alert({
      id: '22222222-2222-4222-8222-222222222222',
      kind: 'PAYMENT_VERIFICATION_FAILED',
      severity: 'CRITICAL',
      dedupeKey: 'payment:order-1:AMOUNT_MISMATCH',
      metadata: { failureCode: 'AMOUNT_MISMATCH' },
      occurrences: 3,
      lastOccurredAt: T1,
    });

    const html = renderToStaticMarkup(
      createElement(OpenAlertsCard, { count: 4, rows: [payment, social] }),
    );
    assert.match(html, /data-open-alert-count="4"/);
    assert.match(html, new RegExp(formatCountFa(4)));
    assert.match(html, /هشدارهای عملیاتی باز/);
    assert.match(html, /role="region"/);
    assert.match(html, /aria-label="هشدارهای عملیاتی باز"/);
    assert.match(html, /data-open-alert-row="11111111-1111-4111-8111-111111111111"/);
    assert.match(html, /data-open-alert-kind="SOCIAL_JOB_DEAD_LETTER"/);
    assert.match(html, /data-open-alert-kind="PAYMENT_VERIFICATION_FAILED"/);
    assert.match(html, /data-open-alert-severity="CRITICAL"/);
    assert.match(html, /انتشار شبکهٔ اجتماعی در پایان تلاش‌ها/);
    assert.match(html, /تأیید پرداخت ناموفق/);
    assert.match(html, /بحرانی/);
    assert.match(html, /AMOUNT_MISMATCH/);
    assert.match(html, new RegExp(formatDateTimeFa(T1)));
    assert.match(html, new RegExp(formatCountFa(3)));
    assert.match(html, /data-open-alerts-more/);
    assert.match(html, new RegExp(`${formatCountFa(2)} مورد از ${formatCountFa(4)}`));
    assert.doesNotMatch(html, /<button/);
    assert.doesNotMatch(html, /<a\s/);
  });

  it('falls back to the closed kind code when no failure code is present', () => {
    const html = renderToStaticMarkup(
      createElement(OpenAlertsCard, {
        count: 1,
        rows: [alert({ metadata: {} })],
      }),
    );
    assert.match(html, /SOCIAL_JOB_DEAD_LETTER/);
    assert.doesNotMatch(html, /data-open-alerts-more/);
  });
});
