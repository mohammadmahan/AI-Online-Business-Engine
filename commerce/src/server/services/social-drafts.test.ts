import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

import type { SocialDraftRecord } from '@/lib/social-draft';
import type { CommerceRepository, ProductEditRecord } from '@/server/repository';
import type { SocialPublishResult } from '@/server/social-publish';
import {
  approveSocialDraft,
  createSocialDraft,
  deleteSocialDraft,
  scheduleSocialDraft,
  stageSocialDraft,
  updateSocialDraft,
  type SocialDraftRunner,
  type SocialDraftSeed,
  type SocialDraftSeeder,
} from '@/server/services/social-drafts';

/**
 * D-197 Phase 2 — the draft lifecycle against a fake repository and a fake
 * runner.
 *
 * The repository is a small double (not the memory one) because the point here
 * is the SERVICE's decisions: which action it sends, which bundle it records,
 * and what it refuses. Nothing spawns Python, opens a socket or reads a
 * credential. The media object is a real temporary file, because
 * `loadSocialPublishInputs` genuinely stats it.
 *
 * The four properties under test are the approved scope's four invariants:
 *   1. one channel per job, taken from the draft (never the request);
 *   2. the job carries the exact approved bundle id;
 *   3. an edit drops the approval, so a stale revision cannot be scheduled;
 *   4. the approve step never dispatches.
 */

const PRODUCT_ID = '02c012ec-117c-4ac0-9b5c-0cb9fd89344a';
const IMAGE_ID = '1b7d9c1e-3d6a-4f6e-9f0a-2c3d4e5f6a7b';
const HASH = '7'.repeat(64);
const STORAGE_PATH = `products/sha256/77/${HASH}.jpg`;
const NOW = new Date('2026-12-21T08:00:00.000Z');
/** 09:00Z = 12:30 Tehran, comfortably more than the one-minute lead. */
const SLOT = '2026-12-21T09:00:00.000Z';

const PRODUCT: ProductEditRecord = {
  id: PRODUCT_ID,
  categoryId: '00000000-0000-4000-8000-000000000001',
  title: 'شومیز ابریشمی یقه گرد',
  slug: 'silk-shirt',
  basePrice: 1_250_000,
  discountPrice: null,
  descriptionRaw: 'شومیز ابریشمی یقه گرد مناسب چهارفصل',
  descriptionHtml: '<p>شومیز ابریشمی یقه گرد مناسب چهارفصل</p>',
  metaDescription: '«شومیز ابریشمی یقه گرد» برای چهارفصل؛ مشخصات کامل را ببینید.',
  fabricType: 'ابریشم',
  season: 'چهارفصل',
  careInstructions: 'شستشوی ملایم',
  status: 'PUBLISHED',
  spinFrames: null,
};

const SEED: SocialDraftSeed = {
  caption: 'کپشن اینستاگرام آزمایشی',
  telegramText: 'متن تلگرام آزمایشی',
  hashtags: ['پوشاک', 'کتان'],
  metaDescription: 'م'.repeat(80),
  seoKeywords: ['پوشاک', 'کتان'],
};

const seeder: SocialDraftSeeder = async () => ({ ok: true, seed: SEED });

/**
 * The fake repository: drafts in an array, one job list, and the three rules the
 * real table adds (unique pair, conditional revision, staging before approval).
 */
