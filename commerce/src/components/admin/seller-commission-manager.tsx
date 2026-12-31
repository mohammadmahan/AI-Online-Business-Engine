'use client';

import { Percent } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  Badge,
  EmptyState,
  Field,
  buttonClass,
  inputClass,
} from '@/components/ui/primitives';
import { formatCountFa } from '@/lib/format';
import {
  DEFAULT_SELLER_COMMISSION_PERCENT,
  resolveEffectiveCommissionPercent,
} from '@/lib/seller-settlements';
import { cn } from '@/lib/utils';
import {
  clearSellerCommissionRateAction,
  setSellerCommissionRateAction,
} from '@/server/actions/finance';
import type { SellerCommissionSettingRow } from '@/server/repository';

/**
 * D-205 per-seller commission rates — compact admin control inside
 * `/admin/finance`'s seller area (the project has no separate sellers module).
 *
 * Each row shows the seller's effective rate (individual override when set,
 * otherwise the global default 10%) and whether it is a seller-specific
 * override or the global default. The admin can set an integer 0..100 or clear
 * the override; every write is admin-guarded and re-validated on the server.
 * Changing the rate affects only FUTURE settlement generations — existing
 * settlement snapshots are never rewritten.
 */

interface Outcome {
  tone: 'success' | 'danger';
  text: string;
}

