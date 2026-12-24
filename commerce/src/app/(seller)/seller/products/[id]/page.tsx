import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { SellerActiveProductForm } from '@/components/seller/seller-active-product-form';
import { SellerProductForm } from '@/components/seller/seller-product-form';
import { SellerProductSocialEntry } from '@/components/seller/seller-social-entry';
import { Banner, Badge, Card, PageHeader, buttonClass } from '@/components/ui/primitives';
import { GARMENT_COLOR_PRESETS } from '@/lib/color-palette';
import { APPROVED_SIZES } from '@/lib/fashion-registry';
import { formatCountFa, formatToman } from '@/lib/format';
import {
  PRODUCT_APPROVAL_ACTION_LABELS,
  SELLER_PRODUCT_STATE_LABELS,
  parsePriceChangePayload,
  parseStockChangePayload,
  sellerProductState,
} from '@/lib/seller-products';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { getRepository } from '@/server/db-context';
import { mediaUploadAllowed } from '@/server/media';
import { readSellerProductEditor } from '@/server/services/seller-products';

/**
 * D-205 Phase 2 — `/seller/products/[id]`: edit ONE of the seller's own
 * products, or manage an ACTIVE one.
 *
 * The editor read is scoped to the verified session's seller id: another
 * seller's product, a store-owned product (`seller_id IS NULL`) and an unknown
 * id all 404. The page then follows the product's state:
 *  - PENDING_APPROVAL → read-only summary with the pending request described
 *    (the owner reviews exactly what was submitted);
 *  - DRAFT / REJECTED → the draft form (direct save, submit/resubmit, delete);
 *  - ACTIVE → the active-product surface (details direct; price, stock and
 *    deletion via approval requests).
 */

export const metadata: Metadata = { title: 'محصول' };
export const dynamic = 'force-dynamic';

const STATE_TONES = {
  DRAFT: 'neutral',
  PENDING_APPROVAL: 'warning',
  ACTIVE: 'success',
  REJECTED: 'danger',
} as const;

function pendingNote(editor: {
  pendingApproval: {
    action: 'CREATE' | 'EDIT_PRICE' | 'EDIT_STOCK' | 'DELETE';
    payload: unknown;
  } | null;
}): string | null {
  const approval = editor.pendingApproval;
  if (approval === null) {
    return null;
  }
  if (approval.action === 'CREATE') {
    return 'درخواست ثبت محصول تازه در صف بررسی مالک است.';
  }
  if (approval.action === 'EDIT_PRICE') {
    const payload = parsePriceChangePayload(approval.payload);
    return payload === null
      ? 'درخواست تغییر قیمت در صف بررسی مالک است.'
      : `درخواست تغییر قیمت به ${formatToman(payload.basePrice)} در صف بررسی مالک است.`;
  }
  if (approval.action === 'EDIT_STOCK') {
    const payload = parseStockChangePayload(approval.payload);
    return payload === null
      ? 'درخواست تغییر موجودی در صف بررسی مالک است.'
      : `درخواست تغییر موجودی ${formatCountFa(payload.items.length)} گونه در صف بررسی مالک است.`;
  }
  return 'درخواست حذف محصول در صف بررسی مالک است.';
}

