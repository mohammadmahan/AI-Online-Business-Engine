'use server';

import { revalidatePath } from 'next/cache';

import { SELLER_REQUIRED_MESSAGE } from '../auth/seller-auth';
import { getSellerSession } from '../auth/seller-request';
import { DB_NOT_CONFIGURED_MESSAGE, getRepository } from '../db-context';
import { saveSellerProfile } from '../services/sellers';

/**
 * D-205 Phase 1 — save the seller's OWN shop profile.
 *
 * A Server Action, so the seller identity is derived HERE from the verified
 * seller session (`getSellerSession()`), never from a submitted `sellerId` or
 * `userId` field: a forged form cannot write another shop. The action is a
 * second guard after the proxy (an action id is a global URL), like every
 * admin action.
 *
 * Only the four profile fields are read from the form; slug, phone, status and
 * commission are not in the payload at all and cannot be changed here. All
 * rules (including the stored-media reference gate for the image) live in
 * `saveSellerProfile`/`validateSellerProfile` so they are unit tested.
 */
export interface SellerProfileActionResult {
  ok: boolean;
  message: string;
  issues?: Array<{ field: string; message: string }>;
}

export async function saveSellerProfileAction(
  formData: FormData,
): Promise<SellerProfileActionResult> {
  const session = await getSellerSession();
  if (session === null) {
    return { ok: false, message: SELLER_REQUIRED_MESSAGE };
  }
  const repository = getRepository();
  if (repository === null) {
    return { ok: false, message: DB_NOT_CONFIGURED_MESSAGE };
  }

  const result = await saveSellerProfile(repository, session.sellerId, {
    shopName: formData.get('shopName'),
    address: formData.get('address'),
    description: formData.get('description'),
    imagePath: formData.get('imagePath'),
    imageUrl: formData.get('imageUrl'),
  });
  if (!result.ok) {
    return {
      ok: false,
      message: result.message,
      ...(result.issues ? { issues: result.issues } : {}),
    };
  }

  revalidatePath('/seller');
  revalidatePath('/seller/onboarding');
  revalidatePath('/seller/settings');
  return { ok: true, message: 'پروفایل فروشگاه ذخیره شد.' };
}
