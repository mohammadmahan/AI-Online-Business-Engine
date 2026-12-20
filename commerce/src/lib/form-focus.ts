/**
 * D-198 Milestone 3 (E-05, E-07) — where focus goes after a server refusal.
 *
 * The server answers a refusal with field-level `issues` whose `field` values
 * are contract names (`title`, `basePrice`, …), not DOM ids. A form therefore
 * keeps a plain field → element-id table, and these two decisions turn the
 * refusal into a focus target. Kept out of the components so the table walk is
 * unit tested without a DOM; the DOM half is exercised by the browser check.
 */

export interface FieldIssue {
  field: string;
  message: string;
}

/** The first reported field that the form actually renders, or `null`. */
export function firstInvalidFieldId(
  issues: readonly FieldIssue[],
  elementIds: Readonly<Record<string, string>>,
): string | null {
  for (const issue of issues) {
    const id = elementIds[issue.field];
    if (id !== undefined) {
      return id;
    }
  }
  return null;
}

/**
 * Moves focus to that field and brings it into the middle of the viewport.
 *
 * `preventScroll` plus an explicit `scrollIntoView` is deliberate: a focused
 * field at the very top of a long form lands under the sticky masthead if the
 * browser picks the scroll position itself. Returns `false` when the element is
 * absent or not focusable, so nothing is announced as restored that was not.
 */
export function focusFieldById(
  id: string | null,
  root?: Pick<Document, 'getElementById'>,
): boolean {
  if (id === null) {
    return false;
  }
  const scope = root ?? (typeof document === 'undefined' ? null : document);
  if (scope === null) {
    return false;
  }
  const node = scope.getElementById(id);
  // `HTMLElement` is absent under `node --test`; the guard keeps the pure branch
  // safe there and returns "not restored" rather than throwing.
  if (typeof HTMLElement === 'undefined' || !(node instanceof HTMLElement) || !node.isConnected) {
    return false;
  }
  node.focus({ preventScroll: true });
  if (scope === document) {
    node.scrollIntoView({ block: 'center' });
  }
  return true;
}
