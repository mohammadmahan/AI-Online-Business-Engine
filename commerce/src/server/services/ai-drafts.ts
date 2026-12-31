import { randomUUID } from 'node:crypto';

import {
  OFFLINE_AI_DEFAULT_MODEL,
  OFFLINE_AI_MODEL_ENV,
  FACT_PLACEHOLDERS,
  rephraseWithFactSlots,
  type FactKey,
} from '@/server/ai-offline/rephrase';
import { formatCountFa } from '@/lib/format';
import {
  AI_DRAFT_REJECTION_REASON_MAX,
  AI_DRAFT_TEXT_MAX,
  toAiDraftView,
  validateAiRejectionReason,
  type AiDraftFacts,
  type AiDraftView,
} from '@/lib/ai-draft';
import { isUuid } from '@/lib/validation';

import type { CommerceRepository } from '../repository';

/**
 * Batch-5b — offline-AI drafts, human approval only.
 *
 * `createAiDraft` loads every fact from the database (never from the browser),
 * builds the deterministic fact line with placeholders, runs the hardened
 * `rephraseWithFactSlots` module, and persists the result with the module's
 * exact `mode` and an honest `model`:
 *   - flag off -> `deterministic`, `model = ''`, zero model calls;
 *   - model call attempted (`ai` / `fallback`) -> configured model name.
 *
 * The descriptor is the product's stored plain-text description when it is
 * safe (no braces, does not contain any fact string verbatim, and the final
 * text stays <= 4096 characters); otherwise it is empty. The B7 deterministic
 * renderer's own outputs embed the product title, which is already a fact slot,
 * so reusing them would duplicate a fact; an empty descriptor invents nothing.
 *
 * Approval/rejection move DRAFT -> APPROVED | REJECTED through guarded
 * repository updates. Approval also atomically enqueues exactly one existing
 * `social_post_outbox` row for TELEGRAM (`QUEUED`, content=stored draft text,
 * payload carries the immutable facts snapshot and the draft+channel
 * idempotency key) in the SAME transaction; a retry on APPROVED returns
 * `already: true` without another write. Rejection writes no outbox row.
 * Neither creates a social_publish_job, worker claim or external send, and
 * approval never recalculates the stored facts snapshot.
 */

export type AiDraftFailureCode = 'NOT_FOUND' | 'VALIDATION_ERROR' | 'ILLEGAL_STATE' | 'UNEXPECTED';

export interface AiDraftFailure {
  ok: false;
  code: AiDraftFailureCode;
  message: string;
}

export type CreateAiDraftResult = { ok: true; draft: AiDraftView } | AiDraftFailure;
export type AiDraftResult = { ok: true; draft: AiDraftView } | AiDraftFailure;
export type ListAiDraftsResult = { ok: true; drafts: AiDraftView[] } | AiDraftFailure;
export type DecideAiDraftResult =
  | { ok: true; applied: boolean; already: boolean; draft: AiDraftView }
  | AiDraftFailure;

export interface CreateAiDraftDeps {
  /** Injected for tests; defaults to global fetch inside the module. */
  fetch?: typeof fetch;
  now?: Date;
  id?: string;
}

const MESSAGES = {
  INVALID_PRODUCT: 'شناسهٔ محصول معتبر نیست.',
  PRODUCT_NOT_FOUND: 'محصول مورد نظر پیدا نشد.',
  ACTOR_REQUIRED: 'کاربر تصمیم‌گیرنده مشخص نیست.',
  SKU_MISSING: 'کد کالای این محصول پیدا نشد؛ پیش‌نویس ساخته نشد.',
  STOCK_MISSING: 'موجودی این محصول پیدا نشد؛ پیش‌نویس ساخته نشد.',
  PRICE_INVALID: 'قیمت این محصول معتبر نیست؛ پیش‌نویس ساخته نشد.',
  TITLE_MISSING: 'عنوان این محصول پیدا نشد؛ پیش‌نویس ساخته نشد.',
  FACTS_NOT_UNIQUE: 'فکت‌های محصول برای ساخت پیش‌نویس یکتا نیستند.',
  TEXT_TOO_LONG: 'متن پیش‌نویس از حد مجاز بزرگ‌تر است.',
  INVALID_ID: 'شناسهٔ پیش‌نویس معتبر نیست.',
  DRAFT_NOT_FOUND: 'پیش‌نویس مورد نظر پیدا نشد.',
  NOT_DRAFT: 'این پیش‌نویس دیگر در وضعیت پیش‌نویس نیست.',
  SAVE_FAILED: 'ثبت پیش‌نویس انجام نشد؛ دوباره تلاش کنید.',
  DECISION_FAILED: 'ثبت تصمیم پیش‌نویس انجام نشد؛ دوباره تلاش کنید.',
} as const;

function failure(code: AiDraftFailureCode, message: string): AiDraftFailure {
  return { ok: false, code, message };
}

const FACT_KEYS: readonly FactKey[] = ['productName', 'priceText', 'stockText', 'sku'];

