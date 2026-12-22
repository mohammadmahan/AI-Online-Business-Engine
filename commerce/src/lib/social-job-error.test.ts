import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { describeJobFailure, jobFailureMessage } from '@/lib/social-job-error';

/**
 * D-197 Phase 3 — a stored dispatch diagnostic as the merchant reads it.
 *
 * Three shapes reach the queue (`CODE`, `dispatch refused: CODE`, `CODE: text`),
 * and every one of them must produce a Persian sentence. The technical code stays
 * available for the operator, subordinate to that sentence — it is never the
 * main message.
 */

describe('describeJobFailure — the three named codes', () => {
  it('explains SLOT_PASSED in Persian and keeps the code', () => {
    const view = describeJobFailure('dispatch refused: SLOT_PASSED');
    assert.ok(view);
    assert.match(view.message, /زمان تأییدشدهٔ این انتشار گذشته است/);
    assert.equal(view.code, 'SLOT_PASSED');
    // The English code is not the message the merchant reads.
    assert.notEqual(view.message, 'SLOT_PASSED');
    assert.equal(view.message.includes('SLOT_PASSED'), false);
  });

  it('explains SNAPSHOT_DRIFT in Persian', () => {
    const view = describeJobFailure('SNAPSHOT_DRIFT');
    assert.ok(view);
    assert.match(view.message, /پس از تأیید تغییر کرده است/);
    assert.equal(view.code, 'SNAPSHOT_DRIFT');
  });

  it('explains a missing dispatch token in Persian', () => {
    const view = describeJobFailure('SOCIAL_DISPATCH_NOT_CONFIGURED');
    assert.ok(view);
    assert.match(view.message, /توکن اجرای صف تنظیم نشده است/);
    assert.equal(view.code, 'SOCIAL_DISPATCH_NOT_CONFIGURED');
  });
});

describe('describeJobFailure — the other stored shapes', () => {
  it('reads a CODE: message pair, keeping the remainder as detail', () => {
    const view = describeJobFailure('MEDIA_NOT_CONFIGURED: پوشهٔ رسانه تنظیم نشده است');
    assert.ok(view);
    assert.equal(view.code, 'MEDIA_NOT_CONFIGURED');
    assert.match(view.message, /پوشهٔ رسانهٔ محلی/);
    assert.equal(view.detail, 'پوشهٔ رسانه تنظیم نشده است');
  });

  it('reads a bare ledger code with nothing else', () => {
    const view = describeJobFailure('STALE_APPROVAL');
    assert.ok(view);
    assert.equal(view.code, 'STALE_APPROVAL');
    assert.equal(view.detail, null);
  });

  it('matches a code embedded in a longer English sentence', () => {
    const view = describeJobFailure('dispatch refused: BUNDLE_MISMATCH');
    assert.ok(view);
    assert.equal(view.code, 'BUNDLE_MISMATCH');
  });

  it('returns null for an empty diagnostic, so the row shows nothing', () => {
    assert.equal(describeJobFailure(null), null);
    assert.equal(describeJobFailure('   '), null);
    assert.equal(jobFailureMessage(null), null);
  });

  it('keeps an unrecognised string as the detail under a generic sentence', () => {
    const view = describeJobFailure('telegram: 403 forbidden');
    assert.ok(view);
    assert.equal(view.code, null);
    assert.match(view.message, /جزئیات فنی/);
    assert.equal(view.detail, 'telegram: 403 forbidden');
  });

  it('never returns an English code as the message', () => {
    for (const raw of [
      'SLOT_PASSED',
      'SNAPSHOT_DRIFT',
      'SOCIAL_DISPATCH_NOT_CONFIGURED',
      'MEDIA_MISSING',
      'NOT_CONFIGURED',
      'OUT_OF_STOCK',
    ]) {
      const view = describeJobFailure(raw);
      assert.ok(view, raw);
      assert.equal(view.message.includes('_'), false, raw);
      assert.match(view.message, /[\u0600-\u06FF]/, `${raw} must be Persian`);
    }
  });
});
