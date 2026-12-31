'use client';

import { useState } from 'react';

import {
  Badge,
  Banner,
  Card,
  CardHeader,
  EmptyState,
  Field,
  buttonClass,
  inputClass,
  type Tone,
} from '@/components/ui/primitives';
import {
  AI_DRAFT_MODE_LABELS,
  AI_DRAFT_STATUS_LABELS,
  validateAiRejectionReason,
  type AiDraftView,
} from '@/lib/ai-draft';
import { formatCountFa, formatDateTimeFa } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  approveAiDraftAction,
  createAiDraftAction,
  rejectAiDraftAction,
} from '@/server/actions/ai-drafts';

const MODE_TONES: Record<AiDraftView['mode'], Tone> = {
  ai: 'primary',
  fallback: 'warning',
  deterministic: 'neutral',
};

const STATUS_TONES: Record<AiDraftView['status'], Tone> = {
  DRAFT: 'neutral',
  APPROVED: 'success',
  REJECTED: 'danger',
};

interface Outcome {
  tone: 'success' | 'danger';
  title: string;
  text: string;
}

function formatWhen(iso: string | null): string {
  if (iso === null) {
    return '—';
  }
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : formatDateTimeFa(date);
}

/**
 * Batch-5b — the admin review panel for one product's offline-AI drafts.
 *
 * Every field shown comes from the stored draft snapshot (facts, mode, model,
 * text, status, audit). Approve/Reject are native buttons in the same panel;
 * the browser sends only the draft id and the rejection reason. Nothing here
 * publishes, schedules, sends or offers a channel selector: APPROVED is inert.
 */
