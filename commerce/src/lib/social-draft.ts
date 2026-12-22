/**
 * D-197 Phase 2 — pure rules for the social-content workspace's drafts.
 *
 * A draft is the merchant's OWN editable copy for one product on ONE channel.
 * It is deliberately not the staged bundle: the bundle is written by the
 * canonical ledger at stage time and is content-addressed, while the draft is
 * the working text the merchant keeps editing.
 *
 * Two invariants live here, so the browser, the server action and the tests
 * cannot disagree about them:
 *
 *  1. **A revision is the unit of approval.** Every content edit increments
 *     `revision` and clears the staging and the approval that referred to the
 *     previous revision. An approval therefore never survives an edit by
 *     accident — it stops matching `revision`, and `draftApprovalProblem`
 *     reports exactly why the draft may not be scheduled.
 *  2. **A draft belongs to one channel.** Scheduling must use that channel, so
 *     the approval covers the channel it was granted for.
 *
 * The limits are the canonical channel contracts' own caps
 * (`instagram_contracts.py` 2200/30, `telegram_contracts.py` 1024 and the
 * bundle schema's 50..160 meta description), repeated here so a merchant sees
 * the limit before the ledger refuses, not after.
 *
 * No I/O and no server import: this module is safe in a client bundle.
 */

export const SOCIAL_DRAFT_CHANNELS = ['TELEGRAM', 'INSTAGRAM'] as const;
export type SocialDraftChannel = (typeof SOCIAL_DRAFT_CHANNELS)[number];

/** Instagram caption cap (`instagram_contracts.MAX_CAPTION_CHARS`). */
export const DRAFT_CAPTION_MAX = 2200;
/** Telegram media-caption cap (`telegram_contracts.MAX_MEDIA_CAPTION_CHARS`). */
export const DRAFT_TELEGRAM_MAX = 1024;
/** The bundle requires 1..30 hashtags. */
export const DRAFT_HASHTAG_MAX = 30;
/** The bundle requires a 50..160 character meta description. */
export const DRAFT_META_MIN = 50;
export const DRAFT_META_MAX = 160;
/** The bundle requires 1..15 SEO keywords. */
export const DRAFT_KEYWORD_MAX = 15;
/** The canonical publication accepts 1..10 images. */
export const DRAFT_IMAGE_MAX = 10;

/** D-069's closed ratio set, repeated so a client bundle stays server-free. */
export const SOCIAL_DRAFT_ASPECT_RATIOS = ['1:1', '4:5', '16:9'] as const;
export type SocialDraftAspectRatio = (typeof SOCIAL_DRAFT_ASPECT_RATIOS)[number];

export const SOCIAL_DRAFT_CHANNEL_LABELS: Record<SocialDraftChannel, string> = {
  TELEGRAM: 'تلگرام',
  INSTAGRAM: 'اینستاگرام',
};

/**
 * What the stage request records as `source`.
 *
 * A draft's text is merchant-authored (seeded from the deterministic mock
 * renderer, then edited), so the ledger must not claim a model produced it.
 * Every field is >= 3 characters, which the bundle schema requires.
 */
export const SOCIAL_DRAFT_SOURCE = {
  schema: 'social_draft.v1',
  task: 'merchant_authored_social_post',
  provider: 'merchant',
  model: 'manual-edit',
} as const;

