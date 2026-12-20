'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { Banner, Card, CardHeader, buttonClass, inputClass } from '@/components/ui/primitives';
import {
  applyProductCopyAction,
  generateCopyPreviewAction,
  selectCopyPreviewToneAction,
} from '@/server/actions/copy-preview';
import type { CopyPreviewResult, CopyPreviewTone } from '@/server/ai/copy-preview';
import { normalizeMetaDescription, sanitizeCopyText } from '@/lib/copy-text';
import {
  COPY_PREVIEW_TONE_OPTIONS,
  INITIAL_PANEL_STATE,
  applyDraftToForm,
  applyFieldNames,
  applyTargetFor,
  conflictingApplyFields,
  copyText,
  failureView,
  panelReducer,
  sectionsFor,
  type ApplyCopyDraft,
  type ApplyCopyField,
  type PanelState,
  type PreviewPost,
} from '@/components/admin/copy-preview-model';

/**
 * B7 Step 3 — the merchant copy-preview surface on the product edit page.
 *
 * Security and authority properties (unchanged from Step 2):
 *  - the action takes NO arguments and reads the brief from the server session;
 *  - the bridge stays mock-only, dry-run, network-sealed, timeout/output-capped;
 *  - nothing here writes to the database, publishes, or submits the form.
 *
 * UI properties:
 *  - three separate sections (website/SEO, Instagram, Telegram);
 *  - every generated text field has its own copy button;
 *  - `Use in product form` exists ONLY for `seo_copy.web_copy_fa`, the single
 *    generated field with a matching editable input (`descriptionRaw`), and it
 *    writes that input's React state on a direct click — never on render.
 */

const COPY_LABEL = 'کپی';
const COPIED_LABEL = 'کپی شد';
const COPY_FAILED_LABEL = 'کپی نشد';

export interface ApplyToProductState {
  kind: 'idle' | 'busy' | 'done' | 'error';
  message?: string;
}

