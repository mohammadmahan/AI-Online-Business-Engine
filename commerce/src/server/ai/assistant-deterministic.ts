/**
 * D-190 — the deterministic B7 engine as the assistant's offline mode.
 *
 * `/admin/assistant` had exactly one engine: the loopback Python bridge over
 * local Ollama (D-176). With Ollama stopped, every request failed closed with
 * `AI_UNAVAILABLE` and the merchant got no copy at all.
 *
 * This module adds a SECOND, deterministic engine: the same local CLI the B7
 * copy-preview panel uses (`fashion_copy_preview.py`), which renders the three
 * channels from the brief's own fields with no model and no network.
 *
 * Boundaries kept from D-176:
 *  - the session is re-checked in the action before this module runs;
 *  - the brief is validated here (lengths, allowlisted tone, no PII, no URLs);
 *  - the child process stays argv-only, `shell: false`, minimal environment,
 *    time- and output-capped, and its document is shape-checked again by
 *    `parseCopyPreviewOutput`;
 *  - nothing is persisted, published or sent.
 */

import {
  hasPii,
  validateAssistantInput,
  type AssistantChannel,
  type AssistantFailureCode,
  type AssistantResult,
} from './assistant';
import {
  COPY_PREVIEW_TONES,
  runCopyPreview,
  type CopyPreviewBrief,
  type CopyPreviewResult,
  type CopyPreviewRunner,
  type CopyPreviewTone,
} from './copy-preview';

export const DETERMINISTIC_PROVIDER = 'b7-deterministic';
export const DETERMINISTIC_MODEL = 'mock-1';
export const DETERMINISTIC_FALLBACK_WARNING =
  'پل هوش مصنوعی محلی پاسخ نداد؛ متن با موتور قطعی B7 ساخته شد.';

/** Codes that mean "the bridge could not answer" — never an auth failure. */
const FALLBACK_CODES: ReadonlySet<AssistantFailureCode> = new Set([
  'AI_UNAVAILABLE',
  'AI_TIMEOUT',
  'AI_NOT_CONFIGURED',
]);

const PRODUCT_ID_RE = /^[A-Za-z0-9-]{0,64}$/;

export interface DeterministicBriefInput {
  productId?: string;
  title: string;
  fabricType: string;
  season: string;
  notes?: string;
  tone?: CopyPreviewTone;
}

export type DeterministicBriefValidation =
  | { ok: true; brief: CopyPreviewBrief }
  | { ok: false; field: string };

function clean(value: unknown, min: number, max: number): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const text = value.trim();
  return text.length < min || text.length > max ? null : text;
}

/**
 * Validates a merchant-entered brief. The tone allowlist is the renderer's own
 * five-tone list, so the browser can never pass an arbitrary string to the CLI.
 */
export function validateDeterministicBrief(input: unknown): DeterministicBriefValidation {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, field: 'form' };
  }
  const record = input as Record<string, unknown>;
  const allowed = new Set(['productId', 'title', 'fabricType', 'season', 'notes', 'tone']);
  if (Object.keys(record).some((key) => !allowed.has(key))) {
    return { ok: false, field: 'form' };
  }

  const title = clean(record.title, 2, 200);
  if (title === null) return { ok: false, field: 'title' };
  const fabricType = clean(record.fabricType, 2, 60);
  if (fabricType === null) return { ok: false, field: 'fabricType' };
  const season = clean(record.season, 1, 40);
  if (season === null) return { ok: false, field: 'season' };
  const notes = clean(record.notes ?? '', 0, 1000);
  if (notes === null) return { ok: false, field: 'notes' };

  const tone = record.tone ?? 'luxury';
  if (typeof tone !== 'string' || !(COPY_PREVIEW_TONES as readonly string[]).includes(tone)) {
    return { ok: false, field: 'tone' };
  }

  const rawProductId = record.productId ?? '';
  if (typeof rawProductId !== 'string' || !PRODUCT_ID_RE.test(rawProductId)) {
    return { ok: false, field: 'productId' };
  }

  for (const [field, value] of [
    ['title', title],
    ['fabricType', fabricType],
    ['season', season],
    ['notes', notes],
  ] as const) {
    if (hasPii(value)) return { ok: false, field };
  }

  return {
    ok: true,
    brief: {
      productId: rawProductId,
      title,
      fabricType,
      season,
      notes,
      tone: tone as CopyPreviewTone,
    },
  };
}

