import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SocialPublishJobRecord } from '@/lib/social-schedule';

import {
  BUNDLE_MISMATCH,
  CURRENT_INPUTS_UNAVAILABLE,
  MISSING_BUNDLE,
  NO_APPROVED_PUBLICATION,
  createLedgerSocialJobDispatcher,
  ledgerDeliveryMode,
  type SocialCurrentInputsLoader,
  type SocialPublishRunner,
} from '@/server/social-job-dispatch';
import type { SocialPublishResult } from '@/server/social-publish';

/**
 * D-197 Phase 1 — the dispatcher's mapping onto the D-196 ledger.
 *
 * `runPublish`, the current-inputs reader and the publication status are all
 * fakes, so no child process, credential or network call is involved. These
 * tests pin the Phase 1 rules:
 *
 *  - a job is bound to its exact `bundle_id`;
 *  - the status read and dispatch request carry that bundle, never a guess;
 *  - the dispatch request carries only the job's channel and the current inputs;
 *  - a failed/unknown receipt is never reported as completed.
 */

const PRODUCT_ID = '02c012ec-117c-4ac0-9b5c-0cb9fd89344a';
const BUNDLE_ID = 'social-bundle|1';
const CURRENT_INPUTS = {
  id: PRODUCT_ID,
  title: 'شومیز ابریشمی یقه گرد',
  descriptionRaw: 'شومیز ابریشمی یقه گرد مناسب چهارفصل',
  metaDescription: 'توضیح متای آزمایشی',
  media: [{ media_hash: 'a'.repeat(64), storage_path: '/tmp/media/a.jpg' }],
};

function job(overrides: Partial<SocialPublishJobRecord> = {}): SocialPublishJobRecord {
  return {
    id: '6c1f3a1e-1111-4222-a333-444444444444',
    parentJobId: null,
    productId: PRODUCT_ID,
    bundleId: BUNDLE_ID,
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
    ...overrides,
  };
}

function channel(
  status: string,
  overrides: Partial<{
    publish_key: string;
    receipt: number | null;
    attempts: number;
    last_outcome: string;
  }> = {},
) {
  return {
    publish_key: 'key',
    status,
    receipt: status === 'PUBLISHED' ? 1 : null,
    attempts: status === 'NOT_STARTED' ? 0 : 1,
    last_outcome: '',
    errors: [],
    ...overrides,
  };
}

function publication(
  overrides: {
    bundleId?: string;
    approved?: boolean;
    state?: string;
    telegram?: string;
    instagram?: string;
    telegramOutcome?: string;
  } = {},
) {
  const bundleId = overrides.bundleId ?? BUNDLE_ID;
  return {
    bundle_id: bundleId,
    bundle_key: 'k',
    state: overrides.state ?? (overrides.approved === false ? 'IN_REVIEW' : 'APPROVED'),
    approved: overrides.approved ?? true,
    dispatched: false,
    snapshot: {},
    channels: {
      instagram: channel(overrides.instagram ?? 'NOT_STARTED', { publish_key: 'ig' }),
      telegram: channel(overrides.telegram ?? 'NOT_STARTED', {
        publish_key: 'tg',
        last_outcome: overrides.telegramOutcome ?? '',
      }),
    },
  };
}

function statusResult(
  overrides: {
    bundleId?: string;
    approved?: boolean;
    telegram?: string;
    instagram?: string;
    publications?: Array<ReturnType<typeof publication>>;
  } = {},
): SocialPublishResult {
  return {
    ok: true,
    document: {
      product_id: PRODUCT_ID,
      publications: overrides.publications ?? [publication(overrides)],
    },
  };
}

function dispatchResult(
  overrides: {
    bundleId?: string;
    telegram?: string;
    instagram?: string;
    telegramOutcome?: string;
  } = {},
): SocialPublishResult {
  const bundleId = overrides.bundleId ?? BUNDLE_ID;
  return {
    ok: true,
    document: {
      bundle_id: bundleId,
      bundle_key: 'k',
      state: 'DISPATCHED',
      already_dispatched: false,
      channels: {
        instagram: channel(overrides.instagram ?? 'NOT_STARTED', {
          publish_key: 'ig',
          receipt: overrides.instagram === 'PUBLISHED' ? 2 : null,
        }),
        telegram: channel(overrides.telegram ?? 'NOT_STARTED', {
          publish_key: 'tg',
          receipt: overrides.telegram === 'PUBLISHED' ? 1 : null,
          last_outcome: overrides.telegramOutcome ?? '',
        }),
      },
    },
  };
}

