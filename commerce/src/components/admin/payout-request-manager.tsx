'use client';

import { CheckCircle2, Eye, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  Badge,
  Card,
  CardHeader,
  Code,
  Field,
  buttonClass,
  inputClass,
} from '@/components/ui/primitives';
import { formatCountFa, formatDateTimeFa, formatToman } from '@/lib/format';
import {
  SELLER_PAYOUT_REQUEST_STATUS_LABELS,
  type SellerPayoutRequestStatus,
} from '@/lib/seller-payout-requests';
import { cn } from '@/lib/utils';
import {
  completeSellerPayoutRequestAction,
  getSellerPayoutRequestIbanAction,
  rejectSellerPayoutRequestAction,
} from '@/server/actions/finance';
import type { AdminSellerPayoutRequestRow } from '@/server/repository';

/**
 * D-205 Phase 6 Step 1 — the admin payout-request workspace on `/admin/finance`.
 *
 * Each card is one payout request linked to its settlement (seller, period,
 * payable amount, status). The LIST payload carries ONLY the masked IBAN (last
 * four digits); the full IBAN is fetched on demand — admin-only — when the
 * owner opens the completion action view of a REQUESTED request, and is never
 * part of the serialized list props.
 *
 * Complete atomically marks the request COMPLETED and the settlement PAID on
 * the server; reject requires the shared 1..1000 reason and leaves the
 * settlement APPROVED so the seller can submit a fresh request. Record-only:
 * no real bank transfer, gateway, SMS or wallet is triggered.
 */

const STATUS_TONES: Record<
  SellerPayoutRequestStatus,
  'warning' | 'success' | 'danger'
> = {
  REQUESTED: 'warning',
  COMPLETED: 'success',
  REJECTED: 'danger',
};

interface Outcome {
  tone: 'success' | 'danger';
  text: string;
}

type ActionResult =
  | { ok: true; data: { requestId: string } }
  | { ok: false; message: string };

