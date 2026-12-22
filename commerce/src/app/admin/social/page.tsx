import type { Metadata } from 'next';
import Link from 'next/link';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { DeliveryBanner, deliveryModeSummary } from '@/components/admin/social-delivery-banner';
import { SocialDraftCreateForm } from '@/components/admin/social-draft-create-form';
import { SocialDraftHistoryLine } from '@/components/admin/social-draft-history';
import { TelegramButtonsConfigWarnings } from '@/components/admin/social-telegram-buttons-preview';
import { Badge, Card, CardHeader, PageHeader, buttonClass } from '@/components/ui/primitives';
import { formatCountFa } from '@/lib/format';
import { telegramButtonsConfig } from '@/lib/social-publish-buttons';
import {
  SOCIAL_DRAFT_CHANNEL_LABELS,
  draftApprovalProblem,
  isDraftApprovedForCurrentRevision,
  isDraftStagedForCurrentRevision,
} from '@/lib/social-draft';
import { formatTehranInstant } from '@/components/admin/social-publish-schedule';
import { summariseJobHistory } from '@/lib/social-job-log';
import { PRODUCT_STATUS_LABELS } from '@/lib/product-status';
import { getRepository } from '@/server/db-context';
import { listSocialDrafts } from '@/server/services/social-drafts';
import type { SocialDraftListItem } from '@/server/repository';

/**
 * D-197 Phase 2 — the social workspace.
 *
 * This is the ONE place a merchant works on social content. It is deliberately
 * not the product edit page: a draft, its channel, its approval state and its
 * queue outlive one visit to a product form, and the product page keeps its own
 * immediate-publish panel for the "review and send now" case.
 *
 * The list is server-rendered, so it is correct on first paint and cannot show a
 * stale approval: each row's badge is derived from the row's own revision with
 * the same predicate the schedule action uses.
 *
 * Read-only except for the create form: every state change is a server action on
 * the draft's own page, where the exact text is on screen.
 *
 * The row also carries each draft's publication HISTORY, projected from the
 * stored `social_publish_jobs` rows (`summariseJobHistory`): what was completed,
 * what failed with which diagnostic, and what is still queued. It is one extra
 * read for the whole page — the product ids are known before the query — and it
 * fabricates nothing: a draft with no rows says so.
 */

/** How many job rows the workspace's history section reads, across all drafts. */
const WORKSPACE_HISTORY_LIMIT = 200;

export const metadata: Metadata = { title: 'انتشار شبکه‌های اجتماعی' };
export const dynamic = 'force-dynamic';

/** The badge for one draft, from the SAME rules the schedule path enforces. */
function draftStateLabel(item: SocialDraftListItem): { label: string; tone: 'neutral' | 'success' | 'warning' } {
  if (isDraftApprovedForCurrentRevision(item.draft)) {
    return { label: 'تأییدشده', tone: 'success' };
  }
  if (isDraftStagedForCurrentRevision(item.draft)) {
    return { label: 'آماده‌شده', tone: 'neutral' };
  }
  if (item.draft.stagedBundleId !== null || item.draft.approvedRevision !== null) {
    return { label: 'نیازمند تأیید دوباره', tone: 'warning' };
  }
  return { label: 'پیش‌نویس', tone: 'neutral' };
}

