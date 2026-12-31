'use server';

import type { AiDraftView } from '@/lib/ai-draft';
import { isUuid } from '@/lib/validation';

import { ADMIN_REQUIRED_MESSAGE } from '../auth/admin-auth';
import { getAdminSession } from '../auth/admin-request';
import { withAdminRepository } from '../auth/with-admin';
import type { CommerceActionFailure, CommerceActionResult } from '../db-context';
import {
  approveAiDraft,
  createAiDraft,
  rejectAiDraft,
  type AiDraftFailureCode,
} from '../services/ai-drafts';
import { revalidatePath } from 'next/cache';

/**
 * Batch-5b — admin-only actions for the offline-AI draft approval flow.
 *
 * The browser supplies only IDs (and the rejection reason); the actor always
 * comes from the verified admin session and every fact/text/mode/model/status
 * field is derived server-side. No action publishes, schedules, queues or
 * dispatches anything.
 */

function failure(
  code: CommerceActionFailure['code'],
  message: string,
): CommerceActionFailure {
  return { ok: false, code, message };
}

function mapCode(code: AiDraftFailureCode): CommerceActionFailure['code'] {
  switch (code) {
    case 'NOT_FOUND':
      return 'NOT_FOUND';
    case 'VALIDATION_ERROR':
      return 'VALIDATION_ERROR';
    case 'ILLEGAL_STATE':
      return 'ILLEGAL_STATE';
    default:
      return 'UNEXPECTED';
  }
}

export async function createAiDraftAction(
  input: unknown,
): Promise<CommerceActionResult<AiDraftView>> {
  const session = await getAdminSession();
  if (session === null) {
    return failure('UNAUTHORIZED', ADMIN_REQUIRED_MESSAGE);
  }
  return withAdminRepository(async (repository) => {
    const body =
      typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
    const result = await createAiDraft(
      repository,
      { productId: body.productId },
      session.username,
    );
    if (!result.ok) {
      return failure(mapCode(result.code), result.message);
    }
    revalidatePath('/admin/ai-drafts');
    return { ok: true, data: result.draft };
  });
}

export async function approveAiDraftAction(input: unknown): Promise<CommerceActionResult<AiDraftView>> {
  const session = await getAdminSession();
  if (session === null) {
    return failure('UNAUTHORIZED', ADMIN_REQUIRED_MESSAGE);
  }
  return withAdminRepository(async (repository) => {
    const body =
      typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
    if (typeof body.draftId !== 'string' || !isUuid(body.draftId)) {
      return failure('VALIDATION_ERROR', 'شناسهٔ پیش‌نویس معتبر نیست.');
    }
    const result = await approveAiDraft(repository, body.draftId, session.username);
    if (!result.ok) {
      return failure(mapCode(result.code), result.message);
    }
    revalidatePath('/admin/ai-drafts');
    return { ok: true, data: result.draft };
  });
}

export async function rejectAiDraftAction(input: unknown): Promise<CommerceActionResult<AiDraftView>> {
  const session = await getAdminSession();
  if (session === null) {
    return failure('UNAUTHORIZED', ADMIN_REQUIRED_MESSAGE);
  }
  return withAdminRepository(async (repository) => {
    const body =
      typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
    if (typeof body.draftId !== 'string' || !isUuid(body.draftId)) {
      return failure('VALIDATION_ERROR', 'شناسهٔ پیش‌نویس معتبر نیست.');
    }
    const result = await rejectAiDraft(
      repository,
      body.draftId,
      session.username,
      body.reason,
    );
    if (!result.ok) {
      return failure(mapCode(result.code), result.message);
    }
    revalidatePath('/admin/ai-drafts');
    return { ok: true, data: result.draft };
  });
}
