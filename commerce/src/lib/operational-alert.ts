/**
 * D-198 Milestone 2 — operational failure alerts, as a PURE module.
 *
 * Three failure paths already exist and must not grow a fourth alerting copy:
 *
 *  - a social publish job that spent its attempt budget and became
 *    `DEAD_LETTER`;
 *  - a notification that failed terminally (a permanent refusal, a spent budget
 *    or a pre-send refusal);
 *  - a payment callback that failed verification or asked for an illegal
 *    lifecycle transition.
 *
 * This module decides WHAT an alert is, and nothing else: no repository, no
 * clock, no environment, no network. The vocabulary is closed on purpose so a
 * typo becomes a validation refusal instead of a row no screen can label:
 *
 *  - `kind`     — one value per connected failure path;
 *  - `severity` — WARNING, ERROR or CRITICAL, defaulted per kind;
 *  - `dedupeKey` — the failure KEY, not a random id: while the alert is open
 *    the same key updates that one row, and a key can never carry more than
 *    one open alert (the partial unique index mirrors this rule);
 *  - `metadata` — a closed allow-list of small, non-secret context values.
 *    Credentials, secrets, customer PII and raw provider payloads are never
 *    allowed: unknown keys, objects and arrays are refused by validation.
 *
 * Resolution is deliberately NOT automatic. Nothing here resolves an alert
 * when a later attempt succeeds; the explicit repository/service call is the
 * only path that closes one.
 */

export const OPERATIONAL_ALERT_KINDS = [
  'SOCIAL_JOB_DEAD_LETTER',
  'NOTIFICATION_DELIVERY_FAILED',
  'PAYMENT_VERIFICATION_FAILED',
] as const;
export type OperationalAlertKind = (typeof OPERATIONAL_ALERT_KINDS)[number];

export const OPERATIONAL_ALERT_SEVERITIES = ['WARNING', 'ERROR', 'CRITICAL'] as const;
export type OperationalAlertSeverity = (typeof OPERATIONAL_ALERT_SEVERITIES)[number];

export const OPERATIONAL_ALERT_STATUSES = ['OPEN', 'RESOLVED'] as const;
export type OperationalAlertStatus = (typeof OPERATIONAL_ALERT_STATUSES)[number];

export const OPERATIONAL_ALERT_DEDUPE_KEY_MAX_LENGTH = 200;
export const OPERATIONAL_ALERT_METADATA_VALUE_MAX_LENGTH = 160;

/**
 * The closed context allow-list. Every value is a short machine token or a
 * bounded scalar; nothing here can hold a provider body, a phone number or a
 * credential by accident.
 */
export const OPERATIONAL_ALERT_CONTEXT_KEYS = [
  'attempts',
  'channel',
  'failureCode',
  'jobId',
  'notificationId',
  'orderId',
  'productId',
  'source',
  'status',
] as const;
export type OperationalAlertContextKey = (typeof OPERATIONAL_ALERT_CONTEXT_KEYS)[number];

export const OPERATIONAL_ALERT_DEFAULT_SEVERITY: Record<
  OperationalAlertKind,
  OperationalAlertSeverity
> = {
  SOCIAL_JOB_DEAD_LETTER: 'WARNING',
  NOTIFICATION_DELIVERY_FAILED: 'ERROR',
  PAYMENT_VERIFICATION_FAILED: 'CRITICAL',
};

export const OPERATIONAL_ALERT_KIND_LABELS: Record<OperationalAlertKind, string> = {
  SOCIAL_JOB_DEAD_LETTER: 'انتشار شبکهٔ اجتماعی در پایان تلاش‌ها',
  NOTIFICATION_DELIVERY_FAILED: 'ارسال اطلاع‌رسانی ناموفق',
  PAYMENT_VERIFICATION_FAILED: 'تأیید پرداخت ناموفق',
};

export const OPERATIONAL_ALERT_SEVERITY_LABELS: Record<OperationalAlertSeverity, string> = {
  WARNING: 'هشدار',
  ERROR: 'خطا',
  CRITICAL: 'بحرانی',
};

export const OPERATIONAL_ALERT_SEVERITY_TONES: Record<
  OperationalAlertSeverity,
  'warning' | 'danger'
> = {
  WARNING: 'warning',
  ERROR: 'danger',
  CRITICAL: 'danger',
};

export interface OperationalAlertDraft {
  kind: OperationalAlertKind;
  severity?: OperationalAlertSeverity;
  dedupeKey: string;
  metadata?: Record<string, unknown>;
}

