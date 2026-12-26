import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { ProductStatus } from '@/db/schema';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import {
  INVALID_SELLER_CREDENTIALS_MESSAGE,
  SELLER_DEV_LOGIN_DISABLED_MESSAGE,
  SELLER_DEV_LOGIN_MISSING_SELLER_MESSAGE,
  SELLER_DEV_LOGIN_NOT_ACTIVE_MESSAGE,
  SELLER_PENDING_MESSAGE,
  SELLER_SUSPENDED_MESSAGE,
  hashSellerPassword,
  verifySellerPassword,
} from '@/server/auth/seller-auth';
import type { MediaEnvironment } from '@/server/media';
import type { CommerceRepository, ProductDetailsWrite } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import {
  SELLER_DASHBOARD_READ_FAILED_MESSAGE,
  authenticateDevSeller,
  authenticateSeller,
  readSellerDashboard,
  readSellerProfile,
  saveSellerProfile,
} from '@/server/services/sellers';

/**
 * D-205 Phase 0 — seller login and the seller-scoped isolation rules, against
 * the in-memory double.
 *
 * These tests state the Phase 0 promises that must hold on every `npm test`:
 *  - a seller signs in only with the right password AND `ACTIVE` status;
 *  - Seller A can neither see nor edit Seller B's products or orders;
 *  - a store-owned product (`seller_id = NULL`) belongs to NO seller list,
 *    stays in the admin list and stays visible in the single storefront;
 *  - placing an order snapshots the product's seller onto the order line, so a
 *    seller's order list is the orders holding their own items.
 *
 * The live PostgreSQL suite (`__tests__/live-db/d205-seller-phase0-live.test.ts`)
 * proves the same SQL predicates against real PostgreSQL.
 */

const PASSWORD_A = 'seller-a-password';
const PASSWORD_B = 'seller-b-password';
const PHONE_A = '09120000001';
const PHONE_B = '09120000002';
const PHONE_PENDING = '09120000003';
const PHONE_SUSPENDED = '09120000004';

interface State {
  repository: CommerceRepository;
  sellerA: string;
  userA: string;
  sellerB: string;
  userB: string;
}

function makeState(): State {
  const repository = createMemoryRepository({
    sellers: [
      {
        phone: PHONE_A,
        passwordHash: hashSellerPassword(PASSWORD_A),
        shopName: 'فروشگاه الف',
        slug: 'shop-a',
        status: 'ACTIVE',
      },
      {
        phone: PHONE_B,
        passwordHash: hashSellerPassword(PASSWORD_B),
        shopName: 'فروشگاه ب',
        slug: 'shop-b',
        status: 'ACTIVE',
      },
    ],
  });
  // The seed ids are generated; resolve the two active sellers through the
  // login lookup so the tests never guess a generated id.
  return {
    repository,
    sellerA: '',
    userA: '',
    sellerB: '',
    userB: '',
  };
}

async function state(): Promise<State> {
  const base = makeState();
  const a = await base.repository.findSellerLogin(PHONE_A);
  const b = await base.repository.findSellerLogin(PHONE_B);
  assert.ok(a && b, 'the two seeded sellers must be readable');
  return { ...base, sellerA: a.sellerId, userA: a.userId, sellerB: b.sellerId, userB: b.userId };
}

async function createOwnedProduct(
  repo: CommerceRepository,
  sellerId: string | null,
  key: string,
  options: { status?: ProductStatus; stock?: number } = {},
): Promise<{ productId: string; variantId: string }> {
  const created = await repo.createProductGraph({
    product: {
      categoryId: 'cat-1',
      title: `محصول ${key}`,
      slug: `product-${key}`,
      basePrice: 1_500_000,
      discountPrice: null,
      descriptionRaw: 'توضیح آزمون.',
      descriptionHtml: '<p>توضیح آزمون.</p>',
      fabricType: 'کتان',
      season: 'تابستان',
      careInstructions: null,
      status: options.status ?? 'PUBLISHED',
      sellerId,
    },
    variants: [
      {
        sku: `SKU-${key}`,
        colorName: 'مشکی',
        colorHex: '#111111',
        size: 'M',
        stockQuantity: options.stock ?? 5,
        priceOverride: null,
      },
    ],
    images: [],
  });
  return { productId: created.productId, variantId: created.variantIds[0] as string };
}

