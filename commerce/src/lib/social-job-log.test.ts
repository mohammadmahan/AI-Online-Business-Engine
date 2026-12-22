import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  MAX_STACK_LINES,
  formatErrorStack,
  hasDiagnostic,
  isFiltered,
  parseJobLogFilter,
  summariseJobHistory,
  type JobHistoryJob,
} from '@/lib/social-job-log';

/**
 * D-198 Milestone 3 — the job log's read rules.
 *
 * The page is read-only, so its two ways to go wrong are quiet: an unknown
 * query value reaching SQL (a 500 on a page that should never fail), and a stack
 * rendering without a bound (a failed job pushing the whole table off-screen).
 */

describe('parseJobLogFilter — the query string is never trusted', () => {
  it('accepts the statuses and channels the schema defines', () => {
    assert.deepEqual(parseJobLogFilter({ status: 'FAILED', channel: 'TELEGRAM' }), {
      status: 'FAILED',
      channel: 'TELEGRAM',
    });
  });

  it('normalises case and surrounding space', () => {
    assert.deepEqual(parseJobLogFilter({ status: ' failed ', channel: 'instagram' }), {
      status: 'FAILED',
      channel: 'INSTAGRAM',
    });
  });

  it('ignores an unknown status or channel instead of refusing the page', () => {
    assert.deepEqual(parseJobLogFilter({ status: 'PROCESSING', channel: 'PUBLISHED' }), {});
    assert.deepEqual(parseJobLogFilter({ status: 'RUNNING', channel: 'TWITTER' }), {
      status: 'RUNNING',
    });
  });

  it('treats an empty filter as no filter', () => {
    assert.deepEqual(parseJobLogFilter({}), {});
    assert.deepEqual(parseJobLogFilter({ status: '', channel: '' }), {});
    assert.equal(isFiltered({}), false);
    assert.equal(isFiltered({ status: 'FAILED' }), true);
  });

  it('reads the first value of a repeated parameter', () => {
    assert.deepEqual(parseJobLogFilter({ status: ['FAILED', 'PENDING'] }), { status: 'FAILED' });
  });
});

describe('formatErrorStack — a stack is shown, bounded', () => {
  it('returns nothing for an absent or blank stack', () => {
    for (const value of [null, undefined, '', '   \n  ']) {
      assert.deepEqual(formatErrorStack(value), { lines: [], hiddenLines: 0 });
    }
  });

  it('keeps the message line and the frames under it', () => {
    const view = formatErrorStack('Error: send failed\n    at send (worker.ts:42:7)');
    assert.deepEqual(view.lines, ['Error: send failed', '    at send (worker.ts:42:7)']);
    assert.equal(view.hiddenLines, 0);
  });

  it('caps a long stack and counts the rest instead of hiding it', () => {
    const long = Array.from({ length: MAX_STACK_LINES + 4 }, (_, index) => `frame ${index}`).join('\n');
    const view = formatErrorStack(long);
    assert.equal(view.lines.length, MAX_STACK_LINES);
    assert.equal(view.hiddenLines, 4);
    assert.equal(view.lines[0], 'frame 0');
  });

  it('drops blank lines so a padded stack does not look truncated', () => {
    const view = formatErrorStack('first\n\n\nsecond\n');
    assert.deepEqual(view.lines, ['first', 'second']);
    assert.equal(view.hiddenLines, 0);
  });
});

describe('hasDiagnostic — which rows offer the stack', () => {
  it('always offers it on a failed row', () => {
    assert.equal(
      hasDiagnostic({ status: 'FAILED', lastError: null, lastErrorStack: null }),
      true,
    );
    assert.equal(
      hasDiagnostic({ status: 'DEAD_LETTER', lastError: 'x', lastErrorStack: null }),
      true,
    );
  });

  it('offers it on any row that still carries a message', () => {
    assert.equal(
      hasDiagnostic({ status: 'PENDING', lastError: 'lease expired', lastErrorStack: null }),
      true,
    );
    assert.equal(
      hasDiagnostic({ status: 'COMPLETED', lastError: null, lastErrorStack: null }),
      false,
    );
  });
});