export function SellerCommissionManager({ rows }: { rows: SellerCommissionSettingRow[] }) {
  const router = useRouter();
  const [rates, setRates] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});

  function inputValue(row: SellerCommissionSettingRow): string {
    return (
      rates[row.sellerId] ??
      (row.commissionPercent === null ? '' : String(row.commissionPercent))
    );
  }

  async function save(
    event: React.FormEvent<HTMLFormElement>,
    row: SellerCommissionSettingRow,
  ) {
    event.preventDefault();
    if (busyId !== null) {
      return;
    }
    const value = inputValue(row);
    setBusyId(row.sellerId);
    setOutcomes((current) => {
      const next = { ...current };
      delete next[row.sellerId];
      return next;
    });
    try {
      const result = await setSellerCommissionRateAction({
        sellerId: row.sellerId,
        commissionPercent: value,
      });
      if (!result.ok) {
        setOutcomes((current) => ({
          ...current,
          [row.sellerId]: { tone: 'danger', text: result.message },
        }));
        return;
      }
      setRates((current) => ({
        ...current,
        [row.sellerId]: String(result.data.effectiveCommissionPercent),
      }));
      setOutcomes((current) => ({
        ...current,
        [row.sellerId]: {
          tone: 'success',
          text: `نرخ کمیسیون ${formatCountFa(result.data.effectiveCommissionPercent)}٪ ثبت شد؛ فقط تسویه‌های بعدی از این نرخ استفاده می‌کنند.`,
        },
      }));
      router.refresh();
    } catch {
      setOutcomes((current) => ({
        ...current,
        [row.sellerId]: {
          tone: 'danger',
          text: 'ثبت نرخ کمیسیون انجام نشد؛ دوباره تلاش کنید.',
        },
      }));
    } finally {
      setBusyId(null);
    }
  }

  async function clear(row: SellerCommissionSettingRow) {
    if (busyId !== null) {
      return;
    }
    setBusyId(row.sellerId);
    setOutcomes((current) => {
      const next = { ...current };
      delete next[row.sellerId];
      return next;
    });
    try {
      const result = await clearSellerCommissionRateAction(row.sellerId);
      if (!result.ok) {
        setOutcomes((current) => ({
          ...current,
          [row.sellerId]: { tone: 'danger', text: result.message },
        }));
        return;
      }
      setRates((current) => {
        const next = { ...current };
        delete next[row.sellerId];
        return next;
      });
      setOutcomes((current) => ({
        ...current,
        [row.sellerId]: {
          tone: 'success',
          text: `نرخ اختصاصی برداشته شد؛ نرخ پیش‌فرض سراسری (${formatCountFa(DEFAULT_SELLER_COMMISSION_PERCENT)}٪) اعمال می‌شود.`,
        },
      }));
      router.refresh();
    } catch {
      setOutcomes((current) => ({
        ...current,
        [row.sellerId]: {
          tone: 'danger',
          text: 'برداشتن نرخ اختصاصی انجام نشد؛ دوباره تلاش کنید.',
        },
      }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <details
      className="rounded-cp border border-edge bg-surface p-cp-md shadow-elevation-2 sm:p-cp-lg"
      data-seller-commission-section
    >
      <summary className="min-h-12 cursor-pointer">
        <span className="flex flex-wrap items-start justify-between gap-cp-sm">
          <span className="block min-w-0">
            <span className="block text-panel-section font-bold leading-snug text-ink">
              نرخ کمیسیون فروشندگان
            </span>
            <span className="mt-1 block max-w-2xl text-cp-caption leading-relaxed text-ink-muted">
              {`نرخ پیش‌فرض سراسری ${formatCountFa(DEFAULT_SELLER_COMMISSION_PERCENT)}٪ است و برای فروشندگانی که نرخ اختصاصی ندارند اعمال می‌شود. تغییر نرخ فقط روی تسویه‌های ساخته‌شده پس از تغییر اثر دارد؛ تسویه‌های قبلی دست‌نخورده می‌مانند.`}
            </span>
          </span>
          <Badge tone="neutral">
            <Percent aria-hidden="true" size={13} strokeWidth={1.6} />
            {formatCountFa(rows.length)} فروشنده
          </Badge>
        </span>
      </summary>
      <div className="mt-cp-md border-t border-edge pt-cp-md">
        {rows.length === 0 ? (
          <EmptyState
            icon={<Percent aria-hidden="true" size={20} strokeWidth={1.6} />}
            title="هنوز فروشنده‌ای ثبت نشده است"
            description="پس از ثبت فروشنده، نرخ مؤثر کمیسیون و امکان تعیین نرخ اختصاصی اینجا نمایش داده می‌شود."
          />
        ) : (
          <ul className="flex flex-col gap-3" data-seller-commission-list>
            {rows.map((row) => {
              const effective = resolveEffectiveCommissionPercent(row.commissionPercent);
              const isOverride = row.commissionPercent !== null;
              const busy = busyId === row.sellerId;
              const outcome = outcomes[row.sellerId];
              const inputId = `seller-commission-${row.sellerId}`;
              return (
                <li
                  key={row.sellerId}
                  className="rounded-cp border border-edge bg-surface-muted/40 p-3 sm:p-4"
                  data-seller-commission-row={row.sellerId}
                  data-seller-commission-override={isOverride ? 'true' : 'false'}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="min-w-0 break-words text-cp-label font-semibold text-ink">
                      {row.shopName}
                    </h3>
                    <Badge tone={isOverride ? 'primary' : 'neutral'}>
                      {isOverride
                        ? 'نرخ اختصاصی فروشنده'
                        : `پیش‌فرض سراسری (${formatCountFa(DEFAULT_SELLER_COMMISSION_PERCENT)}٪)`}
                    </Badge>
                  </div>
                  <p
                    className="mt-2 text-cp-label font-semibold text-ink"
                    data-seller-commission-effective={effective}
                  >
                    نرخ مؤثر:{' '}
                    <span className="tabular-nums">{formatCountFa(effective)}٪</span>
                  </p>

                  <form
                    className="mt-3 flex flex-col gap-3"
                    noValidate
                    onSubmit={(event) => void save(event, row)}
                    aria-label={`نرخ کمیسیون ${row.shopName}`}
                  >
                    <Field
                      label="نرخ اختصاصی (درصد)"
                      htmlFor={inputId}
                      required
                      hint="عدد صحیح ۰ تا ۱۰۰؛ برای بازگشت به پیش‌فرض سراسری از دکمهٔ روبه‌رو استفاده کنید."
                    >
                      <input
                        id={inputId}
                        name="commissionPercent"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        step={1}
                        className={cn(inputClass, 'min-h-12')}
                        value={inputValue(row)}
                        disabled={busyId !== null}
                        placeholder={`پیش‌فرض ${formatCountFa(DEFAULT_SELLER_COMMISSION_PERCENT)}`}
                        onChange={(event) =>
                          setRates((current) => ({
                            ...current,
                            [row.sellerId]: event.target.value,
                          }))
                        }
                        data-seller-commission-input={row.sellerId}
                      />
                    </Field>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="submit"
                        className={cn(buttonClass.primary, 'min-h-12 flex-1')}
                        disabled={busyId !== null}
                        data-seller-commission-save={row.sellerId}
                      >
                        {busy ? 'در حال ثبت…' : 'ثبت نرخ اختصاصی'}
                      </button>
                      {isOverride ? (
                        <button
                          type="button"
                          className={cn(buttonClass.secondary, 'min-h-12 flex-1')}
                          disabled={busyId !== null}
                          onClick={() => void clear(row)}
                          data-seller-commission-clear={row.sellerId}
                        >
                          بازگشت به پیش‌فرض ({formatCountFa(DEFAULT_SELLER_COMMISSION_PERCENT)}٪)
                        </button>
                      ) : null}
                    </div>
                  </form>

                  {outcome === undefined ? null : (
                    <span
                      role="status"
                      className={cn(
                        'mt-2 block text-cp-caption font-medium',
                        outcome.tone === 'success' ? 'text-success-ink' : 'text-danger-ink',
                      )}
                      data-seller-commission-outcome={row.sellerId}
                    >
                      {outcome.text}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </details>
  );
}
