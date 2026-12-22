/**
 * D-197 Phase 3 — a dispatch failure as the merchant reads it.
 *
 * The queue stores a short diagnostic written by the worker or the bridge
 * (`dispatch refused: SLOT_PASSED`, `SNAPSHOT_DRIFT: …`, `MEDIA_NOT_CONFIGURED:
 * …`). Those strings are useful to an operator and useless to a merchant, so the
 * UI renders a Persian sentence and keeps the code as subordinate text.
 *
 * The mapping is deliberately a CLOSED table of the codes the publishing path can
 * actually produce. An unknown string is shown as-is under a generic sentence:
 * inventing a translation for an error nobody has seen would hide the real one.
 *
 * Pure and client-safe: no server import, no I/O.
 */

export type JobFailureCode =
  | 'SLOT_PASSED'
  | 'SNAPSHOT_DRIFT'
  | 'STALE_APPROVAL'
  | 'NOT_STAGED'
  | 'NO_APPROVED_PUBLICATION'
  | 'NO_APPROVED_MEDIA'
  | 'MISSING_BUNDLE'
  | 'BUNDLE_MISMATCH'
  | 'CURRENT_INPUTS_UNAVAILABLE'
  | 'MEDIA_NOT_CONFIGURED'
  | 'MEDIA_MISSING'
  | 'INVALID_MEDIA'
  | 'INVALID_CHANNEL_PAYLOAD'
  | 'TELEGRAM_NOT_CONFIGURED'
  | 'INSTAGRAM_NOT_CONFIGURED'
  | 'NOT_CONFIGURED'
  | 'LIVE_NOT_ALLOWED'
  | 'SOCIAL_DISPATCH_NOT_CONFIGURED'
  | 'DB_NOT_CONFIGURED'
  | 'TIMEOUT'
  | 'UNAVAILABLE'
  | 'TOO_LARGE'
  | 'OUT_OF_STOCK'
  | 'CHANNEL_WITHOUT_DISPATCHER';

/** The merchant-facing sentence per code. No code, no English. */
const FAILURE_MESSAGES: Record<JobFailureCode, string> = {
  SLOT_PASSED:
    'زمان تأییدشدهٔ این انتشار گذشته است (بیش از ۱۵ دقیقه پیش)؛ نسخه را برای زمان تازه آماده و تأیید کنید.',
  SNAPSHOT_DRIFT:
    'محصول یا تصویر آن پس از تأیید تغییر کرده است؛ نسخه را دوباره آماده و تأیید کنید.',
  STALE_APPROVAL:
    'تأیید این نسخه دیگر معتبر نیست؛ نسخه را دوباره آماده و تأیید کنید.',
  NOT_STAGED: 'این نسخه هنوز آماده نشده است؛ ابتدا «آماده‌سازی نسخه» را بزنید.',
  NO_APPROVED_PUBLICATION:
    'نسخهٔ تأییدشدهٔ این انتشار در دفتر انتشار پیدا نشد؛ دوباره آماده و تأیید کنید.',
  NO_APPROVED_MEDIA: 'تصویر تأییدشدهٔ این انتشار پیدا نشد؛ دوباره تأیید کنید.',
  MISSING_BUNDLE:
    'این زمان‌بندی به هیچ نسخهٔ تأییدشده‌ای وصل نیست؛ آن را لغو و نسخه را دوباره زمان‌بندی کنید.',
  BUNDLE_MISMATCH:
    'نسخه‌ای که ارسال شد با نسخهٔ زمان‌بندی‌شده یکی نیست؛ انتشار متوقف شد و چیزی ارسال نشد.',
  CURRENT_INPUTS_UNAVAILABLE:
    'اطلاعات فعلی محصول برای بررسی تغییرات در دسترس نبود؛ انتشار متوقف شد.',
  MEDIA_NOT_CONFIGURED:
    'پوشهٔ رسانهٔ محلی روی سرور تنظیم نشده است؛ تا تنظیم آن انتشار ممکن نیست.',
  MEDIA_MISSING: 'فایل تصویر انتخاب‌شده در دسترس نیست؛ تصویر را دوباره انتخاب کنید.',
  INVALID_MEDIA: 'تصویر انتخاب‌شده برای انتشار معتبر نیست (هش یا اندازهٔ فایل).',
  INVALID_CHANNEL_PAYLOAD: 'متن تأییدشده با قرارداد کانال هم‌خوان نیست.',
  TELEGRAM_NOT_CONFIGURED:
    'ارسال واقعی تلگرام فعال است اما توکن آن تنظیم نشده؛ انتشار متوقف شد.',
  INSTAGRAM_NOT_CONFIGURED:
    'ارسال واقعی اینستاگرام فعال است اما شناسه یا توکن آن تنظیم نشده؛ انتشار متوقف شد.',
  NOT_CONFIGURED: 'شناسهٔ کانال تلگرام تنظیم نشده است؛ انتشار متوقف شد.',
  LIVE_NOT_ALLOWED: 'این مسیر فقط برای اجرای آزمایشی محلی است؛ انتشار متوقف شد.',
  SOCIAL_DISPATCH_NOT_CONFIGURED:
    'توکن اجرای صف تنظیم نشده است؛ هیچ زمان‌بندی‌ای پردازش نمی‌شود.',
  DB_NOT_CONFIGURED: 'اتصال به پایگاه داده تنظیم نشده است؛ صف پردازش نمی‌شود.',
  TIMEOUT: 'پل محلی انتشار در زمان مجاز پاسخ نداد؛ انتشار متوقف شد.',
  UNAVAILABLE: 'اجرای پل محلی انتشار ممکن نشد؛ انتشار متوقف شد.',
  TOO_LARGE: 'پاسخ پل انتشار از سقف مجاز بزرگ‌تر بود؛ انتشار متوقف شد.',
  OUT_OF_STOCK: 'این محصول موجود نیست؛ انتشار رد شد.',
  CHANNEL_WITHOUT_DISPATCHER: 'برای کانال این زمان‌بندی مسیر ارسالی تعریف نشده است.',
};

