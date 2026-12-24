import { Bike, CreditCard, MapPin, PackageCheck, ReceiptText, Truck } from 'lucide-react';
import type { ReactNode } from 'react';

import { formatCountFa, formatDateFa, formatMachineCode, formatToman } from '@/lib/format';
import { ORDER_STATUS_LABELS, computeTotals } from '@/lib/order-rules';
import { LEGACY_CARRIER_LABEL } from '@/lib/shipping';
import type { OrderDetail } from '@/server/repository';
import { Banner } from '@/components/ui/primitives';

/**
 * D-172 §2.3 — printable packing slip / invoice (فاکتور استاندارد بسته‌بندی).
 *
 * A server component: it renders the stored order, computes the totals from the
 * lines, and prints. The arithmetic is the pure `computeTotals`, shared with the
 * order list, and when the recomputed payable disagrees with the stored total the
 * slip SAYS SO at the top — a printed document must never quietly show a number
 * that does not reconcile.
 *
 * Print rules live in `globals.css` (`.cp-no-print`, `.cp-slip`): the browser's
 * print dialog produces the slip alone, without navigation or buttons.
 */

function InfoLine({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-cp-label">
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-5 shrink-0 items-center justify-center text-ink-muted"
      >
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-cp-caption text-ink-muted">{label}</span>
        <span className="block break-words text-ink">{children}</span>
      </span>
    </div>
  );
}

