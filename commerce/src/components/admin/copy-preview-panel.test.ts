import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import {
  COPY_PREVIEW_TONE_OPTIONS,
  INITIAL_PANEL_STATE,
  SOCIAL_POST_IDS,
  applyDraftToForm,
  applyFieldNames,
  applyTargetFor,
  conflictingApplyFields,
  copyText,
  failureView,
  panelReducer,
  sectionsFor,
  socialPostTexts,
  type PanelState,
} from '@/components/admin/copy-preview-model';
import { buildSocialPosts } from '@/lib/social-copy';
import { CopyPreviewView } from '@/components/admin/copy-preview-panel';
import type { CopyPreviewSuccess } from '@/components/admin/copy-preview-model';
import { COPY_PREVIEW_TONES, type CopyPreviewFailureCode } from '@/server/ai/copy-preview';

/**
 * B7 Step 3 — merchant copy-preview UI.
 *
 * The view is pure and rendered with `react-dom/server`, so channel sections,
 * per-field copy buttons, the single transfer button and every error state are
 * asserted against real markup without adding a test dependency. Interaction
 * rules (repeat guard, apply-on-click only) are asserted on the exported reducer
 * and helper, which are the only paths the component uses.
 */

const RESULT: CopyPreviewSuccess = {
  ok: true,
  mode: 'dry-run',
  persisted: false,
  brief: {
    productId: 'p-1',
    title: 'مانتو پاییزی',
    fabricType: 'کرپ',
    season: 'پاییز',
    notes: '',
    tone: 'luxury',
  },
  verification: {
    provider: 'mock',
    model: 'mock-1',
    routingPolicy: 'mock-only',
    network: 'sealed',
    database: 'not-connected',
    writes: 'none',
  },
  channels: {
    instagram_caption: {
      taskType: 'generate_caption',
      schemaId: 'caption_proposal.v1',
      templateId: 'fashion_instagram_caption',
      schemaValid: true,
      provider: 'mock',
      model: 'mock-1',
      draft: { caption_fa: 'کپشن آزمایشی', hashtags: ['#پاییز', '#پوشاک'], alt_text: 'تصویر آزمایشی' },
    },
    telegram_announcement: {
      taskType: 'fashion_telegram_announcement',
      schemaId: 'telegram_announcement.v1',
      templateId: 'fashion_telegram_announcement',
      schemaValid: true,
      provider: 'mock',
      model: 'mock-1',
      draft: { announcement_fa: 'اطلاعیهٔ آزمایشی', hashtags: ['#پاییز'], cta_fa: 'پیام دهید' },
      renderedText: 'اطلاعیهٔ آزمایشی\n\n#پاییز',
      renderedChars: 24,
      channelCap: 4096,
    },
    seo_copy: {
      taskType: 'fashion_seo_copy',
      schemaId: 'seo_copy.v1',
      templateId: 'fashion_seo_copy',
      schemaValid: true,
      provider: 'mock',
      model: 'mock-1',
      draft: {
        meta_description_fa: 'متای آزمایشی',
        web_copy_fa: 'متن صفحهٔ آزمایشی',
        seo_keywords: ['مانتو', 'کرپ'],
        rationale: 'دلیل آزمایشی',
      },
      metaDescriptionChars: 12,
    },
  },
};

const READY: PanelState = { kind: 'ready', result: RESULT, copied: null, copyError: null, applied: null };

function render(state: PanelState, tone: CopyPreviewSuccess['brief']['tone'] = 'luxury'): string {
  return renderToStaticMarkup(
    createElement(CopyPreviewView, {
      productTitle: 'مانتو پاییزی',
      state,
      tone,
      onToneChange: () => undefined,
      onPreview: () => undefined,
      onCopy: () => undefined,
      onApply: () => undefined,
    }),
  );
}

function count(markup: string, pattern: RegExp): number {
  return (markup.match(pattern) ?? []).length;
}

