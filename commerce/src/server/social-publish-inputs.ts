/**
 * D-197 Phase 1 — the server-side product/media input loader shared by the
 * immediate publish action and the scheduled dispatcher.
 *
 * The loader is the only place that turns the stored product row and its gallery
 * into the exact `current_inputs` the canonical ledger compares with the
 * approved snapshot. Keeping it shared means the scheduled path cannot silently
 * skip the snapshot-drift check or the local media-path lookup that the
 * immediate path already performs.
 */

import type { CommerceRepository, ProductEditRecord, ProductImageEditorRow } from './repository';
import {
  buildProductUrl,
  telegramButtonsConfig,
} from '../lib/social-publish-buttons';
import {
  isSocialAspectRatio,
  type SocialAspectRatio,
  type SocialPublication,
} from './social-publish';
import {
  currentInputs,
  mediaByteLength,
  mediaHashFromStoragePath,
  mediaLocalPath,
  resolveMediaDirectory,
  type PublishMedia,
  type PublishProductInput,
} from './social-publish-snapshot';

export const MAX_SOCIAL_PUBLISH_IMAGES = 10;

export interface SocialPublishTargetInput {
  productId: string;
  imageIds: string[];
  aspectRatio: SocialAspectRatio;
}

export type SocialPublishInputsFailureCode =
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'MEDIA_NOT_CONFIGURED'
  | 'MEDIA_MISSING'
  | 'SNAPSHOT_DRIFT'
  | 'NO_APPROVED_MEDIA';

export interface SocialPublishInputsFailure {
  ok: false;
  code: SocialPublishInputsFailureCode;
  message: string;
}

export interface LoadedSocialPublishInputs {
  product: PublishProductInput;
  media: PublishMedia[];
}

export interface LoadedCurrentInputs extends LoadedSocialPublishInputs {
  currentInputs: Record<string, unknown>;
}

function failure(
  code: SocialPublishInputsFailureCode,
  message: string,
): SocialPublishInputsFailure {
  return { ok: false, code, message };
}

/** The product fields the canonical stage/digest commits to. */
export function publishProductInput(
  product: ProductEditRecord,
  env: Record<string, string | undefined> = process.env,
): PublishProductInput {
  // D-203 — the website button and the top-level purchase URL use the SAME
  // validated public site base: PUBLIC_SITE_URL wins, the legacy
  // SOCIAL_STORE_BASE_URL is only a fallback when it is empty, and an invalid
  // value omits the button instead of ever building a localhost URL.
  const site = telegramButtonsConfig(env).site;
  const purchaseUrl = site.ok ? (buildProductUrl(site.baseUrl, product.slug) ?? '') : '';
  const features = [
    product.fabricType.trim() === '' ? '' : `جنس: ${product.fabricType}`,
    product.season.trim() === '' ? '' : `فصل: ${product.season}`,
    (product.careInstructions ?? '').trim() === ''
      ? ''
      : `نگهداری: ${(product.careInstructions ?? '').trim()}`,
  ].filter((item) => item !== '');

  return {
    id: product.id,
    title: product.title,
    descriptionRaw: product.descriptionRaw,
    metaDescription: product.metaDescription,
    priceToman: product.discountPrice ?? product.basePrice,
    purchaseUrl,
    features,
  };
}

function mediaFromImage(
  image: ProductImageEditorRow,
  directory: string,
): { ok: true; media: PublishMedia } | SocialPublishInputsFailure {
  const mediaHash = mediaHashFromStoragePath(image.storagePath);
  if (mediaHash === null) {
    return failure('VALIDATION_ERROR', 'فایل تصویر انتخاب‌شده در دسترس نیست.');
  }
  const byteLength = mediaByteLength(image.storagePath, directory);
  const localPath = mediaLocalPath(image.storagePath, directory);
  if (byteLength === null || localPath === null) {
    return failure('MEDIA_MISSING', 'فایل تصویر انتخاب‌شده در دسترس نیست.');
  }
  return {
    ok: true,
    media: {
      id: image.id,
      storagePath: image.storagePath,
      publicUrl: image.publicUrl,
      mediaHash,
      byteLength,
      localPath,
    },
  };
}

