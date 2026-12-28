import { Wallet } from 'lucide-react';

import { SellerPayoutRequestControl } from '@/components/seller/seller-payout-request-control';
import {
  Badge,
  Banner,
  Card,
  CardHeader,
  EmptyState,
  type Tone,
} from '@/components/ui/primitives';
import {
  formatCountFa,
  formatDateTimeFa,
  formatToman,
} from '@/lib/format';
import { summariseSellerFinances } from '@/lib/seller-finance';
import {
  latestPayoutRequestBySettlement,
  maskIranianIban,
} from '@/lib/seller-payout-requests';
import {
  SELLER_SETTLEMENT_STATUSES,
  SELLER_SETTLEMENT_STATUS_LABELS,
  type SellerSettlementStatus,
} from '@/lib/seller-settlements';
import type { SellerPayoutRequestRecord, SellerSettlementRecord } from '@/server/repository';

/**
 * D-205 Phase 5 Step 3 + Phase 6 Step 1 — `/seller/finance` body.
 *
 * Mobile first: a single column of cards (no horizontally scrolling table),
 * every amount is integer Toman rendered with its unit («تومان») and Persian
 * digits, and the summary is computed from the exact rows listed below (the
 * verified session's own settlements). Settlement status itself is changed only
 * by the owner in `/admin/finance`; the seller's only write here is the payout
 * request on an APPROVED settlement, which never changes the settlement row.
 * The full IBAN is masked to its last four digits before reaching this view.
 */

const STATUS_TONES: Record<SellerSettlementStatus, Tone> = {
  PENDING: 'warning',
  APPROVED: 'primary',
  PAID: 'success',
  REJECTED: 'danger',
};

function SettlementCard({
  settlement,
  payoutRequest,
}: {
  settlement: SellerSettlementRecord;
  payoutRequest: SellerPayoutRequestRecord | null;
}) {
  return (
    <Card className="p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-cp-label font-semibold text-ink">تسویهٔ دوره</h3>
          <p className="mt-1 break-words text-cp-caption leading-6 text-ink-muted">
            از {formatDateTimeFa(settlement.periodStart)} تا {formatDateTimeFa(settlement.periodEnd)}
          </p>
        </div>
        <Badge tone={STATUS_TONES[settlement.status]}>
          {SELLER_SETTLEMENT_STATUS_LABELS[settlement.status]}
        </Badge>
      </div>

      <dl className="mt-3 grid gap-2 border-t border-edge pt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-cp-caption text-ink-muted">فروش کل</dt>
          <dd
            className="min-w-0 break-words text-cp-label font-medium tabular-nums text-ink"
            data-settlement-gross
          >
            {formatToman(settlement.grossAmount)}
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-cp-caption text-ink-muted">درصد کمیسیون</dt>
          <dd
            className="min-w-0 break-words text-cp-label tabular-nums text-ink"
            data-settlement-commission-rate
          >
            {formatCountFa(settlement.commissionRatePercent)}٪
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-cp-caption text-ink-muted">کمیسیون فروشگاه</dt>
          <dd
            className="min-w-0 break-words text-cp-label tabular-nums text-ink"
            data-settlement-commission
          >
            {formatToman(settlement.commissionAmount)}
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-cp bg-primary-soft/70 px-2.5 py-2">
          <dt className="text-cp-label font-semibold text-primary-ink">مبلغ قابل پرداخت</dt>
          <dd
            className="min-w-0 break-words text-cp-label font-bold tabular-nums text-primary-ink"
            data-settlement-payable
          >
            {formatToman(settlement.payableAmount)}
          </dd>
        </div>
      </dl>

      <dl className="mt-3 grid gap-1 border-t border-edge pt-3 text-cp-caption text-ink-muted">
        <div className="flex flex-wrap justify-between gap-2">
          <dt>تاریخ ایجاد</dt>
          <dd className="break-words tabular-nums" data-settlement-created-at>
            {formatDateTimeFa(settlement.createdAt)}
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <dt>تاریخ بررسی</dt>
          <dd className="break-words tabular-nums" data-settlement-reviewed-at>
            {settlement.reviewedAt === null ? '—' : formatDateTimeFa(settlement.reviewedAt)}
          </dd>
        </div>
        <div className="flex flex-wrap justify-between gap-2">
          <dt>تاریخ پرداخت</dt>
          <dd className="break-words tabular-nums" data-settlement-paid-at>
            {settlement.paidAt === null ? '—' : formatDateTimeFa(settlement.paidAt)}
          </dd>
        </div>
      </dl>

      {settlement.status === 'REJECTED' && settlement.rejectionReason !== null ? (
        <div
          className="mt-3 rounded-cp border border-danger-ink/25 bg-danger-soft px-3 py-2 text-cp-caption leading-6 text-danger-ink"
          data-settlement-rejection-reason
        >
          <span className="font-semibold">دلیل رد شدن: </span>
          <span className="break-words">{settlement.rejectionReason}</span>
        </div>
      ) : null}

      <SellerPayoutRequestControl
        settlementId={settlement.id}
        settlementStatus={settlement.status}
        request={
          payoutRequest === null
            ? null
            : {
                status: payoutRequest.status,
                ibanMasked: maskIranianIban(payoutRequest.iban),
                rejectionReason: payoutRequest.rejectionReason,
                createdAtLabel: formatDateTimeFa(payoutRequest.createdAt),
                completedAtLabel:
                  payoutRequest.completedAt === null
                    ? null
                    : formatDateTimeFa(payoutRequest.completedAt),
              }
        }
      />
    </Card>
  );
}

