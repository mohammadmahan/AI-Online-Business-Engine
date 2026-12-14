import { APPROVED_COLORS } from '@/lib/fashion-registry';

/**
 * D-172 §2.1 — the apparel colour palette, as DATA.
 *
 * These hex values are garment colours a boutique sells (the product's
 * `color_hex`), NOT design tokens: they belong to the catalog and never style
 * the panel. `eslint.config.mjs` therefore exempts this one file from the
 * raw-hex rule that governs every component — the design system still lives in
 * `src/app/globals.css` and nothing else may carry a literal colour.
 *
 * D-198 C5 — the NAMES come from the owner-approved registry (`@/lib/fashion-registry`,
 * D-031), so the palette the panel offers and the names the server accepts can
 * never drift apart. Only the swatch values live here.
 */

export interface GarmentColor {
  name: string;
  /** Stored in the catalog as `#RRGGBB`; validated by `isHexColor`. */
  hex: string;
}

/**
 * One swatch per approved colour name.
 *
 * A name without a swatch would be a colour the panel cannot show, and a swatch
 * without a name is unreachable; the lookup below therefore refuses both rather
 * than rendering a blank chip.
 */
const APPROVED_HEX: Record<string, string> = {
  'مشکی': '#111111',
  'سفید': '#FFFFFF',
  'طوسی': '#808080',
  'ذغالی': '#333333',
  'طوسی روشن': '#C0C0C0',
  'کرم': '#F5F5DC',
  'بژ': '#D8C3A5',
  'قهوه‌ای': '#6B4A2F',
  'نسکافه‌ای': '#4B3621',
  'سرمه‌ای': '#1E3A8A',
  'آبی': '#1D4ED8',
  'آبی روشن': '#60A5FA',
  'آبی نفتی': '#0F3D5C',
  'سبز': '#2E7D32',
  'سبز زیتونی': '#556B2F',
  'سبز تیره': '#1B4332',
  'قرمز': '#C62828',
  'زرشکی': '#7B1E2B',
  'صورتی': '#F48FB1',
  'صورتی روشن': '#F8BBD0',
  'بنفش': '#6A1B9A',
  'نارنجی': '#E65100',
  'زرد': '#F9A825',
  'خاکی': '#8A7F5C',
  'شتری': '#C19A6B',
};

/** The starting palette offered by the matrix generator (§2.1). */
export const GARMENT_COLOR_PRESETS: GarmentColor[] = APPROVED_COLORS.map((color) => {
  const hex = APPROVED_HEX[color.name];
  if (hex === undefined) {
    // A mismatch is a build-time data error, not a runtime surprise: an approved
    // colour with no swatch cannot be rendered honestly.
    throw new Error(`approved colour "${color.name}" has no swatch in color-palette.ts`);
  }
  return { name: color.name, hex };
});

/** Pre-selected colour for the manual "add colour" row. */
export const DEFAULT_GARMENT_COLOR: GarmentColor = GARMENT_COLOR_PRESETS[0]!;

/** The swatch for an approved name, or `null` for a name the registry lacks. */
export function garmentColorFor(name: string): GarmentColor | null {
  return GARMENT_COLOR_PRESETS.find((color) => color.name === name) ?? null;
}
