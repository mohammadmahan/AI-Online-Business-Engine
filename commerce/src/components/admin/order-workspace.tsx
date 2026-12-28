'use client';

import { ClipboardList, Loader2, Printer, Truck } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';

import type { OrderStatus } from '@/db/schema';
import { fieldA11y } from '@/lib/field-a11y';
import { formatCountFa, formatDateTimeFa, formatMachineCode, formatToman } from '@/lib/format';
import { LEGACY_CARRIER_LABEL } from '@/lib/shipping';
import {
  ORDER_STATUS_LABELS,
  canSetTracking,
  nextStatuses,
  transitionConfirmation,
} from '@/lib/order-rules';
import { cn } from '@/lib/utils';
import type { OrderListItem } from '@/server/repository';
import { setTrackingCodeAction, transitionOrderAction } from '@/server/actions/orders';
import { Modal } from '@/components/ui/dialog';
import { useOpenerFocusReturn } from '@/components/ui/use-opener-focus';
import { Badge, Card, CardHeader, EmptyState, Table, Td, Th, buttonClass, inputClass } from '@/components/ui/primitives';

/**
 * D-172 §2.3 — order list, status transitions and the tracking code.
 *
 * The dropdown offers ONLY the transitions `@/lib/order-rules` allows, and the
 * server re-checks the same map before writing. Every status change is then put
 * through a confirmation modal, because all of these transitions are one-way
 * and the roadmap requires a confirmation on every irreversible action
 * (cancellation additionally in the destructive style). Recording a tracking
 * code opens a validated modal rather than editing the cell inline, because the
 * roadmap makes that entry the trigger for the buyer notification — it
 * deserves an explicit confirm step.
 *
 * The SMS itself is a Phase 6 adapter and is NOT bound here; the panel says so
 * after a successful save instead of implying a message went out.
 */

type Message = { tone: 'ok' | 'error'; text: string };

const TRACKING_ERROR_ID = 'tracking-code-error';

const STATUS_TONES: Record<OrderStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  PENDING: 'neutral',
  PAID: 'success',
  PROCESSING: 'warning',
  SHIPPED: 'warning',
  DELIVERED: 'success',
  RETURNED: 'danger',
  REFUNDED: 'danger',
  CANCELLED: 'neutral',
};

export const TRACKING_SAVED_MESSAGE =
  'کد رهگیری ثبت شد. پیامک اطلاع‌رسانی هنوز فعال نیست (فاز ۶).';

/**
 * D-172 §2.3 — where a tracking-code result is rendered.
 *
 * A refusal must stay INSIDE the open modal (the modal remains open so the
 * merchant can correct the value); only a success writes the row message and
 * closes the modal. Exported as a pure outcome so the wiring is testable.
 */
export function trackingSaveFeedback(
  response: { ok: true } | { ok: false; message: string },
): { close: true; message: Message } | { close: false; error: string } {
  return response.ok
    ? { close: true, message: { tone: 'ok', text: TRACKING_SAVED_MESSAGE } }
    : { close: false, error: response.message };
}

