'use server';

import { isUuid } from '@/lib/validation';
import {
  CAPTION_ANGLE_LABELS,
  buildCaptionVariants,
  type CaptionAngle,
} from '@/lib/caption-variants';
import type { CopyPreviewSuccess } from '@/components/admin/copy-preview-model';

import { readCurrentCopyBrief } from '../ai/copy-brief-session';
import { runCopyPreview } from '../ai/copy-preview';
import { getAdminSession } from '../auth/admin-request';
import { withAdminRepository } from '../auth/with-admin';
import type { CommerceActionResult, CommerceActionFailure } from '../db-context';
import type { CommerceRepository } from '../repository';
import {
  isSocialAspectRatio,
  runSocialPublish,
  type SocialAspectRatio,
  type SocialDispatch,
  type SocialStaged,
  type SocialStatusReport,
} from '../social-publish';
import { readStagedPublication, rememberStagedPublication } from '../social-publish-session';
import {
  buildStageRequest,
  currentInputs,
  mediaByteLength,
  mediaHashFromStoragePath,
  mediaLocalPath,
  resolveMediaDirectory,
  type PublishMedia,
  type PublishProductInput,
} from '../social-publish-snapshot';

/**
 * B7 local mock publishing (D-195).
 *
 * Three actions, one handoff:
 *  - `stage`   — the exact preview text + selected media become a hash-pinned
 *                PROPOSED proposal in the canonical ledger;
 *  - `publish` — approve (M2 lifecycle) and dispatch through the existing
 *                handoff + Instagram/Telegram publishers with MOCK adapters;
 *  - `status`  — a read-only view of the canonical ledger, by product.
 *
 * The browser supplies only a product id, image ids and an aspect ratio. The
 * text comes from the session's own brief, re-run through the same deterministic
 * preview the panel showed, so no client can choose what gets published.
 */

const MAX_IMAGES = 10;

interface PublishInput {
  productId: string;
  imageIds: string[];
  aspectRatio: SocialAspectRatio;
}

function refuse(
  code: CommerceActionFailure['code'],
  message: string,
): CommerceActionFailure {
  return { ok: false, code, message };
}

type ReadInput = { ok: true; input: PublishInput } | CommerceActionFailure;

function readInput(input: unknown): ReadInput {
  const body = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  if (!isUuid(body.productId)) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  const raw = Array.isArray(body.imageIds) ? body.imageIds : [];
  const imageIds = raw.filter((id): id is string => typeof id === 'string' && isUuid(id));
  if (imageIds.length !== raw.length || imageIds.length === 0 || imageIds.length > MAX_IMAGES) {
    return refuse('VALIDATION_ERROR', `بین ۱ تا ${MAX_IMAGES} تصویر معتبر انتخاب کنید.`);
  }
  if (new Set(imageIds).size !== imageIds.length) {
    return refuse('VALIDATION_ERROR', 'تصویر تکراری انتخاب شده است.');
  }
  if (!isSocialAspectRatio(body.aspectRatio)) {
    return refuse('VALIDATION_ERROR', 'نسبت تصویر انتخاب‌شده پشتیبانی نمی‌شود.');
  }
  return { ok: true, input: { productId: body.productId, imageIds, aspectRatio: body.aspectRatio } };
}

interface LoadedInputs {
  product: PublishProductInput;
  media: PublishMedia[];
}

