'use client';

import {
  Bot,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Package,
  Percent,
  PlusSquare,
  Share2,
  Sparkles,
  Tags,
  Wallet,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { PANEL_SECTIONS, isActive, type ShellNavItem } from '@/components/admin/admin-nav';
import { buttonClass } from '@/components/ui/primitives';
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
 *
 * Redesign 2026-12-24: 64px top bar, 272px sidebar with grouped navigation and a
 * quiet footer (connection + operator), 48px rows and controls, and a drawer that
 * traps Tab while open. All routes, labels and state contracts stay identical.
 */

/** The icon per navigation entry, keyed by the data list's own vocabulary. */
const ICONS = {
  dashboard: LayoutDashboard,
  products: Package,
  add: PlusSquare,
  categories: Tags,
  inventory: Boxes,
  orders: ClipboardList,
  jobs: ListChecks,
  promotions: Percent,
  social: Share2,
  approvals: ClipboardCheck,
  finance: Wallet,
  assistant: Bot,
  'ai-drafts': Sparkles,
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
        // Selection is a soft tinted fill with a start rail, not a heavy marker
        // (the skill's selected-state rule); 48px keeps the phone drawer comfortable.
        'group relative flex min-h-12 items-center gap-3 rounded-cp-sm px-3 text-cp-label transition-colors duration-150',
        active
          ? 'bg-primary-soft font-semibold text-primary-ink'
          : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
      )}
      data-nav-item={item.href}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-7 shrink-0 items-center justify-center rounded-cp-sm transition-colors duration-150',
          active
            ? 'bg-surface text-primary-ink'
            : 'text-ink-muted group-hover:text-ink',
        )}
      >
        <Icon size={17} strokeWidth={1.7} />
      </span>
      <span className="truncate">{item.label}</span>
      {active ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-2 end-0 w-1 rounded-s-full bg-primary"
        />
      ) : null}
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
      {PANEL_SECTIONS.map((section, index) => (
        <div key={section.title ?? `section-${index}`} className="flex flex-col gap-1">
          {section.title === null ? null : (
            <p className="cp-eyebrow px-3 pb-2">{section.title}</p>
          )}
          <ul className="flex flex-col gap-1">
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

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/admin"
      className="flex min-h-12 min-w-0 items-center gap-3 rounded-cp-sm"
      aria-label="پنل مدیریت فروشگاه"
    >
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-cp-sm bg-primary text-cp-label font-bold text-on-primary shadow-elevation-1"
      >
        پ
      </span>
      <span className="min-w-0 leading-tight">
        <span
          className={cn(
            'block truncate font-bold text-ink',
            compact ? 'text-cp-label' : 'text-cp-label sm:text-[0.9375rem]',
          )}
        >
          پنل مدیریت فروشگاه
        </span>
        <span className="hidden text-cp-caption text-ink-muted sm:block">فروشگاه پوشاک</span>
      </span>
    </Link>
  );
}

function ConnectionBadge({ connected, dotOnly = false }: { connected: boolean; dotOnly?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-pill border px-3 py-1 text-cp-caption font-semibold leading-tight',
        connected
          ? 'border-success-ink/20 bg-success-soft text-success-ink'
          : 'border-warning-ink/25 bg-warning-soft text-warning-ink',
      )}
      data-connection-badge
      title={connected ? 'پایگاهِ داده متصل' : 'پایگاهِ داده تنظیم‌نشده'}
    >
      <span aria-hidden="true" className="size-1.5 rounded-pill bg-current" />
      <span className={dotOnly ? 'sr-only' : undefined}>
        {connected ? 'پایگاهِ داده متصل' : 'پایگاهِ داده تنظیم‌نشده'}
      </span>
    </span>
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

  const signedIn = username !== null;
  const currentSection = PANEL_SECTIONS.flatMap((section) => section.items).find((item) =>
    isActive(pathname, item.href),
  );

  useEffect(() => {
    if (!drawerOpen) {
      return undefined;
    }
    drawerRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenedOn(null);
        toggleRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab' || drawerRef.current === null) {
        return;
      }
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      const first = focusable.item(0);
      const last = focusable.item(focusable.length - 1);
      if (first === last) {
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

  return (
    <div className="admin-panel flex min-h-dvh bg-canvas" dir="rtl">
      {signedIn ? (
        <aside className="cp-no-print sticky top-0 hidden h-dvh w-72 shrink-0 flex-col border-e border-edge bg-surface lg:flex">
          <div className="flex h-16 shrink-0 items-center border-b border-edge px-4">
            <Brand />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
            <NavTree pathname={pathname} />
          </div>
          <div className="shrink-0 border-t border-edge p-3">
            <div className="flex items-center gap-2 rounded-cp-sm bg-surface-muted px-3 py-3">
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-cp-caption font-bold text-primary-ink"
                aria-hidden="true"
              >
                {username.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate text-cp-caption text-ink-muted">
                کاربر: <span className="cp-code text-ink">{username}</span>
              </span>
            </div>
          </div>
        </aside>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="cp-no-print sticky top-0 z-30 border-b border-edge bg-surface/95 backdrop-blur-sm">
          <div className="flex min-h-16 flex-wrap items-center gap-2 px-3 py-2 sm:px-6 lg:px-8">
            {signedIn ? (
              <button
                ref={toggleRef}
                type="button"
                className={cn(buttonClass.ghost, 'px-3 lg:hidden')}
                aria-expanded={drawerOpen}
                aria-controls={drawerId}
                onClick={() => setOpenedOn(drawerOpen ? null : pathname)}
                data-drawer-toggle
              >
                <Menu aria-hidden="true" size={20} />
                <span className="sr-only">منوی پنل</span>
              </button>
            ) : null}

            <div className={signedIn ? 'min-w-0 lg:hidden' : 'min-w-0'}>
              <Brand compact />
            </div>

            {signedIn ? (
              <p className="hidden min-w-0 items-center gap-2 text-cp-label text-ink-muted lg:flex">
                <span className="cp-eyebrow">پنل</span>
                <span aria-hidden="true" className="text-ink-muted/50">
                  /
                </span>
                <span className="truncate font-semibold text-ink">
                  {currentSection?.label ?? 'پنل مدیریت'}
                </span>
              </p>
            ) : null}

            <span className="mx-auto" />

            {signedIn ? (
              <div className="hidden flex-wrap items-center gap-1 md:flex" aria-label="دسترسی سریع">
                {QUICK_ACTIONS.map((action) => {
                  const Icon = action.icon;
                  return (
                    <Link
                      key={action.href}
                      href={action.href}
                      className="cp-target inline-flex items-center gap-2 rounded-cp-sm px-3 text-cp-label text-ink-muted transition-colors duration-150 hover:bg-surface-muted hover:text-ink"
                    >
                      <Icon aria-hidden="true" size={16} strokeWidth={1.7} />
                      {action.label}
                    </Link>
                  );
                })}
              </div>
            ) : null}

            <span className="sm:hidden">
              <ConnectionBadge connected={connected} dotOnly />
            </span>
            <span className="hidden sm:inline-flex">
              <ConnectionBadge connected={connected} />
            </span>

            {signedIn ? (
              <div className="flex items-center gap-1 border-s border-edge ps-2">
                <form action={logout}>
                  <button
                    type="submit"
                    className={cn(buttonClass.ghostDanger, 'px-3')}
                    aria-label="خروج"
                  >
                    <LogOut aria-hidden="true" size={17} strokeWidth={1.7} />
                    <span className="hidden sm:inline">خروج</span>
                  </button>
                </form>
              </div>
            ) : null}
          </div>
        </header>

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
              className="absolute inset-y-0 start-0 flex w-[min(20rem,calc(100dvw-3rem))] flex-col overflow-y-auto border-e border-edge bg-surface shadow-elevation-3"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-edge px-4">
                <Brand compact />
                <button
                  type="button"
                  className={cn(buttonClass.ghost, 'px-3')}
                  onClick={() => {
                    closeDrawer();
                    toggleRef.current?.focus();
                  }}
                >
                  <X aria-hidden="true" size={20} />
                  <span className="sr-only">بستن منو</span>
                </button>
              </div>
              <div className="flex-1 px-3 py-4">
                <NavTree pathname={pathname} onNavigate={closeDrawer} />
              </div>
              <div className="border-t border-edge p-3">
                <div className="mb-2 flex items-center justify-between gap-2 rounded-cp-sm bg-surface-muted px-3 py-3">
                  <span className="min-w-0 truncate text-cp-caption text-ink-muted">
                    کاربر: <span className="cp-code text-ink">{username}</span>
                  </span>
                  <ConnectionBadge connected={connected} dotOnly />
                </div>
                <form action={logout}>
                  <button type="submit" className={cn(buttonClass.neutral, 'w-full')}>
                    <LogOut aria-hidden="true" size={17} strokeWidth={1.7} />
                    خروج از حساب
                  </button>
                </form>
              </div>
            </div>
          </div>
        ) : null}

        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
        >
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
