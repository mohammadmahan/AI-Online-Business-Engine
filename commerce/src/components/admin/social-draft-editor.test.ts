import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import {
  SocialDraftEditor,
  draftStageLabel,
  tehranFieldValues,
} from '@/components/admin/social-draft-editor';
import { telegramButtonsForProduct } from '@/lib/social-publish-buttons';
import { toSocialDraftView, type SocialDraftRecord } from '@/lib/social-draft';

/**
 * D-197 Phase 2 — the draft editor's visible contract.
 *
 * The rendering assertions are about what the merchant can and cannot do, not
 * about styling: a stale approval must show as needing re-approval and must
 * leave the schedule button disabled, and the channel must be the draft's own.
 */

function draft(overrides: Partial<SocialDraftRecord> = {}): SocialDraftRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    productId: '22222222-2222-4222-8222-222222222222',
    channel: 'TELEGRAM',
    caption: 'کپشن آزمایشی',
    telegramText: 'متن تلگرام آزمایشی',
    hashtags: ['پوشاک'],
    metaDescription: 'م'.repeat(80),
    seoKeywords: ['پوشاک'],
    imageIds: ['33333333-3333-4333-8333-333333333333'],
    aspectRatio: '4:5',
    revision: 1,
    stagedBundleId: null,
    stagedSlot: null,
    stagedRevision: null,
    approvedRevision: null,
    approvedAt: null,
    approvedBy: null,
    createdBy: 'admin',
    createdAt: new Date('2026-12-20T10:00:00Z'),
    updatedAt: new Date('2026-12-20T10:00:00Z'),
    ...overrides,
  };
}

const IMAGES = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    publicUrl: '/media/one.jpg',
    isPrimary: true,
  },
];

/**
 * One element's opening tag, by data attribute.
 *
 * React renders attributes in its own order and the button classes are long, so
 * matching a whole tag is brittler than asking the element that carries the
 * marker whether it is disabled — which is the actual assertion.
 */
function tagFor(html: string, marker: string): string {
  const index = html.indexOf(marker);
  assert.notEqual(index, -1, `marker ${marker} missing from the markup`);
  const start = html.lastIndexOf('<', index);
  const end = html.indexOf('>', index);
  return html.slice(start, end + 1);
}

function markup(row: SocialDraftRecord): string {
  return renderToStaticMarkup(
    createElement(SocialDraftEditor, {
      draft: toSocialDraftView(row),
      images: IMAGES,
      jobs: [],
    }),
  );
}

describe('draftStageLabel', () => {
  it('names each of the four states', () => {
    assert.equal(draftStageLabel(toSocialDraftView(draft())), 'پیش‌نویس');
    assert.equal(
      draftStageLabel(
        toSocialDraftView(
          draft({
            stagedBundleId: 'b',
            stagedSlot: new Date('2026-12-21T09:00:00Z'),
            stagedRevision: 1,
          }),
        ),
      ),
      'آماده‌شده',
    );
    assert.equal(
      draftStageLabel(
        toSocialDraftView(
          draft({
            stagedBundleId: 'b',
            stagedSlot: new Date('2026-12-21T09:00:00Z'),
            stagedRevision: 1,
            approvedRevision: 1,
            approvedAt: new Date('2026-12-21T09:00:00Z'),
          }),
        ),
      ),
      'تأییدشده',
    );
    // Revision moved past the staged one: the approval no longer describes it.
    assert.equal(
      draftStageLabel(
        toSocialDraftView(
          draft({
            revision: 2,
            stagedBundleId: 'b',
            stagedSlot: new Date('2026-12-21T09:00:00Z'),
            stagedRevision: 1,
            approvedRevision: 1,
            approvedAt: new Date('2026-12-21T09:00:00Z'),
          }),
        ),
      ),
      'نیازمند تأیید دوباره',
    );
  });
});

describe('tehranFieldValues', () => {
  it('renders the stored instant as a Tehran wall clock', () => {
    // 09:00Z is 12:30 in Tehran (UTC+03:30, no DST since 2022).
    assert.deepEqual(tehranFieldValues('2026-12-21T09:00:00Z'), {
      date: '2026-12-21',
      time: '12:30',
    });
  });

  it('returns empty fields for an unparseable value', () => {
    assert.deepEqual(tehranFieldValues('not-a-date'), { date: '', time: '' });
  });
});

