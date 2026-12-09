import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  readCurrentCopyBrief,
  rememberCurrentCopyBrief,
  updateCurrentCopyBriefTone,
} from '@/server/ai/copy-brief-session';
import {
  COPY_PREVIEW_CHANNELS,
  COPY_PREVIEW_TONES,
  COPY_PREVIEW_DEFAULT_SCRIPT_PATH,
  COPY_PREVIEW_SCRIPT_PATH,
  resolveCopyPreviewScriptPath,
  runCopyPreview,
  type CopyPreviewBrief,
  type CopyPreviewRunner,
} from '@/server/ai/copy-preview';
import { generateCopyPreviewAction } from '@/server/actions/copy-preview';

/**
 * B7 Step 2 — the copy-preview bridge is authenticated, parameterless and
 * fail-closed.
 *
 * The bridge spawns the local CLI with fixed argv (no shell). These tests drive
 * it (a) with no authorization, (b) with an injected runner for the failure
 * modes, and (c) against the REAL script for the verified success path, so a
 * broken bridge cannot pass by mocking itself.
 */

const BRIEF: CopyPreviewBrief = {
  productId: 'a1b2c3d4-1111-4222-a333-444444444444',
  title: 'شلوار جین',
  fabricType: 'جین',
  season: 'تابستان',
  notes: '',
  tone: 'luxury',
};

const okRunner = (stdout: string): CopyPreviewRunner => async () => ({
  code: 0,
  stdout,
  stderr: '',
  timedOut: false,
  overflowed: false,
});

function documentWith(mutate: (doc: Record<string, unknown>) => void): string {
  const channel = (schemaId: string, draft: Record<string, unknown>, extra = {}) => ({
    task_type: schemaId,
    schema_id: schemaId,
    template_id: 't',
    schema_valid: true,
    provider: 'mock',
    model: 'mock-1',
    draft,
    ...extra,
  });
  const doc: Record<string, unknown> = {
    tool: 'fashion_copy_preview',
    version: 1,
    mode: 'dry-run',
    persisted: false,
    isolation: {
      provider: 'mock',
      model: 'mock-1',
      routing_policy: 'mock-only',
      network: 'sealed',
      database: 'not-connected',
      disk_writes: false,
      shell_execution: false,
      auto_save: false,
    },
    briefs: [
      {
        index: 0,
        entity_key: 'fashion/brief/x',
        ok: true,
        channels: {
          instagram_caption: channel('caption_proposal.v1', {
            caption_fa: 'کپشن', hashtags: ['#پاییز'], alt_text: 'تصویر',
          }),
          telegram_announcement: channel(
            'telegram_announcement.v1',
            { announcement_fa: 'خبر', hashtags: ['#پاییز'] },
            { rendered_text: 'خبر\n\n#پاییز', rendered_chars: 12, channel_cap: 4096 },
          ),
          seo_copy: channel(
            'seo_copy.v1',
            { meta_description_fa: 'م', web_copy_fa: 'متن', seo_keywords: ['جین'], rationale: 'دلیل' },
            { meta_description_chars: 1 },
          ),
        },
      },
    ],
  };
  mutate(doc);
  return JSON.stringify(doc);
}

