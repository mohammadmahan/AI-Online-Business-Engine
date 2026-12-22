/**
 * D-197 Phase 2 — the social workspace's draft lifecycle.
 *
 * Three steps, in order, and each one is a refusal rather than a fallback:
 *
 *   1. `stageSocialDraft`   — build the exact canonical bundle from the CURRENT
 *                             draft revision at the intended slot. Nothing is
 *                             approved and nothing is queued;
 *   2. `approveSocialDraft` — ask the canonical ledger to accept THAT bundle and
 *                             record `approvedRevision = revision`;
 *   3. `scheduleSocialDraft`— verify the approval still describes the current
 *                             revision and slot, re-stage to prove the content
 *                             has not moved, then enqueue ONE single-shot job
 *                             bound to that exact bundle and to the draft's own
 *                             channel. `dispatch` is never called here; the
 *                             worker owns it after the scheduled time.
 *
 * The approval can never leak onto an edited version: an edit bumps `revision`
 * and clears the staging in the same UPDATE (`updateSocialDraftContent`), so
 * `draftApprovalProblem` starts reporting and step 3 refuses before it reads a
 * bundle. The channel cannot leak either: the schedule input's channel is the
 * draft's own field, never a request value, so a Telegram draft cannot be
 * scheduled onto Instagram.
 *
 * What is deliberately absent: no dispatch, no adapter, no credential, no
 * recurrence (Phase 1 keeps Telegram/Instagram single-shot), and no paid AI
 * service — the seed text comes from the same deterministic mock renderer the
 * preview panel uses, and every later edit is the merchant's own.
 */

import { randomUUID } from 'node:crypto';

import { socialPostTexts, type CopyPreviewSuccess } from '@/components/admin/copy-preview-model';
import { telegramButtonsConfig } from '@/lib/social-publish-buttons';
import {
  SOCIAL_DRAFT_SOURCE,
  draftApprovalProblem,
  isSocialDraftChannel,
  normalizeTagList,
  toSocialDraftView,
  validateDraftContent,
  DRAFT_HASHTAG_MAX,
  DRAFT_KEYWORD_MAX,
  type SocialDraftContent,
  type SocialDraftIssue,
  type SocialDraftRecord,
  type SocialDraftView,
} from '@/lib/social-draft';
import { isoInstant, validateSocialSchedule } from '@/lib/social-schedule';
import { isUuid } from '@/lib/validation';

import { runCopyPreview } from '../ai/copy-preview';
import type { CommerceRepository, ProductEditRecord, SocialDraftListItem } from '../repository';
import { loadSocialPublishInputs, publishProductInput } from '../social-publish-inputs';
import {
  buildStageRequestFromTexts,
  enhancedTelegramText,
} from '../social-publish-snapshot';
import type { SocialPublishResult } from '../social-publish';
import { approveScheduledSocialPublication } from './social-schedule';

export type SocialDraftFailureCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'NOT_STAGED'
  | 'NOT_APPROVED'
  | 'ALREADY_SCHEDULED'
  | 'PREVIEW_UNAVAILABLE';

export interface SocialDraftFailure {
  ok: false;
  code: SocialDraftFailureCode;
  message: string;
  issues?: SocialDraftIssue[];
}

function refuse(
  code: SocialDraftFailureCode,
  message: string,
  issues?: SocialDraftIssue[],
): SocialDraftFailure {
  return issues === undefined
    ? { ok: false, code, message }
    : { ok: false, code, message, issues };
}

/** The runner both the stage and the approve step use (the D-196 bridge). */
export type SocialDraftRunner = (
  request: unknown,
  options: { authorized: boolean },
) => Promise<SocialPublishResult>;

/** The text a new draft starts from, before the merchant edits it. */
export interface SocialDraftSeed {
  caption: string;
  telegramText: string;
  hashtags: string[];
  metaDescription: string;
  seoKeywords: string[];
}

/** Injected so the tests never spawn the Python renderer. */
export type SocialDraftSeeder = (
  product: ProductEditRecord,
) => Promise<{ ok: true; seed: SocialDraftSeed } | { ok: false; message: string }>;

