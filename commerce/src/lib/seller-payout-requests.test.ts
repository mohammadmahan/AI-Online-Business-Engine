import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  SELLER_PAYOUT_NOTE_MAX,
  SELLER_PAYOUT_REQUEST_STATUSES,
  SELLER_PAYOUT_REQUEST_STATUS_LABELS,
  SELLER_PAYOUT_REQUEST_TRANSITIONS,
  canTransitionSellerPayoutRequest,
  isSellerPayoutRequestStatus,
  latestPayoutRequestBySettlement,
  maskIranianIban,
  nextSellerPayoutRequestStatuses,
  validateIranianIban,
  validateSellerPayoutNote,
  type SellerPayoutRequestStatus,
} from '@/lib/seller-payout-requests';

/**
 * D-205 Phase 6 Step 1 — pure payout-request rules: closed vocabulary,
 * transitions, Iranian IBAN validation/masking and the optional note bound.
 */

const VALID_IBAN_A = 'IR820540102680020817909002';
const VALID_IBAN_B = 'IR550540102680020817909003';

describe('payout request vocabulary and transitions', () => {
  it('allows exactly REQUESTED → COMPLETED | REJECTED', () => {
    assert.deepEqual(nextSellerPayoutRequestStatuses('REQUESTED'), ['COMPLETED', 'REJECTED']);
    assert.deepEqual(nextSellerPayoutRequestStatuses('COMPLETED'), []);
    assert.deepEqual(nextSellerPayoutRequestStatuses('REJECTED'), []);
    const allowed = new Set(['REQUESTED>COMPLETED', 'REQUESTED>REJECTED']);
    for (const from of SELLER_PAYOUT_REQUEST_STATUSES) {
      for (const to of SELLER_PAYOUT_REQUEST_STATUSES) {
        assert.equal(
          canTransitionSellerPayoutRequest(from, to),
          allowed.has(`${from}>${to}`),
          `${from} → ${to}`,
        );
      }
    }
  });

  it('has a label and transition entry for every status and refuses foreign values', () => {
    assert.deepEqual(
      Object.keys(SELLER_PAYOUT_REQUEST_TRANSITIONS).sort(),
      [...SELLER_PAYOUT_REQUEST_STATUSES].sort(),
    );
    for (const status of SELLER_PAYOUT_REQUEST_STATUSES as readonly SellerPayoutRequestStatus[]) {
      assert.ok(SELLER_PAYOUT_REQUEST_STATUS_LABELS[status].length > 0, status);
      assert.equal(isSellerPayoutRequestStatus(status), true);
    }
    assert.equal(isSellerPayoutRequestStatus('PENDING'), false);
    assert.equal(isSellerPayoutRequestStatus('completed'), false);
    assert.equal(isSellerPayoutRequestStatus(null), false);
  });
});

describe('Iranian IBAN validation and masking', () => {
  it('accepts valid Iranian IBANs, including separators, lowercase and Persian digits', () => {
    assert.deepEqual(validateIranianIban(VALID_IBAN_A), { ok: true, value: VALID_IBAN_A });
    assert.deepEqual(validateIranianIban(VALID_IBAN_B), { ok: true, value: VALID_IBAN_B });
    assert.deepEqual(
      validateIranianIban('ir82 0540 1026 8002 0817 9090 02'),
      { ok: true, value: VALID_IBAN_A },
    );
    assert.deepEqual(
      validateIranianIban('IR82-0540-1026-8002-0817-9090-02'),
      { ok: true, value: VALID_IBAN_A },
    );
    const persian = 'IR۸۲۰۵۴۰۱۰۲۶۸۰۰۲۰۸۱۷۹۰۹۰۰۲';
    assert.deepEqual(validateIranianIban(persian), { ok: true, value: VALID_IBAN_A });
  });

  it('refuses empty, non-string, wrong-shape and bad-checksum values', () => {
    for (const value of [null, undefined, 12345, '', '   ']) {
      const result = validateIranianIban(value);
      assert.equal(result.ok, false, String(value));
    }
    for (const value of [
      'IR82054010268002081790900', // 25 chars
      'IR8205401026800208179090021', // 27 chars
      'DE89370400440532013000', // not Iranian
      'IR82054010268002081790900A', // letter in digits
      'IR830540102680020817909002', // wrong check digits
      '820540102680020817909002', // missing IR
    ]) {
      const result = validateIranianIban(value);
      assert.equal(result.ok, false, value);
      assert.ok(!result.ok && result.message.length > 0);
    }
  });

  it('masks every digit except the last four', () => {
    const masked = maskIranianIban(VALID_IBAN_A);
    assert.equal(masked.startsWith('IR'), true);
    assert.equal(masked.endsWith('9002'), true);
    assert.equal(masked.includes('0540'), false);
    assert.equal(masked.includes('8205401026'), false);
    assert.equal(masked.length, 26);
    assert.equal(maskIranianIban('bad'), '•'.repeat(3));
  });
});

describe('payout note validation', () => {
  it('normalises empty optional notes to null and trims real ones', () => {
    assert.deepEqual(validateSellerPayoutNote(null), { ok: true, value: null });
    assert.deepEqual(validateSellerPayoutNote(undefined), { ok: true, value: null });
    assert.deepEqual(validateSellerPayoutNote('   '), { ok: true, value: null });
    assert.deepEqual(validateSellerPayoutNote('  حساب اصلی  '), {
      ok: true,
      value: 'حساب اصلی',
    });
  });

  it('refuses non-strings and notes longer than the bound', () => {
    assert.equal(validateSellerPayoutNote(42).ok, false);
    assert.equal(validateSellerPayoutNote('ن'.repeat(SELLER_PAYOUT_NOTE_MAX)).ok, true);
    assert.equal(validateSellerPayoutNote('ن'.repeat(SELLER_PAYOUT_NOTE_MAX + 1)).ok, false);
  });
});

describe('latest payout request selection', () => {
  it('picks the newest request per settlement regardless of input order', () => {
    const requests = [
      { id: 'old', settlementId: 's1', createdAt: new Date('2026-03-01T00:00:00Z') },
      { id: 'new', settlementId: 's1', createdAt: new Date('2026-03-03T00:00:00Z') },
      { id: 'other', settlementId: 's2', createdAt: new Date('2026-03-02T00:00:00Z') },
    ];
    const latest = latestPayoutRequestBySettlement(requests);
    assert.equal(latest.get('s1')?.id, 'new');
    assert.equal(latest.get('s2')?.id, 'other');
    assert.equal(latest.size, 2);
  });
});