export function SellerFinanceView({
  settlements,
  payoutRequests = [],
  payoutRequestsError = null,
}: {
  settlements: SellerSettlementRecord[];
  payoutRequests?: SellerPayoutRequestRecord[];
  payoutRequestsError?: string | null;
}) {
  if (settlements.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<Wallet aria-hidden="true" size={20} strokeWidth={1.6} />}
          title="هنوز تسویه‌ای ندارید"
          description="تسویه‌های فروش شما پس از ساخت توسط فروشگاه برای بازه‌های فروش اینجا نمایش داده می‌شوند. پس از بررسی، وضعیت و مبلغ قابل پرداخت هر تسویه را می‌بینید."
        />
      </Card>
    );
  }

  const summary = summariseSellerFinances(settlements);
  const latestRequests = latestPayoutRequestBySettlement(payoutRequests);

  return (
    <div className="flex flex-col gap-4">
      {payoutRequestsError === null ? null : (
        <Banner tone="danger" title="خواندن درخواست‌های پرداخت ممکن نشد">
          {payoutRequestsError}
        </Banner>
      )}
      <div className="flex flex-col gap-3" data-seller-finance-summary>
        <Card>
          <CardHeader
            title="خلاصهٔ مالی"
            description="جمع همهٔ تسویه‌های شما در همهٔ دوره‌ها. همهٔ مبالغ به تومان است."
            action={
              <Badge tone="neutral">
                <Wallet aria-hidden="true" size={13} strokeWidth={1.6} />
                {formatCountFa(summary.count)} تسویه
              </Badge>
            }
          />
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="min-w-0 rounded-cp border border-edge bg-surface-muted/60 p-3">
              <dt className="text-cp-caption text-ink-muted">فروش کل</dt>
              <dd
                className="mt-1 break-words text-panel-section font-bold leading-snug tabular-nums text-ink"
                data-seller-finance-total="gross"
              >
                {formatToman(summary.totalGross)}
              </dd>
            </div>
            <div className="min-w-0 rounded-cp border border-edge bg-surface-muted/60 p-3">
              <dt className="text-cp-caption text-ink-muted">کمیسیون فروشگاه</dt>
              <dd
                className="mt-1 break-words text-panel-section font-bold leading-snug tabular-nums text-ink"
                data-seller-finance-total="commission"
              >
                {formatToman(summary.totalCommission)}
              </dd>
            </div>
            <div className="min-w-0 rounded-cp border border-edge bg-primary-soft/70 p-3">
              <dt className="text-cp-caption text-primary-ink">مبلغ قابل پرداخت</dt>
              <dd
                className="mt-1 break-words text-panel-section font-bold leading-snug tabular-nums text-primary-ink"
                data-seller-finance-total="payable"
              >
                {formatToman(summary.totalPayable)}
              </dd>
            </div>
          </dl>
        </Card>

        <Card>
          <CardHeader
            title="وضعیت تسویه‌ها"
            description="جمع مبلغ قابل پرداخت و تعداد تسویه‌ها در هر وضعیت (شامل تسویه‌های ردشده)."
          />
          <ul className="flex flex-col gap-2">
            {SELLER_SETTLEMENT_STATUSES.map((status) => {
              const bucket = summary.byStatus[status];
              return (
                <li
                  key={status}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-cp border border-edge bg-surface-muted/40 px-3 py-2"
                  data-seller-finance-status={status}
                >
                  <span className="flex min-w-0 flex-wrap items-center gap-2">
                    <Badge tone={STATUS_TONES[status]}>
                      {SELLER_SETTLEMENT_STATUS_LABELS[status]}
                    </Badge>
                    <span className="text-cp-caption text-ink-muted">
                      {formatCountFa(bucket.count)} تسویه
                    </span>
                  </span>
                  <span
                    className="min-w-0 break-words text-cp-label font-semibold tabular-nums text-ink"
                    data-seller-finance-status-payable={status}
                  >
                    {formatToman(bucket.payableAmount)}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <section aria-labelledby="seller-settlements-heading" className="flex flex-col gap-3">
        <h2 id="seller-settlements-heading" className="text-panel-section font-bold text-ink">
          تسویه‌ها
        </h2>
        <ul className="flex flex-col gap-3" data-seller-settlements>
          {settlements.map((settlement) => (
            <li
              key={settlement.id}
              data-seller-settlement-id={settlement.id}
              data-settlement-status={settlement.status}
            >
              <SettlementCard
                settlement={settlement}
                payoutRequest={latestRequests.get(settlement.id) ?? null}
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
