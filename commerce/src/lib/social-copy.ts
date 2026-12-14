/**
 * B7 social publishing — pure transforms from approved product copy into
 * ready-to-queue social posts.
 *
 * The B7 engine already emits an Instagram caption with hashtags and a Telegram
 * announcement with a rendered channel body. This module turns those drafts
 * into the ONE text string per channel a publisher would send, plus the
 * non-secret provenance stored beside it. It has no I/O and no network, so the
 * rules can be tested exactly and the same output is produced every time.
 *
 * Length caps are the channels' own limits: 2 200 characters for an Instagram
 * caption and 4 096 for a Telegram message. Over-long text is cut at a word
 * boundary, never refused, because the preview already validated the draft and
 * a queue entry should not fail on a formatting detail.
 */

import { sanitizeCopyText } from '@/lib/copy-text';

/**
 * D-198 A6 — four channels: the two image formats and the two Iranian bot
 * APIs. Bale is a Telegram-compatible bot API; Eitaa publishes through
 * Eitaayar with a body token and no inline keyboard, so its link handling
 * differs (`@/lib/social-channel-api`).
 */
export const SOCIAL_CHANNELS = ['INSTAGRAM', 'TELEGRAM', 'BALE', 'EITAA'] as const;
export type SocialChannel = (typeof SOCIAL_CHANNELS)[number];

export const SOCIAL_POST_STATUSES = ['DRAFT', 'QUEUED', 'SENT_MOCK'] as const;
export type SocialPostStatus = (typeof SOCIAL_POST_STATUSES)[number];

export const SOCIAL_CHANNEL_LABELS: Record<SocialChannel, string> = {
  INSTAGRAM: 'اینستاگرام',
  TELEGRAM: 'تلگرام',
  BALE: 'بله',
  EITAA: 'ایتا',
};

export const INSTAGRAM_CAPTION_MAX_CHARS = 2_200;
export const TELEGRAM_MESSAGE_MAX_CHARS = 4_096;
/** Bale is Telegram-compatible, so it shares the bot API's message cap. */
export const BALE_MESSAGE_MAX_CHARS = 4_096;
/** A conservative local cap: Eitaayar's documented maximum is not published. */
export const EITAA_MESSAGE_MAX_CHARS = 2_000;
/** The widest cap, used by the storage constraint. */
export const SOCIAL_CONTENT_MAX_CHARS = TELEGRAM_MESSAGE_MAX_CHARS;

/** The same non-secret payload shape both channels store. */
export interface SocialPostPayload {
  /** Which B7 draft the text came from (never a free-text guess). */
  source:
    | 'instagram_caption'
    | 'telegram_announcement'
    | 'bale_announcement'
    | 'eitaa_announcement';
  schemaId: string;
  templateId: string;
  altText: string | null;
  hashtags: string[];
  chars: number;
  /** There is no live publisher: every row is formatted for a local mock. */
  delivery: 'mock';
}

export interface SocialPostDraft {
  channel: SocialChannel;
  content: string;
  payload: SocialPostPayload;
}

/** One row of `commerce.social_post_outbox`, as read back. */
export interface SocialPostRecord {
  id: string;
  productId: string;
  channel: SocialChannel;
  status: SocialPostStatus;
  content: string;
  payload: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
  /** Set exactly when `status` is `SENT_MOCK`. */
  sentAt: Date | null;
}

/** The fields this module reads from one `CopyPreviewChannel`. */
export interface SocialCopyChannelInput {
  schemaId?: string;
  templateId?: string;
  draft: Record<string, unknown>;
  renderedText?: string;
}

export interface SocialCopyInput {
  instagram_caption: SocialCopyChannelInput;
  telegram_announcement: SocialCopyChannelInput;
}

function text(value: unknown): string {
  return sanitizeCopyText(value) ?? '';
}

/**
 * Normalised hashtags: leading `#` required, duplicates removed
 * case-insensitively, order kept. A tag with no body (`#`) is dropped.
 */
export function normalizeHashtags(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const item of value) {
    const clean = text(item).replace(/\s+/g, '');
    if (!clean.startsWith('#') || clean.length < 2) {
      continue;
    }
    const key = clean.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    tags.push(clean);
  }
  return tags.slice(0, 30);
}

