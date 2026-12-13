import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';

import { buildIdempotencyKey } from '@/lib/social-schedule';
import { validProductPayload } from '@/lib/validation.fixtures';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import { createProduct } from '@/server/services/products';
import { handleSocialJobDispatchRequest } from '@/server/social-jobs/dispatch-endpoint';

/**
 * D-197 Phase 2 — the operator endpoint, with an injected repository and
 * dispatcher. No database, no token in the environment and no send.
 */

const TOKEN = 'test-social-jobs-token';
const NOW = new Date('2026-12-13T09:00:00.000Z');
const DUE = new Date('2026-12-13T08:00:00.000Z');

function request(authorization?: string): Request {
  return new Request('http://127.0.0.1/api/internal/social-jobs/dispatch', {
    method: 'POST',
    headers: authorization === undefined ? {} : { authorization },
  });
}

async function dueRepository(): Promise<{ repository: CommerceRepository; jobId: string }> {
  const repository = createMemoryRepository();
  const slug = `social-endpoint-${randomUUID()}`;
  const payload = validProductPayload({
    slug,
    variants: validProductPayload().variants.map((variant, index) => ({
      ...variant,
      sku: `${slug}-${index}`,
    })),
  });
  const created = await createProduct(repository, payload, {
    NODE_ENV: 'development',
    MEDIA_PROVIDER: 'local',
    MEDIA_LOCAL_DIR: '/tmp/commerce-social-endpoint-test',
  });
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error('fixture product was refused');

  const id = randomUUID();
  await repository.createSocialPublishJob({
    id,
    productId: created.productId,
    channel: 'TELEGRAM',
    scheduledAt: DUE,
    repeatCount: 1,
    intervalHours: null,
    idempotencyKey: buildIdempotencyKey(id, 1, DUE),
  });
  return { repository, jobId: id };
}

describe('handleSocialJobDispatchRequest', () => {
  it('refuses with 503 when no token is configured, claiming nothing', async () => {
    const { repository } = await dueRepository();
    let calls = 0;
    const response = await handleSocialJobDispatchRequest(request(), {
      token: '',
      getRepository: () => repository,
      dispatcher: async () => {
        calls += 1;
        return { status: 'PUBLISHED' };
      },
    });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, 'SOCIAL_DISPATCH_NOT_CONFIGURED');
    assert.equal(calls, 0);
  });

  it('refuses a wrong bearer with 401', async () => {
    const { repository } = await dueRepository();
    const response = await handleSocialJobDispatchRequest(request('Bearer wrong'), {
      token: TOKEN,
      getRepository: () => repository,
      dispatcher: async () => ({ status: 'PUBLISHED' }),
    });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).code, 'UNAUTHORIZED');
  });

  it('refuses with 503 when the database is not configured', async () => {
    const response = await handleSocialJobDispatchRequest(request(`Bearer ${TOKEN}`), {
      token: TOKEN,
      getRepository: () => null,
    });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, 'DB_NOT_CONFIGURED');
  });

  it('drains one batch and reports counts only', async () => {
    const { repository, jobId } = await dueRepository();
    const response = await handleSocialJobDispatchRequest(request(`Bearer ${TOKEN}`), {
      token: TOKEN,
      getRepository: () => repository,
      dispatcher: async () => ({ status: 'PUBLISHED' }),
      now: () => NOW,
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.report.claimed, 1);
    assert.equal(body.report.completed, 1);
    assert.equal(JSON.stringify(body).includes(TOKEN), false);
    assert.equal((await repository.getSocialPublishJob(jobId))?.status, 'COMPLETED');
    assert.equal(response.headers.get('cache-control'), 'no-store');
  });
});