/**
 * D-197 Phase 2 — the workspace's history summary.
 *
 * The summary is a projection of stored job statuses, so the two ways it can
 * lie are: counting another channel's row, and calling an old row "latest".
 * Both are pinned here, plus the four lifecycle groups the merchant reads.
 */

const PRODUCT_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PRODUCT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function job(overrides: Partial<JobHistoryJob> = {}): JobHistoryJob {
  return {
    productId: PRODUCT_A,
    channel: 'TELEGRAM',
    status: 'COMPLETED',
    scheduledAt: '2026-12-23T09:00:00Z',
    createdAt: '2026-12-21T10:00:00Z',
    lastError: null,
    deliveryMode: null,
    ...overrides,
  };
}

describe('summariseJobHistory', () => {
  it('reports an empty history rather than a zero that looks like a send', () => {
    const summary = summariseJobHistory([], { productId: PRODUCT_A, channel: 'TELEGRAM' });
    assert.equal(summary.total, 0);
    assert.equal(summary.latest, null);
    assert.equal(summary.completed, 0);
  });

  it('groups the lifecycle: queued, completed, failed, stopped', () => {
    const summary = summariseJobHistory(
      [
        job({ status: 'PENDING' }),
        job({ status: 'RUNNING' }),
        job({ status: 'COMPLETED' }),
        job({ status: 'FAILED', lastError: 'lease expired' }),
        job({ status: 'DEAD_LETTER', lastError: 'every attempt failed' }),
        job({ status: 'CANCELLED' }),
        job({ status: 'SKIPPED_OUT_OF_STOCK' }),
      ],
      { productId: PRODUCT_A, channel: 'TELEGRAM' },
    );
    assert.equal(summary.total, 7);
    assert.equal(summary.pending, 2);
    assert.equal(summary.completed, 1);
    // The one completion carries no recorded delivery, so it is unknown — not
    // counted as a publication.
    assert.equal(summary.completedLive, 0);
    assert.equal(summary.completedMock, 0);
    assert.equal(summary.completedUnknown, 1);
    assert.equal(summary.failed, 2);
    assert.equal(summary.stopped, 2);
  });

  it('ignores another channel and another product', () => {
    const summary = summariseJobHistory(
      [
        job({ productId: PRODUCT_B }),
        job({ channel: 'INSTAGRAM' }),
        job({ channel: 'BALE' }),
      ],
      { productId: PRODUCT_A, channel: 'TELEGRAM' },
    );
    assert.equal(summary.total, 0);
    assert.equal(summary.latest, null);
  });

  it('picks the newest row by createdAt, not by input order', () => {
    const older = job({ status: 'FAILED', createdAt: '2026-12-21T10:00:00Z' });
    const newer = job({ status: 'COMPLETED', createdAt: '2026-12-22T10:00:00Z' });
    const summary = summariseJobHistory([newer, older], {
      productId: PRODUCT_A,
      channel: 'TELEGRAM',
    });
    assert.equal(summary.latest?.status, 'COMPLETED');

    const reversed = summariseJobHistory([older, newer], {
      productId: PRODUCT_A,
      channel: 'TELEGRAM',
    });
    assert.equal(reversed.latest?.status, 'COMPLETED');
  });

  it('breaks a createdAt tie by the scheduled instant', () => {
    const summary = summariseJobHistory(
      [
        job({ status: 'COMPLETED', scheduledAt: '2026-12-23T09:00:00Z' }),
        job({ status: 'PENDING', scheduledAt: '2026-12-24T09:00:00Z' }),
      ],
      { productId: PRODUCT_A, channel: 'TELEGRAM' },
    );
    assert.equal(summary.latest?.status, 'PENDING');
  });

  it('keeps the failed row\'s diagnostic reachable through the summary', () => {
    const summary = summariseJobHistory(
      [job({ status: 'FAILED', lastError: 'dispatch refused: STALE_APPROVAL' })],
      { productId: PRODUCT_A, channel: 'TELEGRAM' },
    );
    assert.equal(summary.latest?.lastError, 'dispatch refused: STALE_APPROVAL');
  });
});