function fakeRepository(options: { withImage?: boolean } = {}) {
  const drafts: SocialDraftRecord[] = [];
  const jobs: Array<{
    bundleId: string | null;
    channel: string;
    scheduledAt: Date;
    status: string;
  }> = [];
  const withImage = options.withImage ?? true;
  // Mutable so a test can remove an image under an already-saved draft.
  const gallery = {
    images: withImage
      ? [
          {
            id: IMAGE_ID,
            storagePath: STORAGE_PATH,
            publicUrl: `/media/${STORAGE_PATH}`,
            displayOrder: 0,
            isPrimary: true,
          },
        ]
      : [],
  };

  const clone = (row: SocialDraftRecord): SocialDraftRecord => ({
    ...row,
    hashtags: [...row.hashtags],
    seoKeywords: [...row.seoKeywords],
    imageIds: [...row.imageIds],
    stagedSlot: row.stagedSlot === null ? null : new Date(row.stagedSlot.getTime()),
    approvedAt: row.approvedAt === null ? null : new Date(row.approvedAt.getTime()),
    createdAt: new Date(row.createdAt.getTime()),
    updatedAt: new Date(row.updatedAt.getTime()),
  });

  const repository = {
    getProductForEdit: async (id: string) => (id === PRODUCT_ID ? PRODUCT : null),
    getProductImageEditor: async () =>
      gallery.images.length > 0
        ? {
            productId: PRODUCT_ID,
            title: PRODUCT.title,
            slug: PRODUCT.slug,
            status: PRODUCT.status,
            images: gallery.images,
          }
        : { productId: PRODUCT_ID, title: PRODUCT.title, slug: PRODUCT.slug, status: 'DRAFT', images: [] },

    createSocialDraft: async (input: {
      id: string;
      productId: string;
      channel: SocialDraftRecord['channel'];
      caption: string;
      telegramText: string;
      hashtags: string[];
      metaDescription: string;
      seoKeywords: string[];
      imageIds: string[];
      aspectRatio: SocialDraftRecord['aspectRatio'];
      createdBy: string;
    }) => {
      if (drafts.some((row) => row.productId === input.productId && row.channel === input.channel)) {
        throw new Error('duplicate pair');
      }
      const at = new Date(NOW.getTime());
      const row: SocialDraftRecord = {
        ...input,
        revision: 1,
        stagedBundleId: null,
        stagedSlot: null,
        stagedRevision: null,
        approvedRevision: null,
        approvedAt: null,
        approvedBy: null,
        createdAt: at,
        updatedAt: at,
      };
      drafts.push(row);
      return clone(row);
    },

    getSocialDraft: async (id: string) => {
      const row = drafts.find((entry) => entry.id === id);
      return row === undefined ? null : clone(row);
    },

    getSocialDraftByProductChannel: async (productId: string, channel: string) => {
      const row = drafts.find(
        (entry) => entry.productId === productId && entry.channel === channel,
      );
      return row === undefined ? null : clone(row);
    },

    updateSocialDraftContent: async (id: string, expectedRevision: number, content: Record<string, unknown>) => {
      const row = drafts.find((entry) => entry.id === id);
      if (row === undefined || row.revision !== expectedRevision) {
        return null;
      }
      Object.assign(row, content);
      row.revision += 1;
      row.stagedBundleId = null;
      row.stagedSlot = null;
      row.stagedRevision = null;
      row.approvedRevision = null;
      row.approvedAt = null;
      row.approvedBy = null;
      return clone(row);
    },

    recordSocialDraftStaged: async (id: string, input: { revision: number; bundleId: string; slot: Date }) => {
      const row = drafts.find((entry) => entry.id === id);
      if (row === undefined || row.revision !== input.revision) {
        return null;
      }
      row.stagedBundleId = input.bundleId;
      row.stagedSlot = new Date(input.slot.getTime());
      row.stagedRevision = input.revision;
      return clone(row);
    },

    recordSocialDraftApproved: async (id: string, input: { revision: number; at: Date; by: string }) => {
      const row = drafts.find((entry) => entry.id === id);
      if (
        row === undefined ||
        row.revision !== input.revision ||
        row.stagedRevision !== input.revision
      ) {
        return null;
      }
      row.approvedRevision = input.revision;
      row.approvedAt = new Date(input.at.getTime());
      row.approvedBy = input.by;
      return clone(row);
    },

    deleteSocialDraft: async (id: string) => {
      const index = drafts.findIndex((entry) => entry.id === id);
      if (index < 0) {
        return false;
      }
      drafts.splice(index, 1);
      return true;
    },

    listSocialPublishJobs: async () =>
      jobs.map((job) => ({
        id: 'job',
        parentJobId: null,
        productId: PRODUCT_ID,
        bundleId: job.bundleId,
        channel: job.channel,
        scheduledAt: job.scheduledAt,
        status: job.status,
        repeatCount: 1,
        currentIteration: 1,
        intervalHours: null,
        idempotencyKey: 'k',
        lastError: null,
        lastErrorStack: null,
        attempts: 0,
        createdAt: job.scheduledAt,
        updatedAt: job.scheduledAt,
      })),

    createSocialPublishJob: async (input: {
      bundleId: string | null;
      channel: string;
      scheduledAt: Date;
    }) => {
      jobs.push({
        bundleId: input.bundleId ?? null,
        channel: input.channel,
        scheduledAt: input.scheduledAt,
        status: 'PENDING',
      });
      return {
        id: 'job-1',
        parentJobId: null,
        productId: PRODUCT_ID,
        bundleId: input.bundleId ?? null,
        channel: input.channel,
        scheduledAt: input.scheduledAt,
        status: 'PENDING' as const,
        repeatCount: 1,
        currentIteration: 1,
        intervalHours: null,
        idempotencyKey: 'k',
        lastError: null,
        lastErrorStack: null,
        attempts: 0,
        createdAt: input.scheduledAt,
        updatedAt: input.scheduledAt,
      };
    },
  };

  return { repository: repository as unknown as CommerceRepository, drafts, jobs, gallery };
}

