'use client';

import { ClipboardCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Banner, Badge, Card, EmptyState, Field, buttonClass, inputClass } from '@/components/ui/primitives';
import { formatCountFa, formatDateTimeFa, formatToman } from '@/lib/format';
import { PRODUCT_STATUS_LABELS } from '@/lib/product-status';
import {
  PRODUCT_APPROVAL_ACTION_LABELS,
  parsePriceChangePayload,
  parseStockChangePayload,
  type ProductApprovalAction,
} from '@/lib/seller-products';
import {
  approveProductApprovalAction,
  rejectProductApprovalAction,
} from '@/server/actions/approvals';
import type { ProductApprovalQueueItem } from '@/server/repository';

/**
 * D-205 Phase 2 — the owner's approval queue (`/admin/approvals`), client side.
 *
 * Each pending request is one card: the action, the seller/shop, the product
 * title, the submission time, a photo/description preview and — for changes —
 * the BEFORE (current live value) and AFTER (the proposed value). The owner
 * approves (applies the change exactly once; a retry changes nothing) or
 * rejects with a reason (live data stays untouched; the seller sees the reason).
 *
 * After an action the server page is refreshed: an approved/rejected request is
 * no longer PENDING, so its card disappears from the queue.
 */

const ACTION_TONES: Record<ProductApprovalAction, 'primary' | 'warning' | 'danger'> = {
  CREATE: 'primary',
  EDIT_PRICE: 'warning',
  EDIT_STOCK: 'warning',
  DELETE: 'danger',
};

interface Outcome {
  tone: 'success' | 'danger';
  text: string;
}