/** D-193 — the unsaved-edit confirmation shown before an apply. */
export interface ApplyToProductConfirm {
  /** Quoted Persian names of the fields the apply would overwrite. */
  fieldNames: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** D-191 — the explicit write control and its result banner. */
export interface ApplyToProductView {
  state: ApplyToProductState;
  onApply: () => void;
  /** Present only while a confirmation is waiting; absent means apply directly. */
  confirm?: ApplyToProductConfirm;
}

export interface CopyPreviewViewProps {
  productTitle: string;
  state: PanelState;
  /** Present only where a target product id is known (the edit page). */
  applyToProduct?: ApplyToProductView;
  /** The selected tone; it applies to all three channels. */
  tone: CopyPreviewTone;
  onToneChange: (tone: CopyPreviewTone) => void;
  onPreview: () => void;
  onCopy: (fieldId: string, value: string) => void;
  onApply: (fieldId: string, value: string) => void;
}

function FieldRow({
  field,
  state,
  onCopy,
  onApply,
}: {
  field: { id: string; label: string; value: string };
  state: PanelState;
  onCopy: CopyPreviewViewProps['onCopy'];
  onApply: CopyPreviewViewProps['onApply'];
}) {
  const copied = state.kind === 'ready' && state.copied === field.id;
  const copyFailed = state.kind === 'ready' && state.copyError === field.id;
  const applied = state.kind === 'ready' && state.applied === field.id;
  const canApply = applyTargetFor(field.id) !== null;

  return (
    <div className="grid gap-1 border-t border-edge pt-2 first:border-t-0 first:pt-0" data-field={field.id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-cp-caption font-semibold text-ink-muted">{field.label}</span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={buttonClass.neutral}
            data-copy-field={field.id}
            onClick={() => onCopy(field.id, field.value)}
            aria-label={`کپی ${field.label}`}
          >
            {copied ? COPIED_LABEL : copyFailed ? COPY_FAILED_LABEL : COPY_LABEL}
          </button>
          {canApply ? (
            <button
              type="button"
              className={buttonClass.primary}
              data-apply-field={field.id}
              onClick={() => onApply(field.id, field.value)}
            >
              {applied ? 'در فرم قرار گرفت' : 'استفاده در فرم محصول'}
            </button>
          ) : null}
        </div>
      </div>
      <p
        className="whitespace-pre-wrap text-cp-body text-ink"
        data-copy-value={field.id}
      >
        {field.value}
      </p>
      {canApply ? (
        <p className="text-cp-caption text-ink-muted">
          فقط فیلد «توضیح خام» را در فرم پر می‌کند؛ ذخیره، انتشار یا ارسال خودکار انجام نمی‌شود.
        </p>
      ) : null}
    </div>
  );
}

/**
 * The ready-to-send social text. It has its OWN copy button and its own
 * success/failure line, so the merchant copies exactly what the formatter
 * produced, not a hand-joined caption. It is never an apply target.
 */
function PostRow({
  post,
  state,
  onCopy,
}: {
  post: PreviewPost;
  state: PanelState;
  onCopy: CopyPreviewViewProps['onCopy'];
}) {
  const copied = state.kind === 'ready' && state.copied === post.id;
  const copyFailed = state.kind === 'ready' && state.copyError === post.id;

  return (
    <div
      className="grid gap-2 rounded-cp border border-edge bg-surface-muted p-3"
      data-post-field={post.id}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-cp-label font-semibold text-ink">{post.label}</span>
        <button
          type="button"
          className={buttonClass.primary}
          data-copy-post={post.id}
          onClick={() => onCopy(post.id, post.value)}
          aria-label={`کپی ${post.label}`}
        >
          {copied ? 'کپی شد' : copyFailed ? 'کپی نشد' : 'کپی متن آماده'}
        </button>
      </div>
      <p className="whitespace-pre-wrap text-cp-body text-ink" data-post-value={post.id}>
        {post.value}
      </p>
      {copied ? (
        <p className="text-cp-caption text-success" role="status" data-post-copy-status={post.id}>
          {post.successMessage}
        </p>
      ) : null}
      {copyFailed ? (
        <p className="text-cp-caption text-danger" role="status" data-post-copy-status={post.id}>
          {post.failureMessage}
        </p>
      ) : null}
    </div>
  );
}

/** Pure presentation surface (no hooks): renderable in tests without a DOM. */
/**
 * D-198 Milestone 3 (E-08) — the unsaved-edit confirmation.
 *
 * It is an inline, NON-modal `alertdialog` beside the apply button: the rest of
 * the page stays reachable, so `aria-modal="false"` is stated rather than implied.
 * Two things were missing before: nothing moved focus into the confirmation, and
 * Escape did nothing, so a keyboard user could neither hear it announced nor
 * dismiss it without finding the cancel button. Focus lands on «انصراف» — the
 * answer that changes nothing — and returns to the apply button afterwards.
 */
function ApplyConfirm({
  confirm,
  returnFocusTo,
}: {
  confirm: ApplyToProductConfirm;
  returnFocusTo: RefObject<HTMLButtonElement | null>;
}) {
  const nodeRef = useRef<HTMLDivElement>(null);
  // The parent re-renders with a fresh `confirm` object; keep the LATEST cancel
  // handler in a ref so the key listener installed at mount never goes stale.
  const cancelHandler = useRef(confirm.onCancel);
  useEffect(() => {
    cancelHandler.current = confirm.onCancel;
  });

  useEffect(() => {
    const node = nodeRef.current;
    node?.querySelector<HTMLButtonElement>('[data-apply-confirm-cancel]')?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      event.preventDefault();
      cancelHandler.current();
    };
    document.addEventListener('keydown', onKeyDown);
    const opener = returnFocusTo.current;
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (opener !== null && opener.isConnected) {
        opener.focus();
      }
    };
  }, [returnFocusTo]);

  return (
    <div
      ref={nodeRef}
      role="alertdialog"
      aria-modal="false"
      aria-labelledby="apply-confirm-title"
      aria-describedby="apply-confirm-body"
      className="grid gap-2 rounded-cp border border-danger/40 bg-surface p-3"
      data-apply-confirm
    >
      <p id="apply-confirm-title" className="text-cp-label font-semibold text-ink">
        ویرایش ذخیره‌نشده جایگزین می‌شود
      </p>
      <p id="apply-confirm-body" className="text-cp-body text-ink">
        این فیلدها در فرم تغییر کرده‌اند و هنوز ذخیره نشده‌اند:{' '}
        <span data-apply-confirm-fields>{confirm.fieldNames}</span>. با اعمال، متن تولیدشده جای آن‌ها
        را می‌گیرد.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={buttonClass.primary}
          data-apply-confirm-yes
          onClick={confirm.onConfirm}
        >
          با این حال اعمال کن
        </button>
        <button
          type="button"
          className={buttonClass.neutral}
          data-apply-confirm-cancel
          onClick={confirm.onCancel}
        >
          انصراف
        </button>
      </div>
    </div>
  );
}