/** One row of `commerce.social_drafts`, as read back. */
export interface SocialDraftRecord {
  id: string;
  productId: string;
  channel: SocialDraftChannel;
  /** Instagram caption; the Telegram body uses `telegramText`. */
  caption: string;
  telegramText: string;
  hashtags: string[];
  metaDescription: string;
  seoKeywords: string[];
  /** Product image ids, in publish order. */
  imageIds: string[];
  aspectRatio: SocialDraftAspectRatio;
  /** Increments on every content edit; the unit of approval. */
  revision: number;
  /** The exact canonical bundle staged for `stagedRevision`, or `null`. */
  stagedBundleId: string | null;
  /** The slot the staged bundle was built for, or `null`. */
  stagedSlot: Date | null;
  /** The revision that was staged; `null` when nothing is staged. */
  stagedRevision: number | null;
  /** The revision the canonical ledger approved, or `null`. */
  approvedRevision: number | null;
  approvedAt: Date | null;
  approvedBy: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

/** The editable part of a draft: everything an edit may change. */
export interface SocialDraftContent {
  caption: string;
  telegramText: string;
  hashtags: string[];
  metaDescription: string;
  seoKeywords: string[];
  imageIds: string[];
  aspectRatio: SocialDraftAspectRatio;
}

export interface NewSocialDraft extends SocialDraftContent {
  id: string;
  productId: string;
  channel: SocialDraftChannel;
  createdBy: string;
}

/** The JSON-safe shape a server component hands to a client component. */
export interface SocialDraftView {
  id: string;
  productId: string;
  channel: SocialDraftChannel;
  caption: string;
  telegramText: string;
  hashtags: string[];
  metaDescription: string;
  seoKeywords: string[];
  imageIds: string[];
  aspectRatio: SocialDraftAspectRatio;
  revision: number;
  stagedBundleId: string | null;
  stagedSlot: string | null;
  stagedRevision: number | null;
  approvedRevision: number | null;
  approvedAt: string | null;
  approvedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SocialDraftIssue {
  field: string;
  message: string;
}

export function isSocialDraftChannel(value: unknown): value is SocialDraftChannel {
  return typeof value === 'string' && (SOCIAL_DRAFT_CHANNELS as readonly string[]).includes(value);
}

export function isSocialDraftAspectRatio(value: unknown): value is SocialDraftAspectRatio {
  return (
    typeof value === 'string' && (SOCIAL_DRAFT_ASPECT_RATIOS as readonly string[]).includes(value)
  );
}

/**
 * Hashtags and keywords from whatever the form sent.
 *
 * The inputs are free text (a merchant types `#پوشاک، #کتان`), so the split is
 * on whitespace, commas (both) and the Persian comma, and a leading `#` is
 * dropped because the channel contract stores tags without it. Order is kept
 * and duplicates are dropped, so the digest of two equivalent inputs matches.
 */
export function normalizeTagList(raw: unknown, max: number): string[] {
  const parts = Array.isArray(raw)
    ? raw.filter((item): item is string => typeof item === 'string')
    : typeof raw === 'string'
      ? raw.split(/[\s,،]+/)
      : [];
  const tags: string[] = [];
  for (const part of parts) {
    const token = part.trim().replace(/^#+/, '').trim();
    if (token === '' || tags.includes(token)) {
      continue;
    }
    tags.push(token);
    if (tags.length >= max) {
      break;
    }
  }
  return tags;
}

/** One line, capped: a textarea's trailing whitespace is not content. */
function body(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export type DraftContentValidation =
  | { ok: true; content: SocialDraftContent }
  | { ok: false; issues: SocialDraftIssue[] };

/**
 * Validate and normalise one edit.
 *
 * Refused, never silently trimmed into something the merchant did not write:
 * an over-long caption is an error, not a truncation.
 */
export function validateDraftContent(input: unknown): DraftContentValidation {
  const body_ = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  const issues: SocialDraftIssue[] = [];

  const caption = body(body_.caption);
  if (caption === '') {
    issues.push({ field: 'caption', message: 'کپشن اینستاگرام را بنویسید.' });
  } else if (caption.length > DRAFT_CAPTION_MAX) {
    issues.push({
      field: 'caption',
      message: `کپشن اینستاگرام حداکثر ${DRAFT_CAPTION_MAX} نویسه است.`,
    });
  }

  const telegramText = body(body_.telegramText);
  if (telegramText === '') {
    issues.push({ field: 'telegramText', message: 'متن تلگرام را بنویسید.' });
  } else if (telegramText.length > DRAFT_TELEGRAM_MAX) {
    issues.push({
      field: 'telegramText',
      message: `متن تلگرام حداکثر ${DRAFT_TELEGRAM_MAX} نویسه است.`,
    });
  }

  const hashtags = normalizeTagList(body_.hashtags, DRAFT_HASHTAG_MAX);
  if (hashtags.length === 0) {
    issues.push({ field: 'hashtags', message: 'دست‌کم یک هشتگ لازم است.' });
  }

  const metaDescription = body(body_.metaDescription);
  if (metaDescription.length < DRAFT_META_MIN || metaDescription.length > DRAFT_META_MAX) {
    issues.push({
      field: 'metaDescription',
      message: `توضیح متا باید بین ${DRAFT_META_MIN} تا ${DRAFT_META_MAX} نویسه باشد.`,
    });
  }

  const seoKeywords = normalizeTagList(body_.seoKeywords, DRAFT_KEYWORD_MAX);
  if (seoKeywords.length === 0) {
    issues.push({ field: 'seoKeywords', message: 'دست‌کم یک کلیدواژه لازم است.' });
  }

  const rawImages = Array.isArray(body_.imageIds) ? body_.imageIds : [];
  const imageIds = rawImages.filter((id): id is string => typeof id === 'string' && id.trim() !== '');
  if (imageIds.length === 0) {
    issues.push({ field: 'imageIds', message: 'دست‌کم یک تصویر انتخاب کنید.' });
  } else if (imageIds.length > DRAFT_IMAGE_MAX) {
    issues.push({ field: 'imageIds', message: `حداکثر ${DRAFT_IMAGE_MAX} تصویر انتخاب کنید.` });
  } else if (new Set(imageIds).size !== imageIds.length) {
    issues.push({ field: 'imageIds', message: 'تصویر تکراری انتخاب شده است.' });
  }

  if (!isSocialDraftAspectRatio(body_.aspectRatio)) {
    issues.push({ field: 'aspectRatio', message: 'نسبت تصویر انتخاب‌شده پشتیبانی نمی‌شود.' });
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return {
    ok: true,
    content: {
      caption,
      telegramText,
      hashtags,
      metaDescription,
      seoKeywords,
      imageIds,
      aspectRatio: body_.aspectRatio as SocialDraftAspectRatio,
    },
  };
}

/**
 * True when the staged bundle was built from the CURRENT revision.
 *
 * The row and the JSON-safe view both satisfy this shape, so the browser and the
 * service run the SAME predicate: a workspace that decided "approved"
 * differently from the path that writes it would be the bug this avoids.
 */
export function isDraftStagedForCurrentRevision(
  draft: Pick<SocialDraftRecord, 'stagedBundleId' | 'stagedRevision' | 'revision'>,
): boolean {
  return (
    draft.stagedBundleId !== null &&
    draft.stagedBundleId.trim() !== '' &&
    draft.stagedRevision !== null &&
    draft.stagedRevision === draft.revision
  );
}

/**
 * True when the canonical ledger approved the CURRENT revision.
 *
 * `approvedRevision` is written only after `approve` succeeded, so this is the
 * single predicate the schedule path may trust. A content edit bumps `revision`
 * and this becomes false — an approval can never leak onto an edited version.
 */
export function isDraftApprovedForCurrentRevision(draft: {
  approvedRevision: number | null;
  approvedAt: Date | string | null;
  revision: number;
}): boolean {
  return draft.approvedAt !== null && draft.approvedRevision === draft.revision;
}

/**
 * The ONE reason this draft may not be scheduled, or `null` when it may.
 *
 * Ordered from "what to do first" to "what is wrong now", because the workspace
 * shows exactly one line under the schedule button.
 */
export function draftApprovalProblem(draft: {
  caption: string;
  telegramText: string;
  revision: number;
  stagedBundleId: string | null;
  stagedSlot: Date | string | null;
  stagedRevision: number | null;
  approvedRevision: number | null;
  approvedAt: Date | string | null;
}): string | null {
  if (draft.caption.trim() === '' || draft.telegramText.trim() === '') {
    return 'متن هر دو کانال باید کامل باشد تا نسخه‌ای برای تأیید ساخته شود.';
  }
  if (!isDraftStagedForCurrentRevision(draft)) {
    return 'نسخهٔ فعلی متن هنوز آماده‌سازی نشده است؛ ابتدا «آماده‌سازی نسخه» را بزنید.';
  }
  if (!isDraftApprovedForCurrentRevision(draft)) {
    return 'تأیید برای این نسخه ثبت نشده است؛ پس از آماده‌سازی، نسخه را تأیید کنید.';
  }
  return null;
}

/** The next revision after an edit: always forward, never reused. */
export function nextDraftRevision(draft: Pick<SocialDraftRecord, 'revision'>): number {
  return draft.revision + 1;
}

function iso(value: Date): string {
  return value.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** JSON-safe view for a client component; the row itself stays on the server. */
export function toSocialDraftView(draft: SocialDraftRecord): SocialDraftView {
  return {
    id: draft.id,
    productId: draft.productId,
    channel: draft.channel,
    caption: draft.caption,
    telegramText: draft.telegramText,
    hashtags: [...draft.hashtags],
    metaDescription: draft.metaDescription,
    seoKeywords: [...draft.seoKeywords],
    imageIds: [...draft.imageIds],
    aspectRatio: draft.aspectRatio,
    revision: draft.revision,
    stagedBundleId: draft.stagedBundleId,
    stagedSlot: draft.stagedSlot === null ? null : iso(draft.stagedSlot),
    stagedRevision: draft.stagedRevision,
    approvedRevision: draft.approvedRevision,
    approvedAt: draft.approvedAt === null ? null : iso(draft.approvedAt),
    approvedBy: draft.approvedBy,
    createdAt: iso(draft.createdAt),
    updatedAt: iso(draft.updatedAt),
  };
}
