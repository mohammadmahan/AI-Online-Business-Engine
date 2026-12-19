import type { Metadata } from 'next';
import Link from 'next/link';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  Lock,
  MapPin,
  Package,
  Receipt,
  Search,
  Truck,
} from 'lucide-react';

import {
  SectionEyebrow,
  sfButton,
  sfField,
} from '@/components/storefront/storefront-primitives';
import type { OrderStatus } from '@/db/schema';
import { formatCountFa, formatDateFa, formatToman } from '@/lib/format';
import { normalizeOrderNumber, ORDER_STATUS_LABELS } from '@/lib/order-rules';
import { cn } from '@/lib/utils';
import { getRepository } from '@/server/db-context';
import type { PublicOrderTracking } from '@/server/repository';
import { lookupOrderForTracking } from '@/server/services/orders';

/**
 * D-198 A4 — the public order-status page.
 *
 * A buyer looks up ONE order with its order number AND the phone it was placed
 * with. No account, no cookie and no sign-in is involved, and no PII is echoed
 * beyond what the customer already typed: the public contract
 * (`PublicOrderTracking`) intentionally carries no address and no line items.
 * The page shows the status, the progress, the parcel tracking code and the
 * order total. The repository requires both values, so a guessed short
 * reference reveals nothing.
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

const TRACKING_STEPS = [
  { label: 'ثبت سفارش', caption: 'سفارش دریافت شد' },
  { label: 'در حال پردازش', caption: 'آماده‌سازی و بسته‌بندی' },
  { label: 'تحویل به پست', caption: 'سپرده به شرکت پست' },
  { label: 'تحویل مشتری', caption: 'دریافت توسط مشتری' },
] as const;

function first(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function phoneIsPlausible(raw: string): boolean {
  const digits = raw.replace(/[^0-9]/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

/** Map a lifecycle status onto the four customer-facing progress steps. */
function trackingStepIndex(status: OrderStatus): number | null {
  switch (status) {
    case 'PENDING':
    case 'PAID':
      return 0;
    case 'PROCESSING':
      return 1;
    case 'SHIPPED':
      return 2;
    case 'DELIVERED':
      return 3;
    default:
      return null;
  }
}

