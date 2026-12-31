/**
 * Batch-5b — pure types and rules for offline-AI drafts.
 *
 * A draft is DRAFT-only until a human approves or rejects it. The facts are an
 * immutable JSON snapshot (exact display strings loaded from the database) so a
 * later product edit never changes what a draft says it used. APPROVED and
 * REJECTED are terminal; approval enqueues one existing social_post_outbox row
 * (Batch-6) but nothing in this module or table performs an external send.
 */

export const AI_DRAFT_STATUSES = ['DRAFT', 'APPROVED', 'REJECTED'] as const;
export type AiDraftStatus = (typeof AI_DRAFT_STATUSES)[number];

export const AI_DRAFT_MODES = ['deterministic', 'ai', 'fallback'] as const;
export type AiDraftMode = (typeof AI_DRAFT_MODES)[number];

/** The four exact display strings the renderer/model contract uses. */
export interface AiDraftFacts {
  productName: string;
  priceText: string;
  stockText: string;
  sku: string;
}

export interface AiDraftRecord {
  id: string;
  productId: string;
  text: string;
  mode: AiDraftMode;
  facts: AiDraftFacts;
  model: string;
  status: AiDraftStatus;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: Date | null;
  rejectedBy: string | null;
  rejectedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewAiDraft {
  id: string;
  productId: string;
  text: string;
  mode: AiDraftMode;
  facts: AiDraftFacts;
  model: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

/** JSON-safe draft shape handed to client components. */
export interface AiDraftView {
  id: string;
  productId: string;
  productTitle: string;
  text: string;
  mode: AiDraftMode;
  facts: AiDraftFacts;
  model: string;
  status: AiDraftStatus;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AiDraftDecisionResult =
  | {
      ok: true;
      applied: boolean;
      already: boolean;
      draft: AiDraftRecord;
    }
  | { ok: false; reason: 'NOT_FOUND' | 'NOT_DRAFT' };

export const AI_DRAFT_TEXT_MAX = 4096;
export const AI_DRAFT_REJECTION_REASON_MAX = 500;

/** Batch-6 — existing outbox channel supported by v1 approval enqueue. */
export const AI_DRAFT_OUTBOX_CHANNEL = 'TELEGRAM' as const;
export const AI_DRAFT_OUTBOX_SOURCE = 'ai_draft' as const;

export interface AiDraftOutboxPayload {
  source: typeof AI_DRAFT_OUTBOX_SOURCE;
  channel: typeof AI_DRAFT_OUTBOX_CHANNEL;
  aiDraftId: string;
  productId: string;
  idempotencyKey: string;
  mode: AiDraftMode;
  model: string;
  facts: AiDraftFacts;
  chars: number;
  delivery: 'mock';
  approvedBy: string | null;
  approvedAt: string | null;
}

/** Deterministic idempotency key for one approved draft on its channel. */
export function aiDraftOutboxIdempotencyKey(draftId: string): string {
  return `ai-draft:${draftId}:${AI_DRAFT_OUTBOX_CHANNEL}`;
}

/**
 * The exact outbox payload for an approved AI draft.
 *
 * Facts are copied from the draft's immutable snapshot — never re-read from the
 * live product row. No provider or network field is present; `delivery:'mock'`
 * mirrors the existing local outbox contract and no send happens here.
 */
export function buildAiDraftOutboxPayload(
  draft: Pick<
    AiDraftRecord,
    'id' | 'productId' | 'text' | 'mode' | 'model' | 'facts' | 'approvedBy' | 'approvedAt'
  >,
): AiDraftOutboxPayload {
  return {
    source: AI_DRAFT_OUTBOX_SOURCE,
    channel: AI_DRAFT_OUTBOX_CHANNEL,
    aiDraftId: draft.id,
    productId: draft.productId,
    idempotencyKey: aiDraftOutboxIdempotencyKey(draft.id),
    mode: draft.mode,
    model: draft.model,
    facts: {
      productName: draft.facts.productName,
      priceText: draft.facts.priceText,
      stockText: draft.facts.stockText,
      sku: draft.facts.sku,
    },
    chars: draft.text.length,
    delivery: 'mock',
    approvedBy: draft.approvedBy,
    approvedAt: draft.approvedAt === null ? null : draft.approvedAt.toISOString(),
  };
}

/**
 * Honest mode labels for the admin UI (exact contract vocabulary, not a claim
 * that the text was published).
 */
export const AI_DRAFT_MODE_LABELS: Record<AiDraftMode, string> = {
  ai: 'Ai',
  fallback: 'Fallback',
  deterministic: 'Deterministic',
};

export const AI_DRAFT_STATUS_LABELS: Record<AiDraftStatus, string> = {
  DRAFT: 'پیش‌نویس',
  APPROVED: 'تأییدشده',
  REJECTED: 'ردشده',
};

export function isAiDraftStatus(value: unknown): value is AiDraftStatus {
  return typeof value === 'string' && (AI_DRAFT_STATUSES as readonly string[]).includes(value);
}

export function isAiDraftMode(value: unknown): value is AiDraftMode {
  return typeof value === 'string' && (AI_DRAFT_MODES as readonly string[]).includes(value);
}

export function isAiDraftFacts(value: unknown): value is AiDraftFacts {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.productName === 'string' &&
    record.productName.length > 0 &&
    typeof record.priceText === 'string' &&
    record.priceText.length > 0 &&
    typeof record.stockText === 'string' &&
    record.stockText.length > 0 &&
    typeof record.sku === 'string' &&
    record.sku.length > 0
  );
}

export function validateAiRejectionReason(
  raw: unknown,
): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof raw !== 'string') {
    return { ok: false, message: 'دلیل رد را وارد کنید.' };
  }
  const value = raw.trim();
  if (value === '') {
    return { ok: false, message: 'دلیل رد را وارد کنید.' };
  }
  if (value.length > AI_DRAFT_REJECTION_REASON_MAX) {
    return { ok: false, message: 'دلیل رد بیش از ۵۰۰ نویسه است.' };
  }
  return { ok: true, value };
}

export function toAiDraftView(record: AiDraftRecord, productTitle: string): AiDraftView {
  return {
    id: record.id,
    productId: record.productId,
    productTitle,
    text: record.text,
    mode: record.mode,
    facts: { ...record.facts },
    model: record.model,
    status: record.status,
    createdBy: record.createdBy,
    approvedBy: record.approvedBy,
    approvedAt: record.approvedAt === null ? null : record.approvedAt.toISOString(),
    rejectedBy: record.rejectedBy,
    rejectedAt: record.rejectedAt === null ? null : record.rejectedAt.toISOString(),
    rejectionReason: record.rejectionReason,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