export function PackingSlip({ order }: { order: OrderDetail }) {
  const totals = computeTotals(order);

  return (
    <article className="cp-slip overflow-hidden rounded-cp border border-edge bg-surface shadow-cp">
      <header className="border-b border-edge bg-surface-muted/60 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 text-cp-caption font-semibold text-primary">
              <ReceiptText aria-hidden="true" size={16} strokeWidth={1.6} />
              سند بسته‌بندی
            </span>
            <h1 className="mt-1 text-cp-heading font-bold leading-tight text-ink">
              فاکتور بسته‌بندی
            </h1>
            <dl className="mt-3 grid gap-1 text-cp-label">
              <div className="flex flex-wrap items-center gap-2">
                <dt className="text-ink-muted">شمارهٔ سفارش:</dt>
                <dd className="cp-code font-semibold text-ink">{order.id}</dd>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <dt className="text-ink-muted">تاریخ ثبت:</dt>
                <dd className="text-ink">{formatDateFa(order.createdAt)}</dd>
              </div>
            </dl>
          </div>
          <div className="w-full max-w-64 rounded-cp-sm bg-surface p-4 text-cp-label shadow-xs sm:w-auto sm:min-w-56">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-cp-caption text-ink-muted">وضعیت سفارش</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-surface-muted px-2.5 py-1 text-cp-caption font-semibold text-ink">
                {ORDER_STATUS_LABELS[order.status]}
                <span className="cp-code">{order.status}</span>
              </span>
            </div>
            <div className="mt-3 border-t border-edge pt-3">
              <span className="block text-cp-caption text-ink-muted">کد رهگیری</span>
              <span className="cp-code mt-0.5 block break-words font-semibold text-ink">
                {formatMachineCode(order.trackingCode)}
              </span>
            </div>
            <div className="mt-3 border-t border-edge pt-3">
              <span className="block text-cp-caption text-ink-muted">مبلغ قابل پرداخت</span>
              <span className="mt-0.5 block text-cp-body font-bold tabular-nums text-ink">
                {formatToman(totals.payable)}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="p-5 sm:p-6">
        {!totals.consistent ? (
          <div className="mb-4">
            <Banner tone="danger" title="مبلغ ثبت‌شدهٔ سفارش با جمع اقلام هم‌خوان نیست">
              جمع محاسبه‌شده: {formatToman(totals.payable)} — مبلغ ثبت‌شده:{' '}
              {formatToman(totals.storedTotal)}. پیش از ارسال، این اختلاف را در سفارش بررسی کنید.
            </Banner>
          </div>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-cp-sm bg-surface-muted/50 p-4">
            <div className="mb-3 flex items-center gap-2 border-b border-edge pb-2">
              <MapPin aria-hidden="true" size={15} strokeWidth={1.6} className="text-primary" />
              <h2 className="text-cp-label font-semibold text-ink">گیرنده</h2>
            </div>
            <div className="grid gap-2.5">
              <InfoLine icon={<PackageCheck size={15} strokeWidth={1.6} />} label="نام گیرنده">
                {order.customerName}
              </InfoLine>
              <InfoLine icon={<ReceiptText size={15} strokeWidth={1.6} />} label="شمارهٔ تماس">
                <span className="cp-code">{order.customerPhone}</span>
              </InfoLine>
              <InfoLine icon={<MapPin size={15} strokeWidth={1.6} />} label="نشانی ارسال">
                {order.shippingAddress}
              </InfoLine>
              <InfoLine icon={<ReceiptText size={15} strokeWidth={1.6} />} label="کد پستی">
                <span className="cp-code">{order.postalCode}</span>
              </InfoLine>
              <InfoLine icon={<Truck size={15} strokeWidth={1.6} />} label="حامل">
                {order.carrierName ?? LEGACY_CARRIER_LABEL}
                {order.carrierId ? (
                  <span className="cp-code"> ({order.carrierId})</span>
                ) : null}
              </InfoLine>
            </div>
          </div>

          <div className="rounded-cp-sm bg-surface-muted/50 p-4">
            <div className="mb-3 flex items-center gap-2 border-b border-edge pb-2">
              <CreditCard aria-hidden="true" size={15} strokeWidth={1.6} className="text-primary" />
              <h2 className="text-cp-label font-semibold text-ink">پرداخت</h2>
            </div>
            <div className="grid gap-2.5">
              <InfoLine icon={<CreditCard size={15} strokeWidth={1.6} />} label="مرجع پرداخت">
                <span className="cp-code">{formatMachineCode(order.paymentRefId)}</span>
              </InfoLine>
              <InfoLine icon={<Bike size={15} strokeWidth={1.6} />} label="حالت پرداخت">
                {order.paymentMethod}
              </InfoLine>
              <p className="text-cp-caption leading-relaxed text-ink-muted">
                مبالغ به تومان و عدد صحیح ثبت می‌شوند (D-010).
              </p>
            </div>
          </div>
        </section>

        <div
          role="region"
          aria-label="اقلام سفارش"
          tabIndex={0}
          className="cp-scroll mt-6 w-full min-w-0 overflow-x-auto rounded-cp border border-edge"
        >
          <table className="w-full border-collapse text-cp-label">
            <caption className="sr-only">اقلام سفارش</caption>
            <thead className="bg-surface-muted">
              <tr>
                <th scope="col" className="border-b border-edge px-3 py-2.5 text-start font-semibold">
                  ردیف
                </th>
                <th scope="col" className="border-b border-edge px-3 py-2.5 text-start font-semibold">
                  کالا
                </th>
                <th scope="col" className="border-b border-edge px-3 py-2.5 text-start font-semibold">
                  کد کالا
                </th>
                <th scope="col" className="border-b border-edge px-3 py-2.5 text-start font-semibold">
                  سایز / رنگ
                </th>
                <th scope="col" className="border-b border-edge px-3 py-2.5 text-start font-semibold">
                  تعداد
                </th>
                <th scope="col" className="border-b border-edge px-3 py-2.5 text-start font-semibold">
                  قیمت واحد
                </th>
                <th scope="col" className="border-b border-edge px-3 py-2.5 text-start font-semibold">
                  جمع
                </th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item, index) => (
                <tr key={item.id} className="border-b border-edge last:border-b-0">
                  <td className="px-3 py-2.5 text-ink-muted">{formatCountFa(index + 1)}</td>
                  <td className="px-3 py-2.5 font-medium text-ink">{item.productTitle}</td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <span className="cp-code">{item.sku}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <span className="cp-code">{item.size}</span> / {item.colorName}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">
                    {formatCountFa(item.quantity)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">
                    {formatToman(item.unitPrice)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-medium tabular-nums text-ink">
                    {formatToman(item.unitPrice * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="mt-5 flex justify-end">
          <dl className="w-full max-w-sm rounded-cp-sm bg-surface-muted/60 p-4 text-cp-label">
            <div className="flex items-center justify-between gap-4 border-b border-edge py-2">
              <dt className="text-ink-muted">جمع اقلام</dt>
              <dd className="tabular-nums text-ink">{formatToman(totals.itemsTotal)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-b border-edge py-2">
              <dt className="text-ink-muted">تخفیف</dt>
              <dd className="tabular-nums text-ink">− {formatToman(totals.discountAmount)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-b border-edge py-2">
              <dt className="text-ink-muted">هزینهٔ ارسال</dt>
              <dd className="tabular-nums text-ink">{formatToman(totals.shippingAmount)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 pt-3 text-cp-body font-bold">
              <dt className="text-ink">قابل پرداخت</dt>
              <dd className="tabular-nums text-ink">{formatToman(totals.payable)}</dd>
            </div>
          </dl>
        </section>

        <footer className="mt-6 border-t border-edge pt-4 text-cp-caption leading-relaxed text-ink-muted">
          این برگه برای بسته‌بندی و ارسال چاپ می‌شود. مشخصات تماس خریدار فقط در همین برگه استفاده
          می‌شود و در هیچ گزارش یا اشتراکی منتشر نمی‌شود (D-114/D-124).
        </footer>
      </div>
    </article>
  );
}
