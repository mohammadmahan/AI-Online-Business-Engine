import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DRAFT_CAPTION_MAX,
  DRAFT_META_MAX,
  DRAFT_META_MIN,
  DRAFT_TELEGRAM_MAX,
  draftApprovalProblem,
  isDraftApprovedForCurrentRevision,
  isDraftStagedForCurrentRevision,
  normalizeTagList,
  toSocialDraftView,
  validateDraftContent,
  type SocialDraftRecord,
} from '@/lib/social-draft';

/**
 * D-197 Phase 2 — the draft rules the workspace and the schedule path share.
 *
 * The load-bearing case is the STALE APPROVAL: an approval recorded for
 * revision N must stop applying the moment an edit makes the draft revision
 * N+1. That is the only reason `revision` exists, so it is pinned from both
 * directions (approved-then-edited, and edited-then-never-approved).
 */

function draft(overrides: Partial<SocialDraftRecord> = {}): SocialDraftRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    productId: '22222222-2222-4222-8222-222222222222',
    channel: 'TELEGRAM',
    caption: 'کپشن آزمایشی',
    telegramText: 'متن تلگرام آزمایشی',
    hashtags: ['پوشاک'],
    metaDescription: 'x'.repeat(DRAFT_META_MIN),
    seoKeywords: ['پوشاک'],
    imageIds: ['33333333-3333-4333-8333-333333333333'],
    aspectRatio: '4:5',
    revision: 1,
    stagedBundleId: null,
    stagedSlot: null,
    stagedRevision: null,
    approvedRevision: null,
    approvedAt: null,
    approvedBy: null,
    createdBy: 'admin',
    createdAt: new Date('2026-12-20T10:00:00Z'),
    updatedAt: new Date('2026-12-20T10:00:00Z'),
    ...overrides,
  };
}

const stagedAt = new Date('2026-12-21T09:00:00Z');

describe('normalizeTagList', () => {
  it('splits on spaces, commas and the Persian comma, and drops the hash', () => {
    assert.deepEqual(normalizeTagList('#پوشاک، #کتان پوشاک', 30), ['پوشاک', 'کتان']);
  });

  it('accepts an array and drops empties', () => {
    assert.deepEqual(normalizeTagList([' a ', '', '#b'], 30), ['a', 'b']);
  });

  it('caps the list instead of growing past the contract', () => {
    assert.equal(normalizeTagList('a b c d e', 3).length, 3);
  });

  it('returns an empty list for a non-text value', () => {
    assert.deepEqual(normalizeTagList(undefined, 30), []);
    assert.deepEqual(normalizeTagList(42, 30), []);
  });
});

describe('validateDraftContent', () => {
  const valid = {
    caption: 'کپشن',
    telegramText: 'متن',
    hashtags: '#پوشاک',
    metaDescription: 'm'.repeat(DRAFT_META_MIN),
    seoKeywords: 'پوشاک',
    imageIds: ['33333333-3333-4333-8333-333333333333'],
    aspectRatio: '4:5',
  };

  it('normalises a valid body', () => {
    const result = validateDraftContent(valid);
    assert.equal(result.ok, true);
    if (!result.ok) {
      return;
    }
    assert.deepEqual(result.content.hashtags, ['پوشاک']);
    assert.equal(result.content.aspectRatio, '4:5');
  });

  it('refuses an empty caption and an empty telegram body separately', () => {
    const result = validateDraftContent({ ...valid, caption: '   ', telegramText: '' });
    assert.equal(result.ok, false);
    if (result.ok) {
      return;
    }
    const fields = result.issues.map((issue) => issue.field);
    assert.deepEqual(fields.sort(), ['caption', 'telegramText']);
  });

  it('refuses text over each channel cap instead of truncating it', () => {
    const result = validateDraftContent({
      ...valid,
      caption: 'x'.repeat(DRAFT_CAPTION_MAX + 1),
      telegramText: 'x'.repeat(DRAFT_TELEGRAM_MAX + 1),
    });
    assert.equal(result.ok, false);
    if (result.ok) {
      return;
    }
    assert.deepEqual(
      result.issues.map((issue) => issue.field).sort(),
      ['caption', 'telegramText'],
    );
  });

  it('enforces the 50..160 meta bound the bundle schema requires', () => {
    const short = validateDraftContent({ ...valid, metaDescription: 'x'.repeat(DRAFT_META_MIN - 1) });
    const long = validateDraftContent({ ...valid, metaDescription: 'x'.repeat(DRAFT_META_MAX + 1) });
    assert.equal(short.ok, false);
    assert.equal(long.ok, false);
  });

  it('requires at least one hashtag, one keyword and one image', () => {
    const result = validateDraftContent({
      ...valid,
      hashtags: '   ',
      seoKeywords: '',
      imageIds: [],
    });
    assert.equal(result.ok, false);
    if (result.ok) {
      return;
    }
    assert.deepEqual(
      result.issues.map((issue) => issue.field).sort(),
      ['hashtags', 'imageIds', 'seoKeywords'],
    );
  });

  it('refuses a duplicate image and an unknown ratio', () => {
    const id = '33333333-3333-4333-8333-333333333333';
    const result = validateDraftContent({ ...valid, imageIds: [id, id], aspectRatio: '3:2' });
    assert.equal(result.ok, false);
    if (result.ok) {
      return;
    }
    assert.deepEqual(result.issues.map((issue) => issue.field).sort(), ['aspectRatio', 'imageIds']);
  });
});

