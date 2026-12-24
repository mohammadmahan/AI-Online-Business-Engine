/**
 * D-197 Phase 3 — the persistent delivery banner.
 *
 * A merchant must never have to guess whether «ثبت» meant a real post or a local
 * rehearsal. The banner states the mode that is in force for NEW sends, computed
 * on the server from the same gates the bridge reads, and says nothing about
 * past rows (those carry their own recorded mode).
 *
 * It never prints a credential, a token or a chat id — only the mode.
 */

import { liveInstagramEnv, liveTelegramEnv } from '@/server/social-publish';

export interface DeliveryModeSummary {
  /** True when at least one channel would reach a real provider. */
  live: boolean;
  telegramLive: boolean;
  instagramLive: boolean;
}

/**
 * The mode in force right now.
 *
 * `live` requires BOTH the flag and the credential for that channel, exactly as
 * `liveTelegramEnv`/`liveInstagramEnv` decide it for the child process, so this
 * banner cannot claim "real" for a configuration that would fall back to a mock.
 */
export function deliveryModeSummary(
  env: Record<string, string | undefined> = process.env,
): DeliveryModeSummary {
  const telegramLive = Object.keys(liveTelegramEnv(env)).length > 0;
  const instagramLive = Object.keys(liveInstagramEnv(env)).length > 0;
  return { live: telegramLive || instagramLive, telegramLive, instagramLive };
}

/** The one line a merchant reads above the workspace. */
export function deliveryBannerText(summary: DeliveryModeSummary): string {
  const channels: string[] = [];
  if (summary.telegramLive) {
    channels.push('تلگرام');
  }
  if (summary.instagramLive) {
    channels.push('اینستاگرام');
  }
  if (channels.length === 0) {
    return 'هیچ پیامی به تلگرام یا اینستاگرام فرستاده نمی‌شود؛ نتیجه فقط در همین پنل ثبت می‌شود.';
  }
  return `انتشار زمان‌بندی‌شده به کانال واقعی فرستاده می‌شود (${channels.join(' و ')}).`;
}

export function DeliveryBanner({
  summary,
  scope = 'workspace',
}: {
  summary: DeliveryModeSummary;
  /** `workspace` (both pages) — one wording, one place. */
  scope?: 'workspace';
}) {
  const live = summary.live;
  return (
    <p
      className={
        live
          ? 'mb-4 flex flex-wrap items-center gap-2.5 rounded-cp border border-warning-ink/30 bg-warning-soft px-4 py-3 text-cp-label leading-relaxed text-warning-ink'
          : 'mb-4 flex flex-wrap items-center gap-2.5 rounded-cp border border-edge bg-surface-muted/70 px-4 py-3 text-cp-label leading-relaxed text-ink'
      }
      role="status"
      data-delivery-banner={live ? 'live' : 'mock'}
      data-delivery-scope={scope}
    >
      <span
        className={
          live
            ? 'rounded-full border border-warning-ink/30 bg-surface px-2.5 py-1 text-cp-caption font-semibold leading-none text-warning-ink'
            : 'rounded-full border border-edge-strong/50 bg-surface px-2.5 py-1 text-cp-caption font-semibold leading-none text-ink-muted'
        }
      >
        {live ? 'ارسال واقعی' : 'ارسال آزمایشی'}
      </span>
      <span className="min-w-0 flex-1">{deliveryBannerText(summary)}</span>
    </p>
  );
}