function renderWithApply(
  state: PanelState,
  applyToProduct: {
    state: { kind: 'idle' | 'busy' | 'done' | 'error'; message?: string };
    onApply: () => void;
    confirm?: { fieldNames: string; onConfirm: () => void; onCancel: () => void };
  },
): string {
  return renderToStaticMarkup(
    createElement(CopyPreviewView, {
      productTitle: 'مانتو پاییزی',
      state,
      applyToProduct,
      tone: 'luxury',
      onToneChange: () => undefined,
      onPreview: () => undefined,
      onCopy: () => undefined,
      onApply: () => undefined,
    }),
  );
}

describe('copy preview — apply to product (D-191)', () => {
  it('renders the explicit apply button only for a ready preview with a target', () => {
    assert.equal(count(render(READY), /data-apply-product/g), 0);
    const markup = renderWithApply(READY, { state: { kind: 'idle' }, onApply: () => undefined });
    assert.equal(count(markup, /data-apply-product/g), 1);
    assert.ok(markup.includes('اعمال روی محصول'));
    assert.ok(markup.includes('قیمت، موجودی، وضعیت'));
  });

  it('disables the button while saving and reports done and error states', () => {
    const busy = renderWithApply(READY, { state: { kind: 'busy' }, onApply: () => undefined });
    assert.ok(busy.includes('در حال اعمال…'));
    assert.match(busy, /data-apply-product[^>]*disabled=""/);

    const done = renderWithApply(READY, { state: { kind: 'done' }, onApply: () => undefined });
    assert.ok(done.includes('روی محصول اعمال شد'));
    assert.ok(done.includes('data-apply-result'));

    const failed = renderWithApply(READY, {
      state: { kind: 'error', message: 'محصول مورد نظر پیدا نشد.' },
      onApply: () => undefined,
    });
    assert.ok(failed.includes('اعمال نشد'));
    assert.ok(failed.includes('محصول مورد نظر پیدا نشد.'));
  });
});

describe('copy preview — apply over unsaved edits (D-193)', () => {
  const saved = { descriptionRaw: 'متن ذخیره‌شده', metaDescription: 'متای ذخیره‌شده' };
  const next = { descriptionRaw: 'متن تازه', metaDescription: 'متای تازه' };

  it('applies directly when the form matches the saved values', () => {
    assert.deepEqual(conflictingApplyFields({ saved, draft: saved, next }), []);
  });

  it('names only the fields whose unsaved edit the apply would replace', () => {
    assert.deepEqual(
      conflictingApplyFields({
        saved,
        draft: { descriptionRaw: 'ویرایش من', metaDescription: saved.metaDescription },
        next,
      }),
      ['descriptionRaw'],
    );
    assert.deepEqual(
      conflictingApplyFields({
        saved,
        draft: { descriptionRaw: saved.descriptionRaw, metaDescription: 'ویرایش متا' },
        next,
      }),
      ['metaDescription'],
    );
    assert.deepEqual(
      conflictingApplyFields({
        saved,
        draft: { descriptionRaw: 'ویرایش من', metaDescription: 'ویرایش متا' },
        next,
      }),
      ['descriptionRaw', 'metaDescription'],
    );
    assert.equal(
      applyFieldNames(['descriptionRaw', 'metaDescription']),
      '«توضیح محصول» و «توضیح متا (SEO)»',
    );
  });

  it('does not warn about an edit the generated text already matches', () => {
    assert.deepEqual(
      conflictingApplyFields({
        saved,
        draft: { descriptionRaw: 'متن تازه', metaDescription: saved.metaDescription },
        next,
      }),
      [],
    );
    assert.deepEqual(
      conflictingApplyFields({
        saved,
        draft: { descriptionRaw: saved.descriptionRaw, metaDescription: 'متای تازه' },
        next,
      }),
      [],
    );
  });

  it('renders no confirmation until one is waiting', () => {
    const markup = renderWithApply(READY, { state: { kind: 'idle' }, onApply: () => undefined });
    assert.equal(count(markup, /data-apply-confirm(?![a-z-])/g), 0);
  });

  it('renders the Persian confirmation with the affected fields and both choices', () => {
    const markup = renderWithApply(READY, {
      state: { kind: 'idle' },
      onApply: () => undefined,
      confirm: {
        fieldNames: applyFieldNames(['descriptionRaw', 'metaDescription']),
        onConfirm: () => undefined,
        onCancel: () => undefined,
      },
    });
    assert.ok(markup.includes('data-apply-confirm'));
    assert.ok(markup.includes('role="alertdialog"'));
    assert.ok(markup.includes('ویرایش ذخیره‌نشده جایگزین می‌شود'));
    assert.ok(markup.includes('«توضیح محصول» و «توضیح متا (SEO)»'));
    assert.ok(markup.includes('data-apply-confirm-yes'));
    assert.ok(markup.includes('با این حال اعمال کن'));
    assert.ok(markup.includes('data-apply-confirm-cancel'));
    assert.ok(markup.includes('انصراف'));
    // The confirmation blocks a second apply until it is answered.
    assert.match(markup, /data-apply-product[^>]*disabled=""/);
    assert.equal(count(markup, /<form/g), 0);
  });
});

