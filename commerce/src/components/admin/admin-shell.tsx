'use client';

import {
  Bot,
  Boxes,
  ClipboardList,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Percent,
  PlusSquare,
  Tags,
  X,
} from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { isActive } from '@/components/admin/admin-nav';
import { cn } from '@/lib/utils';

/**
 * D-198 Milestone 3 (panel redesign) — the merchant panel's shell.
 *
 * Replaces the single sideways-scrolling nav strip with a real two-axis shell:
 * a persistent sidebar from `lg` up and a drawer below it. The skill's phone rule
 * is explicit — a grid/menu button, not a scrolled tab row — and the previous
 * strip hid the current section entirely for four of the eight destinations
 * (audit F-01), so the drawer also fixes a measured defect.
 *
 * What must not change, and does not: the routes and their labels, `aria-current`
 * semantics (`isActive`, already unit tested), the sign-out form posting to the
 * server action, the connection badge, and `#main-content` as the skip target.
 *
 * The drawer closes on Escape, on an outside tap, and on navigation — a phone
 * user who taps a link must never land on the new page with a panel still open
 * over it. Focus moves into the drawer when it opens and returns to the toggle
 * when it closes.
 */

export interface ShellNavItem {
  href: Route;
  label: string;
  icon: 'dashboard' | 'add' | 'categories' | 'inventory' | 'orders' | 'jobs' | 'promotions' | 'assistant';
}

/**
 * One list, two containers. `analytics` is the dashboard itself; the rest are
 * grouped the way a merchant works: catalog, then selling, then publishing.
 */
export const SHELL_SECTIONS: ReadonlyArray<{ title: string | null; items: readonly ShellNavItem[] }> = [
  {
    title: null,
    items: [{ href: '/admin', label: 'نمای کلی', icon: 'dashboard' }],
  },
  {
    title: 'کاتالوگ',
    items: [
      { href: '/admin/products/new', label: 'افزودن محصول', icon: 'add' },
      { href: '/admin/categories', label: 'دسته‌بندی‌ها', icon: 'categories' },
      { href: '/admin/inventory', label: 'موجودی و قیمت', icon: 'inventory' },
    ],
  },
  {
    title: 'فروش و انتشار',
    items: [
      { href: '/admin/orders', label: 'سفارش‌ها', icon: 'orders' },
      { href: '/admin/promotions', label: 'تخفیف‌ها', icon: 'promotions' },
      { href: '/admin/jobs', label: 'گزارش کارها', icon: 'jobs' },
      { href: '/admin/assistant', label: 'دستیار هوش مصنوعی', icon: 'assistant' },
    ],
  },
];

const ICONS = {
  dashboard: LayoutDashboard,
  add: PlusSquare,
  categories: Tags,
  inventory: Boxes,
  orders: ClipboardList,
  jobs: ListChecks,
  promotions: Percent,
  assistant: Bot,
} as const;

/** The quick actions in the top bar: the three a merchant reaches for daily. */
const QUICK_ACTIONS = [
  { href: '/admin/orders', label: 'سفارش‌ها', icon: ClipboardList },
  { href: '/admin/inventory', label: 'موجودی', icon: Boxes },
  { href: '/admin/products/new', label: 'محصول تازه', icon: PlusSquare },
] as const;

