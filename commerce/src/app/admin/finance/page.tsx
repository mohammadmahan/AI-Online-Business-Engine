import { Search, Wallet } from 'lucide-react';
import type { Metadata, Route } from 'next';
import Link from 'next/link';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { SettlementManager } from '@/components/admin/settlement-manager';
import {
  Badge,
  Banner,
  Card,
  CardHeader,
  PageHeader,
  buttonClass,
  inputClass,
} from '@/components/ui/primitives';
import { formatCountFa } from '@/lib/format';
import {
  SELLER_SETTLEMENT_STATUSES,
  SELLER_SETTLEMENT_STATUS_LABELS,
  type SellerSettlementStatus,
} from '@/lib/seller-settlements';
import { isUuid } from '@/lib/validation';
import { getRepository } from '@/server/db-context';
import {
  listAdminSellerSettlements,
  listSellerShopOptions,
} from '@/server/services/seller-settlements';

/**
 * D-205 Phase 5 Step 2 — `/admin/finance`: the owner's seller settlement ledger.
 *
 * ADMIN ONLY: the proxy guards `/admin/**`; the page reads every seller's
 * settlement rows with the seller's shop name and simple GET filters (status,
 * seller). Actions live in the admin-guarded server actions and are strictly
 * PENDING → APPROVED | REJECTED and APPROVED → PAID; marking PAID records only
 * status/timestamps (no money moves). Amounts are integer Toman and shown with
 * Persian digits; the data table scrolls inside its own wrapper on phones.
 */

export const metadata: Metadata = { title: 'مالی فروشندگان' };
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const VALID_STATUSES = new Set<string>(SELLER_SETTLEMENT_STATUSES);

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseStatus(params: Record<string, string | string[] | undefined>): SellerSettlementStatus | undefined {
  const raw = firstValue(params.status)?.trim().toUpperCase();
  return raw !== undefined && VALID_STATUSES.has(raw)
    ? (raw as SellerSettlementStatus)
    : undefined;
}

function parseSellerId(params: Record<string, string | string[] | undefined>): string | undefined {
  const raw = firstValue(params.sellerId)?.trim();
  return raw !== undefined && isUuid(raw) ? raw : undefined;
}

export default async function AdminFinancePage({ searchParams }: { searchParams: SearchParams }) {
  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <PageHeader
          eyebrow="فروشندگان"
          title="مالی فروشندگان"
          description="تسویهٔ فروش فروشندگان: ساخت تسویه برای یک بازه، تأیید یا رد، و ثبت پرداخت."
          icon={<Wallet aria-hidden="true" size={20} strokeWidth={1.7} />}
        />
        <ConnectionMissing what="تسویه‌های فروشندگان" />
      </>
    );
  }

  const params = await searchParams;
  const status = parseStatus(params);
  const sellerId = parseSellerId(params);
  const filtered = status !== undefined || sellerId !== undefined;

  const [settlements, shops] = await Promise.all([
    listAdminSellerSettlements(repository, { status, sellerId }),
    listSellerShopOptions(repository),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="فروشندگان"
        title="مالی فروشندگان"
        description="تسویهٔ فروش فروشندگان: ساخت تسویه برای یک بازه، تأیید یا رد، و ثبت پرداخت. مبالغ به تومان است و ثبت پرداخت فقط وضعیت و زمان را ذخیره می‌کند."
        icon={<Wallet aria-hidden="true" size={20} strokeWidth={1.7} />}
      />

      {!settlements.ok ? (
        <div className="mb-4">
          <Banner tone="danger" title="خواندن تسویه‌ها ممکن نشد">
            {settlements.message}
          </Banner>
        </div>
      ) : !shops.ok ? (
        <div className="mb-4">
          <Banner tone="danger" title="خواندن فهرست فروشندگان ممکن نشد">
            {shops.message}
          </Banner>
        </div>
      ) : (
        <>
          <Card className="mb-4">
            <CardHeader
              title="پالایش تسویه‌ها"
              description="وضعیت یا فروشنده را انتخاب کنید؛ فیلتر در نشانی صفحه می‌ماند."
              action={
                <Badge tone="neutral">
                  <Wallet aria-hidden="true" size={13} strokeWidth={1.6} />
                  {formatCountFa(settlements.rows.length)} تسویه
                </Badge>
              }
            />
            <form
              method="get"
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end"
              aria-label="پالایش تسویه‌ها"
            >
              <label className="grid gap-1.5 text-cp-label font-semibold text-ink">
                وضعیت
                <select name="status" defaultValue={status ?? ''} className={inputClass}>
                  <option value="">همهٔ وضعیت‌ها</option>
                  {SELLER_SETTLEMENT_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {SELLER_SETTLEMENT_STATUS_LABELS[value]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-cp-label font-semibold text-ink">
                فروشنده
                <select name="sellerId" defaultValue={sellerId ?? ''} className={inputClass}>
                  <option value="">همهٔ فروشندگان</option>
                  {shops.shops.map((shop) => (
                    <option key={shop.sellerId} value={shop.sellerId}>
                      {shop.shopName}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-2 max-sm:col-span-2 max-sm:[&>a]:flex-1 max-sm:[&>button]:flex-1">
                <button type="submit" className={buttonClass.primary}>
                  <Search aria-hidden="true" size={15} strokeWidth={1.6} />
                  اعمال فیلتر
                </button>
                {filtered ? (
                  <Link className={buttonClass.neutral} href={'/admin/finance' as Route}>
                    پاک کردن فیلتر
                  </Link>
                ) : null}
              </div>
            </form>
          </Card>

          <SettlementManager rows={settlements.rows} filtered={filtered} />
        </>
      )}
    </>
  );
}