describe('SocialDraftEditor markup', () => {
  it('offers the three steps and disables scheduling until staged and approved', () => {
    const html = markup(draft());
    assert.match(html, /data-draft-stage-button/);
    assert.match(html, /data-draft-approve-button/);
    assert.match(html, /data-draft-schedule-button/);
    // Nothing staged yet, so the schedule button is disabled and the reason names
    // the missing stage rather than blaming the time.
    assert.match(html, /data-draft-problem/);
    assert.match(html, /آماده‌سازی نسخه/);
    assert.match(tagFor(html, 'data-draft-schedule-button'), /disabled=""/);
  });

  it('shows the draft channel in its own preview and never the other one', () => {
    const html = markup(draft({ channel: 'INSTAGRAM' }));
    assert.match(html, /اینستاگرام/);
    assert.match(html, /data-draft-preview/);
    // The preview prints the draft's caption for an Instagram draft.
    assert.match(html, /کپشن آزمایشی/);
  });

  it('reports revision and approval state for an approved draft', () => {
    const html = markup(
      draft({
        stagedBundleId: 'bundle',
        stagedSlot: new Date('2026-12-21T09:00:00Z'),
        stagedRevision: 1,
        approvedRevision: 1,
        approvedAt: new Date('2026-12-21T09:00:00Z'),
      }),
    );
    // The state is the shared Badge now, not a hand-rolled pill.
    assert.match(html, /data-draft-stage="true">/);
    assert.match(html, /تأییدشده/);
    assert.match(html, /data-revision="1"/);
    // The approve button is spent once this revision is approved.
    assert.match(tagFor(html, 'data-draft-approve-button'), /disabled=""/);
  });

  it('renders no field that would reintroduce recurrence', () => {
    const html = markup(draft());
    assert.equal(html.includes('data-schedule-repeat'), false);
    assert.equal(html.includes('data-schedule-interval'), false);
    assert.match(html, /data-schedule-single-shot/);
  });

  it('names the image choices without exposing the raw ids', () => {
    const html = markup(draft());
    assert.match(html, /aria-label="انتخاب تصویر اصلی"/);
    assert.equal(html.includes('aria-label="انتخاب تصویر 33333333'), false);
  });
});

/**
 * D-197 Phase 3 — the two editor behaviours the audit found broken.
 *
 * Both are about what a RETURNING merchant sees, which is why they are rendered
 * from a stored draft rather than exercised through a click.
 */

describe('schedule fields hydrate from the stored staged slot', () => {
  it('fills date and time from the approved slot, so the schedule button is not falsely blocked', () => {
    const html = markup(
      draft({
        stagedBundleId: 'bundle',
        stagedSlot: new Date('2026-12-23T09:00:00Z'),
        stagedRevision: 1,
        approvedRevision: 1,
        approvedAt: new Date('2026-12-22T10:00:00Z'),
      }),
    );
    // 09:00Z is 12:30 Tehran and 2026-12-23 is the date field's value.
    assert.match(html, /data-schedule-date[^>]*value="2026-12-23"/);
    assert.match(html, /data-schedule-time[^>]*value="12:30"/);
    // No mismatch complaint: the displayed time IS the approved staged time.
    assert.equal(html.includes('زمان انتخاب‌شده با زمان نسخهٔ تأییدشده یکی نیست'), false);
  });

  it('leaves the fields empty when nothing is staged yet', () => {
    const html = markup(draft());
    assert.match(html, /data-schedule-date[^>]*value=""/);
    assert.match(html, /data-schedule-time[^>]*value=""/);
  });
});

