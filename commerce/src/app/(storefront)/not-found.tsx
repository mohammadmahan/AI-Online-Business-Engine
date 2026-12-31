import Link from 'next/link';

/**
 * F-14 — storefront 404 rendered inside the storefront shell. The wording is
 * the root 404's existing copy; only the chrome is the storefront's own.
 */
export function StorefrontNotFound() {
  return (
    <section className="mx-auto flex max-w-2xl flex-col items-start gap-4 py-10">
      <p className="sf-eyebrow sf-code">404</p>
      <h1 className="font-display text-sf-title font-bold leading-[1.25] text-sf-ink">این صفحه پیدا نشد</h1>
      <p className="text-sf-body leading-8 text-sf-ink-muted">
        نشانی وارد‌شده وجود ندارد یا محصول مورد نظر دیگر در فروشگاه منتشر نشده است.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          className="inline-flex min-h-12 items-center justify-center rounded-sf bg-sf-primary px-6 text-sf-caption font-semibold text-sf-primary-ink"
          href="/"
        >
          بازگشت به فروشگاه
        </Link>
        <Link
          className="inline-flex min-h-12 items-center justify-center rounded-sf border border-sf-edge-strong bg-sf-surface px-6 text-sf-caption font-medium text-sf-ink"
          href="/catalog"
        >
          فهرست محصولات
        </Link>
      </div>
    </section>
  );
}

export default StorefrontNotFound;
