'use client';

import { Calculator, Check, CheckCircle2, Wallet, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import {
  Badge,
  Banner,
  Card,
  CardHeader,
  Code,
  EmptyState,
  Field,
  Table,
  Td,
  Th,
  buttonClass,
  inputClass,
} from '@/components/ui/primitives';
import { firstInvalidFieldId, focusFieldById } from '@/lib/form-focus';
import { formatCountFa, formatDateTimeFa, formatToman } from '@/lib/format';
import {
  SELLER_SETTLEMENT_STATUS_LABELS,
  type SellerSettlementStatus,
} from '@/lib/seller-settlements';
import { cn } from '@/lib/utils';
import {
  approveSellerSettlementAction,
  generateSellerSettlementsAction,
  markSellerSettlementPaidAction,
  rejectSellerSettlementAction,
} from '@/server/actions/finance';
import type { AdminSellerSettlementRow } from '@/server/repository';

/**
 * D-205 Phase 5 Step 2 — the admin finance workspace (`/admin/finance`), client side.
 *
 *  - Generate card: picks a local-time period, posts ISO instants to the
 *    Step 1 service via the admin-guarded action; the service is idempotent and
 *    never rewrites an existing snapshot.
 *  - Ledger table: seller, period, gross/commission rate/commission/payable,
 *    currency, status, timestamps and the strict per-row transitions
 *    (PENDING → approve/reject, APPROVED → mark paid). Amounts are integer
 *    Toman rendered with Persian digits; no money moves — marking PAID records
 *    only the status/timestamp.
 */

const STATUS_TONES: Record<
  SellerSettlementStatus,
  'warning' | 'primary' | 'success' | 'danger'
> = {
  PENDING: 'warning',
  APPROVED: 'primary',
  PAID: 'success',
  REJECTED: 'danger',
};

interface Outcome {
  tone: 'success' | 'danger';
  text: string;
}

interface GenerateOutcome {
  tone: 'success' | 'danger';
  title: string;
  text: string;
}

type RowActionResult =
  | { ok: true; data: { settlementId: string } }
  | { ok: false; message: string };

export function SettlementManager({
  rows,
  filtered = false,
  activePayoutSettlementIds = [],
}: {
  rows: AdminSellerSettlementRow[];
  filtered?: boolean;
  /** Settlements with a REQUESTED payout: completed from the payout section, not here. */
  activePayoutSettlementIds?: string[];
}) {
  const router = useRouter();
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generateResult, setGenerateResult] = useState<GenerateOutcome | null>(null);
  const [periodErrors, setPeriodErrors] = useState<{ start?: string; end?: string }>({});
  const generateFocusTarget = useRef<string | null>(null);

  useEffect(() => {
    if (!generating && generateResult?.tone === 'danger' && generateFocusTarget.current !== null) {
      const target = generateFocusTarget.current;
      generateFocusTarget.current = null;
      focusFieldById(target);
    }
  }, [generateResult, generating]);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});

  async function generate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (generating) {
      return;
    }
    if (periodStart === '' || periodEnd === '') {
      const errors: { start?: string; end?: string } = {};
      if (periodStart === '') {
        errors.start = 'شروع بازه را وارد کنید.';
      }
      if (periodEnd === '') {
        errors.end = 'پایان بازه را وارد کنید.';
      }
      setPeriodErrors(errors);
      const issues = [
        ...(errors.start !== undefined ? [{ field: 'start', message: errors.start }] : []),
        ...(errors.end !== undefined ? [{ field: 'end', message: errors.end }] : []),
      ];
      generateFocusTarget.current = firstInvalidFieldId(issues, {
        start: 'finance-period-start',
        end: 'finance-period-end',
      });
      setGenerateResult({
        tone: 'danger',
        title: 'ساخت تسویه انجام نشد',
        text: 'شروع و پایان بازه را وارد کنید.',
      });
      return;
    }
    const start = new Date(periodStart);
    const end = new Date(periodEnd);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
      const errors: { start?: string; end?: string } = {};
      if (!Number.isFinite(start.getTime())) {
        errors.start = 'تاریخ شروع بازه معتبر نیست.';
      }
      if (!Number.isFinite(end.getTime())) {
        errors.end = 'تاریخ پایان بازه معتبر نیست.';
      }
      setPeriodErrors(errors);
      const issues = [
        ...(errors.start !== undefined ? [{ field: 'start', message: errors.start }] : []),
        ...(errors.end !== undefined ? [{ field: 'end', message: errors.end }] : []),
      ];
      generateFocusTarget.current = firstInvalidFieldId(issues, {
        start: 'finance-period-start',
        end: 'finance-period-end',
      });
      setGenerateResult({
        tone: 'danger',
        title: 'ساخت تسویه انجام نشد',
        text: 'تاریخ‌های بازه معتبر نیستند.',
      });
      return;
    }
    setGenerating(true);
    setPeriodErrors({});
    setGenerateResult(null);
    try {
      const response = await generateSellerSettlementsAction({
        periodStart: start.toISOString(),
        periodEnd: end.toISOString(),
      });
      if (!response.ok) {
        generateFocusTarget.current = 'finance-generate-error';
        setGenerateResult({
          tone: 'danger',
          title: 'ساخت تسویه انجام نشد',
          text: response.message,
        });
        return;
      }
      const { created, existing } = response.data;
      const parts: string[] = [];
      if (created > 0) {
        parts.push(`${formatCountFa(created)} تسویهٔ تازه ساخته شد`);
      }
      if (existing > 0) {
        parts.push(`${formatCountFa(existing)} تسویهٔ موجود بدون تغییر ماند`);
      }
      setGenerateResult({
        tone: 'success',
        title: 'اجرای تسویه انجام شد',
        text:
          parts.length === 0
            ? 'برای این بازه فروش واجد شرایطی پیدا نشد؛ تسویه‌ای ساخته نشد.'
            : `${parts.join(' و ')}.`,
      });
      setPeriodStart('');
      setPeriodEnd('');
      setPeriodErrors({});
      generateFocusTarget.current = null;
      router.refresh();
    } catch {
      generateFocusTarget.current = 'finance-generate-error';
      setGenerateResult({
        tone: 'danger',
        title: 'ساخت تسویه انجام نشد',
        text: 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.',
      });
    } finally {
      setGenerating(false);
    }
  }

  async function runRowAction(
    id: string,
    action: () => Promise<RowActionResult>,
    successText: string,
  ) {
    if (busyId !== null) {
      return;
    }
    setBusyId(id);
    setOutcomes((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    try {
      const result = await action();
      if (!result.ok) {
        setOutcomes((current) => ({
          ...current,
          [id]: { tone: 'danger', text: result.message },
        }));
        return;
      }
      setOutcomes((current) => ({
        ...current,
        [id]: { tone: 'success', text: successText },
      }));
      router.refresh();
    } catch {
      setOutcomes((current) => ({
        ...current,
        [id]: { tone: 'danger', text: 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.' },
      }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title="ساخت تسویه‌های بازه"
          description="برای فروشندگان دارای فروش واجد شرایط در بازهٔ انتخابی، یک تسویهٔ یکتا و تغییرناپذیر ساخته می‌شود. اجرای دوباره برای همان بازه تسویهٔ تکراری نمی‌سازد و تسویه‌های موجود را تغییر نمی‌دهد."
        />
        <form className="grid gap-4" noValidate onSubmit={(event) => void generate(event)} aria-label="ساخت تسویه‌های بازه">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="شروع بازه"
              htmlFor="finance-period-start"
              required
              hint="میلادی و به وقت محلی مرورگر؛ بازه به‌صورت [شروع، پایان) اعمال می‌شود."
              error={periodErrors.start}
            >
              <input
                id="finance-period-start"
                type="datetime-local"
                className={inputClass}
                value={periodStart}
                onChange={(event) => {
                  setPeriodStart(event.target.value);
                  if (periodErrors.start !== undefined) {
                    setPeriodErrors((current) => ({ ...current, start: undefined }));
                  }
                }}
                disabled={generating}
                aria-describedby={
                  generateResult?.tone === 'danger' ? 'finance-generate-error' : undefined
                }
                data-period-start
              />
            </Field>
            <Field
              label="پایان بازه"
              htmlFor="finance-period-end"
              required
              hint="میلادی و به وقت محلی مرورگر."
              error={periodErrors.end}
            >
              <input
                id="finance-period-end"
                type="datetime-local"
                className={inputClass}
                value={periodEnd}
                onChange={(event) => {
                  setPeriodEnd(event.target.value);
                  if (periodErrors.end !== undefined) {
                    setPeriodErrors((current) => ({ ...current, end: undefined }));
                  }
                }}
                disabled={generating}
                aria-describedby={
                  generateResult?.tone === 'danger' ? 'finance-generate-error' : undefined
                }
                data-period-end
              />
            </Field>
          </div>
          {generateResult === null ? null : (
            <div id="finance-generate-error" tabIndex={-1}>
              <Banner tone={generateResult.tone} title={generateResult.title}>
                {generateResult.text}
              </Banner>
            </div>
          )}
          <div className="flex flex-col gap-2 border-t border-edge pt-4 sm:flex-row sm:items-center">
            <button type="submit" className={buttonClass.primary} disabled={generating}>
              <Calculator aria-hidden="true" size={16} strokeWidth={1.8} />
              {generating ? 'در حال ساخت…' : 'ساخت تسویه‌ها'}
            </button>
            <p className="text-cp-caption leading-relaxed text-ink-muted">
              نرخ کمیسیون هر تسویه در همان رکورد ثبت می‌شود؛ تغییر نرخ در آینده سابقه را تغییر نمی‌دهد.
            </p>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader
          title="تسویه‌های فروشندگان"
          description="هر ردیف یک تسویهٔ ثبت‌شده برای یک فروشنده و یک بازه است. تأیید، رد یا ثبت پرداخت فقط وضعیت و زمان‌ها را ثبت می‌کند؛ هیچ جابه‌جایی واقعی پول انجام نمی‌شود."
          action={
            <Badge tone="neutral">
              <Wallet aria-hidden="true" size={13} strokeWidth={1.6} />
              {formatCountFa(rows.length)} تسویه
            </Badge>
          }
        />
        {rows.length === 0 ? (
          <EmptyState
            icon={<Wallet size={20} strokeWidth={1.7} />}
            title={filtered ? 'با این فیلتر تسویه‌ای پیدا نشد' : 'هنوز تسویه‌ای ثبت نشده است'}
            description={
              filtered
                ? 'وضعیت یا فروشنده را تغییر دهید یا فیلتر را پاک کنید.'
                : 'بازهٔ زمانی را انتخاب کنید و «ساخت تسویه‌ها» را بزنید تا تسویه‌های واجد شرایط ساخته شوند.'
            }
          />
        ) : (
          <Table
            caption="فهرست تسویه‌های فروشندگان"
            stackOnPhone
            head={
              <tr>
                <Th>فروشنده</Th>
                <Th>بازه</Th>
                <Th>فروش ناخالص</Th>
                <Th>کمیسیون</Th>
                <Th>سهم فروشنده</Th>
                <Th>وضعیت</Th>
                <Th className="lg:sticky lg:end-0 z-10 bg-surface-muted">عملیات</Th>
              </tr>
            }
          >
            {rows.map((row) => {
              const busy = busyId === row.id;
              const outcome = outcomes[row.id];
              return (
                <tr
                  key={row.id}
                  aria-busy={busy || undefined}
                  data-settlement-row={row.id}
                  data-settlement-status={row.status}
                >
                  <Td label="فروشنده">
                    <span className="break-words font-semibold text-ink">
                      {row.sellerShopName || 'فروشندهٔ نامشخص'}
                    </span>
                  </Td>
                  <Td label="بازه">
                    <span className="flex flex-col gap-0.5 text-cp-caption tabular-nums text-ink-muted">
                      <span className="whitespace-nowrap">از {formatDateTimeFa(row.periodStart)}</span>
                      <span className="whitespace-nowrap">تا {formatDateTimeFa(row.periodEnd)}</span>
                      <span className="sr-only">زمان‌ها</span>
                      <span className="whitespace-nowrap">ایجاد: {formatDateTimeFa(row.createdAt)}</span>
                      <span className="whitespace-nowrap">
                        بررسی: {row.reviewedAt === null ? '—' : formatDateTimeFa(row.reviewedAt)}
                      </span>
                      <span className="whitespace-nowrap">
                        پرداخت: {row.paidAt === null ? '—' : formatDateTimeFa(row.paidAt)}
                      </span>
                    </span>
                  </Td>
                  <Td label="فروش ناخالص" className="whitespace-nowrap font-semibold tabular-nums text-ink">
                    {formatToman(row.grossAmount)}
                  </Td>
                  <Td label="کمیسیون">
                    <span className="flex flex-col gap-0.5">
                      <span className="whitespace-nowrap tabular-nums text-ink">
                        {formatToman(row.commissionAmount)}
                      </span>
                      <span className="whitespace-nowrap text-cp-caption tabular-nums text-ink-muted">
                        نرخ کمیسیون: {formatCountFa(row.commissionRatePercent)}٪
                      </span>
                    </span>
                  </Td>
                  <Td label="سهم فروشنده" className="whitespace-nowrap font-semibold tabular-nums text-success-ink">
                    {formatToman(row.payableAmount)}
                  </Td>
                  <Td label="وضعیت">
                    <span className="flex flex-col items-start gap-1">
                      <Badge tone={STATUS_TONES[row.status]}>
                        {SELLER_SETTLEMENT_STATUS_LABELS[row.status]}
                      </Badge>
                      <Code>{row.status}</Code>
                      {row.rejectionReason === null ? null : (
                        <span className="max-w-56 whitespace-normal break-words text-cp-caption leading-5 text-danger-ink">
                          دلیل رد: {row.rejectionReason}
                        </span>
                      )}
                    </span>
                  </Td>
                  <Td label="عملیات" className="lg:sticky lg:end-0 z-10 bg-surface">
                    {row.status === 'PENDING' ? (
                      <div className="flex flex-col gap-2">
                        <button
                          type="button"
                          className={cn(buttonClass.primary, 'w-full')}
                          disabled={busy}
                          onClick={() =>
                            void runRowAction(
                              row.id,
                              () => approveSellerSettlementAction(row.id),
                              'تسویه تأیید شد.',
                            )
                          }
                          data-settlement-approve={row.id}
                        >
                          <Check aria-hidden="true" size={16} strokeWidth={1.8} />
                          تأیید
                        </button>
                        <label
                          htmlFor={`settlement-reason-${row.id}`}
                          className="text-cp-caption font-semibold text-ink"
                        >
                          دلیل رد (الزامی)
                        </label>
                        <textarea
                          id={`settlement-reason-${row.id}`}
                          rows={2}
                          className={cn(inputClass, 'min-h-12')}
                          value={reasons[row.id] ?? ''}
                          disabled={busy}
                          onChange={(event) =>
                            setReasons((current) => ({
                              ...current,
                              [row.id]: event.target.value,
                            }))
                          }
                        />
                        <button
                          type="button"
                          className={cn(buttonClass.destructive, 'w-full')}
                          disabled={busy}
                          onClick={() =>
                            void runRowAction(
                              row.id,
                              () =>
                                rejectSellerSettlementAction({
                                  settlementId: row.id,
                                  reason: reasons[row.id] ?? '',
                                }),
                              'تسویه رد شد.',
                            )
                          }
                          data-settlement-reject={row.id}
                        >
                          <X aria-hidden="true" size={16} strokeWidth={1.8} />
                          رد کردن
                        </button>
                      </div>
                    ) : row.status === 'APPROVED' ? (
                      activePayoutSettlementIds.includes(row.id) ? (
                        <span
                          className="text-cp-caption leading-5 text-ink-muted"
                          data-settlement-payout-request-pending
                        >
                          درخواست پرداخت در انتظار اقدام است؛ از بخش «درخواست‌های پرداخت»
                          تکمیل یا رد کنید.
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={cn(buttonClass.primary, 'w-full')}
                          disabled={busy}
                          onClick={() =>
                            void runRowAction(
                              row.id,
                              () => markSellerSettlementPaidAction(row.id),
                              'پرداخت ثبت شد.',
                            )
                          }
                          data-settlement-paid={row.id}
                        >
                          <CheckCircle2 aria-hidden="true" size={16} strokeWidth={1.8} />
                          ثبت پرداخت
                        </button>
                      )
                    ) : (
                      <span className="text-cp-caption text-ink-muted">بدون اقدام</span>
                    )}
                    {outcome === undefined ? null : (
                      <span
                        role="status"
                        className={cn(
                          'mt-2 block text-cp-caption font-medium',
                          outcome.tone === 'success' ? 'text-success-ink' : 'text-danger-ink',
                        )}
                      >
                        {outcome.text}
                      </span>
                    )}
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </div>
  );
}
