import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { ProductEditForm } from '@/components/admin/product-edit-form';
import { mediaUploadAllowed } from '@/server/media';
import { SocialPublishPanel } from '@/components/admin/social-publish-panel';
import type { Tone } from '@/components/ui/primitives';
import { Badge, PageHeader, Placeholder, buttonClass } from '@/components/ui/primitives';
import { PRODUCT_STATUS_LABELS } from '@/lib/product-status';
import { isUuid } from '@/lib/validation';
import { rememberCurrentCopyBrief } from '@/server/ai/copy-brief-session';
import { getAdminSession } from '@/server/auth/admin-request';
import { getRepository } from '@/server/db-context';

/**
 * D-172 §2.1 — the edit page for an EXISTING product.
 *
 * The route loads the product SERVER-SIDE and 404s for a malformed or unknown id,
 * so the form is only ever rendered with stored values. It edits the product row
 * and nothing else: variants/stock live in `/admin/inventory`, photos in
 * `/admin/products/[id]/images`, and both are linked from this page.
 */

export const metadata: Metadata = { title: 'ویرایش محصول' };
export const dynamic = 'force-dynamic';

const STATUS_TONES: Record<string, Tone> = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  ARCHIVED: 'warning',
};

export default async function ProductEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const repository = getRepository();

  return (
    <>
      <PageHeader
        title="ویرایش محصول"
        description="اصلاح عنوان، نشانی، توضیح، قیمت، دسته و وضعیت محصول (D-172 §2.1)."
        action={
          <Link className={buttonClass.neutral} href="/admin">
            بازگشت به فهرست محصولات
          </Link>
        }
      />

      {repository === null ? (
        <>
          <ConnectionMissing what="ویرایش محصول" />
          <Placeholder>
            برای ویرایش محصول، ابتدا متغیر محیطی{' '}
            <span className="cp-code">DATABASE_URL</span> را تنظیم کنید.
          </Placeholder>
        </>
      ) : (
        <ProductEditor id={id} repository={repository} mediaUploadBlocked={!mediaUploadAllowed()} />
      )}
    </>
  );
}

async function ProductEditor({
  id,
  repository,
  mediaUploadBlocked,
}: {
  id: string;
  repository: NonNullable<ReturnType<typeof getRepository>>;
  mediaUploadBlocked: boolean;
}) {
  // A malformed id is a 404 before the driver sees it — `products.id` is a uuid.
  if (!isUuid(id)) {
    notFound();
  }
  const product = await repository.getProductForEdit(id);
  if (product === null) {
    notFound();
  }
  const categories = await repository.listCategories();
  // D-195 — the publish panel needs the product's own media, read-only.
  const imageEditor = await repository.getProductImageEditor(product.id);
  const publishImages = (imageEditor?.images ?? []).map((image) => ({
    id: image.id,
    publicUrl: image.publicUrl,
    isPrimary: image.isPrimary,
  }));

  // B7 Step 2 — the copy-preview brief is captured HERE, server-side, from the
  // stored product row and the verified session. The preview action accepts no
  // input, so the browser cannot supply its own product facts.
  const session = await getAdminSession();
  if (session !== null) {
    rememberCurrentCopyBrief(session.username, {
      productId: product.id,
      title: product.title,
      fabricType: product.fabricType,
      season: product.season,
      notes: '',
      tone: 'luxury',
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-2 rounded-cp border border-edge bg-surface-muted p-3 text-cp-label text-ink-muted">
        <span className="font-semibold text-ink">{product.title}</span>
        <span className="cp-code">{product.slug}</span>
        <Badge tone={STATUS_TONES[product.status] ?? 'neutral'}>
          {PRODUCT_STATUS_LABELS[product.status]}{' '}
          <span className="cp-code">{product.status}</span>
        </Badge>
      </p>

      <ProductEditForm
        product={{
          id: product.id,
          categoryId: product.categoryId,
          title: product.title,
          slug: product.slug,
          basePrice: product.basePrice,
          discountPrice: product.discountPrice,
          descriptionRaw: product.descriptionRaw,
          metaDescription: product.metaDescription,
          fabricType: product.fabricType,
          season: product.season,
          careInstructions: product.careInstructions,
          status: product.status,
          spinFrames: product.spinFrames ?? [],
        }}
        categories={categories.map((category) => ({ id: category.id, name: category.name }))}
        mediaUploadBlocked={mediaUploadBlocked}
      />

      <SocialPublishPanel productId={product.id} images={publishImages} />
    </div>
  );
}
