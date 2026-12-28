import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { TableScrollRegion } from './table-scroll-region';

/**
 * D-172 §2 — shared primitives.
 *
 * Same token-only approach as the control plane: no raw hex (ESLint-enforced),
 * logical CSS properties so RTL is the default rather than an afterthought,
 * visible focus outlines from `globals.css`, and state conveyed by icon + Persian
 * label + a Latin status code so it never depends on colour alone (D-171 §3.5).
 *
 * Redesign 2026-12-24 ("calm ledger"): 12px surfaces, 10px controls, soft state
 * chips (soft background + ink text >= 4.5:1), a 48px touch floor on every
 * control, and one shared EmptyState so zero-data screens stop being prose.
 */

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

const TONE_SURFACE: Record<Tone, string> = {
  neutral: 'border-edge bg-surface-muted text-ink',
  primary: 'border-primary-ink/20 bg-primary-soft text-primary-ink',
  success: 'border-success-ink/20 bg-success-soft text-success-ink',
  warning: 'border-warning-ink/25 bg-warning-soft text-warning-ink',
  danger: 'border-danger-ink/25 bg-danger-soft text-danger-ink',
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
        // A quiet chip: soft tint, ink text and a leading dot. State reads at a
        // glance. It may wrap inside narrow cards at 200% text (F-09) instead of
        // forcing horizontal document scroll.
        "inline-flex max-w-full flex-wrap items-center gap-1.5 whitespace-normal break-words rounded-full border px-2.5 py-1 text-cp-caption font-semibold leading-tight transition-colors duration-150 before:block before:size-1.5 before:shrink-0 before:rounded-full before:bg-current before:content-['']",
        TONE_SURFACE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Card({
  children,
  className,
  tone = 'default',
}: {
  children: ReactNode;
  className?: string;
  tone?: 'default' | 'danger';
}) {
  return (
    <section
      className={cn(
        // `min-w-0` lets a card be a grid/flex child narrower than its table:
        // without it the table's min-width stretched the whole admin page to
        // 818px at 390 (measured) instead of scrolling inside its own box.
        'min-w-0 rounded-cp border p-cp-md shadow-cp sm:p-cp-lg',
        tone === 'danger' ? 'border-danger/40 bg-danger-soft' : 'border-edge bg-surface',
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
  size = 'default',
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  /** `section` opts into the locked panel-section heading (design-scale §2.2). */
  size?: 'default' | 'section';
}) {
  return (
    <header className="mb-cp-md flex flex-wrap items-start justify-between gap-cp-sm border-b border-edge pb-cp-md">
      <div className="min-w-0">
        <h2
          className={
            size === 'section'
              ? 'text-panel-section font-bold leading-snug text-ink'
              : 'text-cp-title font-bold leading-snug text-ink'
          }
        >
          {title}
        </h2>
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
  eyebrow,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  /** Optional section label above the title, e.g. the nav group. */
  eyebrow?: string;
  /** Optional leading icon tile; purely decorative. */
  icon?: ReactNode;
}) {
  return (
    <header className="mb-cp-lg flex flex-col gap-cp-md border-b border-edge pb-cp-md sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        {icon ? (
          <span
            aria-hidden="true"
            className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-cp bg-primary-soft text-primary-ink sm:size-11"
          >
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          {eyebrow ? <p className="cp-eyebrow mb-1">{eyebrow}</p> : null}
          <h1 className="text-cp-display font-bold leading-[1.4] tracking-[-0.01em] text-ink">
            {title}
          </h1>
          {description ? (
            <p className="mt-1.5 max-w-3xl text-cp-label leading-relaxed text-ink-muted">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      {action ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>a]:flex-1 max-sm:[&>button]:flex-1 max-sm:[&>form]:flex-1">
          {action}
        </div>
      ) : null}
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
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('rounded-cp border px-cp-md py-cp-md', TONE_SURFACE[tone])}
    >
      <p className="text-cp-label font-semibold leading-snug">{title}</p>
      {children ? <div className="mt-1 text-cp-label leading-relaxed">{children}</div> : null}
    </div>
  );
}

export function Placeholder({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-cp border border-dashed border-edge-strong/50 bg-surface-muted/60 px-cp-md py-cp-md text-cp-label leading-relaxed text-ink-muted">
      {children}
    </div>
  );
}

/**
 * Shared zero-data state. Replaces the ad-hoc dashed boxes and bare sentences a
 * page used to invent on its own: one icon tile, one title, a short reason and
 * (when there is a next step) one action.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  bordered = false,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  /** Standalone surfaces (outside a Card) get the dashed frame. */
  bordered?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-cp-xs rounded-cp bg-surface-muted/60 px-cp-md py-cp-xl text-center',
        bordered && 'border border-dashed border-edge-strong/50',
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className="mb-1.5 flex size-11 items-center justify-center rounded-cp border border-edge bg-surface text-ink-muted shadow-xs"
        >
          {icon}
        </span>
      ) : null}
      <p className="text-cp-label font-semibold text-ink">{title}</p>
      {description ? (
        <p className="max-w-md text-cp-caption leading-relaxed text-ink-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

type FieldControlElement = ReactElement<Record<string, unknown>>;
type FieldWrapperElement = ReactElement<{ children?: ReactNode }>;

function fieldControlId(node: ReactNode): string | undefined {
  let found: string | undefined;
  Children.forEach(node, (child) => {
    if (found !== undefined || !isValidElement(child)) {
      return;
    }
    const element = child as FieldControlElement;
    if (element.type === 'input' || element.type === 'select' || element.type === 'textarea') {
      if (typeof element.props.id === 'string') {
        found = element.props.id;
      }
      return;
    }
    if (element.type === 'span' || element.type === 'div') {
      const wrapper = child as FieldWrapperElement;
      found = fieldControlId(wrapper.props.children);
    }
  });
  return found;
}

/**
 * F-07 — injects the Field's semantics into the real form control, even when
 * it sits inside a small layout wrapper (for example the slug input + suggest
 * button pair). Only the first control receives the attributes; wrappers are
 * cloned only when that injection actually happened.
 */
function withFieldProps(
  node: ReactNode,
  extra: {
    required?: true;
    invalid?: true;
    describedBy?: string;
    hintId?: string;
    errorId?: string;
  },
  state: { applied: boolean },
): ReactNode {
  return Children.map(node, (child) => {
    if (state.applied || !isValidElement(child)) {
      return child;
    }
    const element = child as FieldControlElement;
    if (element.type === 'input' || element.type === 'select' || element.type === 'textarea') {
      state.applied = true;
      const existing = element.props as Record<string, unknown>;
      const merged: Record<string, unknown> = { ...existing };
      const describedBy = new Set<string>();
      for (const value of [existing['aria-describedby'], extra.hintId, extra.errorId]) {
        if (typeof value !== 'string') {
          continue;
        }
        for (const id of value.split(/\s+/)) {
          if (id !== '') {
            describedBy.add(id);
          }
        }
      }
      if (describedBy.size > 0) {
        merged['aria-describedby'] = [...describedBy].join(' ');
      }
      if (extra.required === true) {
        merged.required = true;
        merged['aria-required'] = true;
      }
      if (extra.invalid === true) {
        merged['aria-invalid'] = true;
      }
      return cloneElement(element, merged);
    }
    if (element.type === 'span' || element.type === 'div') {
      const wrapper = child as FieldWrapperElement;
      if (wrapper.props.children !== undefined) {
        const nextChildren = withFieldProps(wrapper.props.children, extra, state);
        if (state.applied) {
          return cloneElement(wrapper, undefined, nextChildren);
        }
      }
    }
    return child;
  });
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
  const controlId = htmlFor ?? fieldControlId(children);
  const baseId = controlId ?? 'field';
  const hintId = hint !== undefined && hint !== '' ? `${baseId}-hint` : undefined;
  const resolvedErrorId = error ? (errorId ?? `${baseId}-error`) : undefined;
  const describedBy = [hintId, resolvedErrorId].filter((id): id is string => id !== undefined).join(' ');
  const fieldChildren =
    required === true || error !== undefined || describedBy !== ''
      ? withFieldProps(
          children,
          {
            ...(required === true ? { required: true as const } : {}),
            ...(error !== undefined && error !== '' ? { invalid: true as const } : {}),
            ...(hintId !== undefined ? { hintId } : {}),
            ...(resolvedErrorId !== undefined ? { errorId: resolvedErrorId } : {}),
            ...(describedBy !== '' ? { describedBy } : {}),
          },
          { applied: false },
        )
      : children;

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
      {fieldChildren}
      {hint ? (
        <p id={hintId} className="text-cp-caption leading-5 text-ink-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={resolvedErrorId}
          className="flex items-start gap-1.5 rounded-cp-sm border border-danger-ink/25 bg-danger-soft px-2.5 py-2 text-cp-caption font-medium leading-5 text-danger-ink"
          role="alert"
        >
          <span
            aria-hidden="true"
            className="mt-1.5 block size-1.5 shrink-0 rounded-full bg-danger-ink"
          />
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Shared form-control skin: white surface on the canvas, 48px touch floor,
 * clear hover/focus/invalid progression, and logical padding for RTL.
 */
const inputBase =
  'cp-target min-w-0 rounded-cp-sm border border-edge-strong bg-surface px-cp-sm py-cp-xs text-start text-cp-body leading-6 text-ink shadow-xs caret-primary transition-[background-color,border-color,color,box-shadow] duration-150 ease-out placeholder:font-normal placeholder:text-ink-muted placeholder:opacity-100 hover:border-ink focus-visible:border-primary focus-visible:shadow-sm focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:border-edge disabled:bg-surface-muted disabled:text-ink-muted disabled:opacity-70 disabled:shadow-none aria-[invalid=true]:border-danger aria-[invalid=true]:bg-danger-soft/40 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-danger/15 aria-[invalid=true]:focus-visible:border-danger aria-[invalid=true]:focus-visible:ring-danger/20';

export const inputClass = `${inputBase} w-full`;
export const compactInputClass = inputBase;

const buttonBase =
  'cp-target inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-cp-sm border px-4 py-2 text-center text-cp-label font-semibold leading-5 transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none disabled:active:scale-100 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 [&_svg]:shrink-0';

const secondaryButton =
  `${buttonBase} border-edge-strong/70 bg-surface text-ink shadow-elevation-1 hover:border-edge-strong hover:bg-surface-muted active:bg-surface-muted`;

const destructiveButton =
  `${buttonBase} border-danger bg-danger text-on-danger shadow-elevation-1 hover:bg-danger/90 active:bg-danger/95 focus-visible:border-danger focus-visible:ring-danger/25`;

export const buttonClass = {
  /**
   * A disabled primary drops its fill entirely: at 55% opacity the indigo still
   * read as "press me", which is worse than no styling at all for the one control
   * whose state matters (the social scheduler's «زمان‌بندی»).
   */
  primary: `${buttonBase} border-primary bg-primary text-on-primary shadow-elevation-1 hover:bg-primary/90 active:bg-primary/95 disabled:border-edge disabled:bg-surface-muted disabled:text-ink-muted`,
  secondary: secondaryButton,
  neutral: secondaryButton,
  ghost: `${buttonBase} border-transparent bg-transparent text-ink hover:bg-surface-muted active:bg-surface-muted`,
  ghostDanger: `${buttonBase} border-transparent bg-transparent text-danger-ink hover:bg-danger-soft active:bg-danger-soft focus-visible:border-danger-ink focus-visible:ring-danger/25`,
  destructive: destructiveButton,
  danger: destructiveButton,
} as const;

export function Table({
  caption,
  head,
  children,
  compact = false,
  stackOnPhone = false,
}: {
  caption: string;
  head: ReactNode;
  children: ReactNode;
  /**
   * Two- and three-column tables (status counts, low stock, top sellers) fit
   * their card at every width. Wide data tables use `stackOnPhone` to become
   * stacked cards below sm (locked scale §2.6/§2.7); the table itself has no
   * fixed 48rem min-width floor.
   */
  compact?: boolean;
  stackOnPhone?: boolean;
}) {
  return (
    <TableScrollRegion
      label={caption}
      className={cn(
        'cp-scroll w-full min-w-0 overflow-x-auto rounded-cp border border-edge',
        stackOnPhone && 'cp-table-cards',
      )}
    >
      <table
        className={cn(
          'w-full border-collapse text-cp-label',
          compact ? 'min-w-full' : 'min-w-0',
        )}
      >
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-muted text-ink-muted">{head}</thead>
        <tbody className="[&>tr]:transition-colors [&>tr:hover]:bg-canvas [&>tr:last-child>td]:border-b-0">
          {children}
        </tbody>
      </table>
    </TableScrollRegion>
  );
}

export function Th({
  children,
  scope = 'col',
  className,
}: {
  children: ReactNode;
  scope?: 'col' | 'row';
  className?: string;
}) {
  return (
    <th
      scope={scope}
      className={cn(
        'whitespace-nowrap border-b border-edge px-cp-sm py-cp-xs text-start text-cp-caption font-semibold',
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className?: string;
  /** Phone card label for stacked-card tables (locked scale §2.6). */
  label?: string;
}) {
  return (
    <td data-label={label} className={cn('border-b border-edge px-cp-sm py-cp-sm align-middle text-ink', className)}>
      {children}
    </td>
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
      className={cn('block animate-pulse rounded-cp-sm bg-surface-muted', className)}
    />
  );
}
