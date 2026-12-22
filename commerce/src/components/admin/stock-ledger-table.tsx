import Link from 'next/link';

import {
  Badge,
  Card,
  CardHeader,
  Code,
  Table,
  Td,
  Th,
} from '@/components/ui/primitives';
import { formatCountFa, formatDateTimeFa } from '@/lib/format';
import { orderReference } from '@/lib/notification-rules';
import {
  STOCK_MOVEMENT_KIND_LABELS,
  STOCK_MOVEMENT_KIND_TONES,
  stockMovementReasonLabel,
  stockMovementSourceLabel,
} from '@/lib/stock-ledger';
import { cn } from '@/lib/utils';
import type { StockMovementLedgerRow } from '@/server/repository';

/**
 * D-198 Milestone 2 — the read-only stock history / restock ledger.
 *
 * Used on the admin inventory page (latest movements across the shop) and on an
 * order's detail/slip page (that order's movements only). Nothing here writes:
 * every movement is created inside the repository transaction that changed the
 * stock row. The table is server-rendered and scrolls inside its card at narrow
 * widths, like the other admin ledgers.
 */

function signedDelta(delta: number): string {
  if (delta === 0) {
    return formatCountFa(0);
  }
  return `${delta > 0 ? '+' : '−'}${formatCountFa(Math.abs(delta))}`;
}

export function StockLedgerTable({
  rows,
  title,
  description,
  emptyMessage,
  caption,
  showOrderLink = false,
}: {
  rows: readonly StockMovementLedgerRow[];
  title: string;
  description: string;
  emptyMessage: string;
  caption: string;
  showOrderLink?: boolean;
}) {
  return (
    <Card className="mb-4">
      <CardHeader
        title={title}
        description={description}
        action={
          <span data-stock-ledger-count={rows.length}>
            <Badge tone="neutral">{formatCountFa(rows.length)} حرکت</Badge>
          </span>
        }
      />
      {rows.length === 0 ? (
        <p
          className="rounded-cp border border-dashed border-edge-strong bg-surface-muted p-3 text-cp-label text-ink-muted"
          data-stock-ledger-empty
        >
          {emptyMessage}
        </p>
      ) : (
        <Table
          caption={caption}
          head={
            <tr>
              <Th>زمان</Th>
              <Th>کالا</Th>
              <Th>نوع حرکت</Th>
              <Th>تغییر</Th>
              <Th>موجودی نتیجه</Th>
              <Th>منبع</Th>
              <Th>دلیل</Th>
              {showOrderLink ? <Th>سفارش</Th> : null}
            </tr>
          }
        >
          {rows.map((row) => (
            <tr
              key={row.id}
              data-stock-movement-row={row.id}
              data-stock-movement-kind={row.movementKind}
              data-stock-movement-variant={row.variantId}
              data-stock-movement-order={row.orderId ?? ''}
            >
              <Td className="whitespace-nowrap text-cp-caption text-ink-muted">
                {formatDateTimeFa(row.createdAt)}
              </Td>
              <Td className="min-w-40">
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium text-ink">{row.productTitle}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-cp-caption text-ink-muted">
                    <Code>{row.sku}</Code>
                    <span>
                      {row.size} / {row.colorName}
                    </span>
                  </span>
                </span>
              </Td>
              <Td>
                <span className="flex flex-col items-start gap-1">
                  <Badge tone={STOCK_MOVEMENT_KIND_TONES[row.movementKind]}>
                    {STOCK_MOVEMENT_KIND_LABELS[row.movementKind]}
                  </Badge>
                  <Code>{row.movementKind}</Code>
                </span>
              </Td>
              <Td className="whitespace-nowrap">
                <span
                  className={cn(
                    'cp-code font-semibold tabular-nums',
                    row.quantityDelta > 0 ? 'text-success' : 'text-danger',
                  )}
                  data-stock-movement-delta={row.quantityDelta}
                >
                  {signedDelta(row.quantityDelta)}
                </span>
              </Td>
              <Td className="whitespace-nowrap">
                <span className="cp-code tabular-nums text-ink">
                  {formatCountFa(row.resultingStock)}
                </span>
              </Td>
              <Td>
                <span className="flex flex-col gap-0.5">
                  <span className="text-ink">{stockMovementSourceLabel(row.source)}</span>
                  <Code>{row.source}</Code>
                </span>
              </Td>
              <Td>
                <span className="flex flex-col gap-0.5">
                  <span className="text-ink">{stockMovementReasonLabel(row.reason)}</span>
                  <Code>{row.reason}</Code>
                </span>
              </Td>
              {showOrderLink ? (
                <Td className="whitespace-nowrap">
                  {row.orderId === null ? (
                    <span className="text-cp-caption text-ink-muted">—</span>
                  ) : (
                    <Link
                      className="cp-code text-primary underline underline-offset-4"
                      href={`/admin/orders/${row.orderId}/slip`}
                    >
                      {orderReference(row.orderId)}
                    </Link>
                  )}
                </Td>
              ) : null}
            </tr>
          ))}
        </Table>
      )}
    </Card>
  );
}