async function loadInputs(
  repository: CommerceRepository,
  input: PublishInput,
): Promise<{ ok: true; data: LoadedInputs } | CommerceActionFailure> {
  const product = await repository.getProductForEdit(input.productId);
  if (product === null) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  const editor = await repository.getProductImageEditor(input.productId);
  const byId = new Map((editor?.images ?? []).map((image) => [image.id, image]));

  const directory = resolveMediaDirectory();
  if (directory === null) {
    return refuse(
      'MEDIA_NOT_CONFIGURED',
      'پوشهٔ رسانهٔ محلی تنظیم نشده است (MEDIA_LOCAL_DIR)؛ انتشار ممکن نیست.',
    );
  }

  const media: PublishMedia[] = [];
  for (const id of input.imageIds) {
    const image = byId.get(id);
    if (image === undefined) {
      return refuse('VALIDATION_ERROR', 'تصویر انتخاب‌شده به این محصول تعلق ندارد.');
    }
    const mediaHash = mediaHashFromStoragePath(image.storagePath);
    const byteLength = mediaByteLength(image.storagePath, directory);
    if (mediaHash === null || byteLength === null) {
      return refuse('VALIDATION_ERROR', 'فایل تصویر انتخاب‌شده در دسترس نیست.');
    }
    media.push({
      id: image.id,
      storagePath: image.storagePath,
      publicUrl: image.publicUrl,
      mediaHash,
      byteLength,
      localPath: mediaLocalPath(image.storagePath, directory) ?? '',
    });
  }

  const storeBase = (process.env.SOCIAL_STORE_BASE_URL ?? '').trim().replace(/\/+$/, '');
  const features = [
    product.fabricType.trim() === '' ? '' : `جنس: ${product.fabricType}`,
    product.season.trim() === '' ? '' : `فصل: ${product.season}`,
    (product.careInstructions ?? '').trim() === ''
      ? ''
      : `نگهداری: ${(product.careInstructions ?? '').trim()}`,
  ].filter((item) => item !== '');

  return {
    ok: true,
    data: {
      product: {
        id: product.id,
        title: product.title,
        descriptionRaw: product.descriptionRaw,
        metaDescription: product.metaDescription,
        priceToman: product.discountPrice ?? product.basePrice,
        purchaseUrl: storeBase === '' ? '' : `${storeBase}/products/${product.slug}`,
        features,
      },
      media,
    },
  };
}

function previewFor(username: string, productId: string): Promise<CopyPreviewSuccess | CommerceActionFailure> {
  const brief = readCurrentCopyBrief(username);
  if (brief === null || brief.productId !== productId) {
    return Promise.resolve(
      refuse('VALIDATION_ERROR', 'بریف محصول در نشست نیست؛ صفحه را دوباره باز کنید.'),
    );
  }
  return runCopyPreview(brief, { authorized: true }).then((result) =>
    result.ok ? result : refuse('VALIDATION_ERROR', result.message),
  );
}

function stagedDocument(document: Record<string, unknown>): SocialStaged | null {
  return typeof document.bundle_id === 'string' && typeof document.bundle_key === 'string'
    ? (document as unknown as SocialStaged)
    : null;
}

/**
 * Stage the current preview as an approval candidate.
 *
 * The slot is chosen HERE (now, UTC) so the browser never controls it, and it is
 * remembered with the staged bundle so `publish` re-stages the same publication.
 */
export async function stageSocialPublicationAction(
  input: unknown,
): Promise<CommerceActionResult<SocialStaged>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای انتشار ابتدا وارد شوید.');
  }
  const parsed = readInput(input);
  if (!parsed.ok) {
    return parsed;
  }
  const target = parsed.input;
  return withAdminRepository(async (repository) => {
    const loaded = await loadInputs(repository, target);
    if (!loaded.ok) {
      return loaded;
    }
    const preview = await previewFor(session.username, target.productId);
    if (!preview.ok) {
      return preview;
    }
    const slot = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const request = buildStageRequest({
      actor: session.username,
      product: loaded.data.product,
      preview,
      media: loaded.data.media,
      chatId: process.env.SOCIAL_TELEGRAM_CHAT_ID ?? '',
      slot,
      aspectRatio: target.aspectRatio,
    });
    if (!request.ok) {
      return refuse('VALIDATION_ERROR', request.message);
    }
    const result = await runSocialPublish(request.request as never, { authorized: true });
    if (!result.ok) {
      return refuse(
        result.code === 'UNAUTHORIZED' ? 'UNAUTHORIZED' : 'VALIDATION_ERROR',
        result.message,
      );
    }
    const staged = stagedDocument(result.document);
    if (staged === null) {
      return refuse('UNEXPECTED', 'پاسخ آماده‌سازی انتشار شکل معتبر ندارد.');
    }
    rememberStagedPublication(session.username, {
      productId: target.productId,
      bundleId: staged.bundle_id,
      bundleKey: staged.bundle_key,
      slot,
      aspectRatio: target.aspectRatio,
      imageIds: target.imageIds,
    });
    return { ok: true, data: staged };
  });
}