export function CopyPreviewView({
  productTitle,
  state,
  applyToProduct,
  tone,
  onToneChange,
  onPreview,
  onCopy,
  onApply,
}: CopyPreviewViewProps) {
  const busy = state.kind === 'busy';
  const sections = state.kind === 'ready' ? sectionsFor(state.result) : [];
  // E-08 — where focus goes when the confirmation is dismissed.
  const applyButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <Card>
      <CardHeader
        title="پیش‌نمایش کپی محصول (B7)"
        description="سه کانال از بریف همین محصول در نشست ساخته می‌شود؛ فقط خواندنی، بدون ذخیره یا انتشار."
      />
      <div className="grid gap-3 p-4" data-testid="copy-preview" data-state={state.kind}>
        <p className="text-cp-caption text-ink-muted">
          بریف نشست: <span className="font-semibold text-ink">{productTitle}</span> — ورودی‌ای از این فرم
          پذیرفته نمی‌شود.
        </p>

        <div className="flex flex-col gap-1">
          <label htmlFor="copy-preview-tone" className="text-cp-label font-medium text-ink">
            لحن نوشته
          </label>
          <select
            id="copy-preview-tone"
            className={`${inputClass} sm:w-56`}
            value={tone}
            disabled={busy}
            data-tone-select
            onChange={(event) => {
              const next = COPY_PREVIEW_TONE_OPTIONS.find(
                (option) => option.value === event.target.value,
              );
              if (next !== undefined) {
                onToneChange(next.value);
              }
            }}
          >
            {COPY_PREVIEW_TONE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value} data-tone-option={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="text-cp-caption text-ink-muted">
            لحن روی هر سه کانال اعمال می‌شود؛ فقط متن عوض می‌شود، نه مشخصات محصول.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={buttonClass.primary}
            onClick={onPreview}
            disabled={busy}
            aria-busy={busy}
            data-preview-button
          >
            {busy ? 'در حال ساخت پیش‌نمایش…' : 'ساخت پیش‌نمایش سه کانال'}
          </button>
          {state.kind === 'ready' ? (
            <span className="rounded-full bg-surface-muted px-3 py-1 text-cp-caption font-semibold text-ink">
              پل تأیید شد · mock · شبکه بسته · بدون نوشتن
            </span>
          ) : null}
          {busy ? (
            <span className="text-cp-caption text-ink-muted" role="status" data-loading>
              در حال ساخت پیش‌نمایش؛ لطفاً صبر کنید…
            </span>
          ) : null}
        </div>

        {state.kind === 'idle' ? (
          <p className="text-cp-body text-ink-muted">هنوز پیش‌نمایشی ساخته نشده است.</p>
        ) : null}

        {state.kind === 'error'
          ? (() => {
              const view = failureView(state.code, state.message);
              return (
                <Banner tone={view.tone} title={view.title}>
                  <span className="cp-code" data-error-code={state.code}>
                    {state.code}
                  </span>{' '}
                  — {view.message}
                </Banner>
              );
            })()
          : null}

        {state.kind === 'ready' ? (
          <>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-cp-caption text-ink-muted sm:grid-cols-3">
              <div className="flex flex-wrap items-baseline gap-x-1">
                <dt>مدل:</dt>
                <dd className="min-w-0">
                  <span className="cp-code">{state.result.verification.model}</span>
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1">
                <dt>سیاست مسیر:</dt>
                <dd className="min-w-0">
                  <span className="cp-code">{state.result.verification.routingPolicy}</span>
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1">
                <dt>شبکه:</dt>
                <dd className="min-w-0">
                  <span className="cp-code">{state.result.verification.network}</span>
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1">
                <dt>پایگاه داده:</dt>
                <dd className="min-w-0">
                  <span className="cp-code">{state.result.verification.database}</span>
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1">
                <dt>نوشتن:</dt>
                <dd className="min-w-0">
                  <span className="cp-code">{state.result.verification.writes}</span>
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1">
                <dt>حالت:</dt>
                <dd className="min-w-0">
                  <span className="cp-code">{state.result.mode}</span>
                </dd>
              </div>
            </dl>

            {sections.map((section) => (
              <section
                key={section.id}
                className="grid gap-2 rounded-cp border border-edge p-3"
                data-channel={section.id}
              >
                <header className="flex flex-wrap items-baseline gap-2">
                  <h4 className="text-cp-label font-semibold text-ink">{section.title}</h4>
                  <span className="cp-code text-cp-caption text-ink-muted">{section.schemaId}</span>
                  <span className="text-cp-caption text-ink-muted">قرارداد: معتبر</span>
                </header>
                {section.post !== undefined ? (
                  <PostRow post={section.post} state={state} onCopy={onCopy} />
                ) : null}
                {section.fields.map((field) => (
                  <FieldRow
                    key={field.id}
                    field={field}
                    state={state}
                    onCopy={onCopy}
                    onApply={onApply}
                  />
                ))}
              </section>
            ))}

            {applyToProduct !== undefined ? (
              <div className="grid gap-2 rounded-cp border border-edge bg-surface-muted p-3">
                <button
                  ref={applyButtonRef}
                  type="button"
                  className={buttonClass.primary}
                  data-apply-product
                  disabled={
                    applyToProduct.state.kind === 'busy' || applyToProduct.confirm !== undefined
                  }
                  aria-busy={applyToProduct.state.kind === 'busy'}
                  onClick={applyToProduct.onApply}
                >
                  {applyToProduct.state.kind === 'busy' ? 'در حال اعمال…' : 'اعمال روی محصول'}
                </button>
                <p className="text-cp-caption text-ink-muted">
                  متن صفحهٔ محصول و توضیح متای سئو در همین محصول ذخیره می‌شود. قیمت، موجودی، وضعیت و
                  تصویرها تغییر نمی‌کنند.
                </p>
                {applyToProduct.confirm !== undefined ? (
                  <ApplyConfirm
                    confirm={applyToProduct.confirm}
                    returnFocusTo={applyButtonRef}
                  />
                ) : null}
                {applyToProduct.state.kind === 'done' ? (
                  <Banner tone="success" title="روی محصول اعمال شد">
                    <span data-apply-result>توضیح محصول و توضیح متا ذخیره شد؛ قیمت و موجودی دست نخورد.</span>
                  </Banner>
                ) : null}
                {applyToProduct.state.kind === 'error' ? (
                  <Banner tone="danger" title="اعمال نشد">
                    <span data-apply-error>{applyToProduct.state.message}</span>
                  </Banner>
                ) : null}
              </div>
            ) : null}

            <p className="text-cp-caption text-ink-muted">
              خروجی فقط برای بازبینی انسانی است؛ تا وقتی «اعمال روی محصول» را نزنید، نه در پایگاه داده
              نوشته شد و نه به‌صورت خودکار ذخیره یا منتشر می‌شود.
            </p>
          </>
        ) : null}
      </div>
    </Card>
  );
}

