/**
 * B7 local mock publishing (D-195) — the stage request built from the preview.
 *
 * The text is taken from the SAME formatter the D-194 panel displays
 * (`socialPostTexts`), so what the merchant saw is what is staged. Nothing here
 * joins fields or edits a string; this module only assembles the request the
 * canonical tool validates.
 *
 * Media identity is the content hash already present in the stored object path
 * (`products/sha256/<xx>/<sha256>.<ext>`, see `media/local.ts`). The byte
 * length is read from the local object with a containment check; a missing or
 * unknown object is a refusal, never a guess.
 */

import { statSync } from 'node:fs';
import path from 'node:path';

import { socialPostTexts } from '@/components/admin/copy-preview-model';
import type { CopyPreviewSuccess } from '@/components/admin/copy-preview-model';
import type { SocialAspectRatio } from './social-publish';

const STORAGE_PATH_RE = /^products\/sha256\/([0-9a-f]{2})\/([0-9a-f]{64})\.(jpg|png|webp)$/;

export interface PublishMediaInput {
  id: string;
  storagePath: string;
  publicUrl: string;
}

export interface PublishMedia extends PublishMediaInput {
  mediaHash: string;
  byteLength: number;
  /** Absolute local object path, when it resolves (D-196 live photo upload). */
  localPath?: string;
}

export interface PublishProductInput {
  id: string;
  title: string;
  descriptionRaw: string;
  metaDescription: string | null;
  /** Effective price in Tomans (discount wins); null when unknown. */
  priceToman?: number | null;
  /** Absolute storefront product URL, or "" when no public base is set. */
  purchaseUrl?: string;
  /** Short highlights shown under the price. */
  features?: string[];
}

/** The default Telegram buy-button label (merchant copy, not model text). */
export const PURCHASE_BUTTON_LABEL = 'مشاهده و خرید محصول';

/** Grouped Tomans (`1,250,000`), or "" when there is no positive amount. */
export function formatToman(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return '';
  }
  return Math.round(value).toLocaleString('en-US');
}

