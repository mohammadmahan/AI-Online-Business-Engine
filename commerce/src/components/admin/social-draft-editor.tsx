'use client';

/**
 * D-197 Phase 2 — the social workspace's draft editor.
 *
 * One draft, one channel, three steps the merchant can see as separate acts:
 *
 *   edit ──▶ «آماده‌سازی نسخه» ──▶ «تأیید نسخه» ──▶ «زمان‌بندی»
 *
 * Why the steps are separate on screen: the approval is written against a
 * REVISION. If the merchant types after approving, `revision` advances and the
 * approval no longer describes the text, so the schedule button disables and the
 * reason is shown in one line (`draftApprovalProblem`). Nothing here hides that
 * — a stale approval must be visible, not silently reused.
 *
 * The preview is the exact text that will be staged: the editor sends the saved
 * values and the server re-reads the stored draft, so what the panel shows and
 * what the ledger pins cannot drift.
 *
 * No server module is imported for values: `@/server/*` starts a child process
 * or opens the database, so only types and the pure rules cross this boundary.
 */

import Link from 'next/link';
import { useState } from 'react';

import {
  DRAFT_CAPTION_MAX,
  DRAFT_HASHTAG_MAX,
  DRAFT_IMAGE_MAX,
  DRAFT_KEYWORD_MAX,
  DRAFT_META_MAX,
  DRAFT_META_MIN,
  DRAFT_TELEGRAM_MAX,
  SOCIAL_DRAFT_ASPECT_RATIOS,
  SOCIAL_DRAFT_CHANNEL_LABELS,
  draftApprovalProblem,
  isDraftApprovedForCurrentRevision,
  isDraftStagedForCurrentRevision,
  normalizeTagList,
  type SocialDraftView,
} from '@/lib/social-draft';
import { formatCountFa } from '@/lib/format';
import { isoInstant } from '@/lib/social-schedule';
import {
  SCHEDULE_CHANNEL_LABELS,
  SocialScheduleFields,
  formatTehranInstant,
  schedulePreview,
  validateScheduleForm,
  EMPTY_SCHEDULE_FIELDS,
  type ScheduleFieldValues,
} from '@/components/admin/social-publish-schedule';
import { SocialPublishQueue, type SocialQueueJob } from '@/components/admin/social-publish-queue';
import {
  TelegramButtonsPreview,
  type TelegramButtonsPreviewData,
  type TelegramDeliveryMode,
} from '@/components/admin/social-telegram-buttons-preview';
import {
  Badge,
  buttonClass,
  compactInputClass,
  type Tone,
} from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import {
  cancelSocialPublishJobAction,
  dismissSocialPublishJobAction,
  listSocialPublicationJobsAction,
  retrySocialPublishJobAction,
} from '@/server/actions/social-schedule';
import {
  approveSocialDraftAction,
  deleteSocialDraftAction,
  scheduleSocialDraftAction,
  stageSocialDraftAction,
  updateSocialDraftAction,
} from '@/server/actions/social-drafts';

export interface SocialDraftImage {
  id: string;
  publicUrl: string;
  isPrimary: boolean;
}

/** `YYYY-MM-DD` / `HH:mm` for a Tehran wall clock, from a stored instant. */
export function tehranFieldValues(instant: Date | string): { date: string; time: string } {
  const at = typeof instant === 'string' ? new Date(instant) : instant;
  if (Number.isNaN(at.getTime())) {
    return { date: '', time: '' };
  }
  const tehran = new Date(at.getTime() + (3 * 60 + 30) * 60_000);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return {
    date: `${tehran.getUTCFullYear()}-${pad(tehran.getUTCMonth() + 1)}-${pad(tehran.getUTCDate())}`,
    time: `${pad(tehran.getUTCHours())}:${pad(tehran.getUTCMinutes())}`,
  };
}

type StepState =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'error'; message: string; issues?: Array<{ field: string; message: string }> };

const STAGE_LABELS = {
  draft: 'پیش‌نویس',
  staged: 'آماده‌شده',
  approved: 'تأییدشده',
  stale: 'نیازمند تأیید دوباره',
} as const;

