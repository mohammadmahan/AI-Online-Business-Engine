import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  approveAiDraftAction,
  createAiDraftAction,
  rejectAiDraftAction,
} from '@/server/actions/ai-drafts';

const VALID_ID = '00000000-0000-4000-8000-000000000000';

describe('ai draft actions — anonymous denial before validation', () => {
  it('refuses create before reading the body', async () => {
    const result = await createAiDraftAction({
      productId: 'nonsense',
      actor: 'attacker',
      text: 'HACK',
      status: 'APPROVED',
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
  });

  it('refuses approve and reject for malformed bodies', async () => {
    const approve = await approveAiDraftAction({ draftId: 'nonsense', actor: 'attacker' });
    const reject = await rejectAiDraftAction({ draftId: 'nonsense', reason: 'x', actor: 'attacker' });
    assert.equal(approve.ok, false);
    assert.equal(reject.ok, false);
    if (approve.ok || reject.ok) return;
    assert.equal(approve.code, 'UNAUTHORIZED');
    assert.equal(reject.code, 'UNAUTHORIZED');
  });

  it('refuses non-object bodies without throwing', async () => {
    const results = await Promise.all([
      createAiDraftAction(null),
      createAiDraftAction('nope'),
      approveAiDraftAction(42),
      rejectAiDraftAction(undefined),
      rejectAiDraftAction({ draftId: VALID_ID, reason: '' }),
    ]);
    for (const result of results) {
      assert.equal(result.ok, false);
      if (result.ok) return;
      assert.equal(result.code, 'UNAUTHORIZED');
    }
  });
});