/** Approve the staged snapshot and dispatch it through the canonical publishers. */
export async function publishSocialPostAction(
  input: unknown,
): Promise<CommerceActionResult<SocialDispatch>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای انتشار ابتدا وارد شوید.');
  }
  const parsed = readInput(input);
  if (!parsed.ok) {
    return parsed;
  }
  const target = parsed.input;
  const staged = readStagedPublication(session.username);
  if (staged === null || staged.productId !== target.productId) {
    return refuse('VALIDATION_ERROR', 'پیش از انتشار، متن را تأیید کنید.');
  }
  if (
    staged.aspectRatio !== target.aspectRatio ||
    staged.imageIds.slice().sort().join('|') !== target.imageIds.slice().sort().join('|')
  ) {
    return refuse('VALIDATION_ERROR', 'تصاویر یا نسبت تصویر تغییر کرده است؛ دوباره تأیید کنید.');
  }

  return withAdminRepository(async (repository) => {
    const loaded = await loadInputs(repository, target);
    if (!loaded.ok) {
      return loaded;
    }
    const preview = await previewFor(session.username, target.productId);
    if (!preview.ok) {
      return preview;
    }
    const request = buildStageRequest({
      actor: session.username,
      product: loaded.data.product,
      preview,
      media: loaded.data.media,
      chatId: process.env.SOCIAL_TELEGRAM_CHAT_ID ?? '',
      slot: staged.slot,
      aspectRatio: staged.aspectRatio,
    });
    if (!request.ok) {
      return refuse('VALIDATION_ERROR', request.message);
    }

    // Re-staging with the remembered slot is idempotent. A different bundle id
    // means the preview or the product changed since the merchant approved.
    const stagedAgain = await runSocialPublish(request.request as never, { authorized: true });
    if (!stagedAgain.ok) {
      return refuse('VALIDATION_ERROR', stagedAgain.message);
    }
    const again = stagedDocument(stagedAgain.document);
    if (again === null || again.bundle_id !== staged.bundleId) {
      return refuse('VALIDATION_ERROR', 'متن یا محصول پس از تأیید تغییر کرده است؛ دوباره تأیید کنید.');
    }

    const approved = await runSocialPublish(
      { action: 'approve', actor: session.username, bundle_id: staged.bundleId },
      { authorized: true },
    );
    if (!approved.ok) {
      return refuse('VALIDATION_ERROR', approved.message);
    }

    const dispatched = await runSocialPublish(
      {
        action: 'dispatch',
        actor: session.username,
        bundle_id: staged.bundleId,
        current_inputs: currentInputs(loaded.data.product, loaded.data.media),
      },
      { authorized: true },
    );
    if (!dispatched.ok) {
      return refuse('VALIDATION_ERROR', dispatched.message);
    }
    return { ok: true, data: dispatched.document as unknown as SocialDispatch };
  });
}

/**
 * D-198 C7 — the three caption variants the variation engine can post.
 *
 * Read-only and deterministic: the same product yields the same three texts, so
 * the merchant reviews exactly what a later iteration will send. The angle a
 * chain posts is `iteration`-driven on the server; this action only exposes the
 * cycle for approval.
 */
export interface SocialCaptionVariantView {
  angle: CaptionAngle;
  label: string;
  text: string;
  chars: number;
}

export async function socialCaptionVariantsAction(
  input: unknown,
): Promise<CommerceActionResult<SocialCaptionVariantView[]>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای دیدن متن‌های پیشنهادی ابتدا وارد شوید.');
  }
  const body = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  if (!isUuid(body.productId)) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  return withAdminRepository(async (repository) => {
    const product = await repository.getProductForEdit(body.productId as string);
    if (product === null) {
      return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
    }
    const storeBase = (process.env.SOCIAL_STORE_BASE_URL ?? '').trim().replace(/\/+$/, '');
    const variants = buildCaptionVariants({
      title: product.title,
      fabricType: product.fabricType,
      season: product.season,
      careInstructions: product.careInstructions,
      priceToman: product.discountPrice ?? product.basePrice,
      inStock: true,
      purchaseUrl: storeBase === '' ? '' : `${storeBase}/products/${product.slug}`,
      hashtags: ['#فروشگاه_پوشاک', '#خرید_آنلاین'],
    });
    return {
      ok: true,
      data: variants.map((variant) => ({
        angle: variant.angle,
        label: CAPTION_ANGLE_LABELS[variant.angle],
        text: variant.text,
        chars: variant.chars,
      })),
    };
  });
}

/** Read-only: what the canonical ledger holds for this product, per channel. */
export async function socialPublicationStatusAction(
  input: unknown,
): Promise<CommerceActionResult<SocialStatusReport>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای دیدن وضعیت انتشار ابتدا وارد شوید.');
  }
  const body = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  if (!isUuid(body.productId)) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  const result = await runSocialPublish(
    { action: 'status', product_id: body.productId },
    { authorized: true },
  );
  if (!result.ok) {
    return refuse('VALIDATION_ERROR', result.message);
  }
  return { ok: true, data: result.document as unknown as SocialStatusReport };
}
