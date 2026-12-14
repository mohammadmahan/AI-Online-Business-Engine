/**
 * D-198 C7 — the creative variation engine for captions.
 *
 * One product posted three times with the same words is a duplicate, not an
 * advertisement. This module rotates the ANGLE of the caption across a
 * publication chain, deterministically:
 *
 *   iteration 1 → FEATURE   (fabric, quality, care)
 *   iteration 2 → STYLING   (season, occasion, how to wear it)
 *   iteration 3 → SCARCITY  (new arrival, limited stock, don't wait)
 *   iteration 4 → FEATURE   (a full cycle later; never two in a row)
 *
 * There is no randomness and no model call: `variantIndexForIteration` is the
 * only input, so the same job chains always produce the same captions and a
 * retried send repeats the text it already had instead of a fresh variant.
 *
 * Freshness is honest: the three angles produce three different texts for one
 * product. A chain longer than three cycles back to the first angle, which is
 * why the stored job keeps `current_iteration` — the merchant can see the cycle.
 */

import { formatToman } from '@/lib/format';

export const CAPTION_ANGLES = ['FEATURE', 'STYLING', 'SCARCITY'] as const;
export type CaptionAngle = (typeof CAPTION_ANGLES)[number];

export const CAPTION_ANGLE_LABELS: Record<CaptionAngle, string> = {
  FEATURE: 'ویژگی و کیفیت',
  STYLING: 'استایل و موقعیت',
  SCARCITY: 'محدودیت و بازگشت موجودی',
};

/** The product facts a caption may use. Every field is optional but the title. */
export interface CaptionProductInput {
  title: string;
  fabricType?: string | null;
  season?: string | null;
  careInstructions?: string | null;
  priceToman?: number | null;
  /** A stocked variant exists; drives the scarcity wording. */
  inStock?: boolean;
  purchaseUrl?: string | null;
  hashtags?: string[];
}

export interface CaptionVariant {
  angle: CaptionAngle;
  /** 0-based position in the cycle. */
  index: number;
  text: string;
  chars: number;
}

/** The angle for a 1-based iteration: always the same angle for the same number. */
export function variantIndexForIteration(iteration: number): number {
  const value = Number.isInteger(iteration) && iteration > 0 ? iteration : 1;
  return (value - 1) % CAPTION_ANGLES.length;
}

export function angleForIteration(iteration: number): CaptionAngle {
  return CAPTION_ANGLES[variantIndexForIteration(iteration)]!;
}

/** The iteration AFTER this one, so a preview can show what comes next. */
export function nextAngle(currentIteration: number): CaptionAngle {
  return angleForIteration(currentIteration + 1);
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

function priceLine(input: CaptionProductInput): string {
  return typeof input.priceToman === 'number' && Number.isFinite(input.priceToman) && input.priceToman > 0
    ? `قیمت: ${formatToman(input.priceToman)} تومان`
    : '';
}

function featureBody(input: CaptionProductInput): string {
  const title = clean(input.title);
  const fabric = clean(input.fabricType);
  const care = clean(input.careInstructions);
  return [
    `${title} با کیفیت دوخت فروشگاه؛ انتخابی که هر روز می‌پوشید.`,
    fabric === '' ? '' : `جنس: ${fabric}`,
    care === '' ? '' : `نگهداری: ${care}`,
    priceLine(input),
  ]
    .filter((line) => line !== '')
    .join('\n');
}

function stylingBody(input: CaptionProductInput): string {
  const title = clean(input.title);
  const season = clean(input.season);
  const when = season === '' ? 'هر روز و هر موقعیت' : `${season}`;
  return [
    `${title} را چطور بپوشیم؟`,
    `برای ${when}؛ با شلوار ساده و کیف کوچک، یک استایل کامل و راحت.`,
    priceLine(input),
  ]
    .filter((line) => line !== '')
    .join('\n');
}

function scarcityBody(input: CaptionProductInput): string {
  const title = clean(input.title);
  return [
    input.inStock === false
      ? `${title} فعلاً تمام شده است؛ به‌زودی بازمی‌گردد.`
      : `${title} تازه رسید و موجودی محدود است.`,
    input.inStock === false
      ? 'برای اطلاع از بازگشت موجودی، فروشگاه را دنبال کنید.'
      : 'پیش از تمام‌شدن سایزها سفارش دهید.',
    priceLine(input),
  ]
    .filter((line) => line !== '')
    .join('\n');
}

const BODY_BUILDERS: Record<CaptionAngle, (input: CaptionProductInput) => string> = {
  FEATURE: featureBody,
  STYLING: stylingBody,
  SCARCITY: scarcityBody,
};

function hashtagLine(input: CaptionProductInput): string {
  const tags = (input.hashtags ?? [])
    .map((tag) => clean(tag))
    .filter((tag) => tag.startsWith('#') && tag.length > 1)
    .slice(0, 10);
  return tags.join(' ');
}

/** Build the caption for one angle. Deterministic for the same input. */
export function buildCaptionVariant(input: CaptionProductInput, index: number): CaptionVariant {
  const normalised = Number.isInteger(index) ? ((index % CAPTION_ANGLES.length) + CAPTION_ANGLES.length) % CAPTION_ANGLES.length : 0;
  const angle = CAPTION_ANGLES[normalised]!;
  const url = clean(input.purchaseUrl);
  const parts = [
    BODY_BUILDERS[angle](input),
    url === '' ? '' : `خرید: ${url}`,
    hashtagLine(input),
  ].filter((part) => part !== '');
  const text = parts.join('\n\n');
  return { angle, index: normalised, text, chars: text.length };
}

/** The whole cycle, for the admin preview (three cards, always in this order). */
export function buildCaptionVariants(input: CaptionProductInput): CaptionVariant[] {
  return CAPTION_ANGLES.map((_, index) => buildCaptionVariant(input, index));
}

/**
 * The caption a scheduled iteration sends. Iteration 1 is the first angle, so a
 * chain of N posts walks the cycle in order and no two neighbour iterations
 * share an angle.
 */
export function captionForIteration(input: CaptionProductInput, iteration: number): CaptionVariant {
  return buildCaptionVariant(input, variantIndexForIteration(iteration));
}

/** True when two captions would read as the same post (whitespace-insensitive). */
export function isDuplicateCaption(left: string, right: string): boolean {
  return clean(left) === clean(right);
}

/**
 * Rotate a chain's angle after a successful send: the same rule as
 * `variantIndexForIteration`, expressed for the caller that tracks a cycle.
 */
export function nextVariantIndex(currentIndex: number): number {
  const value = Number.isInteger(currentIndex) && currentIndex >= 0 ? currentIndex : 0;
  return (value + 1) % CAPTION_ANGLES.length;
}
