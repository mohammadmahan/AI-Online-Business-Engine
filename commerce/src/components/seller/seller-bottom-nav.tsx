'use client';

import {
  ClipboardList,
  LayoutDashboard,
  MoreHorizontal,
  Package,
  Wallet,
} from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { cn } from '@/lib/utils';

/**
 * D-205 Phase 1 — the seller panel's bottom navigation (mobile first).
 *
 * The plan's 5-item navigation, in its own order: `داشبورد | محصولات |
 * سفارش‌ها | مالی | بیشتر`. Every slot is at least 48px tall (`min-h-12 seller-target`) and
 * sits above the phone's bottom safe area (`env(safe-area-inset-bottom)`).
 *
 * Phase 2 made «محصولات» a real section (`/seller/products`, active for its
 * sub-pages too). Phase 3 makes «سفارش‌ها» a real section (`/seller/orders`,
 * active for its sub-pages too); Finance is still the honest «به‌زودی»
 * placeholder (Phase 5). «بیشتر» opens `/seller/settings`, and the shop-profile
 * editor (`/seller/onboarding`) is reached from the dashboard card and from
 * settings.
 *
 * Rendered on every seller page EXCEPT the login screen: the layout is shared
 * with `/seller/login`, so this component returns `null` there. The panel
 * uses no admin link, name or branding.
 */

type NavItem =
  | { kind: 'link'; href: string; label: string; icon: typeof LayoutDashboard; active: (pathname: string) => boolean }
  | { kind: 'upcoming'; label: string; icon: typeof LayoutDashboard };

const ITEMS: NavItem[] = [
  {
    kind: 'link',
    href: '/seller',
    label: 'داشبورد',
    icon: LayoutDashboard,
    active: (pathname) => pathname === '/seller',
  },
  {
    kind: 'link',
    href: '/seller/products',
    label: 'محصولات',
    icon: Package,
    active: (pathname) =>
      pathname === '/seller/products' || pathname.startsWith('/seller/products/'),
  },
  {
    kind: 'link',
    href: '/seller/orders',
    label: 'سفارش‌ها',
    icon: ClipboardList,
    active: (pathname) =>
      pathname === '/seller/orders' || pathname.startsWith('/seller/orders/'),
  },
  { kind: 'upcoming', label: 'مالی', icon: Wallet },
  {
    kind: 'link',
    href: '/seller/settings',
    label: 'بیشتر',
    icon: MoreHorizontal,
    active: (pathname) =>
      pathname === '/seller/settings' || pathname === '/seller/onboarding',
  },
];

export function SellerBottomNav() {
  const pathname = usePathname();
  if (pathname === '/seller/login') {
    return null;
  }

  return (
    <nav
      aria-label="ناوبری پنل فروشنده"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-edge bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid w-full max-w-md grid-cols-5">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          if (item.kind === 'upcoming') {
            return (
              <li key={item.label} className="min-w-0">
                <span
                  title="به‌زودی"
                  className="flex min-h-12 seller-target flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-cp-caption text-ink-muted/70"
                >
                  <Icon aria-hidden="true" size={20} strokeWidth={1.6} />
                  <span className="max-w-full truncate">{item.label}</span>
                  <span className="sr-only">(به‌زودی)</span>
                </span>
              </li>
            );
          }
          const active = item.active(pathname);
          return (
            <li key={item.label} className="min-w-0">
              <Link
                href={item.href as Route}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-12 seller-target flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-cp-caption transition-colors duration-150',
                  active ? 'font-semibold text-primary' : 'text-ink-muted hover:text-ink',
                )}
              >
                <Icon aria-hidden="true" size={20} strokeWidth={1.6} />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
