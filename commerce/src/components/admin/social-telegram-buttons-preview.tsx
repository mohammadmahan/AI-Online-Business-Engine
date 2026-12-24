/**
 * D-203 — admin preview of the Telegram post's inline buttons.
 *
 * The draft page computes this on the server from PUBLIC_SITE_URL and
 * TELEGRAM_ADMIN_USERNAME, so the merchant sees the exact labels and URLs
 * before staging (and sees why a button is absent). Buttons are part of the
 * staged bundle, so changing either variable after staging requires a new
 * stage + approval; the note states that instead of letting a stale approval
 * silently keep the old keyboard.
 */

import { Badge } from '@/components/ui/primitives';
import type {
  SocialTelegramButtonsConfig,
  TelegramInlineKeyboard,
} from '@/lib/social-publish-buttons';

export interface TelegramButtonsPreviewData {
  config: SocialTelegramButtonsConfig;
  productUrl: string | null;
  adminUrl: string | null;
  keyboard: TelegramInlineKeyboard;
}

/** The same shape `deliveryModeSummary()` returns (no server import here). */
export interface TelegramDeliveryMode {
  live: boolean;
  telegramLive: boolean;
  instagramLive: boolean;
}

export function TelegramButtonsConfigWarnings({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) {
    return null;
  }
  return (
    <ul
      className="mb-cp-md grid gap-cp-xs rounded-cp-sm border border-warning-ink/30 bg-warning-soft p-cp-sm text-warning-ink"
      data-telegram-buttons-warning
    >
      {warnings.map((warning) => (
        <li key={warning} className="text-cp-caption text-ink">
          {warning}
        </li>
      ))}
    </ul>
  );
}

export function TelegramButtonsPreview({
  preview,
  delivery,
}: {
  preview: TelegramButtonsPreviewData;
  delivery?: TelegramDeliveryMode;
}) {
  const telegramLive = delivery?.telegramLive ?? false;
  return (
    <section
      className="grid gap-2 rounded-cp-sm bg-surface-muted/70 p-3"
      data-telegram-buttons-preview
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-cp-caption font-semibold text-ink">
          دکمه‌های زیر پست تلگرام (reply_markup)
        </span>
        <span data-telegram-buttons-delivery={telegramLive ? 'live' : 'mock'}>
          <Badge tone={telegramLive ? 'warning' : 'neutral'}>
            {telegramLive ? 'ارسال واقعی تلگرام' : 'ارسال آزمایشی تلگرام'}
          </Badge>
        </span>
      </div>

      <p className="text-cp-caption text-ink-muted">
        {telegramLive
          ? 'این دکمه‌ها به‌صورت reply_markup همراه همان پیام واقعی تلگرام فرستاده می‌شوند.'
          : 'ارسال آزمایشی است: دکمه‌ها فقط در پیام آزمایشی ثبت می‌شوند و به تلگرام فرستاده نمی‌شوند.'}
      </p>

      {preview.keyboard.length === 0 ? (
        <p className="text-cp-caption text-ink" data-telegram-buttons-empty>
          هیچ دکمه‌ای ساخته نمی‌شود؛ پست بدون دکمه منتشر می‌شود (نشانی سایت یا نام
          کاربری مدیر تلگرام تنظیم نشده یا معتبر نیست).
        </p>
      ) : (
        <ul className="grid gap-1" data-telegram-buttons-list>
          {preview.keyboard.flatMap((row, rowIndex) =>
            row.map((button, buttonIndex) => {
              const kind =
                preview.adminUrl !== null && button.url === preview.adminUrl
                  ? 'telegram-order'
                  : 'website';
              return (
                <li
                  key={`${rowIndex}-${buttonIndex}`}
                  className="grid gap-1 rounded-cp-sm bg-surface p-2"
                  data-telegram-button={kind}
                >
                  <span className="text-cp-caption font-semibold text-ink">
                    {button.text}
                  </span>
                  <code
                    dir="ltr"
                    className="break-all text-cp-caption text-ink-muted cp-code"
                    data-telegram-button-url
                  >
                    {button.url}
                  </code>
                </li>
              );
            }),
          )}
        </ul>
      )}

      <TelegramButtonsConfigWarnings warnings={preview.config.warnings} />

      <p className="text-cp-caption text-ink-muted" data-telegram-buttons-restage>
        دکمه‌ها بخشی از نسخهٔ آماده‌شده‌اند؛ اگر PUBLIC_SITE_URL یا
        TELEGRAM_ADMIN_USERNAME را تغییر دهید، باید نسخه را دوباره «آماده‌سازی» و
        «تأیید» کنید و سپس زمان‌بندی کنید.
      </p>
    </section>
  );
}
