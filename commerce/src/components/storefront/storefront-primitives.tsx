/**
 * D-172 §3 / D-177 Step 5 — storefront primitives.
 *
 * The merchant panel's `ui/primitives.tsx` is a DATA surface: bordered cards,
 * dense tables, status badges. The storefront is an EDITORIAL surface, so it gets
 * its own small vocabulary instead of restyling the panel's — one token layer per
 * surface (`--sf-*` in `globals.css`), no raw hex, no second colour system.
 *
 * Buttons are square-cut, not pills, and every one of them keeps a 48px target on
 * a touch pointer (`min-h-12`). State is never colour-only: a label or an
 * `aria-pressed` attribute always carries the meaning. The "magnetic" feel is a
 * short translate + scale with the shared easing token; reduced motion removes it
 * globally.
 */

export const sfButton = {
  /** Primary action: the ONE shared --primary-action token (F-25). */
  primary:
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-sf border border-sf-primary bg-sf-primary px-6 py-3 text-sf-caption font-semibold text-sf-primary-ink shadow-sf-soft transition-[background-color,border-color,transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-sf-primary hover:bg-sf-primary/90 hover:shadow-sf-card active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
  /** The same action on a dark editorial field (the hero). */
  invert:
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-sf border border-sf-ink-inverse bg-sf-ink-inverse px-7 py-3 text-sf-caption font-semibold text-sf-inverse shadow-sf-card transition-[background-color,transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:bg-sf-surface hover:text-sf-ink hover:shadow-sf-float active:translate-y-0 active:scale-[0.98]',
  /** Outlined action on a dark editorial field. */
  ghostInverse:
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-sf border border-sf-ink-inverse/60 bg-sf-ink-inverse/5 px-7 py-3 text-sf-caption font-semibold text-sf-ink-inverse backdrop-blur-sm transition-[background-color,border-color,color,transform] duration-300 hover:-translate-y-0.5 hover:border-sf-ink-inverse hover:bg-sf-ink-inverse hover:text-sf-inverse active:translate-y-0',
  /** Secondary action: hairline outline, ink text (16.5:1 on canvas). */
  quiet:
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-sf border border-sf-edge-strong bg-transparent px-6 py-3 text-sf-caption font-semibold text-sf-ink transition-[background-color,border-color,box-shadow] duration-300 hover:border-sf-ink hover:bg-sf-surface hover:shadow-sf-soft',
  /**
   * Floating header action: a solid obsidian pill with a crisp bronze badge,
   * so the cart reads as the main action above the page.
   */
  pill:
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-sf-pill border border-sf-primary bg-sf-primary px-3.5 text-sf-caption font-semibold text-sf-primary-ink shadow-sf-card transition-[background-color,border-color,box-shadow,transform] duration-300 hover:-translate-y-0.5 hover:border-sf-primary hover:bg-sf-primary/90 active:translate-y-0 active:scale-[0.98] sm:px-5',
  /** Header-sized quiet action: the same hairline, tighter at phone widths. */
  quietCompact:
    'inline-flex min-h-12 items-center justify-center gap-2 rounded-sf border border-sf-edge-strong px-3 text-sf-caption font-medium text-sf-ink transition-colors hover:border-sf-ink hover:bg-sf-surface sm:px-6',
  /** Square 48px control for a stepper: icon-only, labelled by `aria-label`. */
  icon:
    'inline-flex size-12 items-center justify-center rounded-sf border border-sf-edge-strong bg-sf-surface/60 text-sf-ink transition-[background-color,border-color] duration-200 hover:border-sf-ink hover:bg-sf-surface disabled:opacity-40',
  /** Compact labelled control; the Persian label carries the meaning, not colour. */
  compact:
    'inline-flex min-h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-sf border border-sf-edge-strong px-3 text-sf-caption font-medium text-sf-ink transition-[background-color,border-color] duration-200 hover:border-sf-ink hover:bg-sf-surface disabled:opacity-40',
} as const;

/**
 * Text field (search, select): the hairline control, never the panel's 8px
 * radius. 48px minimum height keeps the touch target while the type stays small.
 */
export const sfField =
  'min-h-12 w-full rounded-sf border border-sf-edge-strong bg-sf-surface px-3 text-sf-body text-sf-ink transition-[border-color,box-shadow] duration-200 placeholder:text-sf-ink-muted hover:border-sf-ink/50 focus:border-sf-ink aria-[invalid=true]:border-sf-accent aria-[invalid=true]:hover:border-sf-accent';

/**
 * Facet chip: quiet hairline at rest, obsidian block when pressed. State is
 * carried by `aria-pressed` AND the filled treatment, never colour alone.
 */
export const sfChip = {
  base: 'inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-sf border px-3 text-sf-caption transition-[background-color,border-color,color] duration-200',
  rest: 'border-sf-edge-strong bg-transparent text-sf-ink hover:border-sf-ink hover:bg-sf-surface',
  active: 'border-sf-ink bg-sf-ink text-sf-ink-inverse hover:bg-sf-ink',
} as const;

/**
 * Non-interactive storefront metadata chips — locked scale §2.6:
 * small 24px / 12-600 / padding 4-8 / pill; medium 32px / 12-600 / padding
 * 4-12 / pill. Interactive option chips keep `sfChip` (48px).
 */
export const sfBadge = {
  sm: 'inline-flex h-6 items-center justify-center gap-1 rounded-sf-pill px-2 py-1 text-xs font-semibold leading-tight',
  md: 'inline-flex h-8 items-center justify-center gap-1 rounded-sf-pill px-3 py-1 text-xs font-semibold leading-tight',
} as const;

/** Section eyebrow: small, muted — editorial, not decorative. */
export function SectionEyebrow({ children }: { children: React.ReactNode }) {
  return <p className="sf-eyebrow font-medium">{children}</p>;
}

/** Section heading: the display face, sized by the token scale. */
export function SectionTitle({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h2
      id={id}
      className="font-display text-sf-title font-semibold leading-[1.35] text-sf-ink"
    >
      {children}
    </h2>
  );
}