/** Resolve the selected product images into the exact publish inputs. */
export async function loadSocialPublishInputs(
  repository: CommerceRepository,
  input: SocialPublishTargetInput,
  env: Record<string, string | undefined> = process.env,
): Promise<{ ok: true; data: LoadedSocialPublishInputs } | SocialPublishInputsFailure> {
  if (
    input.imageIds.length === 0 ||
    input.imageIds.length > MAX_SOCIAL_PUBLISH_IMAGES ||
    new Set(input.imageIds).size !== input.imageIds.length ||
    !isSocialAspectRatio(input.aspectRatio)
  ) {
    return failure('VALIDATION_ERROR', 'ورودی انتشار معتبر نیست.');
  }
  const product = await repository.getProductForEdit(input.productId);
  if (product === null) {
    return failure('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  const editor = await repository.getProductImageEditor(input.productId);
  const byId = new Map((editor?.images ?? []).map((image) => [image.id, image]));
  const directory = resolveMediaDirectory(env);
  if (directory === null) {
    return failure(
      'MEDIA_NOT_CONFIGURED',
      'پوشهٔ رسانهٔ محلی تنظیم نشده است (MEDIA_LOCAL_DIR)؛ انتشار ممکن نیست.',
    );
  }

  const media: PublishMedia[] = [];
  for (const id of input.imageIds) {
    const image = byId.get(id);
    if (image === undefined) {
      return failure('VALIDATION_ERROR', 'تصویر انتخاب‌شده به این محصول تعلق ندارد.');
    }
    const loaded = mediaFromImage(image, directory);
    if (!loaded.ok) {
      return loaded;
    }
    media.push(loaded.media);
  }

  return {
    ok: true,
    data: { product: publishProductInput(product, env), media },
  };
}

function approvedMediaHashes(snapshot: unknown): string[] {
  if (typeof snapshot !== 'object' || snapshot === null) {
    return [];
  }
  const value = snapshot as {
    telegram?: { media?: unknown };
    instagram?: { media_hash?: unknown };
  };
  if (Array.isArray(value.telegram?.media)) {
    const hashes = value.telegram.media.filter(
      (item): item is string => typeof item === 'string' && item.trim() !== '',
    );
    if (hashes.length > 0) {
      return hashes;
    }
  }
  return typeof value.instagram?.media_hash === 'string' && value.instagram.media_hash.trim() !== ''
    ? [value.instagram.media_hash]
    : [];
}

/**
 * Rebuild `current_inputs` for one approved publication.
 *
 * Media are matched by the content hash the approved snapshot committed to, so
 * the digest and the live Telegram media paths are derived from the same
 * selected objects the merchant approved. A missing image or file fails closed;
 * it is never silently treated as an empty media list.
 */
export async function loadCurrentInputsForPublication(
  repository: Pick<CommerceRepository, 'getProductForEdit' | 'getProductImageEditor'>,
  productId: string,
  publication: Pick<SocialPublication, 'snapshot'>,
  env: Record<string, string | undefined> = process.env,
): Promise<{ ok: true; data: LoadedCurrentInputs } | SocialPublishInputsFailure> {
  const hashes = approvedMediaHashes(publication.snapshot);
  if (hashes.length === 0) {
    return failure('NO_APPROVED_MEDIA', 'تصویر تأییدشده در این انتشار پیدا نشد.');
  }
  const product = await repository.getProductForEdit(productId);
  if (product === null) {
    return failure('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  const editor = await repository.getProductImageEditor(productId);
  const byHash = new Map(
    (editor?.images ?? [])
      .map((image) => [mediaHashFromStoragePath(image.storagePath), image] as const)
      .filter((entry): entry is [string, ProductImageEditorRow] => entry[0] !== null),
  );
  const directory = resolveMediaDirectory(env);
  if (directory === null) {
    return failure(
      'MEDIA_NOT_CONFIGURED',
      'پوشهٔ رسانهٔ محلی تنظیم نشده است (MEDIA_LOCAL_DIR)؛ انتشار ممکن نیست.',
    );
  }

  const media: PublishMedia[] = [];
  for (const hash of hashes) {
    const image = byHash.get(hash);
    if (image === undefined) {
      return failure(
        'SNAPSHOT_DRIFT',
        'تصویر تأییدشده در محصول فعلی پیدا نشد؛ دوباره تأیید کنید.',
      );
    }
    const loaded = mediaFromImage(image, directory);
    if (!loaded.ok) {
      return loaded;
    }
    media.push(loaded.media);
  }

  const productInput = publishProductInput(product, env);
  return {
    ok: true,
    data: {
      product: productInput,
      media,
      currentInputs: currentInputs(productInput, media),
    },
  };
}
