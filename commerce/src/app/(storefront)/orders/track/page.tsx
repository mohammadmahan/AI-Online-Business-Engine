import type { Metadata } from 'next';
import Link from 'next/link';

import { SectionEyebrow, sfButton, sfField } from '@/components/storefront/storefront-primitives';
import { formatCountFa, formatToman } from '@/lib/format';
import { ORDER_STATUS_LABELS } from '@/lib/order-rules';
import { getRepository } from '@/server/db-context';
import { lookupOrderForTracking } from '@/server/services/orders';

/**
 * D-198 A4 — the public order-status page.
 *
 * A buyer looks up ONE order with its order number AND the phone it was placed
 * with. No account, no cookie and no sign-in is involved, and no PII is echoed
 * beyond what the customer already typed: the page shows the status, the parcel
 * tracking code and the order total. The repository requires both values, so a
 * guessed short reference reveals nothing.
 *
 * The lookup is a plain GET form, so the result is a normal server-rendered page
 * and the URL stays shareable. `dynamic` is forced because order status changes
 * between requests; a cached status page would be a lie.
 */

export const metadata: Metadata = {
  title: 'پیگیری سفارش',
  description: 'وضعیت سفارش و کد رهگیری مرسوله با شمارهٔ سفارش و شمارهٔ موبایل.',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

function first(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

export default async function OrderTrackPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const orderNumber = first(params.order);
  const phoneNumber = first(params.phone);
  const submitted = orderNumber.length > 0 || phoneNumber.length > 0;

  const repository = getRepository();
  const order =
    submitted && repository !== null && orderNumber !== '' && phoneNumber !== ''
      ? await lookupOrderForTracking(repository, { orderNumber, phoneNumber })
      : null;

  return (
    <>
      <header className="border-b border-sf-edge pb-8">
        <SectionEyebrow>فروشگاه پوشاک · پیگیری سفارش</SectionEyebrow>
        <h1 className="mt-3 font-display text-sf-title font-semibold leading-[1.25] text-sf-ink">
          پیگیری سفارش
        </h1>
        <p className="mt-3 max-w-2xl text-sf-body leading-relaxed text-sf-ink-muted">
          شمارهٔ سفارش و شمارهٔ موبایلی که سفارش با آن ثبت شده را وارد کنید. نیازی به ورود به
          حساب کاربری نیست.
        </p>
      </header>

      <section aria-labelledby="track-form-title" className="mt-8 max-w-xl">
        <h2 id="track-form-title" className="font-display text-sf-title font-semibold leading-[1.35] text-sf-ink">
          مشخصات سفارش
        </h2>
        <form method="get" className="mt-5 flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="track-order" className="text-sf-caption font-medium text-sf-ink">
              شمارهٔ سفارش
            </label>
            <input
              id="track-order"
              name="order"
              className={sfField}
              dir="ltr"
              required
              defaultValue={orderNumber}
              autoComplete="off"
              placeholder="مثلاً 3F2A9C1B"
            />
            <p className="text-sf-caption leading-relaxed text-sf-ink-muted">
              هشت نویسهٔ اول شناسهٔ سفارش که در پیام تأیید آمده است.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="track-phone" className="text-sf-caption font-medium text-sf-ink">
              شمارهٔ موبایل
            </label>
            <input
              id="track-phone"
              name="phone"
              type="tel"
              className={sfField}
              dir="ltr"
              inputMode="tel"
              required
              defaultValue={phoneNumber}
              autoComplete="tel"
              placeholder="09xxxxxxxxx"
            />
          </div>

          <div>
            <button type="submit" className={sfButton.primary}>
              دیدن وضعیت سفارش
            </button>
          </div>
        </form>
      </section>

      {submitted ? (
        <section aria-live="polite" className="mt-10 max-w-2xl">
          {repository === null ? (
            <p className="rounded-sf-lg border border-sf-accent bg-sf-surface p-4 text-sf-caption leading-relaxed text-sf-ink shadow-sf-soft">
              پیگیری سفارش در حال حاضر در دسترس نیست.
            </p>
          ) : order === null ? (
            <p
              role="status"
              className="rounded-sf-lg border border-sf-edge bg-sf-surface p-4 text-sf-caption leading-relaxed text-sf-ink-muted shadow-sf-soft"
            >
              سفارشی با این شمارهٔ سفارش و شمارهٔ موبایل پیدا نشد. هر دو مقدار را بازبینی کنید؛ هر
              دو باید با همان سفارش هم‌خوان باشند.
            </p>
          ) : (
            <div className="relative overflow-hidden rounded-sf-lg border border-sf-ink bg-sf-surface p-5 shadow-sf-float sm:p-8">
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1 bg-linear-to-l from-transparent via-sf-accent/70 to-transparent"
              />
              <SectionEyebrow>نتیجهٔ پیگیری</SectionEyebrow>
              <h2 className="mt-2 font-display text-sf-title font-semibold leading-[1.35] text-sf-ink">وضعیت سفارش</h2>
              <dl className="mt-5 flex flex-col gap-3 border-y border-sf-edge py-4 text-sf-caption">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-sf-ink-muted">شمارهٔ سفارش</dt>
                  <dd className="sf-code text-sf-ink">{order.orderNumber}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-sf-ink-muted">وضعیت</dt>
                  <dd>
                    <span className="inline-flex items-center gap-2 rounded-sf-pill border border-sf-edge-strong bg-sf-canvas px-3 py-1 text-sf-caption text-sf-ink">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-sf-accent" />
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-sf-ink-muted">تعداد کالا</dt>
                  <dd className="text-sf-ink">{formatCountFa(order.itemCount)}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-sf-ink-muted">مبلغ سفارش</dt>
                  <dd className="text-sf-ink">{formatToman(order.totalAmount)}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-sf-ink-muted">روش ارسال</dt>
                  <dd className="text-sf-ink">{order.carrierName ?? 'ثبت نشده'}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-sf-ink-muted">کد رهگیری مرسوله</dt>
                  <dd className="sf-code text-sf-ink">{order.trackingCode ?? 'هنوز ثبت نشده'}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-sf-ink-muted">تاریخ ثبت</dt>
                  <dd className="text-sf-ink">
                    {new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(
                      order.createdAt,
                    )}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-sf-caption leading-relaxed text-sf-ink-muted">
                {order.paymentMethod === 'CASH_ON_DELIVERY'
                  ? 'پرداخت این سفارش هنگام تحویل انجام می‌شود.'
                  : 'پرداخت آنلاین و وضعیت مرسوله در همین صفحه به‌روز می‌شود.'}
              </p>
              <Link className={sfButton.quiet + ' mt-6'} href="/catalog">
                بازگشت به فهرست محصولات
              </Link>
            </div>
          )}
        </section>
      ) : null}
    </>
  );
}
