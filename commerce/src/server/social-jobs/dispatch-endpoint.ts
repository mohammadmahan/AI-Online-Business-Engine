import { createHash, timingSafeEqual } from 'node:crypto';

import type { SocialJobDispatcher } from '@/server/services/social-job-worker';
import { runDueSocialJobs, type SocialJobRunReport } from '@/server/services/social-job-worker';

import { DB_NOT_CONFIGURED_MESSAGE, getRepository } from '../db-context';
import type { CommerceRepository } from '../repository';
import { createLedgerSocialJobDispatcher } from '../social-job-dispatch';

/**
 * D-197 Phase 2 — the queue's OPERATOR entry point:
 * `POST /api/internal/social-jobs/dispatch`.
 *
 * Same shape as the notification endpoint (D-172 §6.2) and for the same
 * reasons: the app has no permanent worker process, the queue is durable, and
 * this route drains ONE bounded batch when an operator or a runner asks.
 *
 * Fail-closed authentication:
 *  - `SOCIAL_JOBS_DISPATCH_TOKEN` unset → 503, nothing is claimed;
 *  - token set, bearer wrong      → 401, constant-time comparison;
 *  - database unset               → 503, queue untouched.
 *
 * The response carries counts only — never a token, a URL or a provider message
 * (D-114/D-124).
 */

export const SOCIAL_JOBS_DISPATCH_TOKEN_ENV = 'SOCIAL_JOBS_DISPATCH_TOKEN';

export interface SocialJobDispatchDeps {
  token?: string | null;
  getRepository?: () => CommerceRepository | null;
  dispatcher?: SocialJobDispatcher;
  now?: () => Date;
  limit?: number;
  leaseMs?: number;
}

interface DispatchResponseBody {
  ok: boolean;
  code?: string;
  message?: string;
  report?: SocialJobRunReport;
}

function jsonResponse(status: number, body: DispatchResponseBody): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function authorized(header: string | null, expected: string): boolean {
  const presented = (header ?? '').trim();
  if (!presented.toLowerCase().startsWith('bearer ')) {
    return false;
  }
  const supplied = presented.slice('bearer '.length).trim();
  const left = createHash('sha256').update(supplied, 'utf8').digest();
  const right = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(left, right);
}

export async function handleSocialJobDispatchRequest(
  request: Request,
  deps: SocialJobDispatchDeps = {},
): Promise<Response> {
  const expected =
    (deps.token === undefined
      ? (process.env[SOCIAL_JOBS_DISPATCH_TOKEN_ENV] ?? '')
      : (deps.token ?? '')
    ).trim() || null;

  if (expected === null) {
    return jsonResponse(503, {
      ok: false,
      code: 'SOCIAL_DISPATCH_NOT_CONFIGURED',
      message: 'توکنِ اجرای صفِ زمان‌بندی تنظیم نشده است؛ هیچ زمان‌بندی‌ای پردازش نمی‌شود.',
    });
  }

  if (!authorized(request.headers.get('authorization'), expected)) {
    return jsonResponse(401, {
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'دسترسی به این مسیر مجاز نیست.',
    });
  }

  const repository = (deps.getRepository ?? getRepository)();
  if (repository === null) {
    return jsonResponse(503, {
      ok: false,
      code: 'DB_NOT_CONFIGURED',
      message: DB_NOT_CONFIGURED_MESSAGE,
    });
  }

  try {
    const report = await runDueSocialJobs(repository, {
      // D-198 A6 — the dispatcher needs the catalog for the Bale/Eitaa sandbox
      // channels; Instagram/Telegram still go through the canonical ledger.
      dispatch: deps.dispatcher ?? createLedgerSocialJobDispatcher({ repository }),
      now: deps.now?.(),
      limit: deps.limit,
      leaseMs: deps.leaseMs,
    });
    return jsonResponse(200, { ok: true, report });
  } catch (error) {
    const name = error instanceof Error ? error.name : 'UnknownError';
    console.error('[commerce] social job dispatch failed', { name });
    return jsonResponse(500, {
      ok: false,
      code: 'UNEXPECTED',
      message: 'پردازش صفِ زمان‌بندی با خطای غیرمنتظره روبه‌رو شد.',
    });
  }
}
