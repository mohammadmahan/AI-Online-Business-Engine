'use client';

import { Bot, Check, Copy, Sparkles } from 'lucide-react';
import { useState } from 'react';

import {
  Badge,
  Banner,
  Card,
  CardHeader,
  Field,
  buttonClass,
  inputClass,
} from '@/components/ui/primitives';
import {
  generateAssistantCopyAction,
  generateDeterministicAssistantCopyAction,
  loadAssistantProductBriefAction,
} from '@/server/actions/assistant';
import { applyProductCopyAction } from '@/server/actions/copy-preview';
import type { AssistantChannel, AssistantResult } from '@/server/ai/assistant';
import type { CopyPreviewResult, CopyPreviewTone } from '@/server/ai/copy-preview';
import {
  COPY_PREVIEW_TONE_OPTIONS,
  copyText,
  sectionsFor,
} from '@/components/admin/copy-preview-model';

/**
 * D-176 / D-190 — the merchant AI copy assistant.
 *
 * Two engines, one brief:
 *  - DETERMINISTIC (default): the B7 local renderer, five tones, three channels
 *    in one run. Offline, no model, no network. This is the mode that works when
 *    Ollama is stopped.
 *  - BRIDGE (optional): one channel through the loopback Ollama bridge. If the
 *    bridge is offline the server action re-renders that channel with the
 *    deterministic engine, so the merchant still gets copy.
 *
 * Neither path writes, saves, publishes or sends anything.
 */

