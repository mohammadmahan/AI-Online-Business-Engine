import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import { SocialDraftHistoryLine } from '@/components/admin/social-draft-history';
import type { JobHistoryJob } from '@/lib/social-job-log';
import { summariseJobHistory } from '@/lib/social-job-log';

/**
 * D-197 Phase 2 — the history line the workspace shows under each draft.
 *
 * The visible contract is what a merchant acts on: a completed run must read as
 * published, a failed one must read as failed AND carry the stored diagnostic,
 * and a draft with no rows must say there is no history rather than render an
 * empty success.
 */

const PRODUCT_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function job(overrides: Partial<JobHistoryJob> = {}): JobHistoryJob {
  return {
    productId: PRODUCT_A,
    channel: 'TELEGRAM',
    status: 'COMPLETED',
    scheduledAt: '2026-12-23T09:00:00Z',
    createdAt: '2026-12-21T10:00:00Z',
    lastError: null,
    ...overrides,
  };
}

function markup(jobs: JobHistoryJob[]): string {
  return renderToStaticMarkup(
    createElement(SocialDraftHistoryLine, {
      summary: summariseJobHistory(jobs, { productId: PRODUCT_A, channel: 'TELEGRAM' }),
    }),
  );
}

describe('SocialDraftHistoryLine', () => {
  it('says there is no history instead of an empty success', () => {
    const html = markup([]);
    assert.match(html, /data-draft-history="empty"/);
    assert.match(html, /هنوز انتشاری برای این کانال ثبت نشده است/);
    assert.equal(html.includes('منتشرشده'), false);
  });

  it('shows a real completion as published, with its Tehran time', () => {
    const html = markup([job({ status: 'COMPLETED', deliveryMode: 'live' })]);
    assert.match(html, /data-draft-history="present"/);
    assert.match(html, /data-history-latest="COMPLETED"/);
    assert.match(html, /منتشر شد/);
    assert.match(html, /۱ منتشرشده/);
    assert.match(html, /data-history-counts/);
    assert.match(html, /تاریخچه/);
    // 09:00Z is 12:30 Tehran; the count and the instant both render.
    assert.match(html, /۱۲:۳۰/);
    assert.equal(html.includes('data-history-error'), false);
  });

  it('calls a mock completion «ثبت آزمایشی», never «منتشر شد»', () => {
    const html = markup([job({ status: 'COMPLETED', deliveryMode: 'mock' })]);
    assert.match(html, /ثبت آزمایشی/);
    assert.equal(html.includes('منتشر شد'), false);
    assert.equal(html.includes('منتشرشده'), false);
  });

  it('says «نامشخص» when a completion has no recorded delivery', () => {
    const html = markup([job({ status: 'COMPLETED' })]);
    assert.match(html, /ثبت‌شده \(نامشخص\)/);
    assert.equal(html.includes('منتشر شد'), false);
    assert.equal(html.includes('منتشرشده'), false);
  });

  it('shows a failed run as failed and carries the stored diagnostic', () => {
    const html = markup([
      job({ status: 'FAILED', lastError: 'dispatch refused: SNAPSHOT_DRIFT' }),
    ]);
    assert.match(html, /data-history-latest="FAILED"/);
    assert.match(html, /data-history-error/);
    assert.match(html, /dispatch refused: SNAPSHOT_DRIFT/);
    assert.match(html, /ناموفق/);
  });

  it('counts every group without pretending one is the other', () => {
    const html = markup([
      job({ status: 'COMPLETED', deliveryMode: 'live', createdAt: '2026-12-21T10:00:00Z' }),
      job({ status: 'FAILED', createdAt: '2026-12-21T11:00:00Z', lastError: 'x' }),
      job({ status: 'DEAD_LETTER', createdAt: '2026-12-21T12:00:00Z', lastError: 'y' }),
      job({ status: 'PENDING', createdAt: '2026-12-21T13:00:00Z' }),
    ]);
    const text = html.replace(/<[^>]+>/g, ' ');
    assert.match(text, /۱ منتشرشده/);
    assert.match(text, /۲ ناموفق/);
    assert.match(text, /۱ در انتظار/);
    // The newest row (PENDING) is the "latest", so no error line is shown.
    assert.match(html, /data-history-latest="PENDING"/);
    assert.equal(html.includes('data-history-error'), false);
  });

  it('shows the newest row when an older one failed', () => {
    const html = markup([
      job({ status: 'FAILED', createdAt: '2026-12-21T10:00:00Z', lastError: 'old failure' }),
      job({ status: 'COMPLETED', deliveryMode: 'live', createdAt: '2026-12-21T12:00:00Z' }),
    ]);
    assert.match(html, /data-history-latest="COMPLETED"/);
    // The count still records the failure...
    assert.match(html.replace(/<[^>]+>/g, ' '), /۱ ناموفق/);
    // ...but the "latest" line is the completed run, not the stale error.
    assert.equal(html.includes('old failure'), false);
  });
});