describe('draftApprovalProblem — the approval never outlives the revision it approved', () => {
  it('refuses a draft whose text was never staged', () => {
    assert.match(draftApprovalProblem(draft()) ?? '', /آماده‌سازی/);
  });

  it('accepts an approval recorded for the current revision', () => {
    const approved = draft({
      revision: 3,
      stagedBundleId: 'bundle-3',
      stagedSlot: stagedAt,
      stagedRevision: 3,
      approvedRevision: 3,
      approvedAt: stagedAt,
      approvedBy: 'admin',
    });
    assert.equal(draftApprovalProblem(approved), null);
    assert.equal(isDraftApprovedForCurrentRevision(approved), true);
  });

  it('STOPS accepting that approval once an edit advances the revision', () => {
    // The edit path clears staged_* and approved_* in the same statement, so a
    // real row never looks like this — but the predicate must refuse even if a
    // stale pair survived, which is exactly what this fixture proves.
    const edited = draft({
      revision: 4,
      stagedBundleId: 'bundle-3',
      stagedSlot: stagedAt,
      stagedRevision: 3,
      approvedRevision: 3,
      approvedAt: stagedAt,
      approvedBy: 'admin',
    });
    assert.equal(isDraftApprovedForCurrentRevision(edited), false);
    assert.equal(isDraftStagedForCurrentRevision(edited), false);
    assert.match(draftApprovalProblem(edited) ?? '', /آماده‌سازی/);
  });

  it('refuses a staged-but-unapproved revision', () => {
    const staged = draft({
      revision: 2,
      stagedBundleId: 'bundle-2',
      stagedSlot: stagedAt,
      stagedRevision: 2,
    });
    assert.equal(isDraftStagedForCurrentRevision(staged), true);
    assert.equal(isDraftApprovedForCurrentRevision(staged), false);
    assert.match(draftApprovalProblem(staged) ?? '', /تأیید/);
  });

  it('refuses an empty text before anything else', () => {
    assert.match(draftApprovalProblem(draft({ caption: '  ' })) ?? '', /کامل/);
  });

  it('accepts the JSON-safe view as well as the row', () => {
    const view = toSocialDraftView(
      draft({
        revision: 1,
        stagedBundleId: 'bundle-1',
        stagedSlot: stagedAt,
        stagedRevision: 1,
        approvedRevision: 1,
        approvedAt: stagedAt,
        approvedBy: 'admin',
      }),
    );
    assert.equal(draftApprovalProblem(view), null);
    assert.equal(view.stagedSlot, '2026-12-21T09:00:00Z');
    assert.equal(view.approvedAt, '2026-12-21T09:00:00Z');
  });
});

describe('toSocialDraftView', () => {
  it('copies the lists, so a caller cannot mutate the row through the view', () => {
    const row = draft();
    const view = toSocialDraftView(row);
    view.hashtags.push('extra');
    assert.deepEqual(row.hashtags, ['پوشاک']);
  });
});