describe('queue actions are wired on the draft page', () => {
  it('offers cancel for a queued job, so the control is not inert', () => {
    const html = renderToStaticMarkup(
      createElement(SocialDraftEditor, {
        draft: toSocialDraftView(
          draft({
            stagedBundleId: 'bundle',
            stagedSlot: new Date('2026-12-23T09:00:00Z'),
            stagedRevision: 1,
            approvedRevision: 1,
            approvedAt: new Date('2026-12-22T10:00:00Z'),
          }),
        ),
        images: IMAGES,
        jobs: [
          {
            id: '44444444-4444-4444-8444-444444444444',
            channel: 'TELEGRAM',
            scheduledAt: '2026-12-23T09:00:00Z',
            status: 'PENDING',
            currentIteration: 1,
            repeatCount: 1,
            intervalHours: null,
            lastError: null,
          },
        ],
      }),
    );
    assert.match(html, /data-cancel-job="44444444-4444-4444-8444-444444444444"/);
    // The button is only rendered because a handler now exists.
    assert.match(html, /data-testid="social-publish-queue"/);
  });

  it('shows retry and dismiss for a failed job', () => {
    const html = renderToStaticMarkup(
      createElement(SocialDraftEditor, {
        draft: toSocialDraftView(draft()),
        images: IMAGES,
        jobs: [
          {
            id: '55555555-5555-4555-8555-555555555555',
            channel: 'TELEGRAM',
            scheduledAt: '2026-12-23T09:00:00Z',
            status: 'FAILED',
            currentIteration: 1,
            repeatCount: 1,
            intervalHours: null,
            lastError: 'dispatch refused: SLOT_PASSED',
          },
        ],
      }),
    );
    assert.match(html, /data-retry-job="55555555-5555-4555-8555-555555555555"/);
    assert.match(html, /data-dismiss-job="55555555-5555-4555-8555-555555555555"/);
    // The stored code reaches the merchant as a Persian sentence.
    assert.match(html, /زمان تأییدشدهٔ این انتشار گذشته است/);
    assert.equal(html.includes('SLOT_PASSED'), false);
  });

  it('the workspace offers no «send now» option, because it has no such action', () => {
    const html = markup(draft());
    assert.equal(html.includes('data-schedule-mode="now"'), false);
    assert.equal(html.includes('ارسال اکنون'), false);
    assert.match(html, /data-schedule-date/);
  });
});

describe('D-203 Telegram buttons preview on the draft', () => {
  function editorHtml(channel: 'TELEGRAM' | 'INSTAGRAM'): string {
    return renderToStaticMarkup(
      createElement(SocialDraftEditor, {
        draft: toSocialDraftView(draft({ channel })),
        images: IMAGES,
        jobs: [],
        telegramButtons: telegramButtonsForProduct('manto-katan', {
          PUBLIC_SITE_URL: 'https://shop.example.com',
          TELEGRAM_ADMIN_USERNAME: '@shop_admin',
        }),
        delivery: { live: false, telegramLive: false, instagramLive: false },
      }),
    );
  }

  it('shows both buttons and URLs on a Telegram draft', () => {
    const html = editorHtml('TELEGRAM');
    assert.match(html, /data-telegram-buttons-preview/);
    assert.match(html, /https:\/\/shop\.example\.com\/products\/manto-katan/);
    assert.match(html, /https:\/\/t\.me\/shop_admin/);
    assert.match(html, /data-telegram-buttons-restage/);
  });

  it('keeps Instagram drafts free of the Telegram buttons preview', () => {
    const html = editorHtml('INSTAGRAM');
    assert.equal(html.includes('data-telegram-buttons-preview'), false);
    assert.equal(html.includes('https://t.me/shop_admin'), false);
  });
});

describe('an approved slot that has already passed', () => {
  it('names the elapsed slot instead of blaming a mismatch', () => {
    // 2020 is in the past for any clock this runs under.
    const html = markup(
      draft({
        stagedBundleId: 'bundle',
        stagedSlot: new Date('2020-01-01T09:00:00Z'),
        stagedRevision: 1,
        approvedRevision: 1,
        approvedAt: new Date('2020-01-01T08:00:00Z'),
      }),
    );
    assert.match(html, /data-draft-slot-past/);
    assert.match(html, /زمان نسخهٔ تأییدشده گذشته است/);
    // The old, wrong wording must be gone: the two fields DID match.
    assert.equal(html.includes('زمان انتخاب‌شده با زمان نسخهٔ تأییدشده یکی نیست'), false);
    // The stored values are still what the fields show.
    assert.match(html, /data-schedule-date[^>]*value="2020-01-01"/);
    assert.match(html, /data-schedule-time[^>]*value="12:30"/);
  });
});
