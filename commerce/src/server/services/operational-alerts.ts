import { validateOperationalAlert } from '@/lib/operational-alert';
import { isUuid } from '@/lib/validation';

import type {
  CommerceRepository,
  OperationalAlertRecord,
} from '../repository';

/**
 * D-198 Milestone 2 — the safe operational-alert service.
 *
 * Failure hooks are in the middle of doing something else (dead-lettering a post,
 * marking a notification failed, refusing a payment callback). An alert write
 * must therefore never replace or reverse their own outcome:
 *
 *  - `recordOperationalAlert` validates against the closed vocabulary and
 *    catches any store failure, answering a result instead of throwing;
 *  - `resolveOperationalAlert` is the EXPLICIT closing path — it validates the
 *    id, updates only an OPEN row and is never called by a success hook;
 *  - `getOpenOperationalAlertSummary` is the dashboard's read-only pair of
 *    count and latest rows.
 *
 * No external pager, email or SMS delivery lives here.
 */

export const OPEN_OPERATIONAL_ALERT_LIMIT = 5;

export type RecordOperationalAlertResult =
  | { ok: true; alert: OperationalAlertRecord }
  | {
      ok: false;
      code:
        | 'UNKNOWN_KIND'
        | 'UNKNOWN_SEVERITY'
        | 'INVALID_DEDUPE_KEY'
        | 'INVALID_METADATA'
        | 'STORE_UNAVAILABLE';
    };

function logAlertStoreFailure(operation: string, error: unknown): void {
  const name = error instanceof Error ? error.name : 'UnknownError';
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : 'n/a';
  console.warn(`[commerce] operational alert ${operation} failed`, { name, code });
}

export async function recordOperationalAlert(
  repository: CommerceRepository,
  input: {
    kind: unknown;
    severity?: unknown;
    dedupeKey: unknown;
    metadata?: unknown;
  },
  now: Date = new Date(),
): Promise<RecordOperationalAlertResult> {
  const validated = validateOperationalAlert(input);
  if (!validated.ok) {
    return { ok: false, code: validated.code };
  }
  try {
    const alert = await repository.recordOperationalAlert(validated.value, now);
    return { ok: true, alert };
  } catch (error) {
    logAlertStoreFailure('write', error);
    return { ok: false, code: 'STORE_UNAVAILABLE' };
  }
}

export type ResolveOperationalAlertResult =
  | { ok: true }
  | {
      ok: false;
      code: 'INVALID_ID' | 'NOT_FOUND_OR_RESOLVED' | 'STORE_UNAVAILABLE';
    };

export async function resolveOperationalAlert(
  repository: CommerceRepository,
  alertId: unknown,
  now: Date = new Date(),
): Promise<ResolveOperationalAlertResult> {
  if (!isUuid(alertId)) {
    return { ok: false, code: 'INVALID_ID' };
  }
  try {
    const resolved = await repository.resolveOperationalAlert(alertId.trim(), now);
    return resolved ? { ok: true } : { ok: false, code: 'NOT_FOUND_OR_RESOLVED' };
  } catch (error) {
    logAlertStoreFailure('resolution', error);
    return { ok: false, code: 'STORE_UNAVAILABLE' };
  }
}

export async function getOpenOperationalAlertSummary(
  repository: CommerceRepository,
  limit: number = OPEN_OPERATIONAL_ALERT_LIMIT,
): Promise<{ count: number; rows: OperationalAlertRecord[] }> {
  const [count, rows] = await Promise.all([
    repository.countOpenOperationalAlerts(),
    repository.listOpenOperationalAlerts(limit),
  ]);
  return { count, rows };
}
