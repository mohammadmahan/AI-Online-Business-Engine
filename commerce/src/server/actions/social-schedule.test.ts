import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  cancelSocialPublicationAction,
  listPendingSocialPublicationsAction,
  scheduleSocialPublicationAction,
} from '@/server/actions/social-schedule';

/**
 * D-197 Phase 1 — scheduling is an ADMIN operation.
 *
 * With no request scope the admin session is `null` — what an unauthenticated
 * POST to an action id looks like. The refusal must arrive before the body,
 * the repository or the database is consulted, so a malformed body is still
 * `UNAUTHORIZED`, not a validation error.
 */

const VALID_ID = '00000000-0000-4000-8000-000000000000';

const BODY = {
  channel: 'TELEGRAM',
  scheduledAt: '2027-01-05T12:30:00.000Z',
};

describe('social scheduling actions — anonymous denial', () => {
  it('refuses to schedule, with a well-formed body', async () => {
    const result = await scheduleSocialPublicationAction(VALID_ID, BODY);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
    assert.match(result.message, /وارد شوید/);
  });

  it('refuses to schedule a malformed body as UNAUTHORIZED', async () => {
    const result = await scheduleSocialPublicationAction('not-a-uuid', { channel: 'X' });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
  });

  it('refuses to list with a non-object body', async () => {
    const result = await listPendingSocialPublicationsAction(null);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
  });

  it('refuses to cancel, with a valid and an invalid id', async () => {
    for (const id of [VALID_ID, 'nope', null]) {
      const result = await cancelSocialPublicationAction(id);
      assert.equal(result.ok, false);
      if (result.ok) return;
      assert.equal(result.code, 'UNAUTHORIZED');
    }
  });
});
