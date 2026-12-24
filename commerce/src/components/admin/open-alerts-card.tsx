import { BellRing } from 'lucide-react';

import {
  Badge,
  Card,
  CardHeader,
  Code,
  EmptyState,
  Table,
  Td,
  Th,
} from '@/components/ui/primitives';
import { formatCountFa, formatDateTimeFa } from '@/lib/format';
import {
  OPERATIONAL_ALERT_KIND_LABELS,
  OPERATIONAL_ALERT_SEVERITY_LABELS,
  OPERATIONAL_ALERT_SEVERITY_TONES,
} from '@/lib/operational-alert';
import type { OperationalAlertRecord } from '@/server/repository';

/**
 * D-198 Milestone 2 — the dashboard's read-only open-alert section.
 *
 * The panel shows the count and the latest open rows from the same repository
 * read; there are no resolve buttons, no delivery controls and no links that
 * pretend a page exists. Resolution stays the explicit server-side path
 * (`resolveOperationalAlert`), which is why this card never writes.
 *
 * Only safe context is rendered (`failureCode` when it is a string); the row's
 * metadata is already constrained by `@/lib/operational-alert`.
 */
export function OpenAlertsCard({
  count,
  rows,
}: {
  count: number;
  rows: readonly OperationalAlertRecord[];
}) {
  return (
    <Card className="mb-4">
      <CardHeader
        title="هشدارهای عملیاتی باز"
        description="هشدارهای بازِ سه مسیر انتشار شبکه‌های اجتماعی، اطلاع‌رسانی و تأیید پرداخت؛ تازه‌ترین رخداد اول. این بخش فقط می‌خواند."
        action={
          <span data-open-alert-count={count}>
            <Badge tone={count > 0 ? 'danger' : 'neutral'}>
              {formatCountFa(count)} هشدار باز
            </Badge>
          </span>
        }
      />
      {rows.length === 0 ? (
        <div data-open-alerts-empty>
          <EmptyState
            icon={<BellRing size={20} strokeWidth={1.7} />}
            title="هیچ هشدار عملیاتی بازی ثبت نشده است"
            description="هشدارهای مسیرهای انتشار، اطلاع‌رسانی و تأیید پرداخت اینجا نمایان می‌شوند."
          />
        </div>
      ) : (
        <Table
          compact
          caption="هشدارهای عملیاتی باز"
          head={
            <tr>
              <Th>نوع</Th>
              <Th>شدت</Th>
              <Th>آخرین رخداد</Th>
              <Th>تکرار</Th>
            </tr>
          }
        >
          {rows.map((alert) => {
            const failureCode =
              typeof alert.metadata.failureCode === 'string'
                ? alert.metadata.failureCode
                : null;
            return (
              <tr
                key={alert.id}
                data-open-alert-row={alert.id}
                data-open-alert-kind={alert.kind}
                data-open-alert-severity={alert.severity}
              >
                <Td>
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium text-ink">
                      {OPERATIONAL_ALERT_KIND_LABELS[alert.kind]}
                    </span>
                    <Code>{failureCode ?? alert.kind}</Code>
                  </span>
                </Td>
                <Td>
                  <Badge tone={OPERATIONAL_ALERT_SEVERITY_TONES[alert.severity]}>
                    {OPERATIONAL_ALERT_SEVERITY_LABELS[alert.severity]}
                  </Badge>
                </Td>
                <Td className="whitespace-nowrap text-cp-caption text-ink-muted">
                  {formatDateTimeFa(alert.lastOccurredAt)}
                </Td>
                <Td>
                  <span className="cp-code tabular-nums">
                    {formatCountFa(alert.occurrences)}
                  </span>
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
      {count > rows.length ? (
        <p className="mt-2 text-cp-caption text-ink-muted" data-open-alerts-more>
          {formatCountFa(rows.length)} مورد از {formatCountFa(count)} هشدار باز
          نمایش داده شده است.
        </p>
      ) : null}
    </Card>
  );
}
