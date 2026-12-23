import { SELLER_REQUIRED_MESSAGE } from './seller-auth';
import { getSellerSession, type SellerSession } from './seller-request';
import type { CommerceActionResult } from '../db-context';
import { withRepository } from '../db-context';
import type { CommerceRepository } from '../repository';

/**
 * D-205 Phase 2 — the repository gate every SELLER Server Action goes through.
 *
 * Mirrors `withAdminRepository`: the proxy already refuses an anonymous
 * `/seller/**` request, but a Server Action is a global URL, so the seller's
 * identity (and its `ACTIVE` status) is re-checked HERE and handed to the
 * callback as `session`. Every seller write therefore derives the seller id
 * from the verified session — never from an argument the browser sent.
 */
export async function withSellerRepository<T>(
  fn: (repository: CommerceRepository, session: SellerSession) => Promise<CommerceActionResult<T>>,
): Promise<CommerceActionResult<T>> {
  const session = await getSellerSession();
  if (session === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: SELLER_REQUIRED_MESSAGE };
  }
  return withRepository((repository) => fn(repository, session));
}