export function OrderWorkspace({
  orders,
  emptyMessage = 'سفارشی ثبت نشده است.',
}: {
  orders: OrderListItem[];
  emptyMessage?: string;
}) {
  const [messages, setMessages] = useState<Record<string, Message>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  // The row is server-rendered, so a successful write must be reflected here at
  // once: the badge, the next allowed transitions and the tracking cell all read
  // the effective value, not the stale prop, until the next server render.
  const [overrides, setOverrides] = useState<
    Record<string, { status?: OrderStatus; trackingCode?: string }>
  >({});
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);
  const [trackingValue, setTrackingValue] = useState('');
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const trackingInputRef = useRef<HTMLInputElement>(null);
  // E-03 — both dialogs are opened from a row button rather than a Radix
  // trigger, so each remembers its own opener and restores it on close.
  const statusFocus = useOpenerFocusReturn();
  const trackingFocus = useOpenerFocusReturn();
  // A status change is confirmed before it is written: every transition in this
  // lifecycle is one-way, and the roadmap requires a confirmation on every
  // irreversible action (roadmap §UI/UX → merchant-panel-specific).
  const [pendingChange, setPendingChange] = useState<{
    orderId: string;
    status: OrderStatus;
    reference: string;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  async function confirmStatusChange() {
    if (pendingChange === null) {
      return;
    }
    const { orderId, status } = pendingChange;
    setConfirmBusy(true);
    setBusy((current) => ({ ...current, [orderId]: true }));
    const response = await transitionOrderAction({ orderId, status });
    setConfirmBusy(false);
    setBusy((current) => ({ ...current, [orderId]: false }));
    setMessages((current) => ({
      ...current,
      [orderId]: response.ok
        ? { tone: 'ok', text: `وضعیت به «${ORDER_STATUS_LABELS[status]}» تغییر کرد.` }
        : { tone: 'error', text: response.message },
    }));
    if (response.ok) {
      setOverrides((current) => ({
        ...current,
        [orderId]: { ...current[orderId], status },
      }));
    }
    // Closed on both outcomes: on success the change is recorded, on refusal the
    // server's message is already on the row — a modal left open would hide it.
    setPendingChange(null);
  }

  async function saveTracking() {
    if (trackingOrderId === null) {
      return;
    }
    const orderId = trackingOrderId;
    const response = await setTrackingCodeAction({ orderId, trackingCode: trackingValue });
    const feedback = trackingSaveFeedback(response);
    if (!feedback.close) {
      setTrackingError(feedback.error);
      trackingInputRef.current?.focus();
      return;
    }
    setMessages((current) => ({
      ...current,
      [orderId]: feedback.message,
    }));
    setOverrides((current) => ({
      ...current,
      [orderId]: { ...current[orderId], trackingCode: trackingValue.trim() },
    }));
    setTrackingError(null);
    setTrackingOrderId(null);
    setTrackingValue('');
  }

  const trackingA11y = fieldA11y(trackingError ?? undefined, TRACKING_ERROR_ID);

  return (
    <Card>
      <CardHeader
        title="سفارش‌ها"
        description="تغییر وضعیت فقط در مسیرهای مجاز انجام می‌شود؛ فاکتور بسته‌بندی قابل چاپ است."
        action={
          <Badge tone="neutral">
            <ClipboardList aria-hidden="true" size={13} strokeWidth={1.6} />
            {formatCountFa(orders.length)} سفارش
          </Badge>
        }
      />

      {orders.length === 0 ? (
        <EmptyState
          icon={<ClipboardList size={20} strokeWidth={1.7} />}
          title={emptyMessage}
          description="سفارش‌های تازه پس از ثبت در فروشگاه اینجا فهرست می‌شوند."
        />
      ) : (
        <Table
          caption="فهرست سفارش‌ها"
          head={
            <tr>
              <Th>شمارهٔ سفارش</Th>
              <Th>مشتری</Th>
              <Th>وضعیت</Th>
              <Th>مبلغ کل</Th>
              <Th>حامل</Th>
              <Th>کد رهگیری</Th>
              <Th className="sticky end-0 z-10 bg-surface-muted">عملیات</Th>
            </tr>
          }
        >
          {orders.map((order) => {
            const effectiveStatus = overrides[order.id]?.status ?? order.status;
            const effectiveTracking = overrides[order.id]?.trackingCode ?? order.trackingCode;
            const options = nextStatuses(effectiveStatus);
            const message = messages[order.id];
            const rowBusy = busy[order.id] === true;
            return (
              <tr key={order.id} aria-busy={rowBusy || undefined}>
                <Td>
                  <span className="flex flex-col gap-0.5">
                    <span className="cp-code font-semibold text-ink">{order.id.slice(0, 8)}</span>
                    <span className="whitespace-nowrap text-cp-caption text-ink-muted">
                      {formatDateTimeFa(order.createdAt)}
                    </span>
                  </span>
                </Td>
                <Td className="whitespace-nowrap">
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium text-ink">{order.customerName}</span>
                    <span className="cp-code text-cp-caption text-ink-muted">
                      {order.customerPhone}
                    </span>
                  </span>
                </Td>
                <Td>
                  <span className="flex flex-col items-start gap-1">
                    <Badge tone={STATUS_TONES[effectiveStatus]}>
                      {ORDER_STATUS_LABELS[effectiveStatus]}{' '}
                      <span className="cp-code">{effectiveStatus}</span>
                    </Badge>
                    <span className="whitespace-nowrap text-cp-caption text-ink-muted">
                      {formatCountFa(order.itemCount)} قلم
                    </span>
                  </span>
                </Td>
                <Td className="whitespace-nowrap font-semibold tabular-nums text-ink">
                  {formatToman(order.totalAmount)}
                </Td>
                <Td className="whitespace-nowrap">
                  <span className="flex flex-col gap-0.5">
                    <span className="text-ink">{order.carrierName ?? LEGACY_CARRIER_LABEL}</span>
                    <span className="cp-code text-cp-caption text-ink-muted">
                      {order.carrierId ?? '—'}
                    </span>
                  </span>
                </Td>
                <Td className="whitespace-nowrap">
                  <span
                    className={cn(
                      'cp-code',
                      effectiveTracking === null ? 'text-ink-muted' : 'text-ink',
                    )}
                  >
                    {formatMachineCode(effectiveTracking)}
                  </span>
                </Td>
                <Td className="sticky end-0 z-10 min-w-48 bg-surface">
                  <div className="flex min-w-48 flex-col gap-1.5">
                    {options.length === 0 ? (
                      <span className="text-cp-caption text-ink-muted">
                        وضعیت پایانی — تغییر مجاز نیست.
                      </span>
                    ) : (
                      <>
                        <label className="sr-only" htmlFor={`status-${order.id}`}>
                          تغییر وضعیت سفارش {order.id.slice(0, 8)}
                        </label>
                        <select
                          id={`status-${order.id}`}
                          className={inputClass}
                          value=""
                          disabled={rowBusy}
                          onChange={(event) => {
                            const value = event.target.value;
                            if (value.length > 0) {
                              setPendingChange({
                                orderId: order.id,
                                status: value as OrderStatus,
                                reference: order.id.slice(0, 8),
                              });
                            }
                          }}
                        >
                          <option value="">تغییر وضعیت…</option>
                          {options.map((status) => (
                            <option key={status} value={status}>
                              {ORDER_STATUS_LABELS[status]} ({status})
                            </option>
                          ))}
                        </select>
                      </>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {canSetTracking(effectiveStatus) ? (
                        <button
                          type="button"
                          className={buttonClass.neutral}
                          onClick={() => {
                            setTrackingOrderId(order.id);
                            setTrackingValue(effectiveTracking ?? '');
                            setTrackingError(null);
                          }}
                        >
                          <Truck aria-hidden="true" size={14} strokeWidth={1.6} /> ثبت کد رهگیری
                        </button>
                      ) : null}

                      <Link
                        href={`/admin/orders/${order.id}/slip`}
                        className={buttonClass.neutral}
                      >
                        <Printer aria-hidden="true" size={14} strokeWidth={1.6} /> فاکتور بسته‌بندی
                      </Link>
                    </div>

                    {rowBusy ? (
                      <span className="flex items-center gap-1 text-cp-caption text-ink-muted">
                        <Loader2 aria-hidden="true" size={12} /> در حال ذخیره…
                      </span>
                    ) : null}
                    {message ? (
                      <span
                        role="status"
                        className={cn(
                          'text-cp-caption font-medium',
                          message.tone === 'ok' ? 'text-success-ink' : 'text-danger-ink',
                        )}
                      >
                        {message.text}
                      </span>
                    ) : null}
                  </div>
                </Td>
              </tr>
            );
          })}
        </Table>
      )}

      <Modal
        open={pendingChange !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingChange(null);
          }
        }}
        title={
          pendingChange === null
            ? ''
            : `${transitionConfirmation(pendingChange.status).title} — سفارش ${pendingChange.reference}`
        }
        description="تغییر وضعیت سفارش پس از تأیید ثبت می‌شود."
        {...statusFocus}
      >
        {pendingChange === null ? null : (
          <>
            <p className="text-cp-label leading-relaxed text-ink">
              {transitionConfirmation(pendingChange.status).body}
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-cp-label">
              <span className="text-ink-muted">وضعیت جدید:</span>
              <Badge tone={transitionConfirmation(pendingChange.status).danger ? 'danger' : 'neutral'}>
                {ORDER_STATUS_LABELS[pendingChange.status]}{' '}
                <span className="cp-code">{pendingChange.status}</span>
              </Badge>
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                className={
                  transitionConfirmation(pendingChange.status).danger
                    ? buttonClass.danger
                    : buttonClass.primary
                }
                disabled={confirmBusy}
                onClick={() => void confirmStatusChange()}
              >
                تأیید و ثبت
              </button>
              <button
                type="button"
                className={buttonClass.neutral}
                onClick={() => setPendingChange(null)}
              >
                انصراف
              </button>
            </div>
          </>
        )}
      </Modal>

      <Modal
        open={trackingOrderId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setTrackingOrderId(null);
            setTrackingError(null);
          }
        }}
        title="ثبت کد رهگیری پستی"
        description="کد رهگیری ۸ تا ۲۴ نویسهٔ لاتین، رقم یا خط تیره است."
        {...trackingFocus}
      >
        <label className="text-cp-label font-medium text-ink" htmlFor="tracking-code">
          کد رهگیری
        </label>
        <input
          ref={trackingInputRef}
          id="tracking-code"
          className={cn(inputClass, 'cp-code mt-1')}
          dir="ltr"
          value={trackingValue}
          {...trackingA11y.inputProps}
          onChange={(event) => {
            setTrackingValue(event.target.value);
            if (trackingError !== null) {
              setTrackingError(null);
            }
          }}
          placeholder="24IR1234567890"
        />
        {trackingError !== null ? (
          <p
            id={TRACKING_ERROR_ID}
            role="alert"
            className="mt-2 text-cp-caption font-medium text-danger-ink"
          >
            {trackingError}
          </p>
        ) : null}
        <div className="mt-4 flex gap-2">
          <button type="button" className={buttonClass.primary} onClick={() => void saveTracking()}>
            ثبت کد
          </button>
          <button
            type="button"
            className={buttonClass.neutral}
            onClick={() => {
              setTrackingOrderId(null);
              setTrackingError(null);
            }}
          >
            انصراف
          </button>
        </div>
      </Modal>
    </Card>
  );
}
