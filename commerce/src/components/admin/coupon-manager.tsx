'use client';

import { CalendarClock, Loader2, Percent, Plus, Power, Tag, Users } from 'lucide-react';
import { useState } from 'react';

import type { CouponCreatePayload, CouponView } from '@/contracts/promotions';
import {
  COUPON_STATE_LABELS,
  COUPON_STATE_TONE,
  describeDiscount,
} from '@/lib/coupon-rules';
import { formatCountFa, formatDateFa, formatToman } from '@/lib/format';
import { cn } from '@/lib/utils';
import { createCouponAction, setCouponActiveAction } from '@/server/actions/coupons';
import {
  Badge,
  Banner,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Table,
  Td,
  Th,
  buttonClass,
  inputClass,
} from '@/components/ui/primitives';

/**
 * D-172 §2.4 — promotions & discounts.
 *
 * Percentage vs fixed amount is a single control rather than two forms, and the
 * value's meaning follows the choice (٪ or تومان) so a merchant cannot enter a
 * "500" percentage. The displayed state is derived by `@/lib/coupon-rules`, so an
 * expired or exhausted coupon can never look active here.
 */

type Result =
  | { kind: 'idle' }
  | { kind: 'ok'; code: string }
  | { kind: 'error'; message: string; field?: string };

