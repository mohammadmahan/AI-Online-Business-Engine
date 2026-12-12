'use client';

/**
 * B7 local mock publishing (D-195) — the approval surface.
 *
 * It shows the EXACT strings the preview produced, the selected media and the
 * snapshot hash, and it publishes only after an explicit checkbox. Every step
 * is a server action; the text is never sent by this component, only the
 * product id, the image ids and an aspect ratio.
 *
 * The channel wording is honest: nothing leaves this machine, and a "sent"
 * state is a MOCK delivery.
 */

import { useCallback, useEffect, useState } from 'react';

import {
  publishSocialPostAction,
  socialPublicationStatusAction,
  stageSocialPublicationAction,
} from '@/server/actions/social-publish';
// Type-only: `@/server/social-publish` starts a child process, so it must never
// enter the client bundle. The ratio list is the D-069 closed set, repeated here.
import type {
  SocialAspectRatio,
  SocialDispatch,
  SocialStaged,
  SocialStatusReport,
} from '@/server/social-publish';

const SOCIAL_ASPECT_RATIOS = ['1:1', '4:5', '16:9'] as const;

export interface PublishImage {
  id: string;
  publicUrl: string;
  isPrimary: boolean;
}

type StepState = { kind: 'idle' } | { kind: 'busy' } | { kind: 'error'; message: string };

const CHANNEL_LABELS: Record<'instagram' | 'telegram', string> = {
  instagram: 'اینستاگرام',
  telegram: 'تلگرام',
};

/**
 * Channel wording for durable publisher states (D-195 recovery).
 * `UNKNOWN` is deliberately not shown as a success or as a plain wait: the
 * send may have happened and no durable receipt exists, so it is never retried.
 */
const CHANNEL_STATES: Record<string, { label: string; tone: string; note?: string }> = {
  PUBLISHED: { label: 'منتشر شد (آزمایشی)', tone: 'text-success' },
  UNKNOWN: {
    label: 'نامشخص',
    tone: 'text-danger',
    note: 'نتیجهٔ این کانال روشن نیست و تا روشن‌شدن وضعیت دوباره ارسال نمی‌شود.',
  },
  NOT_STARTED: { label: 'شروع نشده', tone: 'text-ink' },
  PENDING: { label: 'در انتظار', tone: 'text-ink' },
  FAILED: { label: 'ناموفق', tone: 'text-danger' },
  NOT_DISPATCHED: { label: 'ارسال نشده', tone: 'text-ink-muted' },
};

function channelState(status: string) {
  return CHANNEL_STATES[status] ?? { label: status, tone: 'text-ink-muted' };
}

