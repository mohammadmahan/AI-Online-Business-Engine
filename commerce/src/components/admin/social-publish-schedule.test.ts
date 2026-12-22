import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  EMPTY_SCHEDULE_FIELDS,
  PHASE1_SCHEDULE_CHANNELS,
  SocialScheduleFields,
  formatTehranInstant,
  intervalHoursFrom,
  scheduleApprovalProblem,
  schedulePreview,
  tehranWallTimeToUtc,
  validateScheduleForm,
  wholeNumber,
  type ScheduleFieldValues,
} from '@/components/admin/social-publish-schedule';

/**
 * D-197 Phase 3 — the scheduling inputs and their preview.
 *
 * The preview the merchant sees and the body the server receives come from the
 * same two functions, so these assertions pin both.
 */

const NOW = new Date('2026-12-13T09:00:00.000Z');

function values(overrides: Partial<ScheduleFieldValues> = {}): ScheduleFieldValues {
  return {
    ...EMPTY_SCHEDULE_FIELDS,
    date: '2030-01-08',
    time: '09:00',
    ...overrides,
  };
}

describe('tehranWallTimeToUtc', () => {
  it('treats the inputs as Tehran time (UTC+03:30)', () => {
    assert.equal(
      tehranWallTimeToUtc('2030-01-08', '09:00')?.toISOString(),
      '2030-01-08T05:30:00.000Z',
    );
    assert.equal(
      tehranWallTimeToUtc('2030-01-08', '00:15')?.toISOString(),
      '2030-01-07T20:45:00.000Z',
    );
  });

  it('refuses an incomplete or impossible date', () => {
    assert.equal(tehranWallTimeToUtc('', '09:00'), null);
    assert.equal(tehranWallTimeToUtc('2030-01-08', ''), null);
    assert.equal(tehranWallTimeToUtc('2030-02-30', '09:00'), null);
    assert.equal(tehranWallTimeToUtc('2030-01-08', '24:00'), null);
  });
});

describe('interval and number parsing', () => {
  it('accepts Latin and Persian digits, refuses the rest', () => {
    assert.equal(wholeNumber('12'), 12);
    assert.equal(wholeNumber('۱۲'), 12);
    assert.equal(wholeNumber('1.5'), null);
    assert.equal(wholeNumber('-2'), null);
    assert.equal(wholeNumber(''), null);
  });

  it('converts a day interval to hours', () => {
    assert.equal(intervalHoursFrom('2', 'days'), 48);
    assert.equal(intervalHoursFrom('6', 'hours'), 6);
    assert.equal(intervalHoursFrom('x', 'days'), null);
  });
});

describe('schedulePreview', () => {
  it('lists the later iterations at the interval', () => {
    const preview = schedulePreview(
      values({ repeatValue: '3', intervalValue: '24', intervalUnit: 'hours' }),
      NOW,
    );
    assert.ok(preview);
    assert.equal(preview.start.toISOString(), '2030-01-08T05:30:00.000Z');
    assert.equal(preview.intervalHours, 24);
    assert.deepEqual(
      preview.occurrences.map((entry) => entry.toISOString()),
      ['2030-01-09T05:30:00.000Z', '2030-01-10T05:30:00.000Z'],
    );
  });

  it('converts days and caps the preview at five later times', () => {
    const preview = schedulePreview(
      values({ repeatValue: '30', intervalValue: '1', intervalUnit: 'days' }),
      NOW,
    );
    assert.ok(preview);
    assert.equal(preview.intervalHours, 24);
    assert.equal(preview.occurrences.length, 4);
  });

  it('shows no later times for a single publication', () => {
    const preview = schedulePreview(values({ repeatValue: '1' }), NOW);
    assert.ok(preview);
    assert.equal(preview.intervalHours, null);
    assert.deepEqual(preview.occurrences, []);
  });

  it('is null while the form is incomplete or invalid', () => {
    assert.equal(schedulePreview(values({ date: '' }), NOW), null);
    assert.equal(schedulePreview(values({ date: '2020-01-01' }), NOW), null);
    assert.equal(schedulePreview(values({ repeatValue: '0' }), NOW), null);
    assert.equal(
      schedulePreview(values({ repeatValue: '3', intervalValue: '0' }), NOW),
      null,
    );
    assert.equal(schedulePreview(values({ mode: 'now' }), NOW), null);
  });
});

