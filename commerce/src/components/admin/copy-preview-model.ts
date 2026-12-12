/**
 * B7 Step 3 — presentation model for the merchant copy preview.
 *
 * Kept free of React so the rules that matter are testable without a DOM:
 *  - which sections/fields each channel contributes;
 *  - which generated fields may be transferred into the existing product form
 *    (ONLY `seo_copy.web_copy_fa` → `descriptionRaw`, the one field the form has);
 *  - the Persian loading/success/error states;
 *  - the repeated-click guard and the "apply only on click" boundary.
 */

import { buildSocialPosts } from '@/lib/social-copy';
import type {
  CopyPreviewChannelName,
  CopyPreviewFailureCode,
  CopyPreviewResult,
  CopyPreviewTone,
} from '@/server/ai/copy-preview';

/** The five tones the renderer supports, in the order the selector shows them. */
export const COPY_PREVIEW_TONE_OPTIONS: readonly { value: CopyPreviewTone; label: string }[] = [
  { value: 'luxury', label: 'لوکس' },
  { value: 'casual', label: 'روزمره' },
  { value: 'trendy', label: 'مدروز' },
  { value: 'promo', label: 'پیشنهاد ویژه' },
  { value: 'minimal', label: 'مینیمال' },
];

export type CopyPreviewSuccess = Extract<CopyPreviewResult, { ok: true }>;

/** The only product-form state a preview may populate. */
export type ApplyTarget = 'descriptionRaw';

const APPLY_TARGETS: Record<string, ApplyTarget> = {
  'seo_copy.web_copy_fa': 'descriptionRaw',
};

export function applyTargetFor(fieldId: string): ApplyTarget | null {
  return APPLY_TARGETS[fieldId] ?? null;
}

export interface PreviewField {
  id: string;
  label: string;
  value: string;
}

export interface PreviewSection {
  id: CopyPreviewChannelName;
  title: string;
  schemaId: string;
  /**
   * The exact text a publisher would send, produced by the SAME deterministic
   * formatter the social outbox will use (`@/lib/social-copy`). Present only
   * for the two social channels and only when there is usable text.
   */
  post?: PreviewPost;
  fields: PreviewField[];
}

/** One channel's ready-to-send text and its own copy feedback. */
export interface PreviewPost {
  /** Stable id for the copy state; never an apply target. */
  id: string;
  label: string;
  value: string;
  successMessage: string;
  failureMessage: string;
}

/** The copy ids of the two ready-to-send post blocks. */
export const SOCIAL_POST_IDS = {
  instagram: 'instagram_caption.post_text',
  telegram: 'telegram_announcement.post_text',
} as const;

/**
 * B7 social preview — the exact text per channel for the CURRENT tone.
 *
 * It calls the formatter itself instead of joining fields in the browser, so
 * the preview and the future queue can never disagree about the caption, the
 * hashtags or the Telegram body. Pure: no state and no I/O.
 */
export function socialPostTexts(result: CopyPreviewSuccess): {
  instagram: string;
  telegram: string;
} {
  const posts = buildSocialPosts({
    instagram_caption: result.channels.instagram_caption,
    telegram_announcement: result.channels.telegram_announcement,
  });
  return {
    instagram: posts.find((post) => post.channel === 'INSTAGRAM')?.content ?? '',
    telegram: posts.find((post) => post.channel === 'TELEGRAM')?.content ?? '',
  };
}

const SECTION_TITLES: Record<CopyPreviewChannelName, string> = {
  seo_copy: 'متن سایت (سئو)',
  instagram_caption: 'کپشن اینستاگرام',
  telegram_announcement: 'اطلاعیهٔ تلگرام',
};

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function list(value: unknown, separator: string): string {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string').join(separator)
    : '';
}