describe('copy preview — channel sections', () => {
  it('produces three separate sections in reading order', () => {
    const sections = sectionsFor(RESULT);
    assert.deepEqual(
      sections.map((section) => section.id),
      ['seo_copy', 'instagram_caption', 'telegram_announcement'],
    );
    assert.deepEqual(
      sections.map((section) => section.title),
      ['متن سایت (سئو)', 'کپشن اینستاگرام', 'اطلاعیهٔ تلگرام'],
    );
    assert.deepEqual(
      sections.map((section) => section.schemaId),
      ['seo_copy.v1', 'caption_proposal.v1', 'telegram_announcement.v1'],
    );
  });

  it('renders each channel with its own values and heading', () => {
    const markup = render(READY);
    assert.ok(markup.includes('data-channel="seo_copy"'));
    assert.ok(markup.includes('data-channel="instagram_caption"'));
    assert.ok(markup.includes('data-channel="telegram_announcement"'));
    assert.ok(markup.includes('متن سایت (سئو)'));
    assert.ok(markup.includes('کپشن اینستاگرام'));
    assert.ok(markup.includes('اطلاعیهٔ تلگرام'));
    assert.ok(markup.includes('متن صفحهٔ آزمایشی'));
    assert.ok(markup.includes('کپشن آزمایشی'));
    assert.ok(markup.includes('اطلاعیهٔ آزمایشی'));
    assert.ok(markup.includes('متای آزمایشی'));
  });

  it('drops an empty optional field instead of rendering a blank copy target', () => {
    const withoutCta = sectionsFor({
      ...RESULT,
      channels: {
        ...RESULT.channels,
        telegram_announcement: {
          ...RESULT.channels.telegram_announcement,
          draft: { announcement_fa: 'اطلاعیه', hashtags: [], cta_fa: '' },
          renderedText: '',
        },
      },
    });
    const telegram = withoutCta[2];
    assert.deepEqual(
      telegram?.fields.map((field) => field.id),
      ['telegram_announcement.announcement_fa'],
    );
  });
});