async function placeOrder(
  repo: CommerceRepository,
  items: Array<{ variantId: string; quantity: number }>,
  phoneNumber: string,
): Promise<string> {
  const placed = await repo.placeOrder({
    customer: {
      fullName: 'زهرا محمدی',
      phoneNumber,
      address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
      postalCode: '1999999999',
    },
    shippingAddress: 'تهران، خیابان ولیعصر، پلاک ۱۲',
    shippingMethodId: DEFAULT_SHIPPING_METHOD_ID,
    items,
    couponCode: null,
    paymentRefId: null,
    source: 'STOREFRONT',
  });
  assert.ok(placed.ok, `the fixture order must be written: ${JSON.stringify(placed)}`);
  return placed.orderId;
}

function details(overrides: Partial<ProductDetailsWrite> = {}): ProductDetailsWrite {
  return {
    categoryId: 'cat-1',
    title: 'عنوان تازه',
    slug: 'product-a-1',
    basePrice: 1_600_000,
    discountPrice: null,
    descriptionRaw: 'توضیح تازه.',
    descriptionHtml: '<p>توضیح تازه.</p>',
    metaDescription: null,
    fabricType: 'کتان',
    season: 'تابستان',
    careInstructions: null,
    status: 'PUBLISHED',
    ...overrides,
  };
}

describe('D-205 Phase 0 — seller accounts', () => {
  it('creates a PENDING seller account with role SELLER and no individual commission override', async () => {
    const repo = createMemoryRepository();
    const created = await repo.createSellerAccount({
      phone: PHONE_A,
      passwordHash: hashSellerPassword(PASSWORD_A),
      shopName: 'فروشگاه الف',
      slug: 'shop-a',
    });
    assert.ok(created);
    assert.equal(created.status, 'PENDING');
    assert.notEqual(created.sellerId, created.userId);

    const login = await repo.findSellerLogin(PHONE_A);
    assert.ok(login);
    assert.equal(login.sellerId, created.sellerId);
    assert.equal(login.userId, created.userId);
    assert.equal(login.role, 'SELLER');
    assert.equal(login.status, 'PENDING');
    // No individual override is stored; the global default commission applies.
    assert.equal(login.commissionPercent, null);
    // The stored hash verifies the password and nothing else.
    assert.equal(verifySellerPassword(PASSWORD_A, login.passwordHash), true);
    assert.equal(verifySellerPassword(PASSWORD_B, login.passwordHash), false);
  });

  it('refuses a duplicate phone and a duplicate slug with null (no second row)', async () => {
    const repo = createMemoryRepository();
    const first = await repo.createSellerAccount({
      phone: PHONE_A,
      passwordHash: hashSellerPassword(PASSWORD_A),
      shopName: 'فروشگاه الف',
      slug: 'shop-a',
    });
    assert.ok(first);
    assert.equal(
      await repo.createSellerAccount({
        phone: PHONE_A,
        passwordHash: hashSellerPassword(PASSWORD_B),
        shopName: 'فروشگاه دوم',
        slug: 'shop-second',
      }),
      null,
    );
    assert.equal(
      await repo.createSellerAccount({
        phone: PHONE_B,
        passwordHash: hashSellerPassword(PASSWORD_B),
        shopName: 'فروشگاه سوم',
        slug: 'shop-a',
      }),
      null,
    );
    // The refusals wrote nothing: the first seller is still the only one.
    assert.ok(await repo.findSellerLogin(PHONE_A));
    assert.equal(await repo.findSellerLogin(PHONE_B), null);
  });
});

