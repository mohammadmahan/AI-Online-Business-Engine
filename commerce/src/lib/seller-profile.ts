import {
  mediaPublicPrefix,
  type MediaEnvironment,
} from '@/server/media';
import { validateStoredImageReference } from '@/server/media/reference';

/**
 * D-205 Phase 1 — the seller's OWN shop-profile rules, as a PURE module.
 *
 * `/seller/onboarding` lets a seller complete only their own shop profile:
 * shop name, address, description and an optional image. Everything else on the
 * `sellers` row — `slug`, `phone`, `status`, `commission_percent`, `user_id` —
 * is deliberately NOT writable here, so a profile form can never change how the
 * shop is addressed, whether it is approved, or what the store earns.
 *
 * The image is the same content-addressed media reference the product gallery
 * uses: a stored `storagePath` + `publicUrl` pair validated by the existing
 * `validateStoredImageReference` gate against the configured media prefix — so
 * a form can never point the shop image at a foreign URL, and a missing media
 * configuration is a named refusal rather than a silent skip.
 *
 * Empty optional fields normalize to `null` (absent), never to an empty string:
 * "not provided" is one value the panel can render honestly.
 */

export const SELLER_SHOP_NAME_MIN = 2;
export const SELLER_SHOP_NAME_MAX = 255;
export const SELLER_ADDRESS_MAX = 2000;
export const SELLER_DESCRIPTION_MAX = 2000;

export interface SellerProfileInput {
  shopName: unknown;
  address: unknown;
  description: unknown;
  imagePath: unknown;
  imageUrl: unknown;
}

/** The validated, normalized profile write (only the four profile columns). */
export interface SellerProfileWrite {
  shopName: string;
  address: string | null;
  description: string | null;
  imagePath: string | null;
  imageUrl: string | null;
}

export interface SellerProfileIssue {
  field: string;
  message: string;
}

export type SellerProfileValidation =
  | { ok: true; value: SellerProfileWrite }
  | { ok: false; issues: SellerProfileIssue[] };

function readTrimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function validateSellerProfile(
  input: SellerProfileInput,
  env: MediaEnvironment = process.env,
): SellerProfileValidation {
  const issues: SellerProfileIssue[] = [];

  const shopName = readTrimmed(input.shopName);
  if (shopName === '') {
    issues.push({ field: 'shopName', message: 'نام فروشگاه را وارد کنید.' });
  } else if (shopName.length < SELLER_SHOP_NAME_MIN) {
    issues.push({ field: 'shopName', message: 'نام فروشگاه باید دست‌کم ۲ نویسه باشد.' });
  } else if (shopName.length > SELLER_SHOP_NAME_MAX) {
    issues.push({ field: 'shopName', message: 'نام فروشگاه بیش از ۲۵۵ نویسه است.' });
  }

  const addressRaw = readTrimmed(input.address);
  const descriptionRaw = readTrimmed(input.description);
  const address = addressRaw === '' ? null : addressRaw;
  const description = descriptionRaw === '' ? null : descriptionRaw;
  if (address !== null && address.length > SELLER_ADDRESS_MAX) {
    issues.push({ field: 'address', message: 'نشانی فروشگاه بیش از ۲۰۰۰ نویسه است.' });
  }
  if (description !== null && description.length > SELLER_DESCRIPTION_MAX) {
    issues.push({ field: 'description', message: 'توضیحات فروشگاه بیش از ۲۰۰۰ نویسه است.' });
  }

  const imagePathRaw = readTrimmed(input.imagePath);
  const imageUrlRaw = readTrimmed(input.imageUrl);
  let imagePath: string | null = null;
  let imageUrl: string | null = null;
  if (imagePathRaw !== '' || imageUrlRaw !== '') {
    if (imagePathRaw === '' || imageUrlRaw === '') {
      issues.push({
        field: 'imageUrl',
        message: 'تصویر فروشگاه به هر دو مسیر ذخیره‌سازی و نشانی عمومی نیاز دارد.',
      });
    } else if (mediaPublicPrefix(env) === null) {
      issues.push({
        field: 'imageUrl',
        message: 'ذخیره‌سازی رسانه در این نصب فعال نیست؛ تصویر فروشگاه ذخیره نمی‌شود.',
      });
    } else {
      const verdict = validateStoredImageReference(imagePathRaw, imageUrlRaw, env);
      if (!verdict.ok) {
        issues.push({ field: 'imageUrl', message: verdict.message });
      } else {
        imagePath = imagePathRaw;
        imageUrl = imageUrlRaw;
      }
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return { ok: true, value: { shopName, address, description, imagePath, imageUrl } };
}

/** The profile is complete when every optional profile field has a value. */
export function isSellerProfileComplete(profile: {
  address: string | null;
  description: string | null;
  imageUrl: string | null;
}): boolean {
  return (
    profile.address !== null &&
    profile.description !== null &&
    profile.imageUrl !== null
  );
}