export interface ValidatedOperationalAlert {
  kind: OperationalAlertKind;
  severity: OperationalAlertSeverity;
  dedupeKey: string;
  metadata: Record<string, unknown>;
}

export type OperationalAlertValidationCode =
  | 'UNKNOWN_KIND'
  | 'UNKNOWN_SEVERITY'
  | 'INVALID_DEDUPE_KEY'
  | 'INVALID_METADATA';

export type OperationalAlertValidation =
  | { ok: true; value: ValidatedOperationalAlert }
  | { ok: false; code: OperationalAlertValidationCode };

const DEDUPE_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/;
const METADATA_STRING_PATTERN = /^[A-Za-z0-9_.:@/-]+$/;

export function isOperationalAlertKind(value: unknown): value is OperationalAlertKind {
  return (
    typeof value === 'string' &&
    (OPERATIONAL_ALERT_KINDS as readonly string[]).includes(value)
  );
}

export function isOperationalAlertSeverity(value: unknown): value is OperationalAlertSeverity {
  return (
    typeof value === 'string' &&
    (OPERATIONAL_ALERT_SEVERITIES as readonly string[]).includes(value)
  );
}

export function isOperationalAlertStatus(value: unknown): value is OperationalAlertStatus {
  return (
    typeof value === 'string' &&
    (OPERATIONAL_ALERT_STATUSES as readonly string[]).includes(value)
  );
}