/** Separate sections, in the order the merchant reads them. */
export function sectionsFor(result: CopyPreviewSuccess): PreviewSection[] {
  const seo = result.channels.seo_copy;
  const instagram = result.channels.instagram_caption;
  const telegram = result.channels.telegram_announcement;
  const posts = socialPostTexts(result);

  const sections: PreviewSection[] = [
    {
      id: 'seo_copy',
      title: SECTION_TITLES.seo_copy,
      schemaId: seo.schemaId,
      fields: [
        { id: 'seo_copy.meta_description_fa', label: 'توضیح متا', value: str(seo.draft.meta_description_fa) },
        { id: 'seo_copy.web_copy_fa', label: 'متن صفحهٔ محصول', value: str(seo.draft.web_copy_fa) },
        { id: 'seo_copy.seo_keywords', label: 'کلیدواژه‌ها', value: list(seo.draft.seo_keywords, '، ') },
        { id: 'seo_copy.rationale', label: 'دلیل پیشنهاد', value: str(seo.draft.rationale) },
      ],
    },
    {
      id: 'instagram_caption',
      title: SECTION_TITLES.instagram_caption,
      schemaId: instagram.schemaId,
      ...(posts.instagram === ''
        ? {}
        : {
            post: {
              id: SOCIAL_POST_IDS.instagram,
              label: 'متن آمادهٔ اینستاگرام (کپشن + هشتگ)',
              value: posts.instagram,
              successMessage: 'متن آمادهٔ اینستاگرام کپی شد.',
              failureMessage: 'کپی متن اینستاگرام ممکن نشد؛ متن را دستی انتخاب کنید.',
            },
          }),
      fields: [
        { id: 'instagram_caption.caption_fa', label: 'کپشن', value: str(instagram.draft.caption_fa) },
        { id: 'instagram_caption.alt_text', label: 'متن جایگزین تصویر', value: str(instagram.draft.alt_text) },
        { id: 'instagram_caption.hashtags', label: 'هشتگ‌ها', value: list(instagram.draft.hashtags, ' ') },
      ],
    },
    {
      id: 'telegram_announcement',
      title: SECTION_TITLES.telegram_announcement,
      schemaId: telegram.schemaId,
      ...(posts.telegram === ''
        ? {}
        : {
            post: {
              id: SOCIAL_POST_IDS.telegram,
              label: 'متن آمادهٔ تلگرام',
              value: posts.telegram,
              successMessage: 'متن آمادهٔ تلگرام کپی شد.',
              failureMessage: 'کپی متن تلگرام ممکن نشد؛ متن را دستی انتخاب کنید.',
            },
          }),
      fields: [
        { id: 'telegram_announcement.announcement_fa', label: 'متن اطلاعیه', value: str(telegram.draft.announcement_fa) },
        { id: 'telegram_announcement.cta_fa', label: 'فراخوان', value: str(telegram.draft.cta_fa) },
        { id: 'telegram_announcement.hashtags', label: 'هشتگ‌ها', value: list(telegram.draft.hashtags, ' ') },
        { id: 'telegram_announcement.rendered_text', label: 'متن نهایی کانال', value: telegram.renderedText ?? '' },
      ].filter((field) => field.value !== ''),
    },
  ];
  return sections;
}

export interface FailureView {
  code: CopyPreviewFailureCode;
  title: string;
  message: string;
  tone: 'danger' | 'warning';
}

const FAILURE_VIEWS: Record<CopyPreviewFailureCode, Omit<FailureView, 'code'>> = {
  UNAUTHORIZED: {
    tone: 'danger',
    title: 'دسترسی مجاز نیست',
    message: 'نشست مدیر معتبر نیست. دوباره وارد شوید و صفحهٔ محصول را باز کنید.',
  },
  NO_BRIEF: {
    tone: 'warning',
    title: 'بریف محصول در نشست نیست',
    message: 'صفحهٔ ویرایش همین محصول را دوباره باز کنید تا بریف در نشست ثبت شود.',
  },
  PREVIEW_TIMEOUT: {
    tone: 'warning',
    title: 'زمان پیش‌نمایش تمام شد',
    message: 'ساخت پیش‌نمایش بیش از زمان مجاز طول کشید و متوقف شد؛ دوباره تلاش کنید.',
  },
  PREVIEW_INVALID_OUTPUT: {
    tone: 'danger',
    title: 'خروجی معتبر نیست',
    message: 'خروجی پل محلی با قرارداد کپی هم‌خوان نبود؛ هیچ متنی نمایش داده نشد.',
  },
  PREVIEW_TOO_LARGE: {
    tone: 'danger',
    title: 'خروجی بیش از حد بزرگ بود',
    message: 'پاسخ پل محلی از سقف مجاز بزرگ‌تر بود و متوقف شد؛ هیچ متنی نمایش داده نشد.',
  },
  PREVIEW_UNAVAILABLE: {
    tone: 'warning',
    title: 'پل محلی در دسترس نیست',
    message: 'اجرای پل محلی کپی ممکن نشد؛ مفسر یا اسکریپت پیش‌نمایش را بررسی کنید.',
  },
  PREVIEW_FAILED: {
    tone: 'danger',
    title: 'پل محلی پیش‌نمایش را رد کرد',
    message: 'ساخت پیش‌نمایش ناموفق بود؛ هیچ متنی نمایش داده نشد.',
  },
  INVALID_TONE: {
    tone: 'warning',
    title: 'لحن پشتیبانی نمی‌شود',
    message: 'لحن انتخاب‌شده در فهرست لحن‌های مجاز نیست؛ یکی از پنج لحن را انتخاب کنید.',
  },
};

