import { Wallet } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';

import { Badge, Card, Code, EmptyState, buttonClass } from '@/components/ui/primitives';
import { formatDateTimeFa, formatToman } from '@/lib/format';
import { SELLER_PAYOUT_REQUEST_STATUS_LABELS } from '@/lib/seller-payout-requests';
import type { AdminSellerPayoutRequestRow } from '@/server/repository';

/**
 * B-02 — pending payout requests in the owner's `/admin/approvals` queue.
 *
 * Reuses the masked admin row (only the last four IBAN digits are serialized;
 * the full IBAN is never in this list payload). Each card names the request
 * type, the seller, the payable amount and the masked IBAN, and links to the
 * existing payout action view on `/admin/finance` where completion/rejection
 * happens. Record-only: nothing here moves money or changes state.
 */

export function PayoutApprovalQueue({ rows }: { rows: AdminSellerPayoutRequestRow[] }) {
  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<Wallet aria-hidden="true" size={20} strokeWidth={1.7} />}
          title="درخواست پرداخت در انتظاری نیست"
          description="درخواست‌های پرداخت فروشندگان پس از تأیید تسویه، برای بررسی و تکمیل اینجا نمایش داده می‌شوند."
        />
      </Card>
    );
  }

  return (
    <ul className="flex flex-col gap-4" data-payout-approval-queue>
      {rows.map((row) => {
        const headingId = `payout-approval-seller-${row.id}`;
        return (
          <li
            key={row.id}
            data-payout-approval-id={row.id}
            data-approval-type="PAYOUT_REQUEST"
          >
            <Card>
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge tone="primary">درخواست پرداخت</Badge>
                    <Badge tone="warning">
                      {SELLER_PAYOUT_REQUEST_STATUS_LABELS[row.status]}
                    </Badge>
                    <Code>{row.status}</Code>
                  </span>
                  <span className="text-cp-caption text-ink-muted">
                    {formatDateTimeFa(row.createdAt)}
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <h3
                    id={headingId}
                    className="break-words text-panel-section font-bold leading-snug text-ink"
                  >
                    {row.sellerShopName || 'فروشندهٔ نامشخص'}
                  </h3>
                  <p className="text-cp-caption text-ink-muted">
                    بازهٔ تسویه: از {formatDateTimeFa(row.settlementPeriodStart)} تا{' '}
                    {formatDateTimeFa(row.settlementPeriodEnd)}
                  </p>
                </div>

                <dl className="grid gap-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-cp-caption text-ink-muted">مبلغ قابل پرداخت</dt>
                    <dd
                      className="min-w-0 break-words text-cp-label font-semibold tabular-nums text-success-ink"
                      data-payout-approval-amount
                    >
                      {formatToman(row.settlementPayableAmount)}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-cp-caption text-ink-muted">شبا (چهار رقم آخر)</dt>
                    <dd className="min-w-0">
                      <span dir="ltr" className="cp-code" data-payout-approval-iban-masked>
                        {row.ibanMasked}
                      </span>
                    </dd>
                  </div>
                </dl>

                <p className="text-cp-caption leading-5 text-ink-muted">
                  شمارهٔ کامل شبا فقط پس از باز کردن «بررسی و اقدام» در مالی فروشندگان نمایش
                  داده می‌شود.
                </p>

                <Link
                  href={'/admin/finance' as Route}
                  className={`${buttonClass.primary} min-h-12 seller-target w-full`}
                  data-payout-approval-action-link={row.id}
                  aria-describedby={headingId}
                >
                  بررسی و اقدام در مالی فروشندگان
                </Link>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