function fakeRunner(answers: SocialPublishResult[]): {
  run: SocialPublishRunner;
  requests: unknown[];
} {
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

function currentInputsLoader(
  result: Awaited<ReturnType<SocialCurrentInputsLoader>> = {
    ok: true,
    currentInputs: CURRENT_INPUTS,
  },
): SocialCurrentInputsLoader {
  return async () => result;
}

describe('createLedgerSocialJobDispatcher — exact bundle and channel', () => {
  it('dispatches the exact approved bundle on the job channel with current inputs', async () => {
    const fake = fakeRunner([
      statusResult(),
      dispatchResult({ telegram: 'PUBLISHED' }),
    ]);
    const dispatch = createLedgerSocialJobDispatcher({
      runPublish: fake.run,
      loadCurrentInputs: currentInputsLoader(),
    });

    const result = await dispatch(job());
    assert.deepEqual(result, { status: 'PUBLISHED', delivery: 'mock' });
    assert.deepEqual(fake.requests[0], {
      action: 'status',
      product_id: PRODUCT_ID,
      bundle_id: BUNDLE_ID,
    });
    assert.deepEqual(fake.requests[1], {
      action: 'dispatch',
      actor: 'social-scheduler',
      bundle_id: BUNDLE_ID,
      channel: 'telegram',
      current_inputs: CURRENT_INPUTS,
    });
  });

  it('sends only instagram for an Instagram job', async () => {
    const fake = fakeRunner([
      statusResult(),
      dispatchResult({ instagram: 'PUBLISHED' }),
    ]);
    const dispatch = createLedgerSocialJobDispatcher({
      runPublish: fake.run,
      loadCurrentInputs: currentInputsLoader(),
    });

    const result = await dispatch(job({ channel: 'INSTAGRAM' }));
    assert.deepEqual(result, { status: 'PUBLISHED', delivery: 'mock' });
    const request = fake.requests[1] as { channel?: string };
    assert.equal(request.channel, 'instagram');
  });

  it('fails closed when the job has no approved bundle', async () => {
    const fake = fakeRunner([]);
    const dispatch = createLedgerSocialJobDispatcher({
      runPublish: fake.run,
      loadCurrentInputs: currentInputsLoader(),
    });

    const result = await dispatch(job({ bundleId: null }));
    assert.equal(result.status, 'FAILED');
    assert.equal(result.error, MISSING_BUNDLE);
    assert.equal(fake.requests.length, 0);
  });

  it('selects only the publication with the exact bundle id', async () => {
    const fake = fakeRunner([
      statusResult({
        publications: [
          publication({ bundleId: 'social-bundle|other', approved: true }),
          publication({ bundleId: BUNDLE_ID, approved: true }),
        ],
      }),
      dispatchResult({ telegram: 'PUBLISHED' }),
    ]);
    const dispatch = createLedgerSocialJobDispatcher({
      runPublish: fake.run,
      loadCurrentInputs: currentInputsLoader(),
    });

    const result = await dispatch(job());
    assert.deepEqual(result, { status: 'PUBLISHED', delivery: 'mock' });
    assert.equal(
      (fake.requests[1] as { bundle_id?: string }).bundle_id,
      BUNDLE_ID,
    );
  });

  it('refuses when the exact bundle is missing or not approved', async () => {
    for (const answer of [
      statusResult({ publications: [] }),
      statusResult({ approved: false }),
      statusResult({ bundleId: 'social-bundle|other' }),
    ]) {
      const fake = fakeRunner([answer]);
      const dispatch = createLedgerSocialJobDispatcher({
        runPublish: fake.run,
        loadCurrentInputs: currentInputsLoader(),
      });
      const result = await dispatch(job());
      assert.equal(result.status, 'FAILED');
      assert.equal(result.error, NO_APPROVED_PUBLICATION);
      assert.equal(fake.requests.length, 1);
    }
  });

  it('does not re-dispatch a channel that is already PUBLISHED', async () => {
    const fake = fakeRunner([statusResult({ telegram: 'PUBLISHED' })]);
    const dispatch = createLedgerSocialJobDispatcher({
      runPublish: fake.run,
      loadCurrentInputs: currentInputsLoader(),
    });

    const result = await dispatch(job());
    assert.equal(result.status, 'FAILED');
    assert.equal(result.error, NO_APPROVED_PUBLICATION);
    assert.equal(fake.requests.length, 1);
  });

  it('requires current product inputs before dispatch', async () => {
    const fake = fakeRunner([statusResult()]);
    const dispatch = createLedgerSocialJobDispatcher({
      runPublish: fake.run,
      loadCurrentInputs: currentInputsLoader({
        ok: false,
        error: 'SNAPSHOT_DRIFT: تصویر تأییدشده پیدا نشد.',
      }),
    });

    const result = await dispatch(job());
    assert.equal(result.status, 'FAILED');
    assert.match(result.error ?? '', /SNAPSHOT_DRIFT/);
    assert.equal(fake.requests.length, 1);
  });

  it('fails closed when no current-input reader/repository is available', async () => {
    const fake = fakeRunner([statusResult()]);
    const dispatch = createLedgerSocialJobDispatcher({ runPublish: fake.run });

    const result = await dispatch(job());
    assert.equal(result.status, 'FAILED');
    assert.equal(result.error, CURRENT_INPUTS_UNAVAILABLE);
    assert.equal(fake.requests.length, 1);
  });

  it('reports a canonical SNAPSHOT_DRIFT refusal without claiming completion', async () => {
    const fake = fakeRunner([
      statusResult(),
      { ok: false, code: 'SNAPSHOT_DRIFT', message: 'product changed' },
    ]);
    const dispatch = createLedgerSocialJobDispatcher({
      runPublish: fake.run,
      loadCurrentInputs: currentInputsLoader(),
    });

    const result = await dispatch(job());
    assert.equal(result.status, 'FAILED');
    assert.match(result.error ?? '', /SNAPSHOT_DRIFT/);
  });

  it('fails when dispatch returns a different bundle id', async () => {
    const fake = fakeRunner([
      statusResult(),
      dispatchResult({ bundleId: 'social-bundle|other', telegram: 'PUBLISHED' }),
    ]);
    const dispatch = createLedgerSocialJobDispatcher({
      runPublish: fake.run,
      loadCurrentInputs: currentInputsLoader(),
    });

    const result = await dispatch(job());
    assert.equal(result.status, 'FAILED');
    assert.equal(result.error, BUNDLE_MISMATCH);
  });

  it('maps only the job channel and reports FAILED with its reason', async () => {
    const fake = fakeRunner([
      statusResult(),
      dispatchResult({
        instagram: 'PUBLISHED',
        telegram: 'FAILED',
        telegramOutcome: 'telegram: 403',
      }),
    ]);
    const dispatch = createLedgerSocialJobDispatcher({
      runPublish: fake.run,
      loadCurrentInputs: currentInputsLoader(),
    });

    const result = await dispatch(job());
    assert.deepEqual(result, { status: 'FAILED', error: 'telegram: 403' });
  });

  it('treats a non-receipt channel status as UNKNOWN', async () => {
    const fake = fakeRunner([
      statusResult(),
      dispatchResult({ telegram: 'UNKNOWN' }),
    ]);
    const dispatch = createLedgerSocialJobDispatcher({
      runPublish: fake.run,
      loadCurrentInputs: currentInputsLoader(),
    });

    const result = await dispatch(job());
    assert.deepEqual(result, { status: 'UNKNOWN' });
  });

  it('fails closed when the ledger itself refuses status', async () => {
    const fake = fakeRunner([{ ok: false, code: 'LEDGER_ERROR', message: 'boom' }]);
    const dispatch = createLedgerSocialJobDispatcher({
      runPublish: fake.run,
      loadCurrentInputs: currentInputsLoader(),
    });

    const result = await dispatch(job());
    assert.equal(result.status, 'FAILED');
    assert.match(result.error ?? '', /LEDGER_ERROR/);
  });
});

/**
 * D-197 Phase 3 — the dispatcher names the delivery it produced.
 *
 * It is the only code that knows which adapter the bridge will pick, so the mode
 * is decided here, from the SAME gates the bridge and the CLI read: a flag alone
 * is not enough, the credential must be present too. Nothing is sent in this test.
 */
describe('ledgerDeliveryMode — mock unless flag AND credential are set', () => {
  it('is mock when the flag is closed, even with a credential present', () => {
    assert.equal(
      ledgerDeliveryMode('telegram', {
        TELEGRAM_LIVE_ENABLED: 'false',
        TELEGRAM_BOT_TOKEN: 'present',
      }),
      'mock',
    );
    assert.equal(
      ledgerDeliveryMode('instagram', {
        INSTAGRAM_LIVE_ENABLED: 'false',
        INSTAGRAM_ACCESS_TOKEN: 'present',
        INSTAGRAM_ACCOUNT_ID: 'present',
      }),
      'mock',
    );
  });

  it('is mock when the flag is open but the credential is missing', () => {
    assert.equal(ledgerDeliveryMode('telegram', { TELEGRAM_LIVE_ENABLED: 'true' }), 'mock');
    assert.equal(
      ledgerDeliveryMode('instagram', {
        INSTAGRAM_LIVE_ENABLED: 'true',
        INSTAGRAM_ACCESS_TOKEN: 'present',
      }),
      'mock',
    );
  });

  it('is live only when both are set', () => {
    assert.equal(
      ledgerDeliveryMode('telegram', {
        TELEGRAM_LIVE_ENABLED: 'true',
        TELEGRAM_BOT_TOKEN: 'present',
      }),
      'live',
    );
    assert.equal(
      ledgerDeliveryMode('instagram', {
        INSTAGRAM_LIVE_ENABLED: 'true',
        INSTAGRAM_ACCESS_TOKEN: 'present',
        INSTAGRAM_ACCOUNT_ID: 'present',
      }),
      'live',
    );
  });

  it('treats an empty environment as mock', () => {
    assert.equal(ledgerDeliveryMode('telegram', {}), 'mock');
    assert.equal(ledgerDeliveryMode('instagram', {}), 'mock');
  });
});