function countOccurrences(haystack: string, needle: string): number {
  return needle === '' ? 0 : haystack.split(needle).length - 1;
}

function nonEmptyActor(actor: unknown): string | null {
  return typeof actor === 'string' && actor.trim() !== '' ? actor.trim() : null;
}

/**
 * Reuse the stored product description as the descriptor only when it cannot
 * duplicate a fact or break the placeholder skeleton. Empty descriptor is the
 * safe default; no marketing copy is invented here.
 */
export function resolveAiDraftDescriptor(
  descriptionRaw: unknown,
  facts: AiDraftFacts,
): string {
  if (typeof descriptionRaw !== 'string') {
    return '';
  }
  const descriptor = descriptionRaw.trim();
  if (descriptor === '') {
    return '';
  }
  if (/[{}]/.test(descriptor)) {
    return '';
  }
  for (const fact of Object.values(facts)) {
    if (fact !== '' && descriptor.includes(fact)) {
      return '';
    }
  }
  return descriptor;
}

export async function createAiDraft(
  repository: CommerceRepository,
  input: unknown,
  actor: unknown,
  env: Record<string, string | undefined> = process.env,
  deps: CreateAiDraftDeps = {},
): Promise<CreateAiDraftResult> {
  const body =
    typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  const productId = body.productId;
  if (typeof productId !== 'string' || !isUuid(productId)) {
    return failure('NOT_FOUND', MESSAGES.PRODUCT_NOT_FOUND);
  }
  const createdBy = nonEmptyActor(actor);
  if (createdBy === null) {
    return failure('VALIDATION_ERROR', MESSAGES.ACTOR_REQUIRED);
  }

  const product = await repository.getProductForEdit(productId);
  if (product === null) {
    return failure('NOT_FOUND', MESSAGES.PRODUCT_NOT_FOUND);
  }
  if (typeof product.title !== 'string' || product.title.trim() === '') {
    return failure('VALIDATION_ERROR', MESSAGES.TITLE_MISSING);
  }
  const price = product.discountPrice ?? product.basePrice;
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
    return failure('VALIDATION_ERROR', MESSAGES.PRICE_INVALID);
  }

  const sku = await repository.getProductPrimaryVariantSku(product.id);
  if (typeof sku !== 'string' || sku.trim() === '') {
    return failure('VALIDATION_ERROR', MESSAGES.SKU_MISSING);
  }

  const stockTotals = await repository.listProductStockTotals([product.id]);
  if (!Object.prototype.hasOwnProperty.call(stockTotals, product.id)) {
    return failure('VALIDATION_ERROR', MESSAGES.STOCK_MISSING);
  }
  const stockTotal = stockTotals[product.id];
  if (typeof stockTotal !== 'number' || !Number.isFinite(stockTotal) || stockTotal < 0) {
    return failure('VALIDATION_ERROR', MESSAGES.STOCK_MISSING);
  }

  const facts: AiDraftFacts = {
    productName: product.title,
    priceText: formatCountFa(price),
    stockText: formatCountFa(stockTotal),
    sku,
  };
  for (const key of FACT_KEYS) {
    if (facts[key].trim() === '') {
      return failure('VALIDATION_ERROR', MESSAGES[key === 'sku' ? 'SKU_MISSING' : key === 'stockText' ? 'STOCK_MISSING' : key === 'priceText' ? 'PRICE_INVALID' : 'TITLE_MISSING']);
    }
  }

  let descriptor = resolveAiDraftDescriptor(product.descriptionRaw, facts);
  const baseText =
    `${facts.productName} — قیمت ${facts.priceText} تومان — موجودی ${facts.stockText} عدد — کد کالا ${facts.sku}`;
  let text = descriptor === '' ? baseText : `${baseText} — ${descriptor}`;
  if (text.length > AI_DRAFT_TEXT_MAX) {
    descriptor = '';
    text = baseText;
  }
  if (text.length > AI_DRAFT_TEXT_MAX) {
    return failure('VALIDATION_ERROR', MESSAGES.TEXT_TOO_LONG);
  }
  for (const key of FACT_KEYS) {
    if (countOccurrences(text, facts[key]) !== 1) {
      return failure('VALIDATION_ERROR', MESSAGES.FACTS_NOT_UNIQUE);
    }
  }

  const skeletonBase =
    `${FACT_PLACEHOLDERS.productName} — قیمت ${FACT_PLACEHOLDERS.priceText} تومان — موجودی ${FACT_PLACEHOLDERS.stockText} عدد — کد کالا ${FACT_PLACEHOLDERS.sku}`;
  const prose = descriptor === '' ? skeletonBase : `${skeletonBase} — ${descriptor}`;
  const reassembled = prose
    .split(FACT_PLACEHOLDERS.productName)
    .join(facts.productName)
    .split(FACT_PLACEHOLDERS.priceText)
    .join(facts.priceText)
    .split(FACT_PLACEHOLDERS.stockText)
    .join(facts.stockText)
    .split(FACT_PLACEHOLDERS.sku)
    .join(facts.sku);
  if (reassembled !== text) {
    return failure('VALIDATION_ERROR', MESSAGES.FACTS_NOT_UNIQUE);
  }

  const result = await rephraseWithFactSlots(
    { text, prose, facts },
    { env, ...(deps.fetch === undefined ? {} : { fetch: deps.fetch }) },
  );
  if (result.text.length === 0 || result.text.length > AI_DRAFT_TEXT_MAX) {
    return failure('VALIDATION_ERROR', MESSAGES.TEXT_TOO_LONG);
  }
  // Mode is exactly what the hardened module returned. A model name is
  // recorded only when a model call could have happened (ai/fallback).
  const model =
    result.mode === 'deterministic'
      ? ''
      : (env[OFFLINE_AI_MODEL_ENV] ?? '').trim() || OFFLINE_AI_DEFAULT_MODEL;

  const now = deps.now ?? new Date();
  try {
    const record = await repository.createAiDraft({
      id: deps.id ?? randomUUID(),
      productId: product.id,
      text: result.text,
      mode: result.mode,
      facts,
      model,
      createdBy,
      createdAt: now,
      updatedAt: now,
    });
    return { ok: true, draft: toAiDraftView(record, record.facts.productName) };
  } catch {
    return failure('UNEXPECTED', MESSAGES.SAVE_FAILED);
  }
}

