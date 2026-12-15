/**
 * D-197 Phase 3 — the scheduling controls' rules and markup.
 *
 * Pure and client-safe: no server import, no database, no network. The same
 * module is used by the panel, by the queue and by the component tests, so the
 * preview and the submitted body can never disagree.
 *
 * Timezone: Iran uses UTC+03:30 all year and has no daylight saving since 2022,
 * so a wall-clock value from the date and time inputs is converted with that
 * fixed offset. The server stores UTC (`timestamptz`) and the display formats
 * Tehran time again.
 */

import {
  MAX_INTERVAL_HOURS,
  MAX_REPEAT_COUNT,
  MIN_INTERVAL_HOURS,
  MIN_SCHEDULE_LEAD_MS,
  SOCIAL_PUBLISH_JOB_STATUS_LABELS,
  type SocialPublishJobStatus,
} from '@/lib/social-schedule';
import { normalizeDigits } from '@/lib/validation';

export const IRAN_OFFSET_MINUTES = 3 * 60 + 30;
export const MAX_PREVIEW_OCCURRENCES = 5;

export type ScheduleMode = 'now' | 'scheduled';
export type IntervalUnit = 'hours' | 'days';

// D-198 A6 — the schedule offers the same four channels the copy contract
// knows. Bale and Eitaa post through the sandbox adapters; Telegram and
// Instagram keep the canonical ledger path.
export const SCHEDULE_CHANNELS = ['TELEGRAM', 'INSTAGRAM', 'BALE', 'EITAA'] as const;
export type ScheduleChannel = (typeof SCHEDULE_CHANNELS)[number];

export const SCHEDULE_CHANNEL_LABELS: Record<ScheduleChannel, string> = {
  TELEGRAM: 'تلگرام',
  INSTAGRAM: 'اینستاگرام',
  BALE: 'بله',
  EITAA: 'ایتا',
};

export const SCHEDULE_MODE_LABELS: Record<ScheduleMode, string> = {
  now: 'ارسال اکنون',
  scheduled: 'زمان‌بندی',
};

export const INTERVAL_UNIT_LABELS: Record<IntervalUnit, string> = {
  hours: 'ساعت',
  days: 'روز',
};

/** One status, one colour. A badge never says "possibly sent" as success. */
export const JOB_STATUS_TONES: Record<SocialPublishJobStatus, string> = {
  PENDING: 'text-ink',
  RUNNING: 'text-warning',
  COMPLETED: 'text-success',
  FAILED: 'text-danger',
  CANCELLED: 'text-ink-muted',
  SKIPPED_OUT_OF_STOCK: 'text-warning',
  DEAD_LETTER: 'text-danger',
};

export function jobStatusLabel(status: SocialPublishJobStatus): string {
  return SOCIAL_PUBLISH_JOB_STATUS_LABELS[status];
}

export interface ScheduleFieldValues {
  mode: ScheduleMode;
  channel: ScheduleChannel;
  /** `YYYY-MM-DD`, interpreted as Tehran wall time (UTC+03:30). */
  date: string;
  /** `HH:mm`, interpreted as Tehran wall time (UTC+03:30). */
  time: string;
  repeatValue: string;
  intervalValue: string;
  intervalUnit: IntervalUnit;
}

export const EMPTY_SCHEDULE_FIELDS: ScheduleFieldValues = {
  mode: 'scheduled',
  channel: 'TELEGRAM',
  date: '',
  time: '',
  repeatValue: '1',
  intervalValue: '24',
  intervalUnit: 'hours',
};

function toLatinDigits(value: string): string {
  return normalizeDigits(value).trim();
}

/** A positive whole number from an input, or `null` for anything else. */
export function wholeNumber(value: string): number | null {
  const text = toLatinDigits(value);
  if (!/^\d+$/.test(text)) {
    return null;
  }
  const parsed = Number(text);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/**
 * Tehran wall clock → UTC instant, or `null` for an unparseable value.
 *
 * Not a `Date` parse of a local string: the browser's own timezone must not
 * decide when a post is sent.
 */
export function tehranWallTimeToUtc(date: string, time: string): Date | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (dateMatch === null || timeMatch === null) {
    return null;
  }
  const year = Number(dateMatch[1] ?? '0');
  const month = Number(dateMatch[2] ?? '0');
  const day = Number(dateMatch[3] ?? '0');
  const hours = Number(timeMatch[1] ?? '0');
  const minutes = Number(timeMatch[2] ?? '0');
  if (month < 1 || month > 12 || day < 1 || day > 31 || hours > 23 || minutes > 59) {
    return null;
  }
  const utcMs = Date.UTC(year, month - 1, day, hours, minutes) - IRAN_OFFSET_MINUTES * 60_000;
  const instant = new Date(utcMs);
  // Reject a date the calendar does not have (2026-02-30 normalises to March).
  const tehran = new Date(utcMs + IRAN_OFFSET_MINUTES * 60_000);
  if (
    tehran.getUTCFullYear() !== year ||
    tehran.getUTCMonth() !== month - 1 ||
    tehran.getUTCDate() !== day
  ) {
    return null;
  }
  return instant;
}