function OrderProgress({ status }: { status: OrderStatus }) {
  const activeIndex = trackingStepIndex(status);

  if (activeIndex === null) {
    return (
      <div className="mt-6 flex items-start gap-3 rounded-sf border border-sf-accent/40 bg-sf-muted p-4">
        <AlertCircle
          aria-hidden="true"
          size={18}
          strokeWidth={1.5}
          className="mt-0.5 shrink-0 text-sf-accent"
        />
        <div className="min-w-0">
          <p className="font-display text-sm font-semibold text-sf-ink">
            روند ارسال این سفارش متوقف شده است
          </p>
          <p className="mt-1 text-sf-caption leading-relaxed text-sf-ink-muted">
            وضعیت کنونی سفارش «{ORDER_STATUS_LABELS[status]}» است. برای پیگیری بیشتر با پشتیبانی
            فروشگاه تماس بگیرید.
          </p>
        </div>
      </div>
    );
  }

  const delivered = activeIndex === TRACKING_STEPS.length - 1;
  const progress = activeIndex / (TRACKING_STEPS.length - 1);

  return (
    <div className="mt-6" data-track-progress={activeIndex}>
      <div className="relative">
        <span
          aria-hidden="true"
          className="absolute top-[15px] end-[12.5%] start-[12.5%] h-0.5 overflow-hidden rounded-sf-pill bg-sf-edge"
        >
          <span
            className="block h-full w-full origin-right rounded-sf-pill bg-sf-ink transition-transform duration-700 ease-out"
            style={{ transform: `scaleX(${progress})` }}
          />
        </span>

        <ol aria-label="مراحل سفارش" className="grid grid-cols-4">
          {TRACKING_STEPS.map((step, index) => {
            const complete = delivered || index < activeIndex;
            const current = index === activeIndex && !delivered;
            return (
              <li
                key={step.label}
                aria-current={current ? 'step' : undefined}
                className="relative z-10 flex min-w-0 flex-col items-center px-0.5 text-center"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-8 items-center justify-center rounded-sf-pill border font-display text-[0.6875rem] font-bold transition-colors duration-300',
                    complete
                      ? 'border-sf-ink bg-sf-ink text-sf-ink-inverse'
                      : current
                        ? 'border-sf-ink bg-sf-surface text-sf-ink ring-2 ring-sf-ink/15'
                        : 'border-sf-edge-strong bg-sf-surface text-sf-ink-muted',
                  )}
                >
                  {complete ? <Check size={15} strokeWidth={2.5} /> : formatCountFa(index + 1)}
                </span>
                <span
                  className={cn(
                    'mt-2 break-words text-[0.6875rem] leading-5 sm:text-sf-caption',
                    complete || current
                      ? 'font-semibold text-sf-ink'
                      : 'font-medium text-sf-ink-muted',
                  )}
                >
                  {step.label}
                </span>
                <span className="mt-0.5 hidden text-[0.6875rem] leading-5 text-sf-ink-muted sm:block">
                  {step.caption}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function BackToStoreActions() {
  return (
    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <Link className={sfButton.primary} href="/">
        بازگشت به فروشگاه
      </Link>
      <Link className={sfButton.quiet} href="/catalog">
        مشاهدهٔ محصولات
      </Link>
    </div>
  );
}

function TrackedOrder({ order }: { order: PublicOrderTracking }) {
  const halted = trackingStepIndex(order.status) === null;
  const paymentLabel =
    order.paymentMethod === 'CASH_ON_DELIVERY' ? 'پرداخت هنگام تحویل' : 'پرداخت آنلاین';
  const paymentNote =
    order.paymentMethod === 'CASH_ON_DELIVERY'
      ? 'پرداخت این سفارش هنگام تحویل انجام می‌شود.'
      : 'پرداخت آنلاین و وضعیت مرسوله در همین صفحه به‌روز می‌شود.';

  return (
    <>
      <section
        aria-labelledby="track-result-title"
        className="relative overflow-hidden rounded-sf-lg border border-sf-edge bg-sf-surface p-5 shadow-sf-soft sm:p-8"
      >
        <span aria-hidden="true" className="sf-rule-gold absolute inset-x-0 top-0" />

        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <SectionEyebrow>نتیجهٔ پیگیری</SectionEyebrow>
            <h2
              id="track-result-title"
              className="mt-2 font-display text-2xl font-bold leading-[1.35] text-sf-ink sm:text-3xl"
            >
              وضعیت سفارش
            </h2>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sf-caption text-sf-ink-muted">
              <span>شمارهٔ سفارش</span>
              <span className="sf-code font-semibold text-sf-ink">{order.orderNumber}</span>
            </p>
          </div>

          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-2 rounded-sf-pill border px-3 py-1.5 text-sf-caption font-medium text-sf-ink',
              halted
                ? 'border-sf-accent/50 bg-sf-muted'
                : 'border-sf-edge-strong bg-sf-canvas',
            )}
          >
            <span
              aria-hidden="true"
              className={cn('size-2 rounded-full', halted ? 'bg-sf-accent' : 'bg-sf-ink')}
            />
            {ORDER_STATUS_LABELS[order.status]}
          </span>
        </header>

        <OrderProgress status={order.status} />

        <dl className="mt-7 grid grid-cols-1 gap-3 border-t border-sf-edge pt-5 sm:grid-cols-3">
          <div className="min-w-0 rounded-sf border border-sf-edge bg-sf-canvas p-4">
            <dt className="flex items-center gap-2 text-[0.75rem] font-medium text-sf-ink-muted">
              <Truck aria-hidden="true" size={15} strokeWidth={1.5} className="shrink-0" />
              روش ارسال
            </dt>
            <dd className="mt-1.5 break-words text-sm font-semibold text-sf-ink">
              {order.carrierName ?? 'ثبت نشده'}
            </dd>
          </div>

          <div className="min-w-0 rounded-sf border border-sf-edge bg-sf-canvas p-4">
            <dt className="flex items-center gap-2 text-[0.75rem] font-medium text-sf-ink-muted">
              <Package aria-hidden="true" size={15} strokeWidth={1.5} className="shrink-0" />
              کد رهگیری مرسوله
            </dt>
            <dd className="mt-1.5 break-words text-sm font-semibold text-sf-ink">
              {order.trackingCode ? (
                <span className="sf-code break-all">{order.trackingCode}</span>
              ) : (
                'هنوز ثبت نشده'
              )}
            </dd>
          </div>

          <div className="min-w-0 rounded-sf border border-sf-edge bg-sf-canvas p-4">
            <dt className="flex items-center gap-2 text-[0.75rem] font-medium text-sf-ink-muted">
              <Receipt aria-hidden="true" size={15} strokeWidth={1.5} className="shrink-0" />
              تاریخ ثبت سفارش
            </dt>
            <dd className="mt-1.5 break-words text-sm font-semibold text-sf-ink">
              {formatDateFa(order.createdAt)}
            </dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="track-summary-title"
        className="mt-6 rounded-sf-lg border border-sf-edge bg-sf-surface p-5 shadow-sf-soft sm:p-8"
      >
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <SectionEyebrow>خلاصهٔ سفارش</SectionEyebrow>
            <h2
              id="track-summary-title"
              className="mt-2 font-display text-xl font-bold leading-[1.35] text-sf-ink sm:text-2xl"
            >
              جزئیات و مبلغ سفارش
            </h2>
          </div>
          <span
            aria-hidden="true"
            className="hidden size-11 shrink-0 items-center justify-center rounded-sf-pill bg-sf-muted text-sf-ink-muted sm:flex"
          >
            <Receipt size={18} strokeWidth={1.5} />
          </span>
        </header>

        <div className="mt-5 grid grid-cols-1 gap-6 border-t border-sf-edge pt-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-sf-ink">
              <MapPin aria-hidden="true" size={16} strokeWidth={1.5} className="shrink-0" />
              نشانی تحویل و اقلام
            </h3>
            <div className="mt-3 rounded-sf border border-sf-edge bg-sf-canvas p-4">
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-sf-pill bg-sf-surface text-sf-ink-muted"
                >
                  <Lock size={15} strokeWidth={1.5} />
                </span>
                <div className="min-w-0">
                  <p className="text-sf-caption font-medium leading-relaxed text-sf-ink">
                    برای حفظ حریم خصوصی نمایش داده نمی‌شود
                  </p>
                  <p className="mt-1 text-[0.75rem] leading-relaxed text-sf-ink-muted">
                    نشانی تحویل و فهرست اقلام در پیام تأیید سفارش ثبت شده است. این صفحهٔ عمومی
                    فقط وضعیت مرسوله، روش ارسال و مبلغ کل را نشان می‌دهد.
                  </p>
                </div>
              </div>
            </div>
            <p className="mt-3 text-[0.75rem] leading-relaxed text-sf-ink-muted">
              {paymentNote}
            </p>
          </div>

          <div className="min-w-0">
            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-sf-ink">
              <Receipt aria-hidden="true" size={16} strokeWidth={1.5} className="shrink-0" />
              ریز هزینه‌ها
            </h3>
            <dl className="mt-3 flex flex-col gap-3 text-sf-caption">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-sf-ink-muted">تعداد کالا</dt>
                <dd className="whitespace-nowrap text-sf-ink">
                  {formatCountFa(order.itemCount)} قلم
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-sf-ink-muted">روش پرداخت</dt>
                <dd className="text-end text-sf-ink">{paymentLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-sf-ink-muted">روش تحویل</dt>
                <dd className="text-end text-sf-ink">{order.carrierName ?? 'ثبت نشده'}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-t border-sf-edge pt-3">
                <dt className="font-display text-sm font-semibold text-sf-ink">مبلغ سفارش</dt>
                <dd className="whitespace-nowrap font-display text-lg font-bold text-sf-ink sm:text-xl">
                  {formatToman(order.totalAmount)}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[0.75rem] leading-relaxed text-sf-ink-muted">
              مبلغ نمایش‌داده‌شده، مبلغ نهایی ثبت‌شده برای این سفارش است.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t border-sf-edge pt-5 sm:flex-row sm:flex-wrap sm:items-center">
          <Link className={sfButton.primary} href="/catalog">
            ادامهٔ خرید از فروشگاه
          </Link>
          <Link className={sfButton.quiet} href="/">
            بازگشت به فروشگاه
          </Link>
        </div>
      </section>
    </>
  );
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

  const orderFieldError =
    submitted && orderNumber.length === 0
      ? 'شمارهٔ سفارش را وارد کنید.'
      : submitted && normalizeOrderNumber(orderNumber) === null
        ? 'شمارهٔ سفارش باید حداقل ۸ نویسه باشد.'
        : null;
  const phoneFieldError =
    submitted && phoneNumber.length === 0
      ? 'شمارهٔ موبایل را وارد کنید.'
      : submitted && !phoneIsPlausible(phoneNumber)
        ? 'شمارهٔ موبایل باید حداقل ۱۰ رقم باشد.'
        : null;
  const hasValidationError = orderFieldError !== null || phoneFieldError !== null;

  const repository = getRepository();
  const order =
    submitted && !hasValidationError && repository !== null
      ? await lookupOrderForTracking(repository, { orderNumber, phoneNumber })
      : null;

  return (
    <article data-order-track className="mx-auto max-w-4xl">
      <nav
        aria-label="مسیر صفحه"
        className="flex flex-wrap items-center gap-x-0.5 text-sf-caption text-sf-ink-muted"
      >
        <Link href="/" className="sf-link inline-flex min-h-12 min-w-12 items-center justify-center px-1">
          خانه
        </Link>
        <ChevronLeft aria-hidden="true" size={14} className="shrink-0 text-sf-edge-strong" />
        <span
          aria-current="page"
          className="inline-flex min-h-12 items-center break-words px-1 text-sf-ink"
        >
          پیگیری سفارش
        </span>
      </nav>

      <header className="mt-6">
        <SectionEyebrow>فروشگاه پوشاک · پیگیری سفارش</SectionEyebrow>
        <h1 className="mt-2 max-w-3xl break-words font-display text-sf-title font-bold leading-[1.25] text-sf-ink">
          پیگیری سفارش
        </h1>
        <p className="mt-3 max-w-2xl text-sf-body leading-relaxed text-sf-ink-muted">
          شمارهٔ سفارش و شمارهٔ موبایلی که سفارش با آن ثبت شده را وارد کنید. نیازی به ورود به
          حساب کاربری نیست.
        </p>
      </header>
      <div aria-hidden="true" className="sf-rule-gold mt-5" />

      <section
        aria-labelledby="track-form-title"
        className="mt-8 max-w-4xl rounded-sf-lg border border-sf-edge bg-sf-surface p-5 shadow-sf-soft sm:p-7"
      >
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <SectionEyebrow>جست‌وجوی سفارش</SectionEyebrow>
            <h2
              id="track-form-title"
              className="mt-2 font-display text-xl font-bold leading-[1.35] text-sf-ink sm:text-2xl"
            >
              مشخصات سفارش
            </h2>
          </div>
          <span
            aria-hidden="true"
            className="hidden size-11 shrink-0 items-center justify-center rounded-sf-pill bg-sf-muted text-sf-ink-muted sm:flex"
          >
            <Search size={18} strokeWidth={1.5} />
          </span>
        </header>

        <form method="get" className="mt-5 flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2">
              <label htmlFor="track-order" className="text-sf-caption font-medium text-sf-ink">
                شمارهٔ سفارش
              </label>
              <input
                id="track-order"
                name="order"
                className={sfField}
                dir="ltr"
                required
                minLength={8}
                maxLength={64}
                defaultValue={orderNumber}
                autoComplete="off"
                placeholder="مثلاً 3F2A9C1B"
                aria-invalid={orderFieldError !== null ? true : undefined}
                aria-describedby={
                  orderFieldError !== null
                    ? 'track-order-hint track-order-error'
                    : 'track-order-hint'
                }
              />
              <p id="track-order-hint" className="text-sf-caption leading-relaxed text-sf-ink-muted">
                هشت نویسهٔ اول شناسهٔ سفارش که در پیام تأیید آمده است.
              </p>
              {orderFieldError !== null ? (
                <p
                  id="track-order-error"
                  role="alert"
                  className="text-[0.75rem] font-medium leading-relaxed text-sf-accent"
                >
                  {orderFieldError}
                </p>
              ) : null}
            </div>

            <div className="flex min-w-0 flex-col gap-2">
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
                minLength={10}
                maxLength={24}
                defaultValue={phoneNumber}
                autoComplete="tel"
                placeholder="09xxxxxxxxx"
                aria-invalid={phoneFieldError !== null ? true : undefined}
                aria-describedby={
                  phoneFieldError !== null ? 'track-phone-hint track-phone-error' : 'track-phone-hint'
                }
              />
              <p id="track-phone-hint" className="text-sf-caption leading-relaxed text-sf-ink-muted">
                همان شماره‌ای که سفارش با آن ثبت شده است.
              </p>
              {phoneFieldError !== null ? (
                <p
                  id="track-phone-error"
                  role="alert"
                  className="text-[0.75rem] font-medium leading-relaxed text-sf-accent"
                >
                  {phoneFieldError}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <button type="submit" className={cn(sfButton.primary, 'w-full sm:w-auto sm:min-w-52')}>
              <Search aria-hidden="true" size={16} strokeWidth={1.75} />
              دیدن وضعیت سفارش
            </button>
            <p className="text-[0.75rem] leading-relaxed text-sf-ink-muted sm:max-w-xs sm:text-end">
              بدون ورود به حساب کاربری · نتیجه در همین صفحه نمایش داده می‌شود.
            </p>
          </div>
        </form>
      </section>

      {!submitted ? (
        <p className="mt-5 flex max-w-4xl flex-wrap items-center gap-x-2 gap-y-1 text-sf-caption text-sf-ink-muted">
          <span>برای دیدن مراحل ارسال، سفارش خود را پیدا نمی‌کنید؟</span>
          <Link href="/" className="sf-link inline-flex min-h-12 items-center font-medium text-sf-ink">
            بازگشت به فروشگاه
          </Link>
        </p>
      ) : null}

      {submitted ? (
        <section aria-live="polite" aria-label="نتیجهٔ پیگیری" className="mt-10 max-w-4xl">
          {hasValidationError ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-sf-lg border border-sf-accent/40 bg-sf-surface p-4 text-sf-caption leading-relaxed text-sf-ink shadow-sf-soft sm:p-5"
            >
              <AlertCircle
                aria-hidden="true"
                size={18}
                strokeWidth={1.5}
                className="mt-0.5 shrink-0 text-sf-accent"
              />
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-sf-ink">
                  اطلاعات واردشده کامل نیست
                </p>
                <p className="mt-1 text-sf-ink-muted">
                  پیام‌های مشخص‌شده در فرم را بررسی کنید و هر دو مقدار را دوباره وارد کنید.
                </p>
                <BackToStoreActions />
              </div>
            </div>
          ) : repository === null ? (
            <div
              role="status"
              className="rounded-sf-lg border border-sf-edge bg-sf-surface p-6 shadow-sf-soft sm:p-8"
            >
              <span
                aria-hidden="true"
                className="flex size-14 items-center justify-center rounded-sf-pill bg-sf-muted text-sf-ink-muted"
              >
                <AlertCircle size={24} strokeWidth={1.25} />
              </span>
              <SectionEyebrow>
                <span className="mt-4 block">نتیجهٔ پیگیری</span>
              </SectionEyebrow>
              <h2 className="mt-2 font-display text-xl font-bold leading-[1.35] text-sf-ink sm:text-2xl">
                پیگیری سفارش در حال حاضر در دسترس نیست
              </h2>
              <p className="mt-2 max-w-xl text-sf-caption leading-relaxed text-sf-ink-muted">
                سامانهٔ پیگیری موقتاً پاسخ نمی‌دهد. لطفاً چند لحظه بعد دوباره تلاش کنید یا به
                فروشگاه بازگردید.
              </p>
              <BackToStoreActions />
            </div>
          ) : order === null ? (
            <div
              role="status"
              className="rounded-sf-lg border border-sf-edge bg-sf-surface p-6 shadow-sf-soft sm:p-8"
            >
              <span
                aria-hidden="true"
                className="flex size-14 items-center justify-center rounded-sf-pill bg-sf-muted text-sf-ink-muted"
              >
                <Package size={24} strokeWidth={1.25} />
              </span>
              <SectionEyebrow>
                <span className="mt-4 block">نتیجهٔ پیگیری</span>
              </SectionEyebrow>
              <h2 className="mt-2 font-display text-xl font-bold leading-[1.35] text-sf-ink sm:text-2xl">
                سفارشی با این مشخصات پیدا نشد
              </h2>
              <p className="mt-2 max-w-xl text-sf-caption leading-relaxed text-sf-ink-muted">
                سفارشی با این شمارهٔ سفارش و شمارهٔ موبایل پیدا نشد. هر دو مقدار را بازبینی کنید؛
                هر دو باید با همان سفارش هم‌خوان باشند.
              </p>
              <BackToStoreActions />
            </div>
          ) : (
            <TrackedOrder order={order} />
          )}
        </section>
      ) : null}
    </article>
  );
}
