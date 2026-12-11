/**
 * D-191 / D-192 — the one text rule shared by the copy engine's write path and
 * the product edit form.
 *
 * Both surfaces accept merchant or generated text into the same two columns, so
 * they must normalise and count it the same way: CRLF becomes LF, C0/C1 control
 * characters are dropped, the value is trimmed, and the length is measured on
 * that normalised string (UTF-16 code units, exactly what `String#length`
 * reports and what the panel's counter shows).
 *
 * Pure module: no I/O, no React, so both the server validator and the browser
 * counter can import it.
 */

export const MAX_DESCRIPTION_CHARS = 20_000;
export const MAX_META_DESCRIPTION_CHARS = 320;

/**
 * Normalises text; returns `null` for a non-string. Newlines are kept because
 * the description is written as paragraphs.
 */
export function sanitizeCopyText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
    .trim();
}

/** A stored meta description: normalised, blank becomes `null`. */
export function normalizeMetaDescription(value: unknown): string | null {
  const clean = sanitizeCopyText(value);
  return clean === null || clean === '' ? null : clean;
}