export function SocialPublishPanel({
  productId,
  images,
}: {
  productId: string;
  images: PublishImage[];
}) {
  const [selected, setSelected] = useState<string[]>(() => {
    const preferred = images.find((image) => image.isPrimary) ?? images[0];
    return preferred === undefined ? [] : [preferred.id];
  });
  const [aspectRatio, setAspectRatio] = useState<SocialAspectRatio>('4:5');
  const [stage, setStage] = useState<StepState>({ kind: 'idle' });
  const [staged, setStaged] = useState<SocialStaged | null>(null);
  const [approved, setApproved] = useState(false);
  const [publish, setPublish] = useState<StepState>({ kind: 'idle' });
  const [dispatch, setDispatch] = useState<SocialDispatch | null>(null);
  const [report, setReport] = useState<SocialStatusReport | null>(null);

  const refreshStatus = useCallback(async () => {
    const result = await socialPublicationStatusAction({ productId });
    if (result.ok) {
      setReport(result.data);
    }
  }, [productId]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  function toggle(id: string) {
    setStaged(null);
    setDispatch(null);
    setApproved(false);
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : current.length >= 10
          ? current
          : [...current, id],
    );
  }

  async function runStage() {
    setStage({ kind: 'busy' });
    setStaged(null);
    setDispatch(null);
    setApproved(false);
    try {
      const result = await stageSocialPublicationAction({
        productId,
        imageIds: selected,
        aspectRatio,
      });
      if (result.ok) {
        setStaged(result.data);
        setStage({ kind: 'idle' });
        return;
      }
      setStage({ kind: 'error', message: result.message });
    } catch {
      setStage({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    }
  }

  async function runPublish() {
    setPublish({ kind: 'busy' });
    setDispatch(null);
    try {
      const result = await publishSocialPostAction({
        productId,
        imageIds: selected,
        aspectRatio,
      });
      if (result.ok) {
        setDispatch(result.data);
        setPublish({ kind: 'idle' });
        setApproved(false);
        await refreshStatus();
        return;
      }
      setPublish({ kind: 'error', message: result.message });
    } catch {
      setPublish({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    }
  }

  return (
    <section
      className="grid gap-3 rounded-[--radius-cp] border border-edge bg-surface p-4"
      data-testid="social-publish"
      data-state={dispatch !== null ? 'done' : staged !== null ? 'staged' : 'idle'}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-cp-label font-semibold text-ink">انتشار شبکه‌های اجتماعی (آزمایشی محلی)</h2>
        <span className="text-cp-caption text-ink-muted">
          فقط حالت آزمایشی؛ هیچ پیامی به اینستاگرام یا تلگرام نمی‌رود.
        </span>
      </div>

      {images.length === 0 ? (
        <p className="text-cp-body text-ink-muted">این محصول تصویری ندارد؛ انتشار ممکن نیست.</p>
      ) : (
        <div className="grid gap-2">
          <span className="text-cp-label text-ink">تصاویر انتخاب‌شده</span>
          <ul className="flex flex-wrap gap-2">
            {images.map((image) => (
              <li key={image.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded-[--radius-cp] border border-edge p-2 text-cp-caption">
                  <input
                    type="checkbox"
                    checked={selected.includes(image.id)}
                    onChange={() => toggle(image.id)}
                    data-select-image={image.id}
                    aria-label={`انتخاب تصویر ${image.id}`}
                  />
                  <img src={image.publicUrl} alt="" className="h-12 w-12 rounded object-cover" />
                  {image.isPrimary ? <span className="text-ink-muted">اصلی</span> : null}
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-cp-caption text-ink">
          نسبت تصویر اینستاگرام
          <select
            className="cp-code rounded-[--radius-cp] border border-edge bg-surface p-2"
            value={aspectRatio}
            onChange={(event) => {
              setAspectRatio(event.target.value as SocialAspectRatio);
              setStaged(null);
              setDispatch(null);
              setApproved(false);
            }}
            data-aspect-ratio
          >
            {SOCIAL_ASPECT_RATIOS.map((ratio) => (
              <option key={ratio} value={ratio}>
                {ratio}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="rounded-[--radius-cp] bg-ink px-3 py-2 text-cp-label font-semibold text-surface disabled:opacity-50"
          onClick={() => void runStage()}
          disabled={stage.kind === 'busy' || selected.length === 0}
          data-stage-button
        >
          {stage.kind === 'busy' ? 'در حال آماده‌سازی…' : 'آماده‌سازی تأیید'}
        </button>
      </div>

      {stage.kind === 'error' ? (
        <p className="text-cp-caption text-danger" role="status" data-stage-error>
          {stage.message}
        </p>
      ) : null}

      {staged !== null ? (
        <div className="grid gap-3" data-snapshot={staged.bundle_key}>
          <p className="cp-code text-cp-caption text-ink-muted">
            شناسهٔ تصویر وضعیت: <span data-snapshot-hash>{staged.hash_prefix}</span>
          </p>
          {(['instagram', 'telegram'] as const).map((channel) => {
            const snapshot = staged.snapshot[channel];
            return (
              <div
                key={channel}
                className="grid gap-1 rounded-[--radius-cp] border border-edge bg-surface-muted p-3"
              >
                <span className="text-cp-label font-semibold text-ink">
                  متن دقیق {CHANNEL_LABELS[channel]}
                </span>
                <p
                  className="whitespace-pre-wrap text-cp-body text-ink"
                  data-snapshot-text={channel}
                >
                  {snapshot.text}
                </p>
                <span className="text-cp-caption text-ink-muted" data-snapshot-meta={channel}>
                  {snapshot.chars} نویسه · زمان: {snapshot.scheduled_slot}
                </span>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-cp-body text-ink">
              <input
                type="checkbox"
                checked={approved}
                onChange={(event) => setApproved(event.target.checked)}
                data-approve-checkbox
              />
              این دو متن دقیقاً همان چیزی است که منتشر می‌شود.
            </label>
            <button
              type="button"
              className="rounded-[--radius-cp] bg-ink px-3 py-2 text-cp-label font-semibold text-surface disabled:opacity-50"
              onClick={() => void runPublish()}
              disabled={!approved || publish.kind === 'busy'}
              data-publish-button
            >
              {publish.kind === 'busy' ? 'در حال ارسال آزمایشی…' : 'تأیید و ارسال آزمایشی'}
            </button>
          </div>
        </div>
      ) : null}

      {publish.kind === 'error' ? (
        <p className="text-cp-caption text-danger" role="status" data-publish-error>
          {publish.message}
        </p>
      ) : null}

      {dispatch !== null ? (
        <div className="grid gap-1" data-publish-status="done">
          <span className="text-cp-label font-semibold text-ink">
            نتیجهٔ ارسال آزمایشی {dispatch.already_dispatched ? '(تکراری؛ همان ارسال)' : ''}
          </span>
          {(['instagram', 'telegram'] as const).map((channel) => {
            const entry = dispatch.channels[channel];
            const state = channelState(entry.status);
            return (
              <div key={channel} className="grid gap-1" data-channel-status={channel}>
                <p
                  className={`text-cp-body ${state.tone}`}
                  data-channel-outcome={entry.status}
                >
                  {CHANNEL_LABELS[channel]}: {state.label}
                  {entry.receipt !== null && entry.receipt !== undefined
                    ? ` · ${String(entry.receipt)}`
                    : ''}
                  {' · کوشش: '}
                  {entry.attempts}
                </p>
                {state.note !== undefined ? (
                  <p className="text-cp-caption text-ink-muted">{state.note}</p>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {report !== null && report.publications.length > 0 ? (
        <div className="grid gap-1 border-t border-edge pt-2">
          <span className="text-cp-label font-semibold text-ink">تاریخچهٔ انتشار این محصول</span>
          {report.publications
            .slice()
            .reverse()
            .map((publication) => (
              <p
                key={publication.bundle_id}
                className="text-cp-caption text-ink-muted"
                data-publication={publication.bundle_key}
              >
                                  {publication.bundle_key.slice(0, 12)} · {publication.state} ·{' '}
                {(['instagram', 'telegram'] as const)
                  .map(
                    (channel) =>
                      `${CHANNEL_LABELS[channel]}: ${channelState(publication.channels[channel].status).label}`,
                  )
                  .join(' · ')}
              </p>
            ))}
        </div>
      ) : null}
    </section>
  );
}