function hashtagLine(tags: string[]): string {
  return tags.join(' ');
}

/**
 * `blocks` joined by one blank line, with empty blocks dropped, so a missing CTA
 * never leaves a double gap.
 */
function joinBlocks(blocks: string[]): string {
  return blocks
    .map((block) => block.trim())
    .filter((block) => block !== '')
    .join('\n\n');
}

/** Cuts to `cap` at the last word boundary when one is reasonably close. */
export function fitSocialContent(value: string, cap: number): string {
  if (value.length <= cap) {
    return value;
  }
  const cut = value.slice(0, cap);
  const lastSpace = cut.search(/\s+\S*$/);
  return (lastSpace > cap * 0.5 ? cut.slice(0, lastSpace) : cut).trimEnd();
}

/**
 * Instagram: caption, then the hashtags the caption does not already contain.
 * A tag is "already there" when it appears as a whole word, so `#مد` does not
 * suppress `#مدروز`. A caption that would push the post past the cap is cut
 * FIRST, so the hashtag line always survives.
 */
export function composeInstagramCaption(
  caption: string,
  tags: string[],
  cap: number = INSTAGRAM_CAPTION_MAX_CHARS,
): string {
  const body = text(caption);
  const existing = new Set((body.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((tag) => tag.toLowerCase()));
  const fresh = tags.filter((tag) => !existing.has(tag.toLowerCase()));
  const tagsLine = hashtagLine(fresh);
  const bodyCap = cap - (tagsLine === '' ? 0 : tagsLine.length + 2);
  if (tagsLine !== '' && bodyCap > 0) {
    return joinBlocks([fitSocialContent(body, bodyCap), tagsLine]);
  }
  return fitSocialContent(joinBlocks([body, tagsLine]), cap);
}

/**
 * Telegram: the engine's own rendered body is the message when it exists; it
 * already contains the announcement, the CTA and the hashtags. Without one, the
 * three parts are joined in reading order.
 */
export function composeTelegramMessage(
  input: SocialCopyChannelInput,
  tags: string[],
  cap: number = TELEGRAM_MESSAGE_MAX_CHARS,
): string {
  const rendered = text(input.renderedText ?? '');
  const body =
    rendered !== ''
      ? rendered
      : joinBlocks([
          text(input.draft.announcement_fa),
          text(input.draft.cta_fa),
          hashtagLine(tags),
        ]);
  return fitSocialContent(body, cap);
}

const PAYLOAD_SOURCES: Record<SocialChannel, SocialPostPayload['source']> = {
  INSTAGRAM: 'instagram_caption',
  TELEGRAM: 'telegram_announcement',
  BALE: 'bale_announcement',
  EITAA: 'eitaa_announcement',
};

function payloadFor(
  channel: SocialChannel,
  input: SocialCopyChannelInput,
  tags: string[],
  content: string,
): SocialPostPayload {
  const alt = text(input.draft.alt_text);
  return {
    source: PAYLOAD_SOURCES[channel],
    schemaId: input.schemaId ?? '',
    templateId: input.templateId ?? '',
    altText: alt === '' ? null : alt,
    hashtags: tags,
    chars: content.length,
    delivery: 'mock',
  };
}

/**
 * The two posts a B7 preview can queue. A channel with no usable text is
 * skipped, so the caller never writes an empty post.
 */
export function buildSocialPosts(input: SocialCopyInput): SocialPostDraft[] {
  const posts: SocialPostDraft[] = [];

  const instagramTags = normalizeHashtags(input.instagram_caption.draft.hashtags);
  const instagram = composeInstagramCaption(
    text(input.instagram_caption.draft.caption_fa),
    instagramTags,
  );
  if (instagram !== '') {
    posts.push({
      channel: 'INSTAGRAM',
      content: instagram,
      payload: payloadFor('INSTAGRAM', input.instagram_caption, instagramTags, instagram),
    });
  }

  const telegramTags = normalizeHashtags(input.telegram_announcement.draft.hashtags);
  const telegram = composeTelegramMessage(input.telegram_announcement, telegramTags);
  if (telegram !== '') {
    posts.push({
      channel: 'TELEGRAM',
      content: telegram,
      payload: payloadFor('TELEGRAM', input.telegram_announcement, telegramTags, telegram),
    });
  }

  return posts;
}