interface RunnerCall {
  action: string;
  bundleId?: string;
  channel?: unknown;
  request: Record<string, unknown>;
}

/**
 * A fake ledger whose bundle id is CONTENT-ADDRESSED, exactly like the real one.
 *
 * That property is what makes re-staging idempotent: the same text at the same
 * slot yields the same id, so `scheduleSocialDraft`'s re-stage check passes for
 * an unchanged draft and fails the moment anything moved. A fake that returned a
 * fresh id per call would make every schedule look like drift.
 */
function fakeRunner(options: { bundleFor?: (request: Record<string, unknown>) => string } = {}) {
  const calls: RunnerCall[] = [];
  const runner: SocialDraftRunner = async (request): Promise<SocialPublishResult> => {
    const body = request as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';
    calls.push({
      action,
      bundleId: typeof body.bundle_id === 'string' ? body.bundle_id : undefined,
      channel: body.channel,
      request: body,
    });
    if (action === 'stage') {
      const id =
        options.bundleFor?.(body) ??
        `bundle-${createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 12)}`;
      return { ok: true, document: { bundle_id: id, bundle_key: `key-${id}` } };
    }
    if (action === 'approve') {
      return { ok: true, document: { bundle_id: body.bundle_id, state: 'ACCEPTED' } };
    }
    return { ok: false, code: 'UNEXPECTED_ACTION', message: `unexpected ${action}` };
  };
  return { runner, calls };
}

const directories: string[] = [];
after(async () => {
  for (const directory of directories) {
    await rm(directory, { recursive: true, force: true });
  }
});

async function mediaDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'd197-drafts-'));
  directories.push(directory);
  await mkdir(path.join(directory, 'products/sha256/77'), { recursive: true });
  await writeFile(path.join(directory, STORAGE_PATH), Buffer.alloc(1024));
  return directory;
}

async function env(): Promise<Record<string, string | undefined>> {
  const dir = await mediaDirectory();
  return { MEDIA_LOCAL_DIR: dir, SOCIAL_STORE_BASE_URL: '', SOCIAL_TELEGRAM_CHAT_ID: '-100123' };
}

async function seededDraft(channel: 'TELEGRAM' | 'INSTAGRAM' = 'TELEGRAM'): Promise<{
  repository: CommerceRepository;
  draft: SocialDraftRecord;
  jobs: Array<{ bundleId: string | null; channel: string; scheduledAt: Date; status: string }>;
  gallery: { images: Array<Record<string, unknown>> };
}> {
  const { repository, jobs, gallery } = fakeRepository();
  const created = await createSocialDraft(
    repository,
    { productId: PRODUCT_ID, channel },
    { actor: 'admin', seeder },
  );
  assert.equal(created.ok, true);
  if (!created.ok) {
    throw new Error('draft was refused');
  }
  return { repository, draft: created.draft, jobs, gallery };
}