/** The interval in hours, or `null` when the value is not a whole number. */
export function intervalHoursFrom(
  value: string,
  unit: IntervalUnit,
): number | null {
  const parsed = wholeNumber(value);
  if (parsed === null) {
    return null;
  }
  return unit === 'days' ? parsed * 24 : parsed;
}

export interface SchedulePreview {
  start: Date;
  repeatCount: number;
  intervalHours: number | null;
  /** Later iterations only, capped for display. */
  occurrences: Date[];
}

/** The next dispatch instants the merchant will see before confirming. */
export function schedulePreview(
  values: ScheduleFieldValues,
  now: Date = new Date(),
): SchedulePreview | null {
  if (values.mode !== 'scheduled') {
    return null;
  }
  const start = tehranWallTimeToUtc(values.date, values.time);
  if (start === null || start.getTime() < now.getTime() + MIN_SCHEDULE_LEAD_MS) {
    return null;
  }
  const repeatCount = wholeNumber(values.repeatValue) ?? 0;
  if (repeatCount < 1 || repeatCount > MAX_REPEAT_COUNT) {
    return null;
  }
  if (repeatCount === 1) {
    return { start, repeatCount, intervalHours: null, occurrences: [] };
  }
  const intervalHours = intervalHoursFrom(values.intervalValue, values.intervalUnit);
  if (
    intervalHours === null ||
    intervalHours < MIN_INTERVAL_HOURS ||
    intervalHours > MAX_INTERVAL_HOURS
  ) {
    return null;
  }
  const occurrences: Date[] = [];
  for (let index = 1; index < Math.min(repeatCount, MAX_PREVIEW_OCCURRENCES); index += 1) {
    occurrences.push(new Date(start.getTime() + intervalHours * 3_600_000 * index));
  }
  return { start, repeatCount, intervalHours, occurrences };
}

export type ScheduleFormResult =
  | {
      ok: true;
      body: {
        channel: ScheduleChannel;
        scheduledAt: string;
        repeatCount: number;
        intervalHours: number | null;
      };
    }
  | { ok: false; message: string; field: keyof ScheduleFieldValues };

/**
 * The exact body the panel sends. Refuses instead of guessing, the same rules
 * the server and the database apply (D-197 §1).
 */
export function validateScheduleForm(
  values: ScheduleFieldValues,
  now: Date = new Date(),
): ScheduleFormResult {
  const start = tehranWallTimeToUtc(values.date, values.time);
  if (start === null) {
    return { ok: false, field: 'date', message: 'تاریخ و ساعت انتشار را انتخاب کنید.' };
  }
  if (start.getTime() < now.getTime() + MIN_SCHEDULE_LEAD_MS) {
    return {
      ok: false,
      field: 'time',
      message: 'زمان انتشار باید دست‌کم یک دقیقه بعد از اکنون باشد.',
    };
  }
  const repeatCount = wholeNumber(values.repeatValue);
  if (repeatCount === null || repeatCount < 1 || repeatCount > MAX_REPEAT_COUNT) {
    return {
      ok: false,
      field: 'repeatValue',
      message: `تعداد تکرار باید عددی بین ۱ تا ${MAX_REPEAT_COUNT} باشد.`,
    };
  }
  if (repeatCount === 1) {
    return {
      ok: true,
      body: {
        channel: values.channel,
        scheduledAt: start.toISOString(),
        repeatCount,
        intervalHours: null,
      },
    };
  }
  const intervalHours = intervalHoursFrom(values.intervalValue, values.intervalUnit);
  if (
    intervalHours === null ||
    intervalHours < MIN_INTERVAL_HOURS ||
    intervalHours > MAX_INTERVAL_HOURS
  ) {
    return {
      ok: false,
      field: 'intervalValue',
      message: `فاصلهٔ تکرار باید بین ${MIN_INTERVAL_HOURS} تا ${MAX_INTERVAL_HOURS} ساعت باشد.`,
    };
  }
  return {
    ok: true,
    body: {
      channel: values.channel,
      scheduledAt: start.toISOString(),
      repeatCount,
      intervalHours,
    },
  };
}

