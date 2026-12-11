import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { validateAssistantInput } from '@/server/ai/assistant';
import {
  DETERMINISTIC_PROVIDER,
  isFallbackCandidate,
  runDeterministicAssistantFallback,
  runDeterministicCopy,
  validateDeterministicBrief,
} from '@/server/ai/assistant-deterministic';
import type { CopyPreviewRunner } from '@/server/ai/copy-preview';

const BRIEF = {
  productId: 'd1f47085-976c-4227-b915-0250fa75d0ba',
  title: 'مانتو کتان جلو بسته',
  fabricType: 'کتان',
  season: 'بهار و تابستان',
  notes: '',
  tone: 'promo' as const,
};

const DOCUMENT = JSON.stringify({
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
        instagram_caption: {
          task_type: 'caption',
          schema_id: 'caption_proposal.v1',
          template_id: 't',
          schema_valid: true,
          provider: 'mock',
          model: 'mock-1',
          draft: { caption_fa: 'کپشن', hashtags: ['#پاییز'], alt_text: 'تصویر' },
        },
        telegram_announcement: {
          task_type: 'announcement',
          schema_id: 'telegram_announcement.v1',
          template_id: 't',
          schema_valid: true,
          provider: 'mock',
          model: 'mock-1',
          draft: { announcement_fa: 'خبر', hashtags: ['#پاییز'], cta_fa: 'سفارش' },
          rendered_text: 'خبر\n\n#پاییز',
          rendered_chars: 12,
          channel_cap: 4096,
        },
        seo_copy: {
          task_type: 'seo',
          schema_id: 'seo_copy.v1',
          template_id: 't',
          schema_valid: true,
          provider: 'mock',
          model: 'mock-1',
          draft: {
            meta_description_fa: 'م',
            web_copy_fa: 'متن',
            seo_keywords: ['جین'],
            rationale: 'دلیل',
          },
          meta_description_chars: 1,
        },
      },
    },
  ],
});

const okRunner: CopyPreviewRunner = async () => ({
  code: 0,
  stdout: DOCUMENT,
  stderr: '',
  timedOut: false,
  overflowed: false,
});

describe('deterministic assistant — brief validation', () => {
  it('accepts all five renderer tones, including promo and minimal', () => {
    for (const tone of ['luxury', 'casual', 'trendy', 'promo', 'minimal']) {
      const result = validateDeterministicBrief({ ...BRIEF, tone });
      assert.equal(result.ok, true, tone);
    }
  });

  it('refuses a sixth tone, unknown fields and contact data', () => {
    assert.deepEqual(validateDeterministicBrief({ ...BRIEF, tone: 'bold' }), {
      ok: false,
      field: 'tone',
    });
    assert.deepEqual(validateDeterministicBrief({ ...BRIEF, price: 10 }), {
      ok: false,
      field: 'form',
    });
    assert.deepEqual(validateDeterministicBrief({ ...BRIEF, notes: 'تماس 09123456789' }), {
      ok: false,
      field: 'notes',
    });
  });

  it('refuses a product id that is not a plain identifier', () => {
    assert.deepEqual(validateDeterministicBrief({ ...BRIEF, productId: '../../etc' }), {
      ok: false,
      field: 'productId',
    });
  });

  it('the single-channel validator also accepts the two new tones', () => {
    for (const tone of ['promo', 'minimal']) {
      const result = validateAssistantInput({
        channel: 'seo_copy',
        title: 'مانتو کتان',
        fabricType: 'کتان',
        season: 'تابستان',
        tone,
      });
      assert.equal(result.ok, true, tone);
    }
  });
});

describe('deterministic assistant — three channels', () => {
  it('refuses an anonymous caller without running the engine', async () => {
    let called = false;
    const result = await runDeterministicCopy(BRIEF, {
      authorized: false,
      runner: async () => {
        called = true;
        return { code: 0, stdout: '', stderr: '', timedOut: false, overflowed: false };
      },
    });
    assert.equal(result.ok, false);
    assert.equal(called, false);
  });

  it('returns the three contract-checked channels', async () => {
    const result = await runDeterministicCopy(BRIEF, { authorized: true, runner: okRunner });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(Object.keys(result.channels).sort(), [
      'instagram_caption',
      'seo_copy',
      'telegram_announcement',
    ]);
    assert.equal(result.verification.provider, 'mock');
    assert.equal(result.verification.writes, 'none');
  });

  it('refuses an invalid brief before the engine runs', async () => {
    let called = false;
    const result = await runDeterministicCopy(
      { ...BRIEF, title: '' },
      {
        authorized: true,
        runner: async () => {
          called = true;
          return { code: 0, stdout: DOCUMENT, stderr: '', timedOut: false, overflowed: false };
        },
      },
    );
    assert.equal(result.ok, false);
    assert.equal(called, false);
  });
});

describe('deterministic assistant — bridge fallback', () => {
  const INPUT = {
    channel: 'instagram_caption' as const,
    title: 'مانتو کتان',
    fabricType: 'کتان',
    season: 'تابستان',
    notes: '',
    tone: 'minimal' as const,
  };

  it('only availability failures fall back', () => {
    assert.equal(isFallbackCandidate('AI_UNAVAILABLE'), true);
    assert.equal(isFallbackCandidate('AI_TIMEOUT'), true);
    assert.equal(isFallbackCandidate('AI_NOT_CONFIGURED'), true);
    for (const code of ['UNAUTHORIZED', 'AI_UNAUTHORIZED', 'AI_REFUSED', 'VALIDATION_ERROR'] as const) {
      assert.equal(isFallbackCandidate(code), false, code);
    }
  });

  it('maps each requested channel onto its proposal shape', async () => {
    for (const [channel, key] of [
      ['seo_copy', 'web_copy_fa'],
      ['instagram_caption', 'caption_fa'],
      ['telegram_announcement', 'announcement_fa'],
    ] as const) {
      const result = await runDeterministicAssistantFallback(
        { ...INPUT, channel },
        { authorized: true, runner: okRunner },
      );
      assert.ok(result !== null);
      assert.equal(result.ok, true);
      if (!result.ok) return;
      assert.equal(result.channel, channel);
      assert.equal(result.provider, DETERMINISTIC_PROVIDER);
      assert.equal(result.mode, 'dry-run');
      assert.equal(typeof result.proposal[key], 'string');
      assert.equal(result.warnings.length, 1);
    }
  });

  it('answers null when unauthorized, invalid or refused by the engine', async () => {
    assert.equal(
      await runDeterministicAssistantFallback(INPUT, { authorized: false, runner: okRunner }),
      null,
    );
    assert.equal(
      await runDeterministicAssistantFallback(
        { ...INPUT, title: '' },
        { authorized: true, runner: okRunner },
      ),
      null,
    );
    assert.equal(
      await runDeterministicAssistantFallback(INPUT, {
        authorized: true,
        runner: async () => ({
          code: 1,
          stdout: '',
          stderr: 'refused',
          timedOut: false,
          overflowed: false,
        }),
      }),
      null,
    );
  });
});
