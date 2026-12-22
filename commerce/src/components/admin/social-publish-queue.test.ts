import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  QUEUE_CANCEL_CONFIRM,
  SocialPublishQueue,
  isCancellableQueueJob,
  sortQueueJobs,
  type SocialQueueJob,
} from '@/components/admin/social-publish-queue';
import type { SocialPublishJobStatus } from '@/lib/social-schedule';

/**
 * D-197 Phase 3 — the queue table.
 *
 * The one rule that matters for a destructive control: cancel is offered ONLY
 * for `PENDING`. Every other state is either sending or history.
 */

function job(overrides: Partial<SocialQueueJob> = {}): SocialQueueJob {
  return {
    id: '6c1f3a1e-1111-4222-a333-444444444444',
    channel: 'TELEGRAM',
    scheduledAt: '2030-01-08T05:30:00.000Z',
    status: 'PENDING',
    currentIteration: 1,
    repeatCount: 2,
    intervalHours: 24,
    lastError: null,
    ...overrides,
  };
}

describe('SocialPublishQueue', () => {
  it('lists jobs with a Persian badge, iteration and time', () => {
    const html = renderToStaticMarkup(
      SocialPublishQueue({ jobs: [job()], onCancel: () => undefined }),
    );
    assert.match(html, /data-testid="social-publish-queue"/);
    assert.match(html, /data-job-status="PENDING"/);
    assert.match(html, /data-job-badge/);
    assert.equal(html.includes('در انتظار'), true);
    assert.equal(html.includes('تکرار ۱ از ۲'), true);
    assert.equal(html.includes('هر ۲۴ ساعت'), true);
    assert.equal(html.includes('تلگرام'), true);
  });

  it('offers cancel only for PENDING', () => {
    const statuses: SocialPublishJobStatus[] = [
      'PENDING',
      'RUNNING',
      'COMPLETED',
      'FAILED',
      'CANCELLED',
      'SKIPPED_OUT_OF_STOCK',
    ];
    for (const status of statuses) {
      const html = renderToStaticMarkup(
        SocialPublishQueue({
          jobs: [job({ status, id: `00000000-0000-4000-8000-00000000000${statuses.indexOf(status)}` })],
          onCancel: () => undefined,
        }),
      );
      assert.equal(
        html.includes('data-cancel-job'),
        status === 'PENDING',
        `cancel visibility for ${status}`,
      );
    }
  });

  it('shows the status labels in Persian', () => {
    const expected: Record<SocialPublishJobStatus, string> = {
      PENDING: 'در انتظار',
      RUNNING: 'در حال انتشار',
      // A completion with no recorded delivery is unknown, never «منتشر شد».
      COMPLETED: 'ثبت‌شده (نامشخص)',
      FAILED: 'ناموفق',
      CANCELLED: 'لغو شد',
      SKIPPED_OUT_OF_STOCK: 'رد شد (ناموجود)',
      DEAD_LETTER: 'پایان تلاش‌ها',
    };
    for (const [status, label] of Object.entries(expected)) {
      const html = renderToStaticMarkup(
        SocialPublishQueue({
          jobs: [job({ status: status as SocialPublishJobStatus })],
          onCancel: () => undefined,
        }),
      );
      assert.equal(html.includes(label), true, `${status} badge`);
    }
  });

  it('shows a failure reason and an empty state', () => {
    const failed = renderToStaticMarkup(
      SocialPublishQueue({
        jobs: [job({ status: 'FAILED', lastError: 'telegram: 403' })],
        onCancel: () => undefined,
      }),
    );
    assert.match(failed, /data-job-error/);
    assert.equal(failed.includes('telegram: 403'), true);

    const empty = renderToStaticMarkup(
      SocialPublishQueue({ jobs: [], onCancel: () => undefined }),
    );
    assert.match(empty, /data-queue-empty/);
    assert.equal(empty.includes('data-cancel-job'), false);
  });

  it('disables the cancel button of the job being cancelled', () => {
    const html = renderToStaticMarkup(
      SocialPublishQueue({
        jobs: [job()],
        busyJobId: job().id,
        onCancel: () => undefined,
      }),
    );
    assert.match(html, /data-cancel-job="6c1f3a1e-1111-4222-a333-444444444444"/);
    assert.match(html, /disabled/);
    assert.equal(html.includes('در حال لغو…'), true);
  });

  it('states the confirmation question before cancelling', () => {
    assert.match(QUEUE_CANCEL_CONFIRM, /لغو/);
  });

  it('offers retry and dismiss only for a failed or dead-letter job', () => {
    for (const status of ['FAILED', 'DEAD_LETTER'] as const) {
      const html = renderToStaticMarkup(
        SocialPublishQueue({
          jobs: [job({ status, lastError: 'telegram: 403', attempts: 3 })],
          onRetry: () => undefined,
          onDismiss: () => undefined,
        }),
      );
      assert.match(html, /data-retry-job/, `${status} retry`);
      assert.match(html, /data-dismiss-job/, `${status} dismiss`);
      assert.equal(html.includes('اجرای دوباره'), true);
      assert.equal(html.includes('کنار گذاشتن'), true);
      assert.equal(html.includes('تلاش ۳ از ۳'), true);
    }

    for (const status of ['PENDING', 'RUNNING', 'COMPLETED', 'CANCELLED'] as const) {
      const html = renderToStaticMarkup(
        SocialPublishQueue({ jobs: [job({ status })], onRetry: () => undefined }),
      );
      assert.equal(html.includes('data-retry-job'), false, `${status} retry`);
      assert.equal(html.includes('data-dismiss-job'), false, `${status} dismiss`);
    }
  });
});

describe('sortQueueJobs', () => {
  it('puts active jobs first, soonest first', () => {
    const history = job({
      id: '11111111-1111-4111-8111-111111111111',
      status: 'COMPLETED',
      scheduledAt: '2030-01-01T05:30:00.000Z',
    });
    const running = job({ id: '22222222-2222-4222-8222-222222222222', status: 'RUNNING' });
    const later = job({
      id: '33333333-3333-4333-8333-333333333333',
      scheduledAt: '2030-02-01T05:30:00.000Z',
    });
    const sooner = job({
      id: '44444444-4444-4444-8444-444444444444',
      scheduledAt: '2030-01-15T05:30:00.000Z',
    });

    const ordered = sortQueueJobs([history, running, later, sooner]);
    assert.deepEqual(
      ordered.map((entry) => entry.id),
      [sooner.id, later.id, running.id, history.id],
    );
  });

  it('cancellability is exactly PENDING', () => {
    assert.equal(isCancellableQueueJob(job()), true);
    for (const status of [
      'RUNNING',
      'COMPLETED',
      'FAILED',
      'CANCELLED',
      'SKIPPED_OUT_OF_STOCK',
    ] as const) {
      assert.equal(isCancellableQueueJob(job({ status })), false, status);
    }
  });
});
