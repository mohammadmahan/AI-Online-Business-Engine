import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyProductCopyAction } from '@/server/actions/copy-preview';

/**
 * D-191 — applying copy is an ADMIN write.
 *
 * The action writes a product row, so it must run behind the same session gate
 * as every other admin mutation. With no request scope the session is `null` —
 * what an unauthenticated POST to the action id looks like — and the refusal
 * must come before the body, the repository or the database is consulted.
 */

const VALID_ID = '00000000-0000-4000-8000-000000000000';

describe('applyProductCopyAction — anonymous write denial', () => {
  it('refuses a well-formed body with UNAUTHORIZED', async () => {
    const result = await applyProductCopyAction({
      productId: VALID_ID,
      descriptionRaw: 'متن محصول',
      metaDescription: 'توضیح متا',
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
    assert.match(result.message, /ورود|دسترسی|مدیر/);
  });

  it('refuses a malformed body with UNAUTHORIZED, not a validation error', async () => {
    const result = await applyProductCopyAction({ productId: 'not-a-uuid' });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
  });

  it('refuses a non-object body with UNAUTHORIZED', async () => {
    const result = await applyProductCopyAction(null);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
  });
});