describe('D-205 Phase 0 — seller login', () => {
  const repo = createMemoryRepository({
    sellers: [
      {
        phone: PHONE_A,
        passwordHash: hashSellerPassword(PASSWORD_A),
        shopName: 'فروشگاه الف',
        slug: 'shop-a',
        status: 'ACTIVE',
      },
      {
        phone: PHONE_PENDING,
        passwordHash: hashSellerPassword(PASSWORD_A),
        shopName: 'فروشگاه در انتظار',
        slug: 'shop-pending',
        status: 'PENDING',
      },
      {
        phone: PHONE_SUSPENDED,
        passwordHash: hashSellerPassword(PASSWORD_A),
        shopName: 'فروشگاه معلق',
        slug: 'shop-suspended',
        status: 'SUSPENDED',
      },
    ],
  });

  it('signs in an ACTIVE seller with the right password and returns the signed claims', async () => {
    const outcome = await authenticateSeller(repo, { phone: PHONE_A, password: PASSWORD_A });
    assert.ok(outcome.ok);
    const record = await repo.findSellerLogin(PHONE_A);
    assert.ok(record);
    assert.equal(outcome.sellerId, record.sellerId);
    assert.equal(outcome.userId, record.userId);
  });

  it('answers one message for a wrong password and an unknown phone (no enumeration)', async () => {
    const wrongPassword = await authenticateSeller(repo, {
      phone: PHONE_A,
      password: 'wrong-password',
    });
    assert.ok(!wrongPassword.ok);
    assert.equal(wrongPassword.message, INVALID_SELLER_CREDENTIALS_MESSAGE);

    const unknownPhone = await authenticateSeller(repo, {
      phone: '09129999999',
      password: PASSWORD_A,
    });
    assert.ok(!unknownPhone.ok);
    assert.equal(unknownPhone.message, INVALID_SELLER_CREDENTIALS_MESSAGE);

    const malformed = await authenticateSeller(repo, { phone: '123', password: PASSWORD_A });
    assert.ok(!malformed.ok);
    assert.equal(malformed.message, INVALID_SELLER_CREDENTIALS_MESSAGE);
  });

  it('refuses a PENDING or SUSPENDED seller with its own message, after the password check', async () => {
    const pending = await authenticateSeller(repo, { phone: PHONE_PENDING, password: PASSWORD_A });
    assert.ok(!pending.ok);
    assert.equal(pending.message, SELLER_PENDING_MESSAGE);

    const suspended = await authenticateSeller(repo, {
      phone: PHONE_SUSPENDED,
      password: PASSWORD_A,
    });
    assert.ok(!suspended.ok);
    assert.equal(suspended.message, SELLER_SUSPENDED_MESSAGE);

    // A wrong password on a PENDING account reveals nothing about the status.
    const wrong = await authenticateSeller(repo, { phone: PHONE_PENDING, password: 'nope' });
    assert.ok(!wrong.ok);
    assert.equal(wrong.message, INVALID_SELLER_CREDENTIALS_MESSAGE);
  });
});

