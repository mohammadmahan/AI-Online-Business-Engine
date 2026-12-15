import type { Metadata } from 'next';

import { AdminNav } from '@/components/admin/admin-nav';
import { logoutAction } from '@/server/actions/admin-auth';
import { getAdminSession } from '@/server/auth/admin-request';
import { isDatabaseConfigured } from '@/server/db-context';

/**
 * D-172 §2 — the merchant panel's chrome.
 *
 * This moved out of the root layout when Phase 3 added a customer storefront:
 * the panel's navigation and its connection badge belong to `/admin` alone, and
 * the storefront must not inherit either. The badge is rendered once for the
 * whole admin shell, so when the canonical connection is absent the panel says
 * so up front instead of failing page by page (D-171 §2.2).
 *
 * `robots: noindex` lives here too: a merchant back office must never be
 * indexed, while the storefront is a public shop.
 *
 * Phase 4 added the sign-out control and made the navigation conditional: on the
 * login screen there is no session and therefore no panel to navigate, so the
 * shell renders a bare header instead of links a visitor cannot use.
 */

export const metadata: Metadata = {
  title: {
    default: 'پنل مدیریت فروشگاه — D-172',
    template: '%s · پنل فروشگاه',
  },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const connected = isDatabaseConfigured();
  const session = await getAdminSession();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="cp-no-print border-b border-edge bg-surface">
        {/* Ink brand band: the panel's strongest surface, with the connection
            state and the operator controls set on it as light pills. */}
        <div className="bg-ink text-surface">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 sm:px-8">
            <p className="flex items-center gap-2.5 text-cp-label font-semibold text-surface">
              <span
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-cp border border-surface/25 bg-surface/10 text-cp-caption font-bold"
              >
                پ
              </span>
              پنل مدیریت فروشگاه
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={
                  connected
                    ? 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-success bg-success px-2.5 py-1 text-cp-caption font-medium leading-none text-on-success'
                    : 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-warning bg-warning px-2.5 py-1 text-cp-caption font-medium leading-none text-on-warning'
                }
              >
                <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                {connected ? 'اتصال به پایگاهِ داده: تنظیم‌شده' : 'اتصال به پایگاهِ داده: تنظیم‌نشده'}
              </span>
              {session === null ? null : (
                <>
                  <span className="text-cp-caption text-surface/75">
                    کاربر: <span className="cp-code">{session.username}</span>
                  </span>
                  <form action={logoutAction}>
                    <button
                      type="submit"
                      className="cp-target inline-flex items-center justify-center rounded-cp border border-surface/30 bg-transparent px-3.5 py-1.5 text-cp-caption font-medium text-surface transition-colors duration-150 hover:bg-surface hover:text-ink"
                    >
                      خروج
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
        {session === null ? null : <AdminNav />}
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-8">
        {children}
      </main>
    </div>
  );
}