describe('copy preview bridge — authority', () => {
  it('refuses without an authorized session and never spawns anything', async () => {
    let called = false;
    const result = await runCopyPreview(BRIEF, {
      authorized: false,
      runner: async () => {
        called = true;
        return { code: 0, stdout: '', stderr: '', timedOut: false, overflowed: false };
      },
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
    assert.equal(called, false);
  });

  it('refuses when the session holds no brief', async () => {
    const result = await runCopyPreview(null, { authorized: true });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'NO_BRIEF');
  });

  it('the server action refuses an anonymous caller (no request scope ⇒ no cookie jar)', async () => {
    const result = await generateCopyPreviewAction();
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
  });
});

describe('copy preview bridge — limits and refusals', () => {
  it('maps a timeout to PREVIEW_TIMEOUT', async () => {
    const result = await runCopyPreview(BRIEF, {
      authorized: true,
      runner: async () => ({ code: null, stdout: '', stderr: '', timedOut: true, overflowed: false }),
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'PREVIEW_TIMEOUT');
  });

  it('maps oversized output to PREVIEW_TOO_LARGE', async () => {
    const result = await runCopyPreview(BRIEF, {
      authorized: true,
      runner: async () => ({ code: null, stdout: '', stderr: '', timedOut: false, overflowed: true }),
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'PREVIEW_TOO_LARGE');
  });

  it('maps a non-zero CLI exit to PREVIEW_FAILED with a bounded stderr excerpt', async () => {
    const result = await runCopyPreview(BRIEF, {
      authorized: true,
      runner: async () => ({
        code: 1,
        stdout: '',
        stderr: 'fashion_copy_preview: brief[0] failed: OutputValidationError: too short\nsecond line',
        timedOut: false,
        overflowed: false,
      }),
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'PREVIEW_FAILED');
    assert.match(result.message, /OutputValidationError/);
    assert.ok(!result.message.includes('\n'));
  });

  it('maps a missing interpreter/script to PREVIEW_UNAVAILABLE', async () => {
    const result = await runCopyPreview(BRIEF, {
      authorized: true,
      runner: async () => ({
        code: null,
        stdout: '',
        stderr: '',
        timedOut: false,
        overflowed: false,
        spawnError: 'ENOENT',
      }),
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'PREVIEW_UNAVAILABLE');
  });
});

describe('copy preview bridge — contract of the subprocess answer', () => {
  it('rejects a document that claims a persisted run', async () => {
    const raw = documentWith((doc) => {
      doc.persisted = true;
    });
    const result = await runCopyPreview(BRIEF, { authorized: true, runner: okRunner(raw) });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'PREVIEW_INVALID_OUTPUT');
  });

  it('rejects a non-mock provider', async () => {
    const raw = documentWith((doc) => {
      const channels = (doc.briefs as Array<{ channels: Record<string, { provider: string }> }>)[0]
        ?.channels;
      if (channels !== undefined) channels.seo_copy!.provider = 'ollama';
    });
    const result = await runCopyPreview(BRIEF, { authorized: true, runner: okRunner(raw) });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'PREVIEW_INVALID_OUTPUT');
  });

  it('rejects a missing channel', async () => {
    const raw = documentWith((doc) => {
      const channels = (doc.briefs as Array<{ channels: Record<string, unknown> }>)[0]?.channels;
      if (channels !== undefined) delete channels.seo_copy;
    });
    const result = await runCopyPreview(BRIEF, { authorized: true, runner: okRunner(raw) });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'PREVIEW_INVALID_OUTPUT');
  });

  it('rejects a Telegram draft over its channel cap', async () => {
    const raw = documentWith((doc) => {
      const channels = (
        doc.briefs as Array<{ channels: Record<string, { rendered_chars: number }> }>
      )[0]?.channels;
      if (channels !== undefined) channels.telegram_announcement!.rendered_chars = 9_999;
    });
    const result = await runCopyPreview(BRIEF, { authorized: true, runner: okRunner(raw) });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'PREVIEW_INVALID_OUTPUT');
  });
});

describe('copy preview bridge — real local CLI', () => {
  for (const tone of COPY_PREVIEW_TONES) {
    it(`renders three contract-valid channels for tone ${tone}`, async () => {
      const result = await runCopyPreview({ ...BRIEF, tone }, { authorized: true });
      assert.equal(result.ok, true, result.ok ? '' : `${result.code}: ${result.message}`);
      if (!result.ok) return;
      assert.equal(result.brief.tone, tone);
      assert.deepEqual(Object.keys(result.channels).sort(), [...COPY_PREVIEW_CHANNELS].sort());
      for (const name of COPY_PREVIEW_CHANNELS) {
        assert.equal(result.channels[name].schemaValid, true, `${tone}/${name}`);
      }
      assert.ok((result.channels.telegram_announcement.renderedChars ?? 0) > 0, tone);
      const meta = result.channels.seo_copy.metaDescriptionChars ?? 0;
      assert.ok(meta > 0 && meta <= 160, `${tone}: meta ${meta}`);
      assert.match(result.channels.instagram_caption.draft.caption_fa as string, /.+/);
    });
  }

  it('runs the fixed script with no shell and returns three contract-valid channels', async () => {
    const result = await runCopyPreview(BRIEF, { authorized: true });
    assert.equal(result.ok, true, result.ok ? '' : `${result.code}: ${result.message}`);
    if (!result.ok) return;
    assert.equal(result.mode, 'dry-run');
    assert.equal(result.persisted, false);
    assert.equal(result.verification.provider, 'mock');
    assert.equal(result.verification.network, 'sealed');
    assert.equal(result.verification.writes, 'none');
    assert.deepEqual(Object.keys(result.channels).sort(), [...COPY_PREVIEW_CHANNELS].sort());
    for (const name of COPY_PREVIEW_CHANNELS) {
      assert.equal(result.channels[name].schemaValid, true, name);
      assert.equal(result.channels[name].provider, 'mock', name);
    }
    assert.ok((result.channels.telegram_announcement.renderedChars ?? 0) > 0);
    assert.ok(COPY_PREVIEW_SCRIPT_PATH.startsWith('/'));
  });
});

describe('copy preview bridge — tone allowlist', () => {
  it('publishes exactly the five renderer tones', () => {
    assert.deepEqual([...COPY_PREVIEW_TONES], ['luxury', 'casual', 'trendy', 'promo', 'minimal']);
  });

  it('keeps the two new tones on the real subprocess path', async () => {
    for (const tone of ['promo', 'minimal'] as const) {
      const result = await runCopyPreview({ ...BRIEF, tone }, { authorized: true });
      assert.equal(result.ok, true, result.ok ? '' : `${result.code}: ${result.message}`);
    }
  });
});

describe('copy preview bridge — script path resolution', () => {
  const MOUNTED = '/opt/b7/local/scripts/fashion_copy_preview.py';

  it('defaults to this checkout when nothing usable is configured', () => {
    for (const value of [undefined, '', '   ', 'relative/scripts/fashion_copy_preview.py']) {
      const env = value === undefined ? {} : { COMMERCE_COPY_PREVIEW_SCRIPT: value };
      assert.equal(resolveCopyPreviewScriptPath(env), COPY_PREVIEW_DEFAULT_SCRIPT_PATH, String(value));
    }
  });

  it('refuses a foreign file name, a suffixed command and a non-absolute path', () => {
    const rejected = [
      '/opt/b7/local/scripts/other.py',
      '/opt/b7/local/scripts/fashion_copy_preview.py; rm -rf /',
      '/opt/b7/local/scripts/fashion_copy_preview.py.bak',
      'opt/b7/local/scripts/fashion_copy_preview.py',
    ];
    for (const value of rejected) {
      assert.equal(
        resolveCopyPreviewScriptPath({ COMMERCE_COPY_PREVIEW_SCRIPT: value }),
        COPY_PREVIEW_DEFAULT_SCRIPT_PATH,
        value,
      );
    }
  });

  it('accepts an absolute path to the fixed script (the container mount)', () => {
    assert.equal(
      resolveCopyPreviewScriptPath({ COMMERCE_COPY_PREVIEW_SCRIPT: MOUNTED }),
      MOUNTED,
    );
  });
});

describe('copy brief session store', () => {
  it('returns the stored brief for its own operator only, and copies it', () => {
    rememberCurrentCopyBrief('owner-a', { ...BRIEF, title: 'مانتو پاییزی' });
    const read = readCurrentCopyBrief('owner-a');
    assert.equal(read?.title, 'مانتو پاییزی');
    assert.equal(readCurrentCopyBrief('someone-else'), null);
    if (read !== null) read.title = 'mutated';
    assert.equal(readCurrentCopyBrief('owner-a')?.title, 'مانتو پاییزی');
  });

  it('changes only the tone and keeps every product fact', () => {
    rememberCurrentCopyBrief('owner-b', { ...BRIEF, title: 'مانتو کتان', tone: 'luxury' });
    assert.equal(updateCurrentCopyBriefTone('owner-b', 'promo'), true);
    const read = readCurrentCopyBrief('owner-b');
    assert.equal(read?.tone, 'promo');
    assert.equal(read?.title, 'مانتو کتان');
    assert.equal(read?.fabricType, BRIEF.fabricType);
    assert.equal(read?.season, BRIEF.season);
    assert.equal(updateCurrentCopyBriefTone('nobody', 'minimal'), false);
  });
});