export function CopyPreviewPanel({
  productId,
  productTitle,
  onUseDescription,
  savedCopy,
  draftCopy,
  onCopyApplied,
}: {
  /** D-191 — the row the explicit "Apply to Product" click writes. */
  productId: string;
  productTitle: string;
  /** Writes the PRODUCT FORM's own state; never the database. */
  onUseDescription: (text: string) => void;
  /** D-193 — the form values as last saved. */
  savedCopy: ApplyCopyDraft;
  /** D-193 — the form values as they are now, including unsaved edits. */
  draftCopy: ApplyCopyDraft;
  /** D-193 — writes ONLY the applied fields and their saved values into the form. */
  onCopyApplied: (applied: ApplyCopyDraft) => void;
}) {
  const [state, dispatch] = useReducer(panelReducer, INITIAL_PANEL_STATE);
  const [tone, setTone] = useState<CopyPreviewTone>('luxury');
  const [applyState, setApplyState] = useState<ApplyToProductState>({ kind: 'idle' });
  const [confirmFields, setConfirmFields] = useState<ApplyCopyField[] | null>(null);
  const inFlight = useRef(false);

  async function preview() {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    // New copy invalidates the previous "applied" banner.
    setApplyState({ kind: 'idle' });
    dispatch({ type: 'preview' });
    let result: CopyPreviewResult;
    try {
      // Store the tone on the session brief first; the preview action itself
      // still takes no arguments, so product facts stay server-side.
      const toneResult = await selectCopyPreviewToneAction(tone);
      if (!toneResult.ok) {
        dispatch({ type: 'failure', code: toneResult.code, message: toneResult.message });
        inFlight.current = false;
        return;
      }
      result = await generateCopyPreviewAction();
    } catch {
      dispatch({
        type: 'failure',
        code: 'PREVIEW_UNAVAILABLE',
        message: 'ارتباط با پل محلی کپی برقرار نشد؛ هیچ پیش‌نمایشی ساخته نشد.',
      });
      inFlight.current = false;
      return;
    }
    if (result.ok) {
      dispatch({ type: 'success', result });
    } else {
      dispatch({ type: 'failure', code: result.code, message: result.message });
    }
    inFlight.current = false;
  }

  async function copy(fieldId: string, value: string) {
    const copied = await copyText(value);
    dispatch(copied ? { type: 'copied', fieldId } : { type: 'copy-failed', fieldId });
  }

  function apply(fieldId: string, value: string) {
    if (applyDraftToForm(fieldId, value, onUseDescription)) {
      dispatch({ type: 'applied', fieldId });
    }
  }

  /** The exact text the server will store, normalised with D-192's rule. */
  function nextCopy(): ApplyCopyDraft {
    if (state.kind !== 'ready') {
      return { descriptionRaw: '', metaDescription: '' };
    }
    const draft = state.result.channels.seo_copy.draft;
    return {
      descriptionRaw: sanitizeCopyText(draft.web_copy_fa ?? '') ?? '',
      metaDescription: normalizeMetaDescription(draft.meta_description_fa ?? '') ?? '',
    };
  }

  async function runApply(next: ApplyCopyDraft) {
    setConfirmFields(null);
    setApplyState({ kind: 'busy' });
    try {
      const result = await applyProductCopyAction({
        productId,
        descriptionRaw: next.descriptionRaw,
        metaDescription: next.metaDescription,
      });
      if (result.ok) {
        setApplyState({ kind: 'done' });
        // Only the applied fields move; every other unsaved edit stays.
        onCopyApplied(next);
        return;
      }
      setApplyState({ kind: 'error', message: result.message });
    } catch {
      setApplyState({
        kind: 'error',
        message: 'ارتباط با سرور برقرار نشد؛ متن اعمال نشد. دوباره تلاش کنید.',
      });
    }
  }

  function applyToProduct() {
    if (state.kind !== 'ready' || applyState.kind === 'busy' || confirmFields !== null) {
      return;
    }
    const next = nextCopy();
    // D-193 — never overwrite an unsaved manual edit without a clear yes.
    const conflicts = conflictingApplyFields({ saved: savedCopy, draft: draftCopy, next });
    if (conflicts.length > 0) {
      // The previous result banner must not claim success while we wait.
      setApplyState({ kind: 'idle' });
      setConfirmFields(conflicts);
      return;
    }
    void runApply(next);
  }

  return (
    <CopyPreviewView
      productTitle={productTitle}
      state={state}
      applyToProduct={{
        state: applyState,
        onApply: applyToProduct,
        confirm:
          confirmFields === null
            ? undefined
            : {
                fieldNames: applyFieldNames(confirmFields),
                onConfirm: () => void runApply(nextCopy()),
                onCancel: () => setConfirmFields(null),
              },
      }}
      tone={tone}
      onToneChange={(next) => {
        setTone(next);
        dispatch({ type: 'tone-changed' });
      }}
      onPreview={() => void preview()}
      onCopy={(fieldId, value) => void copy(fieldId, value)}
      onApply={apply}
    />
  );
}