describe('D-205 Phase 0 — seller A cannot see or edit seller B data', () => {
  it('contains products and orders by seller_id, leaving store-owned rows to the store', async () => {
    const { repository: repo, sellerA, userA, sellerB, userB } = await state();
    assert.notEqual(sellerA, sellerB);
    assert.notEqual(userA, userB);

    const productA = await createOwnedProduct(repo, sellerA, 'a-1');
    const productA2 = await createOwnedProduct(repo, sellerA, 'a-2');
    const productB = await createOwnedProduct(repo, sellerB, 'b-1');
    const productStore = await createOwnedProduct(repo, null, 'store-1');

    // ── products: each seller reads ONLY their own ───────────────────────
    const listA = await repo.listSellerProducts(sellerA);
    assert.deepEqual(
      listA.map((row) => row.id).sort(),
      [productA.productId, productA2.productId].sort(),
    );
    const listB = await repo.listSellerProducts(sellerB);
    assert.deepEqual(
      listB.map((row) => row.id),
      [productB.productId],
    );
    // Store-owned products (seller_id = NULL) belong to NO seller list.
    assert.equal(listA.some((row) => row.id === productStore.productId), false);
    assert.equal(listB.some((row) => row.id === productStore.productId), false);

    // The admin list still reads EVERY product, store-owned included.
    const adminList = await repo.listProducts();
    assert.deepEqual(
      adminList.map((row) => row.id).sort(),
      [productA.productId, productA2.productId, productB.productId, productStore.productId].sort(),
    );
    // The single storefront still shows seller products alongside the store's.
    const storefront = await repo.listStorefrontProducts();
    const storefrontIds = storefront.map((row) => row.id);
    assert.ok(storefrontIds.includes(productA.productId));
    assert.ok(storefrontIds.includes(productB.productId));
    assert.ok(storefrontIds.includes(productStore.productId));

    // ── products: edit reads are ownership-scoped ─────────────────────────
    assert.equal((await repo.getSellerProductForEdit(sellerA, productA.productId))?.id, productA.productId);
    assert.equal(await repo.getSellerProductForEdit(sellerA, productB.productId), null);
    assert.equal(await repo.getSellerProductForEdit(sellerA, productStore.productId), null);
    assert.equal(await repo.getSellerProductForEdit(sellerB, productA.productId), null);

    // ── products: an edit by the wrong seller is NOT_FOUND and writes nothing
    const hijack = await repo.updateSellerProductDetails(
      sellerA,
      productB.productId,
      details({ title: 'تصاحب توسط الف', slug: 'hijack-by-a' }),
    );
    assert.deepEqual(hijack, { ok: false, reason: 'NOT_FOUND' });
    const productBAfter = await repo.getProductForEdit(productB.productId);
    assert.equal(productBAfter?.title, 'محصول b-1');
    assert.equal(productBAfter?.slug, 'product-b-1');

    const storeHijack = await repo.updateSellerProductDetails(
      sellerA,
      productStore.productId,
      details({ title: 'تصاحب محصول فروشگاه', slug: 'hijack-store' }),
    );
    assert.deepEqual(storeHijack, { ok: false, reason: 'NOT_FOUND' });
    assert.equal(
      (await repo.getProductForEdit(productStore.productId))?.title,
      'محصول store-1',
    );

    // The owner's own product IS editable by its owner.
    const ownEdit = await repo.updateSellerProductDetails(
      sellerA,
      productA.productId,
      details({ title: 'عنوان ویرایش‌شدهٔ الف', slug: 'product-a-1' }),
    );
    assert.deepEqual(ownEdit, { ok: true });
    assert.equal(
      (await repo.getProductForEdit(productA.productId))?.title,
      'عنوان ویرایش‌شدهٔ الف',
    );
    // And then B still cannot edit it.
    const bOnA = await repo.updateSellerProductDetails(
      sellerB,
      productA.productId,
      details({ title: 'تصاحب توسط ب', slug: 'hijack-by-b' }),
    );
    assert.deepEqual(bOnA, { ok: false, reason: 'NOT_FOUND' });
    assert.equal(
      (await repo.getProductForEdit(productA.productId))?.title,
      'عنوان ویرایش‌شدهٔ الف',
    );

    // ── orders: the order line snapshots the product's seller ────────────
    const productB2 = await createOwnedProduct(repo, sellerB, 'b-2');
    const orderA = await placeOrder(repo, [{ variantId: productA.variantId, quantity: 2 }], '09121110001');
    const orderB = await placeOrder(repo, [{ variantId: productB.variantId, quantity: 1 }], '09121110002');
    const orderStore = await placeOrder(
      repo,
      [{ variantId: productStore.variantId, quantity: 1 }],
      '09121110003',
    );
    const orderMixed = await placeOrder(
      repo,
      [
        { variantId: productA2.variantId, quantity: 1 },
        { variantId: productB2.variantId, quantity: 3 },
      ],
      '09121110004',
    );

    // Seller A sees own orders AND mixed orders, never B-only or store-only.
    const ordersA = await repo.listSellerOrders(sellerA);
    assert.deepEqual(
      ordersA.map((row) => row.id).sort(),
      [orderA, orderMixed].sort(),
    );
    const ordersB = await repo.listSellerOrders(sellerB);
    assert.deepEqual(
      ordersB.map((row) => row.id).sort(),
      [orderB, orderMixed].sort(),
    );
    // The mixed order's count is each seller's OWN quantities only.
    assert.equal(ordersA.find((row) => row.id === orderMixed)?.itemCount, 1);
    assert.equal(ordersB.find((row) => row.id === orderMixed)?.itemCount, 3);
    assert.equal(ordersA.find((row) => row.id === orderA)?.itemCount, 2);

    // The admin order list still reads ALL four orders.
    const adminOrders = await repo.listOrders();
    assert.deepEqual(
      adminOrders.map((row) => row.id).sort(),
      [orderA, orderB, orderStore, orderMixed].sort(),
    );

    // ── orders: detail is limited to own items; foreign order reads null ──
    const detailA = await repo.getSellerOrderDetail(sellerA, orderA);
    assert.ok(detailA);
    assert.equal(detailA.items.length, 1);
    assert.equal(detailA.items[0]?.sku, 'SKU-a-1');
    assert.equal(detailA.itemCount, 2);

    assert.equal(await repo.getSellerOrderDetail(sellerA, orderB), null);
    assert.equal(await repo.getSellerOrderDetail(sellerA, orderStore), null);
    assert.equal(await repo.getSellerOrderDetail(sellerB, orderA), null);

    const detailMixedA = await repo.getSellerOrderDetail(sellerA, orderMixed);
    assert.ok(detailMixedA);
    assert.deepEqual(
      detailMixedA.items.map((item) => item.sku),
      ['SKU-a-2'],
    );
    assert.equal(detailMixedA.itemCount, 1);
    // The admin detail still reads BOTH lines of the mixed order.
    const adminMixed = await repo.getOrderDetail(orderMixed);
    assert.equal(adminMixed?.items.length, 2);
    assert.equal(adminMixed?.itemCount, 4);

    // ── orders: a seller edits tracking only on an order they own items in
    assert.equal(await repo.updateSellerOrderTracking(sellerA, orderB, 'TRK-NOT-A-0001'), false);
    assert.equal((await repo.getOrderDetail(orderB))?.trackingCode, null);
    assert.equal(await repo.updateSellerOrderTracking(sellerA, orderStore, 'TRK-NOT-A-0002'), false);
    assert.equal((await repo.getOrderDetail(orderStore))?.trackingCode, null);

    assert.equal(await repo.updateSellerOrderTracking(sellerA, orderA, 'TRK-A-00000001'), true);
    assert.equal((await repo.getOrderDetail(orderA))?.trackingCode, 'TRK-A-00000001');
    assert.equal(await repo.updateSellerOrderTracking(sellerA, orderMixed, 'TRK-MIX-000001'), true);
    assert.equal((await repo.getOrderDetail(orderMixed))?.trackingCode, 'TRK-MIX-000001');
    // B can edit the B-only order; A's edit of it never happened.
    assert.equal(await repo.updateSellerOrderTracking(sellerB, orderB, 'TRK-B-00000001'), true);
    assert.equal((await repo.getOrderDetail(orderB))?.trackingCode, 'TRK-B-00000001');
  });
});