function isOperationalAlertContextKey(value: string): value is OperationalAlertContextKey {
  return (OPERATIONAL_ALERT_CONTEXT_KEYS as readonly string[]).includes(value);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates one alert write against the closed vocabulary and sanitises its
 * context. A failure is a refusal (`ok: false`), never a silently persisted
 * row: the caller's failure path is allowed to continue regardless.
 */
export function validateOperationalAlert(input: {
  kind: unknown;
  severity?: unknown;
  dedupeKey: unknown;
  metadata?: unknown;
}): OperationalAlertValidation {
  if (!isOperationalAlertKind(input.kind)) {
    return { ok: false, code: 'UNKNOWN_KIND' };
  }
  const kind = input.kind;

  const severityValue =
    input.severity === undefined ? OPERATIONAL_ALERT_DEFAULT_SEVERITY[kind] : input.severity;
  if (!isOperationalAlertSeverity(severityValue)) {
    return { ok: false, code: 'UNKNOWN_SEVERITY' };
  }
  const severity = severityValue;

  const dedupeKey = typeof input.dedupeKey === 'string' ? input.dedupeKey.trim() : '';
  if (
    dedupeKey.length === 0 ||
    dedupeKey.length > OPERATIONAL_ALERT_DEDUPE_KEY_MAX_LENGTH ||
    !DEDUPE_KEY_PATTERN.test(dedupeKey)
  ) {
    return { ok: false, code: 'INVALID_DEDUPE_KEY' };
  }

  const rawMetadata = input.metadata === undefined ? {} : input.metadata;
  if (!isPlainRecord(rawMetadata)) {
    return { ok: false, code: 'INVALID_METADATA' };
  }
  const metadata: Record<string, unknown> = {};
  for (const [key, rawValue] of Object.entries(rawMetadata)) {
    if (!isOperationalAlertContextKey(key)) {
      return { ok: false, code: 'INVALID_METADATA' };
    }
    if (rawValue === undefined) {
      continue;
    }
    if (rawValue === null || typeof rawValue === 'boolean') {
      metadata[key] = rawValue;
      continue;
    }
    if (typeof rawValue === 'number') {
      if (!Number.isFinite(rawValue)) {
        return { ok: false, code: 'INVALID_METADATA' };
      }
      metadata[key] = rawValue;
      continue;
    }
    if (typeof rawValue === 'string') {
      const text = rawValue.trim();
      if (
        text.length === 0 ||
        text.length > OPERATIONAL_ALERT_METADATA_VALUE_MAX_LENGTH ||
        !METADATA_STRING_PATTERN.test(text)
      ) {
        return { ok: false, code: 'INVALID_METADATA' };
      }
      metadata[key] = text;
      continue;
    }
    // Objects and arrays are where a raw provider payload would sneak in.
    return { ok: false, code: 'INVALID_METADATA' };
  }

  return { ok: true, value: { kind, severity, dedupeKey, metadata } };
}

function safeSegment(value: unknown, maxLength: number): string {
  const text = typeof value === 'string' ? value.trim() : '';
  const cleaned = text
    .replace(/[^A-Za-z0-9_.-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (cleaned.length === 0 ? 'unknown' : cleaned).slice(0, maxLength);
}

function safeCode(value: unknown, maxLength = 64): string {
  const text = typeof value === 'string' ? value.trim() : '';
  const cleaned = text
    .replace(/[^A-Za-z0-9_.:-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned.length === 0 ? 'UNKNOWN' : cleaned).slice(0, maxLength);
}

function safeAttempts(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.trunc(value)
    : 0;
}

function buildDedupeKey(prefix: string, ...parts: string[]): string {
  const segments = [safeSegment(prefix, 32), ...parts.map((part) => safeSegment(part, 80))];
  return segments.join(':').slice(0, OPERATIONAL_ALERT_DEDUPE_KEY_MAX_LENGTH);
}

/** The alert for a social job that reached `DEAD_LETTER`. */
export function socialJobDeadLetterAlert(job: {
  id: string;
  productId: string;
  channel: string;
  attempts: number;
}): ValidatedOperationalAlert {
  return {
    kind: 'SOCIAL_JOB_DEAD_LETTER',
    severity: OPERATIONAL_ALERT_DEFAULT_SEVERITY.SOCIAL_JOB_DEAD_LETTER,
    dedupeKey: buildDedupeKey('social-job', job.id),
    metadata: {
      jobId: safeSegment(job.id, OPERATIONAL_ALERT_METADATA_VALUE_MAX_LENGTH),
      productId: safeSegment(job.productId, OPERATIONAL_ALERT_METADATA_VALUE_MAX_LENGTH),
      channel: safeCode(job.channel),
      attempts: safeAttempts(job.attempts),
      failureCode: 'DEAD_LETTER',
    },
  };
}

/** The alert for a notification that failed terminally with `code`. */
export function notificationTerminalFailureAlert(
  item: {
    id: string;
    orderId: string;
    channel: string;
    attempts: number;
  },
  code: string,
): ValidatedOperationalAlert {
  const failureCode = safeCode(code);
  return {
    kind: 'NOTIFICATION_DELIVERY_FAILED',
    severity: OPERATIONAL_ALERT_DEFAULT_SEVERITY.NOTIFICATION_DELIVERY_FAILED,
    dedupeKey: buildDedupeKey('notification', item.id, failureCode),
    metadata: {
      notificationId: safeSegment(item.id, OPERATIONAL_ALERT_METADATA_VALUE_MAX_LENGTH),
      orderId: safeSegment(item.orderId, OPERATIONAL_ALERT_METADATA_VALUE_MAX_LENGTH),
      channel: safeCode(item.channel),
      attempts: safeAttempts(item.attempts),
      failureCode,
    },
  };
}

/**
 * The alert for a payment-verification failure or an illegal transition.
 *
 * The failure key prefers the order (so every failed attempt for one order and
 * one failure code updates the same open alert), and falls back to the provider
 * authority only when no order could be resolved (`UNKNOWN_AUTHORITY` and a
 * store read failure before lookup).
 */
export function paymentVerificationFailureAlert(input: {
  orderId?: string | null;
  authority?: string | null;
  failureCode: string;
  source: string;
  status?: string | null;
}): ValidatedOperationalAlert {
  const orderId = typeof input.orderId === 'string' ? input.orderId.trim() : '';
  const authority = typeof input.authority === 'string' ? input.authority.trim() : '';
  const failureCode = safeCode(input.failureCode);
  const source = safeCode(input.source);

  const dedupeKey =
    orderId.length > 0
      ? buildDedupeKey('payment', orderId, failureCode)
      : buildDedupeKey(
          'payment',
          'authority',
          authority.length > 0 ? authority : 'unknown',
          failureCode,
        );

  const metadata: Record<string, unknown> = {
    failureCode,
    source,
  };
  if (orderId.length > 0) {
    metadata.orderId = safeSegment(orderId, OPERATIONAL_ALERT_METADATA_VALUE_MAX_LENGTH);
  }
  const status = typeof input.status === 'string' ? input.status.trim() : '';
  if (status.length > 0) {
    metadata.status = safeCode(status);
  }

  return {
    kind: 'PAYMENT_VERIFICATION_FAILED',
    severity: OPERATIONAL_ALERT_DEFAULT_SEVERITY.PAYMENT_VERIFICATION_FAILED,
    dedupeKey,
    metadata,
  };
}