export default async function SocialWorkspacePage() {
  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <PageHeader
          title="انتشار شبکه‌های اجتماعی"
          description="پیش‌نویس، تأیید و صف انتشار شبکه‌های اجتماعی."
        />
        <ConnectionMissing what="کارگاه انتشار" />
      </>
    );
  }

  const [drafts, products] = await Promise.all([
    listSocialDrafts(repository),
    repository.listProducts({ limit: 200 }),
  ]);

  const items = drafts.ok ? drafts.items : [];
  // D-203 — the workspace shows the same configuration warnings the Telegram
  // draft preview shows, so a missing/invalid destination is visible before a
  // draft is created or staged. The post itself still succeeds without it.
  const telegramButtons = telegramButtonsConfig(process.env);
  // One read for every row's history: the ids are known before the query, so a
  // list of twenty drafts is still two SELECTs, not twenty-one.
  const jobs = await repository.listSocialPublishJobsForProducts(
    items.map((item) => item.draft.productId),
    WORKSPACE_HISTORY_LIMIT,
  );
  const options = products.map((product) => ({
    id: product.id,
    title: product.title,
    slug: product.slug,
  }));
  // Which product/channel pairs already have a draft: the selector marks them,
  // so the one-per-product-per-channel rule is visible before submitting rather
  // than only as a refusal afterwards.
  const takenChannels: Record<string, string[]> = {};
  for (const item of items) {
    const list = takenChannels[item.draft.productId] ?? [];
    list.push(item.draft.channel);
    takenChannels[item.draft.productId] = list;
  }

  return (
    <>
      <PageHeader
        title="انتشار شبکه‌های اجتماعی"
        description="پیش‌نویس قابل ویرایش، پیش‌نمایش، تأیید نسخهٔ دقیق و صف انتشار تلگرام و اینستاگرام."
        action={
          <Link className={buttonClass.neutral} href="/admin/jobs">
            گزارش همهٔ کارها
          </Link>
        }
      />

      <DeliveryBanner summary={deliveryModeSummary()} />

      <TelegramButtonsConfigWarnings warnings={telegramButtons.warnings} />

      <Card className="mb-4">
        <CardHeader
          title="پیش‌نویس تازه"
          description="متن اولیه از موتور کپی محلی (B7، حالت آزمایشی) ساخته می‌شود و بعد ویرایش می‌کنید."
        />
        <SocialDraftCreateForm products={options} takenChannels={takenChannels} />
      </Card>

      <Card>
        <CardHeader
          title="پیش‌نویس‌ها"
          description="هر پیش‌نویس به یک محصول و یک کانال تعلق دارد."
          action={<Badge tone="neutral">{formatCountFa(items.length)} پیش‌نویس</Badge>}
        />
        {items.length === 0 ? (
          <p className="text-cp-body text-ink-muted" data-draft-list-empty>
            هنوز پیش‌نویسی نساخته‌اید. از فرم بالا یکی بسازید.
          </p>
        ) : (
          <ul className="grid gap-2">
            {items.map((item) => {
              const state = draftStateLabel(item);
              const problem = draftApprovalProblem(item.draft);
              const history = summariseJobHistory(jobs, {
                productId: item.draft.productId,
                channel: item.draft.channel,
              });
              return (
                <li
                  key={item.draft.id}
                  className="grid gap-1 rounded-cp border border-edge bg-surface-muted p-3"
                  data-draft-row={item.draft.id}
                  data-draft-revision={item.draft.revision}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Link
                      className="text-cp-label font-semibold text-ink underline-offset-2 hover:underline"
                      href={`/admin/social/${item.draft.id}`}
                      data-draft-open
                    >
                      {item.productTitle}
                    </Link>
                    <Badge tone={state.tone}>{state.label}</Badge>
                  </div>
                  <span className="text-cp-caption text-ink-muted">
                    {SOCIAL_DRAFT_CHANNEL_LABELS[item.draft.channel]} · نسخهٔ{' '}
                    {formatCountFa(item.draft.revision)} ·{' '}
                    وضعیت محصول: {PRODUCT_STATUS_LABELS[item.productStatus]} · آخرین ویرایش{' '}
                    {formatTehranInstant(item.draft.updatedAt)}
                  </span>
                  {item.draft.stagedSlot !== null ? (
                    <span className="text-cp-caption text-ink-muted" data-draft-slot-row>
                      زمان آماده‌شده: {formatTehranInstant(item.draft.stagedSlot)}
                    </span>
                  ) : null}
                  {problem !== null ? (
                    <span className="text-cp-caption text-ink-muted" data-draft-row-problem>
                      {problem}
                    </span>
                  ) : null}
                  <SocialDraftHistoryLine summary={history} />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
