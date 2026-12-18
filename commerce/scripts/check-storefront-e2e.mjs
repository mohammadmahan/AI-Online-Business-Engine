#!/usr/bin/env node
/**
 * LSE — repeatable local browser check for the existing storefront.
 *
 * Two modes, both loopback-only:
 *
 *   node scripts/check-storefront-e2e.mjs
 *     Full journey against a disposable, seeded local database:
 *     home -> catalog -> PDP -> cart persistence -> synthetic checkout ->
 *     merchant order reconciliation, plus status/layout/accessibility guards.
 *
 *   node scripts/check-storefront-e2e.mjs --fail-closed
 *     Against a server started WITHOUT DATABASE_URL: every data surface must
 *     say it is unavailable and checkout must render no customer form.
 *
 * This runner adds no browser dependency: playwright-core is already installed
 * and the local system Chrome is used. It is NOT a production check, creates
 * only synthetic local data, and refuses every non-loopback base URL.
 */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const args = new Set(process.argv.slice(2));
const failClosedMode = args.has('--fail-closed');
const base = (process.env.COMMERCE_BASE_URL || 'http://127.0.0.1:13002').replace(/\/$/, '');
const chromePath =
  process.env.CHROME_PATH ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/usr/bin/google-chrome');

const adminUsername = process.env.ADMIN_USERNAME?.trim() ?? '';
const adminPassword = process.env.ADMIN_PASSWORD ?? '';

let passed = 0;
let failed = 0;

function record(ok, label, detail = '') {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
}

function refuse(message) {
  console.error(`REFUSED ${message}`);
  process.exit(2);
}

function checkLoopbackBase() {
  let url;
  try {
    url = new URL(base);
  } catch {
    refuse(`COMMERCE_BASE_URL is not a URL: ${base}`);
  }
  const loopback = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
  if (!loopback.has(url.hostname) || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
    refuse(`COMMERCE_BASE_URL must be loopback HTTP(S), got ${base}`);
  }
}

async function textOf(locator) {
  return (await locator.innerText()).replace(/\s+/g, ' ').trim();
}

/** Persian/Arabic digits -> Latin, so counts and Toman amounts can be compared. */
function latinDigits(value) {
  return value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
}

function parseFaInt(value) {
  const match = latinDigits(value).match(/\d+/);
  return match === null ? Number.NaN : Number(match[0]);
}

function parseToman(value) {
  const digits = latinDigits(value).replace(/[^\d]/g, '');
  return digits === '' ? Number.NaN : Number(digits);
}

async function waitForHeading(page, name) {
  await page.getByRole('heading', { name }).first().waitFor({ state: 'visible', timeout: 15_000 });
}

async function checkLayout(page, path, width) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 30_000 });
  const measured = await page.evaluate(() => ({
    vw: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    direction: getComputedStyle(document.body).direction,
    h1Count: document.querySelectorAll('h1').length,
    unnamedButtons: [...document.querySelectorAll('button')].filter((button) => {
      const text = (button.textContent ?? '').trim();
      return text === '' && !button.getAttribute('aria-label') && !button.getAttribute('title');
    }).length,
  }));
  record(measured.scrollWidth <= measured.vw + 1, `layout ${path} ${width}px no horizontal overflow`, `${measured.scrollWidth} <= ${measured.vw}`);
  record(measured.direction === 'rtl', `layout ${path} ${width}px RTL`, measured.direction);
  record(measured.h1Count === 1, `layout ${path} ${width}px one h1`, String(measured.h1Count));
  record(measured.unnamedButtons === 0, `layout ${path} ${width}px buttons named`, String(measured.unnamedButtons));
}

async function runFailClosed(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'fa-IR' });
  const page = await context.newPage();
  const paths = ['/', '/catalog', '/products/manto-katan-jelo-baste', '/checkout'];

  for (const path of paths) {
    await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 30_000 });
    const body = await page.locator('body').innerText();
    record(
      body.includes('در این لحظه نمایش داده نمی‌شود'),
      `fail-closed ${path} unavailable notice`,
    );
  }

  await page.goto(`${base}/checkout`, { waitUntil: 'networkidle' });
  record(
    (await page.locator('form[aria-label="فرم تسویهٔ خرید"]').count()) === 0,
    'fail-closed checkout renders no customer form',
  );

  await checkLayout(page, '/catalog', 320);
  await checkLayout(page, '/checkout', 390);
  await context.close();
}