/* ------------------------------------------- D-205 Phase 1 — seller dev quick login */

describe('D-205 Phase 1 — seller dev quick-login service (local development only)', () => {
  const HARNESS_URL =
    'postgresql://commerce_smoke:commerce_smoke_local_only@127.0.0.1:55431/commerce_smoke';

  function devEnv(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
    return {
      NODE_ENV: 'development',
      SELLER_DEV_LOGIN_ENABLED: 'true',
      DATABASE_URL: HARNESS_URL,
      SELLER_DEV_LOGIN_ID: OVERRIDES_PLACEHOLDER,
      ...overrides,
    } as NodeJS.ProcessEnv;
  }

  let OVERRIDES_PLACEHOLDER = '';

  async function seeded() {
    const repository = createMemoryRepository({
      sellers: [
        {
          phone: PHONE_A,
          passwordHash: hashSellerPassword(PASSWORD_A),
          shopName: 'فروشگاه الف',
          slug: 'shop-a',
          status: 'ACTIVE',
        },
        {
          phone: PHONE_B,
          passwordHash: hashSellerPassword(PASSWORD_B),
          shopName: 'فروشگاه ب',
          slug: 'shop-b',
          status: 'ACTIVE',
        },
        {
          phone: PHONE_PENDING,
          passwordHash: hashSellerPassword(PASSWORD_A),
          shopName: 'فروشگاه در انتظار',
          slug: 'shop-pending',
          status: 'PENDING',
        },
        {
          phone: PHONE_SUSPENDED,
          passwordHash: hashSellerPassword(PASSWORD_A),
          shopName: 'فروشگاه معلق',
          slug: 'shop-suspended',
          status: 'SUSPENDED',
        },
      ],
    });
    const a = await repository.findSellerLogin(PHONE_A);
    const b = await repository.findSellerLogin(PHONE_B);
    const pending = await repository.findSellerLogin(PHONE_PENDING);
    const suspended = await repository.findSellerLogin(PHONE_SUSPENDED);
    assert.ok(a && b && pending && suspended);
    OVERRIDES_PLACEHOLDER = a.sellerId;
    return {
      repository,
      sellerA: a.sellerId,
      userA: a.userId,
      sellerB: b.sellerId,
      sellerPending: pending.sellerId,
      sellerSuspended: suspended.sellerId,
    };
  }

  it('returns the configured ACTIVE seller only when every gate passes', async () => {
    const { repository, sellerA, userA } = await seeded();
    const outcome = await authenticateDevSeller(repository, devEnv());
    assert.deepEqual(outcome, { ok: true, sellerId: sellerA, userId: userA });
  });

  it('refuses when any one of the four gates is missing', async () => {
    const { repository } = await seeded();
    const production = await authenticateDevSeller(repository, devEnv({ NODE_ENV: 'production' }));
    assert.deepEqual(production, { ok: false, message: SELLER_DEV_LOGIN_DISABLED_MESSAGE });

    const flagOff = await authenticateDevSeller(
      repository,
      devEnv({ SELLER_DEV_LOGIN_ENABLED: 'false' }),
    );
    assert.deepEqual(flagOff, { ok: false, message: SELLER_DEV_LOGIN_DISABLED_MESSAGE });

    const demoDb = await authenticateDevSeller(
      repository,
      devEnv({
        DATABASE_URL: 'postgresql://commerce_smoke:commerce_smoke_local_only@127.0.0.1:55433/commerce_smoke',
      }),
    );
    assert.deepEqual(demoDb, { ok: false, message: SELLER_DEV_LOGIN_DISABLED_MESSAGE });

    const noId = await authenticateDevSeller(
      repository,
      devEnv({ SELLER_DEV_LOGIN_ID: '' }),
    );
    assert.deepEqual(noId, { ok: false, message: SELLER_DEV_LOGIN_DISABLED_MESSAGE });
  });

  it('refuses a missing, pending or suspended configured seller (and never picks another)', async () => {
    const { repository, sellerPending, sellerSuspended } = await seeded();

    // A valid UUID that names no seller: it must NOT fall back to the first
    // ACTIVE seller in the double.
    const missing = await authenticateDevSeller(
      repository,
      devEnv({ SELLER_DEV_LOGIN_ID: '99999999-9999-4999-8999-999999999999' }),
    );
    assert.deepEqual(missing, { ok: false, message: SELLER_DEV_LOGIN_MISSING_SELLER_MESSAGE });

    const pending = await authenticateDevSeller(
      repository,
      devEnv({ SELLER_DEV_LOGIN_ID: sellerPending }),
    );
    assert.deepEqual(pending, { ok: false, message: SELLER_DEV_LOGIN_NOT_ACTIVE_MESSAGE });

    const suspended = await authenticateDevSeller(
      repository,
      devEnv({ SELLER_DEV_LOGIN_ID: sellerSuspended }),
    );
    assert.deepEqual(suspended, { ok: false, message: SELLER_DEV_LOGIN_NOT_ACTIVE_MESSAGE });
  });

  it('never creates or activates a seller on the quick-login path', async () => {
    const { repository, sellerPending } = await seeded();
    const before = await repository.findSellerLogin(PHONE_PENDING);
    assert.equal(before?.status, 'PENDING');

    await authenticateDevSeller(repository, devEnv({ SELLER_DEV_LOGIN_ID: sellerPending }));
    assert.equal((await repository.findSellerLogin(PHONE_PENDING))?.status, 'PENDING');
    // No seller appeared for a phone that never had one.
    assert.equal(await repository.findSellerLogin('09120009999'), null);
  });
});