/**
 * Codes longest-first, so `SOCIAL_DISPATCH_NOT_CONFIGURED` is not swallowed by the
 * `NOT_CONFIGURED` it contains. The match is also token-bounded below.
 */
const KNOWN_CODES = (Object.keys(FAILURE_MESSAGES) as JobFailureCode[]).sort(
  (left, right) => right.length - left.length,
);

/** `CODE` as a whole token: not part of a longer identifier. */
function codePattern(code: string, flags = ''): RegExp {
  return new RegExp(`(?<![A-Za-z_])${code}(?![A-Za-z_])`, flags);
}

export interface JobFailureView {
  /** The Persian sentence to show as the message. */
  message: string;
  /** The technical code, when one was recognised. Shown as subordinate text. */
  code: JobFailureCode | null;
  /** The raw stored diagnostic, when it carries more than the code. */
  detail: string | null;
}

/**
 * Translate one stored diagnostic.
 *
 * The stored text has three shapes in practice: a bare code (`SNAPSHOT_DRIFT`),
 * a prefixed code (`dispatch refused: SLOT_PASSED`), and a code with a message
 * (`MEDIA_NOT_CONFIGURED: پوشهٔ …`). The code is matched anywhere in the string so
 * all three resolve, and the remainder is kept as `detail` for the operator.
 */
export function describeJobFailure(raw: string | null | undefined): JobFailureView | null {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (text === '') {
    return null;
  }
  const upper = text.toUpperCase();
  const code = KNOWN_CODES.find((entry) => codePattern(entry).test(upper)) ?? null;
  if (code === null) {
    return {
      message: 'انتشار انجام نشد؛ جزئیات فنی در گزارش کارها ثبت شده است.',
      code: null,
      detail: text,
    };
  }
  // Everything that is not the code itself is secondary: the rest of a
  // `CODE: message` pair, or the prefix of a `x refused: CODE` line.
  const rest = text
    .replace(codePattern(code, 'i'), '')
    .replace(/^[\s:—-]+|[\s:—-]+$/g, '')
    .replace(/^(dispatch|status|ledger)\s+refused:?$/i, '')
    .trim();
  return {
    message: FAILURE_MESSAGES[code],
    code,
    detail: rest === '' || rest === code ? null : rest,
  };
}

/**
 * A one-line summary for a queue row: the Persian sentence, or `null` when the
 * row carries no diagnostic at all.
 */
export function jobFailureMessage(raw: string | null | undefined): string | null {
  return describeJobFailure(raw)?.message ?? null;
}
