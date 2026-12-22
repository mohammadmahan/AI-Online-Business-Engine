import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * D-172 §2 — shared primitives.
 *
 * Same token-only approach as the control plane: no raw hex (ESLint-enforced),
 * logical CSS properties so RTL is the default rather than an afterthought,
 * visible focus outlines from `globals.css`, and state conveyed by icon + Persian
 * label + a Latin status code so it never depends on colour alone (D-171 §3.5).
 */

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

const TONE_CLASS: Record<Tone, string> = {
  neutral: 'border-edge bg-surface-muted text-ink',
  primary: 'border-primary bg-primary text-on-primary',
  success: 'border-success bg-success text-on-success',
  warning: 'border-warning bg-warning text-on-warning',
  danger: 'border-danger bg-danger text-on-danger',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        // A pill with a hairline and a leading dot: state reads at a glance and
        // the label never breaks mid-word inside a narrow table column.
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-cp-caption font-semibold leading-none transition-colors duration-150 before:block before:size-1.5 before:shrink-0 before:rounded-full before:bg-current before:opacity-80 before:content-['']",
        TONE_CLASS[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={cn(
        // `min-w-0` lets a card be a grid/flex child narrower than its table:
        // without it the table's 48rem min-width stretched the whole admin page
        // to 818px at 390 (measured) instead of scrolling inside its own box.
        'min-w-0 rounded-cp border border-edge bg-surface p-4 shadow-sm sm:p-6',
        className,
      )}
    >
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-edge pb-3">
      <div className="min-w-0">
        <h2 className="text-base font-semibold leading-snug text-ink">{title}</h2>
        {description ? (
          <p className="mt-1 max-w-2xl text-cp-caption leading-relaxed text-ink-muted">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-edge pb-5">
      <div className="min-w-0">
        <h1 className="text-cp-display font-bold leading-tight tracking-[-0.01em] text-ink">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-3xl text-cp-label leading-relaxed text-ink-muted">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

/**
 * Fail-closed banner. Used for "not connected", "not configured" and error
 * states: the panel states the truth instead of rendering empty tables that
 * read as real (zero) data.
 */
export function Banner({
  tone = 'warning',
  title,
  children,
}: {
  tone?: Tone;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn('rounded-cp border p-4', TONE_CLASS[tone])} role="status">
      <p className="text-cp-label font-semibold">{title}</p>
      {children ? <div className="mt-1 text-cp-label">{children}</div> : null}
    </div>
  );
}

export function Placeholder({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-cp border border-dashed border-edge-strong bg-surface-muted p-4 text-cp-label text-ink-muted">
      {children}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  errorId,
  htmlFor,
  children,
  required,
}: {
  label: string;
  hint?: string;
  error?: string;
  /** Lets the input's `aria-describedby` point at the rendered error text. */
  errorId?: string;
  htmlFor?: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="flex items-center gap-1.5 text-cp-label font-semibold leading-5 text-ink"
      >
        {label}
        {required ? (
          <span aria-hidden="true" className="text-cp-caption font-bold leading-none text-danger">
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint ? <p className="text-cp-caption leading-5 text-ink-muted">{hint}</p> : null}
      {error ? (
        <p
          id={errorId}
          className="flex items-start gap-1.5 rounded-md border border-danger/25 bg-danger/5 px-2.5 py-1.5 text-cp-caption font-medium leading-5 text-danger"
          role="alert"
        >
          <span
            aria-hidden="true"
            className="mt-1.5 block size-1.5 shrink-0 rounded-full bg-danger"
          />
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Shared form-control skin: subtle inset tint, soft shadow, rounded corners,
 * a clear hover/focus/invalid progression, and logical padding for RTL.
 */
const inputBase =
  'cp-target min-w-0 rounded-lg border border-edge-strong bg-canvas px-3 py-2 text-start text-cp-body leading-6 text-ink shadow-xs caret-primary transition-[background-color,border-color,color,box-shadow] duration-150 ease-out placeholder:font-normal placeholder:text-ink-muted placeholder:opacity-100 hover:border-ink/60 hover:bg-surface focus:bg-surface focus-visible:border-primary focus-visible:shadow-sm focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:border-edge disabled:bg-surface-muted disabled:text-ink-muted disabled:opacity-70 disabled:shadow-none aria-[invalid=true]:border-danger aria-[invalid=true]:bg-danger/5 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-danger/15 aria-[invalid=true]:focus-visible:border-danger aria-[invalid=true]:focus-visible:ring-danger/20';

export const inputClass = `${inputBase} w-full`;
export const compactInputClass = inputBase;

const buttonBase =
  'cp-target inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-4 py-2 text-center text-cp-label font-semibold leading-5 shadow-xs transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 ease-out active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none disabled:active:scale-100 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 [&_svg]:shrink-0';

const secondaryButton =
  `${buttonBase} border-edge-strong bg-surface text-ink hover:border-ink/50 hover:bg-surface-muted hover:shadow-sm active:bg-surface-muted`;

const destructiveButton =
  `${buttonBase} border-danger bg-danger text-on-danger shadow-sm hover:bg-danger/90 hover:shadow-md active:bg-danger/95 focus-visible:border-danger focus-visible:ring-danger/20`;

export const buttonClass = {
  /**
   * A disabled primary drops its fill entirely: at 55% opacity the indigo still
   * read as "press me", which is worse than no styling at all for the one control
   * whose state matters (the social scheduler's «زمان‌بندی»).
   */
  primary: `${buttonBase} border-primary bg-primary text-on-primary shadow-sm hover:bg-primary/90 hover:shadow-md active:bg-primary/95 disabled:border-edge disabled:bg-surface-muted disabled:text-ink-muted`,
  secondary: secondaryButton,
  neutral: secondaryButton,
  ghost: `${buttonBase} border-transparent bg-transparent text-ink shadow-none hover:bg-surface-muted hover:shadow-none active:bg-surface-muted`,
  ghostDanger: `${buttonBase} border-transparent bg-transparent text-danger shadow-none hover:bg-danger/10 hover:shadow-none active:bg-danger/15 focus-visible:border-danger focus-visible:ring-danger/20`,
  destructive: destructiveButton,
  danger: destructiveButton,
} as const;

export function Table({
  caption,
  head,
  children,
  compact = false,
}: {
  caption: string;
  head: ReactNode;
  children: ReactNode;
  /**
   * Two- and three-column tables (status counts, low stock, top sellers) fit
   * their card at every width. The wide product table keeps the 48rem floor so
   * its eight columns stay readable and scroll inside the wrapper instead.
   */
  compact?: boolean;
}) {
  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="cp-scroll w-full min-w-0 overflow-x-auto rounded-cp border border-edge"
      style={{ contain: 'paint' }}
    >
      <table
        className={cn(
          'w-full border-collapse text-cp-label',
          compact ? 'min-w-full' : 'min-w-[48rem]',
        )}
      >
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-canvas text-ink-muted">{head}</thead>
        <tbody className="[&>tr]:transition-colors [&>tr:hover]:bg-canvas [&>tr:last-child>td]:border-b-0">
          {children}
        </tbody>
      </table>
    </div>
  );
}

export function Th({ children, scope = 'col' }: { children: ReactNode; scope?: 'col' | 'row' }) {
  return (
    <th
      scope={scope}
      className="whitespace-nowrap border-b border-edge px-3 py-3 text-start text-cp-caption font-semibold"
    >
      {children}
    </th>
  );
}

export function Td({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <td className={cn('border-b border-edge px-3 py-3 align-middle text-ink', className)}>{children}</td>
  );
}

/** Machine identifiers stay Latin and isolated inside RTL text. */
export function Code({ children }: { children: ReactNode }) {
  return <span className="cp-code text-cp-caption">{children}</span>;
}

/**
 * A loading placeholder (§3.3). Token-only and `aria-hidden`, so a screen reader
 * hears the page's real landmarks rather than a row of invisible boxes; the pulse
 * is switched off by the global `prefers-reduced-motion` rule in `globals.css`.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('block animate-pulse rounded-cp bg-surface-muted', className)}
    />
  );
}