/* ------------------------------------------- D-205 Phase 1 — profile ownership */

describe('D-205 Phase 1 — seller profile ownership and validation', () => {
  const STORAGE_PATH = `products/sha256/ab/ab${'c'.repeat(62)}.jpg`;
  const PUBLIC_URL = `/media/${STORAGE_PATH}`;
  const MEDIA_ENV = {
    NODE_ENV: 'development',
    MEDIA_PROVIDER: 'local',
    MEDIA_LOCAL_DIR: '/tmp/seller-services-test-media',
  } as MediaEnvironment;

  it('reads and updates only the signed seller row; the other seller is untouched', async () => {
    const { repository: repo, sellerA, sellerB } = await state();
    const beforeA = await readSellerProfile(repo, sellerA);
    const beforeB = await readSellerProfile(repo, sellerB);
    assert.ok(beforeA && beforeB);
    assert.equal(beforeA.slug, 'shop-a');
    assert.equal(beforeB.slug, 'shop-b');
    assert.equal(beforeA.address, null);
    assert.equal(beforeA.description, null);
    assert.equal(beforeA.imageUrl, null);

    const saved = await saveSellerProfile(
      repo,
      sellerA,
      {
        shopName: 'فروشگاه تازهٔ الف',
        address: 'تهران، خیابان ولیعصر',
        description: 'مانتو و پوشاک زنانه',
        imagePath: STORAGE_PATH,
        imageUrl: PUBLIC_URL,
      },
      MEDIA_ENV,
    );
    assert.deepEqual(saved, { ok: true });

    const afterA = await readSellerProfile(repo, sellerA);
    assert.ok(afterA);
    assert.equal(afterA.shopName, 'فروشگاه تازهٔ الف');
    assert.equal(afterA.address, 'تهران، خیابان ولیعصر');
    assert.equal(afterA.description, 'مانتو و پوشاک زنانه');
    assert.equal(afterA.imagePath, STORAGE_PATH);
    assert.equal(afterA.imageUrl, PUBLIC_URL);
    // Identity, slug, phone, status and commission are NOT writable here.
    assert.equal(afterA.sellerId, beforeA.sellerId);
    assert.equal(afterA.slug, beforeA.slug);
    assert.equal(afterA.phone, beforeA.phone);
    assert.equal(afterA.status, beforeA.status);
    assert.equal(afterA.commissionPercent, beforeA.commissionPercent);

    // Seller B's row is byte-for-byte what it was.
    assert.deepEqual(await readSellerProfile(repo, sellerB), beforeB);
  });

  it('refuses a foreign image URL or a missing shop name and writes nothing', async () => {
    const { repository: repo, sellerA } = await state();
    const before = await readSellerProfile(repo, sellerA);
    assert.ok(before);

    const forged = await saveSellerProfile(
      repo,
      sellerA,
      {
        shopName: 'فروشگاه الف',
        address: '',
        description: '',
        imagePath: STORAGE_PATH,
        imageUrl: 'https://evil.test/x.jpg',
      },
      MEDIA_ENV,
    );
    assert.ok(!forged.ok);
    assert.equal(forged.code, 'VALIDATION_ERROR');
    assert.equal(forged.issues?.[0]?.field, 'imageUrl');

    const nameless = await saveSellerProfile(
      repo,
      sellerA,
      { shopName: ' ', address: '', description: '', imagePath: '', imageUrl: '' },
      MEDIA_ENV,
    );
    assert.ok(!nameless.ok);
    assert.equal(nameless.code, 'VALIDATION_ERROR');
    assert.equal(nameless.issues?.[0]?.field, 'shopName');

    assert.deepEqual(await readSellerProfile(repo, sellerA), before);
  });

  it('clears optional fields to null and returns NOT_FOUND for an unknown seller', async () => {
    const { repository: repo, sellerA } = await state();
    const saved = await saveSellerProfile(
      repo,
      sellerA,
      { shopName: 'فروشگاه الف', address: '', description: '', imagePath: '', imageUrl: '' },
      MEDIA_ENV,
    );
    assert.deepEqual(saved, { ok: true });
    const cleared = await readSellerProfile(repo, sellerA);
    assert.equal(cleared?.address, null);
    assert.equal(cleared?.description, null);
    assert.equal(cleared?.imagePath, null);
    assert.equal(cleared?.imageUrl, null);

    const unknown = await saveSellerProfile(
      repo,
      '99999999-9999-4999-8999-999999999999',
      { shopName: 'فروشگاه', address: '', description: '', imagePath: '', imageUrl: '' },
      MEDIA_ENV,
    );
    assert.ok(!unknown.ok);
    assert.equal(unknown.code, 'NOT_FOUND');
  });
});

