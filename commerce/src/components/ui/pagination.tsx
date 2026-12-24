import Link from 'next/link';
import type { Route } from 'next';

import { formatCountFa } from '@/lib/format';
import { pageHref, type Page, type RawPageParams } from '@/lib/pagination';
import { buttonClass } from '@/components/ui/primitives';

/**
 * D-198 C6 — the pager shared by every admin table.
 *
 * It is a SERVER component built from links, not a client widget: changing a
 * page is a navigation, so the browser asks the server for one page and never
 * holds the full table. The current page is text (not a link) and carries
 * `aria-current="page"`, so a keyboard user can tell where they are.
 *
 * The query string is preserved (`pageHref` drops only `page`), which matters on
 * a filtered table: page 2 of a filter must stay inside that filter.
 */

function linkClass(disabled: boolean): string {
  return disabled
    ? `${buttonClass.neutral} pointer-events-none opacity-50`
    : buttonClass.neutral;
}

export function PaginationBar({
  page,
  basePath,
  searchParams = {},
  label = 'صفحه‌بندی',
}: {
  page: Page<unknown>;
  basePath: string;
  searchParams?: RawPageParams;
  label?: string;
}) {
  if (page.total === 0) {
    return null;
  }

  const href = (target: number) => pageHref(basePath, target, searchParams) as Route;
  const numbers: number[] = [];
  for (let target = Math.max(1, page.page - 1); target <= Math.min(page.pageCount, page.page + 1); target += 1) {
    numbers.push(target);
  }
  if (numbers[0] !== 1) {
    numbers.unshift(1);
  }
  if (numbers[numbers.length - 1] !== page.pageCount) {
    numbers.push(page.pageCount);
  }

  return (
    <nav aria-label={label} className="cp-no-print mt-4 flex flex-col gap-3 border-t border-edge pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-cp-caption text-ink-muted" data-page-range>
        {page.from === 0
          ? 'موردی در این صفحه نیست'
          : `${formatCountFa(page.from)} تا ${formatCountFa(page.to)} از ${formatCountFa(page.total)}`}
        {' · صفحهٔ '}
        {formatCountFa(page.page)} از {formatCountFa(page.pageCount)}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        {page.hasPrevious ? (
          <Link className={linkClass(false)} href={href(page.page - 1)} rel="prev" data-page-prev>
            صفحهٔ قبل
          </Link>
        ) : (
          <span aria-disabled="true" className={linkClass(true)} data-page-prev>
            صفحهٔ قبل
          </span>
        )}
        {numbers.map((target, index) => {
          const previous = numbers[index - 1];
          const gap = previous !== undefined && target - previous > 1;
          return (
            <span key={`${target}-${index}`} className="flex items-center gap-1.5">
              {gap ? <span className="px-1 text-cp-caption text-ink-muted">…</span> : null}
              {target === page.page ? (
                <span
                  aria-current="page"
                  className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-cp-sm border border-ink bg-ink px-3 text-cp-label font-semibold text-surface"
                  data-page-current
                >
                  {formatCountFa(target)}
                </span>
              ) : (
                <Link className={linkClass(false)} href={href(target)} data-page-link={target}>
                  {formatCountFa(target)}
                </Link>
              )}
            </span>
          );
        })}
        {page.hasNext ? (
          <Link className={linkClass(false)} href={href(page.page + 1)} rel="next" data-page-next>
            صفحهٔ بعد
          </Link>
        ) : (
          <span aria-disabled="true" className={linkClass(true)} data-page-next>
            صفحهٔ بعد
          </span>
        )}
      </div>
    </nav>
  );
}