const CHANNELS: Array<{ value: AssistantChannel; label: string }> = [
  { value: 'seo_copy', label: 'متن سئو و صفحهٔ محصول' },
  { value: 'instagram_caption', label: 'کپشن اینستاگرام' },
  { value: 'telegram_announcement', label: 'اطلاعیهٔ تلگرام' },
];

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function list(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function CopyButton({ fieldId, value }: { fieldId: string; value: string }) {
  const [label, setLabel] = useState('کپی');
  const copied = label === 'کپی شد';
  return (
    <button
      type="button"
      className={buttonClass.neutral}
      data-copy-field={fieldId}
      onClick={() => {
        void copyText(value).then((ok) => setLabel(ok ? 'کپی شد' : 'کپی نشد'));
      }}
    >
      {copied ? (
        <Check aria-hidden="true" size={13} strokeWidth={1.6} />
      ) : (
        <Copy aria-hidden="true" size={13} strokeWidth={1.6} />
      )}
      {label}
    </button>
  );
}

export function AssistantConsole({ products }: { products: Array<{ id: string; title: string }> }) {
  const [productId, setProductId] = useState('');
  const [title, setTitle] = useState('');
  const [fabricType, setFabricType] = useState('');
  const [season, setSeason] = useState('');
  const [notes, setNotes] = useState('');
  const [tone, setTone] = useState<CopyPreviewTone>('luxury');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copy, setCopy] = useState<CopyPreviewResult | null>(null);
  const [channel, setChannel] = useState<AssistantChannel>('seo_copy');
  const [proposal, setProposal] = useState<AssistantResult | null>(null);
  const [applyState, setApplyState] = useState<{ kind: 'idle' | 'busy' | 'done' | 'error'; message?: string }>({
    kind: 'idle',
  });

  const brief = { productId, title, fabricType, season, notes, tone };

  async function pickProduct(id: string) {
    setProductId(id);
    setNotice(null);
    if (id === '') {
      return;
    }
    const loaded = await loadAssistantProductBriefAction(id);
    if (!loaded.ok) {
      setNotice(loaded.message);
      return;
    }
    setTitle(loaded.brief.title);
    setFabricType(loaded.brief.fabricType);
    setSeason(loaded.brief.season);
    setNotice('مشخصات محصول بارگذاری شد؛ می‌توانید پیش از ساخت، متن‌ها را اصلاح کنید.');
  }

  async function generateThree() {
    setBusy(true);
    setNotice(null);
    setCopy(null);
    setApplyState({ kind: 'idle' });
    try {
      setCopy(await generateDeterministicAssistantCopyAction(brief));
    } catch {
      setCopy({
        ok: false,
        code: 'PREVIEW_UNAVAILABLE',
        message: 'ارتباط با موتور قطعی B7 برقرار نشد؛ هیچ متنی ساخته نشد.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function applyToProduct() {
    if (copy === null || !copy.ok || productId === '' || applyState.kind === 'busy') {
      return;
    }
    const draft = copy.channels.seo_copy.draft;
    setApplyState({ kind: 'busy' });
    try {
      const result = await applyProductCopyAction({
        productId,
        descriptionRaw: draft.web_copy_fa ?? '',
        metaDescription: draft.meta_description_fa ?? '',
      });
      setApplyState(result.ok ? { kind: 'done' } : { kind: 'error', message: result.message });
    } catch {
      setApplyState({
        kind: 'error',
        message: 'ارتباط با سرور برقرار نشد؛ متن اعمال نشد. دوباره تلاش کنید.',
      });
    }
  }

  async function generateOne() {
    setBusy(true);
    setNotice(null);
    setProposal(null);
    try {
      setProposal(
        await generateAssistantCopyAction({
          channel,
          title,
          fabricType,
          season,
          notes,
          tone,
        }),
      );
    } catch {
      setProposal({
        ok: false,
        code: 'AI_UNAVAILABLE',
        message: 'دستیار هوش مصنوعی در دسترس نیست؛ هیچ پیشنهادی ساخته نشد.',
      });
    } finally {
      setBusy(false);
    }
  }

  const single = proposal?.ok ? proposal.proposal : null;
  const sections = copy?.ok ? sectionsFor(copy) : [];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start">
      <Card>
        <CardHeader
          title="مشخصات محصول"
          description="یک محصول را انتخاب کنید یا مشخصات را دستی بنویسید؛ دادهٔ مشتری، سفارش، تلفن یا نشانی پذیرفته نمی‌شود."
          action={
            <Badge tone="neutral">
              <Bot aria-hidden="true" size={13} strokeWidth={1.6} />
              دستیار
            </Badge>
          }
        />
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void generateThree();
          }}
        >
          <div className="rounded-cp border border-edge bg-canvas p-3">
            <Field label="انتخاب از محصولات (اختیاری)" htmlFor="assistant-product">
              <select
                id="assistant-product"
                className={inputClass}
                value={productId}
                onChange={(event) => void pickProduct(event.target.value)}
                data-product-select
              >
                <option value="">— ورود دستی مشخصات —</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.title}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="عنوان محصول" htmlFor="assistant-title">
            <input
              id="assistant-title"
              className={inputClass}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={200}
              required
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="جنس پارچه" htmlFor="assistant-fabric">
              <input
                id="assistant-fabric"
                className={inputClass}
                value={fabricType}
                onChange={(event) => setFabricType(event.target.value)}
                maxLength={60}
                required
              />
            </Field>
            <Field label="فصل" htmlFor="assistant-season">
              <input
                id="assistant-season"
                className={inputClass}
                value={season}
                onChange={(event) => setSeason(event.target.value)}
                maxLength={40}
                required
              />
            </Field>
          </div>

          <Field label="یادداشت فروشنده (اختیاری)" htmlFor="assistant-notes">
            <textarea
              id="assistant-notes"
              className={inputClass}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              maxLength={1000}
            />
          </Field>

          <Field label="لحن نوشته" htmlFor="assistant-tone">
            <select
              id="assistant-tone"
              className={inputClass}
              value={tone}
              onChange={(event) => setTone(event.target.value as CopyPreviewTone)}
              data-assistant-tone
            >
              {COPY_PREVIEW_TONE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid gap-3 rounded-cp border border-edge bg-canvas p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="success">
                <Sparkles aria-hidden="true" size={12} strokeWidth={1.6} />
                موتور قطعی B7
              </Badge>
              <span className="text-cp-caption text-ink-muted">آفلاین · سه‌کاناله · فقط خواندنی</span>
            </div>
            <button
              type="submit"
              className={buttonClass.primary}
              disabled={busy}
              data-deterministic-button
            >
              {busy ? 'در حال ساخت…' : 'ساخت کپی سه‌کاناله (قطعی، آفلاین)'}
            </button>
            <p className="text-cp-caption leading-relaxed text-ink-muted">
              موتور قطعی B7 همین لحن را روی هر سه کانال اعمال می‌کند؛ فقط خواندنی، بدون ذخیره یا
              انتشار.
            </p>
          </div>

          <div className="grid gap-3 border-t border-edge pt-4">
            <Field label="یا یک کانال از پل هوش مصنوعی محلی" htmlFor="assistant-channel">
              <select
                id="assistant-channel"
                className={inputClass}
                value={channel}
                onChange={(event) => setChannel(event.target.value as AssistantChannel)}
              >
                {CHANNELS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>
            <button
              type="button"
              className={buttonClass.neutral}
              disabled={busy}
              onClick={() => void generateOne()}
              data-bridge-button
            >
              ساخت پیشنهاد تک‌کاناله
            </button>
            <p className="text-cp-caption leading-relaxed text-ink-muted">
              اگر پل محلی خاموش باشد، همان کانال با موتور قطعی B7 ساخته می‌شود؛ خطای «موتور آماده
              نیست» نمایش داده نمی‌شود.
            </p>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader
          title="متن‌های پیشنهادی"
          description="خروجی فقط برای بازبینی است؛ هیچ نوشتنی در پایگاه داده یا کانال انتشار انجام نمی‌شود."
          action={<Badge tone="neutral">فقط بازبینی</Badge>}
        />
        <div className="grid gap-4">
          {notice !== null ? (
            <p
              className="rounded-cp border border-edge bg-canvas p-3 text-cp-caption leading-relaxed text-ink-muted"
              data-notice
              role="status"
            >
              {notice}
            </p>
          ) : null}

          {copy === null ? (
            <p className="rounded-cp border border-dashed border-edge-strong bg-surface-muted p-4 text-cp-label text-ink-muted">
              هنوز متن سه‌کاناله‌ای ساخته نشده است.
            </p>
          ) : !copy.ok ? (
            <Banner tone="warning" title="متنی ساخته نشد">
              <span className="cp-code" data-error-code={copy.code}>
                {copy.code}
              </span>{' '}
              — {copy.message}
            </Banner>
          ) : (
            <div className="grid gap-3" data-deterministic-result>
              <div className="flex flex-wrap items-center gap-2 rounded-cp border border-edge bg-canvas p-3 text-cp-caption text-ink-muted">
                <Badge tone="success">B7 قطعی</Badge>
                <span>
                  مدل: <span className="cp-code">{copy.verification.model}</span>
                </span>
                <span>
                  شبکه: <span className="cp-code">{copy.verification.network}</span>
                </span>
                <span>
                  نوشتن: <span className="cp-code">{copy.verification.writes}</span>
                </span>
              </div>
              {sections.map((section) => (
                <section
                  key={section.id}
                  className="overflow-hidden rounded-cp border border-edge"
                  data-channel={section.id}
                >
                  <header className="border-b border-edge bg-canvas px-3 py-2">
                    <h4 className="text-cp-label font-semibold text-ink">{section.title}</h4>
                  </header>
                  <div className="grid gap-3 p-3">
                    {section.fields.map((field) => (
                      <div key={field.id} className="grid gap-1.5" data-field={field.id}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-cp-caption font-semibold text-ink-muted">
                            {field.label}
                          </span>
                          <CopyButton fieldId={field.id} value={field.value} />
                        </div>
                        <p className="whitespace-pre-wrap rounded-cp border border-edge bg-surface p-2.5 text-cp-body leading-relaxed text-ink">
                          {field.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              {productId !== '' ? (
                <div className="grid gap-2 rounded-cp border border-edge bg-surface-muted p-3">
                  <button
                    type="button"
                    className={buttonClass.primary}
                    data-apply-product
                    disabled={applyState.kind === 'busy'}
                    aria-busy={applyState.kind === 'busy'}
                    onClick={() => void applyToProduct()}
                  >
                    {applyState.kind === 'busy' ? 'در حال اعمال…' : 'اعمال روی محصول'}
                  </button>
                  <p className="text-cp-caption leading-relaxed text-ink-muted">
                    متن صفحهٔ محصول و توضیح متای سئو روی محصول انتخاب‌شده ذخیره می‌شود. قیمت، موجودی و
                    وضعیت تغییر نمی‌کنند.
                  </p>
                  {applyState.kind === 'done' ? (
                    <Banner tone="success" title="روی محصول اعمال شد">
                      <span data-apply-result>
                        توضیح محصول و توضیح متا ذخیره شد؛ قیمت و موجودی دست نخورد.
                      </span>
                    </Banner>
                  ) : null}
                  {applyState.kind === 'error' ? (
                    <Banner tone="danger" title="اعمال نشد">
                      <span data-apply-error>{applyState.message}</span>
                    </Banner>
                  ) : null}
                </div>
              ) : (
                <p className="rounded-cp border border-dashed border-edge-strong bg-surface-muted p-3 text-cp-caption text-ink-muted">
                  برای «اعمال روی محصول»، اول یک محصول را از فهرست انتخاب کنید.
                </p>
              )}
              <p className="text-cp-caption leading-relaxed text-ink-muted">
                اعداد و ادعاهای متن از مشخصات همین بریف ساخته شده‌اند؛ بازبینی انسانی الزامی است.
              </p>
            </div>
          )}

          {proposal === null ? null : !proposal.ok ? (
            <Banner tone="warning" title="پیشنهادی ساخته نشد">
              <span className="cp-code" data-error-code={proposal.code}>
                {proposal.code}
              </span>{' '}
              — {proposal.message}
            </Banner>
          ) : (
            <div className="grid gap-3 border-t border-edge pt-4" data-bridge-result>
              <div className="flex flex-wrap items-center gap-2 text-cp-caption text-ink-muted">
                <Badge tone="neutral">پیشنهاد پل محلی</Badge>
                <span>
                  ارائه‌دهنده: <span className="cp-code">{proposal.provider}</span>
                </span>
                {proposal.model ? (
                  <span>
                    مدل: <span className="cp-code">{proposal.model}</span>
                  </span>
                ) : null}
                <span>حالت: dry-run</span>
              </div>
              {proposal.channel === 'seo_copy' ? (
                <>
                  <h3 className="text-cp-label font-semibold text-ink">توضیح متا</h3>
                  <p className="rounded-cp border border-edge bg-canvas p-3 text-cp-body leading-relaxed text-ink">
                    {text(single?.meta_description_fa)}
                  </p>
                  <h3 className="text-cp-label font-semibold text-ink">متن صفحه</h3>
                  <p className="whitespace-pre-wrap rounded-cp border border-edge bg-canvas p-3 text-cp-body leading-relaxed text-ink">
                    {text(single?.web_copy_fa)}
                  </p>
                  <h3 className="text-cp-label font-semibold text-ink">کلیدواژه‌ها</h3>
                  <p className="text-cp-body text-ink">{list(single?.seo_keywords).join('، ')}</p>
                </>
              ) : proposal.channel === 'instagram_caption' ? (
                <>
                  <h3 className="text-cp-label font-semibold text-ink">کپشن</h3>
                  <p className="whitespace-pre-wrap rounded-cp border border-edge bg-canvas p-3 text-cp-body leading-relaxed text-ink">
                    {text(single?.caption_fa)}
                  </p>
                  <h3 className="text-cp-label font-semibold text-ink">هشتگ‌ها</h3>
                  <p className="text-cp-body text-ink">{list(single?.hashtags).join(' ')}</p>
                </>
              ) : (
                <>
                  <h3 className="text-cp-label font-semibold text-ink">اطلاعیه</h3>
                  <p className="whitespace-pre-wrap rounded-cp border border-edge bg-canvas p-3 text-cp-body leading-relaxed text-ink">
                    {text(single?.announcement_fa)}
                  </p>
                  <h3 className="text-cp-label font-semibold text-ink">هشتگ‌ها</h3>
                  <p className="text-cp-body text-ink">{list(single?.hashtags).join(' ')}</p>
                </>
              )}
              {proposal.warnings.length > 0 ? (
                <Banner tone="warning" title="هشدار موتور">
                  {proposal.warnings.join(' · ')}
                </Banner>
              ) : null}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
