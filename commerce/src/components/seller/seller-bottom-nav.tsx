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
 * sub-pages too). Phase 3 made «سفارش‌ها» a real section (`/seller/orders`,
 * active for its sub-pages too). Phase 5 Step 3 makes «مالی» a real section
 * (`/seller/finance`, active for its sub-pages too), so every slot is now a
 * link. «بیشتر» opens `/seller/settings`, and the shop-profile editor
 * (`/seller/onboarding`) is reached from the dashboard card and from settings.
 *
 * Rendered on every seller page EXCEPT the login screen: the layout is shared
 * with `/seller/login`, so this component returns `null` there. The panel
 * uses no admin link, name or branding.
 */

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  active: (pathname: string) => boolean;
};

const ITEMS: NavItem[] = [
  {
    href: '/seller',
    label: 'داشبورد',
    icon: LayoutDashboard,
    active: (pathname) => pathname === '/seller',
  },
  {
    href: '/seller/products',
    label: 'محصولات',
    icon: Package,
    active: (pathname) =>
      pathname === '/seller/products' || pathname.startsWith('/seller/products/'),
  },
  {
    href: '/seller/orders',
    label: 'سفارش‌ها',
    icon: ClipboardList,
    active: (pathname) =>
      pathname === '/seller/orders' || pathname.startsWith('/seller/orders/'),
  },
  {
    href: '/seller/finance',
    label: 'مالی',
    icon: Wallet,
    active: (pathname) =>
      pathname === '/seller/finance' || pathname.startsWith('/seller/finance/'),
  },
  {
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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-edge bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid w-full max-w-md grid-cols-5">
        {ITEMS.map((item) => {
          const Icon = item.icon;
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

/**
 * F-10 — the same five destinations as a horizontal desktop navigation. The
 * phone bottom bar is hidden from `lg` up, so the header keeps every seller
 * route reachable at desktop widths.
 */
export function SellerDesktopNav() {
  const pathname = usePathname();
  if (pathname === '/seller/login') {
    return null;
  }

  return (
    <nav aria-label="ناوبری پنل فروشنده" className="hidden items-center gap-1 lg:flex">
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.active(pathname);
        return (
          <Link
            key={item.label}
            href={item.href as Route}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-12 items-center gap-2 rounded-cp-sm px-3 text-cp-label transition-colors duration-150',
              active
                ? 'bg-primary-soft font-semibold text-primary-ink'
                : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
            )}
          >
            <Icon aria-hidden="true" size={18} strokeWidth={1.6} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
