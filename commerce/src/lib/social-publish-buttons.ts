/**
 * D-203 — Telegram inline buttons for public product posts.
 *
 * The Telegram live photo post can carry URL-only buttons below the photo. The
 * two configured destinations are:
 *
 *  - the public storefront product page, built from PUBLIC_SITE_URL and the
 *    product's immutable slug;
 *  - the shop admin's direct Telegram chat, built from
 *    TELEGRAM_ADMIN_USERNAME.
 *
 * This module is pure: no filesystem, no network and no credential is read
 * here. `PUBLIC_SITE_URL` must be an HTTPS public domain; localhost and IP
 * literals are refused because a Telegram button that opens the customer's own
 * machine is worse than no button at all. Missing or invalid destinations omit
 * only their own button and return a Persian warning; they never fail a post.
 */

export const PUBLIC_SITE_URL_ENV = 'PUBLIC_SITE_URL';
export const TELEGRAM_ADMIN_USERNAME_ENV = 'TELEGRAM_ADMIN_USERNAME';

/** The website button label required by the owner. */
export const WEBSITE_BUTTON_LABEL = '🛍️ خرید از سایت';
/** The direct Telegram order button label required by the owner. */
export const TELEGRAM_ORDER_BUTTON_LABEL = '💬 سفارش در تلگرام';

export const PUBLIC_SITE_MISSING_WARNING =
  'نشانی عمومی سایت (PUBLIC_SITE_URL) تنظیم نشده است؛ دکمهٔ «خرید از سایت» در تلگرام نمایش داده نمی‌شود.';
export const PUBLIC_SITE_INVALID_WARNING =
  'نشانی PUBLIC_SITE_URL باید یک نشانی HTTPS با دامنهٔ عمومی باشد (نه localhost یا IP خصوصی)؛ دکمهٔ «خرید از سایت» حذف می‌شود.';
export const TELEGRAM_ADMIN_MISSING_WARNING =
  'نام کاربری مدیر تلگرام (TELEGRAM_ADMIN_USERNAME) تنظیم نشده است؛ دکمهٔ «سفارش در تلگرام» نمایش داده نمی‌شود.';
export const TELEGRAM_ADMIN_INVALID_WARNING =
  'نام کاربری مدیر تلگرام معتبر نیست (حروف لاتین، عدد و _؛ ۵ تا ۳۲ نویسه با حرف شروع شود)؛ دکمهٔ «سفارش در تلگرام» حذف می‌شود.';

export type PublicSiteUrlResult =
  | { ok: true; baseUrl: string }
  | { ok: false; reason: 'MISSING' | 'INVALID'; warning: string };

export type TelegramAdminResult =
  | { ok: true; username: string; url: string }
  | { ok: false; reason: 'MISSING' | 'INVALID'; warning: string };

export interface SocialTelegramButtonsConfig {
  site: PublicSiteUrlResult;
  admin: TelegramAdminResult;
  warnings: string[];
}

export interface TelegramInlineButton {
  text: string;
  url: string;
}

export type TelegramInlineKeyboard = TelegramInlineButton[][];

/** Conservative Telegram username: 5–32 chars, starts with a letter. */
const TELEGRAM_USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;

/** A public domain name, not localhost and not an IP literal. */
function isPublicDomain(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (host === '' || host.length > 253) {
    return false;
  }
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return false;
  }
  if (host.includes(':')) {
    return false; // IPv6 literal, including ::1
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return false; // IPv4 literal, including 127.0.0.1 and private IPs
  }
  return /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(
    host,
  );
}

/**
 * PUBLIC_SITE_URL must be an HTTPS public domain. The returned `baseUrl` has no
 * trailing slash; any path prefix is kept because a shop may live under one.
 */
export function normalizePublicSiteUrl(
  raw: string | undefined | null,
): PublicSiteUrlResult {
  const value = (raw ?? '').trim();
  if (value === '') {
    return { ok: false, reason: 'MISSING', warning: PUBLIC_SITE_MISSING_WARNING };
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: 'INVALID', warning: PUBLIC_SITE_INVALID_WARNING };
  }
  if (
    url.protocol !== 'https:' ||
    url.username !== '' ||
    url.password !== '' ||
    url.search !== '' ||
    url.hash !== '' ||
    !isPublicDomain(url.hostname)
  ) {
    return { ok: false, reason: 'INVALID', warning: PUBLIC_SITE_INVALID_WARNING };
  }
  const pathname = url.pathname === '/' ? '' : url.pathname.replace(/\/+$/, '');
  return { ok: true, baseUrl: `${url.origin}${pathname}` };
}