/** An absolute public http(s) URL, or null (localhost/IPs never become buttons). */
export function absolutePublicUrl(value: string | undefined): string | null {
  const raw = (value ?? '').trim();
  if (raw === '') {
    return null;
  }
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    const host = url.hostname.toLowerCase();
    const isIpLiteral = host.includes(':') || /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
    if (
      url.username !== '' ||
      url.password !== '' ||
      !host.includes('.') ||
      isIpLiteral ||
      host === 'localhost' ||
      host.endsWith('.localhost')
    ) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

/**
 * The clean Telegram layout: title, approved body, price, highlights and the
 * hashtag line the body already carries. Plain text — no parse_mode — so the
 * contract stays `""` and nothing needs escaping.
 */
export function enhancedTelegramText(input: {
  title: string;
  baseText: string;
  priceToman?: number | null;
  features?: string[];
}): string {
  const blocks: string[] = [];
  const title = input.title.trim();
  if (title !== '') {
    blocks.push(`✨ ${title}`);
  }
  if (input.baseText.trim() !== '') {
    blocks.push(input.baseText.trim());
  }
  const price = formatToman(input.priceToman);
  if (price !== '') {
    blocks.push(`💰 قیمت: ${price} تومان`);
  }
  const features = (input.features ?? [])
    .map((item) => item.trim())
    .filter((item) => item !== '');
  if (features.length > 0) {
    blocks.push(features.map((item) => `• ${item}`).join('\n'));
  }
  return blocks.join('\n\n');
}

export type StageRequestResult =
  | { ok: true; request: Record<string, unknown> }
  | { ok: false; message: string };

/** The 64-hex content hash stored in the object key, or `null`. */
export function mediaHashFromStoragePath(storagePath: string): string | null {
  const match = STORAGE_PATH_RE.exec(String(storagePath ?? '').trim());
  return match === null ? null : (match[2] ?? null);
}

/** The configured local media directory, or `null` (an absolute path only). */
export function resolveMediaDirectory(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const configured = env.MEDIA_LOCAL_DIR?.trim() ?? '';
  return configured.startsWith('/') ? configured : null;
}

/**
 * Read the object's byte length. The resolved path must stay INSIDE the media
 * directory: the storage path comes from a database row, so it is re-checked
 * here rather than trusted.
 */
/** The absolute local object path inside the media directory, or `null`. */
export function mediaLocalPath(storagePath: string, directory: string): string | null {
  const hash = mediaHashFromStoragePath(storagePath);
  if (hash === null) {
    return null;
  }
  const absolute = path.resolve(directory, storagePath);
  const root = path.resolve(directory);
  if (absolute !== root && !absolute.startsWith(`${root}${path.sep}`)) {
    return null;
  }
  try {
    return statSync(absolute).isFile() ? absolute : null;
  } catch {
    return null;
  }
}

export function mediaByteLength(storagePath: string, directory: string): number | null {
  const hash = mediaHashFromStoragePath(storagePath);
  if (hash === null) {
    return null;
  }
  const absolute = path.resolve(directory, storagePath);
  const root = path.resolve(directory);
  if (absolute !== root && !absolute.startsWith(`${root}${path.sep}`)) {
    return null;
  }
  try {
    const info = statSync(absolute);
    return info.isFile() && info.size > 0 ? info.size : null;
  } catch {
    return null;
  }
}

function stringList(value: unknown, max: number): string[] {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter((item) => item !== '')
        .slice(0, max)
    : [];
}

/** Product fields the snapshot commits to (the freshness check compares these). */
export function currentInputs(
  product: PublishProductInput,
  media: PublishMedia[],
): Record<string, unknown> {
  return {
    id: product.id,
    title: product.title,
    descriptionRaw: product.descriptionRaw,
    metaDescription: product.metaDescription ?? '',
    media: media.map((item) => ({
      media_hash: item.mediaHash,
      // Not part of the digest; the live transport uses it to upload the
      // object itself, so no public image URL is needed (D-196).
      storage_path: item.localPath ?? '',
    })),
  };
}

export function buildStageRequest(input: {
  actor: string;
  product: PublishProductInput;
  preview: CopyPreviewSuccess;
  media: PublishMedia[];
  chatId: string;
  slot: string;
  aspectRatio: SocialAspectRatio;
}): StageRequestResult {
  if (input.media.length === 0) {
    return { ok: false, message: 'برای انتشار دست‌کم یک تصویر انتخاب کنید.' };
  }
  if (input.chatId.trim() === '') {
    return {
      ok: false,
      message: 'شناسهٔ کانال تلگرام تنظیم نشده است (SOCIAL_TELEGRAM_CHAT_ID).',
    };
  }

  const posts = socialPostTexts(input.preview);
  if (posts.instagram.trim() === '' || posts.telegram.trim() === '') {
    return { ok: false, message: 'متن آمادهٔ یکی از کانال‌ها خالی است.' };
  }

  const purchaseUrl = absolutePublicUrl(input.product.purchaseUrl);
  const price = formatToman(input.product.priceToman);
  const enhanced =
    price !== '' || purchaseUrl !== null || (input.product.features?.length ?? 0) > 0;
  const telegramText = enhanced
    ? enhancedTelegramText({
        title: input.product.title,
        baseText: posts.telegram,
        priceToman: input.product.priceToman,
        features: input.product.features,
      })
    : posts.telegram;

  const instagramDraft = input.preview.channels.instagram_caption.draft;
  const seoDraft = input.preview.channels.seo_copy.draft;
  const meta = typeof seoDraft.meta_description_fa === 'string' ? seoDraft.meta_description_fa : '';

  return {
    ok: true,
    request: {
      action: 'stage',
      actor: input.actor,
      product: {
        id: input.product.id,
        title: input.product.title,
        descriptionRaw: input.product.descriptionRaw,
        metaDescription: input.product.metaDescription ?? '',
      },
      channels: {
        instagram: {
          caption: posts.instagram,
          scheduled_slot: input.slot,
          aspect_ratio: input.aspectRatio,
        },
        telegram: {
          text: telegramText,
          chat_id: input.chatId.trim(),
          scheduled_slot: input.slot,
          ...(purchaseUrl === null
            ? {}
            : { inline_keyboard: [[{ text: PURCHASE_BUTTON_LABEL, url: purchaseUrl }]] }),
        },
      },
      ...(purchaseUrl === null ? {} : { purchase_url: purchaseUrl }),
      hashtags: stringList(instagramDraft.hashtags, 30),
      media: input.media.map((item) => ({
        media_ref: item.publicUrl,
        media_hash: item.mediaHash,
        file_size_bytes: item.byteLength,
        type: 'photo',
      })),
      seo: {
        meta_description_fa: meta,
        seo_keywords: stringList(seoDraft.seo_keywords, 15),
      },
      source: {
        copy_schema: input.preview.channels.instagram_caption.schemaId,
        copy_task: input.preview.channels.instagram_caption.taskType,
        copy_provider: input.preview.channels.instagram_caption.provider,
        copy_model: input.preview.channels.instagram_caption.model,
      },
      slot: input.slot,
    },
  };
}
