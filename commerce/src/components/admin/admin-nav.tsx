import type { Route } from 'next';

/**
 * D-177 Step 4 / D-198 Milestone 3 — the panel's navigation, as DATA.
 *
 * The links, their labels and their order live here so the sidebar, the phone
 * drawer and the tests all read one list; Phase 1 briefly had this table twice
 * (here and in the shell), which is exactly the drift a single source prevents.
 *
 * The component that renders it is `AdminShell` (a client component, because the
 * current path decides the active item and the drawer needs state).
 */

export type ShellNavIcon =
  | 'dashboard'
  | 'products'
  | 'add'
  | 'categories'
  | 'inventory'
  | 'orders'
  | 'jobs'
  | 'promotions'
  | 'social'
  | 'approvals'
  | 'finance'
  | 'assistant'
  | 'ai-drafts';

export interface ShellNavItem {
  href: Route;
  label: string;
  icon: ShellNavIcon;
}

export const PANEL_SECTIONS: ReadonlyArray<{ title: string | null; items: readonly ShellNavItem[] }> = [
  {
    title: null,
    items: [{ href: '/admin', label: 'نمای کلی', icon: 'dashboard' }],
  },
  {
    title: 'کاتالوگ',
    items: [
      { href: '/admin/products', label: 'محصول‌ها', icon: 'products' },
      { href: '/admin/products/new', label: 'افزودن محصول', icon: 'add' },
      { href: '/admin/categories', label: 'دسته‌بندی‌ها', icon: 'categories' },
      { href: '/admin/inventory', label: 'موجودی و قیمت', icon: 'inventory' },
    ],
  },
  {
    title: 'فروشندگان',
    items: [
      // D-205 Phase 2 — the owner's approval queue for seller product
      // submissions and price/stock/delete requests.
      { href: '/admin/approvals' as Route, label: 'صف تأیید فروشندگان', icon: 'approvals' },
      // D-205 Phase 5 Step 2 — the owner's seller settlement ledger.
      { href: '/admin/finance' as Route, label: 'مالی فروشندگان', icon: 'finance' },
    ],
  },
  {
    title: 'فروش و انتشار',
    items: [
      { href: '/admin/orders', label: 'سفارش‌ها', icon: 'orders' },
      { href: '/admin/promotions', label: 'تخفیف‌ها', icon: 'promotions' },
      // D-197 Phase 2 — the social workspace owns drafts, approval and the
      // queue; the product page keeps only the "review and send now" panel.
      { href: '/admin/social', label: 'انتشار شبکه‌های اجتماعی', icon: 'social' },
      { href: '/admin/jobs', label: 'گزارش کارها', icon: 'jobs' },
      { href: '/admin/assistant', label: 'دستیار هوش مصنوعی', icon: 'assistant' },
      { href: '/admin/ai-drafts' as Route, label: 'پیش‌نویس‌های هوش مصنوعی', icon: 'ai-drafts' },
    ],
  },
];

/**
 * Which item is current, for `aria-current="page"`.
 *
 *  - `/admin` is exact, so no sub-page claims the dashboard;
 *  - the catalog list owns every product sub-page (`[id]/edit`, `[id]/images`),
 *    because editing a product IS the catalog list's job — before the list
 *    existed these pages marked «افزودن محصول», which was the only product
 *    destination (audit E-10);
 *  - «افزودن محصول» is therefore an exact destination again: it is a form, not a
 *    section a merchant remains inside;
 *  - every other section owns its own sub-pages (`/orders/[id]/slip`).
 *
 * Exported and unit tested: this mapping is the only thing a screen reader uses
 * to say where the merchant is.
 */
export function isActive(pathname: string, href: string): boolean {
  if (pathname === href) {
    return true;
  }
  if (href === '/admin') {
    return false;
  }
  if (href === '/admin/products/new') {
    // Exact only (handled above): a product page is not the creation form.
    return false;
  }
  return pathname.startsWith(`${href}/`);
}
