'use server';

import { revalidatePath } from 'next/cache';

import { readCurrentCopyBrief, updateCurrentCopyBriefTone } from '../ai/copy-brief-session';
import { isCopyPreviewTone, runCopyPreview, type CopyPreviewResult } from '../ai/copy-preview';
import { getAdminSession } from '../auth/admin-request';
import { withAdminRepository } from '../auth/with-admin';
import type { CommerceActionResult } from '../db-context';
import { applyProductCopy } from '../services/product-copy';

/**
 * B7 Step 2 — the copy-preview Server Action.
 *
 * Takes NO arguments on purpose. A Server Action id is a global URL, so a
 * parameter would be a client-controlled brief; instead the brief is read from
 * the operator's own server-side session record, written during the product
 * page's render. The action is read-only: it spawns the local mock CLI and
 * returns drafts, never touching the repository, the database or a file.
 */
export async function generateCopyPreviewAction(): Promise<CopyPreviewResult> {
  const session = await getAdminSession();
  if (session === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'برای پیش‌نمایش کپی ابتدا وارد شوید.' };
  }
  return runCopyPreview(readCurrentCopyBrief(session.username), { authorized: true });
}

export type CopyPreviewToneResult =
  | { ok: true; tone: string }
  | { ok: false; code: 'UNAUTHORIZED' | 'INVALID_TONE' | 'NO_BRIEF'; message: string };

/**
 * Stores the merchant's chosen tone on the SESSION brief.
 *
 * The one value a browser may send is the tone name, and only from the renderer's
 * own allowlist. Product facts still come from the server render, so the preview
 * action keeps its "no client brief" property.
 */
export async function selectCopyPreviewToneAction(tone: string): Promise<CopyPreviewToneResult> {
  const session = await getAdminSession();
  if (session === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'برای پیش‌نمایش کپی ابتدا وارد شوید.' };
  }
  if (!isCopyPreviewTone(tone)) {
    return { ok: false, code: 'INVALID_TONE', message: 'لحن انتخاب‌شده پشتیبانی نمی‌شود.' };
  }
  if (!updateCurrentCopyBriefTone(session.username, tone)) {
    return {
      ok: false,
      code: 'NO_BRIEF',
      message: 'بریف محصول در نشست پیدا نشد؛ صفحهٔ ویرایش محصول را دوباره باز کنید.',
    };
  }
  return { ok: true, tone };
}

/**
 * D-191 — writes the merchant-approved copy into the product row.
 *
 * Unlike the preview actions, this one DOES write, so the guard is the admin
 * repository gate: an anonymous action id is refused with `UNAUTHORIZED` before
 * any product is read. The body carries only the product id and two strings;
 * the service re-checks the id, sanitises both fields, re-derives the HTML and
 * writes the three copy columns and `updated_at` — never price, inventory,
 * status, title or media.
 */
export async function applyProductCopyAction(
  input: unknown,
): Promise<CommerceActionResult<{ productId: string }>> {
  const body =
    typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : null;

  const result = await withAdminRepository(async (repository) => {
    const applied = await applyProductCopy(repository, body?.productId, {
      descriptionRaw: body?.descriptionRaw,
      metaDescription: body?.metaDescription,
    });
    if (!applied.ok) {
      return {
        ok: false as const,
        code: applied.code === 'NOT_FOUND' ? ('NOT_FOUND' as const) : ('VALIDATION_ERROR' as const),
        message: applied.message,
        field: applied.field,
      };
    }
    return { ok: true as const, data: { productId: applied.productId } };
  });

  if (result.ok) {
    revalidatePath('/admin');
    revalidatePath(`/admin/products/${result.data.productId}/edit`);
    revalidatePath('/admin/inventory');
    revalidatePath('/catalog');
    revalidatePath('/products/[slug]', 'page');
  }
  return result;
}
