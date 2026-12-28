'use client';

import { useState } from 'react';

import { Badge, Banner, Field, buttonClass, inputClass } from '@/components/ui/primitives';
import {
  maskIranianIban,
  SELLER_PAYOUT_REQUEST_STATUS_LABELS,
  type SellerPayoutRequestStatus,
} from '@/lib/seller-payout-requests';
import type { SellerSettlementStatus } from '@/lib/seller-settlements';
import { createSellerPayoutRequestAction } from '@/server/actions/payout-requests';

/**
 * D-205 Phase 6 Step 1 — the seller's payout-request control on an APPROVED
 * settlement card.
 *
 *  - No request / last request REJECTED: one 48px button opens the inline form
 *    (IBAN + optional note). The form submits ONLY this action with the
 *    settlement id, IBAN and note; the seller id comes from the verified
 *    session on the server.
 *  - REQUESTED: status + masked IBAN; no second active request is offered.
 *  - REJECTED: the stored reason is shown and «درخواست پرداخت دوباره» opens a
 *    fresh form.
 *  - COMPLETED: final (the settlement is PAID); no further request control.
 *
 * The full IBAN is never rendered here — only the masked form (last four
 * digits) is displayed. The action's `revalidatePath('/seller/finance')`
 * refreshes the row; a local submitted state also shows the pending status
 * immediately if the refresh has not arrived yet.
 */

export interface SellerPayoutRequestSummary {
  status: SellerPayoutRequestStatus;
  ibanMasked: string;
  rejectionReason: string | null;
  createdAtLabel: string | null;
  completedAtLabel: string | null;
}

const STATUS_TONES: Record<SellerPayoutRequestStatus, 'warning' | 'success' | 'danger'> = {
  REQUESTED: 'warning',
  COMPLETED: 'success',
  REJECTED: 'danger',
};

const NOTE_MAX = 500;

