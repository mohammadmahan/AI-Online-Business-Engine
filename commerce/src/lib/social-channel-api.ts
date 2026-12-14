/**
 * D-198 A6 — Bale and Eitaa channel adapters (pure request builders).
 *
 * Nothing in this module opens a socket. It turns ONE approved caption into the
 * exact request descriptor each channel's bot API expects, so the same shape can
 * be (a) previewed in the admin panel, (b) tested exactly, and (c) handed to a
 * sandbox executor that never leaves the machine.
 *
 * The two APIs are NOT the same, and the difference is the reason this file
 * exists rather than a copy of the Telegram formatter:
 *
 *  - **Bale** (`https://tapi.bale.ai`) is a Telegram-compatible bot API:
 *    `bot<token>/sendPhoto` with a `photo` field (URL or uploaded file),
 *    `caption`, and `reply_markup.inline_keyboard` as rows of buttons.
 *  - **Eitaa** publishes through Eitaayar (`https://eitaayar.ir/api/app/...`):
 *    the token travels in the BODY, text is sent as `sendMessage` with
 *    `{token, chat_id, text}`, and a photo as multipart `sendFile`/`sendPhoto`
 *    with `file` + `caption`. The documented body carries NO inline keyboard, so
 *    an action button is translated into a plain trailing link line instead of
 *    being silently dropped.
 *
 * Length caps: Telegram-family text 4 096 and photo caption 1 024 are the
 * documented bot API limits, so Bale uses them. Eitaayar's published maximum is
 * not stated in its API page; Eitaa therefore gets a deliberately conservative
 * local cap (`EITAA_*`) that stays under it, and an over-long caption is cut at
 * a word boundary rather than refused.
 */

import { sanitizeCopyText } from '@/lib/copy-text';
import { fitSocialContent, normalizeHashtags } from '@/lib/social-copy';

export const BOT_API_CHANNELS = ['TELEGRAM', 'BALE', 'EITAA'] as const;
export type BotApiChannel = (typeof BOT_API_CHANNELS)[number];

export function isBotApiChannel(value: unknown): value is BotApiChannel {
  return typeof value === 'string' && (BOT_API_CHANNELS as readonly string[]).includes(value);
}

export interface BotApiChannelSpec {
  /** Human label for the admin preview. */
  label: string;
  /** Host only. The token and the bot path are added by the live bridge later. */
  host: string;
  sendMessagePath: string;
  sendPhotoPath: string;
  /** Where the bot token goes: Telegram/Bale in the path, Eitaa in the body. */
  tokenPlacement: 'path' | 'body';
  messageMaxChars: number;
  captionMaxChars: number;
  /** Whether the documented body accepts an inline keyboard. */
  inlineKeyboard: boolean;
  /** The attachment field name of a multipart photo upload. */
  photoField: 'photo' | 'file';
}

export const BOT_API_SPECS: Record<BotApiChannel, BotApiChannelSpec> = {
  TELEGRAM: {
    label: 'تلگرام',
    host: 'https://api.telegram.org',
    sendMessagePath: 'bot{token}/sendMessage',
    sendPhotoPath: 'bot{token}/sendPhoto',
    tokenPlacement: 'path',
    messageMaxChars: 4_096,
    captionMaxChars: 1_024,
    inlineKeyboard: true,
    photoField: 'photo',
  },
  BALE: {
    label: 'بله',
    host: 'https://tapi.bale.ai',
    sendMessagePath: 'bot{token}/sendMessage',
    sendPhotoPath: 'bot{token}/sendPhoto',
    tokenPlacement: 'path',
    messageMaxChars: 4_096,
    captionMaxChars: 1_024,
    inlineKeyboard: true,
    photoField: 'photo',
  },
  EITAA: {
    label: 'ایتا',
    host: 'https://eitaayar.ir',
    sendMessagePath: 'api/app/sendMessage',
    sendPhotoPath: 'api/app/sendFile',
    tokenPlacement: 'body',
    messageMaxChars: 2_000,
    captionMaxChars: 1_000,
    inlineKeyboard: false,
    photoField: 'file',
  },
};

export const CHANNEL_CAPTION_MAX_CHARS: Record<BotApiChannel, number> = {
  TELEGRAM: BOT_API_SPECS.TELEGRAM.captionMaxChars,
  BALE: BOT_API_SPECS.BALE.captionMaxChars,
  EITAA: BOT_API_SPECS.EITAA.captionMaxChars,
};

/** A button row is a row of at most this many buttons, as both APIs expect. */
export const MAX_INLINE_BUTTONS = 8;
export const MAX_BUTTON_TEXT_CHARS = 64;

export interface SocialActionLink {
  text: string;
  url: string;
}

/** An `https:` URL, nothing else: no `javascript:`, no relative path. */
export function isSafeActionUrl(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname !== '';
  } catch {
    return false;
  }
}

/**
 * Clean button rows: https only, a non-empty label, capped rows and labels.
 * A button that fails a rule is DROPPED, not published with a broken target.
 */
export function normaliseActionLinks(links: SocialActionLink[]): SocialActionLink[] {
  const rows: SocialActionLink[] = [];
  for (const link of links) {
    if (rows.length >= MAX_INLINE_BUTTONS) {
      break;
    }
    const label = sanitizeCopyText(link.text)?.trim() ?? '';
    if (label === '' || !isSafeActionUrl(link.url)) {
      continue;
    }
    rows.push({
      text: label.slice(0, MAX_BUTTON_TEXT_CHARS),
      url: link.url.trim(),
    });
  }
  return rows;
}