function NavLink({
  item,
  pathname,
  onNavigate,
}: {
  item: ShellNavItem;
  pathname: string;
  onNavigate?: () => void;
}) {
  const Icon = ICONS[item.icon];
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      onClick={onNavigate}
      className={cn(
        // Selection is a soft tinted fill with a faint ring, not a heavy marker
        // (the skill's selected-state rule); the icon carries the entity hue.
        'group flex min-h-11 items-center gap-2.5 rounded-cp px-3 text-cp-label transition-colors duration-150',
        active
          ? 'bg-primary/10 font-semibold text-ink ring-1 ring-inset ring-primary/20'
          : 'text-ink-muted hover:bg-canvas hover:text-ink',
      )}
      data-nav-item={item.href}
    >
      <Icon
        aria-hidden="true"
        size={17}
        strokeWidth={1.6}
        className={active ? 'text-primary' : 'text-ink-muted group-hover:text-ink'}
      />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

function NavTree({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="بخش‌های پنل" className="flex flex-col gap-4">
      {SHELL_SECTIONS.map((section, index) => (
        <div key={section.title ?? `section-${index}`} className="flex flex-col gap-1">
          {section.title === null ? null : (
            <p className="px-3 pb-1 text-cp-caption font-medium text-ink-muted">{section.title}</p>
          )}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => (
              <li key={item.href}>
                <NavLink item={item} pathname={pathname} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AdminShell({
  children,
  connected,
  username,
  logout,
}: {
  children: ReactNode;
  connected: boolean;
  /** `null` on the login screen: no session, so no panel chrome. */
  username: string | null;
  /** The server action, passed from the layout so this file stays presentational. */
  logout: () => Promise<void>;
}) {
  const pathname = usePathname();
  const drawerId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  /**
   * The drawer remembers WHICH route it was opened on rather than a boolean, so
   * a navigation closes it by derivation instead of by an effect that writes
   * state after paint (the lint rule this panel already follows). Tapping a link
   * therefore can never leave the panel covering the page it navigated to.
   */
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const drawerOpen = openedOn === pathname;
  const closeDrawer = () => setOpenedOn(null);

  useEffect(() => {
    if (!drawerOpen) {
      return undefined;
    }
    drawerRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenedOn(null);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const signedIn = username !== null;

  return (
    <div className="flex min-h-dvh flex-col bg-canvas" dir="rtl">
      <header className="cp-no-print sticky top-0 z-30 border-b border-edge bg-surface/95 backdrop-blur-sm">
        <div className="flex h-14 items-center gap-2 px-3 sm:px-5">
          {signedIn ? (
            <button
              ref={toggleRef}
              type="button"
              className="cp-target inline-flex items-center justify-center rounded-cp border border-edge text-ink transition-colors duration-150 hover:bg-canvas lg:hidden"
              aria-expanded={drawerOpen}
              aria-controls={drawerId}
              onClick={() => setOpenedOn(drawerOpen ? null : pathname)}
              data-drawer-toggle
            >
              <Menu aria-hidden="true" size={18} />
              <span className="sr-only">منوی پنل</span>
            </button>
          ) : null}

          <Link href={signedIn ? '/admin' : '/admin/login'} className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-cp bg-ink text-cp-caption font-bold text-surface"
            >
              پ
            </span>
            <span className="text-cp-label font-semibold text-ink">پنل مدیریت فروشگاه</span>
          </Link>

          <span className="mx-auto" />

          {signedIn ? (
            <div className="hidden items-center gap-1 md:flex" aria-label="دسترسی سریع">
              {QUICK_ACTIONS.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.href}
                    href={action.href}
                    className="cp-target inline-flex items-center gap-1.5 rounded-cp px-2.5 text-cp-caption text-ink-muted transition-colors duration-150 hover:bg-canvas hover:text-ink"
                  >
                    <Icon aria-hidden="true" size={15} strokeWidth={1.6} />
                    {action.label}
                  </Link>
                );
              })}
            </div>
          ) : null}

          <span
            className={cn(
              'hidden items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-cp-caption font-medium leading-none sm:inline-flex',
              connected
                ? 'border-success/40 bg-success/10 text-success'
                : 'border-warning/40 bg-warning/10 text-warning',
            )}
            data-connection-badge
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
            {connected ? 'پایگاهِ داده متصل' : 'پایگاهِ داده تنظیم‌نشده'}
          </span>

          {signedIn ? (
            <div className="flex items-center gap-2 border-s border-edge ps-2">
              <span
                className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-cp-caption font-semibold text-primary"
                aria-hidden="true"
              >
                {username.slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden text-cp-caption text-ink-muted sm:inline">
                کاربر: <span className="cp-code text-ink">{username}</span>
              </span>
              <form action={logout}>
                <button
                  type="submit"
                  className="cp-target inline-flex items-center gap-1 rounded-cp border border-edge px-2.5 text-cp-caption font-medium text-ink-muted transition-colors duration-150 hover:border-danger/40 hover:bg-danger/10 hover:text-danger"
                >
                  <LogOut aria-hidden="true" size={15} strokeWidth={1.6} />
                  <span>خروج</span>
                </button>
              </form>
            </div>
          ) : null}
        </div>
      </header>

      <div className="flex flex-1">
        {signedIn ? (
          <aside className="cp-no-print hidden w-64 shrink-0 border-e border-edge bg-surface lg:block">
            <div className="sticky top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto p-3">
              <NavTree pathname={pathname} />
            </div>
          </aside>
        ) : null}

        {signedIn && drawerOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-ink/40"
              onClick={() => {
                closeDrawer();
                toggleRef.current?.focus();
              }}
            />
            <div
              ref={drawerRef}
              id={drawerId}
              role="dialog"
              aria-modal="true"
              aria-label="منوی پنل"
              tabIndex={-1}
              // `start-0` is the RIGHT edge in RTL, matching the sidebar and the
              // toggle that opens it; `end-0` slid the panel in from the far
              // left, a cross-screen jump away from the button (measured at 390).
              className="absolute inset-y-0 start-0 flex w-[min(20rem,calc(100dvw-3rem))] flex-col overflow-y-auto border-e border-edge bg-surface p-3 shadow-lg"
            >
              <div className="mb-2 flex items-center justify-between">
                <p className="text-cp-caption font-medium text-ink-muted">منوی پنل</p>
                <button
                  type="button"
                  className="cp-target inline-flex items-center justify-center rounded-cp border border-edge text-ink"
                  onClick={() => {
                    closeDrawer();
                    toggleRef.current?.focus();
                  }}
                >
                  <X aria-hidden="true" size={18} />
                  <span className="sr-only">بستن منو</span>
                </button>
              </div>
              <NavTree pathname={pathname} onNavigate={closeDrawer} />
            </div>
          </div>
        ) : null}

        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8"
        >
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
