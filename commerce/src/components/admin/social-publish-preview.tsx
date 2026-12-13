/**
 * D-196 — presentation pieces for the Admin social publish panel.
 *
 * Kept free of server actions and browser state so they render in a unit test.
 * The panel cannot know from the browser whether live sending is enabled, so
 * every notice stays neutral: publishing MAY send a real message.
 */

export const SOCIAL_PUBLISH_NOTICES = {
  header:
    'انتشار ممکن است پیام واقعی به اینستاگرام یا تلگرام بفرستد؛ پیش از تأیید متن و دکمه را بررسی کنید.',
  publish: 'تأیید و انتشار',
  publishing: 'در حال انتشار…',
  result: 'نتیجهٔ انتشار',
  buttonNote: 'این دکمه زیر پیام تلگرام می‌آید و بخشی از متن نیست.',
  noButton: 'دکمهٔ خرید برای این انتشار تنظیم نشده است.',
} as const;

export interface SocialPreviewButton {
  text: string;
  url: string;
}

export interface SocialPreviewSnapshot {
  text: string;
  chars: number;
  scheduled_slot: string;
  inline_keyboard?: Array<Array<SocialPreviewButton>>;
}

/** Every staged button, row by row (the contract stores rows of buttons). */
export function snapshotButtons(
  snapshot: SocialPreviewSnapshot,
): SocialPreviewButton[] {
  return (snapshot.inline_keyboard ?? []).flat();
}

export function SocialChannelPreview({
  channel,
  label,
  snapshot,
}: {
  channel: 'instagram' | 'telegram';
  label: string;
  snapshot: SocialPreviewSnapshot;
}) {
  const buttons = snapshotButtons(snapshot);
  return (
    <div className="grid gap-1 rounded-[--radius-cp] border border-edge bg-surface-muted p-3">
      <span className="text-cp-label font-semibold text-ink">متن دقیق {label}</span>
      <p
        className="whitespace-pre-wrap text-cp-body text-ink"
        data-snapshot-text={channel}
      >
        {snapshot.text}
      </p>
      <span className="text-cp-caption text-ink-muted" data-snapshot-meta={channel}>
        {snapshot.chars} نویسه · زمان: {snapshot.scheduled_slot}
      </span>
      {channel === 'telegram' ? (
        buttons.length > 0 ? (
          <div className="grid gap-1 border-t border-edge pt-2" data-snapshot-button>
            <span className="text-cp-caption text-ink-muted">
              {SOCIAL_PUBLISH_NOTICES.buttonNote}
            </span>
            {buttons.map((button, index) => (
              <div key={`${button.url}-${index}`} className="grid gap-1">
                <span
                  className="text-cp-label text-ink"
                  data-snapshot-button-text
                >
                  {button.text}
                </span>
                <code
                  className="cp-code break-all text-cp-caption text-ink-muted"
                  data-snapshot-button-url
                >
                  {button.url}
                </code>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-cp-caption text-ink-muted" data-snapshot-no-button>
            {SOCIAL_PUBLISH_NOTICES.noButton}
          </p>
        )
      ) : null}
    </div>
  );
}