export interface BotApiPhoto {
  /** `url` is a public image URL; `upload` is a local file the caller holds. */
  kind: 'url' | 'upload';
  value: string;
}

export interface SocialChannelRequest {
  channel: BotApiChannel;
  method: 'sendMessage' | 'sendPhoto';
  /** Host + method path, with `{token}` still a placeholder. */
  endpoint: string;
  tokenPlacement: 'path' | 'body';
  /** `true` when the request body must be multipart/form-data (a file upload). */
  multipart: boolean;
  fields: Record<string, string>;
  /** Parsed form of `fields.reply_markup`, for previews and assertions. */
  inlineKeyboard: Array<Array<{ text: string; url: string }>> | null;
  chars: number;
}

export interface BuildChannelRequestInput {
  channel: BotApiChannel;
  /** The approved caption or message body. */
  text: string;
  photo?: BotApiPhoto | null;
  links?: SocialActionLink[];
  chatId?: string;
}

/**
 * Build the request descriptor for one channel.
 *
 * A photo makes it `sendPhoto`/`sendFile` with a caption; no photo makes it a
 * plain message. Eitaa has no inline keyboard, so its buttons become one
 * trailing line of `label: url` (readable in a chat that renders no markup).
 */
export function buildChannelRequest(input: BuildChannelRequestInput): SocialChannelRequest {
  const spec = BOT_API_SPECS[input.channel];
  const body = sanitizeCopyText(input.text)?.trim() ?? '';
  const links = normaliseActionLinks(input.links ?? []);
  const photo = input.photo ?? null;
  const photoMode = photo !== null && photo.value.trim() !== '';
  const cap = photoMode ? spec.captionMaxChars : spec.messageMaxChars;

  const linkBlock =
    links.length === 0
      ? ''
      : spec.inlineKeyboard
        ? ''
        : links.map((link) => `${link.text}: ${link.url}`).join('\n');
  const composed = linkBlock === '' ? body : `${body}\n\n${linkBlock}`;
  const text = fitSocialContent(composed, cap);

  const fields: Record<string, string> = { chat_id: input.chatId ?? '' };
  if (spec.tokenPlacement === 'body') {
    fields.token = '{token}';
  }
  if (photoMode) {
    fields[spec.photoField] = photo.value.trim();
    fields.caption = text;
  } else {
    fields.text = text;
  }
  if (links.length > 0 && spec.inlineKeyboard) {
    fields.reply_markup = JSON.stringify({
      inline_keyboard: [links.map((link) => ({ text: link.text, url: link.url }))],
    });
  }

  return {
    channel: input.channel,
    method: photoMode ? 'sendPhoto' : 'sendMessage',
    endpoint: `${spec.host}/${photoMode ? spec.sendPhotoPath : spec.sendMessagePath}`,
    tokenPlacement: spec.tokenPlacement,
    multipart: photoMode && photo.kind === 'upload',
    fields,
    inlineKeyboard:
      links.length > 0 && spec.inlineKeyboard
        ? [links.map((link) => ({ text: link.text, url: link.url }))]
        : null,
    chars: text.length,
  };
}

/**
 * A caption for a channel, including hashtags, BEFORE the request is built.
 * Used by the admin preview so the merchant reads what the channel receives.
 */
export function composeChannelCaption(
  channel: BotApiChannel,
  body: string,
  hashtags: unknown = [],
  links: SocialActionLink[] = [],
): string {
  const tags = normalizeHashtags(hashtags);
  const parts = [sanitizeCopyText(body)?.trim() ?? ''];
  if (tags.length > 0) {
    parts.push(tags.join(' '));
  }
  const spec = BOT_API_SPECS[channel];
  if (links.length > 0 && !spec.inlineKeyboard) {
    const safe = normaliseActionLinks(links);
    if (safe.length > 0) {
      parts.push(safe.map((link) => `${link.text}: ${link.url}`).join('\n'));
    }
  }
  return fitSocialContent(parts.filter((part) => part !== '').join('\n\n'), spec.captionMaxChars);
}

/**
 * The API answer, reduced to the one fact the queue needs: did a message with
 * this id exist? Both APIs return `{ok:true, result:{message_id}}` on success
 * and `{ok:false, description}` on failure, so one mapper covers them.
 */
export type BotApiResponse =
  | { ok: true; messageId: string }
  | { ok: false; reason: string };

export function mapBotApiResponse(status: number, body: unknown): BotApiResponse {
  const record =
    typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
  const failed =
    status < 200 ||
    status >= 300 ||
    record === null ||
    record.ok !== true;
  if (failed) {
    const description =
      record !== null && typeof record.description === 'string'
        ? record.description.replace(/\s+/g, ' ').trim().slice(0, 120)
        : '';
    return { ok: false, reason: description === '' ? `HTTP ${status}` : description };
  }
  const result =
    typeof record.result === 'object' && record.result !== null
      ? (record.result as Record<string, unknown>)
      : null;
  const id =
    result !== null && (typeof result.message_id === 'number' || typeof result.message_id === 'string')
      ? String(result.message_id)
      : '';
  if (id === '') {
    return { ok: false, reason: 'response has no message id' };
  }
  return { ok: true, messageId: id };
}
