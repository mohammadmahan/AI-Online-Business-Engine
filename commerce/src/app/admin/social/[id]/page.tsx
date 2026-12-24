import { Share2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { DeliveryBanner, deliveryModeSummary } from '@/components/admin/social-delivery-banner';
import { SocialDraftEditor } from '@/components/admin/social-draft-editor';
import type { SocialQueueJob } from '@/components/admin/social-publish-queue';
import { Badge, PageHeader, Placeholder, buttonClass } from '@/components/ui/primitives';
import { telegramButtonsForProduct } from '@/lib/social-publish-buttons';
import { SOCIAL_DRAFT_CHANNEL_LABELS, toSocialDraftView } from '@/lib/social-draft';
import { PRODUCT_STATUS_LABELS } from '@/lib/product-status';
import { getRepository } from '@/server/db-context';
import { getSocialDraft } from '@/server/services/social-drafts';

/**
 * D-197 Phase 2 — one draft, opened for editing.
 *
 * The route loads the draft SERVER-SIDE and 404s for a malformed or unknown id,
 * so the editor is only ever rendered with stored values: a client cannot supply
 * the text that gets approved, only edit what is stored.
 *
 * The queue beside the editor is filtered to the draft's own channel, because
 * that is the only channel this draft can schedule — showing the other channel's
 * jobs here would imply an approval that does not exist.
 */

export const metadata: Metadata = { title: 'پیش‌نویس انتشار' };
export const dynamic = 'force-dynamic';

const STATUS_TONES: Record<string, 'neutral' | 'success' | 'warning'> = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  ARCHIVED: 'warning',
};

export default async function SocialDraftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const repository = getRepository();

  return (
    <>
      <PageHeader
        eyebrow="فروش و انتشار"
        title="پیش‌نویس انتشار"
        description="ویرایش متن، پیش‌نمایش، تأیید نسخهٔ دقیق و زمان‌بندی انتشار یک‌باره."
        icon={<Share2 aria-hidden="true" size={20} strokeWidth={1.7} />}
        action={
          <Link className={buttonClass.neutral} href="/admin/social">
            بازگشت به کارگاه
          </Link>
        }
      />

      {repository === null ? (
        <>
          <ConnectionMissing what="پیش‌نویس انتشار" />
          <Placeholder>
            برای کار با پیش‌نویس، ابتدا متغیر محیطی{' '}
            <span className="cp-code">DATABASE_URL</span> را تنظیم کنید.
          </Placeholder>
        </>
      ) : (
        <DraftScreen id={id} repository={repository} />
      )}
    </>
  );
}

async function DraftScreen({
  id,
  repository,
}: {
  id: string;
  repository: NonNullable<ReturnType<typeof getRepository>>;
}) {
  const result = await getSocialDraft(repository, id);
  if (!result.ok) {
    notFound();
  }
  const draft = result.draft;
  const [product, editor, jobs] = await Promise.all([
    repository.getProductForEdit(draft.productId),
    repository.getProductImageEditor(draft.productId),
    repository.listSocialPublishJobs(draft.productId, 50),
  ]);
  if (product === null) {
    notFound();
  }

  const images = (editor?.images ?? []).map((image) => ({
    id: image.id,
    publicUrl: image.publicUrl,
    isPrimary: image.isPrimary,
  }));
  const queue: SocialQueueJob[] = jobs
    .filter((job) => job.channel === draft.channel)
    .map((job) => ({
      id: job.id,
      channel: draft.channel,
      scheduledAt: job.scheduledAt.toISOString(),
      status: job.status,
      currentIteration: job.currentIteration,
      repeatCount: job.repeatCount,
      intervalHours: job.intervalHours,
      lastError: job.lastError,
      attempts: job.attempts,
      deliveryMode: job.deliveryMode,
    }));

  const delivery = deliveryModeSummary();
  // D-203 — computed on the server so the merchant sees the exact Telegram
  // buttons and any config warning before staging. Instagram drafts stay
  // untouched (and disabled) while Telegram is the active channel.
  const telegramButtons =
    draft.channel === 'TELEGRAM' ? telegramButtonsForProduct(product.slug, process.env) : null;

  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-2 rounded-cp-sm border border-edge bg-surface-muted/70 px-3.5 py-3 text-cp-label text-ink-muted">
        <span className="font-semibold text-ink">{product.title}</span>
        <span className="cp-code">{product.slug}</span>
        <Badge tone={STATUS_TONES[product.status] ?? 'neutral'}>
          وضعیت محصول: {PRODUCT_STATUS_LABELS[product.status]}
        </Badge>
        <Badge tone="neutral">{SOCIAL_DRAFT_CHANNEL_LABELS[draft.channel]}</Badge>
      </p>

      <DeliveryBanner summary={delivery} />

      <SocialDraftEditor
        draft={toSocialDraftView(draft)}
        images={images}
        jobs={queue}
        telegramButtons={telegramButtons}
        delivery={delivery}
      />
    </div>
  );
}