export function PayoutRequestManager({ rows }: { rows: AdminSellerPayoutRequestRow[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [fullIbanByRequest, setFullIbanByRequest] = useState<Record<string, string>>({});
  const [ibanLoadingId, setIbanLoadingId] = useState<string | null>(null);
  const [ibanErrors, setIbanErrors] = useState<Record<string, string>>({});

  if (rows.length === 0) {
    return null;
  }

  const ordered = [...rows].sort((left, right) => {
    const leftRank = left.status === 'REQUESTED' ? 0 : 1;
    const rightRank = right.status === 'REQUESTED' ? 0 : 1;
    if (leftRank !== rightRank) {
      return leftRank - rightRank;
    }
    return right.createdAt.getTime() - left.createdAt.getTime();
  });
  const activeCount = rows.filter((row) => row.status === 'REQUESTED').length;

  async function toggleActionView(rowId: string, open: boolean) {
    if (open) {
      setOpenId(rowId);
      if (fullIbanByRequest[rowId] !== undefined) {
        return;
      }
      setIbanLoadingId(rowId);
      setIbanErrors((current) => {
        const next = { ...current };
        delete next[rowId];
        return next;
      });
      try {
        const result = await getSellerPayoutRequestIbanAction(rowId);
        if (!result.ok) {
          setIbanErrors((current) => ({ ...current, [rowId]: result.message }));
          return;
        }
        setFullIbanByRequest((current) => ({ ...current, [rowId]: result.data.iban }));
      } catch {
        setIbanErrors((current) => ({
          ...current,
          [rowId]: 'خواندن شمارهٔ شبا ممکن نشد؛ دوباره تلاش کنید.',
        }));
      } finally {
        setIbanLoadingId((current) => (current === rowId ? null : current));
      }
      return;
    }
    setOpenId(null);
    setFullIbanByRequest((current) => {
      if (current[rowId] === undefined) {
        return current;
      }
      const next = { ...current };
      delete next[rowId];
      return next;
    });
  }

  async function runAction(
    id: string,
    action: () => Promise<ActionResult>,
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
      setOpenId(null);
      setFullIbanByRequest((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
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
    <div className="mb-4" data-admin-payout-section>
      <Card>
        <CardHeader
          title="درخواست‌های پرداخت"
          description="هر درخواست به یک تسویهٔ تأییدشده وابسته است. شبا در فهرست فقط با چهار رقم آخر نمایش داده می‌شود و در نمایش اقدام، کامل دیده می‌شود. تکمیل درخواست، تسویه را هم‌زمان «پرداخت‌شده» می‌کند؛ این ثبت وضعیت است و هیچ انتقال واقعی پول انجام نمی‌شود."
          action={
            <Badge tone="neutral">
              <Eye aria-hidden="true" size={13} strokeWidth={1.6} />
              {formatCountFa(activeCount)} در انتظار اقدام
            </Badge>
          }
        />
        <ul className="flex flex-col gap-3" data-admin-payout-list>
          {ordered.map((row) => {
            const busy = busyId === row.id;
            const outcome = outcomes[row.id];
            const open = openId === row.id;
            return (
              <li
                key={row.id}
                className="rounded-cp border border-edge bg-surface-muted/40 p-3 sm:p-4"
                data-admin-payout-row={row.id}
                data-admin-payout-status={row.status}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="min-w-0 break-words text-cp-label font-semibold text-ink">
                      {row.sellerShopName || 'فروشندهٔ نامشخص'}
                    </h3>
                    <p className="mt-1 break-words text-cp-caption leading-5 text-ink-muted">
                      از {formatDateTimeFa(row.settlementPeriodStart)} تا{' '}
                      {formatDateTimeFa(row.settlementPeriodEnd)}
                    </p>
                  </div>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={STATUS_TONES[row.status]}>
                      {SELLER_PAYOUT_REQUEST_STATUS_LABELS[row.status]}
                    </Badge>
                    <Code>{row.status}</Code>
                  </span>
                </div>

                <dl className="mt-3 grid gap-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-cp-caption text-ink-muted">مبلغ قابل پرداخت</dt>
                    <dd className="min-w-0 break-words text-cp-label font-semibold tabular-nums text-success-ink">
                      {formatToman(row.settlementPayableAmount)}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <dt className="text-cp-caption text-ink-muted">شبا</dt>
                    <dd className="min-w-0">
                      <span dir="ltr" className="cp-code break-all" data-admin-payout-iban-masked>
                        {row.ibanMasked}
                      </span>
                    </dd>
                  </div>
                </dl>

                <p className="mt-2 text-cp-caption tabular-nums text-ink-muted">
                  زمان ثبت: {formatDateTimeFa(row.createdAt)}
                  {row.reviewedAt === null
                    ? null
                    : ` · بررسی: ${formatDateTimeFa(row.reviewedAt)}`}
                  {row.completedAt === null
                    ? null
                    : ` · تکمیل: ${formatDateTimeFa(row.completedAt)}`}
                </p>

                {row.status === 'REJECTED' && row.rejectionReason !== null ? (
                  <div
                    className="mt-2 rounded-cp border border-danger-ink/25 bg-danger-soft px-3 py-2 text-cp-caption leading-5 text-danger-ink"
                    data-admin-payout-rejection-reason
                  >
                    <span className="font-semibold">دلیل رد: </span>
                    <span className="break-words">{row.rejectionReason}</span>
                  </div>
                ) : null}

                {row.status === 'REQUESTED' ? (
                  <div className="mt-3">
                    <button
                      type="button"
                      className={cn(buttonClass.secondary, 'min-h-12 w-full')}
                      onClick={() => void toggleActionView(row.id, !open)}
                      aria-expanded={open}
                      aria-controls={`payout-action-view-${row.id}`}
                      data-admin-payout-toggle={row.id}
                    >
                      <Eye aria-hidden="true" size={16} strokeWidth={1.8} />
                      {open ? 'بستن نمایش اقدام' : 'بررسی و اقدام'}
                    </button>

                    {open ? (
                      <div
                        id={`payout-action-view-${row.id}`}
                        className="mt-3 flex flex-col gap-3 border-t border-edge pt-3"
                        data-admin-payout-action-view={row.id}
                      >
                        <div>
                          <p className="text-cp-caption font-semibold text-ink">
                            شمارهٔ شبا کامل
                          </p>
                          {ibanLoadingId === row.id ? (
                            <p
                              className="mt-1 text-cp-caption text-ink-muted"
                              role="status"
                            >
                              در حال خواندن شمارهٔ شبا…
                            </p>
                          ) : null}
                          {ibanErrors[row.id] === undefined ? null : (
                            <p
                              className="mt-1 rounded-cp-sm border border-danger-ink/25 bg-danger-soft px-2.5 py-2 text-cp-caption font-medium leading-5 text-danger-ink"
                              role="alert"
                            >
                              {ibanErrors[row.id]}
                            </p>
                          )}
                          {fullIbanByRequest[row.id] === undefined ? null : (
                            <p
                              dir="ltr"
                              className="mt-1 break-all text-start cp-code text-cp-label text-ink"
                              data-admin-payout-iban-full
                            >
                              {fullIbanByRequest[row.id]}
                            </p>
                          )}
                        </div>
                        {row.note === null ? null : (
                          <div>
                            <p className="text-cp-caption font-semibold text-ink">
                              توضیح فروشنده
                            </p>
                            <p className="mt-1 whitespace-pre-line break-words text-cp-caption leading-5 text-ink-muted">
                              {row.note}
                            </p>
                          </div>
                        )}
                        <p className="text-cp-caption leading-5 text-ink-muted">
                          با تکمیل، این درخواست «تکمیل‌شده» و تسویهٔ مرتبط «پرداخت‌شده» ثبت
                          می‌شود؛ سند مالی جابه‌جا نمی‌شود.
                        </p>
                        <button
                          type="button"
                          className={cn(buttonClass.primary, 'min-h-12 w-full')}
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              row.id,
                              () => completeSellerPayoutRequestAction(row.id),
                              'درخواست تکمیل و تسویه پرداخت‌شده ثبت شد.',
                            )
                          }
                          data-admin-payout-complete={row.id}
                        >
                          <CheckCircle2 aria-hidden="true" size={16} strokeWidth={1.8} />
                          {busy ? 'در حال ثبت…' : 'تکمیل و ثبت پرداخت'}
                        </button>

                        <div className="flex flex-col gap-2 border-t border-edge pt-3">
                          <Field
                            label="دلیل رد درخواست (الزامی)"
                            htmlFor={`payout-reject-reason-${row.id}`}
                            required
                            hint="۱ تا ۱۰۰۰ نویسه؛ دلیل برای فروشنده نمایش داده می‌شود."
                          >
                            <textarea
                              id={`payout-reject-reason-${row.id}`}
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
                              data-admin-payout-reject-reason={row.id}
                            />
                          </Field>
                          <button
                            type="button"
                            className={cn(buttonClass.destructive, 'min-h-12 w-full')}
                            disabled={busy}
                            onClick={() =>
                              void runAction(
                                row.id,
                                () =>
                                  rejectSellerPayoutRequestAction({
                                    requestId: row.id,
                                    reason: reasons[row.id] ?? '',
                                  }),
                                'درخواست پرداخت رد شد.',
                              )
                            }
                            data-admin-payout-reject={row.id}
                          >
                            <X aria-hidden="true" size={16} strokeWidth={1.8} />
                            {busy ? 'در حال ثبت…' : 'رد درخواست'}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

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
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
