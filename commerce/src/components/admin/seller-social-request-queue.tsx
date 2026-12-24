'use client';

import { useState } from 'react';

import { Banner, Badge, Card, Field, buttonClass, inputClass } from '@/components/ui/primitives';
import type { AdminSellerSocialRequestRow } from '@/lib/admin-seller-requests';
import { formatDateTimeFa } from '@/lib/format';
import { PRODUCT_STATUS_LABELS } from '@/lib/product-status';
import { validateRejectionReason } from '@/lib/seller-products';
import { SOCIAL_DRAFT_CHANNEL_LABELS } from '@/lib/social-draft';
import {
  approveSellerSocialRequestAction,
  rejectSellerSocialRequestAction,
} from '@/server/actions/social-requests';

/**
 * D-205 Phase 4 (Step 4) — the owner's pending seller-request queue on
 * `/admin/social`.
 *
 * Each card is ONE PENDING seller request for a Telegram post: seller/shop,
 * product title + slug, channel (Telegram only), submission time, product
 * status, a safe stored-media preview when one exists, and whether a TELEGRAM
 * draft already exists (approval reuses it) or must be created.
 *
 * Approve/Reject call the Step 2 server actions unchanged:
 *  - approve creates/reuses ONLY the TELEGRAM draft, marks the request APPROVED
 *    and creates no job, stages and schedules nothing (the existing draft
 *    workflow below remains the sole publisher);
 *  - reject requires 1–1000 characters via the same `validateRejectionReason`
 *    rule as product approvals, stores the reason and leaves any draft
 *    untouched;
 *  - a server refusal is shown verbatim in the danger banner and the request
 *    stays PENDING; on success the action's revalidation refreshes the page and
 *    the decided card leaves the queue.
 *
 * No `useRouter` on purpose: the actions revalidate `/admin/social`, and
 * avoiding the hook keeps this component renderable in the unit suite (the
 * same reason the draft create form uses a link).
 */

export const SELLER_REQUEST_APPROVE_LABEL = 'تأیید درخواست';
export const SELLER_REQUEST_REJECT_LABEL = 'رد کردن درخواست';

export function sellerRequestApproveMessage(result: {
  already: boolean;
  draftCreated: boolean;
}): string {
  if (result.already) {
    return 'این درخواست قبلاً تأیید شده بود؛ تغییری دوباره اعمال نشد.';
  }
  return result.draftCreated
    ? 'درخواست تأیید شد و پیش‌نویس تلگرام ساخته شد؛ هنوز چیزی زمان‌بندی یا منتشر نشده است.'
    : 'درخواست تأیید شد و پیش‌نویس تلگرام موجود استفاده شد؛ هنوز چیزی زمان‌بندی یا منتشر نشده است.';
}

export function sellerRequestRejectMessage(result: { already: boolean }): string {
  return result.already
    ? 'این درخواست قبلاً رد شده بود؛ همان دلیلی که اول ثبت شد باقی است.'
    : 'درخواست رد شد؛ پیش‌نویس موجود دست‌نخورده ماند و کار انتشار تازه‌ای ساخته نشد.';
}

interface Outcome {
  tone: 'success' | 'danger';
  text: string;
}