describe('createSocialDraft', () => {
  it('seeds the draft from the renderer and keeps the primary image', async () => {
    const { draft } = await seededDraft();
    assert.equal(draft.channel, 'TELEGRAM');
    assert.equal(draft.caption, SEED.caption);
    assert.equal(draft.telegramText, SEED.telegramText);
    assert.deepEqual(draft.imageIds, [IMAGE_ID]);
    assert.equal(draft.revision, 1);
    assert.equal(draft.stagedBundleId, null);
    assert.equal(draft.approvedRevision, null);
  });

  it('refuses a second draft for the same product and channel', async () => {
    const { repository } = await seededDraft();
    const again = await createSocialDraft(
      repository,
      { productId: PRODUCT_ID, channel: 'TELEGRAM' },
      { actor: 'admin', seeder },
    );
    assert.equal(again.ok, false);
    if (again.ok) return;
    assert.equal(again.code, 'CONFLICT');
  });

  it('refuses a channel the canonical ledger cannot publish', async () => {
    const { repository } = fakeRepository();
    const result = await createSocialDraft(
      repository,
      { productId: PRODUCT_ID, channel: 'BALE' },
      { actor: 'admin', seeder },
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'VALIDATION_ERROR');
  });

  it('refuses a product with no image, because nothing could be staged', async () => {
    const { repository } = fakeRepository({ withImage: false });
    const result = await createSocialDraft(
      repository,
      { productId: PRODUCT_ID, channel: 'TELEGRAM' },
      { actor: 'admin', seeder },
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'VALIDATION_ERROR');
  });
});

