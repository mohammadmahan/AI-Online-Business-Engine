'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { cn } from '@/lib/utils';

/**
 * D-177 Step 4 — the panel's section navigation.
 *
 * A client component only to read the current path for the active underline.
 * The links, their labels and their order are the same as the layout's old
 * bordered buttons; the row now scrolls sideways on a phone instead of wrapping
 * into three rows that made the masthead 262px tall.
 */

const NAV = [
  { href: '/admin', label: 'نمای کلی' },
  { href: '/admin/products/new', label: 'افزودن محصول' },
  { href: '/admin/categories', label: 'دسته‌بندی‌ها' },
  { href: '/admin/inventory', label: 'موجودی و قیمت' },
  { href: '/admin/orders', label: 'سفارش‌ها' },
  { href: '/admin/promotions', label: 'تخفیف‌ها' },
  { href: '/admin/jobs', label: 'گزارش کارها' },
  { href: '/admin/assistant', label: 'دستیار هوش مصنوعی' },
] as const;

/**
 * `سفارش‌ها` and its sub-pages (`/orders/[id]/slip`) light up together, and the
 * product sub-pages (`/products/[id]/edit`, `/products/[id]/images`) belong to
 * the `افزودن محصول` item, the panel's only product destination. Without that
 * second rule a merchant editing a product sees no current section at all
 * (D-198 Milestone 3, E-10). Exported so the mapping is unit tested.
 */
export function isActive(pathname: string, href: string): boolean {
  if (pathname === href) {
    return true;
  }
  if (href === '/admin/products/new') {
    // Exact match is already handled above; this covers the edit and gallery
    // pages, which are the same product surface.
    return pathname.startsWith('/admin/products/');
  }
  return href !== '/admin' && pathname.startsWith(`${href}/`);
}

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="بخش‌های پنل" className="mx-auto max-w-6xl px-4 sm:px-8">
      <ul className="cp-scroll flex gap-1 overflow-x-auto">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-cp-label transition-colors duration-150',
                  active
                    ? 'border-ink font-semibold text-ink'
                    : 'border-transparent text-ink-muted hover:border-edge-strong hover:text-ink',
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