/**
 * The default seed: the SAME deterministic B7 renderer the preview panel reads.
 *
 * The brief is built from the stored product row here, so the workspace does not
 * depend on another page having remembered a brief in the session. The provider
 * is the mock, the network is sealed and nothing is persisted (D-194).
 */
export const defaultSocialDraftSeeder: SocialDraftSeeder = async (product) => {
  const result = await runCopyPreview(
    {
      productId: product.id,
      title: product.title,
      fabricType: product.fabricType,
      season: product.season,
      notes: '',
      tone: 'luxury',
    },
    { authorized: true },
  );
  if (!result.ok) {
    return { ok: false, message: result.message };
  }
  const preview = result as unknown as CopyPreviewSuccess;
  const posts = socialPostTexts(preview);
  const productInput = publishProductInput(product);
  const hasEnhancement =
    (productInput.priceToman ?? 0) > 0 || (productInput.features?.length ?? 0) > 0;
  const instagramDraft = preview.channels.instagram_caption.draft;
  const seoDraft = preview.channels.seo_copy.draft;
  return {
    ok: true,
    seed: {
      caption: posts.instagram,
      telegramText: hasEnhancement
        ? enhancedTelegramText({
            title: product.title,
            baseText: posts.telegram,
            priceToman: productInput.priceToman,
            features: productInput.features,
          })
        : posts.telegram,
      hashtags: normalizeTagList(instagramDraft.hashtags, DRAFT_HASHTAG_MAX),
      metaDescription:
        typeof seoDraft.meta_description_fa === 'string' ? seoDraft.meta_description_fa : '',
      seoKeywords: normalizeTagList(seoDraft.seo_keywords, DRAFT_KEYWORD_MAX),
    },
  };
};

/** The product's gallery, primary first, capped at the publish maximum. */
function seedImageIds(images: ReadonlyArray<{ id: string; isPrimary: boolean }>): string[] {
  const primary = images.find((image) => image.isPrimary) ?? images[0];
  return primary === undefined ? [] : [primary.id];
}

export type SocialDraftResult =
  | { ok: true; draft: SocialDraftRecord; view: SocialDraftView }
  | SocialDraftFailure;

function okDraft(draft: SocialDraftRecord): SocialDraftResult {
  return { ok: true, draft, view: toSocialDraftView(draft) };
}

/**
 * Create the working draft for one product/channel, seeded from the renderer.
 *
 * A missing seed is NOT fatal here: the draft is stored with whatever the
 * renderer produced, because the merchant edits it next anyway. What must not
 * happen is a draft invented from nothing, so an empty renderer answer keeps the
 * empty strings and the stage step will refuse until the text is written.
 */
export async function createSocialDraft(
  repository: CommerceRepository,
  input: unknown,
  options: { actor: string; seeder?: SocialDraftSeeder },
): Promise<SocialDraftResult> {
  const body = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  if (!isUuid(body.productId)) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  if (!isSocialDraftChannel(body.channel)) {
    return refuse('VALIDATION_ERROR', 'در این مرحله فقط تلگرام و اینستاگرام پیش‌نویس می‌گیرند.');
  }
  const product = await repository.getProductForEdit(body.productId);
  if (product === null) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  const existing = await repository.getSocialDraftByProductChannel(product.id, body.channel);
  if (existing !== null) {
    return refuse(
      'CONFLICT',
      'برای این محصول و این کانال از قبل پیش‌نویس دارید؛ همان را ویرایش کنید.',
    );
  }
  const editor = await repository.getProductImageEditor(product.id);
  const images = editor?.images ?? [];
  if (images.length === 0) {
    return refuse('VALIDATION_ERROR', 'این محصول تصویری ندارد؛ ابتدا تصویر اضافه کنید.');
  }

  const seeder = options.seeder ?? defaultSocialDraftSeeder;
  const seeded = await seeder(product);
  if (!seeded.ok) {
    return refuse('PREVIEW_UNAVAILABLE', seeded.message);
  }

  try {
    const draft = await repository.createSocialDraft({
      id: randomUUID(),
      productId: product.id,
      channel: body.channel,
      caption: seeded.seed.caption,
      telegramText: seeded.seed.telegramText,
      hashtags: seeded.seed.hashtags,
      metaDescription: seeded.seed.metaDescription,
      seoKeywords: seeded.seed.seoKeywords,
      imageIds: seedImageIds(images),
      aspectRatio: '4:5',
      createdBy: options.actor,
    });
    return okDraft(draft);
  } catch {
    return refuse(
      'CONFLICT',
      'ثبت پیش‌نویس ممکن نشد؛ احتمالاً پیش‌نویس این محصول و کانال از قبل وجود دارد.',
    );
  }
}