async function runFull(browser) {
  if (adminUsername === '' || adminPassword === '') {
    refuse('ADMIN_USERNAME and ADMIN_PASSWORD are required for the merchant reconciliation step');
  }

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'fa-IR',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();

  // Stable start: this run owns the synthetic basket it creates.
  await page.goto(`${base}/`, { waitUntil: 'networkidle', timeout: 30_000 });
  await page.evaluate(() => window.localStorage.clear());

  await page.reload({ waitUntil: 'networkidle' });
  await waitForHeading(page, /اندازهٔ درست، رنگ دلخواه/);
  const homeBody = await page.locator('body').innerText();
  record(!homeBody.includes('در این لحظه نمایش داده نمی‌شود'), 'home data surface available');
  record(homeBody.includes('مانتو') && homeBody.includes('شومیز'), 'home renders seeded categories');

  await page.getByRole('link', { name: 'دیدن همهٔ محصولات', exact: true }).click();
  await page.waitForURL('**/catalog', { timeout: 15_000 });
  await page.locator('article h3').first().waitFor({ timeout: 15_000 });
  const catalogStatus = page.locator('p[role="status"]').filter({ hasText: 'محصول' }).first();
  await catalogStatus.waitFor({ state: 'visible', timeout: 10_000 });
  const totalProducts = parseFaInt(await textOf(catalogStatus));
  const firstPageCount = await page.locator('article h3').count();
  record(totalProducts >= 8, 'catalog shows the rich seeded catalog', `${totalProducts} products`);
  record(
    firstPageCount === Math.min(totalProducts, 9),
    'catalog renders one full page of products',
    `${firstPageCount} cards`,
  );

  // Phase 2B intentionally starts the phone filter panel collapsed so the grid
  // is visible on arrival. Open it through the real disclosure before typing.
  const filtersToggle = page.getByRole('button', { name: /^فیلترها/ });
  if ((await filtersToggle.getAttribute('aria-expanded')) !== 'true') {
    await filtersToggle.click();
  }
  record(
    (await filtersToggle.getAttribute('aria-expanded')) === 'true',
    'catalog filter disclosure opens on a phone',
  );

  const search = page.getByRole('searchbox', { name: 'جست‌وجو' });
  await search.waitFor({ state: 'visible', timeout: 10_000 });
  await search.fill('پالتو');
  await page.getByRole('heading', { name: 'پالتو بلند کشمیر' }).waitFor({ timeout: 10_000 });
  const filteredStatus = await textOf(page.locator('p[role="status"]').filter({ hasText: 'محصول' }).first());
  record(parseFaInt(filteredStatus) === 1, 'catalog search narrows to one product', filteredStatus);

  await search.fill('zzzz-no-match');
  await page.getByText('محصولی با این فیلترها پیدا نشد.').waitFor({ timeout: 10_000 });
  record(true, 'catalog no-match empty state');
  await page
    .getByRole('dialog', { name: 'فیلترهای فهرست محصولات' })
    .getByRole('button', { name: 'پاک کردن فیلترها' })
    .click();
  await page.waitForFunction(
    (expected) => document.querySelectorAll('article h3').length === expected,
    Math.min(totalProducts, 9),
    { timeout: 10_000 },
  );
  record(true, 'catalog clear filters restores the full first page');

  await page.goto(`${base}/products/palto-kashmir-blend`, { waitUntil: 'networkidle' });
  await waitForHeading(page, 'پالتو بلند کشمیر');
  const colourGroup = page.getByRole('group', { name: 'رنگ' });
  const sizeGroup = page.getByRole('group', { name: 'اندازه' });
  await colourGroup.getByRole('button', { name: /^زیتونی/ }).click();
  await sizeGroup.getByRole('button', { name: /^S/ }).click();
  record(
    (await textOf(page.locator('body'))).includes('موجودی محدود'),
    'PDP marks a low-stock size',
  );
  await colourGroup.getByRole('button', { name: /^مشکی/ }).click();
  record(
    await sizeGroup.getByRole('button', { name: /^XL/ }).isDisabled(),
    'PDP disables an out-of-stock size',
  );
  await colourGroup.getByRole('button', { name: /^شتری/ }).click();
  await sizeGroup.getByRole('button', { name: /^M/ }).click();
  const pdpText = await textOf(page.locator('body'));
  record(pdpText.includes('موجود') && pdpText.includes('۴٬۲۹۰٬۰۰۰'), 'PDP shows stock availability and the seeded price');
  await page.getByRole('button', { name: 'افزودن به سبد خرید' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.waitFor({ state: 'visible', timeout: 10_000 });
  const drawerText = await textOf(drawer);
  record(
    drawerText.includes('پالتو بلند کشمیر') &&
      drawerText.includes('M') &&
      drawerText.includes('۴٬۲۹۰٬۰۰۰'),
    'cart drawer contains chosen product/size and its price',
  );
  await page.getByRole('button', { name: 'افزودن یک عدد به پالتو بلند کشمیر' }).click();
  await page.waitForFunction(() => {
    const live = document.querySelector('[role="dialog"] [aria-live="polite"]');
    return live?.textContent?.trim() === '۲';
  }, null, { timeout: 10_000 });
  record(true, 'cart quantity increments to two');

  const decrement = page.getByRole('button', { name: 'کاهش تعداد پالتو بلند کشمیر' });
  await decrement.click();
  await page.waitForFunction(
    () => document.querySelector('[role="dialog"] [aria-live="polite"]')?.textContent?.trim() === '۱',
    null,
    { timeout: 10_000 },
  );
  record(await decrement.isDisabled(), 'cart line decrements to one and the minus control stops');

  const increment = page.getByRole('button', { name: 'افزودن یک عدد به پالتو بلند کشمیر' });
  for (const expected of ['۲', '۳', '۴', '۵']) {
    await increment.click();
    await page.waitForFunction(
      (value) =>
        document.querySelector('[role="dialog"] [aria-live="polite"]')?.textContent?.trim() ===
        value,
      expected,
      { timeout: 10_000 },
    );
  }
  record(await increment.isDisabled(), 'cart line stops at the five-piece maximum');

  await page.getByRole('button', { name: 'حذف پالتو بلند کشمیر از سبد خرید' }).click();
  await drawer.getByText('سبد خرید خالی است').waitFor({ state: 'visible', timeout: 10_000 });
  record(
    // Radix marks the page behind the modal as aria-hidden, so query the trigger
    // directly instead of by role while the drawer is still open.
    (await page.locator('[data-cart-trigger]').getAttribute('aria-label')) === 'سبد خرید',
    'removing the only line empties the cart and clears the badge',
  );
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'hidden', timeout: 10_000 });

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('[data-cart-trigger]').click();
  await drawer.getByText('سبد خرید خالی است').waitFor({ state: 'visible', timeout: 10_000 });
  record(true, 'an empty cart stays empty after reload');
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'hidden', timeout: 10_000 });

  // Rebuild one line for the checkout journey after the removal boundary.
  await page.getByRole('group', { name: 'رنگ' }).getByRole('button', { name: /^شتری/ }).click();
  await page.getByRole('group', { name: 'اندازه' }).getByRole('button', { name: /^M/ }).click();
  await page.getByRole('button', { name: 'افزودن به سبد خرید' }).click();
  await drawer.waitFor({ state: 'visible', timeout: 10_000 });
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'hidden', timeout: 10_000 });

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /سبد خرید، ۱ کالا/ }).waitFor({ timeout: 10_000 });
  record(true, 'cart survives reload through localStorage');

  await page.goto(`${base}/checkout`, { waitUntil: 'networkidle' });
  const checkoutForm = page.locator('form[aria-label="فرم تسویهٔ خرید"]');
  await checkoutForm.waitFor({ state: 'visible', timeout: 15_000 });

  // Client-side validation must take the keyboard to the first invalid field,
  // not leave it on the submit button while three alerts render elsewhere.
  await page.getByRole('button', { name: 'ثبت سفارش' }).click();
  await page.locator('#checkout-name-error').waitFor({ state: 'visible', timeout: 10_000 });
  await page.waitForFunction(() => document.activeElement?.id === 'checkout-name', null, {
    timeout: 5_000,
  });
  record(true, 'invalid submit focuses the first invalid field');
  record(
    (await page.locator('#checkout-name').getAttribute('aria-invalid')) === 'true' &&
      (await page.locator('#checkout-name').getAttribute('aria-describedby')) ===
        'checkout-name-error',
    'the focused field carries its invalid state and error description',
  );
  // Five alerts: the city error is intentionally skipped while the province is
  // empty, so the customer is not blamed twice for one missing choice.
  await page.waitForFunction(() => document.querySelectorAll('[role="alert"]').length === 5, null, {
    timeout: 5_000,
  });
  record(true, 'all required-field errors are announced');

  await page.getByLabel('نام و نام خانوادگی').fill('کاربر آزمایشی فاز دو');
  await page.getByLabel('شمارهٔ موبایل').fill('09123334455');
  await page.getByLabel('استان').selectOption({ label: 'تهران' });
  await page.getByLabel('شهر').selectOption({ label: 'تهران' });
  await page.getByLabel('نشانی').fill('خیابان آزمایشی، پلاک ۱، واحد ۱');
  await page.getByLabel('کد پستی').fill('1111111111');

  // The structured address composes province، city، street for coverage, so the
  // city-scoped local courier is eligible for Tehran alongside the two
  // nationwide carriers.
  const carrierRadios = page.locator('input[name="checkout-shipping"]');
  await page.waitForFunction(
    () => document.querySelectorAll('input[name="checkout-shipping"]').length === 3,
    null,
    { timeout: 10_000 },
  );
  const carrierLabels = await page
    .locator('input[name="checkout-shipping"]')
    .evaluateAll((inputs) =>
      inputs.map((input) => input.closest('label')?.textContent?.replace(/\s+/g, ' ').trim() ?? ''),
    );
  record(
    carrierLabels.length === 3 &&
      carrierLabels[0].includes('پست ایران') &&
      carrierLabels[1].includes('تیپاکس') &&
      carrierLabels[2].includes('پیک محلی'),
    'checkout shows all three eligible carriers in priority order',
    carrierLabels.join(' | '),
  );
  record(await carrierRadios.first().isChecked(), 'first eligible carrier is preselected');
  await page.getByRole('radio', { name: /پیک محلی/ }).check();
  record(await page.getByRole('radio', { name: /پیک محلی/ }).isChecked(), 'carrier selection is changeable');
  await page.getByRole('radio', { name: /پست ایران/ }).check();

  // An unknown coupon is a server refusal, not a client-side guess. The form
  // must stay usable and show the exact reason before the valid submission.
  await page.getByLabel('کد تخفیف').fill('NO-SUCH-CODE');
  await page.getByRole('button', { name: 'ثبت سفارش' }).click();
  await page.getByText('کد تخفیف معتبر نیست.').waitFor({ state: 'visible', timeout: 20_000 });
  record(
    (await checkoutForm.count()) === 1 &&
      (await page.locator('body').innerText()).includes('[couponCode]'),
    'invalid coupon shows a refusal and keeps the checkout form',
  );

  await page.getByLabel('کد تخفیف').fill('VINTAGE10');
  await page.getByRole('button', { name: 'ثبت سفارش' }).click();
  await page.getByText('مهلت استفاده از این کد تخفیف گذشته است.').waitFor({ state: 'visible', timeout: 20_000 });
  record((await checkoutForm.count()) === 1, 'expired coupon is refused and the form stays');

  await page.getByLabel('کد تخفیف').fill('WELCOME15');
  await page.getByRole('button', { name: 'ثبت سفارش' }).click();
  await page.getByRole('heading', { name: 'سفارش ثبت شد' }).waitFor({ timeout: 30_000 });
  const successText = await page.locator('body').innerText();
  record(successText.includes('UNAVAILABLE'), 'checkout reports fail-closed payment status');
  record(successText.includes('اعمال شد'), 'success page marks the coupon as applied');
  const orderId = successText.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
  )?.[0];
  record(typeof orderId === 'string', 'checkout returns a synthetic order id', orderId ?? 'missing');
  record(
    (await page.getByRole('button', { name: 'سبد خرید', exact: true }).count()) === 1,
    'cart clears after successful order',
  );

  const successSection = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'سفارش ثبت شد' }) });
  const trackHref = await successSection
    .getByRole('link', { name: 'صفحهٔ پیگیری سفارش' })
    .getAttribute('href');
  record(
    trackHref?.includes('phone=09123334455') ?? false,
    'success tracking link carries the customer phone',
    trackHref ?? 'missing',
  );
  const totalRows = await successSection
    .locator('dl')
    .last()
    .locator('div')
    .evaluateAll((rows) =>
      rows.map((row) => ({
        label: row.querySelector('dt')?.textContent?.trim() ?? '',
        value: row.querySelector('dd')?.textContent?.trim() ?? '',
      })),
    );
  const totalValue = (label) =>
    parseToman(totalRows.find((row) => row.label.startsWith(label))?.value ?? '');
  const subtotal = totalValue('جمع کالاها');
  const discount = totalValue('تخفیف');
  const shipping = totalValue('هزینهٔ ارسال');
  const total = totalValue('مبلغ قابل پرداخت');
  record(
    Number.isFinite(subtotal) && discount === Math.floor(subtotal * 0.15),
    'WELCOME15 deducts exactly 15% of the subtotal',
    `${discount} of ${subtotal}`,
  );
  record(
    total === subtotal - discount + shipping,
    'success totals add up',
    `${subtotal} - ${discount} + ${shipping} = ${total}`,
  );

  const orderNumber = typeof orderId === 'string'
    ? orderId.replace(/[^0-9a-zA-Z]/g, '').slice(0, 8).toUpperCase()
    : '';
  await page.goto(`${base}/orders/track?order=${orderNumber}&phone=09123334455`, {
    waitUntil: 'networkidle',
  });
  const trackText = await textOf(page.locator('body'));
  record(trackText.includes('در انتظار پرداخت'), 'tracking page shows the initial PENDING status');
  record(trackText.includes('هنوز ثبت نشده'), 'tracking page shows no tracking code before shipment');
  record(trackText.includes('پست ایران'), 'tracking page shows the stored carrier');

  if (typeof orderId === 'string') {
    await page.goto(`${base}/admin/login`, { waitUntil: 'networkidle' });
    await page.getByLabel('نام کاربری').fill(adminUsername);
    await page.getByLabel('گذرواژه').fill(adminPassword);
    await page.getByRole('button', { name: 'ورود', exact: true }).click();
    await page.waitForFunction(() => location.pathname === '/admin', null, { timeout: 20_000 });
    record(true, 'merchant login succeeds');

    await page.goto(`${base}/admin/orders`, { waitUntil: 'networkidle' });
    await page.locator('table').waitFor({ state: 'visible', timeout: 15_000 });
    const ordersText = await page.locator('body').innerText();
    record(ordersText.includes(orderId.slice(0, 8)), 'merchant order list shows the synthetic order', orderId.slice(0, 8));
    record(ordersText.includes('PENDING'), 'merchant order list shows PENDING');
    record(ordersText.includes('کاربر آزمایشی فاز دو'), 'merchant order list shows synthetic customer');
    record(ordersText.includes('پست ایران'), 'merchant order list shows the stored carrier');

    const orderRow = () => page.locator('tbody tr').filter({ hasText: orderNumber });
    await orderRow().waitFor({ state: 'visible', timeout: 15_000 });
    record((await orderRow().innerText()).includes('PENDING'), 'merchant order row starts PENDING');

    // The row must update from the client state at once, and the same value must
    // survive a reload from the server.
    async function moveStatus(next, label) {
      await orderRow().locator('select').selectOption(next);
      const dialog = page.getByRole('dialog');
      await dialog.waitFor({ state: 'visible', timeout: 10_000 });
      await dialog.getByRole('button', { name: 'تأیید و ثبت' }).click();
      await dialog.waitFor({ state: 'hidden', timeout: 15_000 });
      await page.getByText(`وضعیت به «${label}» تغییر کرد.`).waitFor({ state: 'visible', timeout: 15_000 });
      await page.waitForFunction(
        ({ ref, expected }) => {
          const needle = ref.toLowerCase();
          const row = [...document.querySelectorAll('tbody tr')].find((tr) =>
            tr.textContent?.toLowerCase().includes(needle),
          );
          return row?.textContent?.includes(expected) ?? false;
        },
        { ref: orderNumber, expected: label },
        { timeout: 10_000 },
      );
      record(true, `merchant row updates to ${next} without reload`, label);
      await page.reload({ waitUntil: 'networkidle' });
      await orderRow().waitFor({ state: 'visible', timeout: 15_000 });
      record((await orderRow().innerText()).includes(label), `merchant move to ${next} persists`, label);
    }
    await moveStatus('PAID', 'پرداخت‌شده');
    await moveStatus('PROCESSING', 'در حال پردازش');
    await moveStatus('SHIPPED', 'ارسال‌شده');

    await orderRow().getByRole('button', { name: /ثبت کد رهگیری/ }).click();
    const trackingDialog = page.getByRole('dialog');
    await trackingDialog.waitFor({ state: 'visible', timeout: 10_000 });
    await trackingDialog.locator('#tracking-code').fill('24IR1234567890');
    await trackingDialog.getByRole('button', { name: 'ثبت کد' }).click();
    await trackingDialog.waitFor({ state: 'hidden', timeout: 15_000 });
    await page.waitForFunction(
      (ref) => {
        const needle = ref.toLowerCase();
        const row = [...document.querySelectorAll('tbody tr')].find((tr) =>
          tr.textContent?.toLowerCase().includes(needle),
        );
        return row?.textContent?.includes('24IR1234567890') ?? false;
      },
      orderNumber,
      { timeout: 10_000 },
    );
    record(true, 'merchant row shows the tracking code without reload');
    await page.reload({ waitUntil: 'networkidle' });
    await orderRow().waitFor({ state: 'visible', timeout: 15_000 });
    record((await orderRow().innerText()).includes('24IR1234567890'), 'tracking code persists');

    await page.goto(`${base}/orders/track?order=${orderNumber}&phone=09123334455`, {
      waitUntil: 'networkidle',
    });
    const shippedText = await textOf(page.locator('body'));
    record(
      shippedText.includes('ارسال‌شده') && shippedText.includes('24IR1234567890'),
      'public tracking shows SHIPPED and the tracking code',
    );
  }

  const known = await fetch(`${base}/products/manto-katan-jelo-baste`, { redirect: 'manual' });
  const unknown = await fetch(`${base}/products/no-such-product-lse`, { redirect: 'manual' });
  record(known.status === 200, 'published product HTTP status', String(known.status));
  record(unknown.status === 404, 'unknown product HTTP status is 404, not a soft 200', String(unknown.status));

  for (const width of [320, 390, 1440]) {
    for (const path of ['/', '/catalog', '/checkout', '/cart']) {
      await checkLayout(page, path, width);
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => ({
    tag: document.activeElement?.tagName ?? '',
    label: document.activeElement?.getAttribute('aria-label') ?? '',
  }));
  record(focused.tag !== 'BODY', 'keyboard focus enters an interactive storefront control', focused.tag);

  await context.close();
}

checkLoopbackBase();
if (!existsSync(chromePath)) {
  refuse(`Chrome binary not found at ${chromePath}; set CHROME_PATH`);
}

let browser;
try {
  browser = await chromium.launch({ executablePath: chromePath, headless: true });
  if (failClosedMode) await runFailClosed(browser);
  else await runFull(browser);
} catch (error) {
  failed += 1;
  console.error(`FAIL unexpected browser error: ${error instanceof Error ? error.message : String(error)}`);
} finally {
  await browser?.close();
}

console.log(`SUMMARY mode=${failClosedMode ? 'fail-closed' : 'full'} pass=${passed} fail=${failed} base=${base}`);
process.exit(failed === 0 ? 0 : 1);
