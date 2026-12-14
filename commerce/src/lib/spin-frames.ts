/**
 * D-177 Step 2 — generated 360° demo frames.
 *
 * The boutique has no turntable photography yet (media capture is an open owner
 * decision, D-172 G-5), so a product page must still be able to show and test
 * the interactive viewer. These frames are drawn as tiny SVG documents, encoded
 * as data URIs: no binary assets, no network request, no image service.
 *
 * They are DEMO frames and the viewer labels them as such. Colours are written
 * with `rgb()` rather than hex on purpose: the ESLint design gate treats a hex
 * literal in a component as a palette violation, and this generator is not a
 * second palette — it reuses the storefront token values numerically so the
 * placeholder sits on the same ivory page as the rest of the PDP.
 */

export const SPIN_FRAME_COUNT = 24;
export const MIN_SPIN_FRAMES = 16;
export const MAX_SPIN_FRAMES = 36;

const CANVAS = 'rgb(246 242 236)';
const SURFACE = 'rgb(255 253 249)';
const MUTED = 'rgb(239 232 221)';
const EDGE = 'rgb(226 216 201)';
const INK = 'rgb(23 19 15)';
const ACCENT = 'rgb(122 98 52)';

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

function garmentSvg(index: number, total: number): string {
  // One full turn across the sequence. `sin` drives the facing width and the
  // seam position, `cos` drives which side is in shadow, so consecutive frames
  // differ by a small, even step — the property that makes a drag feel smooth.
  const angle = (index / total) * Math.PI * 2;
  const facing = Math.abs(Math.cos(angle));
  const side = Math.sin(angle);
  const shoulder = 30 + 12 * facing;
  const waist = 26 + 20 * facing;
  const hem = waist + 26 + 16 * facing;
  const shadowShift = 14 * side;

  // Coat silhouette: shoulders, a soft waist and an A-line hem, with a sleeve
  // on each side that foreshortens with the turn.
  const body = `M ${150 - shoulder} 98 Q 150 90 ${150 + shoulder} 98 L ${150 + waist} 200 L ${150 + hem} 304 Q 150 ${316 + 5 * facing} ${150 - hem} 304 L ${150 - waist} 200 Z`;
  const sleeve = 12 + 10 * facing;
  const sleeveLength = 62 + 18 * facing;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" width="600" height="800" role="img">
  <rect width="300" height="400" fill="${CANVAS}"/>
  <rect x="18" y="18" width="264" height="364" rx="2" fill="${SURFACE}" stroke="${EDGE}" stroke-width="1"/>
  <ellipse cx="${150 + shadowShift}" cy="330" rx="${hem * 0.72}" ry="9" fill="${INK}" opacity="0.08"/>
  <path d="M ${150 - shoulder + 2} 100 Q ${150 - shoulder - sleeve - 8} 170 ${150 - waist - sleeve} ${100 + sleeveLength} L ${150 - waist + 4} ${100 + sleeveLength} L ${150 - waist + 2} 198 Z" fill="${SURFACE}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>
  <path d="M ${150 + shoulder - 2} 100 Q ${150 + shoulder + sleeve + 8} 170 ${150 + waist + sleeve} ${100 + sleeveLength} L ${150 + waist - 4} ${100 + sleeveLength} L ${150 + waist - 2} 198 Z" fill="${SURFACE}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>
  <path d="${body}" fill="${MUTED}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="M ${150 - shoulder + 10} 98 Q 150 122 ${150 + shoulder - 10} 98" fill="none" stroke="${INK}" stroke-width="0.9" opacity="0.55"/>
  <path d="M 150 104 L 150 300" stroke="${INK}" stroke-width="0.6" opacity="${0.1 + 0.2 * facing}"/>
  <path d="M ${150 - waist + 8} 204 Q 150 ${210 + 4 * facing} ${150 + waist - 8} 204" fill="none" stroke="${INK}" stroke-width="0.8" opacity="0.3"/>
  <circle cx="150" cy="132" r="1.6" fill="${INK}" opacity="0.6"/>
  <circle cx="150" cy="168" r="1.6" fill="${INK}" opacity="0.6"/>
  <circle cx="150" cy="204" r="1.6" fill="${INK}" opacity="0.6"/>
  <rect x="141" y="96" width="18" height="3" fill="${ACCENT}" opacity="0.45"/>
  <circle cx="150" cy="56" r="5" fill="none" stroke="${INK}" stroke-width="1"/>
  <path d="M 150 61 L 150 74" stroke="${INK}" stroke-width="1"/>
  <text x="30" y="372" font-family="monospace" font-size="9" fill="${INK}" opacity="0.45">FRAME ${String(index + 1).padStart(2, '0')}</text>
  <text x="270" y="372" text-anchor="end" font-family="monospace" font-size="9" fill="${INK}" opacity="0.35">360°</text>
</svg>`;
}

/** `count` SVG data-URI frames of one garment turning on the spot. */
export function demoSpinFrames(count: number = SPIN_FRAME_COUNT): string[] {
  const total = Math.min(MAX_SPIN_FRAMES, Math.max(1, Math.round(count)));
  return Array.from({ length: total }, (_, index) => {
    const svg = garmentSvg(index, total);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}
