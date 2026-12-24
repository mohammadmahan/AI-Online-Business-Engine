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
  socialJobStatusLabel,
  type SocialJobDeliveryMode,
  type SocialPublishJobStatus,
} from '@/lib/social-schedule';
import { normalizeDigits } from '@/lib/validation';
import { cn } from '@/lib/utils';
import { compactInputClass } from '@/components/ui/primitives';

export const IRAN_OFFSET_MINUTES = 3 * 60 + 30;
export const MAX_PREVIEW_OCCURRENCES = 5;

export type ScheduleMode = 'now' | 'scheduled';
export type IntervalUnit = 'hours' | 'days';

// D-198 A6 — the schedule offers the same four channels the copy contract
// knows. Bale and Eitaa post through the sandbox adapters; Telegram and
// Instagram keep the canonical ledger path.
export const SCHEDULE_CHANNELS = ['TELEGRAM', 'INSTAGRAM', 'BALE', 'EITAA'] as const;
export type ScheduleChannel = (typeof SCHEDULE_CHANNELS)[number];

/** Phase 1 exercises only the exact-bundle Telegram/Instagram path. */
export const PHASE1_SCHEDULE_CHANNELS = ['TELEGRAM', 'INSTAGRAM'] as const;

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

/** The modes in display order; a surface may narrow this subset. */
export const SCHEDULE_MODES: readonly ScheduleMode[] = ['now', 'scheduled'];

export const INTERVAL_UNIT_LABELS: Record<IntervalUnit, string> = {
  hours: 'ساعت',
  days: 'روز',
};

/** One status, one colour. A badge never says "possibly sent" as success. */
export const JOB_STATUS_TONES: Record<SocialPublishJobStatus, string> = {
  PENDING: 'text-ink',
  RUNNING: 'text-warning-ink',
  COMPLETED: 'text-success-ink',
  FAILED: 'text-danger-ink',
  CANCELLED: 'text-ink-muted',
  SKIPPED_OUT_OF_STOCK: 'text-warning-ink',
  DEAD_LETTER: 'text-danger-ink',
};

/**
 * The label for one status, delivery-aware for `COMPLETED`.
 *
 * Kept as a thin re-export so every existing call site gains the distinction:
 * a mock receipt must never read «منتشر شد». A caller that has no delivery (a
 * legacy row, a filter chip) passes nothing and gets «ثبت‌شده (نامشخص)» for a
 * completion, which is the honest answer.
 */
export function jobStatusLabel(
  status: SocialPublishJobStatus,
  delivery: SocialJobDeliveryMode | null = null,
): string {
  return socialJobStatusLabel(status, delivery);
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

/** The one hint that explains why scheduling is not ready yet. */
export function scheduleApprovalProblem(input: {
  hasStaged: boolean;
  approved: boolean;
  stagedSlot: string | null;
  scheduledSlot: string | null;
}): string | null {
  if (input.scheduledSlot === null) {
    return 'زمان انتشار را انتخاب کنید.';
  }
  if (!input.hasStaged || input.stagedSlot !== input.scheduledSlot) {
    return 'برای زمان‌بندی، ابتدا «آماده‌سازی برای زمان‌بندی» را برای همین زمان بزنید.';
  }
  if (!input.approved) {
    return 'تأیید متن را تیک بزنید.';
  }
  return null;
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
  channels = SCHEDULE_CHANNELS,
  singleShot = false,
  modes = SCHEDULE_MODES,
}: {
  values: ScheduleFieldValues;
  occurrences: Date[];
  onChange: (patch: Partial<ScheduleFieldValues>) => void;
  /** Phase 1 narrows the visible options to Telegram/Instagram. */
  channels?: readonly ScheduleChannel[];
  /** Phase 1 disables recurrence until per-iteration approval exists. */
  singleShot?: boolean;
  /**
   * Which modes this surface offers. The product page can publish immediately,
   * so it keeps both; the social workspace has no immediate action, so it passes
   * `['scheduled']` and the «ارسال اکنون» option — which pointed at a button that
   * does not exist there — is simply absent.
   */
  modes?: readonly ScheduleMode[];
}) {
  const repeatCount = wholeNumber(values.repeatValue) ?? 0;
  return (
    <div className="grid gap-3" data-schedule-fields>
      {modes.length > 1 ? (
      <div className="flex flex-wrap items-center gap-3">
        {modes.map((mode) => (
          <label
            key={mode}
            className="flex min-h-12 cursor-pointer items-center gap-2 text-cp-caption font-medium text-ink"
          >
            <input
              type="radio"
              className="size-4 shrink-0 cursor-pointer accent-primary"
              name="schedule-mode"
              checked={values.mode === mode}
              onChange={() => onChange({ mode })}
              data-schedule-mode={mode}
            />
            {SCHEDULE_MODE_LABELS[mode]}
          </label>
        ))}
      </div>
      ) : null}

      {values.mode === 'scheduled' || modes.length === 1 ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
            <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
              کانال
              <select
                className={cn(compactInputClass, 'cp-code')}
                value={values.channel}
                onChange={(event) =>
                  onChange({ channel: event.target.value as ScheduleChannel })
                }
                data-schedule-channel
              >
                {channels.map((channel) => (
                  <option key={channel} value={channel}>
                    {SCHEDULE_CHANNEL_LABELS[channel]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
              تاریخ (به وقت تهران)
              <input
                type="date"
                className={cn(compactInputClass, 'cp-code')}
                value={values.date}
                onChange={(event) => onChange({ date: event.target.value })}
                data-schedule-date
              />
            </label>
            <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
              ساعت
              <input
                type="time"
                className={cn(compactInputClass, 'cp-code')}
                value={values.time}
                onChange={(event) => onChange({ time: event.target.value })}
                data-schedule-time
              />
            </label>
          </div>

          {singleShot ? (
            <p
              className="text-cp-caption text-ink-muted"
              data-schedule-single-shot
            >
              در این مرحله انتشار تلگرام و اینستاگرام یک‌باره است؛ تکرار برای این دو
              کانال غیرفعال است.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
                  تعداد تکرار (۱ تا {MAX_REPEAT_COUNT})
                  <input
                    type="number"
                    min={1}
                    max={MAX_REPEAT_COUNT}
                    className={cn(compactInputClass, 'cp-code w-24')}
                    value={values.repeatValue}
                    onChange={(event) => onChange({ repeatValue: event.target.value })}
                    data-schedule-repeat
                  />
                </label>
                <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
                  فاصلهٔ تکرار
                  <input
                    type="number"
                    min={1}
                    className={cn(compactInputClass, 'cp-code w-24')}
                    value={values.intervalValue}
                    onChange={(event) => onChange({ intervalValue: event.target.value })}
                    disabled={repeatCount <= 1}
                    data-schedule-interval
                  />
                </label>
                <label className="grid gap-1.5 text-cp-caption font-medium text-ink">
                  واحد
                  <select
                    className={cn(compactInputClass, 'cp-code')}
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
          )}
        </>
      ) : (
        <p className="text-cp-caption text-ink-muted" data-schedule-now-note>
          ارسال اکنون با دکمهٔ انتشار بالا انجام می‌شود.
        </p>
      )}
    </div>
  );
}