/** Which of the four states the draft is in, for the badge and the button. */
export function draftStageLabel(draft: SocialDraftView): string {
  if (isDraftApprovedForCurrentRevision(draft)) {
    return STAGE_LABELS.approved;
  }
  if (isDraftStagedForCurrentRevision(draft)) {
    return STAGE_LABELS.staged;
  }
  if (draft.stagedBundleId !== null || draft.approvedRevision !== null) {
    return STAGE_LABELS.stale;
  }
  return STAGE_LABELS.draft;
}

/**
 * D-197 Phase 3 — the state as the SAME `Badge` the workspace list uses.
 *
 * The editor used to paint its own bordered pill, so the state read weaker
 * exactly where the decision is made. One component, one appearance.
 */
export function draftStageTone(draft: SocialDraftView): Tone {
  if (isDraftApprovedForCurrentRevision(draft)) {
    return 'success';
  }
  if (isDraftStagedForCurrentRevision(draft)) {
    return 'neutral';
  }
  if (draft.stagedBundleId !== null || draft.approvedRevision !== null) {
    return 'warning';
  }
  return 'neutral';
}

export function SocialDraftEditor({
  draft: initialDraft,
  images,
  jobs,
  telegramButtons = null,
  delivery,
}: {
  draft: SocialDraftView;
  images: SocialDraftImage[];
  jobs: SocialQueueJob[];
  /** D-203 — server-computed Telegram buttons/warnings (Telegram drafts only). */
  telegramButtons?: TelegramButtonsPreviewData | null;
  delivery?: TelegramDeliveryMode;
}) {
  const [draft, setDraft] = useState<SocialDraftView>(initialDraft);
  const [deleted, setDeleted] = useState(false);
  const [caption, setCaption] = useState(draft.caption);
  const [telegramText, setTelegramText] = useState(draft.telegramText);
  const [hashtags, setHashtags] = useState(draft.hashtags.join(' '));
  const [metaDescription, setMetaDescription] = useState(draft.metaDescription);
  const [seoKeywords, setSeoKeywords] = useState(draft.seoKeywords.join('، '));
  const [selected, setSelected] = useState<string[]>(draft.imageIds);
  const [aspectRatio, setAspectRatio] = useState(draft.aspectRatio);
  const [save, setSave] = useState<StepState>({ kind: 'idle' });
  const [stage, setStage] = useState<StepState>({ kind: 'idle' });
  const [approve, setApprove] = useState<StepState>({ kind: 'idle' });
  const [schedule, setSchedule] = useState<StepState>({ kind: 'idle' });
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [queue, setQueue] = useState<SocialQueueJob[]>(jobs);
  const [queueBusyId, setQueueBusyId] = useState<string | null>(null);
  const [queueNotice, setQueueNotice] = useState<
    { kind: 'ok'; message: string } | { kind: 'error'; message: string } | null
  >(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  /**
   * D-197 Phase 3 — the fields start at the STORED staged slot.
   *
   * They used to start empty and were only filled as a side effect of an action,
   * so a merchant returning to an approved draft saw an empty date and a disabled
   * «زمان‌بندی» button that complained the chosen time did not match — for a time
   * they had never chosen. The initial state now mirrors what is stored.
   */
  const [scheduleFields, setScheduleFields] = useState<ScheduleFieldValues>(() => {
    const stored = draft.stagedSlot === null ? null : tehranFieldValues(draft.stagedSlot);
    return {
      ...EMPTY_SCHEDULE_FIELDS,
      channel: draft.channel,
      mode: 'scheduled',
      ...(stored === null ? {} : { date: stored.date, time: stored.time }),
    };
  });

  const dirty =
    caption !== draft.caption ||
    telegramText !== draft.telegramText ||
    hashtags !== draft.hashtags.join(' ') ||
    metaDescription !== draft.metaDescription ||
    seoKeywords !== draft.seoKeywords.join('، ') ||
    selected.slice().sort().join('|') !== draft.imageIds.slice().sort().join('|') ||
    aspectRatio !== draft.aspectRatio;

  const problem = draftApprovalProblem(draft);
  const preview = schedulePreview(scheduleFields);
  const stagedSlot = draft.stagedSlot;
  // Compare the SAME instant format on both sides: the view stores the slot as
  // `isoInstant` (no milliseconds), so `toISOString()` would never match it.
  const slotMatchesStaged =
    preview !== null && stagedSlot !== null && isoInstant(preview.start) === stagedSlot;
  /**
   * The stored slot, as the form would show it.
   *
   * When the fields equal the stored slot but `schedulePreview` is null, the
   * approved time has simply passed — a different problem from "you picked
   * another time", and it needs its own sentence. The old wording told a merchant
   * their times did not match while both fields showed the same instant.
   */
  const storedSlotFields = stagedSlot === null ? null : tehranFieldValues(stagedSlot);
  const slotIsPast =
    preview === null &&
    storedSlotFields !== null &&
    scheduleFields.date === storedSlotFields.date &&
    scheduleFields.time === storedSlotFields.time;
  const canSchedule = problem === null && slotMatchesStaged && !dirty;

  function applyDraft(next: SocialDraftView) {
    setDraft(next);
    setCaption(next.caption);
    setTelegramText(next.telegramText);
    setHashtags(next.hashtags.join(' '));
    setMetaDescription(next.metaDescription);
    setSeoKeywords(next.seoKeywords.join('، '));
    setSelected(next.imageIds);
    setAspectRatio(next.aspectRatio);
    // A new revision means the previous slot approval is gone; the operator
    // must pick the time again, so the hint cannot claim it is still valid.
    setStagedSlotState(next);
  }

  function setStagedSlotState(next: SocialDraftView) {
    if (next.stagedSlot === null) {
      return;
    }
    const values = tehranFieldValues(next.stagedSlot);
    setScheduleFields((current) => ({ ...current, date: values.date, time: values.time }));
  }

  function toggleImage(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : current.length >= DRAFT_IMAGE_MAX
          ? current
          : [...current, id],
    );
  }

  const body = () => ({
    draftId: draft.id,
    caption,
    telegramText,
    hashtags,
    metaDescription,
    seoKeywords,
    imageIds: selected,
    aspectRatio,
  });

  async function runSave() {
    setSave({ kind: 'busy' });
    try {
      const result = await updateSocialDraftAction(body());
      if (result.ok) {
        applyDraft(result.data);
        setSave({ kind: 'idle' });
        setStage({ kind: 'idle' });
        setApprove({ kind: 'idle' });
        return;
      }
      setSave({ kind: 'error', message: result.message, issues: result.issues });
    } catch {
      setSave({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    }
  }

  async function runStage() {
    const validated = validateScheduleForm(scheduleFields);
    if (!validated.ok) {
      setStage({ kind: 'error', message: validated.message });
      return;
    }
    setStage({ kind: 'busy' });
    setScheduledFor(null);
    try {
      // Staging reads the STORED draft, so unsaved edits are refused rather
      // than staged from a form the merchant has not committed.
      if (dirty) {
        setStage({ kind: 'error', message: 'ابتدا تغییرها را ذخیره کنید، سپس نسخه را آماده کنید.' });
        return;
      }
      const result = await stageSocialDraftAction({
        draftId: draft.id,
        scheduledAt: validated.body.scheduledAt,
      });
      if (result.ok) {
        applyDraft(result.data);
        setStage({ kind: 'idle' });
        setApprove({ kind: 'idle' });
        return;
      }
      setStage({ kind: 'error', message: result.message, issues: result.issues });
    } catch {
      setStage({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    }
  }

  async function runApprove() {
    setApprove({ kind: 'busy' });
    try {
      const result = await approveSocialDraftAction({ draftId: draft.id });
      if (result.ok) {
        applyDraft(result.data);
        setApprove({ kind: 'idle' });
        return;
      }
      setApprove({ kind: 'error', message: result.message });
    } catch {
      setApprove({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    }
  }

  async function runSchedule() {
    const validated = validateScheduleForm(scheduleFields);
    if (!validated.ok) {
      setSchedule({ kind: 'error', message: validated.message });
      return;
    }
    setSchedule({ kind: 'busy' });
    setScheduledFor(null);
    try {
      const result = await scheduleSocialDraftAction({
        draftId: draft.id,
        scheduledAt: validated.body.scheduledAt,
      });
      if (!result.ok) {
        setSchedule({ kind: 'error', message: result.message });
        return;
      }
      setSchedule({ kind: 'idle' });
      setScheduledFor(result.data.scheduledAt);
      setQueue((current) => [
        {
          id: result.data.jobId,
          channel: result.data.channel,
          scheduledAt: result.data.scheduledAt,
          status: 'PENDING',
          currentIteration: 1,
          repeatCount: 1,
          intervalHours: null,
          lastError: null,
        },
        ...current,
      ]);
    } catch {
      setSchedule({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    }
  }

  /**
   * D-197 Phase 3 — re-read the queue after any queue action.
   *
   * The list is server-rendered once and then owned by this component, so an
   * action that only returned `{ok:true}` would leave the row showing its old
   * status. The read action is the same one the product panel uses.
   */
  async function refreshQueue(): Promise<void> {
    const result = await listSocialPublicationJobsAction(draft.productId);
    if (!result.ok) {
      setQueueNotice({ kind: 'error', message: result.message });
      return;
    }
    setQueue(
      result.data
        .filter((job) => job.channel === draft.channel)
        .map((job) => ({
          id: job.id,
          channel: draft.channel,
          scheduledAt: job.scheduledAt,
          status: job.status,
          currentIteration: job.currentIteration,
          repeatCount: job.repeatCount,
          intervalHours: job.intervalHours,
          lastError: job.lastError,
          attempts: job.attempts,
          deliveryMode: job.deliveryMode,
        })),
    );
  }

  /** One queue action: call it, then refresh, then say what happened. */
  async function runQueueAction(
    jobId: string,
    action: (input: unknown) => Promise<{ ok: boolean; message?: string }>,
    success: string,
  ) {
    setQueueBusyId(jobId);
    setQueueNotice(null);
    try {
      const result = await action(jobId);
      if (!result.ok) {
        setQueueNotice({ kind: 'error', message: result.message ?? 'عملیات انجام نشد.' });
        return;
      }
      await refreshQueue();
      setQueueNotice({ kind: 'ok', message: success });
    } catch {
      setQueueNotice({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    } finally {
      setQueueBusyId(null);
    }
  }

  /**
   * Delete replaces the editor with a link back, instead of navigating from
   * inside an event handler: a failed delete must keep the draft on screen, and
   * a redirect a merchant did not ask for loses the text they were reading.
   */
  async function runDelete() {
    setDeleteError(null);
    if (typeof window !== 'undefined' && !window.confirm('این پیش‌نویس حذف شود؟')) {
      return;
    }
    const result = await deleteSocialDraftAction({ draftId: draft.id });
    if (!result.ok) {
      // Shown next to the button that caused it, not inside the save card.
      setDeleteError(result.message);
      return;
    }
    setDeleted(true);
  }

  if (deleted) {
    return (
      <section className="grid gap-2 rounded-cp border border-edge bg-surface p-4" data-draft-deleted>
        <p className="text-cp-body text-ink">این پیش‌نویس حذف شد.</p>
        <Link className="text-cp-caption text-ink underline underline-offset-2" href="/admin/social">
          بازگشت به کارگاه انتشار
        </Link>
      </section>
    );
  }

  const parsedTags = normalizeTagList(hashtags, DRAFT_HASHTAG_MAX);
  const parsedKeywords = normalizeTagList(seoKeywords, DRAFT_KEYWORD_MAX);

  return (
    <div className="grid gap-4" data-testid="social-draft-editor" data-revision={draft.revision}>
      <section className="grid gap-3 rounded-cp border border-edge bg-surface p-4" data-draft-approval>
        <div className="grid gap-1">
          <h3 className="text-cp-label font-semibold text-ink">آماده‌سازی، تأیید و زمان‌بندی</h3>
          <span className="text-cp-caption text-ink-muted">
            تأیید به همین نسخه ({draft.revision}) و همین کانال تعلق دارد؛ با هر ویرایش، تأیید
            باطل می‌شود و باید دوباره انجام شود.
          </span>
        </div>

        <p className="text-cp-caption text-ink-muted" data-draft-preview-note>
          متن دقیقی که تأیید می‌شود (فقط کانال{' '}
          {SOCIAL_DRAFT_CHANNEL_LABELS[draft.channel]}):
        </p>
        <div className="grid gap-1 rounded-cp-sm bg-surface-muted/70 p-3">
          <span className="text-cp-caption font-semibold text-ink">
            {SOCIAL_DRAFT_CHANNEL_LABELS[draft.channel]}
          </span>
          <p className="whitespace-pre-wrap text-cp-body text-ink" data-draft-preview>
            {draft.channel === 'TELEGRAM' ? telegramText : caption}
          </p>
          <span className="text-cp-caption text-ink-muted cp-code">
            {parsedTags.map((tag) => `#${tag}`).join(' ')}
          </span>
        </div>

        {draft.channel === 'TELEGRAM' && telegramButtons !== null ? (
          <TelegramButtonsPreview preview={telegramButtons} delivery={delivery} />
        ) : null}

        <SocialScheduleFields
          values={scheduleFields}
          occurrences={preview?.occurrences ?? []}
          channels={[draft.channel]}
          modes={['scheduled']}
          singleShot
          onChange={(patch) => {
            setScheduleFields((current) => ({ ...current, ...patch }));
            setSchedule({ kind: 'idle' });
            setScheduledFor(null);
          }}
        />

        {preview !== null ? (
          <p className="text-cp-caption text-ink" data-draft-slot>
            کانال: {SCHEDULE_CHANNEL_LABELS[draft.channel]} · زمان تهران:{' '}
            {formatTehranInstant(preview.start)} · UTC: {preview.start.toISOString()}
          </p>
        ) : null}

        <ol className="grid gap-2">
          <li className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={buttonClass.secondary}
              onClick={() => void runStage()}
              disabled={stage.kind === 'busy' || dirty || preview === null}
              data-draft-stage-button
            >
              {stage.kind === 'busy' ? 'در حال آماده‌سازی…' : '۱. آماده‌سازی نسخه'}
            </button>
            <span className="text-cp-caption text-ink-muted">
              {isDraftStagedForCurrentRevision(draft)
                ? `نسخهٔ ${draft.revision} برای ${stagedSlot === null ? '—' : formatTehranInstant(stagedSlot)} آماده است.`
                : 'نسخهٔ فعلی هنوز آماده نشده است.'}
            </span>
          </li>
          <li className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={buttonClass.secondary}
              onClick={() => void runApprove()}
              disabled={
                approve.kind === 'busy' ||
                dirty ||
                !isDraftStagedForCurrentRevision(draft) ||
                isDraftApprovedForCurrentRevision(draft)
              }
              data-draft-approve-button
            >
              {approve.kind === 'busy'
                ? 'در حال تأیید…'
                : isDraftApprovedForCurrentRevision(draft)
                  ? 'تأییدشده'
                  : '۲. تأیید نسخه'}
            </button>
            <span className="text-cp-caption text-ink-muted">
              {isDraftApprovedForCurrentRevision(draft)
                ? `تأیید نسخهٔ ${draft.revision} ثبت شده است.`
                : 'تأیید دفتر انتشار، پیش از زمان‌بندی لازم است.'}
            </span>
          </li>
          <li className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={buttonClass.primary}
              onClick={() => void runSchedule()}
              disabled={!canSchedule || schedule.kind === 'busy'}
              data-draft-schedule-button
            >
              {schedule.kind === 'busy' ? 'در حال زمان‌بندی…' : '۳. زمان‌بندی انتشار'}
            </button>
            {problem !== null ? (
              <span className="text-cp-caption text-ink-muted" data-draft-problem>
                {problem}
              </span>
            ) : slotIsPast ? (
              <span className="text-cp-caption text-ink-muted" data-draft-problem data-draft-slot-past>
                زمان نسخهٔ تأییدشده گذشته است؛ برای زمان تازه دوباره آماده و تأیید کنید.
              </span>
            ) : !slotMatchesStaged ? (
              <span className="text-cp-caption text-ink-muted" data-draft-problem>
                زمان انتخاب‌شده با زمان نسخهٔ تأییدشده یکی نیست.
              </span>
            ) : null}
          </li>
        </ol>

        {stage.kind === 'error' ? (
          <p className="text-cp-caption text-danger-ink" role="status" data-draft-stage-error>
            {stage.message}
          </p>
        ) : null}
        {approve.kind === 'error' ? (
          <p className="text-cp-caption text-danger-ink" role="status" data-draft-approve-error>
            {approve.message}
          </p>
        ) : null}
        {schedule.kind === 'error' ? (
          <p className="text-cp-caption text-danger-ink" role="status" data-draft-schedule-error>
            {schedule.message}
          </p>
        ) : null}
        {scheduledFor !== null ? (
          <p className="text-cp-caption text-success-ink" role="status" data-draft-scheduled>
            زمان‌بندی ثبت شد: {formatTehranInstant(scheduledFor)} ·{' '}
            {SOCIAL_DRAFT_CHANNEL_LABELS[draft.channel]}
          </p>
        ) : null}
      </section>

      <section className="grid gap-3 rounded-cp border border-edge bg-surface p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-cp-caption text-ink-muted">
            کانال این پیش‌نویس: {SOCIAL_DRAFT_CHANNEL_LABELS[draft.channel]} · نسخهٔ{' '}
            {draft.revision}
          </span>
          <span data-draft-stage>
            <Badge tone={draftStageTone(draft)}>{draftStageLabel(draft)}</Badge>
          </span>
        </div>

        <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
          {draft.channel === 'INSTAGRAM' ? 'کپشن اینستاگرام' : 'کپشن اینستاگرام (در این پیش‌نویس ارسال نمی‌شود)'} ({formatCountFa(caption.length)}/{formatCountFa(DRAFT_CAPTION_MAX)})
          <textarea
            className={cn(compactInputClass, 'min-h-32')}
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            maxLength={DRAFT_CAPTION_MAX}
            data-draft-caption
          />
        </label>

        <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
          {draft.channel === 'TELEGRAM' ? 'متن تلگرام' : 'متن تلگرام (در این پیش‌نویس ارسال نمی‌شود)'} ({formatCountFa(telegramText.length)}/{formatCountFa(DRAFT_TELEGRAM_MAX)})
          <textarea
            dir="auto"
            className={cn(compactInputClass, 'min-h-32')}
            value={telegramText}
            onChange={(event) => setTelegramText(event.target.value)}
            maxLength={DRAFT_TELEGRAM_MAX}
            data-draft-telegram
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
            هشتگ‌ها (حداکثر {DRAFT_HASHTAG_MAX}، با فاصله یا ویرگول)
            <input
              dir="auto"
              className={cn(compactInputClass, 'cp-code')}
              value={hashtags}
              onChange={(event) => setHashtags(event.target.value)}
              data-draft-hashtags
            />
            <span className="text-cp-caption text-ink-muted" data-draft-hashtag-count>
              {formatCountFa(parsedTags.length)} هشتگ شناسایی شد
            </span>
          </label>
          <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
            کلیدواژه‌های سئو (حداکثر {DRAFT_KEYWORD_MAX})
            <input
              className={cn(compactInputClass, 'cp-code')}
              value={seoKeywords}
              onChange={(event) => setSeoKeywords(event.target.value)}
              data-draft-keywords
            />
            <span className="text-cp-caption text-ink-muted">{formatCountFa(parsedKeywords.length)} کلیدواژه</span>
          </label>
        </div>

        {/* D-197 Phase 3 — the SEO block and the Instagram ratio do not change a
            Telegram message, so they no longer sit between the merchant and the
            actions: they are available, collapsed, under their own heading. */}
        <details className="grid gap-2 rounded-cp-sm bg-surface-muted/70 p-3">
          <summary className="cp-target w-fit cursor-pointer text-cp-caption font-semibold text-ink">
            تنظیمات تکمیلی (سئو و نسبت تصویر)
          </summary>
        <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
          توضیح متا ({formatCountFa(metaDescription.length)}، باید {formatCountFa(DRAFT_META_MIN)} تا {formatCountFa(DRAFT_META_MAX)} نویسه باشد)
          <input
            dir="auto"
            className={compactInputClass}
            value={metaDescription}
            onChange={(event) => setMetaDescription(event.target.value)}
            maxLength={DRAFT_META_MAX}
            data-draft-meta
          />
        </label>

        <div className="grid gap-2">
          <span className="text-cp-label text-ink">تصاویر پیش‌نویس</span>
          {images.length === 0 ? (
            <p className="text-cp-caption text-ink-muted">این محصول تصویری ندارد.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {images.map((image, index) => (
                <li key={image.id}>
                  <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-cp-sm border border-edge bg-surface p-2.5 text-cp-caption font-medium hover:bg-surface-muted">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 cursor-pointer accent-primary"
                      checked={selected.includes(image.id)}
                      onChange={() => toggleImage(image.id)}
                      data-draft-image={image.id}
                      aria-label={
                        image.isPrimary ? 'انتخاب تصویر اصلی' : `انتخاب تصویر ${index + 1}`
                      }
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element -- a 48px preview of an already-optimised stored image */}
                    <img src={image.publicUrl} alt="" className="h-12 w-12 rounded object-cover" />
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
          نسبت تصویر اینستاگرام
          <select
            className={cn(compactInputClass, 'cp-code')}
            value={aspectRatio}
            onChange={(event) =>
              setAspectRatio(event.target.value as SocialDraftView['aspectRatio'])
            }
            data-draft-ratio
          >
            {SOCIAL_DRAFT_ASPECT_RATIOS.map((ratio) => (
              <option key={ratio} value={ratio}>
                {ratio}
              </option>
            ))}
          </select>
        </label>
        </details>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={buttonClass.primary}
            onClick={() => void runSave()}
            disabled={!dirty || save.kind === 'busy'}
            data-draft-save
          >
            {save.kind === 'busy' ? 'در حال ذخیره…' : 'ذخیرهٔ تغییرها'}
          </button>
          {dirty ? (
            <span className="text-cp-caption text-warning-ink" data-draft-dirty>
              تغییرهای ذخیره‌نشده: تأیید و زمان‌بندی تا ذخیره‌شدن به این نسخه تعلق ندارد.
            </span>
          ) : null}
          <button
            type="button"
            className={buttonClass.ghostDanger}
            onClick={() => void runDelete()}
            data-draft-delete
          >
            حذف پیش‌نویس
          </button>
        </div>

        {deleteError !== null ? (
          <p className="text-cp-caption text-danger-ink" role="status" data-draft-delete-error>
            {deleteError}
          </p>
        ) : null}

        {save.kind === 'error' ? (
          <div className="grid gap-1" role="status" data-draft-save-error>
            <p className="text-cp-caption text-danger-ink">{save.message}</p>
            {(save.issues ?? []).map((issue) => (
              <p key={issue.field} className="text-cp-caption text-danger-ink">
                {issue.message}
              </p>
            ))}
          </div>
        ) : null}
      </section>

      <SocialPublishQueue
        jobs={queue}
        busyJobId={queueBusyId}
        onCancel={(jobId) =>
          void runQueueAction(jobId, cancelSocialPublishJobAction, 'این زمان‌بندی لغو شد.')
        }
        onRetry={(jobId) =>
          void runQueueAction(jobId, retrySocialPublishJobAction, 'این زمان‌بندی دوباره در صف قرار گرفت.')
        }
        onDismiss={(jobId) =>
          void runQueueAction(jobId, dismissSocialPublishJobAction, 'این زمان‌بندی ناموفق کنار گذاشته شد.')
        }
      />

      {queueNotice !== null ? (
        <p
          className={
            queueNotice.kind === 'ok'
              ? 'text-cp-caption text-success-ink'
              : 'text-cp-caption text-danger-ink'
          }
          role="status"
          data-queue-notice={queueNotice.kind}
        >
          {queueNotice.message}
        </p>
      ) : null}
    </div>
  );
}