/** Read one draft (server components and actions both use this). */
export async function getSocialDraft(
  repository: CommerceRepository,
  draftId: unknown,
): Promise<SocialDraftResult> {
  if (!isUuid(draftId)) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  const draft = await repository.getSocialDraft(draftId as string);
  return draft === null ? refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.') : okDraft(draft);
}

/** The workspace list, newest edit first. */
export async function listSocialDrafts(
  repository: CommerceRepository,
): Promise<{ ok: true; items: SocialDraftListItem[] } | SocialDraftFailure> {
  return { ok: true, items: await repository.listSocialDrafts() };
}

/**
 * Save an edit. The revision advances, and the previous staging and approval are
 * cleared in the same statement — this is the step that makes an old approval
 * stop applying to the text.
 */
export async function updateSocialDraft(
  repository: CommerceRepository,
  draftId: unknown,
  input: unknown,
): Promise<SocialDraftResult> {
  if (!isUuid(draftId)) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  const draft = await repository.getSocialDraft(draftId as string);
  if (draft === null) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  const validated = validateDraftContent(input);
  if (!validated.ok) {
    return refuse('VALIDATION_ERROR', 'متن پیش‌نویس کامل نیست؛ موارد مشخص‌شده را اصلاح کنید.', validated.issues);
  }
  // D-197 Phase 3 — image references are checked HERE, at save time, not only
  // when staging. A stale id (the gallery changed under an open editor) used to
  // save cleanly and then fail at stage with a message about publishing; failing
  // at the edit keeps the error next to the control that caused it.
  const missing = await unknownImageIds(repository, draft.productId, validated.content.imageIds);
  if (missing !== null) {
    return missing;
  }
  const updated = await repository.updateSocialDraftContent(
    draft.id,
    draft.revision,
    validated.content,
  );
  if (updated === null) {
    return refuse('CONFLICT', 'این پیش‌نویس هم‌زمان تغییر کرده است؛ صفحه را تازه کنید.');
  }
  return okDraft(updated);
}

/**
 * The images of `wanted` that the product no longer has, as a refusal, or `null`.
 *
 * Ownership is the same rule the stage path applies (`loadSocialPublishInputs`):
 * every id must belong to this product's gallery. Stating it twice is deliberate
 * — a saved draft must never carry a reference that can only fail later.
 */
async function unknownImageIds(
  repository: CommerceRepository,
  productId: string,
  wanted: readonly string[],
): Promise<SocialDraftFailure | null> {
  const editor = await repository.getProductImageEditor(productId);
  const owned = new Set((editor?.images ?? []).map((image) => image.id));
  const missing = wanted.filter((id) => !owned.has(id));
  if (missing.length === 0) {
    return null;
  }
  return refuse('VALIDATION_ERROR', 'تصویر انتخاب‌شده دیگر در گالری این محصول نیست؛ صفحه را تازه کنید و تصویر را دوباره انتخاب کنید.', [
    { field: 'imageIds', message: 'یکی از تصویرهای انتخاب‌شده حذف شده است.' },
  ]);
}

/** The stored content of a draft, in the shape `validateDraftContent` reads. */
function contentOf(draft: SocialDraftRecord): SocialDraftContent {
  return {
    caption: draft.caption,
    telegramText: draft.telegramText,
    hashtags: draft.hashtags,
    metaDescription: draft.metaDescription,
    seoKeywords: draft.seoKeywords,
    imageIds: draft.imageIds,
    aspectRatio: draft.aspectRatio,
  };
}