describe('validateScheduleForm', () => {
  it('builds the single-shot body the action expects', () => {
    const result = validateScheduleForm(values({ repeatValue: '1' }), NOW);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.deepEqual(result.body, {
      channel: 'TELEGRAM',
      scheduledAt: '2030-01-08T05:30:00.000Z',
      repeatCount: 1,
      intervalHours: null,
    });
  });

  it('builds a series body with the interval in hours', () => {
    const result = validateScheduleForm(
      values({ channel: 'INSTAGRAM', repeatValue: '4', intervalValue: '2', intervalUnit: 'days' }),
      NOW,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.body.channel, 'INSTAGRAM');
    assert.equal(result.body.repeatCount, 4);
    assert.equal(result.body.intervalHours, 48);
  });

  it('refuses a past time with a field name', () => {
    const result = validateScheduleForm(values({ date: '2020-01-01' }), NOW);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.field, 'time');
    assert.match(result.message, /زمان انتشار/);
  });

  it('refuses an out-of-range repeat count and interval', () => {
    const repeat = validateScheduleForm(values({ repeatValue: '31' }), NOW);
    assert.equal(repeat.ok, false);
    if (!repeat.ok) assert.equal(repeat.field, 'repeatValue');

    const interval = validateScheduleForm(
      values({ repeatValue: '2', intervalValue: '800', intervalUnit: 'hours' }),
      NOW,
    );
    assert.equal(interval.ok, false);
    if (!interval.ok) assert.equal(interval.field, 'intervalValue');
  });
});

describe('scheduleApprovalProblem', () => {
  it('requires a chosen time, the matching staged snapshot and approval', () => {
    assert.match(
      scheduleApprovalProblem({
        hasStaged: false,
        approved: false,
        stagedSlot: null,
        scheduledSlot: null,
      }) ?? '',
      /زمان انتشار/,
    );
    assert.match(
      scheduleApprovalProblem({
        hasStaged: false,
        approved: false,
        stagedSlot: null,
        scheduledSlot: '2030-01-08T05:30:00Z',
      }) ?? '',
      /آماده‌سازی/,
    );
    assert.match(
      scheduleApprovalProblem({
        hasStaged: true,
        approved: false,
        stagedSlot: '2030-01-08T05:30:00Z',
        scheduledSlot: '2030-01-08T05:30:00Z',
      }) ?? '',
      /تأیید متن/,
    );
    assert.equal(
      scheduleApprovalProblem({
        hasStaged: true,
        approved: true,
        stagedSlot: '2030-01-08T05:30:00Z',
        scheduledSlot: '2030-01-08T05:30:00Z',
      }),
      null,
    );
  });
});

describe('SocialScheduleFields', () => {
  function render(overrides: Partial<ScheduleFieldValues> = {}) {
    return renderToStaticMarkup(
      SocialScheduleFields({
        values: values(overrides),
        occurrences: schedulePreview(values(overrides), NOW)?.occurrences ?? [],
        onChange: () => undefined,
      }),
    );
  }

  it('shows the mode toggle and the scheduled inputs', () => {
    const html = render();
    assert.match(html, /data-schedule-mode="now"/);
    assert.match(html, /data-schedule-mode="scheduled"/);
    assert.match(html, /data-schedule-date/);
    assert.match(html, /data-schedule-time/);
    assert.match(html, /data-schedule-repeat/);
    assert.match(html, /data-schedule-interval/);
    assert.match(html, /data-schedule-unit/);
    assert.equal(html.includes('ارسال اکنون'), true);
    assert.equal(html.includes('زمان‌بندی'), true);
  });

  it('shows the later dispatch times from the recurrence inputs', () => {
    const html = render({ repeatValue: '3', intervalValue: '24', intervalUnit: 'hours' });
    assert.match(html, /data-schedule-preview/);
    assert.equal((html.match(/data-schedule-occurrence/g) ?? []).length, 2);
  });

  it('hides the interval inputs for a single publication preview', () => {
    const html = render({ repeatValue: '1' });
    // The inputs stay visible but are disabled: no later time exists.
    assert.equal(html.includes('disabled="" data-schedule-interval'), true);
    assert.equal(html.includes('data-schedule-preview'), false);
  });

  it('explains that “now” uses the publish button above', () => {
    const html = render({ mode: 'now' });
    assert.match(html, /data-schedule-now-note/);
    assert.equal(html.includes('data-schedule-date'), false);
  });

  it('narrows Phase 1 to Telegram/Instagram and hides recurrence', () => {
    const html = renderToStaticMarkup(
      SocialScheduleFields({
        values: values({ repeatValue: '3', intervalValue: '24' }),
        occurrences: [],
        channels: PHASE1_SCHEDULE_CHANNELS,
        singleShot: true,
        onChange: () => undefined,
      }),
    );
    assert.equal(html.includes('data-schedule-single-shot'), true);
    assert.equal(html.includes('data-schedule-repeat'), false);
    assert.equal(html.includes('data-schedule-interval'), false);
    assert.equal(html.includes('بله'), false);
    assert.equal(html.includes('ایتا'), false);
    assert.match(html, /data-schedule-channel/);
  });
});

describe('formatTehranInstant', () => {
  it('formats a stored instant and marks an invalid one', () => {
    const first = formatTehranInstant('2030-01-08T05:30:00.000Z');
    const second = formatTehranInstant('2030-01-09T05:30:00.000Z');
    assert.notEqual(first, '—');
    assert.notEqual(first, second);
    assert.equal(formatTehranInstant('not-a-date'), '—');
  });
});
