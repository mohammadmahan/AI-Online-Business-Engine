import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  approveSocialDraftAction,
  createSocialDraftAction,
  deleteSocialDraftAction,
  readSocialDraftAction,
  scheduleSocialDraftAction,
  stageSocialDraftAction,
  updateSocialDraftAction,
} from '@/server/actions/social-drafts';

/**
 * D-197 Phase 2 — the workspace actions are ADMIN operations.
 *
 * With no request scope the admin session is `null` — what an unauthenticated
 * POST to an action id looks like. The refusal must arrive before the body, the
 * repository or the database is consulted, so a malformed body is still
 * `UNAUTHORIZED`, not a validation error. That ordering is the whole point: an
 * action id is a global URL, so "who may stage a social post" must not depend on
 * what the body says.
 */

const VALID_ID = '00000000-0000-4000-8000-000000000000';
const CONTENT = {
  draftId: VALID_ID,
  caption: 'کپشن',
  telegramText: 'متن',
  hashtags: 'پوشاک',
  metaDescription: 'm'.repeat(60),
  seoKeywords: 'پوشاک',
  imageIds: [VALID_ID],
  aspectRatio: '4:5',
};

describe('social draft actions — anonymous denial', () => {
  it('refuses to create a draft before looking at the body', async () => {
    const result = await createSocialDraftAction({ productId: 'nonsense', channel: 'X' });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
    assert.match(result.message, /وارد شوید/);
  });

  it('refuses to save an edit', async () => {
    const result = await updateSocialDraftAction(CONTENT);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
  });

  it('refuses to stage a version', async () => {
    const result = await stageSocialDraftAction({ draftId: VALID_ID, scheduledAt: 'x' });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
  });

  it('refuses to approve a version', async () => {
    const result = await approveSocialDraftAction({ draftId: VALID_ID });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
  });

  it('refuses to schedule a version', async () => {
    const result = await scheduleSocialDraftAction({
      draftId: VALID_ID,
      scheduledAt: '2027-01-05T12:30:00.000Z',
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
  });

  it('refuses to read or delete a draft', async () => {
    const read = await readSocialDraftAction({ draftId: VALID_ID });
    const removed = await deleteSocialDraftAction({ draftId: VALID_ID });
    assert.equal(read.ok, false);
    assert.equal(removed.ok, false);
    if (read.ok || removed.ok) return;
    assert.equal(read.code, 'UNAUTHORIZED');
    assert.equal(removed.code, 'UNAUTHORIZED');
  });

  it('refuses a non-object body without throwing', async () => {
    const results = await Promise.all([
      createSocialDraftAction(null),
      updateSocialDraftAction('nope'),
      stageSocialDraftAction(42),
      approveSocialDraftAction(undefined),
      scheduleSocialDraftAction([]),
      deleteSocialDraftAction('x'),
    ]);
    for (const result of results) {
      assert.equal(result.ok, false);
      if (result.ok) return;
      assert.equal(result.code, 'UNAUTHORIZED');
    }
  });
});
