'use client';

/**
 * B7 social publishing (D-195/D-196) — the approval surface.
 *
 * It shows the EXACT strings the preview produced, the selected media, the
 * snapshot hash and the Telegram buy button, and it publishes only after an
 * explicit checkbox. Every step is a server action; the text is never sent by
 * this component, only the product id, the image ids and an aspect ratio.
 *
 * The browser cannot know whether live sending is enabled, so the wording is
 * neutral: a publish MAY reach Instagram or Telegram.
 */

import { useCallback, useEffect, useState } from 'react';

import { formatCountFa } from '@/lib/format';
import {
  publishSocialPostAction,
  socialCaptionVariantsAction,
  socialPublicationStatusAction,
  stageSocialPublicationAction,
  type SocialCaptionVariantView,
} from '@/server/actions/social-publish';
import {
  cancelSocialPublishJobAction,
  dismissSocialPublishJobAction,
  listSocialPublicationJobsAction,
  retrySocialPublishJobAction,
  scheduleSocialPublicationAction,
} from '@/server/actions/social-schedule';
import {
  EMPTY_SCHEDULE_FIELDS,
  SocialScheduleFields,
  formatTehranInstant,
  schedulePreview,
  validateScheduleForm,
  type ScheduleFieldValues,
} from '@/components/admin/social-publish-schedule';
import {
  SocialPublishQueue,
  type SocialQueueJob,
} from '@/components/admin/social-publish-queue';
// Type-only: `@/server/social-publish` starts a child process, so it must never
// enter the client bundle. The ratio list is the D-069 closed set, repeated here.
import type {
  SocialAspectRatio,
  SocialDispatch,
  SocialStaged,
  SocialStatusReport,
} from '@/server/social-publish';
import {
  SOCIAL_PUBLISH_NOTICES,
  SocialChannelPreview,
} from '@/components/admin/social-publish-preview';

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
  PUBLISHED: { label: 'منتشر شد', tone: 'text-success' },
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
  const [scheduleFields, setScheduleFields] =
    useState<ScheduleFieldValues>(EMPTY_SCHEDULE_FIELDS);
  const [schedule, setSchedule] = useState<StepState>({ kind: 'idle' });
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [jobs, setJobs] = useState<SocialQueueJob[]>([]);
  const [queueBusyId, setQueueBusyId] = useState<string | null>(null);
  const [variants, setVariants] = useState<SocialCaptionVariantView[]>([]);

  const refreshStatus = useCallback(async () => {
    const result = await socialPublicationStatusAction({ productId });
    if (result.ok) {
      setReport(result.data);
    }
  }, [productId]);

  const refreshJobs = useCallback(async () => {
    const result = await listSocialPublicationJobsAction(productId);
    if (result.ok) {
      setJobs(result.data);
    }
  }, [productId]);

  const refreshVariants = useCallback(async () => {
    const result = await socialCaptionVariantsAction({ productId });
    if (result.ok) {
      setVariants(result.data);
    }
  }, [productId]);

  useEffect(() => {
    // Deferred by one task: the first read is data loading, not a derivation of
    // render state, so both updates land in a callback rather than in the
    // effect body (react-hooks/set-state-in-effect).
    const timer = setTimeout(() => {
      void refreshStatus();
      void refreshJobs();
      void refreshVariants();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshStatus, refreshJobs, refreshVariants]);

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

  async function runSchedule() {
    const validated = validateScheduleForm(scheduleFields);
    if (!validated.ok) {
      setSchedule({ kind: 'error', message: validated.message });
      setScheduledFor(null);
      return;
    }
    setSchedule({ kind: 'busy' });
    setScheduledFor(null);
    try {
      const result = await scheduleSocialPublicationAction(
        productId,
        validated.body,
      );
      if (!result.ok) {
        setSchedule({ kind: 'error', message: result.message });
        return;
      }
      setSchedule({ kind: 'idle' });
      setScheduledFor(result.data.scheduledAt);
      await refreshJobs();
    } catch {
      setSchedule({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    }
  }

  async function cancelJob(jobId: string) {
    setQueueBusyId(jobId);
    try {
      const result = await cancelSocialPublishJobAction(jobId);
      if (!result.ok) {
        setSchedule({ kind: 'error', message: result.message });
      }
      await refreshJobs();
    } catch {
      setSchedule({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    } finally {
      setQueueBusyId(null);
    }
  }

  async function retryJob(jobId: string) {
    setQueueBusyId(jobId);
    try {
      const result = await retrySocialPublishJobAction(jobId);
      if (!result.ok) {
        setSchedule({ kind: 'error', message: result.message });
      }
      await refreshJobs();
    } catch {
      setSchedule({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    } finally {
      setQueueBusyId(null);
    }
  }

  async function dismissJob(jobId: string) {
    setQueueBusyId(jobId);
    try {
      const result = await dismissSocialPublishJobAction(jobId);
      if (!result.ok) {
        setSchedule({ kind: 'error', message: result.message });
      }
      await refreshJobs();
    } catch {
      setSchedule({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    } finally {
      setQueueBusyId(null);
    }
  }

  const preview = schedulePreview(scheduleFields);
  const completedJobs = jobs.filter((job) => job.status === 'COMPLETED').length;

  return (
    <section
      className="grid gap-3 rounded-cp border border-edge bg-surface p-4"
      data-testid="social-publish"
      data-state={dispatch !== null ? 'done' : staged !== null ? 'staged' : 'idle'}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-cp-label font-semibold text-ink">انتشار شبکه‌های اجتماعی</h2>
        <span className="text-cp-caption text-ink-muted">
          {SOCIAL_PUBLISH_NOTICES.header}
        </span>
      </div>

      {images.length === 0 ? (
        <p className="text-cp-body text-ink-muted">این محصول تصویری ندارد؛ انتشار ممکن نیست.</p>
      ) : (
        <div className="grid gap-2">
          <span className="text-cp-label text-ink">تصاویر انتخاب‌شده</span>
          <ul className="flex flex-wrap gap-2">
            {images.map((image, index) => (
              <li key={image.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-cp border border-edge p-2 text-cp-caption">
                  <input
                    type="checkbox"
                    className="size-4 accent-ink"
                    checked={selected.includes(image.id)}
                    onChange={() => toggle(image.id)}
                    data-select-image={image.id}
                    aria-label={
                      image.isPrimary
                        ? 'انتخاب تصویر اصلی'
                        : `انتخاب تصویر ${formatCountFa(index + 1)}`
                    }
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element -- a 48px preview of an already-optimised stored image */}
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
            className="cp-target cp-code rounded-cp border border-edge-strong bg-surface p-2"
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
          className="cp-target inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-cp bg-ink px-3.5 py-2 text-cp-label font-semibold text-surface shadow-sm transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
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
          {(['instagram', 'telegram'] as const).map((channel) => (
            <SocialChannelPreview
              key={channel}
              channel={channel}
              label={CHANNEL_LABELS[channel]}
              snapshot={staged.snapshot[channel]}
            />
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-cp-body text-ink">
              <input
                type="checkbox"
                className="size-4 accent-ink"
                checked={approved}
                onChange={(event) => setApproved(event.target.checked)}
                data-approve-checkbox
              />
              این دو متن دقیقاً همان چیزی است که منتشر می‌شود.
            </label>
            <button
              type="button"
              className="cp-target inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-cp bg-ink px-3.5 py-2 text-cp-label font-semibold text-surface shadow-sm transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
              onClick={() => void runPublish()}
              disabled={!approved || publish.kind === 'busy'}
              data-publish-button
            >
              {publish.kind === 'busy' ? SOCIAL_PUBLISH_NOTICES.publishing : SOCIAL_PUBLISH_NOTICES.publish}
            </button>
          </div>
        </div>
      ) : null}

      {publish.kind === 'error' ? (
        <p className="text-cp-caption text-danger" role="status" data-publish-error>
          {publish.message}
        </p>
      ) : null}

      {/*
        D-198 C7 — the three approved angles the recurrence engine rotates. The
        next cycle's angle is derived from the completed jobs above, so the
        merchant sees what the NEXT post will say, not a generic sample.
      */}
      {variants.length > 0 ? (
        <div className="grid gap-2 border-t border-edge pt-3" data-caption-variants>
          <h3 className="text-cp-label font-semibold text-ink">تنوع متن (C7)</h3>
          <p className="text-cp-caption text-ink-muted">
            هر دور تکرار یک زاویهٔ متفاوت می‌فرستد؛ دور بعدی:{' '}
            <span data-next-angle>
              {variants[(completedJobs + 1) % variants.length]?.label ?? ''}
            </span>
          </p>
          <ul className="grid gap-2">
            {variants.map((variant, index) => (
              <li
                key={variant.angle}
                className="grid gap-1 rounded-cp border border-edge bg-surface-muted p-2"
                data-caption-variant={variant.angle}
              >
                <span className="text-cp-caption font-semibold text-ink">
                  {index + 1}. {variant.label}
                </span>
                <p className="whitespace-pre-wrap text-cp-caption text-ink-muted">
                  {variant.text}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-3 border-t border-edge pt-3" data-schedule-section>
        <div className="grid gap-1">
          <h3 className="text-cp-label font-semibold text-ink">زمان‌بندی انتشار</h3>
          <span className="text-cp-caption text-ink-muted">
            انتشار زمان‌بندی‌شده به متن تأییدشدهٔ همین صفحه وابسته است.
          </span>
        </div>
        <SocialScheduleFields
          values={scheduleFields}
          occurrences={preview?.occurrences ?? []}
          onChange={(patch) => {
            setScheduleFields((current) => ({ ...current, ...patch }));
            setSchedule({ kind: 'idle' });
            setScheduledFor(null);
          }}
        />
        {scheduleFields.mode === 'scheduled' ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="cp-target inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-cp bg-ink px-3.5 py-2 text-cp-label font-semibold text-surface shadow-sm transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
              onClick={() => void runSchedule()}
              disabled={preview === null || schedule.kind === 'busy'}
              data-schedule-button
            >
              {schedule.kind === 'busy' ? 'در حال زمان‌بندی…' : 'تأیید و زمان‌بندی'}
            </button>
            {preview !== null ? (
              <span className="text-cp-caption text-ink-muted" data-schedule-start>
                آغاز: {formatTehranInstant(preview.start)}
              </span>
            ) : null}
          </div>
        ) : null}
        {schedule.kind === 'error' ? (
          <p className="text-cp-caption text-danger" role="status" data-schedule-error>
            {schedule.message}
          </p>
        ) : null}
        {scheduledFor !== null ? (
          <p className="text-cp-caption text-success" role="status" data-schedule-result>
            زمان‌بندی ثبت شد: {formatTehranInstant(scheduledFor)}
          </p>
        ) : null}
      </div>

      <SocialPublishQueue
        jobs={jobs}
        busyJobId={queueBusyId}
        onCancel={(jobId) => void cancelJob(jobId)}
        onRetry={(jobId) => void retryJob(jobId)}
        onDismiss={(jobId) => void dismissJob(jobId)}
      />

      {dispatch !== null ? (
        <div className="grid gap-1" data-publish-status="done">
          <span className="text-cp-label font-semibold text-ink">
            {SOCIAL_PUBLISH_NOTICES.result}{' '}
            {dispatch.already_dispatched ? '(تکراری؛ همان ارسال)' : ''}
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