export function failureView(code: CopyPreviewFailureCode, serverMessage?: string): FailureView {
  const base = FAILURE_VIEWS[code] ?? FAILURE_VIEWS.PREVIEW_FAILED;
  const message =
    code === 'PREVIEW_FAILED' && typeof serverMessage === 'string' && serverMessage.trim() !== ''
      ? serverMessage.trim()
      : base.message;
  return { code, title: base.title, message, tone: base.tone };
}

/* ------------------------------------------------------------------ clipboard */

export interface ClipboardLike {
  writeText(text: string): Promise<void>;
}

/** A copy that cannot reach the clipboard answers `false` (never throws). */
export async function copyText(text: string, clipboard?: ClipboardLike | null): Promise<boolean> {
  if (text === '') {
    return false;
  }
  const target =
    clipboard ?? (typeof navigator !== 'undefined' ? (navigator.clipboard as ClipboardLike | undefined) : undefined);
  if (target === undefined || typeof target.writeText !== 'function') {
    return false;
  }
  try {
    await target.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/* --------------------------------------------------------------------- state */

export type PanelState =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'ready'; result: CopyPreviewSuccess; copied: string | null; copyError: string | null; applied: string | null }
  | { kind: 'error'; code: CopyPreviewFailureCode; message: string };

export type PanelAction =
  | { type: 'preview' }
  | { type: 'tone-changed' }
  | { type: 'success'; result: CopyPreviewSuccess }
  | { type: 'failure'; code: CopyPreviewFailureCode; message: string }
  | { type: 'copied'; fieldId: string }
  | { type: 'copy-failed'; fieldId: string }
  | { type: 'applied'; fieldId: string };

export const INITIAL_PANEL_STATE: PanelState = { kind: 'idle' };

export function panelReducer(state: PanelState, action: PanelAction): PanelState {
  switch (action.type) {
    case 'preview':
      // A second click while a request is running changes nothing.
      return state.kind === 'busy' ? state : { kind: 'busy' };
    case 'tone-changed':
      // Copy from the previous tone must never stay under a new selection.
      // A running request keeps its busy state; the selector is disabled then.
      return state.kind === 'busy' ? state : INITIAL_PANEL_STATE;
    case 'success':
      return state.kind === 'busy'
        ? { kind: 'ready', result: action.result, copied: null, copyError: null, applied: null }
        : state;
    case 'failure':
      return state.kind === 'busy' ? { kind: 'error', code: action.code, message: action.message } : state;
    case 'copied':
      return state.kind === 'ready' ? { ...state, copied: action.fieldId, copyError: null } : state;
    case 'copy-failed':
      return state.kind === 'ready' ? { ...state, copied: null, copyError: action.fieldId } : state;
    case 'applied':
      return state.kind === 'ready' ? { ...state, applied: action.fieldId } : state;
    default:
      return state;
  }
}

/* -------------------------------------------------- apply over unsaved edits */

/** The two product columns «اعمال روی محصول» writes (D-191). */
export type ApplyCopyField = 'descriptionRaw' | 'metaDescription';

export interface ApplyCopyDraft {
  descriptionRaw: string;
  metaDescription: string;
}

export const APPLY_COPY_FIELD_LABELS: Record<ApplyCopyField, string> = {
  descriptionRaw: 'توضیح محصول',
  metaDescription: 'توضیح متا (SEO)',
};

/**
 * D-193 — the fields where an apply would throw away an unsaved form edit.
 *
 * A field conflicts only when BOTH conditions hold:
 *  - the form value differs from the last saved value (an unsaved edit), and
 *  - the generated value differs from the form value (the apply would replace
 *    that edit).
 *
 * So a form edited back to the saved text, or an apply whose text already
 * equals the draft, needs no confirmation. Pure, so the browser and the tests
 * share one rule.
 */
export function conflictingApplyFields(input: {
  saved: ApplyCopyDraft;
  draft: ApplyCopyDraft;
  next: ApplyCopyDraft;
}): ApplyCopyField[] {
  return (Object.keys(APPLY_COPY_FIELD_LABELS) as ApplyCopyField[]).filter(
    (field) =>
      input.draft[field] !== input.saved[field] && input.next[field] !== input.draft[field],
  );
}

/** The Persian field names, quoted, for the confirmation sentence. */
export function applyFieldNames(fields: ApplyCopyField[]): string {
  return fields.map((field) => `«${APPLY_COPY_FIELD_LABELS[field]}»`).join(' و ');
}

/**
 * The ONLY path from a draft into the product form: an explicit click, a
 * supported target, a non-empty value. It writes browser state only.
 */
export function applyDraftToForm(
  fieldId: string,
  value: string,
  apply: (text: string) => void,
): boolean {
  if (applyTargetFor(fieldId) !== 'descriptionRaw' || value.trim() === '') {
    return false;
  }
  apply(value);
  return true;
}