/** The slot a stage or a schedule names, refused unless it is at least a minute away. */
function readSlot(
  raw: unknown,
  channel: SocialDraftRecord['channel'],
  now: Date,
): { ok: true; slot: string; at: Date } | SocialDraftFailure {
  const validated = validateSocialSchedule(
    { channel, scheduledAt: raw, repeatCount: 1, intervalHours: null },
    now,
  );
  if (!validated.ok) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'زمان انتشار معتبر نیست؛ مقادیر مشخص‌شده را اصلاح کنید.',
      issues: validated.issues.map((issue) => ({ field: issue.field, message: issue.message })),
    };
  }
  return {
    ok: true,
    slot: isoInstant(validated.value.scheduledAt),
    at: validated.value.scheduledAt,
  };
}

/** Build the canonical stage request for one draft revision at one slot. */
async function stageRequestFor(
  repository: CommerceRepository,
  draft: SocialDraftRecord,
  slot: string,
  actor: string,
  env: Record<string, string | undefined>,
): Promise<
  | { ok: true; request: Record<string, unknown>; content: SocialDraftContent }
  | SocialDraftFailure
> {
  const validated = validateDraftContent(contentOf(draft));
  if (!validated.ok) {
    return refuse(
      'VALIDATION_ERROR',
      'پیش از آماده‌سازی، متن و تصاویر پیش‌نویس را کامل کنید.',
      validated.issues,
    );
  }
  const loaded = await loadSocialPublishInputs(
    repository,
    {
      productId: draft.productId,
      imageIds: draft.imageIds,
      aspectRatio: draft.aspectRatio,
    },
    env,
  );
  if (!loaded.ok) {
    return refuse(
      loaded.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'VALIDATION_ERROR',
      loaded.message,
    );
  }
  const admin = telegramButtonsConfig(env).admin;
  const built = buildStageRequestFromTexts({
    actor,
    product: loaded.data.product,
    instagramCaption: draft.caption,
    telegramText: draft.telegramText,
    hashtags: draft.hashtags,
    metaDescription: draft.metaDescription,
    seoKeywords: draft.seoKeywords,
    media: loaded.data.media,
    chatId: (env.SOCIAL_TELEGRAM_CHAT_ID ?? '').trim(),
    slot,
    aspectRatio: draft.aspectRatio,
    telegramAdminUrl: admin.ok ? admin.url : null,
    source: {
      copy_schema: SOCIAL_DRAFT_SOURCE.schema,
      copy_task: SOCIAL_DRAFT_SOURCE.task,
      copy_provider: SOCIAL_DRAFT_SOURCE.provider,
      copy_model: SOCIAL_DRAFT_SOURCE.model,
    },
  });
  if (!built.ok) {
    return refuse('VALIDATION_ERROR', built.message);
  }
  return { ok: true, request: built.request, content: validated.content };
}

function documentBundle(document: Record<string, unknown>): { id: string; key: string } | null {
  const id = typeof document.bundle_id === 'string' ? document.bundle_id : '';
  const key = typeof document.bundle_key === 'string' ? document.bundle_key : '';
  return id.trim() === '' ? null : { id, key };
}

/**
 * Step 1 — write the exact bundle for the CURRENT revision at `scheduledAt`.
 *
 * The bundle id is content-addressed, so an edit between two stages produces a
 * different id; the repository records it only when the revision still matches.
 */
