'use server';

import { isUuid } from '@/lib/validation';
import { getRepository } from '../db-context';
import { hasAdminSession } from '../auth/admin-request';
import {
  handleAssistantRequest,
  type AssistantResult,
} from '../ai/assistant';
import {
  isFallbackCandidate,
  runDeterministicAssistantFallback,
  runDeterministicCopy,
} from '../ai/assistant-deterministic';
import type { CopyPreviewResult } from '../ai/copy-preview';

/**
 * D-172 §4.1 / D-190 — the merchant's AI copy assistant.
 *
 * The proxy already guards `/admin/**`, but a Server Action id is a global URL:
 * the session is re-checked here before the bridge is contacted. The action is
 * read-only: it returns a dry-run proposal and never writes a product, order,
 * HITL row or file.
 *
 * D-190: when the local Ollama bridge cannot answer (offline, timeout, not
 * configured), the SAME channel is re-rendered by the deterministic B7 engine.
 * A bridge refusal (bad token, content refusal, invalid response) is still
 * reported as-is — only availability failures fall back.
 */
export async function generateAssistantCopyAction(
  input: unknown,
): Promise<AssistantResult> {
  const authorized = await hasAdminSession();
  const result = await handleAssistantRequest(input, { authorized });
  if (result.ok || !isFallbackCandidate(result.code)) {
    return result;
  }
  const fallback = await runDeterministicAssistantFallback(input, { authorized });
  return fallback ?? result;
}

/** D-190 — the deterministic three-channel mode of the assistant page. */
export async function generateDeterministicAssistantCopyAction(
  input: unknown,
): Promise<CopyPreviewResult> {
  return runDeterministicCopy(input, { authorized: await hasAdminSession() });
}

export type AssistantProductBriefResult =
  | {
      ok: true;
      brief: { productId: string; title: string; fabricType: string; season: string };
    }
  | { ok: false; message: string };

/**
 * Reads ONE stored product's copy facts for the assistant form.
 *
 * Read-only and server-side: the merchant picks an id, the facts come from the
 * database, not from the browser. No price, order, customer or variant data is
 * returned — only the four fields the copy engine needs.
 */
export async function loadAssistantProductBriefAction(
  productId: string,
): Promise<AssistantProductBriefResult> {
  if (!(await hasAdminSession())) {
    return { ok: false, message: 'برای انتخاب محصول ابتدا وارد شوید.' };
  }
  if (typeof productId !== 'string' || !isUuid(productId)) {
    return { ok: false, message: 'شناسهٔ محصول معتبر نیست.' };
  }
  const repository = getRepository();
  if (repository === null) {
    return { ok: false, message: 'اتصال پایگاه داده برقرار نیست؛ مشخصات را دستی وارد کنید.' };
  }
  const product = await repository.getProductForEdit(productId);
  if (product === null) {
    return { ok: false, message: 'محصول پیدا نشد؛ مشخصات را دستی وارد کنید.' };
  }
  return {
    ok: true,
    brief: {
      productId: product.id,
      title: product.title,
      fabricType: product.fabricType,
      season: product.season,
    },
  };
}