describe('updateSocialDraft', () => {
  it('advances the revision and clears the staging and the approval', async () => {
    const { repository, draft } = await seededDraft();
    const staged = await stageSocialDraft(
      repository,
      fakeRunner().runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      await env(),
    );
    assert.equal(staged.ok, true);
    const approved = await approveSocialDraft(repository, fakeRunner().runner, {
      draftId: draft.id,
      actor: 'admin',
      now: NOW,
    });
    assert.equal(approved.ok, true);

    const edited = await updateSocialDraft(repository, draft.id, {
      caption: 'کپشن تازه',
      telegramText: 'متن تازه',
      hashtags: 'پوشاک',
      metaDescription: 'م'.repeat(60),
      seoKeywords: 'پوشاک',
      imageIds: [IMAGE_ID],
      aspectRatio: '4:5',
    });
    assert.equal(edited.ok, true);
    if (!edited.ok) return;
    assert.equal(edited.draft.revision, 2);
    assert.equal(edited.draft.stagedBundleId, null);
    assert.equal(edited.draft.stagedRevision, null);
    assert.equal(edited.draft.approvedRevision, null);
    assert.equal(edited.draft.approvedAt, null);
    assert.equal(edited.draft.caption, 'کپشن تازه');
  });

  it('refuses an incomplete body with field issues', async () => {
    const { repository, draft } = await seededDraft();
    const result = await updateSocialDraft(repository, draft.id, {
      caption: '',
      telegramText: 'متن',
      hashtags: '',
      metaDescription: 'کوتاه',
      seoKeywords: '',
      imageIds: [],
      aspectRatio: '4:5',
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'VALIDATION_ERROR');
    assert.ok((result.issues?.length ?? 0) >= 4);
  });
});

describe('stageSocialDraft', () => {
  it('stages the current revision at the chosen slot and records that bundle', async () => {
    const { repository, draft } = await seededDraft();
    const { runner, calls } = fakeRunner();
    const result = await stageSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      await env(),
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.match(result.draft.stagedBundleId ?? '', /^bundle-[0-9a-f]{12}$/);
    assert.equal(result.draft.stagedRevision, 1);
    assert.equal(result.draft.stagedSlot?.toISOString(), SLOT);
    assert.deepEqual(calls.map((call) => call.action), ['stage']);
    // Staging is not approval: nothing is accepted yet.
    assert.equal(result.draft.approvedRevision, null);
  });

  it('sends both Telegram buttons and the admin URL to the stage request', async () => {
    const { repository, draft } = await seededDraft();
    const { runner, calls } = fakeRunner();
    const dir = await mediaDirectory();
    const result = await stageSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      {
        MEDIA_LOCAL_DIR: dir,
        SOCIAL_TELEGRAM_CHAT_ID: '-100123',
        PUBLIC_SITE_URL: 'https://shop.example.com/',
        TELEGRAM_ADMIN_USERNAME: '@shop_admin',
      },
    );
    assert.equal(result.ok, true);
    const request = calls[0]?.request;
    assert.equal(request?.purchase_url, 'https://shop.example.com/products/silk-shirt');
    assert.equal(request?.telegram_admin_url, 'https://t.me/shop_admin');
    const channels = request?.channels as {
      telegram: { inline_keyboard?: Array<Array<{ text: string; url: string }>> };
    };
    assert.deepEqual(channels.telegram.inline_keyboard, [
      [
        { text: '🛍️ خرید از سایت', url: 'https://shop.example.com/products/silk-shirt' },
        { text: '💬 سفارش در تلگرام', url: 'https://t.me/shop_admin' },
      ],
    ]);
  });

  it('omits the buttons and URLs when neither destination is configured', async () => {
    const { repository, draft } = await seededDraft();
    const { runner, calls } = fakeRunner();
    const result = await stageSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      await env(),
    );
    assert.equal(result.ok, true);
    const request = calls[0]?.request;
    assert.equal('purchase_url' in (request ?? {}), false);
    assert.equal('telegram_admin_url' in (request ?? {}), false);
    const channels = request?.channels as { telegram: { inline_keyboard?: unknown } };
    assert.equal(channels.telegram.inline_keyboard, undefined);
  });

  it('refuses to schedule when the button config changed after approval', async () => {
    const { repository, draft } = await seededDraft();
    const { runner } = fakeRunner();
    const dir = await mediaDirectory();
    const environment = {
      MEDIA_LOCAL_DIR: dir,
      SOCIAL_TELEGRAM_CHAT_ID: '-100123',
      PUBLIC_SITE_URL: 'https://shop.example.com',
      TELEGRAM_ADMIN_USERNAME: 'shop_admin',
    };
    const staged = await stageSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      environment,
    );
    assert.equal(staged.ok, true);
    const approved = await approveSocialDraft(repository, runner, {
      draftId: draft.id,
      actor: 'admin',
      now: NOW,
    });
    assert.equal(approved.ok, true);
    // The buttons are part of the staged bundle: a changed admin username
    // produces a different bundle id and the old approval no longer matches.
    const scheduled = await scheduleSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      { ...environment, TELEGRAM_ADMIN_USERNAME: 'other_admin' },
    );
    assert.equal(scheduled.ok, false);
    if (scheduled.ok) return;
    assert.equal(scheduled.code, 'CONFLICT');
    assert.match(scheduled.message, /تغییر کرده/);
  });

  it('refuses a slot less than a minute away', async () => {
    const { repository, draft } = await seededDraft();
    const result = await stageSocialDraft(
      repository,
      fakeRunner().runner,
      { draftId: draft.id, scheduledAt: '2026-12-21T08:00:30.000Z', actor: 'admin', now: NOW },
      await env(),
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'VALIDATION_ERROR');
  });

  it('refuses when the local media file is gone', async () => {
    const { repository, draft } = await seededDraft();
    const result = await stageSocialDraft(
      repository,
      fakeRunner().runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      { MEDIA_LOCAL_DIR: '', SOCIAL_TELEGRAM_CHAT_ID: '-100123' },
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'VALIDATION_ERROR');
    assert.match(result.message, /MEDIA_LOCAL_DIR/);
  });
});

