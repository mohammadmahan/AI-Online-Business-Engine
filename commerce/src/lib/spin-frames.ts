/**
 * D-177 Step 2 — 360° turntable frame helpers (real product frames only).
 *
 * The storefront renders the 360° viewer only when the product detail carries
 * at least two real, product-specific frame URLs. There are no generated or
 * fallback frames: a product without turntable photography shows the gallery
 * alone, and no unrelated garment is presented as its 360° view.
 */

export const MIN_SPIN_FRAMES = 16;
export const MAX_SPIN_FRAMES = 36;

/** A product gallery sequence may be omitted, empty or longer than we allow. */
export function normalizeFrames(frames: readonly string[] | undefined): string[] {
  if (!frames) {
    return [];
  }
  return frames
    .map((frame) => frame.trim())
    .filter((frame) => frame.length > 0)
    .slice(0, MAX_SPIN_FRAMES);
}
