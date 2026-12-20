import type { Metadata } from 'next';

import { AdminShell } from '@/components/admin/admin-shell';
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
 * Phase 4 added the sign-out control and made the chrome conditional: on the
 * login screen there is no session and therefore no panel to navigate, so the
 * shell renders a bare header instead of links a visitor cannot use.
 *
 * D-198 Milestone 3 (redesign): the layout is now a thin server wrapper around
 * `AdminShell`, which owns the sidebar, the top bar and the phone drawer. The
 * session read, the connection state, the sign-out action and `#main-content`
 * stay here, so every page keeps the same auth and skip-link behaviour.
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
    <AdminShell connected={connected} username={session?.username ?? null} logout={logoutAction}>
      {children}
    </AdminShell>
  );
}