describe('copy preview — ready social posts (B7 social preview)', () => {
  it('shows the formatter output verbatim for both channels', () => {
    const texts = socialPostTexts(RESULT);
    const expected = buildSocialPosts({
      instagram_caption: RESULT.channels.instagram_caption,
      telegram_announcement: RESULT.channels.telegram_announcement,
    });
    assert.equal(texts.instagram, expected.find((post) => post.channel === 'INSTAGRAM')?.content);
    assert.equal(texts.telegram, expected.find((post) => post.channel === 'TELEGRAM')?.content);
    assert.equal(texts.instagram, 'کپشن آزمایشی\n\n#پاییز #پوشاک');
    // Telegram keeps the engine's own rendered body, untouched.
    assert.equal(texts.telegram, RESULT.channels.telegram_announcement.renderedText);

    const sections = sectionsFor(RESULT);
    assert.equal(sections[1]?.post?.id, SOCIAL_POST_IDS.instagram);
    assert.equal(sections[1]?.post?.value, texts.instagram);
    assert.equal(sections[2]?.post?.id, SOCIAL_POST_IDS.telegram);
    assert.equal(sections[2]?.post?.value, texts.telegram);
    assert.equal(sections[0]?.post, undefined, 'the SEO section has no social post block');
  });

  it('renders one post block with its own copy button per social channel', () => {
    const markup = render(READY);
    assert.equal(count(markup, /data-post-field=/g), 2);
    assert.equal(count(markup, /data-copy-post=/g), 2);
    assert.ok(markup.includes(`data-post-field="${SOCIAL_POST_IDS.instagram}"`));
    assert.ok(markup.includes(`data-post-field="${SOCIAL_POST_IDS.telegram}"`));
    assert.ok(markup.includes('متن آمادهٔ اینستاگرام (کپشن + هشتگ)'));
    assert.ok(markup.includes('متن آمادهٔ تلگرام'));
    assert.ok(markup.includes('کپی متن آماده'));
    assert.ok(markup.includes('کپشن آزمایشی\n\n#پاییز #پوشاک'));
    // A ready post is copy-only: it can never write the product form.
    assert.equal(applyTargetFor(SOCIAL_POST_IDS.instagram), null);
    assert.equal(applyTargetFor(SOCIAL_POST_IDS.telegram), null);
    assert.equal(count(markup, /data-apply-field=/g), 1);
  });

  it('reports copy success and failure separately for each channel', () => {
    const copied = render({ ...READY, copied: SOCIAL_POST_IDS.instagram });
    assert.ok(copied.includes('متن آمادهٔ اینستاگرام کپی شد.'));
    assert.ok(!copied.includes('متن آمادهٔ تلگرام کپی شد.'));

    const failed = render({ ...READY, copyError: SOCIAL_POST_IDS.telegram });
    assert.ok(failed.includes('کپی متن تلگرام ممکن نشد؛ متن را دستی انتخاب کنید.'));
    assert.ok(!failed.includes('کپی متن اینستاگرام ممکن نشد'));
  });

  it('copies exactly the formatter text for the selected tone', async () => {
    const written: string[] = [];
    const clipboard = {
      writeText: async (text: string) => {
        written.push(text);
      },
    };
    const texts = socialPostTexts(RESULT);
    assert.equal(await copyText(texts.instagram, clipboard), true);
    assert.equal(await copyText(texts.telegram, clipboard), true);
    assert.deepEqual(written, ['کپشن آزمایشی\n\n#پاییز #پوشاک', 'اطلاعیهٔ آزمایشی\n\n#پاییز']);
  });

  it('omits a channel post block when its formatter text is empty', () => {
    const result: CopyPreviewSuccess = {
      ...RESULT,
      channels: {
        ...RESULT.channels,
        instagram_caption: {
          ...RESULT.channels.instagram_caption,
          draft: { caption_fa: '   ', hashtags: [] },
        },
      },
    };
    const sections = sectionsFor(result);
    assert.equal(sections[1]?.post, undefined);
    assert.ok(sections[2]?.post !== undefined);
    const markup = renderToStaticMarkup(
      createElement(CopyPreviewView, {
        productTitle: 'مانتو پاییزی',
        state: { ...READY, result },
        tone: 'luxury',
        onToneChange: () => undefined,
        onPreview: () => undefined,
        onCopy: () => undefined,
        onApply: () => undefined,
      }),
    );
    assert.equal(count(markup, /data-post-field=/g), 1);
    assert.ok(markup.includes('data-channel="instagram_caption"'), 'the raw draft still renders');
  });
});

describe('copy preview — tone selector', () => {
  it('offers exactly the five renderer tones, with promo and minimal', () => {
    assert.deepEqual(
      COPY_PREVIEW_TONE_OPTIONS.map((option) => option.value),
      [...COPY_PREVIEW_TONES],
    );
    assert.deepEqual(
      COPY_PREVIEW_TONE_OPTIONS.map((option) => option.label),
      ['لوکس', 'روزمره', 'مدروز', 'پیشنهاد ویژه', 'مینیمال'],
    );
    const markup = render(READY);
    assert.equal(count(markup, /data-tone-option=/g), 5);
    for (const option of COPY_PREVIEW_TONE_OPTIONS) {
      assert.ok(markup.includes(`data-tone-option="${option.value}"`), option.value);
      assert.ok(markup.includes(option.label), option.value);
    }
    assert.ok(markup.includes('data-tone-select'));
    assert.ok(markup.includes('لحن نوشته'));
  });

  it('shows the selected tone and disables the selector while a request runs', () => {
    const promo = render(READY, 'promo');
    assert.ok(promo.includes('data-tone-option="promo" selected=""'));
    const minimal = render(READY, 'minimal');
    assert.ok(minimal.includes('data-tone-option="minimal" selected=""'));
    assert.ok(render({ kind: 'busy' }, 'minimal').includes('disabled=""'));
  });

  it('clears a stale preview when the tone changes', () => {
    const changed = panelReducer(READY, { type: 'tone-changed' });
    assert.equal(changed.kind, 'idle');
    assert.equal(render(changed).includes('data-copy-field='), false);
    assert.equal(render(changed).includes('هنوز پیش‌نمایشی ساخته نشده است'), true);
    const busy = panelReducer(INITIAL_PANEL_STATE, { type: 'preview' });
    assert.equal(panelReducer(busy, { type: 'tone-changed' }), busy);
  });
});