export function SellerSocialRequestQueue({ items }: { items: AdminSellerSocialRequestRow[] }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});

  function setOutcome(id: string, outcome: Outcome) {
    setOutcomes((current) => ({ ...current, [id]: outcome }));
  }

  function clearOutcome(id: string) {
    setOutcomes((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  async function approve(id: string) {
    if (busyId !== null) {
      return;
    }
    setBusyId(id);
    clearOutcome(id);
    try {
      const result = await approveSellerSocialRequestAction(id);
      if (!result.ok) {
        setOutcome(id, { tone: 'danger', text: result.message });
        return;
      }
      setOutcome(id, {
        tone: 'success',
        text: sellerRequestApproveMessage({
          already: result.data.already,
          draftCreated: result.data.draftCreated,
        }),
      });
    } catch {
      setOutcome(id, { tone: 'danger', text: 'تأیید درخواست انجام نشد؛ دوباره تلاش کنید.' });
    } finally {
      setBusyId(null);
    }
  }

  async function reject(id: string) {
    if (busyId !== null) {
      return;
    }
    const validated = validateRejectionReason(reasons[id] ?? '');
    if (!validated.ok) {
      setOutcome(id, { tone: 'danger', text: validated.message });
      return;
    }
    setBusyId(id);
    clearOutcome(id);
    try {
      const result = await rejectSellerSocialRequestAction({
        requestId: id,
        reason: validated.value,
      });
      if (!result.ok) {
        setOutcome(id, { tone: 'danger', text: result.message });
        return;
      }
      setOutcome(id, {
        tone: 'success',
        text: sellerRequestRejectMessage({ already: result.data.already }),
      });
    } catch {
      setOutcome(id, { tone: 'danger', text: 'رد کردن درخواست انجام نشد؛ دوباره تلاش کنید.' });
    } finally {
      setBusyId(null);
    }
  }

  if (items.length === 0) {
    return (
      <div data-seller-requests-empty>
        <p className="text-cp-label font-semibold text-ink">درخواستی در صف نیست</p>
        <p className="mt-1 text-cp-caption leading-5 text-ink-muted">
          درخواست‌های انتشار تلگرام فروشندگان پس از ثبت اینجا نمایش داده می‌شوند.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-4" data-seller-requests-queue>
      {items.map((row) => {
        const busy = busyId === row.id;
        const outcome = outcomes[row.id];
        const hasExistingDraft = row.existingDraftId !== null;
        return (
          <li
            key={row.id}
            data-seller-request-id={row.id}
            data-seller-request-product={row.productId}
            data-seller-request-channel={row.channel}
            data-seller-request-existing-draft={hasExistingDraft ? row.existingDraftId : 'none'}
          >
            <Card className="p-3 sm:p-4">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="warning">در انتظار بررسی</Badge>
                  <span className="text-cp-caption text-ink-muted">
                    زمان ثبت:{' '}
                    <time dateTime={row.createdAt.toISOString()}>
                      {formatDateTimeFa(row.createdAt)}
                    </time>
                  </span>
                </div>

                <div className="flex items-start gap-3">
                  {row.productImageUrl === null ? (
                    <span
                      aria-hidden="true"
                      className="flex h-20 w-16 shrink-0 items-center justify-center rounded-cp border border-dashed border-edge-strong bg-surface-muted text-cp-caption text-ink-muted"
                    >
                      بی‌تصویر
                    </span>
                  ) : (
                    // A stored media URL on this origin, same safe preview
                    // handling as the seller approval queue.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={row.productImageUrl}
                      alt={`تصویر ${row.productTitle}`}
                      className="h-20 w-16 shrink-0 rounded-cp border border-edge object-cover"
                    />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h3 className="break-words text-cp-heading font-bold leading-snug text-ink">
                      {row.productTitle}
                    </h3>
                    <p className="break-all text-cp-caption text-ink-muted">
                      نشانی محصول:{' '}
                      <span className="cp-code" dir="ltr">
                        {row.productSlug}
                      </span>
                    </p>
                    <p className="break-words text-cp-caption text-ink-muted">
                      فروشنده:{' '}
                      {row.sellerShopName === null
                        ? 'نامشخص'
                        : row.sellerPhone === null
                          ? row.sellerShopName
                          : `${row.sellerShopName} — ${row.sellerPhone}`}
                    </p>
                    <p className="text-cp-caption text-ink-muted">
                      کانال: {SOCIAL_DRAFT_CHANNEL_LABELS[row.channel]}
                    </p>
                    <p className="text-cp-caption text-ink-muted">
                      وضعیت محصول: {PRODUCT_STATUS_LABELS[row.productStatus]}
                    </p>
                  </div>
                </div>

                <p
                  className={
                    hasExistingDraft
                      ? 'rounded-cp border border-warning/40 bg-warning/5 p-3 text-cp-caption leading-5 text-ink'
                      : 'rounded-cp border border-edge bg-surface-muted p-3 text-cp-caption leading-5 text-ink-muted'
                  }
                  data-seller-request-draft-info={hasExistingDraft ? 'existing' : 'missing'}
                >
                  {hasExistingDraft
                    ? 'پیش‌نویس تلگرام این محصول از قبل وجود دارد؛ تأیید درخواست همان پیش‌نویس را دوباره استفاده می‌کند.'
                    : 'پیش‌نویس تلگرام این محصول هنوز وجود ندارد؛ تأیید درخواست آن را می‌سازد.'}
                </p>

                {outcome === undefined ? null : (
                  <Banner
                    tone={outcome.tone}
                    title={outcome.tone === 'success' ? 'انجام شد' : 'انجام نشد'}
                  >
                    {outcome.text}
                  </Banner>
                )}

                <div className="flex flex-col gap-3">
                  <Field
                    label="دلیل رد (برای رد کردن الزامی است)"
                    htmlFor={`seller-social-request-reason-${row.id}`}
                  >
                    <textarea
                      id={`seller-social-request-reason-${row.id}`}
                      rows={2}
                      className={`${inputClass} min-h-12`}
                      disabled={busy}
                      value={reasons[row.id] ?? ''}
                      onChange={(event) =>
                        setReasons((current) => ({
                          ...current,
                          [row.id]: event.target.value,
                        }))
                      }
                    />
                  </Field>
                  <button
                    type="button"
                    className={`${buttonClass.primary} min-h-12 seller-target w-full`}
                    disabled={busy}
                    data-seller-request-approve={row.id}
                    onClick={() => void approve(row.id)}
                  >
                    {busy ? 'در حال بررسی…' : SELLER_REQUEST_APPROVE_LABEL}
                  </button>
                  <button
                    type="button"
                    className={`${buttonClass.destructive} min-h-12 seller-target w-full`}
                    disabled={busy}
                    data-seller-request-reject={row.id}
                    onClick={() => void reject(row.id)}
                  >
                    {SELLER_REQUEST_REJECT_LABEL}
                  </button>
                </div>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