export function AiDraftsPanel({
  productId,
  productTitle,
  initialDrafts,
}: {
  productId: string;
  productTitle: string;
  initialDrafts: AiDraftView[];
}) {
  const [drafts, setDrafts] = useState<AiDraftView[]>(initialDrafts);
  const [busy, setBusy] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [reasonErrors, setReasonErrors] = useState<Record<string, string>>({});

  async function createDraft() {
    if (busy !== null) return;
    setBusy('create');
    setOutcome(null);
    try {
      const result = await createAiDraftAction({ productId });
      if (!result.ok) {
        setOutcome({ tone: 'danger', title: 'ساخت پیش‌نویس انجام نشد', text: result.message });
        return;
      }
      setDrafts((current) => [result.data, ...current]);
      setOutcome({
        tone: 'success',
        title: 'پیش‌نویس ساخته شد',
        text: 'پیش‌نویس تازه در فهرست زیر اضافه شد؛ هنوز در وضعیت پیش‌نویس است.',
      });
    } catch {
      setOutcome({
        tone: 'danger',
        title: 'ساخت پیش‌نویس انجام نشد',
        text: 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function approveDraft(id: string) {
    if (busy !== null) return;
    setBusy(`approve:${id}`);
    setOutcome(null);
    try {
      const result = await approveAiDraftAction({ draftId: id });
      if (!result.ok) {
        setOutcome({ tone: 'danger', title: 'تأیید انجام نشد', text: result.message });
        return;
      }
      setDrafts((current) =>
        current.map((draft) => (draft.id === id ? result.data : draft)),
      );
      setOutcome({
        tone: 'success',
        title: 'پیش‌نویس تأیید شد',
        text: result.data.status === 'APPROVED' ? 'وضعیت این پیش‌نویس اکنون تأییدشده است.' : 'وضعیت ثبت شد.',
      });
    } catch {
      setOutcome({
        tone: 'danger',
        title: 'تأیید انجام نشد',
        text: 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function rejectDraft(id: string) {
    if (busy !== null) return;
    const validated = validateAiRejectionReason(reasons[id] ?? '');
    if (!validated.ok) {
      setReasonErrors((current) => ({ ...current, [id]: validated.message }));
      return;
    }
    setBusy(`reject:${id}`);
    setOutcome(null);
    setReasonErrors((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    try {
      const result = await rejectAiDraftAction({ draftId: id, reason: validated.value });
      if (!result.ok) {
        setOutcome({ tone: 'danger', title: 'رد کردن انجام نشد', text: result.message });
        return;
      }
      setDrafts((current) =>
        current.map((draft) => (draft.id === id ? result.data : draft)),
      );
      setOutcome({
        tone: 'success',
        title: 'پیش‌نویس رد شد',
        text: 'دلیل رد ثبت شد و وضعیت این پیش‌نویس ردشده است.',
      });
    } catch {
      setOutcome({
        tone: 'danger',
        title: 'رد کردن انجام نشد',
        text: 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.',
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card>
        <CardHeader
          title="ساخت پیش‌نویس تازه"
          description="متن از فکت‌های ثبت‌شدهٔ محصول و ماژول هوش مصنوعی محلی ساخته می‌شود؛ فقط وضعیت پیش‌نویس ذخیره می‌شود."
          action={
            <Badge tone="neutral">
              {formatCountFa(drafts.length)} پیش‌نویس
            </Badge>
          }
        />
        <div className="flex min-w-0 flex-col gap-3">
          <p className="min-w-0 break-words text-cp-label text-ink">
            محصول انتخاب‌شده:{' '}
            <span className="font-semibold" data-ai-draft-selected-product>
              {productTitle}
            </span>
          </p>
          <div>
            <button
              type="button"
              className={`${buttonClass.primary} max-sm:w-full`}
              onClick={() => void createDraft()}
              disabled={busy !== null}
              data-ai-draft-create
            >
              {busy === 'create' ? 'در حال ساخت…' : 'ساخت پیش‌نویس'}
            </button>
          </div>
        </div>
      </Card>

      {outcome === null ? null : (
        <div data-ai-draft-outcome>
          <Banner tone={outcome.tone} title={outcome.title}>
            {outcome.text}
          </Banner>
        </div>
      )}

      <Card>
        <CardHeader
          title="پیش‌نویس‌ها"
          description="هر پیش‌نویس فکت‌های لحظهٔ ساخت را نگه می‌دارد؛ تأیید یا رد فقط وضعیت همان پیش‌نویس را ثبت می‌کند."
        />
        {drafts.length === 0 ? (
          <div data-ai-drafts-empty>
            <EmptyState
              title="هنوز پیش‌نویسی برای این محصول نیست"
              description="با دکمهٔ «ساخت پیش‌نویس» یک پیش‌نویس قطعی یا مدل محلی بسازید؛ نتیجه همین‌جا برای بازبینی می‌آید."
            />
          </div>
        ) : (
          <ul className="flex min-w-0 flex-col gap-4" data-ai-draft-list>
            {drafts.map((draft) => {
              const headingId = `ai-draft-${draft.id}-heading`;
              const reasonId = `ai-draft-${draft.id}-reason`;
              const reasonError = reasonErrors[draft.id];
              const working = busy !== null;
              const modeLabel = AI_DRAFT_MODE_LABELS[draft.mode];
              return (
                <li key={draft.id} className="min-w-0">
                  <article
                    aria-labelledby={headingId}
                    className="flex min-w-0 flex-col gap-3 rounded-cp-sm border border-edge bg-surface-muted p-3"
                    data-ai-draft-id={draft.id}
                    data-ai-draft-mode={draft.mode}
                    data-ai-draft-status={draft.status}
                  >
                    <div className="flex min-w-0 flex-col gap-2">
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                        <h3
                          id={headingId}
                          className="min-w-0 break-words text-panel-item font-semibold leading-snug text-ink"
                        >
                          {draft.productTitle}
                        </h3>
                        <span className="flex shrink-0 flex-wrap items-center gap-2">
                          <span data-mode-badge={draft.mode}>
                            <Badge tone={MODE_TONES[draft.mode]}>
                              <span dir="ltr">{modeLabel}</span>
                            </Badge>
                          </span>
                          <span data-status-badge={draft.status}>
                            <Badge tone={STATUS_TONES[draft.status]}>
                              {AI_DRAFT_STATUS_LABELS[draft.status]}{' '}
                              <span className="cp-code">{draft.status}</span>
                            </Badge>
                          </span>
                        </span>
                      </div>
                      <p className="min-w-0 break-words text-cp-caption text-ink-muted">
                        ساخت توسط <span className="font-semibold text-ink">{draft.createdBy}</span>
                        {' · '}
                        <time dateTime={draft.createdAt}>{formatWhen(draft.createdAt)}</time>
                      </p>
                      {draft.model !== '' ? (
                        <p className="min-w-0 break-words text-cp-caption text-ink-muted">
                          مدل:{' '}
                          <span className="cp-code" dir="ltr" data-ai-draft-model>
                            {draft.model}
                          </span>
                        </p>
                      ) : null}
                    </div>

                    <div className="min-w-0 rounded-cp-sm border border-edge bg-surface p-3">
                      <p
                        className="min-w-0 whitespace-pre-wrap break-words text-panel-body leading-relaxed text-ink"
                        data-ai-draft-text
                      >
                        {draft.text}
                      </p>
                    </div>

                    <dl className="grid min-w-0 gap-3 sm:grid-cols-2" data-ai-draft-facts>
                      <div className="flex min-w-0 flex-col gap-1">
                        <dt className="text-cp-caption text-ink-muted">عنوان محصول (فکت)</dt>
                        <dd
                          className="min-w-0 break-words text-cp-label text-ink"
                          data-ai-draft-fact="productName"
                        >
                          {draft.facts.productName}
                        </dd>
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        <dt className="text-cp-caption text-ink-muted">قیمت (تومان)</dt>
                        <dd
                          className="min-w-0 break-words text-cp-label tabular-nums text-ink"
                          data-ai-draft-fact="priceText"
                        >
                          {draft.facts.priceText}
                        </dd>
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        <dt className="text-cp-caption text-ink-muted">موجودی (عدد)</dt>
                        <dd
                          className="min-w-0 break-words text-cp-label tabular-nums text-ink"
                          data-ai-draft-fact="stockText"
                        >
                          {draft.facts.stockText}
                        </dd>
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        <dt className="text-cp-caption text-ink-muted">کد کالا</dt>
                        <dd
                          className="min-w-0 break-all text-cp-label text-ink"
                          data-ai-draft-fact="sku"
                        >
                          <span className="cp-code" dir="ltr">
                            {draft.facts.sku}
                          </span>
                        </dd>
                      </div>
                    </dl>

                    {draft.status === 'APPROVED' ? (
                      <p className="min-w-0 break-words text-cp-caption text-success-ink" data-ai-draft-approved-audit>
                        تأییدشده توسط <span className="font-semibold">{draft.approvedBy ?? '—'}</span>
                        {' · '}
                        <span>{formatWhen(draft.approvedAt)}</span>
                      </p>
                    ) : null}
                    {draft.status === 'REJECTED' ? (
                      <div className="min-w-0 break-words text-cp-caption text-danger-ink" data-ai-draft-rejected-audit>
                        <p>
                          ردشده توسط <span className="font-semibold">{draft.rejectedBy ?? '—'}</span>
                          {' · '}
                          <span>{formatWhen(draft.rejectedAt)}</span>
                        </p>
                        <p className="mt-1 min-w-0 break-words">
                          دلیل رد: {draft.rejectionReason ?? '—'}
                        </p>
                      </div>
                    ) : null}

                    {draft.status === 'DRAFT' ? (
                      <div className="flex min-w-0 flex-col gap-3 border-t border-edge pt-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            className={buttonClass.primary}
                            onClick={() => void approveDraft(draft.id)}
                            disabled={working}
                            aria-describedby={headingId}
                            data-ai-draft-approve={draft.id}
                          >
                            {busy === `approve:${draft.id}` ? 'در حال تأیید…' : 'تأیید پیش‌نویس'}
                          </button>
                        </div>
                        <form
                          className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void rejectDraft(draft.id);
                          }}
                          data-ai-draft-reject-form={draft.id}
                        >
                          <div className="min-w-0 flex-1">
                            <Field
                              label="دلیل رد"
                              htmlFor={reasonId}
                              error={reasonError}
                              errorId={`${reasonId}-error`}
                              required
                            >
                              <input
                                id={reasonId}
                                name={reasonId}
                                className={inputClass}
                                value={reasons[draft.id] ?? ''}
                                autoComplete="off"
                                onChange={(event) =>
                                  setReasons((current) => ({
                                    ...current,
                                    [draft.id]: event.target.value,
                                  }))
                                }
                                data-ai-draft-reason={draft.id}
                              />
                            </Field>
                          </div>
                          <button
                            type="submit"
                            className={cn(buttonClass.secondary, 'max-sm:w-full')}
                            disabled={working}
                            aria-describedby={headingId}
                            data-ai-draft-reject={draft.id}
                          >
                            {busy === `reject:${draft.id}` ? 'در حال ثبت…' : 'رد کردن پیش‌نویس'}
                          </button>
                        </form>
                      </div>
                    ) : null}
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
