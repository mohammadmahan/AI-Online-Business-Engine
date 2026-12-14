import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SocialPublishJobRecord } from '@/lib/social-schedule';

import {
  createLedgerSocialJobDispatcher,
  NO_APPROVED_PUBLICATION,
  type SocialPublishRunner,
} from '@/server/social-job-dispatch';
import type { SocialPublishResult } from '@/server/social-publish';

/**
 * D-197 Phase 2 — the dispatcher's mapping onto the D-196 ledger.
 *
 * `runPublish` is a fake, so no child process, credential or network call is
 * involved. The assertions pin the two rules that matter: only an APPROVED
 * publication may be dispatched, and a channel without a `PUBLISHED` receipt is
 * never reported as completed.
 */

const JOB: SocialPublishJobRecord = {
  id: '6c1f3a1e-1111-4222-a333-444444444444',
  parentJobId: null,
  productId: '02c012ec-117c-4ac0-9b5c-0cb9fd89344a',
  channel: 'TELEGRAM',
  scheduledAt: new Date('2026-12-13T08:00:00.000Z'),
  status: 'RUNNING',
  repeatCount: 1,
  currentIteration: 1,
  intervalHours: null,
  idempotencyKey: '6c1f3a1e-1111-4222-a333-444444444444:1:2026-12-13T08:00:00Z',
  lastError: null,
  lastErrorStack: null,
  attempts: 0,
  createdAt: new Date('2026-12-12T09:00:00.000Z'),
  updatedAt: new Date('2026-12-13T08:00:00.000Z'),
};

function publication(channelStatus: string, approved = true) {
  return {
    bundle_id: 'bundle|1',
    bundle_key: 'k',
    state: 'APPROVED',
    approved,
    dispatched: channelStatus === 'PUBLISHED',
    snapshot: {},
    channels: {
      instagram: { publish_key: 'ig', status: 'NOT_STARTED', receipt: null, attempts: 0, last_outcome: '', errors: [] },
      telegram: {
        publish_key: 'tg',
        status: channelStatus,
        receipt: null,
        attempts: 0,
        last_outcome: '',
        errors: [],
      },
    },
  };
}

function statusResult(channelStatus: string, approved = true): SocialPublishResult {
  return {
    ok: true,
    document: {
      product_id: JOB.productId,
      publications: [publication(channelStatus, approved)],
    },
  };
}

function fakeRunner(
  answers: SocialPublishResult[],
): { run: SocialPublishRunner; requests: unknown[] } {
  const requests: unknown[] = [];
  return {
    requests,
    run: async (request) => {
      requests.push(request);
      const next = answers.shift();
      if (next === undefined) {
        throw new Error('fake runner ran out of answers');
      }
      return next;
    },
  };
}

describe('createLedgerSocialJobDispatcher', () => {
  it('dispatches the approved bundle and reports PUBLISHED on a receipt', async () => {
    const fake = fakeRunner([
      statusResult('NOT_STARTED'),
      {
        ok: true,
        document: {
          bundle_id: 'bundle|1',
          bundle_key: 'k',
          state: 'DISPATCHED',
          already_dispatched: false,
          channels: {
            instagram: { publish_key: 'ig', status: 'NOT_STARTED', receipt: null, attempts: 0, last_outcome: '', errors: [] },
            telegram: { publish_key: 'tg', status: 'PUBLISHED', receipt: 42, attempts: 1, last_outcome: 'ok', errors: [] },
          },
        },
      },
    ]);
    const dispatch = createLedgerSocialJobDispatcher({ runPublish: fake.run });

    const result = await dispatch(JOB);
    assert.deepEqual(result, { status: 'PUBLISHED' });
    assert.deepEqual(fake.requests[0], { action: 'status', product_id: JOB.productId });
    assert.deepEqual(fake.requests[1], {
      action: 'dispatch',
      actor: 'social-scheduler',
      bundle_id: 'bundle|1',
    });
  });

  it('refuses when no approved publication exists', async () => {
    const fake = fakeRunner([statusResult('NOT_STARTED', false)]);
    const dispatch = createLedgerSocialJobDispatcher({ runPublish: fake.run });

    const result = await dispatch(JOB);
    assert.equal(result.status, 'FAILED');
    assert.equal(result.error, NO_APPROVED_PUBLICATION);
    assert.equal(fake.requests.length, 1);
  });

  it('does not re-dispatch a bundle whose channel is already PUBLISHED', async () => {
    // The only publication is approved AND published, so nothing is eligible:
    // the dispatcher refuses instead of sending the post twice.
    const fake = fakeRunner([statusResult('PUBLISHED')]);
    const dispatch = createLedgerSocialJobDispatcher({ runPublish: fake.run });
    const result = await dispatch(JOB);
    assert.equal(result.status, 'FAILED');
    assert.equal(fake.requests.length, 1);
  });

  it('reports FAILED with the channel outcome', async () => {
    const fake = fakeRunner([
      statusResult('NOT_STARTED'),
      {
        ok: true,
        document: {
          bundle_id: 'bundle|1',
          bundle_key: 'k',
          state: 'DISPATCHED',
          already_dispatched: false,
          channels: {
            instagram: { publish_key: 'ig', status: 'NOT_STARTED', receipt: null, attempts: 0, last_outcome: '', errors: [] },
            telegram: { publish_key: 'tg', status: 'FAILED', receipt: null, attempts: 1, last_outcome: 'telegram: 403', errors: ['telegram: 403'] },
          },
        },
      },
    ]);
    const dispatch = createLedgerSocialJobDispatcher({ runPublish: fake.run });
    const result = await dispatch(JOB);
    assert.deepEqual(result, { status: 'FAILED', error: 'telegram: 403' });
  });

  it('treats a non-receipt channel status as UNKNOWN', async () => {
    const fake = fakeRunner([
      statusResult('NOT_STARTED'),
      {
        ok: true,
        document: {
          bundle_id: 'bundle|1',
          bundle_key: 'k',
          state: 'DISPATCHED',
          already_dispatched: false,
          channels: {
            instagram: { publish_key: 'ig', status: 'NOT_STARTED', receipt: null, attempts: 0, last_outcome: '', errors: [] },
            telegram: { publish_key: 'tg', status: 'UNKNOWN', receipt: null, attempts: 1, last_outcome: '', errors: [] },
          },
        },
      },
    ]);
    const dispatch = createLedgerSocialJobDispatcher({ runPublish: fake.run });
    const result = await dispatch(JOB);
    assert.deepEqual(result, { status: 'UNKNOWN' });
  });

  it('fails closed when the ledger itself refuses', async () => {
    const fake = fakeRunner([{ ok: false, code: 'LEDGER_ERROR', message: 'boom' }]);
    const dispatch = createLedgerSocialJobDispatcher({ runPublish: fake.run });
    const result = await dispatch(JOB);
    assert.equal(result.status, 'FAILED');
    assert.match(result.error ?? '', /LEDGER_ERROR/);
  });
});
