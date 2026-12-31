'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import Link from 'next/link';

import { Card, buttonClass } from '@/components/ui/primitives';

/**
 * Admin route error boundary (UI only).
 *
 * A failed server read used to fall through to the storefront's boundary or a
 * blank page. This keeps the merchant inside the panel: one calm message, the
 * digest for support, a retry that calls Next's `reset`, and a way back to the
 * dashboard. No error text is invented and nothing is written.
 */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 py-6">
      <Card className="text-center">
        <span
          aria-hidden="true"
          className="mx-auto flex size-12 items-center justify-center rounded-cp bg-danger-soft text-danger-ink"
        >
          <AlertTriangle size={22} strokeWidth={1.7} />
        </span>
        <h1 className="mt-4 text-panel-title font-bold leading-[1.4] text-ink">مشکلی در نمایش این صفحه پیش آمد</h1>
        <p className="mx-auto mt-2 max-w-md text-cp-label leading-relaxed text-ink-muted">
          داده‌ای تغییر نکرده است. دوباره تلاش کنید؛ اگر خطا ادامه داشت، به نمای کلی برگردید و
          دوباره وارد شوید.
        </p>
        {error.digest ? (
          <p className="mt-3 text-cp-caption text-ink-muted">
            کد خطا: <span className="cp-code">{error.digest}</span>
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button type="button" className={buttonClass.primary} onClick={() => reset()}>
            <RotateCcw aria-hidden="true" size={16} strokeWidth={1.7} />
            تلاش دوباره
          </button>
          <Link className={buttonClass.neutral} href="/admin">
            بازگشت به نمای کلی
          </Link>
        </div>
      </Card>
    </div>
  );
}