describe('approveSocialDraft', () => {
  it('sends approve and NEVER dispatches', async () => {
    const { repository, draft } = await seededDraft();
    const { runner, calls } = fakeRunner();
    await stageSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      await env(),
    );
    calls.length = 0;
    const approved = await approveSocialDraft(repository, runner, {
      draftId: draft.id,
      actor: 'admin',
      now: NOW,
    });
    assert.equal(approved.ok, true);
    assert.deepEqual(calls.map((call) => call.action), ['approve']);
    assert.equal(calls[0]?.bundleId, approved.ok ? approved.draft.stagedBundleId : null);
  });

  it('refuses to approve a revision that was not staged', async () => {
    const { repository, draft } = await seededDraft();
    const result = await approveSocialDraft(repository, fakeRunner().runner, {
      draftId: draft.id,
      actor: 'admin',
      now: NOW,
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'NOT_STAGED');
  });

  it('refuses to approve after an edit dropped the staging', async () => {
    const { repository, draft } = await seededDraft();
    const { runner } = fakeRunner();
    await stageSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      await env(),
    );
    await updateSocialDraft(repository, draft.id, {
      caption: 'کپشن دوم',
      telegramText: 'متن دوم',
      hashtags: 'پوشاک',
      metaDescription: 'م'.repeat(60),
      seoKeywords: 'پوشاک',
      imageIds: [IMAGE_ID],
      aspectRatio: '4:5',
    });
    const result = await approveSocialDraft(repository, runner, {
      draftId: draft.id,
      actor: 'admin',
      now: NOW,
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'NOT_STAGED');
  });
});