export async function stageSocialDraft(
  repository: CommerceRepository,
  runPublish: SocialDraftRunner,
  input: { draftId: unknown; scheduledAt: unknown; actor: string; now?: Date },
  env: Record<string, string | undefined> = process.env,
): Promise<SocialDraftResult> {
  if (!isUuid(input.draftId)) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  const draft = await repository.getSocialDraft(input.draftId as string);
  if (draft === null) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  const now = input.now ?? new Date();
  const slot = readSlot(input.scheduledAt, draft.channel, now);
  if (!slot.ok) {
    return slot;
  }

  const staged = await stageRequestFor(repository, draft, slot.slot, input.actor, env);
  if (!staged.ok) {
    return staged;
  }
  const result = await runPublish(staged.request, { authorized: true });
  if (!result.ok) {
    return refuse('VALIDATION_ERROR', result.message);
  }
  const bundle = documentBundle(result.document);
  if (bundle === null) {
    return refuse('VALIDATION_ERROR', 'پاسخ آماده‌سازی انتشار شکل معتبر ندارد.');
  }
  const recorded = await repository.recordSocialDraftStaged(draft.id, {
    revision: draft.revision,
    bundleId: bundle.id,
    slot: slot.at,
  });
  if (recorded === null) {
    return refuse('CONFLICT', 'این پیش‌نویس هم‌زمان تغییر کرده است؛ صفحه را تازه کنید.');
  }
  return okDraft(recorded);
}

/**
 * Step 2 — approve the staged revision in the canonical ledger.
 *
 * Only the staged revision may be approved, and only `approve` is sent: no
 * dispatch, so nothing can leave the machine from this action.
 */
export async function approveSocialDraft(
  repository: CommerceRepository,
  runPublish: SocialDraftRunner,
  input: { draftId: unknown; actor: string; now?: Date },
): Promise<SocialDraftResult> {
  if (!isUuid(input.draftId)) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  const draft = await repository.getSocialDraft(input.draftId as string);
  if (draft === null) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  const bundleId = (draft.stagedBundleId ?? '').trim();
  if (bundleId === '' || draft.stagedRevision !== draft.revision) {
    return refuse('NOT_STAGED', 'ابتدا نسخهٔ فعلی متن را آماده کنید، سپس تأیید کنید.');
  }

  const approved = await runPublish(
    { action: 'approve', actor: input.actor, bundle_id: bundleId },
    { authorized: true },
  );
  if (!approved.ok) {
    return refuse('VALIDATION_ERROR', approved.message);
  }
  const now = input.now ?? new Date();
  const recorded = await repository.recordSocialDraftApproved(draft.id, {
    revision: draft.revision,
    at: now,
    by: input.actor,
  });
  if (recorded === null) {
    return refuse('CONFLICT', 'این پیش‌نویس هم‌زمان تغییر کرده است؛ صفحه را تازه کنید.');
  }
  return okDraft(recorded);
}

export type ScheduleDraftResult =
  | { ok: true; jobId: string; scheduledAt: string; channel: SocialDraftRecord['channel'] }
  | SocialDraftFailure;

/**
 * Step 3 — enqueue ONE single-shot job for the approved revision.
 *
 * The checks, in order, are the whole guarantee this step adds:
 *   - the approval still describes the current revision (`draftApprovalProblem`);
 *   - the slot is the one the approval was granted for (the bundle key includes
 *     it, so another time would be another bundle);
 *   - re-staging yields the SAME bundle id, proving the text and the product
 *     inputs have not moved since the merchant approved them;
 *   - no job already exists for that bundle, channel and instant, so a double
 *     click cannot enqueue the same send twice.
 *
 * The channel comes from the DRAFT, never from the request.
 */
