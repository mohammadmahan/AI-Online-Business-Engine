import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

/**
 * D-172 §3 — the storefront visual system's regression gate.
 *
 * The editorial storefront adds its own token layer (`--sf-*`) beside the D-171 §3
 * merchant tokens. Two things must never regress silently:
 *
 *  1. EVERY text pairing clears WCAG 2.2 AA (>= 4.5:1). A palette tweak is a
 *     one-character edit in CSS, so the floor is enforced here rather than left to
 *     a comment.
 *  2. The merchant panel's measured tokens keep their EXACT values — the
 *     storefront restyle must not drag the admin palette with it (the D-171
 *     contrast gate in `control-plane/` measures those hexes).
 *
 * The CSS is parsed rather than duplicated in TypeScript on purpose: the token
 * layer in `globals.css` is the single source of truth, and a second copy here
 * would be exactly the drift this test exists to catch.
 */

const CSS = readFileSync(resolve(process.cwd(), 'src/app/globals.css'), 'utf8');

function rawToken(name: string): string {
  const match = CSS.match(new RegExp(`--${name}\\s*:\\s*([^;]+);`));
  assert.ok(match, `token --${name} is not defined in globals.css`);
  return (match[1] ?? '').trim();
}

/** Resolves a token through `var(--other)` aliases to its 6-digit hex value. */
function token(name: string): string {
  let value = rawToken(name);
  for (let depth = 0; depth < 8 && value.startsWith('var(--'); depth += 1) {
    const inner = value.match(/^var\(--([a-z0-9-]+)\)$/i)?.[1];
    assert.ok(inner, `token --${name} has an unresolvable alias ${value}`);
    value = rawToken(inner);
  }
  assert.match(value, /^#[0-9a-fA-F]{6}$/, `token --${name} must resolve to a 6-digit hex`);
  return value.toLowerCase();
}

function luminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  const hi = Math.max(first, second);
  const lo = Math.min(first, second);
  return (hi + 0.05) / (lo + 0.05);
}

/** Every pairing the storefront actually renders as text. */
const TEXT_PAIRINGS: ReadonlyArray<readonly [fg: string, bg: string, where: string]> = [
  ['sf-ink', 'sf-canvas', 'body copy on the page'],
  ['sf-ink', 'sf-surface', 'card / empty-state copy'],
  ['sf-ink', 'sf-surface-muted', 'copy on a muted block'],
  ['sf-ink-muted', 'sf-canvas', 'captions and eyebrows on the page'],
  ['sf-ink-muted', 'sf-surface', 'card captions'],
  ['sf-ink-muted', 'sf-surface-muted', 'muted-block captions'],
  ['sf-accent', 'sf-canvas', 'discount label'],
  ['sf-accent', 'sf-surface', 'discount label on a card'],
  ['sf-ink-inverse', 'sf-inverse', 'brand mark and overlay on ink'],
  ['sf-ink', 'sf-surface-muted', 'hover state of a storefront control'],
  ['primary-action-ink', 'primary-action', 'primary action text across all surfaces'],
  ['sf-primary-ink', 'sf-primary', 'storefront primary action text'],
];