const TEHRAN_FORMAT = new Intl.DateTimeFormat('fa-IR', {
  timeZone: 'Asia/Tehran',
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** A stored instant as Tehran wall time, for the preview and the queue. */
export function formatTehranInstant(instant: Date | string): string {
  const value = typeof instant === 'string' ? new Date(instant) : instant;
  if (Number.isNaN(value.getTime())) {
    return '—';
  }
  return TEHRAN_FORMAT.format(value);
}

/**
 * The scheduling inputs, presentational only.
 *
 * Kept out of the panel so a component test can render the real fields without
 * a browser, a session or a server action.
 */
export function SocialScheduleFields({
  values,
  occurrences,
  onChange,
}: {
  values: ScheduleFieldValues;
  occurrences: Date[];
  onChange: (patch: Partial<ScheduleFieldValues>) => void;
}) {
  const repeatCount = wholeNumber(values.repeatValue) ?? 0;
  return (
    <div className="grid gap-3" data-schedule-fields>
      <div className="flex flex-wrap items-center gap-3">
        {(Object.keys(SCHEDULE_MODE_LABELS) as ScheduleMode[]).map((mode) => (
          <label key={mode} className="flex min-h-11 cursor-pointer items-center gap-2 text-cp-caption text-ink">
            <input
              type="radio"
              className="size-4 accent-ink"
              name="schedule-mode"
              checked={values.mode === mode}
              onChange={() => onChange({ mode })}
              data-schedule-mode={mode}
            />
            {SCHEDULE_MODE_LABELS[mode]}
          </label>
        ))}
      </div>

      {values.mode === 'scheduled' ? (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-cp-caption text-ink">
              کانال
              <select
                className="cp-target cp-code rounded-cp border border-edge-strong bg-surface p-2"
                value={values.channel}
                onChange={(event) =>
                  onChange({ channel: event.target.value as ScheduleChannel })
                }
                data-schedule-channel
              >
                {SCHEDULE_CHANNELS.map((channel) => (
                  <option key={channel} value={channel}>
                    {SCHEDULE_CHANNEL_LABELS[channel]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-cp-caption text-ink">
              تاریخ (به وقت تهران)
              <input
                type="date"
                className="cp-target cp-code rounded-cp border border-edge-strong bg-surface p-2"
                value={values.date}
                onChange={(event) => onChange({ date: event.target.value })}
                data-schedule-date
              />
            </label>
            <label className="grid gap-1 text-cp-caption text-ink">
              ساعت
              <input
                type="time"
                className="cp-target cp-code rounded-cp border border-edge-strong bg-surface p-2"
                value={values.time}
                onChange={(event) => onChange({ time: event.target.value })}
                data-schedule-time
              />
            </label>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-cp-caption text-ink">
              تعداد تکرار (۱ تا {MAX_REPEAT_COUNT})
              <input
                type="number"
                min={1}
                max={MAX_REPEAT_COUNT}
                className="cp-target cp-code w-24 rounded-cp border border-edge-strong bg-surface p-2"
                value={values.repeatValue}
                onChange={(event) => onChange({ repeatValue: event.target.value })}
                data-schedule-repeat
              />
            </label>
            <label className="grid gap-1 text-cp-caption text-ink">
              فاصلهٔ تکرار
              <input
                type="number"
                min={1}
                className="cp-target cp-code w-24 rounded-cp border border-edge-strong bg-surface p-2 disabled:opacity-50"
                value={values.intervalValue}
                onChange={(event) => onChange({ intervalValue: event.target.value })}
                disabled={repeatCount <= 1}
                data-schedule-interval
              />
            </label>
            <label className="grid gap-1 text-cp-caption text-ink">
              واحد
              <select
                className="cp-target cp-code rounded-cp border border-edge-strong bg-surface p-2 disabled:opacity-50"
                value={values.intervalUnit}
                onChange={(event) =>
                  onChange({ intervalUnit: event.target.value as IntervalUnit })
                }
                disabled={repeatCount <= 1}
                data-schedule-unit
              >
                {(Object.keys(INTERVAL_UNIT_LABELS) as IntervalUnit[]).map((unit) => (
                  <option key={unit} value={unit}>
                    {INTERVAL_UNIT_LABELS[unit]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {occurrences.length > 0 ? (
            <div className="grid gap-1" data-schedule-preview>
              <span className="text-cp-caption text-ink-muted">زمان‌های بعدی:</span>
              <ul className="grid gap-1">
                {occurrences.map((occurrence) => (
                  <li
                    key={occurrence.toISOString()}
                    className="text-cp-caption text-ink"
                    data-schedule-occurrence
                  >
                    {formatTehranInstant(occurrence)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : (
        <p className="text-cp-caption text-ink-muted" data-schedule-now-note>
          ارسال اکنون با دکمهٔ انتشار بالا انجام می‌شود.
        </p>
      )}
    </div>
  );
}
