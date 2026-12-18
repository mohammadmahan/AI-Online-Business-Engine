/**
 * D-177 Step 2 — 360° turntable frame helpers (real product frames only).
 *
 * Data contract for merchant-uploaded frame sets: `products.spin_frames` is a
 * JSON array of image URLs in rotation order. Merchant uploads accept 12–36
 * JPEG/WebP frames (4:5, stored as 1200×1500 WebP under
 * `seed-media/spin/<slug>/`). The storefront renders 2–36 frames, trims
 * blanks, drops non-string values from legacy or hand-edited rows and keeps
 * the first 36. There are no
 * generated or fallback frames: a product without turntable photography shows
 * the gallery alone, and no unrelated garment is presented as its 360° view.
 */

export const MIN_SPIN_FRAMES = 12;
export const MAX_SPIN_FRAMES = 36;

/** A product frame set may be omitted, empty, malformed or longer than allowed. */
export function normalizeFrames(frames: readonly string[] | undefined): string[] {
  if (!Array.isArray(frames)) {
    return [];
  }
  return frames
    .filter((frame): frame is string => typeof frame === 'string')
    .map((frame) => frame.trim())
    .filter((frame) => frame.length > 0)
    .slice(0, MAX_SPIN_FRAMES);
}
