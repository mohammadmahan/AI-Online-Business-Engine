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
}

export interface PublishProductInput {
  id: string;
  title: string;
  descriptionRaw: string;
  metaDescription: string | null;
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
    media: media.map((item) => ({ media_hash: item.mediaHash })),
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
          text: posts.telegram,
          chat_id: input.chatId.trim(),
          scheduled_slot: input.slot,
        },
      },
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