describe('scheduleSocialDraft', () => {
  async function approvedDraft(channel: 'TELEGRAM' | 'INSTAGRAM' = 'TELEGRAM') {
    const { repository, draft } = await seededDraft(channel);
    const { runner, calls } = fakeRunner();
    const environment = await env();
    const staged = await stageSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      environment,
    );
    assert.equal(staged.ok, true);
    const approved = await approveSocialDraft(repository, runner, {
      draftId: draft.id,
      actor: 'admin',
      now: NOW,
    });
    assert.equal(approved.ok, true);
    return { repository, draft, runner, calls, environment };
  }

  it('enqueues one single-shot job bound to the approved bundle and channel', async () => {
    const { repository, draft, runner, calls, environment } = await approvedDraft('TELEGRAM');
    calls.length = 0;
    const result = await scheduleSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      environment,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.channel, 'TELEGRAM');
    // The service reports the same instant without milliseconds (`isoInstant`).
    assert.equal(result.scheduledAt, '2026-12-21T09:00:00Z');

    // The only calls are the verify-stage and the approve; no dispatch, ever.
    assert.deepEqual(
      calls.map((call) => call.action).sort(),
      ['approve', 'stage'],
    );
    const jobs = await repository.listSocialPublishJobs(PRODUCT_ID, 50);
    const stored = await repository.getSocialDraft(draft.id);
    assert.equal(jobs.length, 1);
    // The job points at the EXACT bundle the draft staged and approved.
    assert.equal(jobs[0]?.bundleId, stored?.stagedBundleId);
    assert.equal(stored?.approvedRevision, stored?.revision);
    assert.equal(jobs[0]?.channel, 'TELEGRAM');
    assert.equal(jobs[0]?.repeatCount, 1);
    assert.equal(jobs[0]?.intervalHours, null);
  });

  it('uses the DRAFT channel, so an Instagram draft can never become Telegram', async () => {
    const { repository, draft, runner, environment } = await approvedDraft('INSTAGRAM');
    const result = await scheduleSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      environment,
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.channel, 'INSTAGRAM');
    const jobs = await repository.listSocialPublishJobs(PRODUCT_ID, 50);
    assert.equal(jobs[0]?.channel, 'INSTAGRAM');
  });

  it('REFUSES after an edit, so a stale approval can never schedule the new text', async () => {
    const { repository, draft, runner, environment } = await approvedDraft();
    await updateSocialDraft(repository, draft.id, {
      caption: 'کپشن ویرایش‌شده',
      telegramText: 'متن ویرایش‌شده',
      hashtags: 'پوشاک',
      metaDescription: 'م'.repeat(60),
      seoKeywords: 'پوشاک',
      imageIds: [IMAGE_ID],
      aspectRatio: '4:5',
    });
    const result = await scheduleSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      environment,
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'NOT_APPROVED');
    const jobs = await repository.listSocialPublishJobs(PRODUCT_ID, 50);
    assert.equal(jobs.length, 0);
  });

  it('refuses a slot other than the approved one', async () => {
    const { repository, draft, runner, environment } = await approvedDraft();
    const result = await scheduleSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: '2026-12-22T09:00:00.000Z', actor: 'admin', now: NOW },
      environment,
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'NOT_APPROVED');
  });

  it('refuses when re-staging yields a different bundle (product drifted)', async () => {
    const { repository, draft, runner, environment } = await approvedDraft();
    // Second stage call returns a different id, which is exactly what a changed
    // product or image produces.
    const drifting: SocialDraftRunner = async (request, options) => {
      const body = request as Record<string, unknown>;
      if (body.action === 'stage') {
        return { ok: true, document: { bundle_id: 'bundle-drifted', bundle_key: 'key-drifted' } };
      }
      return runner(request, options);
    };
    const result = await scheduleSocialDraft(
      repository,
      drifting,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      environment,
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'CONFLICT');
  });

  it('refuses a duplicate enqueue for the same channel and instant', async () => {
    const { repository, draft, runner, environment } = await approvedDraft();
    const first = await scheduleSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      environment,
    );
    assert.equal(first.ok, true);
    const second = await scheduleSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      environment,
    );
    assert.equal(second.ok, false);
    if (second.ok) return;
    assert.equal(second.code, 'ALREADY_SCHEDULED');
    const jobs = await repository.listSocialPublishJobs(PRODUCT_ID, 50);
    assert.equal(jobs.length, 1);
  });

  it('refuses an EDITED version stacked on the same instant as a live job', async () => {
    const { repository, draft, runner, environment } = await approvedDraft();
    const first = await scheduleSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      environment,
    );
    assert.equal(first.ok, true);

    // A new revision, staged and approved at the SAME instant, is still a second
    // publication for that minute: the merchant must cancel the queued one.
    await updateSocialDraft(repository, draft.id, {
      caption: 'کپشن تازه‌تر',
      telegramText: 'متن تازه‌تر',
      hashtags: 'پوشاک',
      metaDescription: 'م'.repeat(60),
      seoKeywords: 'پوشاک',
      imageIds: [IMAGE_ID],
      aspectRatio: '4:5',
    });
    await stageSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      environment,
    );
    await approveSocialDraft(repository, runner, {
      draftId: draft.id,
      actor: 'admin',
      now: NOW,
    });
    const stacked = await scheduleSocialDraft(
      repository,
      runner,
      { draftId: draft.id, scheduledAt: SLOT, actor: 'admin', now: NOW },
      environment,
    );
    assert.equal(stacked.ok, false);
    if (stacked.ok) return;
    assert.equal(stacked.code, 'ALREADY_SCHEDULED');
    const jobs = await repository.listSocialPublishJobs(PRODUCT_ID, 50);
    assert.equal(jobs.length, 1);
  });
});

describe('deleteSocialDraft', () => {
  it('removes the draft and reports an unknown id', async () => {
    const { repository, draft } = await seededDraft();
    const removed = await deleteSocialDraft(repository, draft.id);
    assert.equal(removed.ok, true);
    const again = await deleteSocialDraft(repository, draft.id);
    assert.equal(again.ok, false);
    if (again.ok) return;
    assert.equal(again.code, 'NOT_FOUND');
  });
});

