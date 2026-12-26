/**
 * D-205 Phase 5 — wait, Phase 6 Step 1 — seller payout request rules, PURE.
 *
 * A payout request is the seller's ask to be paid an APPROVED settlement. It
 * moves through a closed lifecycle — REQUESTED → COMPLETED | REJECTED — where
 * a rejection allows a fresh request for the same settlement later, and a
 * completion is final (the settlement becomes PAID in the same transaction).
 * Money is never moved by this module: COMPLETED is a record only.
 *
 * The seller's payout destination is an Iranian IBAN (شبا): `IR` + 24 digits
 * (26 characters). Validation is fail-closed — the canonical value is stored
 * without separators and MUST also pass the ISO 13616 mod-97 check — and a
 * display helper masks every digit except the last four for everyone except
 * the admin completion view.
 */

export const SELLER_PAYOUT_REQUEST_STATUSES = ['REQUESTED', 'COMPLETED', 'REJECTED'] as const;
export type SellerPayoutRequestStatus = (typeof SELLER_PAYOUT_REQUEST_STATUSES)[number];

/** Persian status labels for payout requests (closed vocabulary). */
export const SELLER_PAYOUT_REQUEST_STATUS_LABELS: Record<SellerPayoutRequestStatus, string> = {
  REQUESTED: 'در انتظار بررسی',
  COMPLETED: 'تکمیل‌شده',
  REJECTED: 'ردشده',
};

/** The ONLY payout-request transitions; REJECTED/COMPLETED are terminal. */
export const SELLER_PAYOUT_REQUEST_TRANSITIONS: Record<
  SellerPayoutRequestStatus,
  readonly SellerPayoutRequestStatus[]
> = {
  REQUESTED: ['COMPLETED', 'REJECTED'],
  COMPLETED: [],
  REJECTED: [],
};

export function nextSellerPayoutRequestStatuses(
  status: SellerPayoutRequestStatus,
): readonly SellerPayoutRequestStatus[] {
  return SELLER_PAYOUT_REQUEST_TRANSITIONS[status] ?? [];
}

export function canTransitionSellerPayoutRequest(
  from: SellerPayoutRequestStatus,
  to: SellerPayoutRequestStatus,
): boolean {
  return nextSellerPayoutRequestStatuses(from).includes(to);
}

export function isSellerPayoutRequestStatus(value: unknown): value is SellerPayoutRequestStatus {
  return (
    typeof value === 'string' &&
    (SELLER_PAYOUT_REQUEST_STATUSES as readonly string[]).includes(value)
  );
}

/* -------------------------------------------------------------------- IBAN */

export const SELLER_PAYOUT_IBAN_LENGTH = 26;
export const SELLER_PAYOUT_NOTE_MAX = 500;

const IRAN_IBAN_RE = /^IR\d{24}$/;

function normalizeIbanDigits(value: string): string {
  return value
    .replace(/[\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

export type IranianIbanValidation =
  | { ok: true; value: string }
  | { ok: false; message: string };

/**
 * Validates and canonicalises an Iranian IBAN.
 *
 * Accepts Persian/Arabic digits, lowercase letters and spaces or hyphens as
 * separators, then stores the canonical `IR` + 24 digits. Refuses anything
 * else, including a well-shaped value whose mod-97 check digit is wrong.
 */
export function validateIranianIban(raw: unknown): IranianIbanValidation {
  if (typeof raw !== 'string') {
    return { ok: false, message: 'شمارهٔ شبا را وارد کنید.' };
  }
  const compact = normalizeIbanDigits(raw).trim().toUpperCase().replace(/[\s-]/g, '');
  if (compact === '') {
    return { ok: false, message: 'شمارهٔ شبا را وارد کنید.' };
  }
  if (!IRAN_IBAN_RE.test(compact)) {
    return { ok: false, message: 'شمارهٔ شبا باید با IR و ۲۴ رقم باشد.' };
  }
  // ISO 13616: move the first four characters to the end, map A=10..Z=35 and
  // compute mod 97; a valid IBAN has remainder 1.
  const rearranged = `${compact.slice(4)}${compact.slice(0, 4)}`;
  const numeric = rearranged.replace(/[A-Z]/g, (letter) =>
    String(letter.charCodeAt(0) - 55),
  );
  let remainder = 0;
  for (const digit of numeric) {
    remainder = (remainder * 10 + Number(digit)) % 97;
  }
  if (remainder !== 1) {
    return { ok: false, message: 'شمارهٔ شبا معتبر نیست؛ رقم‌های آن را بررسی کنید.' };
  }
  return { ok: true, value: compact };
}

/**
 * Display mask: keeps the `IR` prefix and the LAST FOUR digits only, replacing
 * every other digit with a bullet. The full IBAN is shown only in the admin
 * completion action view.
 */
export function maskIranianIban(iban: string): string {
  const compact = normalizeIbanDigits(iban).trim().toUpperCase().replace(/[\s-]/g, '');
  if (compact.length <= 4) {
    return '•'.repeat(compact.length);
  }
  const prefix = compact.startsWith('IR') ? 'IR' : '';
  const hidden = compact.slice(prefix.length, -4).replace(/./g, '•');
  return `${prefix}${hidden}${compact.slice(-4)}`;
}

/* -------------------------------------------------------------------- note */

export type SellerPayoutNoteValidation =
  | { ok: true; value: string | null }
  | { ok: false; message: string };

/** Optional seller note: trimmed, empty becomes NULL, bounded to 500 chars. */
export function validateSellerPayoutNote(raw: unknown): SellerPayoutNoteValidation {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, message: 'توضیح درخواست معتبر نیست.' };
  }
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { ok: true, value: null };
  }
  if (trimmed.length > SELLER_PAYOUT_NOTE_MAX) {
    return {
      ok: false,
      message: `توضیح درخواست بیش از ${SELLER_PAYOUT_NOTE_MAX} نویسه است.`,
    };
  }
  return { ok: true, value: trimmed };
}

/* ---------------------------------------------------------------- helpers */

/**
 * Picks the newest request per settlement (also links a request to its card).
 * Requests for other settlements are returned as well in the map; callers only
 * look up settlements they are already allowed to show.
 */
export function latestPayoutRequestBySettlement<
  T extends { settlementId: string; createdAt: Date },
>(requests: readonly T[]): Map<string, T> {
  const latest = new Map<string, T>();
  for (const request of requests) {
    const current = latest.get(request.settlementId);
    if (current === undefined || request.createdAt.getTime() > current.createdAt.getTime()) {
      latest.set(request.settlementId, request);
    }
  }
  return latest;
}
