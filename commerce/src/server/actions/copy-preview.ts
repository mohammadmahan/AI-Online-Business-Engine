'use server';

import { readCurrentCopyBrief } from '../ai/copy-brief-session';
import { runCopyPreview, type CopyPreviewResult } from '../ai/copy-preview';
import { getAdminSession } from '../auth/admin-request';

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
