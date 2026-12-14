import type { VariantPayload } from '@/contracts/catalog';

/**
 * D-198 C5 — the owner-approved fashion vocabulary (D-031 / D-032).
 *
 * The variant matrix used to accept ANY string as a size or a colour name, so
 * one product could say «مشکی» and the next «سیاه», and the catalog filters,
 * the size chart and the social copy all disagreed about what exists. The
 * owner already approved this vocabulary (25 colours with SKU codes, three size
 * families with codes); this module is that decision as DATA, and it is the
 * only place a size or a colour name is accepted from now on.
 *
 * What it deliberately does NOT do: it never rewrites an existing row. Variants
 * stored before this rule are not re-validated (a product edit and an inventory
 * edit do not resubmit them), so a merchant's history keeps working while every
 * NEW matrix is approved vocabulary only.
 *
 * Codes are exposed because D-032 approved them and a future SKU builder needs
 * them; nothing here assigns a code on its own, and no alias or equivalence is
 * invented (D-031 §4–§5, D-032 §4).
 */

export interface ApprovedColor {
  /** The canonical Persian display term (D-031 §4). */
  name: string;
  /** The owner-approved SKU code (D-032 §1). */
  code: string;
}

/** D-032 §1 — order follows the D-031 colour list. */
export const APPROVED_COLORS: ApprovedColor[] = [
  { name: 'مشکی', code: 'BK' },
  { name: 'سفید', code: 'WHT' },
  { name: 'طوسی', code: 'GRY' },
  { name: 'ذغالی', code: 'CHR' },
  { name: 'طوسی روشن', code: 'GY1' },
  { name: 'کرم', code: 'CRM' },
  { name: 'بژ', code: 'BEG' },
  { name: 'قهوه‌ای', code: 'BRN' },
  { name: 'نسکافه‌ای', code: 'NCF' },
  { name: 'سرمه‌ای', code: 'NVY' },
  { name: 'آبی', code: 'BU' },
  { name: 'آبی روشن', code: 'BU1' },
  { name: 'آبی نفتی', code: 'PTB' },
  { name: 'سبز', code: 'GRN' },
  { name: 'سبز زیتونی', code: 'VGR' },
  { name: 'سبز تیره', code: 'DGN' },
  { name: 'قرمز', code: 'RED' },
  { name: 'زرشکی', code: 'BRG' },
  { name: 'صورتی', code: 'PNK' },
  { name: 'صورتی روشن', code: 'PK1' },
  { name: 'بنفش', code: 'PRP' },
  { name: 'نارنجی', code: 'RNG' },
  { name: 'زرد', code: 'YW' },
  { name: 'خاکی', code: 'KHK' },
  { name: 'شتری', code: 'CAM' },
];

export interface SizeFamily {
  key: 'alpha' | 'numeric' | 'pants';
  label: string;
  sizes: string[];
}

function range(from: number, to: number, step: number): string[] {
  const values: string[] = [];
  for (let value = from; value <= to; value += step) {
    values.push(String(value));
  }
  return values;
}

/** D-031 §5 — three families, no equivalence between them (D-032 §4). */
export const SIZE_FAMILIES: SizeFamily[] = [
  { key: 'alpha', label: 'الفبایی (XS تا 4XL)', sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL'] },
  { key: 'numeric', label: 'عددی (۳۴ تا ۵۴)', sizes: range(34, 54, 2) },
  { key: 'pants', label: 'دور کمر شلوار (۲۸ تا ۴۴)', sizes: range(28, 44, 2) },
];

/** Every approved size, flattened — what a selector and a check both read. */
export const APPROVED_SIZES: string[] = SIZE_FAMILIES.flatMap((family) => family.sizes);

/**
 * D-032 §3 — Alpha codes differ from their labels for the L-safe set (L→LG,
 * XL→XG, XXL→XXG, 3XL→3XG, 4XL→4XG); the numeric families are their digits.
 */
const ALPHA_CODES: Record<string, string> = {
  XS: 'XS',
  S: 'S',
  M: 'M',
  L: 'LG',
  XL: 'XG',
  XXL: 'XXG',
  '3XL': '3XG',
  '4XL': '4XG',
};

const COLOR_BY_NAME = new Map(APPROVED_COLORS.map((color) => [color.name, color]));
const SIZE_BY_VALUE = new Map(APPROVED_SIZES.map((size) => [size.toUpperCase(), size]));

/** Size comparison is case-insensitive (`xl` is `XL`); the stored value is canonical. */
export function canonicalSize(value: string): string | null {
  return SIZE_BY_VALUE.get(value.trim().toUpperCase()) ?? null;
}

export function canonicalColorName(value: string): string | null {
  return COLOR_BY_NAME.get(value.trim())?.name ?? null;
}

export function isApprovedSize(value: unknown): value is string {
  return typeof value === 'string' && canonicalSize(value) !== null;
}

export function isApprovedColorName(value: unknown): value is string {
  return typeof value === 'string' && canonicalColorName(value) !== null;
}

/** The D-032 code for an approved colour name, or `null` for an unknown one. */
export function approvedColorCode(name: string): string | null {
  return COLOR_BY_NAME.get(name.trim())?.code ?? null;
}

/** The D-032 code for an approved size, or `null` for an unknown one. */
export function approvedSizeCode(size: string): string | null {
  const canonical = canonicalSize(size);
  if (canonical === null) {
    return null;
  }
  return ALPHA_CODES[canonical] ?? canonical;
}

/**
 * A readable list for a refusal message.
 *
 * The message a merchant sees must say WHAT is allowed, not only that their
 * input was wrong, so it quotes the family labels and the colour count instead
 * of dumping 25 terms into a form error.
 */
export const APPROVED_SIZE_MESSAGE =
  'اندازه باید یکی از اندازه‌های تأییدشده باشد: XS، S، M، L، XL، XXL، 3XL، 4XL یا اندازهٔ عددی ۳۴ تا ۵۴ (گام ۲) یا دور کمر ۲۸ تا ۴۴ (گام ۲).';
export const APPROVED_COLOR_MESSAGE =
  'نام رنگ باید یکی از ۲۵ رنگ تأییدشدهٔ فروشگاه باشد (مثل مشکی، کرم، سرمه‌ای).';

/** Refusals for a whole variant row, used by the canonical product validation. */
export function unapprovedVariantTerms(variant: VariantPayload): {
  size: boolean;
  color: boolean;
} {
  return {
    size: !isApprovedSize(variant.size),
    color: !isApprovedColorName(variant.colorName),
  };
}