/* ------------------------------------------- D-205 Phase 1 — dashboard scoping */

describe('D-205 Phase 1 — seller dashboard scoping (in-memory double)', () => {
  // The double stamps every placed order at 2026-03-01T00:00:00Z, which is
  // 03:30 Tehran on 2026-03-01 — inside this day's Tehran window.
  const DAY = new Date('2026-03-01T12:00:00.000Z');
  const NEXT_DAY = new Date('2026-03-02T12:00:00.000Z');
  const PRICE = 1_500_000;

  it('counts only own lines, revenue statuses, new-order statuses and the Tehran day', async () => {
    const { repository: repo, sellerA, sellerB } = await state();

    const aInStock = await createOwnedProduct(repo, sellerA, 'dash-a-in', { stock: 5 });
    const aOut = await createOwnedProduct(repo, sellerA, 'dash-a-out', { stock: 0 });
    const aDraftOut = await createOwnedProduct(repo, sellerA, 'dash-a-draft', {
      status: 'DRAFT',
      stock: 0,
    });
    const bOut = await createOwnedProduct(repo, sellerB, 'dash-b-out', { stock: 0 });
    const aOrderProduct = await createOwnedProduct(repo, sellerA, 'dash-a-order', { stock: 10 });
    const bOrderProduct = await createOwnedProduct(repo, sellerB, 'dash-b-order', { stock: 10 });
    // Referenced so the unused-product fixtures are clearly intentional.
    assert.ok(aInStock.productId && aOut.productId && aDraftOut.productId && bOut.productId);

    // Out of stock: only A's PUBLISHED, stockless product (draft and B's are
    // not A's). No orders yet.
    const initial = await readSellerDashboard(repo, sellerA, DAY);
    assert.ok(initial.ok);
    assert.deepEqual(initial.stats, {
      todaySales: 0,
      newOrders: 0,
      outOfStockProducts: 1,
    });
    const initialB = await readSellerDashboard(repo, sellerB, DAY);
    assert.ok(initialB.ok);
    assert.deepEqual(initialB.stats, {
      todaySales: 0,
      newOrders: 0,
      outOfStockProducts: 1,
    });

    // Two PENDING orders: each counts as ONE new order for its own seller;
    // a PENDING order is not revenue (no money yet).
    const orderA = await placeOrder(
      repo,
      [{ variantId: aOrderProduct.variantId, quantity: 2 }],
      '09121112001',
    );
    const orderB = await placeOrder(
      repo,
      [{ variantId: bOrderProduct.variantId, quantity: 3 }],
      '09121112002',
    );
    let dashboardA = await readSellerDashboard(repo, sellerA, DAY);
    assert.ok(dashboardA.ok);
    assert.deepEqual(dashboardA.stats, {
      todaySales: 0,
      newOrders: 1,
      outOfStockProducts: 1,
    });
    const dashboardB = await readSellerDashboard(repo, sellerB, DAY);
    assert.ok(dashboardB.ok);
    assert.deepEqual(dashboardB.stats, {
      todaySales: 0,
      newOrders: 1,
      outOfStockProducts: 1,
    });

    // PAID: A's own line becomes today's sales (2 × 1,500,000 = 3,000,000);
    // B's PAID order never leaks into A's figures.
    assert.equal(
      await repo.updateOrderStatus(orderA, 'PAID', { source: 'PAYMENT_CALLBACK' }),
      true,
    );
    assert.equal(
      await repo.updateOrderStatus(orderB, 'PAID', { source: 'PAYMENT_CALLBACK' }),
      true,
    );
    dashboardA = await readSellerDashboard(repo, sellerA, DAY);
    assert.ok(dashboardA.ok);
    assert.deepEqual(dashboardA.stats, {
      todaySales: 2 * PRICE,
      newOrders: 1,
      outOfStockProducts: 1,
    });

    // PROCESSING: no longer "new", still revenue.
    assert.equal(
      await repo.updateOrderStatus(orderA, 'PROCESSING', { source: 'MERCHANT_PANEL' }),
      true,
    );
    dashboardA = await readSellerDashboard(repo, sellerA, DAY);
    assert.ok(dashboardA.ok);
    assert.deepEqual(dashboardA.stats, {
      todaySales: 2 * PRICE,
      newOrders: 0,
      outOfStockProducts: 1,
    });

    // A mixed order (A + B): "new orders" counts the DISTINCT order once, and
    // once PAID each seller's sales include ONLY their own line.
    const mixed = await placeOrder(
      repo,
      [
        { variantId: aOrderProduct.variantId, quantity: 1 },
        { variantId: bOrderProduct.variantId, quantity: 2 },
      ],
      '09121112003',
    );
    dashboardA = await readSellerDashboard(repo, sellerA, DAY);
    assert.ok(dashboardA.ok);
    assert.equal(dashboardA.stats.newOrders, 1);
    assert.equal(
      await repo.updateOrderStatus(mixed, 'PAID', { source: 'PAYMENT_CALLBACK' }),
      true,
    );
    dashboardA = await readSellerDashboard(repo, sellerA, DAY);
    assert.ok(dashboardA.ok);
    assert.deepEqual(dashboardA.stats, {
      todaySales: 2 * PRICE + 1 * PRICE,
      newOrders: 1,
      outOfStockProducts: 1,
    });
    const dashboardBAfter = await readSellerDashboard(repo, sellerB, DAY);
    assert.ok(dashboardBAfter.ok);
    // B: PAID orderB (3 × PRICE) + own 2 lines of the mixed order (2 × PRICE);
    // both of B's PAID orders still count as "new" (awaiting fulfilment).
    assert.equal(dashboardBAfter.stats.todaySales, 3 * PRICE + 2 * PRICE);
    assert.equal(dashboardBAfter.stats.newOrders, 2);

    // Cancelled: neither revenue nor new, and it never leaks in.
    const cancelled = await placeOrder(
      repo,
      [{ variantId: aOrderProduct.variantId, quantity: 1 }],
      '09121112004',
    );
    assert.equal(
      await repo.updateOrderStatus(cancelled, 'CANCELLED', { source: 'MERCHANT_PANEL' }),
      true,
    );
    dashboardA = await readSellerDashboard(repo, sellerA, DAY);
    assert.ok(dashboardA.ok);
    assert.deepEqual(dashboardA.stats, {
      todaySales: 3 * PRICE,
      newOrders: 1,
      outOfStockProducts: 1,
    });

    // A day later the day-window sales reset, while "new orders" is not
    // date-bounded and still counts the still-PAID mixed order.
    dashboardA = await readSellerDashboard(repo, sellerA, NEXT_DAY);
    assert.ok(dashboardA.ok);
    assert.deepEqual(dashboardA.stats, {
      todaySales: 0,
      newOrders: 1,
      outOfStockProducts: 1,
    });
  });

  it('returns a fixed message when the read fails (never the driver text)', async () => {
    const { repository: repo, sellerA } = await state();
    const failing: CommerceRepository = {
      ...repo,
      getSellerDashboardStats: async () => {
        throw new Error('connect failed: postgresql://secret@db in pg driver');
      },
    };
    const dashboard = await readSellerDashboard(failing, sellerA, DAY);
    assert.ok(!dashboard.ok);
    assert.equal(dashboard.message, SELLER_DASHBOARD_READ_FAILED_MESSAGE);
    assert.doesNotMatch(dashboard.message, /postgresql:\/\/|secret/);
  });
});
