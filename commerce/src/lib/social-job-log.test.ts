import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  MAX_STACK_LINES,
  formatErrorStack,
  hasDiagnostic,
  isFiltered,
  parseJobLogFilter,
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