describe('copy preview — copy buttons', () => {
  it('renders one copy button per generated text field', () => {
    const markup = render(READY);
    const fields = sectionsFor(RESULT).flatMap((section) => section.fields);
    assert.equal(count(markup, /data-copy-field=/g), fields.length);
    for (const field of fields) {
      assert.ok(markup.includes(`data-copy-field="${field.id}"`), field.id);
    }
    assert.equal(count(markup, /<button[^>]*type="button"/g), count(markup, /<button /g));
  });

  it('reports copy success and failure per field', () => {
    const copied = render({ ...READY, copied: 'seo_copy.web_copy_fa' });
    assert.ok(copied.includes('کپی شد'));
    const failed = render({ ...READY, copyError: 'instagram_caption.caption_fa' });
    assert.ok(failed.includes('کپی نشد'));
  });

  it('copyText writes the exact field text and never throws', async () => {
    const written: string[] = [];
    const clipboard = {
      writeText: async (text: string) => {
        written.push(text);
      },
    };
    assert.equal(await copyText('کپشن آزمایشی', clipboard), true);
    assert.deepEqual(written, ['کپشن آزمایشی']);
    assert.equal(await copyText('', clipboard), false);
    assert.equal(await copyText('x', { writeText: async () => Promise.reject(new Error('denied')) }), false);
    assert.equal(await copyText('x', null), false);
  });
});

describe('copy preview — transfer into the product form', () => {
  it('offers «استفاده در فرم محصول» only for the supported SEO body field', () => {
    const markup = render(READY);
    assert.equal(count(markup, /data-apply-field=/g), 1);
    assert.ok(markup.includes('data-apply-field="seo_copy.web_copy_fa"'));
    assert.ok(markup.includes('استفاده در فرم محصول'));
    assert.equal(applyTargetFor('seo_copy.web_copy_fa'), 'descriptionRaw');
    for (const fieldId of [
      'seo_copy.meta_description_fa',
      'seo_copy.seo_keywords',
      'seo_copy.rationale',
      'instagram_caption.caption_fa',
      'instagram_caption.alt_text',
      'instagram_caption.hashtags',
      'telegram_announcement.announcement_fa',
      'telegram_announcement.cta_fa',
      'telegram_announcement.hashtags',
      'telegram_announcement.rendered_text',
    ]) {
      assert.equal(applyTargetFor(fieldId), null, fieldId);
    }
  });

  it('writes form state only when the click handler is invoked', () => {
    const applied: string[] = [];
    const apply = (text: string) => {
      applied.push(text);
    };

    // Generation alone transfers nothing: the reducer cannot apply.
    const ready = panelReducer(panelReducer(INITIAL_PANEL_STATE, { type: 'preview' }), {
      type: 'success',
      result: RESULT,
    });
    assert.equal(ready.kind, 'ready');
    assert.deepEqual(applied, []);

    assert.equal(applyDraftToForm('instagram_caption.caption_fa', 'کپشن آزمایشی', apply), false);
    assert.equal(applyDraftToForm('seo_copy.meta_description_fa', 'متای آزمایشی', apply), false);
    assert.deepEqual(applied, []);

    assert.equal(applyDraftToForm('seo_copy.web_copy_fa', 'متن صفحهٔ آزمایشی', apply), true);
    assert.deepEqual(applied, ['متن صفحهٔ آزمایشی']);
  });

  it('refuses an empty body and marks the applied field', () => {
    const applied: string[] = [];
    assert.equal(applyDraftToForm('seo_copy.web_copy_fa', '   ', (text) => applied.push(text)), false);
    assert.deepEqual(applied, []);
    const state = panelReducer(READY, { type: 'applied', fieldId: 'seo_copy.web_copy_fa' });
    assert.equal(state.kind === 'ready' ? state.applied : null, 'seo_copy.web_copy_fa');
    assert.ok(render(state).includes('در فرم قرار گرفت'));
  });
});