export async function listAiDraftsByProduct(
  repository: CommerceRepository,
  productId: unknown,
): Promise<ListAiDraftsResult> {
  if (typeof productId !== 'string' || !isUuid(productId)) {
    return failure('VALIDATION_ERROR', MESSAGES.INVALID_PRODUCT);
  }
  const records = await repository.listAiDraftsByProduct(productId);
  return {
    ok: true,
    drafts: records.map((record) => toAiDraftView(record, record.facts.productName)),
  };
}

export async function getAiDraftById(
  repository: CommerceRepository,
  id: unknown,
): Promise<AiDraftResult> {
  if (typeof id !== 'string' || !isUuid(id)) {
    return failure('NOT_FOUND', MESSAGES.DRAFT_NOT_FOUND);
  }
  const record = await repository.getAiDraftById(id);
  if (record === null) {
    return failure('NOT_FOUND', MESSAGES.DRAFT_NOT_FOUND);
  }
  return { ok: true, draft: toAiDraftView(record, record.facts.productName) };
}

/**
 * Approve a DRAFT (DRAFT -> APPROVED with actor/time). The repository performs
 * the approval transition and its single outbox enqueue in one transaction;
 * a retry on APPROVED is idempotent and adds no second outbox row.
 */
export async function approveAiDraft(
  repository: CommerceRepository,
  id: unknown,
  actor: unknown,
  now: Date = new Date(),
): Promise<DecideAiDraftResult> {
  if (typeof id !== 'string' || !isUuid(id)) {
    return failure('NOT_FOUND', MESSAGES.DRAFT_NOT_FOUND);
  }
  const approver = nonEmptyActor(actor);
  if (approver === null) {
    return failure('VALIDATION_ERROR', MESSAGES.ACTOR_REQUIRED);
  }
  try {
    const result = await repository.approveAiDraft(id, approver, now);
    if (!result.ok) {
      return result.reason === 'NOT_FOUND'
        ? failure('NOT_FOUND', MESSAGES.DRAFT_NOT_FOUND)
        : failure('ILLEGAL_STATE', MESSAGES.NOT_DRAFT);
    }
    return {
      ok: true,
      applied: result.applied,
      already: result.already,
      draft: toAiDraftView(result.draft, result.draft.facts.productName),
    };
  } catch {
    return failure('UNEXPECTED', MESSAGES.DECISION_FAILED);
  }
}

export async function rejectAiDraft(
  repository: CommerceRepository,
  id: unknown,
  actor: unknown,
  reason: unknown,
  now: Date = new Date(),
): Promise<DecideAiDraftResult> {
  if (typeof id !== 'string' || !isUuid(id)) {
    return failure('NOT_FOUND', MESSAGES.DRAFT_NOT_FOUND);
  }
  const reviewer = nonEmptyActor(actor);
  if (reviewer === null) {
    return failure('VALIDATION_ERROR', MESSAGES.ACTOR_REQUIRED);
  }
  const validated = validateAiRejectionReason(reason);
  if (!validated.ok) {
    return failure('VALIDATION_ERROR', validated.message);
  }
  try {
    const result = await repository.rejectAiDraft(id, reviewer, validated.value, now);
    if (!result.ok) {
      return result.reason === 'NOT_FOUND'
        ? failure('NOT_FOUND', MESSAGES.DRAFT_NOT_FOUND)
        : failure('ILLEGAL_STATE', MESSAGES.NOT_DRAFT);
    }
    return {
      ok: true,
      applied: result.applied,
      already: result.already,
      draft: toAiDraftView(result.draft, result.draft.facts.productName),
    };
  } catch {
    return failure('UNEXPECTED', MESSAGES.DECISION_FAILED);
  }
}

export const AI_DRAFT_REASON_MAX = AI_DRAFT_REJECTION_REASON_MAX;