export async function scheduleSocialDraft(
  repository: CommerceRepository,
  runPublish: SocialDraftRunner,
  input: { draftId: unknown; scheduledAt: unknown; actor: string; now?: Date },
  env: Record<string, string | undefined> = process.env,
): Promise<ScheduleDraftResult> {
  if (!isUuid(input.draftId)) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  const draft = await repository.getSocialDraft(input.draftId as string);
  if (draft === null) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  const now = input.now ?? new Date();
  const slot = readSlot(input.scheduledAt, draft.channel, now);
  if (!slot.ok) {
    return slot;
  }
  const problem = draftApprovalProblem(draft);
  if (problem !== null) {
    return refuse('NOT_APPROVED', problem);
  }
  if (draft.stagedSlot === null || isoInstant(draft.stagedSlot) !== slot.slot) {
    return refuse(
      'NOT_APPROVED',
      'زمان انتخاب‌شده با زمان نسخهٔ تأییدشده یکی نیست؛ ابتدا برای همین زمان آماده و تأیید کنید.',
    );
  }
  const bundleId = (draft.stagedBundleId ?? '').trim();

  // Re-stage: the authoritative proof that this revision still produces the
  // approved bundle. A drift in the text, the images or the product fields
  // yields a different id and the schedule is refused.
  const staged = await stageRequestFor(repository, draft, slot.slot, input.actor, env);
  if (!staged.ok) {
    return staged;
  }
  const again = await runPublish(staged.request, { authorized: true });
  if (!again.ok) {
    return refuse('VALIDATION_ERROR', again.message);
  }
  const bundle = documentBundle(again.document);
  if (bundle === null || bundle.id !== bundleId) {
    return refuse('CONFLICT', 'متن یا محصول پس از تأیید تغییر کرده است؛ دوباره تأیید کنید.');
  }

  // ONE live publication per product/channel/instant, whatever its bundle.
  // Keying this on the bundle alone would let an edited version be scheduled on
  // top of the version already queued for that minute, and both would send: the
  // merchant replaces a queued post by cancelling it, not by stacking another.
  const existing = await repository.listSocialPublishJobs(draft.productId, 50);
  const duplicate = existing.find(
    (job) =>
      job.channel === draft.channel &&
      isoInstant(job.scheduledAt) === slot.slot &&
      (job.status === 'PENDING' ||
        job.status === 'RUNNING' ||
        job.status === 'COMPLETED' ||
        job.status === 'SKIPPED_OUT_OF_STOCK'),
  );
  if (duplicate !== undefined) {
    return refuse(
      'ALREADY_SCHEDULED',
      'این نسخه برای همین کانال و همین زمان از قبل در صف است؛ زمان دیگری انتخاب کنید.',
    );
  }

  const scheduled = await approveScheduledSocialPublication(
    repository,
    (request, options) => runPublish(request, options),
    {
      actor: input.actor,
      bundleId,
      productId: draft.productId,
      scheduleInput: {
        // The draft's own channel: a request can never pick another one.
        channel: draft.channel,
        scheduledAt: slot.slot,
        repeatCount: 1,
        intervalHours: null,
      },
      now,
    },
  );
  if (!scheduled.ok) {
    return {
      ok: false,
      code: scheduled.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'VALIDATION_ERROR',
      message: scheduled.message,
      ...(scheduled.issues === undefined ? {} : { issues: scheduled.issues }),
    };
  }
  return {
    ok: true,
    jobId: scheduled.job.id,
    scheduledAt: isoInstant(scheduled.job.scheduledAt),
    channel: draft.channel,
  };
}

/**
 * Remove one draft — but never while its product/channel still has a live job.
 *
 * The job does not reference the draft (it points at the approved bundle), so a
 * deletion used to leave a queued publication with no editor left to explain it:
 * the post would still go out after the merchant believed they had removed it.
 * This refuses instead, and names the two ways forward. It never cancels the job
 * as a side effect — cancelling is the merchant's own, explicit act.
 */
export async function deleteSocialDraft(
  repository: CommerceRepository,
  draftId: unknown,
): Promise<{ ok: true; draftId: string } | SocialDraftFailure> {
  if (!isUuid(draftId)) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  const draft = await repository.getSocialDraft(draftId as string);
  if (draft === null) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  const jobs = await repository.listSocialPublishJobs(draft.productId, 50);
  const live = jobs.filter(
    (job) =>
      job.channel === draft.channel && (job.status === 'PENDING' || job.status === 'RUNNING'),
  );
  if (live.length > 0) {
    return refuse(
      'CONFLICT',
      'این پیش‌نویس زمان‌بندی فعال دارد؛ پیش از حذف، آن زمان‌بندی را لغو کنید یا تا پایان انتشار صبر کنید.',
    );
  }
  const deleted = await repository.deleteSocialDraft(draft.id);
  if (!deleted) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  return { ok: true, draftId: draft.id };
}