describe('copy preview — no automatic save or submit', () => {
  it('renders no form and no submit control of its own', () => {
    const markup = render(READY);
    assert.equal(count(markup, /<form/g), 0);
    assert.equal(count(markup, /type="submit"/g), 0);
    assert.ok(!markup.includes('ذخیرهٔ تغییرات'));
  });

  it('states explicitly that applying only fills the form', () => {
    const markup = render(READY);
    assert.ok(markup.includes('ذخیره، انتشار یا ارسال خودکار انجام نمی‌شود'));
    assert.ok(markup.includes('در پایگاه داده نوشته شد'));
  });
});

describe('copy preview — loading, repeat protection and errors', () => {
  it('disables the preview button and shows the Persian loading state', () => {
    const markup = render({ kind: 'busy' });
    assert.ok(markup.includes('data-state="busy"'));
    assert.ok(markup.includes('disabled=""'));
    assert.ok(markup.includes('در حال ساخت پیش‌نمایش…'));
    assert.ok(markup.includes('در حال ساخت پیش‌نمایش؛ لطفاً صبر کنید…'));
  });

  it('ignores repeated preview actions while a request is running', () => {
    const busy = panelReducer(INITIAL_PANEL_STATE, { type: 'preview' });
    assert.equal(busy.kind, 'busy');
    const again = panelReducer(busy, { type: 'preview' });
    assert.equal(again, busy);
    const lateSuccess = panelReducer(again, { type: 'success', result: RESULT });
    assert.equal(lateSuccess.kind, 'ready');
    assert.equal(panelReducer(INITIAL_PANEL_STATE, { type: 'success', result: RESULT }).kind, 'idle');
  });

  it('shows a Persian state for every failure code', () => {
    const codes: CopyPreviewFailureCode[] = [
      'UNAUTHORIZED',
      'NO_BRIEF',
      'PREVIEW_TIMEOUT',
      'PREVIEW_INVALID_OUTPUT',
      'PREVIEW_TOO_LARGE',
      'PREVIEW_UNAVAILABLE',
      'PREVIEW_FAILED',
      'INVALID_TONE',
    ];
    for (const code of codes) {
      const view = failureView(code, 'SERVER_DETAIL');
      assert.ok(view.title.length > 0, code);
      assert.ok(view.message.length > 0, code);
      const markup = render({ kind: 'error', code, message: 'SERVER_DETAIL' });
      assert.ok(markup.includes(`data-error-code="${code}"`), code);
      assert.ok(markup.includes(view.title), code);
      assert.equal(count(markup, /data-copy-field=/g), 0, code);
      assert.equal(count(markup, /data-apply-field=/g), 0, code);
    }
    assert.ok(render({ kind: 'error', code: 'UNAUTHORIZED', message: '' }).includes('نشست مدیر معتبر نیست'));
    assert.ok(failureView('PREVIEW_FAILED', 'پل محلی کپی رد کرد').message.includes('پل محلی کپی رد کرد'));
    assert.ok(failureView('PREVIEW_FAILED', '   ').message.includes('ناموفق'));
  });
});

describe('copy preview — verification semantics', () => {
  it('renders every verification fact as a dt/dd pair inside the dl', () => {
    const markup = render(READY);

    assert.equal(count(markup, /<dl/g), 1);
    assert.equal(count(markup, /<dt>/g), 6);
    assert.equal(count(markup, /<dd/g), 6);
    for (const label of ['مدل:', 'سیاست مسیر:', 'شبکه:', 'پایگاه داده:', 'نوشتن:', 'حالت:']) {
      assert.ok(markup.includes(`<dt>${label}</dt>`), label);
    }
    assert.ok(markup.includes('<span class="cp-code">mock-1</span>'));
  });
});