export interface DeterministicCopyDeps {
  /** Re-checked inside the action; a Server Action id is its own entry point. */
  authorized: boolean;
  runner?: CopyPreviewRunner;
}

/**
 * The offline generation path: one brief in, the three B7 channels out.
 * A missing session or an invalid brief is refused before the CLI runs.
 */
export async function runDeterministicCopy(
  input: unknown,
  deps: DeterministicCopyDeps,
): Promise<CopyPreviewResult> {
  if (!deps.authorized) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'برای ساخت کپی ابتدا وارد شوید.' };
  }
  const validated = validateDeterministicBrief(input);
  if (!validated.ok) {
    return {
      ok: false,
      code: 'INVALID_TONE',
      message:
        validated.field === 'tone'
          ? 'لحن انتخاب‌شده پشتیبانی نمی‌شود؛ یکی از پنج لحن را انتخاب کنید.'
          : 'مشخصات ورودی معتبر نیست؛ عنوان، جنس و فصل را کامل کنید و دادهٔ تماس ننویسید.',
    };
  }
  return runCopyPreview(validated.brief, {
    authorized: true,
    ...(deps.runner ? { runner: deps.runner } : {}),
  });
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function list(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

/** The channel's draft in the single-channel proposal shape D-176 defines. */
function proposalFor(
  channel: AssistantChannel,
  result: Extract<CopyPreviewResult, { ok: true }>,
): Record<string, unknown> {
  if (channel === 'seo_copy') {
    const draft = result.channels.seo_copy.draft;
    return {
      meta_description_fa: str(draft.meta_description_fa),
      web_copy_fa: str(draft.web_copy_fa),
      seo_keywords: list(draft.seo_keywords),
      rationale: str(draft.rationale),
    };
  }
  if (channel === 'instagram_caption') {
    const draft = result.channels.instagram_caption.draft;
    return {
      caption_fa: str(draft.caption_fa),
      hashtags: list(draft.hashtags),
      alt_text: str(draft.alt_text),
    };
  }
  const draft = result.channels.telegram_announcement.draft;
  const cta = str(draft.cta_fa);
  return {
    announcement_fa: str(draft.announcement_fa),
    hashtags: list(draft.hashtags),
    ...(cta === '' ? {} : { cta_fa: cta }),
  };
}

/**
 * Single-channel fallback used by the bridge action.
 *
 * Returns `null` when the input itself is invalid or the engine refused, so the
 * caller can report the bridge's own error instead of a second, vague one.
 */
export async function runDeterministicAssistantFallback(
  input: unknown,
  deps: DeterministicCopyDeps,
): Promise<AssistantResult | null> {
  if (!deps.authorized) {
    return null;
  }
  const validated = validateAssistantInput(input);
  if (!validated.ok) {
    return null;
  }
  const value = validated.value;

  const copy = await runCopyPreview(
    {
      productId: '',
      title: value.title,
      fabricType: value.fabricType,
      season: value.season,
      notes: value.notes ?? '',
      tone: value.tone ?? 'luxury',
    },
    { authorized: true, ...(deps.runner ? { runner: deps.runner } : {}) },
  );
  if (!copy.ok) {
    return null;
  }

  return {
    ok: true,
    channel: value.channel,
    mode: 'dry-run',
    proposal: proposalFor(value.channel, copy),
    provider: DETERMINISTIC_PROVIDER,
    model: DETERMINISTIC_MODEL,
    usage: { fallback: true, engine: 'fashion_copy_preview' },
    warnings: [DETERMINISTIC_FALLBACK_WARNING],
  };
}

/** True when a bridge failure is worth retrying on the deterministic engine. */
export function isFallbackCandidate(code: AssistantFailureCode): boolean {
  return FALLBACK_CODES.has(code);
}