/**
 * D-197 Phase 3 — the two guards added to the draft lifecycle.
 *
 * These exist because both failures used to be silent: an edit could store an
 * image id the gallery no longer had (discovered only at stage), and a delete
 * could remove the editor while its queued publication went on to send.
 */

describe('deleteSocialDraft — a live job blocks the deletion', () => {
  it('refuses a PENDING job and keeps the draft', async () => {
    const { repository, draft, jobs } = await seededDraft();
    jobs.push({
      bundleId: 'bundle-1',
      channel: 'TELEGRAM',
      scheduledAt: new Date('2026-12-23T09:00:00Z'),
      status: 'PENDING',
    });

    const result = await deleteSocialDraft(repository, draft.id);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'CONFLICT');
    assert.match(result.message, /زمان‌بندی فعال دارد/);
    assert.match(result.message, /لغو کنید/);

    // The draft is still there, and the job was NOT cancelled as a side effect.
    assert.notEqual(await repository.getSocialDraft(draft.id), null);
    assert.equal(jobs[0]?.status, 'PENDING');
  });

  it('refuses a RUNNING job too', async () => {
    const { repository, draft, jobs } = await seededDraft();
    jobs.push({
      bundleId: 'bundle-1',
      channel: 'TELEGRAM',
      scheduledAt: new Date('2026-12-23T09:00:00Z'),
      status: 'RUNNING',
    });
    const result = await deleteSocialDraft(repository, draft.id);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'CONFLICT');
  });

  it('allows the deletion once the job reached a terminal state', async () => {
    const { repository, draft, jobs } = await seededDraft();
    jobs.push({
      bundleId: 'bundle-1',
      channel: 'TELEGRAM',
      scheduledAt: new Date('2026-12-23T09:00:00Z'),
      status: 'CANCELLED',
    });
    const result = await deleteSocialDraft(repository, draft.id);
    assert.equal(result.ok, true);
    assert.equal(await repository.getSocialDraft(draft.id), null);
  });

  it('ignores a live job on ANOTHER channel, because the draft is channel-scoped', async () => {
    const { repository, draft, jobs } = await seededDraft('TELEGRAM');
    jobs.push({
      bundleId: 'bundle-ig',
      channel: 'INSTAGRAM',
      scheduledAt: new Date('2026-12-23T09:00:00Z'),
      status: 'PENDING',
    });
    const result = await deleteSocialDraft(repository, draft.id);
    assert.equal(result.ok, true);
  });
});

describe('updateSocialDraft — image ownership is checked at save time', () => {
  it('refuses an image id the product no longer has, and says so', async () => {
    const { repository, draft, gallery } = await seededDraft();
    // The gallery changes under an open editor: the stored id is now foreign.
    gallery.images = [];

    const result = await updateSocialDraft(repository, draft.id, {
      caption: 'کپشن تازه',
      telegramText: 'متن تازه',
      hashtags: 'پوشاک',
      metaDescription: 'م'.repeat(60),
      seoKeywords: 'پوشاک',
      imageIds: [IMAGE_ID],
      aspectRatio: '4:5',
    });

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'VALIDATION_ERROR');
    assert.match(result.message, /دیگر در گالری این محصول نیست/);
    assert.equal(result.issues?.[0]?.field, 'imageIds');

    // Nothing was written: the revision did not advance.
    const stored = await repository.getSocialDraft(draft.id);
    assert.equal(stored?.revision, draft.revision);
  });

  it('accepts an image the product still has', async () => {
    const { repository, draft } = await seededDraft();
    const result = await updateSocialDraft(repository, draft.id, {
      caption: 'کپشن دوم',
      telegramText: 'متن دوم',
      hashtags: 'پوشاک',
      metaDescription: 'م'.repeat(60),
      seoKeywords: 'پوشاک',
      imageIds: [IMAGE_ID],
      aspectRatio: '4:5',
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.draft.revision, draft.revision + 1);
  });
});