describe('D-172 §3 storefront visual system', () => {
  it('defines the storefront token layer', () => {
    for (const name of [
      'sf-canvas',
      'sf-surface',
      'sf-surface-muted',
      'sf-ink',
      'sf-ink-muted',
      'sf-edge',
      'sf-edge-strong',
      'sf-accent',
      'sf-inverse',
      'sf-ink-inverse',
      'sf-primary',
      'sf-primary-ink',
      'primary-action',
      'primary-action-ink',
    ]) {
      assert.match(token(name), /^#[0-9a-f]{6}$/, `--${name} must be a hex token`);
    }
  });

  it('keeps every storefront text pairing at WCAG AA or better', () => {
    const failures: string[] = [];
    for (const [fg, bg, where] of TEXT_PAIRINGS) {
      const ratio = contrast(token(fg), token(bg));
      if (ratio < 4.5) {
        failures.push(`${where}: --${fg} on --${bg} = ${ratio.toFixed(2)}:1 (< 4.5:1)`);
      }
    }
    assert.deepEqual(failures, [], `contrast below AA:\n${failures.join('\n')}`);
  });

  it('keeps form-control boundaries at WCAG 1.4.11 non-text contrast (F-05)', () => {
    const onSurface = contrast(token('sf-edge-strong'), token('sf-surface'));
    const onCanvas = contrast(token('sf-edge-strong'), token('sf-canvas'));
    assert.ok(onSurface >= 3, `--sf-edge-strong on --sf-surface = ${onSurface.toFixed(2)}:1 (< 3:1)`);
    assert.ok(onCanvas >= 3, `--sf-edge-strong on --sf-canvas = ${onCanvas.toFixed(2)}:1 (< 3:1)`);
  });

  it('leaves the D-171 merchant tokens untouched', () => {
    // Measured values recorded in D-171 §3; the storefront restyle must not move
    // them (control-plane/scripts/check-contrast.mjs measures the same palette).
    assert.equal(token('cp-canvas'), '#f8fafc');
    assert.equal(token('cp-surface'), '#ffffff');
    assert.equal(token('cp-text'), '#0f172a');
    assert.equal(token('cp-text-muted'), '#475569');
    assert.equal(token('cp-primary'), '#1e40af');
  });

  it('F-25 — defines ONE shared primary-action token and uses it on every surface', () => {
    assert.equal(token('primary-action'), '#1e40af');
    assert.equal(token('primary-action-ink'), '#ffffff');
    assert.equal(token('cp-primary'), token('primary-action'));
    assert.equal(token('sf-primary'), token('primary-action'));
    assert.equal(token('sf-primary-ink'), token('primary-action-ink'));
    assert.equal(rawToken('cp-primary'), 'var(--primary-action)');
    assert.equal(rawToken('sf-primary'), 'var(--primary-action)');
    assert.equal((CSS.match(/#1e40af/gi) ?? []).length, 1, 'the primary hex is defined once');
    // Text on the button >= 4.5:1, and the button against each adjacent surface >= 3:1.
    assert.ok(contrast(token('primary-action-ink'), token('primary-action')) >= 4.5);
    for (const surface of ['cp-surface', 'cp-canvas', 'sf-surface', 'sf-canvas', 'sf-surface-muted']) {
      const ratio = contrast(token('primary-action'), token(surface));
      assert.ok(ratio >= 3, `${surface}: ${ratio.toFixed(2)}:1 (< 3:1)`);
    }
  });

  it('keeps the cart drawer on the storefront layer, with no admin token left', () => {
    const drawer = readFileSync(resolve(process.cwd(), 'src/components/storefront/cart-drawer.tsx'), 'utf8');
    // A customer surface must not borrow the merchant panel's palette or its
    // button/primitive vocabulary — that is what made the drawer read as a
    // different product. This is a source assertion on purpose: a class edit is
    // exactly how the regression would come back.
    assert.doesNotMatch(drawer, /\bcp-[a-z]/, 'the drawer must not use any --cp-* / cp-* utility');
    assert.doesNotMatch(drawer, /--radius-cp|buttonClass\./, 'the drawer must not use admin primitives');
    assert.doesNotMatch(drawer, /\b(bg-surface|text-ink|border-edge|border-edge-strong|text-danger)\b/);
    assert.match(drawer, /surface="storefront"/, 'the drawer must request the storefront chrome');
    assert.match(drawer, /sfButton\./, 'the drawer must use the storefront interaction set');
  });

  it('preserves the drawer accessibility contract across the restyle', () => {
    const drawer = readFileSync(resolve(process.cwd(), 'src/components/storefront/cart-drawer.tsx'), 'utf8');
    const lineItem = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/cart-line-item.tsx'),
      'utf8',
    );
    const dialog = readFileSync(resolve(process.cwd(), 'src/components/ui/dialog.tsx'), 'utf8');
    // Live region for quantity changes, labelled steppers, and the Radix dialog
    // (focus trap + Escape + focus return) are behavioural, not visual. They must
    // survive any chrome change, including sharing the row with `/cart`.
    assert.match(drawer, /CartLineItem/, 'the drawer uses the shared editorial cart row');
    assert.match(lineItem, /aria-live="polite"/);
    assert.match(lineItem, /aria-label=\{`کاهش تعداد/);
    assert.match(lineItem, /aria-label=\{`افزودن یک عدد به/);
    assert.match(lineItem, /aria-label=\{`حذف /);
    assert.match(dialog, /aria-label="بستن"/);
    assert.match(dialog, /RadixDialog\.Root/);
    assert.match(dialog, /onOpenChange/);
  });

  it('keeps the cart page and drawer on the shared 4:5 row, skeleton and 48px controls', () => {
    const page = readFileSync(resolve(process.cwd(), 'src/app/(storefront)/cart/page.tsx'), 'utf8');
    const view = readFileSync(resolve(process.cwd(), 'src/components/storefront/cart-page.tsx'), 'utf8');
    const lineItem = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/cart-line-item.tsx'),
      'utf8',
    );
    const skeleton = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/cart-skeleton.tsx'),
      'utf8',
    );
    const dialog = readFileSync(resolve(process.cwd(), 'src/components/ui/dialog.tsx'), 'utf8');
    const drawer = readFileSync(resolve(process.cwd(), 'src/components/storefront/cart-drawer.tsx'), 'utf8');

    assert.match(page, /font-display text-sf-title/, 'the cart route carries one display heading');
    assert.match(page, /<CartPage/, 'the route delegates the hydrated cart to the client view');
    assert.match(view, /href="\/catalog"/, 'the empty state links straight back to the catalog');
    assert.match(view, /href="\/checkout"/, 'the summary card hands off to checkout');
    assert.match(view, /lg:sticky lg:top-28/, 'the order summary sticks from desktop up');
    assert.match(view, /sfButton\.primary/, 'the checkout CTA is the ink storefront button');
    assert.match(view, /CartPageSkeleton/, 'the cart page reserves geometry while hydrating');
    assert.match(lineItem, /aspect-\[4\/5\]/, 'cart rows use the quiet 4:5 image crop');
    assert.match(lineItem, /sf-stepper-button/, 'quantity controls use the 48px storefront stepper');
    assert.match(lineItem, /min-h-12 min-w-12/, 'the remove trigger keeps a 44px+ hit area');
    assert.match(lineItem, /canDecrementLine\(line\.quantity\)/, 'the minus control stops at one piece');
    assert.match(lineItem, /line\.quantity >= MAX_LINE_QUANTITY/, 'the five-piece cap is preserved');
    assert.match(lineItem, /formatToman\(line\.unitPrice \* line\.quantity\)/, 'line totals stay display-only math');
    assert.match(skeleton, /aria-busy="true"/, 'cart skeletons mark the busy region');
    assert.match(skeleton, /role="status"/, 'cart skeletons announce the wait once');
    assert.match(skeleton, /motion-reduce:animate-none/, 'skeleton motion stops for reduced motion');
    assert.match(skeleton, /aspect-\[4\/5\]/, 'skeleton rows match the 4:5 image frame');
    assert.match(drawer, /CartDrawerSkeleton/, 'the drawer shows a geometry-matching skeleton');
    assert.match(dialog, /sf-modal-overlay/, 'the storefront backdrop animates in and out');
    assert.match(dialog, /sf-drawer/, 'the cart drawer slides over from the inline-end edge');
    assert.match(dialog, /inset-y-0 end-0/, 'the slide-over is pinned to the inline-end edge');
    assert.match(dialog, /env\(safe-area-inset-bottom\)/, 'the drawer clears the home indicator');
  });

  it('adds the storefront chrome without changing the admin dialog default', () => {
    const dialog = readFileSync(resolve(process.cwd(), 'src/components/ui/dialog.tsx'), 'utf8');
    const sfChrome = dialog.slice(dialog.indexOf('storefront: {'), dialog.indexOf('} as const;'));
    assert.doesNotMatch(sfChrome, /\bcp-[a-z]/, 'the storefront chrome must not carry admin tokens');
    assert.match(sfChrome, /bg-sf-surface/);
    assert.match(sfChrome, /border-sf-edge/);
    assert.match(sfChrome, /font-display/, 'the drawer heading uses the display face');
    // The admin default is untouched: still the panel chrome, still the default.
    const panelChrome = dialog.slice(dialog.indexOf('panel: {'), dialog.indexOf('storefront: {'));
    assert.match(panelChrome, /bg-surface/);
    assert.match(panelChrome, /--radius-cp/);
    assert.match(dialog, /surface = 'panel'/);
    assert.match(dialog, /data-surface=\{surface === 'storefront'/);
  });

  it('returns focus to the cart opener instead of leaving it on <body>', () => {
    const drawer = readFileSync(resolve(process.cwd(), 'src/components/storefront/cart-drawer.tsx'), 'utf8');
    const header = readFileSync(resolve(process.cwd(), 'src/components/storefront/storefront-header.tsx'), 'utf8');
    const dialog = readFileSync(resolve(process.cwd(), 'src/components/ui/dialog.tsx'), 'utf8');
    // The opener is remembered before Radix moves focus, and the close event is
    // handled rather than left to Radix (there is no Dialog.Trigger to restore).
    assert.match(drawer, /onOpenAutoFocus=\{rememberOpener\}/);
    assert.match(drawer, /onCloseAutoFocus=\{returnFocus\}/);
    assert.match(drawer, /resolveFocusReturn\(opener, trigger\)/);
    // Last resort when both preferred targets are gone: the page's own heading.
    assert.match(drawer, /focusStorefrontLandmark\(document\)/);
    // A stable fallback target that still exists when the opener does not.
    assert.match(header, /data-cart-trigger/);
    // The shared Modal only forwards the events; admin passes neither.
    assert.match(dialog, /onOpenAutoFocus\?: \(event: Event\) => void/);
    assert.match(dialog, /onCloseAutoFocus\?: \(event: Event\) => void/);
    assert.match(dialog, /onCloseAutoFocus=\{onCloseAutoFocus\}/);
  });

  it('keeps the catalog on the storefront layer, with no admin token or primitive left', () => {
    const page = readFileSync(resolve(process.cwd(), 'src/app/(storefront)/catalog/(listing)/page.tsx'), 'utf8');
    const browser = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/catalog-browser.tsx'),
      'utf8',
    );
    for (const [name, source] of [
      ['catalog page', page],
      ['catalog browser', browser],
    ] as const) {
      assert.doesNotMatch(source, /\bcp-[a-z]/, `${name} must not use any --cp-* / cp-* utility`);
      assert.doesNotMatch(
        source,
        /--radius-cp|buttonClass\.|inputClass/,
        `${name} must not use admin primitives`,
      );
      assert.doesNotMatch(
        source,
        /\b(bg-surface|text-ink(?![\w-])|border-edge(?![\w-])|border-primary|text-primary|bg-primary)\b/,
        `${name} must not borrow the panel palette`,
      );
    }
    // The editorial controls the brief calls out explicitly.
    assert.match(browser, /sfButton\.primary/, 'load-more / empty-result CTA is the ink button');
    assert.match(browser, /sfField/, 'search and sort use the hairline storefront field');
    assert.match(browser, /sfChip\.active/, 'pressed facets are ink chips');
    assert.match(browser, /accent-sf-ink/, 'checkboxes and range sliders take the ink accent');
    assert.match(browser, /type="range"/);
    assert.match(browser, /border-sf-edge-strong/, 'swatches keep a storefront-visible border');
    assert.match(browser, /aria-expanded=\{filtersOpen\}/, 'mobile filters are a disclosure');
    assert.match(browser, /aria-controls=\{filterPanelId\}/);
    assert.match(
      browser,
      /grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-3/,
      'the real grid and the skeleton share one 2/3-column geometry',
    );
  });

  it('keeps the catalog card on the borderless 4:5 eShop One pattern', () => {
    const card = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/product-card.tsx'),
      'utf8',
    );
    assert.match(card, /aspect-\[4\/5\]/, 'the catalog image uses the shared 4:5 card crop');
    assert.match(card, /width=\{600\}/);
    assert.match(card, /height=\{750\}/);
    assert.doesNotMatch(card, /aspect-\[3\/4\]/, 'the catalog card must not drift back to 3:4');
    assert.match(card, /sf-sale-badge/, 'discounts use the tiny pill sale badge');
    assert.doesNotMatch(card, /rounded-sf-lg|shadow-sf-(soft|card)/, 'the card is quiet, not a framed tile');
  });

  it('announces filter updates with the shared skeleton', () => {
    const browser = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/catalog-browser.tsx'),
      'utf8',
    );
    assert.match(browser, /useTransition/, 'filter updates run as a transition');
    assert.match(browser, /aria-busy=\{isPending\}/, 'the results panel exposes its busy state');
    assert.match(browser, /ProductGridSkeleton/, 'filter updates hold the product skeleton');
    assert.match(browser, /در حال به‌روزرسانی نتایج…/, 'the update has a Persian live status');
    assert.match(
      browser,
      /applyFilters\(cards, filters, popularSlugs\)/,
      'filtering stays client-side and instant',
    );
    assert.match(browser, /paginate\(filtered, page, CATALOG_PAGE_SIZE\)/, 'pagination stays intact');
  });

  it('preserves the catalog accessibility and instant-filter contract', () => {
    const browser = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/catalog-browser.tsx'),
      'utf8',
    );
    assert.match(browser, /aria-pressed=\{filters\.category === null\}/);
    assert.match(browser, /aria-pressed=\{filters\.sizes\.includes\(size\)\}/);
    assert.match(browser, /aria-pressed=\{filters\.colors\.includes\(color\.name\)\}/);
    assert.match(browser, /role="status"/);
    assert.match(browser, /aria-label="فیلترهای فهرست محصولات"/);
    assert.match(browser, /aria-describedby=\{fieldId\('price-bounds'\)\}/);
    // Filtering still runs in the browser over the published cards.
    assert.match(browser, /applyFilters\(cards, filters, popularSlugs\)/);
  });

  it('shapes the grid skeleton like the borderless 4:5 catalog card', () => {
    const skeleton = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/product-grid-skeleton.tsx'),
      'utf8',
    );
    assert.match(skeleton, /aspect-\[4\/5\]/, 'the image block matches the card crop');
    assert.doesNotMatch(skeleton, /aspect-\[3\/4\]/, 'the skeleton must not drift back to 3:4');
    assert.match(
      skeleton,
      /grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-3/,
      'the grid rhythm matches the catalog: two-up on phone/tablet, three-up on desktop',
    );
    assert.doesNotMatch(skeleton, /\bcp-[a-z]|--radius-cp|bg-surface-muted/);
    assert.match(skeleton, /bg-sf-muted/);
  });

  it('renders the unavailable notice as an editorial notice, not an admin banner', () => {
    const notice = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/storefront-unavailable.tsx'),
      'utf8',
    );
    assert.doesNotMatch(notice, /<Banner/);
    assert.match(notice, /role="status"/, 'the failure is still announced');
    assert.match(notice, /border-sf-edge/, 'hairline instead of the warning fill');
    assert.match(notice, /font-display/);
  });

  it('keeps the PDP on the storefront layer, with no admin token or primitive left', () => {
    const page = readFileSync(
      resolve(process.cwd(), 'src/app/(storefront)/products/[slug]/page.tsx'),
      'utf8',
    );
    const experience = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/product-experience.tsx'),
      'utf8',
    );
    const gallery = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/product-gallery.tsx'),
      'utf8',
    );
    for (const [name, source] of [
      ['PDP page', page],
      ['PDP buy box', experience],
      ['PDP gallery', gallery],
    ] as const) {
      assert.doesNotMatch(source, /\bcp-[a-z]/, `${name} must not use any --cp-* / cp-* utility`);
      assert.doesNotMatch(
        source,
        /--radius-cp|buttonClass\.|inputClass|\bBadge\b/,
        `${name} must not use admin primitives`,
      );
      assert.doesNotMatch(
        source,
        /\b(bg-surface|text-ink(?![\w-])|border-edge(?![\w-])|border-primary|text-primary|bg-primary)\b/,
        `${name} must not borrow the panel palette`,
      );
    }
    assert.match(page, /font-display text-sf-title/, 'the PDP heading uses the display face');
    assert.match(page, /border-sf-edge/);
    // Purchase controls precede the long description in document order.
    assert.ok(
      page.indexOf('<ProductExperience') < page.indexOf('id="pdp-description"'),
      'the buy box must come before the description section',
    );
    assert.match(experience, /surface="storefront"/, 'only the size-chart modal asks for storefront chrome');
    assert.match(experience, /onCloseAutoFocus=\{/);
    assert.match(experience, /sizeGuideRef\.current\?\.focus\(\)/);
    assert.match(experience, /sfButton\.primary/);
    assert.match(experience, /sfChip\.active/);
    assert.match(experience, /aria-pressed=\{selectedSize === size\}/);
    assert.match(experience, /role="group"/);
    assert.match(experience, /STOCK_LEVEL_LABELS\[level\]/);
    assert.match(experience, /افزودن به سبد خرید/);
    assert.match(experience, /type="range"|select/, 'quantity stays a real form control');
    assert.match(gallery, /aspect-\[4\/5\]/, 'the 4:5 hero matches the catalog card crop');
    assert.doesNotMatch(gallery, /aspect-\[3\/4\]/, 'the gallery must not fall back to 3:4');
    assert.match(gallery, /aria-current=\{imageIndex === index\}/);
    assert.doesNotMatch(gallery, /border-primary/);
  });

  it('aligns the 360 viewer and the PDP loading skeleton with the 4:5 editorial system', () => {
    const viewer = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/product-360-viewer.tsx'),
      'utf8',
    );
    assert.match(viewer, /aspect-\[4\/5\]/, 'the 360 stage matches the 4:5 gallery');
    assert.doesNotMatch(viewer, /aspect-\[3\/4\]/, 'the stage must not fall back to 3:4');
    assert.match(viewer, /name="spinFrame"/, 'the scrub control stays a named range input');
    assert.match(viewer, /touchmove/, 'touchmove is handled so a swipe does not scroll the page');
    assert.match(viewer, /passive: false/, 'the touchmove listener is non-passive so preventDefault works');
    assert.match(viewer, /transition-opacity/, 'the first-load drag hint fades out on interaction');
    assert.match(viewer, /FRICTION_PER_MS/, 'release inertia decays over time');

    const loading = readFileSync(
      resolve(process.cwd(), 'src/app/(storefront)/products/[slug]/loading.tsx'),
      'utf8',
    );
    assert.match(loading, /aria-busy="true"/, 'the loading region is marked busy');
    assert.match(loading, /role="status"/, 'the wait is announced once');
    assert.match(loading, /در حال بارگذاری محصول/, 'the status line is in Persian');
    assert.match(loading, /aspect-\[4\/5\]/, 'the skeleton reserves the 4:5 gallery stage');
    assert.match(loading, /aspect-\[3\/4\]/, 'the related rail skeleton reserves the 3:4 card crop');
    assert.match(loading, /motion-reduce:animate-none/, 'skeleton animation stops for reduced motion');
    assert.match(loading, /lg:grid-cols-\[minmax\(0,7fr\)_minmax\(0,5fr\)\]/, 'the desktop split is reserved');
    assert.match(loading, /auto-cols-\[13rem\]/, 'the related rail geometry is reserved');

    const layout = readFileSync(
      resolve(process.cwd(), 'src/app/(storefront)/products/[slug]/layout.tsx'),
      'utf8',
    );
    assert.match(layout, /getPublishedProduct/, 'the layout resolves the slug before streaming');
    assert.match(layout, /notFound\(\)/, 'an unknown slug keeps a hard 404 above the skeleton');

    const experience = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/product-experience.tsx'),
      'utf8',
    );
    assert.match(experience, /data-pdp-sticky-bar/, 'the sticky phone bar is preserved');
    assert.match(experience, /data-visible=\{showStickyBar/, 'the sticky bar exposes its state');
    assert.match(experience, /disabled:text-sf-ink-muted/, 'disabled variant chips stay legible');
  });

  it('keeps the checkout shell and inline order result on the storefront layer', () => {
    const page = readFileSync(resolve(process.cwd(), 'src/app/(storefront)/checkout/page.tsx'), 'utf8');
    const form = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/checkout-form.tsx'),
      'utf8',
    );

    for (const [name, source] of [
      ['checkout page', page],
      ['checkout form', form],
    ] as const) {
      assert.doesNotMatch(source, /\bcp-[a-z]/, `${name} must not use any --cp-* / cp-* utility`);
      assert.doesNotMatch(
        source,
        /--radius-cp|buttonClass\.|inputClass|\b(Badge|Banner|Card|CardHeader|Table|Th|Td)\b/,
        `${name} must not use admin primitives`,
      );
      assert.doesNotMatch(
        source,
        /\b(bg-surface|text-ink(?![\w-])|border-edge(?![\w-])|border-primary|text-primary|bg-primary)\b/,
        `${name} must not borrow the panel palette`,
      );
    }

    const header = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/checkout-page-header.tsx'),
      'utf8',
    );
    assert.match(page, /<CheckoutPageHeader/, 'the checkout page uses the shared editorial header');
    assert.match(header, /SectionEyebrow/, 'the checkout heading is editorial');
    assert.match(header, /font-display text-sf-title/, 'the checkout heading uses the display face');
    assert.match(header, /border-sf-edge/);

    assert.match(form, /sfButton\.primary/, 'the submit CTA is the ink button');
    assert.match(form, /sfField/, 'the checkout fields use the storefront field');
    assert.match(form, /سبد خرید خالی است/, 'the empty-cart state is present');
    assert.match(form, /name="checkout-shipping"/, 'shipping stays a real radio group');
    assert.match(form, /aria-busy=\{busy\}/, 'the in-flight submit state is preserved');
    assert.match(form, /role="alert"/, 'field errors remain announced');
    assert.match(form, /role="status"/, 'notices and the result remain a live region');
    assert.match(form, /PAYMENT_STATUS_LABELS\[result\.payment\.status\]/, 'the gateway status is shown');
    assert.match(
      form,
      /پرداخت آنلاین انجام نشده/,
      'the sandbox success state never implies a completed payment',
    );
    assert.doesNotMatch(form, /پرداخت با موفقیت/);
    assert.match(form, /id="checkout-result-title"/, 'the inline order result is labelled');
  });

  it('keeps the checkout shell skeleton, required fields and 48px shipping controls', () => {
    const page = readFileSync(resolve(process.cwd(), 'src/app/(storefront)/checkout/page.tsx'), 'utf8');
    const loading = readFileSync(
      resolve(process.cwd(), 'src/app/(storefront)/checkout/loading.tsx'),
      'utf8',
    );
    const header = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/checkout-page-header.tsx'),
      'utf8',
    );
    const skeleton = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/checkout-skeleton.tsx'),
      'utf8',
    );
    const form = readFileSync(
      resolve(process.cwd(), 'src/components/storefront/checkout-form.tsx'),
      'utf8',
    );
    const css = CSS;

    assert.match(page, /<CheckoutPageHeader/, 'the page owns the single editorial heading');
    assert.doesNotMatch(loading, /<h1[\s>]/, 'the loading shell adds no duplicate heading');
    assert.match(loading, /aria-hidden="true"/, 'the shell header placeholder is hidden from assistive tech');
    assert.match(loading, /<CheckoutFormSkeleton/, 'the loading shell reserves the form and summary');
    assert.match(header, /font-display text-sf-title/, 'the shared header keeps the display face');
    assert.match(skeleton, /aria-busy="true"/, 'the skeleton marks the busy region');
    assert.match(skeleton, /role="status"/, 'the skeleton announces the wait once');
    assert.match(skeleton, /motion-reduce:animate-none/, 'skeleton animation stops for reduced motion');
    assert.match(skeleton, /lg:grid-cols-\[minmax\(0,7fr\)_minmax\(0,5fr\)\]/, 'the desktop split is reserved');
    assert.match(skeleton, /sm:grid-cols-2/, 'the paired field layout is reserved');
    assert.match(form, /CheckoutFormSkeleton/, 'the pre-hydration form shows the shared skeleton');
    assert.match(form, /aria-required="true"/, 'required fields announce their state without native blocking');
    assert.match(form, /sf-radio/, 'shipping radios keep the storefront radio control');
    assert.match(form, /flex min-h-12 cursor-pointer items-start/, 'the shipping label row owns the 48px target');
    assert.match(form, /grid-cols-1 gap-6 sm:grid-cols-2/, 'fields pair on tablet and desktop');
    assert.match(css, /\.sf-radio\s*\{/, 'the radio control uses the storefront token CSS');
    assert.match(css, /\.sf-radio\s*\{[\s\S]*?width: 1\.25rem;[\s\S]*?height: 1\.25rem;/, 'the radio glyph is 20px inside the 48px label row');
    assert.match(css, /\.sf-checkbox\s*\{[\s\S]*?width: 1\.25rem;[\s\S]*?height: 1\.25rem;/, 'the checkbox glyph is 20px inside the 48px label row');
    assert.match(form, /PAYMENT_STATUS_LABELS\[result\.payment\.status\]/, 'fail-closed payment reporting is untouched');
    assert.match(form, /submitCheckout\(/, 'the submission pipeline is untouched');
  });

  it('keeps every heading on the primary Persian face', () => {
    assert.match(
      CSS,
      /--font-display:\s*[\s\S]{0,160}?var\(--font-vazirmatn\)/,
      'font-display resolves to the self-hosted Vazirmatn face',
    );
    assert.doesNotMatch(
      CSS,
      /--font-display:[^;]*Times New Roman/,
      'font-display must not fall back to a system serif face',
    );
    assert.match(
      CSS,
      /h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6\s*\{[^}]*font-family:\s*var\(--font-sans\)/,
      'base headings inherit the primary Persian font explicitly',
    );
  });

  it('encodes direction nowhere in the storefront tokens', () => {
    // RTL is a document-level switch (src/lib/document.ts); a storefront token
    // must not hard-code a side, or the two would fight after a dir change.
    const sfBlock = CSS.slice(CSS.indexOf('--sf-canvas'), CSS.indexOf('@theme inline'));
    assert.doesNotMatch(sfBlock, /left|right/i, 'storefront tokens must stay direction-neutral');
  });
});
