# Seller Panel Implementation Plan (Web App / PWA)

## Architecture Decision: Inside the Existing Project, Not a New Project

| Item | Decision |
|---|---|
| Repository | Same existing project — one codebase, one database, one deployment |
| Panel separation | **Completely separate at product level:** path, login, layout, session, and access guard for sellers share nothing with the admin panel (only backend/DB is shared) |
| Technology | Same Next.js stack + current database (`commerce_smoke`) |
| Panel type | **Mobile First** web app + PWA installable on the phone home screen; desktop-compatible, but designed for mobile first |
| Admin (`/admin`) | Owned by the owner — final control over publishing, prices, products, settlement. Sellers never enter this area |
| Seller (`/seller`) | Separate login page, completely separate environment, limited to own data only — no access to other sellers and no path into `/admin` |
| Public storefront | One single storefront (owner's brand); sellers supply products into it |

Reason: one backend, one database, one deployment. A separate project only adds synchronization cost and double the bugs. **But user experience and security of the two panels are completely separate:** the seller never sees any admin icon/link/page, an admin session does not grant access to the seller panel, and vice versa.

## 1-B) Complete Separation of Seller Panel from Admin Panel (Implementation Requirement)

| Item | Admin Panel (`/admin`) | Seller Panel (`/seller`) |
|---|---|---|
| Login | Current admin login page | **Separate login page** `/seller/login` (mobile number + SMS code) |
| Layout | Current desktop sidebar | Separate layout, mobile-oriented, bottom navigation, no sidebar |
| Access guard | `SUPER_ADMIN` role only | Active `SELLER` role only; admin session does not enter seller panel except explicit tests |
| Session/cookie | Current admin cookie | Separate seller cookie/token (different name), separate expiry |
| Menus and links | No seller links | No admin links, names, or branding of any kind |
| Code files | Current admin route group | Separate route group (e.g. `(seller)`) + separate components; admin components must not be reused except neutral UI components |

**Mobile First Rules (mandatory on every seller page):**
1. Design first for mobile width (~360px); desktop is only an enlarged version of the same layout, not a separate design.
2. Touch buttons minimum 48px high, sufficient spacing between links, never hover-only actions.
3. Single-column forms, label above field, primary button at bottom of form and full-width on mobile.
4. Photo upload directly from phone camera/gallery (`input[type=file][accept=image]`) with preview and client-side compression before upload.
5. Readable fonts and numbers on mobile; tables become card lists — no horizontal-scrolling tables.
6. The same 5-item bottom navigation on all seller pages; floating "+ New Product" button on mobile.
7. Final test of every page on a real phone (Android + iPhone) is mandatory.

---

## 1) Role Model

| Role | Access |
|---|---|
| `SUPER_ADMIN` (owner) | Everything: approve sellers, approve products, social publishing, commission, settlement, suspend sellers |
| `SELLER` | Own products/orders/finance only |
| (Later) `SUPPORT` | View orders and customers only; no price changes, no publishing |

Golden rule: **A seller never publishes directly.** Every product path: `Draft → Pending Approval → Published (with admin approval)`. Social publishing works the same way: the seller submits a request, the owner approves it in `/admin/social` (the existing D-197/D-203 path).

---

## 2) Database Changes (Phase 0 — Before Any Page)

```
sellers            id, user_id (FK users), shop_name, slug, phone, status
                   (pending/active/suspended), commission_percent, created_at
products           + seller_id (FK sellers)        ← new column, nullable at first
order_items        + seller_id (FK sellers)        ← to separate each seller's orders
orders             No structural change (an order may contain multiple sellers)
seller_payouts     id, seller_id, amount, status (requested/approved/paid), created_at
product_approvals  id, product_id, action (create/edit_price/edit_stock),
                   status (pending/approved/rejected), reviewed_by, created_at
```

- Current admin users remain untouched; a new `SELLER` role is added to the roles table.
- Current products: `seller_id = NULL` means "store's own product" (owner's). This means no painful migration is needed.
- Default commission per seller is configurable from the admin panel.

---

## 3) Seller Panel Pages (`/seller/*`) — Mobile-Oriented, Bottom Navigation

### Authentication and Onboarding
| Path | Purpose |
|---|---|
| `/seller/login` | Login with mobile number + SMS code (OTP). Phase 1 may start with password; OTP in Phase 2 |
| `/seller/onboarding` | Complete shop profile: shop name, address, description, image |
| `/seller` (Dashboard) | Today's sales, new orders, out-of-stock — three big numbers, at a glance |

### Products
| Path | Purpose |
|---|---|
| `/seller/products` | List of my products + status (Draft / Pending Approval / Active / Rejected) |
| `/seller/products/new` | Create product: photo (upload from phone), price, stock, description |
| `/seller/products/[id]` | Edit own product; price/stock change → sent for admin approval |

### Orders
| Path | Purpose |
|---|---|
| `/seller/orders` | Orders containing my items |
| `/seller/orders/[id]` | Details: my items only, status (New / Preparing / Shipped); seller changes only own items' status |

### Social Publishing and Finance
| Path | Purpose |
|---|---|
| `/seller/social` | Request a Telegram post for my product → goes to owner's `/admin/social` approval queue |
| `/seller/finance` | Sales, my share, store commission, payable balance + "Request Payout" button |
| `/seller/notifications` | New order, product approved/rejected, payout paid |
| `/seller/settings` | Shop information, change password / logout |

### Mobile Navigation (bottom of screen, 5 items)
`Dashboard | Products | Orders | Finance | More` — like real seller apps (Digikala Seller, etc.)

---

## 4) New Admin Panel Pages (Added to Existing `/admin`)

| Path | Purpose |
|---|---|
| `/admin/sellers` | Seller list: approve/suspend, commission percent, view sales |
| `/admin/approvals` | Approval queue for seller products and price/stock changes |
| `/admin/payouts` | Payout requests: approve and record payment |
| `/admin/social` (existing) | Seller publishing requests are also approved here — no separate page |

---

## 5) PWA — Installable on Phone Like an App

- `manifest.webmanifest`: name, icon, brand color, fullscreen display
- Minimal Service Worker: cache seller panel pages for fast opening
- "Install App" button on seller dashboard (Add to Home Screen guidance)
- Notifications: Phase 1 = SMS for new orders; Phase 2 = Web Push

Rule: **Do not build a native app** until you have at least 10 active sellers with recurring sales.

---

## 6) Phased Roadmap (Each Phase Independent and Releasable)

### Phase 0 — Role Infrastructure (2–3 days)
- `sellers` table + `seller_id` columns + `SELLER` role
- Seller login (mobile/password) + penetration test: Seller A must not see Seller B's products
- ✅ Output: a test seller can log in and see only own data

### Phase 1 — Dashboard + Profile (3–4 days)
- Readable `/seller` dashboard + `/seller/onboarding` + `/seller/settings`
- ✅ Output: seller logs in, completes shop profile, sees today's sales

### Phase 2 — Products with Admin Approval (1 week)
- Seller product CRUD + photo upload from phone
- `/admin/approvals` queue + rule: Draft → owner approval → published
- ✅ Output: seller adds a product, owner approves it, it appears in the public storefront

### Phase 3 — Seller Orders (3–4 days)
- Order list and details (own items only) + shipping status change
- SMS notification to seller for new orders
- ✅ Output: seller sees own order and prepares it for shipping
- **Scope amendment — D-205 Phase 3 (2026-12-23, documentation only;
  implementation NOT started; `DECISIONS.md` D-205 Phase 3 amendment):**
  the seller-facing status is per order **item** (`NEW → PREPARING →
  SHIPPED`, one-way, adjacent step only — it never changes the shared order
  status, its history or tracking); a seller views/updates only own items;
  seller tracking-code editing is **deferred** (OD-P3-2 — the shared
  `orders.tracking_code` must not be overwritten by one seller in a
  multi-seller order); the seller new-order SMS stays **MOCK-only**, with
  its trigger (the order's PAID move in the payment callback), recipient
  (`sellers.phone`, resolved at dispatch) and seller-scoped key
  `(order_id, seller_id, kind, channel)` defined (its kind id and Persian
  body are OD-P3-3); OTP is deferred from Phase 2 and is **out of Phase 3**
  (OD-P3-4); the per-item Persian labels are OD-P3-1. Parts with an open
  owner decision stay blocked until the owner decides.
- **Implemented (unblocked scope) — 2026-12-23:** migration 0024
  (`order_item_seller_status` enum + `order_items.seller_status` NOT NULL
  DEFAULT `'NEW'`); `/seller/orders` and `/seller/orders/[id]` (own items
  only, ownership in SQL); per-item status updates `NEW → PREPARING →
  SHIPPED` (one-way, adjacent step only; never the shared order status, its
  history, tracking or stock); bottom-nav «سفارش‌ها» is a real link. Still
  blocked: seller tracking-code editing (OD-P3-2), seller new-order SMS
  (OD-P3-3, MOCK-only), Persian state labels (OD-P3-1 — the pages show the
  approved canonical code), OTP (OD-P3-4, out of Phase 3). Details:
  `DECISIONS.md` D-205 Phase 3 implementation amendment.

### Phase 4 — Social Publishing from Seller Panel (3 days)
- `/seller/social`: post request → owner's approval queue in `/admin/social` (existing system)
- ✅ Output: seller submits request; the owner approves/rejects it in `/admin/social`; the approved draft continues through the existing publisher flow (Phase 4 itself does not publish, schedule or dispatch; buy buttons unchanged)
- **Implemented (Phase 4) — 2026-12-24 (Telegram-only request + approval
  hand-off scope):** migration `0025_seller_social_requests.sql` (the closed
  `seller_social_request_status` enum, the review-item table
  `seller_social_requests` with Telegram channel check, review/reason
  consistency checks and the one-PENDING partial unique index, additive);
  `/seller/social` shows only the seller's own PUBLISHED products with
  images as eligible, lets the seller submit one Telegram request per
  product, blocks duplicates while a request is PENDING or an APPROVED one
  is PREPARING/READY/SCHEDULED (OD-P4-3), shows derived read-only states
  with the OD-P4-1 labels (mock completion «ثبت آزمایشی», never «منتشر شد»)
  and the stored rejection reason under «دلیل رد شدن»; no seller withdrawal
  or cancellation (OD-P4-4); dashboard and eligible product-detail entry
  points to `/seller/social` (OD-P4-5; the five bottom-nav slots are
  unchanged). `/admin/social` shows a distinct top section of PENDING seller
  requests (seller/shop, product title + slug, «تلگرام», submission time,
  current product status, safe preview, existing-draft indication) with
  approve/reject and a 1–1000 character rejection reason. Approval
  (OD-P4-2) re-checks seller ACTIVE/ownership/PUBLISHED/image and creates or
  reuses ONLY the TELEGRAM `social_drafts` row, marks the request APPROVED
  and creates NO `social_publish_jobs` row — no staging, ledger approval,
  scheduling, dispatch or provider call; rejection stores reviewer,
  reviewed_at and reason, leaves drafts untouched and creates no job;
  repeated/conflicting decisions keep the first outcome/reason. The existing
  `/admin/social` edit → stage → approve → schedule flow remains the sole
  publisher path, and Phase 4 itself does not publish, schedule, dispatch,
  deploy or enable live flags (both remain `false`); there is no Instagram
  seller path. Verified: focused Phase 4 146/146, full `npm test` 1418/1418,
  live isolated PostgreSQL Phase 4 7/7, E2E isolated-fixture submit/reject/
  approve and 360px checks; details: `DECISIONS.md` D-205 Phase 4 amendment.

### Phase 5 — Finance and Settlement (1 week)
- `/seller/finance` + `/admin/payouts` + automatic commission calculation
- ✅ Output: seller sees net share and requests payout; owner approves it

### Phase 6 — PWA and Notifications (3–4 days)
- Make panel installable + Web Push + mobile optimization
- ✅ Output: seller installs the panel on phone like a real app

### Phase 7 — Prepare Monthly Subscription (After 10 Active Sellers)
- Plans (Basic / Pro / Pro + AI), feature limits per plan
- Subscription payment via payment gateway
- ✅ Output: panel converted into a SaaS product

**Parallel prerequisite (already known):** real public domain + real `PUBLIC_SITE_URL` and `TELEGRAM_ADMIN_USERNAME`, so Telegram buttons become real. Do this whenever deploying; unrelated to panel phases.

---

## 7) Security and Control Rules (From Day One, Non-Negotiable)

1. Every seller query is filtered by `seller_id = me` — automated test for data leakage between sellers.
2. A seller cannot: edit another seller's product, publish a final price directly, send a post directly, or see another seller's orders.
3. All sensitive seller actions (price change, deleting an active product) are recorded in `product_approvals` and require owner approval.
4. Suspending a seller (`suspended`) = products removed from public storefront and login blocked.
5. Telegram/Instagram publishing only through the existing `/admin/social` path — sellers have no separate path.

---

## 8) Test Checklist for Every Phase

- [ ] Seller A does not see Seller B's products/orders (automated test)
- [ ] Product does not appear in public storefront without admin approval
- [ ] Seller price change is not applied without approval
- [ ] Seller publishing request appears in `/admin/social` queue
- [ ] Commission and payout balance calculation is correct
- [ ] Login and photo upload work on a real phone (Android + iPhone)
- [ ] `typecheck`, `lint`, and existing project tests remain green