/**
 * Telegram admin username: trim, remove leading @, validate conservatively and
 * return both the bare username and the canonical https://t.me/<username> URL.
 */
export function normalizeTelegramAdminUsername(
  raw: string | undefined | null,
): TelegramAdminResult {
  const original = (raw ?? '').trim();
  if (original === '') {
    return { ok: false, reason: 'MISSING', warning: TELEGRAM_ADMIN_MISSING_WARNING };
  }
  const username = original.replace(/^@+/, '');
  if (!TELEGRAM_USERNAME_RE.test(username)) {
    return { ok: false, reason: 'INVALID', warning: TELEGRAM_ADMIN_INVALID_WARNING };
  }
  return { ok: true, username, url: `https://t.me/${username}` };
}

/** Build the canonical public product URL, or null when the base/slug is unusable. */
export function buildProductUrl(
  baseUrl: string | undefined | null,
  slug: string | undefined | null,
): string | null {
  const cleanSlug = (slug ?? '').trim();
  if (cleanSlug === '') {
    return null;
  }
  const site = normalizePublicSiteUrl(baseUrl);
  if (!site.ok) {
    return null;
  }
  return `${site.baseUrl}/products/${encodeURIComponent(cleanSlug)}`;
}

/** Build the direct Telegram admin URL from a username (with or without @). */
export function buildTelegramAdminUrl(
  username: string | undefined | null,
): string | null {
  const admin = normalizeTelegramAdminUsername(username);
  return admin.ok ? admin.url : null;
}

function safeButtonUrl(value: string | undefined | null): string | null {
  const raw = (value ?? '').trim();
  if (raw === '') {
    return null;
  }
  try {
    const url = new URL(raw);
    if (
      url.protocol !== 'https:' ||
      url.username !== '' ||
      url.password !== '' ||
      !isPublicDomain(url.hostname)
    ) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

/**
 * Build the canonical Telegram inline keyboard:
 * one row with Website first and Telegram order second when both are valid;
 * only the configured button(s) otherwise; [] when neither is configured.
 */
export function buildTelegramInlineKeyboard(input: {
  productUrl?: string | null;
  adminUrl?: string | null;
}): TelegramInlineKeyboard {
  const buttons: TelegramInlineButton[] = [];
  const productUrl = safeButtonUrl(input.productUrl);
  if (productUrl !== null) {
    buttons.push({ text: WEBSITE_BUTTON_LABEL, url: productUrl });
  }
  const adminUrl = safeButtonUrl(input.adminUrl);
  if (adminUrl !== null) {
    buttons.push({ text: TELEGRAM_ORDER_BUTTON_LABEL, url: adminUrl });
  }
  return buttons.length === 0 ? [] : [buttons];
}

/** Read ONLY PUBLIC_SITE_URL / TELEGRAM_ADMIN_USERNAME and their warnings. */
export function telegramButtonsConfig(
  env: Record<string, string | undefined> = process.env,
): SocialTelegramButtonsConfig {
  const preferred = (env[PUBLIC_SITE_URL_ENV] ?? '').trim();
  // SOCIAL_STORE_BASE_URL is the legacy name already present in the project;
  // PUBLIC_SITE_URL wins when non-empty, and the legacy value is validated by
  // the same public HTTPS rule so a localhost value can never become a button.
  const siteRaw = preferred !== '' ? env[PUBLIC_SITE_URL_ENV] : env.SOCIAL_STORE_BASE_URL;
  const site = normalizePublicSiteUrl(siteRaw);
  const admin = normalizeTelegramAdminUsername(env[TELEGRAM_ADMIN_USERNAME_ENV]);
  const warnings = [
    ...(site.ok ? [] : [site.warning]),
    ...(admin.ok ? [] : [admin.warning]),
  ];
  return { site, admin, warnings };
}

/** The resolved buttons for one product slug (used by the server renderer). */
export function telegramButtonsForProduct(
  slug: string,
  env: Record<string, string | undefined> = process.env,
): {
  config: SocialTelegramButtonsConfig;
  productUrl: string | null;
  adminUrl: string | null;
  keyboard: TelegramInlineKeyboard;
} {
  const config = telegramButtonsConfig(env);
  const productUrl = config.site.ok ? buildProductUrl(config.site.baseUrl, slug) : null;
  const adminUrl = config.admin.ok ? config.admin.url : null;
  return {
    config,
    productUrl,
    adminUrl,
    keyboard: buildTelegramInlineKeyboard({ productUrl, adminUrl }),
  };
}
