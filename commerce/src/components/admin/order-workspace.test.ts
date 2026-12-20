import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  TRACKING_SAVED_MESSAGE,
  trackingSaveFeedback,
} from '@/components/admin/order-workspace';

/**
 * D-172 §2.3 — a tracking-code refusal belongs INSIDE the active modal, while
 * only a success writes the row message and closes the modal. The component's
 * state uses this pure outcome, so the split cannot drift back to a row-only
 * error hidden behind the overlay.
 */
describe('order workspace — tracking-code feedback', () => {
  it('keeps a refused code in the modal as an input error', () => {
    const feedback = trackingSaveFeedback({
      ok: false,
      message: 'کد رهگیری پستی باید ۸ تا ۲۴ نویسهٔ لاتین، رقم یا خط تیره باشد.',
    });

    assert.deepEqual(feedback, {
      close: false,
      error: 'کد رهگیری پستی باید ۸ تا ۲۴ نویسهٔ لاتین، رقم یا خط تیره باشد.',
    });
  });

  it('closes the modal and emits the row success message for a saved code', () => {
    const feedback = trackingSaveFeedback({ ok: true });

    assert.equal(feedback.close, true);
    assert.deepEqual(feedback.close ? feedback.message : null, {
      tone: 'ok',
      text: TRACKING_SAVED_MESSAGE,
    });
    assert.ok(TRACKING_SAVED_MESSAGE.includes('پیامک اطلاع‌رسانی هنوز فعال نیست (فاز ۶)'));
  });
});