export function SellerApprovalQueue({ items }: { items: ProductApprovalQueueItem[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});

  function setOutcome(id: string, outcome: Outcome) {
    setOutcomes((current) => ({ ...current, [id]: outcome }));
  }

  async function approve(id: string) {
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
      const result = await approveProductApprovalAction(id);
      if (!result.ok) {
        setOutcome(id, { tone: 'danger', text: result.message });
        return;
      }
      setOutcome(id, {
        tone: 'success',
        text: result.data.already
          ? 'این درخواست قبلاً تأیید شده بود؛ تغییری دوباره اعمال نشد.'
          : 'درخواست تأیید شد و تغییر یک بار اعمال شد.',
      });
      router.refresh();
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
    const reason = reasons[id] ?? '';
    if (reason.trim() === '') {
      setOutcome(id, { tone: 'danger', text: 'دلیل رد را وارد کنید.' });
      return;
    }
    setBusyId(id);
    setOutcomes((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    try {
      const result = await rejectProductApprovalAction({ approvalId: id, reason });
      if (!result.ok) {
        setOutcome(id, { tone: 'danger', text: result.message });
        return;
      }
      setOutcome(id, {
        tone: 'success',
        text: result.data.already
          ? 'این درخواست قبلاً رد شده بود؛ دلیلی که اول ثبت شده باقی است.'
          : 'درخواست رد شد؛ دادهٔ زندهٔ محصول تغییری نکرد.',
      });
      router.refresh();
    } catch {
      setOutcome(id, { tone: 'danger', text: 'رد کردن درخواست انجام نشد؛ دوباره تلاش کنید.' });
    } finally {
      setBusyId(null);
    }
  }

  if (items.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<ClipboardCheck size={20} strokeWidth={1.7} />}
          title="درخواستی در صف نیست"
          description="درخواست‌های تازهٔ فروشندگان (ثبت محصول، تغییر قیمت، تغییر موجودی یا حذف) اینجا نمایش داده می‌شوند."
        />
      </Card>
    );
  }

  return (
    <ul className="flex flex-col gap-4" data-approval-queue>
      {items.map((item) => {
        const { approval, product, seller, images, variants } = item;
        const busy = busyId === approval.id;
        const outcome = outcomes[approval.id];
        const pricePayload =
          approval.action === 'EDIT_PRICE' ? parsePriceChangePayload(approval.payload) : null;
        const stockPayload =
          approval.action === 'EDIT_STOCK' ? parseStockChangePayload(approval.payload) : null;

        return (
          <li key={approval.id} data-approval-id={approval.id} data-approval-action={approval.action}>
            <Card>
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={ACTION_TONES[approval.action]}>
                    {PRODUCT_APPROVAL_ACTION_LABELS[approval.action]}
                  </Badge>
                  <span className="text-cp-caption text-ink-muted">
                    {formatDateTimeFa(approval.createdAt)}
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <p className="break-words text-panel-section font-bold leading-snug text-ink">
                    {product.title}
                  </p>
                  <p className="text-cp-caption text-ink-muted">
                    فروشنده:{' '}
                    {seller === null
                      ? 'محصول فروشگاه (بدون فروشنده)'
                      : `${seller.shopName} — ${seller.phone}`}
                  </p>
                  <p className="text-cp-caption text-ink-muted">
                    وضعیت فعلی محصول: {PRODUCT_STATUS_LABELS[product.status] ?? product.status}
                  </p>
                </div>

                {approval.action === 'CREATE' ? (
                  <>
                    {images.length > 0 ? (
                      <ul className="flex flex-wrap gap-2">
                        {images.map((image, index) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={`${image.publicUrl}-${index}`}
                            src={image.thumbnailUrl ?? image.publicUrl}
                            alt={`تصویر ${product.title}`}
                            className="h-24 w-20 rounded-cp border border-edge object-cover"
                          />
                        ))}
                      </ul>
                    ) : (
                      <p className="text-cp-caption text-ink-muted">تصویری پیوست نشده است.</p>
                    )}
                    <div className="flex flex-col gap-1">
                      <p className="text-cp-caption text-ink-muted">توضیحات</p>
                      <p className="whitespace-pre-line break-words rounded-cp border border-edge bg-canvas p-3 text-cp-label leading-6 text-ink">
                        {product.descriptionRaw}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-cp-label text-ink">
                      <span>قیمت: {formatToman(product.basePrice)}</span>
                      <span>پارچه: {product.fabricType}</span>
                      <span>فصل: {product.season}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <p className="text-cp-caption text-ink-muted">
                        رنگ‌ها، سایزها و موجودی
                      </p>
                      <ul className="flex flex-col gap-2">
                        {variants.map((variant) => (
                          <li
                            key={variant.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-cp-sm border border-edge bg-surface-muted p-3 text-cp-label text-ink"
                          >
                            <span>
                              {variant.colorName} — {variant.size}
                            </span>
                            <span className="text-cp-caption text-ink-muted">
                              موجودی: {formatCountFa(variant.stockQuantity)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                ) : null}

                {approval.action === 'EDIT_PRICE' ? (
                  <div className="flex flex-col gap-2 rounded-cp-sm bg-warning-soft/60 p-3">
                    <p className="text-cp-label text-ink">
                      قیمت فعلی: <span className="font-semibold">{formatToman(product.basePrice)}</span>
                    </p>
                    <p className="text-cp-label text-ink">
                      قیمت پیشنهادی:{' '}
                      <span className="font-semibold">
                        {pricePayload === null ? 'نامعتبر' : formatToman(pricePayload.basePrice)}
                      </span>
                    </p>
                  </div>
                ) : null}

                {approval.action === 'EDIT_STOCK' ? (
                  <div className="flex flex-col gap-2 rounded-cp-sm bg-warning-soft/60 p-3">
                    {stockPayload === null ? (
                      <p className="text-cp-label text-ink">دادهٔ درخواست نامعتبر است.</p>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {stockPayload.items.map((entry) => {
                          const variant = variants.find((row) => row.id === entry.variantId);
                          return (
                            <li
                              key={entry.variantId}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-cp-sm border border-edge bg-surface-muted p-3 text-cp-label text-ink"
                            >
                              <span>
                                {variant === undefined
                                  ? entry.variantId
                                  : `${variant.colorName} — ${variant.size}`}
                              </span>
                              <span className="tabular-nums">
                                {variant === undefined
                                  ? '—'
                                  : formatCountFa(variant.stockQuantity)}{' '}
                                ← {formatCountFa(entry.stockQuantity)}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <p className="text-cp-caption text-ink-muted">
                      عدد چپ موجودی فعلی و عدد راست موجودی پیشنهادی است.
                    </p>
                  </div>
                ) : null}

                {approval.action === 'DELETE' ? (
                  <div className="flex flex-col gap-1 rounded-cp-sm bg-danger-soft/60 p-3">
                    <p className="text-cp-label text-ink">
                      با تأیید، محصول از فروشگاه عمومی برداشته می‌شود (بایگانی)؛ تاریخچهٔ
                      سفارش‌ها حفظ می‌شود.
                    </p>
                  </div>
                ) : null}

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
                    htmlFor={`approval-reason-${approval.id}`}
                  >
                    <textarea
                      id={`approval-reason-${approval.id}`}
                      rows={2}
                      className={`${inputClass} min-h-12`}
                      disabled={busy}
                      value={reasons[approval.id] ?? ''}
                      onChange={(event) =>
                        setReasons((current) => ({
                          ...current,
                          [approval.id]: event.target.value,
                        }))
                      }
                    />
                  </Field>
                  <button
                    type="button"
                    className={`${buttonClass.primary} min-h-12 seller-target w-full`}
                    disabled={busy}
                    onClick={() => void approve(approval.id)}
                  >
                    {busy ? 'در حال بررسی…' : 'تأیید و اعمال تغییر'}
                  </button>
                  <button
                    type="button"
                    className={`${buttonClass.destructive} min-h-12 seller-target w-full`}
                    disabled={busy}
                    onClick={() => void reject(approval.id)}
                  >
                    رد کردن درخواست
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
