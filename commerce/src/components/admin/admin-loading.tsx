import { Card, Skeleton } from '@/components/ui/primitives';

/**
 * Shared loading frame for every admin route (redesign 2026-12-24).
 *
 * Each route exports a tiny `loading.tsx` that renders this component, so a
 * cold navigation gets a shape that matches the page it is about to become
 * rather than a blank wait or a centred spinner. `role="status"` announces the
 * wait once; the skeleton blocks themselves are `aria-hidden`.
 */
export function AdminLoading({
  label = 'در حال بارگذاری…',
  variant = 'page',
}: {
  label?: string;
  variant?: 'page' | 'list' | 'form';
}) {
  return (
    <div className="grid gap-4" aria-busy="true" role="status" aria-live="polite">
      <p className="text-cp-caption text-ink-muted">{label}</p>

      <div className="border-b border-edge pb-4">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="mt-2 h-8 w-48 max-w-[70%]" />
        <Skeleton className="mt-3 h-4 w-full max-w-xl" />
      </div>

      {variant === 'form' ? (
        <Card>
          <Skeleton className="h-5 w-40" />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="grid gap-2">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-12 w-full" />
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <>
          {variant === 'list' ? (
            <div className="flex flex-wrap gap-2 rounded-cp border border-edge bg-surface p-cp-md shadow-elevation-2 sm:p-cp-lg">
              <Skeleton className="h-12 w-full max-w-xs" />
              <Skeleton className="h-12 w-36" />
              <Skeleton className="h-12 w-28" />
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: variant === 'list' ? 1 : 4 }).map((_, index) => (
              <Card key={index} className={variant === 'list' ? '' : 'p-4 sm:p-4'}>
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="mt-3 h-8 w-28" />
                <Skeleton className="mt-3 h-3 w-full" />
              </Card>
            ))}
          </div>
          {variant === 'list' ? (
            <Card>
              <Skeleton className="h-5 w-36" />
              <div className="mt-4 grid gap-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Skeleton key={index} className="h-12 w-full" />
                ))}
              </div>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
