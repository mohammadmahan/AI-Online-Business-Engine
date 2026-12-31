import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Printer } from 'lucide-react';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { PackingSlip } from '@/components/admin/packing-slip';
import { PrintButton } from '@/components/admin/print-button';
import { StockLedgerTable } from '@/components/admin/stock-ledger-table';
import { buttonClass } from '@/components/ui/primitives';
import { getRepository } from '@/server/db-context';
import { listOrderStockMovements } from '@/server/services/inventory';
import { getOrder } from '@/server/services/orders';

/**
 * D-172 §2.3 — printable packing slip (فاکتور استاندارد بسته‌بندی).
 *
 * A missing order is a 404, an unusual id is a 404, and an unconfigured database
 * is a stated refusal — never an empty invoice with zeroed totals, which would
 * be a document with the authority of a printed page and no data behind it.
 */

export const metadata: Metadata = { title: 'فاکتور بسته‌بندی' };
export const dynamic = 'force-dynamic';

export default async function PackingSlipPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const repository = getRepository();

  return (
    <>
      <div className="cp-no-print mb-4 rounded-cp border border-edge bg-surface p-cp-md shadow-elevation-2 sm:p-cp-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-cp-sm bg-surface-muted text-primary"
            >
              <Printer size={17} strokeWidth={1.6} />
            </span>
            <div className="min-w-0">
              <p className="text-cp-label font-semibold text-ink">چاپ فاکتور بسته‌بندی</p>
              <p className="mt-1 max-w-2xl text-cp-caption leading-relaxed text-ink-muted">
                برای چاپ، دکمهٔ «چاپ فاکتور» یا Ctrl/⌘+P را بزنید. سربرگ و دکمه‌ها در برگهٔ چاپی
                حذف می‌شوند.
              </p>
            </div>
          </div>
          <span className="flex flex-wrap gap-2">
            <Link className={buttonClass.neutral} href="/admin/orders">
              <ArrowRight aria-hidden="true" size={16} strokeWidth={1.7} />
              بازگشت به سفارش‌ها
            </Link>
            <PrintButton />
          </span>
        </div>
      </div>

      {repository === null ? (
        <ConnectionMissing what="فاکتور بسته‌بندی" />
      ) : (
        <OrderSlip id={id} repository={repository} />
      )}
    </>
  );
}

async function OrderSlip({
  id,
  repository,
}: {
  id: string;
  repository: NonNullable<ReturnType<typeof getRepository>>;
}) {
  const order = await getOrder(repository, id);
  if (order === null) {
    notFound();
  }
  const movements = await listOrderStockMovements(repository, order.id);
  return (
    <>
      <PackingSlip order={order} />
      <div className="cp-no-print mt-4">
        <StockLedgerTable
          rows={movements}
          title="گردش موجودی این سفارش"
          description="رزرو، لغو و مرجوعی موجودی این سفارش؛ این بخش فقط می‌خواند و در برگهٔ چاپی نمی‌آید."
          emptyMessage="برای این سفارش حرکتی در دفترچهٔ موجودی ثبت نشده است."
          caption="گردش موجودی سفارش"
        />
      </div>
    </>
  );
}