export function SellerPayoutRequestControl({
  settlementId,
  settlementStatus,
  request,
}: {
  settlementId: string;
  settlementStatus: SellerSettlementStatus;
  request: SellerPayoutRequestSummary | null;
}) {
  const [open, setOpen] = useState(false);
  const [iban, setIban] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [localRequest, setLocalRequest] = useState<SellerPayoutRequestSummary | null>(null);

  const displayRequest = request ?? localRequest;
  const canRequest =
    settlementStatus === 'APPROVED' &&
    (displayRequest === null || displayRequest.status === 'REJECTED');

  if (displayRequest === null && !canRequest) {
    return null;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await createSellerPayoutRequestAction({
        settlementId,
        iban,
        note,
      });
      if (!result.ok) {
        setError({
          message: result.message,
          ...(result.field === undefined ? {} : { field: result.field }),
        });
        return;
      }
      setLocalRequest({
        status: 'REQUESTED',
        ibanMasked: maskIranianIban(iban),
        rejectionReason: null,
        createdAtLabel: null,
        completedAtLabel: null,
      });
      setOpen(false);
      setIban('');
      setNote('');
    } catch {
      setError({ message: 'ثبت درخواست پرداخت انجام نشد؛ دوباره تلاش کنید.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="mt-3 flex flex-col gap-3 border-t border-edge pt-3"
      data-seller-payout-control={settlementId}
    >
      {displayRequest === null ? null : (
        <div
          className="rounded-cp border border-edge bg-surface-muted/40 p-3"
          data-seller-payout-request-status={displayRequest.status}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-cp-caption font-semibold text-ink">درخواست پرداخت</span>
            <Badge tone={STATUS_TONES[displayRequest.status]}>
              {SELLER_PAYOUT_REQUEST_STATUS_LABELS[displayRequest.status]}
            </Badge>
          </div>
          <p className="mt-2 text-cp-caption leading-6 text-ink-muted">
            شبا:{' '}
            <span dir="ltr" className="cp-code break-all" data-seller-payout-iban-masked>
              {displayRequest.ibanMasked}
            </span>
          </p>
          {displayRequest.createdAtLabel === null ? null : (
            <p className="mt-1 text-cp-caption tabular-nums text-ink-muted">
              زمان ثبت: {displayRequest.createdAtLabel}
            </p>
          )}
          {displayRequest.status === 'COMPLETED' && displayRequest.completedAtLabel !== null ? (
            <p className="mt-1 text-cp-caption tabular-nums text-ink-muted">
              زمان تکمیل: {displayRequest.completedAtLabel}
            </p>
          ) : null}
          {displayRequest.status === 'REQUESTED' ? (
            <p className="mt-2 text-cp-caption leading-6 text-ink-muted">
              درخواست شما در انتظار بررسی فروشگاه است.
            </p>
          ) : null}
          {displayRequest.status === 'COMPLETED' ? (
            <p className="mt-2 text-cp-caption leading-6 text-success-ink">
              درخواست تکمیل شده و تسویه به وضعیت پرداخت‌شده درآمده است.
            </p>
          ) : null}
          {displayRequest.status === 'REJECTED' && displayRequest.rejectionReason !== null ? (
            <div
              className="mt-2 rounded-cp border border-danger-ink/25 bg-danger-soft px-3 py-2 text-cp-caption leading-6 text-danger-ink"
              data-seller-payout-rejection-reason
            >
              <span className="font-semibold">دلیل رد درخواست: </span>
              <span className="break-words">{displayRequest.rejectionReason}</span>
            </div>
          ) : null}
        </div>
      )}

      {canRequest && !open ? (
        <button
          type="button"
          className={`${buttonClass.primary} min-h-12 seller-target w-full`}
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
          data-seller-payout-open={settlementId}
        >
          {displayRequest === null ? 'درخواست پرداخت' : 'درخواست پرداخت دوباره'}
        </button>
      ) : null}

      {canRequest && open ? (
        <form
          className="flex flex-col gap-3"
          noValidate
          onSubmit={(event) => void submit(event)}
          aria-label="ثبت درخواست پرداخت"
          data-seller-payout-form={settlementId}
        >
          {error === null ? null : (
            <div data-seller-payout-error>
              <Banner tone="danger" title="ثبت درخواست پرداخت انجام نشد">
                {error.message}
              </Banner>
            </div>
          )}
          <Field
            label="شمارهٔ شبا (IBAN)"
            htmlFor={`payout-iban-${settlementId}`}
            required
            hint="با IR شروع می‌شود و ۲۴ رقم دارد؛ فاصله‌ها اختیاری است. شبا فقط با چهار رقم آخر نمایش داده می‌شود."
            error={error?.field === 'iban' ? error.message : undefined}
          >
            <input
              id={`payout-iban-${settlementId}`}
              name="iban"
              type="text"
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              className={`${inputClass} min-h-12 seller-target`}
              placeholder="IR000000000000000000000000"
              value={iban}
              disabled={busy}
              onChange={(event) => setIban(event.target.value)}
              data-seller-payout-iban-input
            />
          </Field>
          <Field
            label="توضیح (اختیاری)"
            htmlFor={`payout-note-${settlementId}`}
            hint={`حداکثر ${NOTE_MAX} نویسه.`}
            error={error?.field === 'note' ? error.message : undefined}
          >
            <textarea
              id={`payout-note-${settlementId}`}
              name="note"
              rows={2}
              maxLength={NOTE_MAX}
              className={`${inputClass} min-h-12 seller-target`}
              value={note}
              disabled={busy}
              onChange={(event) => setNote(event.target.value)}
              data-seller-payout-note-input
            />
          </Field>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="submit"
              className={`${buttonClass.primary} min-h-12 seller-target flex-1`}
              disabled={busy}
              data-seller-payout-submit
            >
              {busy ? 'در حال ثبت…' : 'ثبت درخواست پرداخت'}
            </button>
            <button
              type="button"
              className={`${buttonClass.neutral} min-h-12 seller-target flex-1`}
              disabled={busy}
              onClick={() => {
                setError(null);
                setOpen(false);
              }}
              data-seller-payout-cancel
            >
              بستن
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