export default async function SellerProductEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSellerSession();
  if (session === null) {
    redirect(SELLER_LOGIN_PATH as Route);
  }

  const repository = getRepository();
  if (repository === null) {
    return (
      <Banner tone="danger" title="اتصال به پایگاه داده تنظیم نشده است">
        تا زمانی که متغیر محیطی <span className="cp-code">DATABASE_URL</span> تنظیم نشود،
        محصول خوانده نمی‌شود.
      </Banner>
    );
  }

  const { id } = await params;
  const editor = await readSellerProductEditor(repository, session.sellerId, id);
  if (editor === null || editor.status === 'ARCHIVED') {
    notFound();
  }

  const state = sellerProductState({
    status: editor.status,
    pendingApproval: editor.pendingApproval !== null,
    latestApprovalStatus: editor.latestApproval?.status ?? null,
  });
  const categories = await repository.listCategories();
  const uploadAllowed = mediaUploadAllowed();
  const note = pendingNote({ pendingApproval: editor.pendingApproval });
  const lastRejectionReason =
    editor.pendingApproval === null && editor.latestApproval?.status === 'REJECTED'
      ? (editor.latestApproval.reason ?? null)
      : null;

  return (
    <div className="flex w-full flex-col gap-4">
      <PageHeader
        title={editor.title}
        description={`وضعیت: ${SELLER_PRODUCT_STATE_LABELS[state]}`}
        action={
          <Link
            href={'/seller/products' as Route}
            className={`${buttonClass.neutral} min-h-12 seller-target`}
          >
            بازگشت به فهرست
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STATE_TONES[state]}>{SELLER_PRODUCT_STATE_LABELS[state]}</Badge>
        {editor.pendingApproval !== null ? (
          <span className="text-cp-caption text-warning">
            {PRODUCT_APPROVAL_ACTION_LABELS[editor.pendingApproval.action]}
          </span>
        ) : null}
      </div>

      <SellerProductSocialEntry
        sellerId={session.sellerId}
        productSellerId={editor.sellerId}
        productStatus={editor.status}
        imageCount={editor.images.length}
      />

      {state === 'PENDING_APPROVAL' ? (
        <>
          <Banner tone="warning" title="در انتظار تأیید مالک">
            {note ?? 'این محصول در صف بررسی مالک است.'} تا تعیین تکلیف آن، امکان تغییر
            نیست.
          </Banner>
          <Card>
            <dl className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <dt className="text-cp-caption text-ink-muted">قیمت</dt>
                <dd className="text-cp-label font-semibold text-ink">
                  {formatToman(editor.basePrice)}
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-cp-caption text-ink-muted">توضیحات</dt>
                <dd className="whitespace-pre-line break-words text-cp-label leading-6 text-ink">
                  {editor.descriptionRaw}
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-cp-caption text-ink-muted">رنگ‌ها، سایزها و موجودی</dt>
                <dd>
                  <ul className="flex flex-col gap-2">
                    {editor.variants.map((variant) => (
                      <li
                        key={variant.id}
                        className="flex items-center justify-between gap-2 rounded-cp border border-edge bg-canvas px-3 py-2 text-cp-label text-ink"
                      >
                        <span>
                          {variant.colorName} — {variant.size}
                        </span>
                        <span className="text-cp-caption text-ink-muted">
                          موجودی: {formatCountFa(variant.stockQuantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
              {editor.images.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <dt className="text-cp-caption text-ink-muted">تصویرها</dt>
                  <dd className="flex flex-wrap gap-2">
                    {editor.images.map((image) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={image.id}
                        src={image.thumbnailUrl ?? image.publicUrl}
                        alt={editor.title}
                        className="h-20 w-16 rounded-cp border border-edge object-cover"
                      />
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>
          </Card>
        </>
      ) : editor.status === 'PUBLISHED' ? (
        <SellerActiveProductForm
          productId={editor.id}
          initial={{
            title: editor.title,
            descriptionRaw: editor.descriptionRaw,
            categoryId: editor.categoryId,
            fabricType: editor.fabricType,
            season: editor.season,
            basePrice: editor.basePrice,
            images: editor.images.map((image) => ({
              storagePath: image.storagePath,
              publicUrl: image.publicUrl,
              thumbnailPath: image.thumbnailPath,
              thumbnailUrl: image.thumbnailUrl,
            })),
            variants: editor.variants.map((variant) => ({
              id: variant.id,
              sku: variant.sku,
              colorName: variant.colorName,
              size: variant.size,
              stockQuantity: variant.stockQuantity,
            })),
          }}
          categories={categories.map((category) => ({ id: category.id, name: category.name }))}
          uploadAllowed={uploadAllowed}
          pending={false}
          lastRejectionReason={lastRejectionReason}
        />
      ) : (
        <SellerProductForm
          mode="edit"
          productId={editor.id}
          initial={{
            title: editor.title,
            descriptionRaw: editor.descriptionRaw,
            categoryId: editor.categoryId,
            fabricType: editor.fabricType,
            season: editor.season,
            basePrice: String(editor.basePrice),
            variants: editor.variants.map((variant) => ({
              key: variant.id,
              colorName: variant.colorName,
              size: variant.size,
              stock: String(variant.stockQuantity),
            })),
            images: editor.images.map((image) => ({
              storagePath: image.storagePath,
              publicUrl: image.publicUrl,
              thumbnailPath: image.thumbnailPath,
              thumbnailUrl: image.thumbnailUrl,
            })),
          }}
          categories={categories.map((category) => ({ id: category.id, name: category.name }))}
          colors={GARMENT_COLOR_PRESETS.map((color) => ({ name: color.name }))}
          sizes={APPROVED_SIZES}
          uploadAllowed={uploadAllowed}
          rejectReason={state === 'REJECTED' ? lastRejectionReason : null}
        />
      )}
    </div>
  );
}
