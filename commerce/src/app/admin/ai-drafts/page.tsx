import { Bot } from 'lucide-react';
import type { Metadata } from 'next';

import { AiDraftProductPicker } from '@/components/admin/ai-draft-product-picker';
import { AiDraftsPanel } from '@/components/admin/ai-drafts-panel';
import { ConnectionMissing } from '@/components/admin/connection-notice';
import { Banner, Card, CardHeader, EmptyState, PageHeader } from '@/components/ui/primitives';
import { isUuid } from '@/lib/validation';
import { getRepository } from '@/server/db-context';
import { listAiDraftsByProduct } from '@/server/services/ai-drafts';

export const metadata: Metadata = { title: 'پیش‌نویس‌های هوش مصنوعی' };
export const dynamic = 'force-dynamic';

/**
 * Batch-5b — admin-only review screen for offline-AI drafts.
 *
 * Under `/admin/**`, so the existing proxy admin guard (`proxy.ts`) and admin
 * layout protect the route; no seller cookie can reach it. The query string
 * carries only the selected product id. The page reads stored snapshots and
 * never performs a draft write itself: creation/approval/rejection are server
 * actions that take the actor from the verified admin session. APPROVED is
 * terminal and inert — there is no publish/schedule/send control here.
 */
export default async function AdminAiDraftsPage({
  searchParams,
}: {
  searchParams: Promise<{ product?: string }>;
}) {
  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <PageHeader
          eyebrow="فروش و انتشار"
          title="پیش‌نویس‌های هوش مصنوعی"
          description="پیش‌نویس متنی از فکت‌های محصول، برای بازبینی انسانی."
          icon={<Bot aria-hidden="true" size={20} strokeWidth={1.7} />}
        />
        <ConnectionMissing what="پیش‌نویس‌های هوش مصنوعی" />
      </>
    );
  }

  const params = await searchParams;
  const products = await repository.listProducts({ limit: 200 });
  const options = products.map((product) => ({
    id: product.id,
    title: product.title,
    slug: product.slug,
  }));
  const requestedId = typeof params.product === 'string' ? params.product : '';
  const selected = isUuid(requestedId)
    ? (options.find((product) => product.id === requestedId) ?? null)
    : null;
  const invalidSelection = requestedId !== '' && selected === null;

  let drafts: Awaited<ReturnType<typeof listAiDraftsByProduct>> | null = null;
  if (selected !== null) {
    try {
      drafts = await listAiDraftsByProduct(repository, selected.id);
    } catch {
      drafts = {
        ok: false,
        code: 'UNEXPECTED',
        message: 'خواندن پیش‌نویس‌ها ممکن نشد؛ دوباره تلاش کنید.',
      };
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="فروش و انتشار"
        title="پیش‌نویس‌های هوش مصنوعی"
        description="ساخت پیش‌نویس متنی از فکت‌های ثبت‌شدهٔ محصول و بازبینی انسانی. تأیید یا رد فقط وضعیت پیش‌نویس را ثبت می‌کند."
        icon={<Bot aria-hidden="true" size={20} strokeWidth={1.7} />}
      />

      <div className="flex min-w-0 flex-col gap-4">
        <Card>
          <CardHeader
            title="انتخاب محصول"
            description="برای ساخت یا دیدن پیش‌نویس‌ها، یک محصول را انتخاب کنید."
          />
          {options.length === 0 ? (
            <EmptyState
              title="هنوز محصولی ثبت نشده است"
              description="پس از ثبت محصول در کاتالوگ، می‌توانید از همین صفحه پیش‌نویس بسازید."
            />
          ) : (
            <AiDraftProductPicker products={options} selectedProductId={selected?.id ?? null} />
          )}
        </Card>

        {invalidSelection ? (
          <Banner tone="warning" title="محصول انتخاب‌شده پیدا نشد">
            شناسهٔ محصول در نشانی معتبر نیست؛ یک محصول را از فهرست انتخاب کنید.
          </Banner>
        ) : null}

        {selected === null ? null : drafts === null ? null : !drafts.ok ? (
          <Banner tone="danger" title="خواندن پیش‌نویس‌ها ممکن نشد">
            {drafts.message}
          </Banner>
        ) : (
          <AiDraftsPanel
            productId={selected.id}
            productTitle={selected.title}
            initialDrafts={drafts.drafts}
          />
        )}
      </div>
    </>
  );
}
