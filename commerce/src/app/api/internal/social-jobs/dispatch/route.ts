import { handleSocialJobDispatchRequest } from '@/server/social-jobs/dispatch-endpoint';

/**
 * D-197 Phase 2 — `POST /api/internal/social-jobs/dispatch`.
 *
 * A thin shim, like the notification dispatch route: the verdict logic lives in
 * `@/server/social-jobs/dispatch-endpoint`, where it is tested with an injected
 * repository, dispatcher, clock and token and no database at all.
 *
 * `force-dynamic` because the handler reads its token and connection at CALL
 * time; `nodejs` because the queue speaks SQL through `pg`. No `GET`: a run is
 * a state change, so nothing can be triggered by opening a link.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handleSocialJobDispatchRequest(request);
}