export function CouponManager({ coupons }: { coupons: CouponView[] }) {
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [discountValue, setDiscountValue] = useState<number | ''>('');
  const [minSpend, setMinSpend] = useState<number | ''>('');
  const [expiresAt, setExpiresAt] = useState('');
  const [usageLimit, setUsageLimit] = useState<number | ''>('');
  const [description, setDescription] = useState('');
  const [result, setResult] = useState<Result>({ kind: 'idle' });
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [rowMessages, setRowMessages] = useState<Record<string, string>>({});

  async function submit() {
    if (creating) {
      return;
    }
    setCreating(true);
    setResult({ kind: 'idle' });
    try {
      const payload: CouponCreatePayload = {
        code,
        discountType,
        discountValue: discountValue === '' ? Number.NaN : Number(discountValue),
        minSpend: minSpend === '' ? 0 : Number(minSpend),
        // A datetime-local value is local time; the service converts it to an
        // instant and refuses anything that is not a real future date.
        expiresAt: expiresAt === '' ? null : new Date(expiresAt).toISOString(),
        usageLimit: usageLimit === '' ? null : Number(usageLimit),
        description: description === '' ? null : description,
        isActive: true,
      };
      const response = await createCouponAction(payload);
      if (response.ok) {
        setResult({ kind: 'ok', code: response.data.code });
        setCode('');
        setDiscountValue('');
        setMinSpend('');
        setExpiresAt('');
        setUsageLimit('');
        setDescription('');
        return;
      }
      setResult({ kind: 'error', message: response.message, field: response.field });
    } catch {
      setResult({ kind: 'error', message: 'ثبت کد تخفیف انجام نشد؛ دوباره تلاش کنید.' });
    } finally {
      setCreating(false);
    }
  }

  async function toggle(coupon: CouponView) {
    setBusy((current) => ({ ...current, [coupon.id]: true }));
    const response = await setCouponActiveAction({
      couponId: coupon.id,
      isActive: coupon.state === 'INACTIVE',
    });
    setBusy((current) => ({ ...current, [coupon.id]: false }));
    setRowMessages((current) => ({
      ...current,
      [coupon.id]: response.ok
        ? coupon.state === 'INACTIVE'
          ? 'کد تخفیف فعال شد.'
          : 'کد تخفیف غیرفعال شد.'
        : response.message,
    }));
  }

  const stateCounts = {
    ACTIVE: coupons.filter((coupon) => coupon.state === 'ACTIVE').length,
    INACTIVE: coupons.filter((coupon) => coupon.state === 'INACTIVE').length,
    EXPIRED: coupons.filter((coupon) => coupon.state === 'EXPIRED').length,
    EXHAUSTED: coupons.filter((coupon) => coupon.state === 'EXHAUSTED').length,
  };

  const tiles: Array<{
    key: keyof typeof stateCounts;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'ACTIVE',
      label: COUPON_STATE_LABELS.ACTIVE,
      icon: <Tag aria-hidden="true" size={14} strokeWidth={1.6} />,
    },
    {
      key: 'INACTIVE',
      label: COUPON_STATE_LABELS.INACTIVE,
      icon: <Power aria-hidden="true" size={14} strokeWidth={1.6} />,
    },
    {
      key: 'EXPIRED',
      label: COUPON_STATE_LABELS.EXPIRED,
      icon: <CalendarClock aria-hidden="true" size={14} strokeWidth={1.6} />,
    },
    {
      key: 'EXHAUSTED',
      label: COUPON_STATE_LABELS.EXHAUSTED,
      icon: <Users aria-hidden="true" size={14} strokeWidth={1.6} />,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {result.kind === 'ok' ? (
        <Banner tone="success" title="کد تخفیف ثبت شد">
          کد <span className="cp-code">{result.code}</span> ساخته شد.
        </Banner>
      ) : null}
      {result.kind === 'error' ? (
        <Banner tone="danger" title="ثبت کد تخفیف انجام نشد">
          {result.message}
          {result.field ? <span className="cp-code"> [{result.field}]</span> : null}
        </Banner>
      ) : null}

      <section
        aria-label="خلاصهٔ کدهای تخفیف"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-cp border border-edge bg-edge shadow-elevation-2 sm:grid-cols-4"
      >
        {tiles.map((tile) => (
          <div key={tile.key} className="flex min-w-0 flex-col gap-1 bg-surface p-3 sm:p-4">
            <span className="flex items-center gap-2 text-cp-caption font-medium leading-5 text-ink-muted">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-cp-sm border border-edge bg-surface-muted text-ink-muted"
              >
                {tile.icon}
              </span>
              {tile.label}
            </span>
            <span className="cp-stat mt-2">{formatCountFa(stateCounts[tile.key])}</span>
          </div>
        ))}
      </section>

      <Card>
        <CardHeader
          title="کد تخفیف جدید"
          description="درصدی یا مبلغ ثابت، با تاریخ انقضا و حداقل خرید."
          action={
            <Badge tone="neutral">
              <Percent aria-hidden="true" size={13} strokeWidth={1.6} />
              {formatCountFa(coupons.length)} کد
            </Badge>
          }
        />
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="کد" htmlFor="coupon-code" required hint="حروف بزرگ لاتین و رقم، مثال: NOROOZ1405">
              <input
                id="coupon-code"
                className={cn(inputClass, 'cp-code')}
                dir="ltr"
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
              />
            </Field>
            <Field label="نوع تخفیف" htmlFor="coupon-type" required>
              <select
                id="coupon-type"
                className={inputClass}
                value={discountType}
                onChange={(event) =>
                  setDiscountType(event.target.value === 'FIXED' ? 'FIXED' : 'PERCENT')
                }
              >
                <option value="PERCENT">درصدی (٪)</option>
                <option value="FIXED">مبلغ ثابت (تومان)</option>
              </select>
            </Field>
            <Field
              label={discountType === 'PERCENT' ? 'درصد تخفیف' : 'مبلغ تخفیف (تومان)'}
              htmlFor="coupon-value"
              required
              hint={discountType === 'PERCENT' ? '۱ تا ۱۰۰' : 'عدد صحیح بزرگ‌تر از صفر'}
            >
              <input
                id="coupon-value"
                type="number"
                min={1}
                max={discountType === 'PERCENT' ? 100 : undefined}
                className={inputClass}
                value={discountValue}
                onChange={(event) =>
                  setDiscountValue(event.target.value === '' ? '' : Number(event.target.value))
                }
              />
            </Field>
            <Field label="حداقل مبلغ خرید (تومان)" htmlFor="coupon-min" hint="اختیاری — پیش‌فرض صفر">
              <input
                id="coupon-min"
                type="number"
                min={0}
                className={inputClass}
                value={minSpend}
                onChange={(event) =>
                  setMinSpend(event.target.value === '' ? '' : Number(event.target.value))
                }
              />
            </Field>
            <Field label="تاریخ انقضا" htmlFor="coupon-expiry" hint="اختیاری — باید در آینده باشد">
              <input
                id="coupon-expiry"
                type="datetime-local"
                className={inputClass}
                value={expiresAt}
                onChange={(event) => setExpiresAt(event.target.value)}
              />
            </Field>
            <Field label="سقف استفاده" htmlFor="coupon-limit" hint="اختیاری — خالی یعنی نامحدود">
              <input
                id="coupon-limit"
                type="number"
                min={1}
                className={inputClass}
                value={usageLimit}
                onChange={(event) =>
                  setUsageLimit(event.target.value === '' ? '' : Number(event.target.value))
                }
              />
            </Field>
            <div className="md:col-span-3">
              <Field label="توضیح داخلی" htmlFor="coupon-desc" hint="اختیاری">
                <input
                  id="coupon-desc"
                  className={inputClass}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </Field>
            </div>
          </div>
          <div className="flex flex-col gap-2 border-t border-edge pt-4 sm:flex-row sm:items-center">
            <button type="submit" className={buttonClass.primary} disabled={creating}>
              <Plus aria-hidden="true" size={16} strokeWidth={1.8} />
              {creating ? 'در حال ثبت…' : 'ثبت کد تخفیف'}
            </button>
            <p className="text-cp-caption leading-relaxed text-ink-muted">
              وضعیت هر کد از تاریخ انقضا و سقف استفاده محاسبه می‌شود.
            </p>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader
          title="کدهای تخفیف"
          description="وضعیت هر کد از تاریخ انقضا و سقف استفاده محاسبه می‌شود."
        />
        {coupons.length === 0 ? (
          <EmptyState
            icon={<Percent size={20} strokeWidth={1.7} />}
            title="هنوز کد تخفیفی ثبت نشده است"
            description="از فرم بالا نخستین کد درصدی یا مبلغ ثابت را بسازید."
          />
        ) : (
          <Table
            caption="فهرست کدهای تخفیف"
            head={
              <tr>
                <Th>کد</Th>
                <Th>تخفیف</Th>
                <Th>حداقل خرید</Th>
                <Th>انقضا</Th>
                <Th>استفاده</Th>
                <Th>وضعیت</Th>
                <Th>عملیات</Th>
              </tr>
            }
          >
            {coupons.map((coupon) => {
              const discount = describeDiscount(coupon);
              const rowBusy = busy[coupon.id] === true;
              return (
                <tr key={coupon.id} aria-busy={rowBusy || undefined}>
                  <Td>
                    <span className="flex flex-col gap-1">
                      <span className="cp-code font-semibold text-ink">{coupon.code}</span>
                      {coupon.description ? (
                        <span className="text-cp-caption text-ink-muted">
                          {coupon.description}
                        </span>
                      ) : null}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap">
                    <span className="font-medium text-ink">{discount.label}</span>{' '}
                    <span className="cp-code text-cp-caption text-ink-muted">
                      ({discount.code})
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap tabular-nums">
                    {coupon.minSpend === 0 ? '—' : formatToman(coupon.minSpend)}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {coupon.expiresAt === null ? 'بدون انقضا' : formatDateFa(coupon.expiresAt)}
                  </Td>
                  <Td className="whitespace-nowrap tabular-nums">
                    {formatCountFa(coupon.usedCount)} /{' '}
                    {coupon.usageLimit === null ? 'نامحدود' : formatCountFa(coupon.usageLimit)}
                  </Td>
                  <Td>
                    <Badge tone={COUPON_STATE_TONE[coupon.state]}>
                      {COUPON_STATE_LABELS[coupon.state]}{' '}
                      <span className="cp-code">{coupon.state}</span>
                    </Badge>
                  </Td>
                  <Td>
                    <span className="flex flex-col items-start gap-1">
                      <button
                        type="button"
                        className={buttonClass.neutral}
                        disabled={rowBusy}
                        onClick={() => void toggle(coupon)}
                      >
                        {rowBusy ? (
                          <Loader2 aria-hidden="true" size={14} />
                        ) : (
                          <Power aria-hidden="true" size={14} strokeWidth={1.6} />
                        )}
                        {coupon.state === 'INACTIVE' ? 'فعال‌سازی' : 'غیرفعال‌سازی'}
                      </button>
                      {rowMessages[coupon.id] ? (
                        <span
                          role="status"
                          className="text-cp-caption text-ink-muted"
                        >
                          {rowMessages[coupon.id]}
                        </span>
                      ) : null}
                    </span>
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
