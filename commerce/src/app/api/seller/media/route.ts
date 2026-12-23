import { getSellerSession } from '@/server/auth/seller-request';
import { handleMediaUploadRequest } from '@/server/media/upload';

/**
 * D-205 Phase 1 — seller media upload edge (`POST /api/seller/media`).
 *
 * The seller panel reuses the EXISTING local media pipeline unchanged: this
 * route is a shim like `/api/admin/media`, calling the same
 * `handleMediaUploadRequest` (same magic-byte gate, same 5 MiB cap, same
 * content-addressed local store, same local-only/production guard). The only
 * new part is its own authentication: a verified ACTIVE seller session, NOT
 * the admin session — the proxy already refuses an anonymous `/api/seller/**`
 * request and the handler states the same requirement again, so the route is
 * safe even if its path is ever excluded from the proxy matcher.
 *
 * `runtime = 'nodejs'` (the adapter uses Node crypto / the filesystem) and
 * `dynamic = 'force-dynamic'` (the guard reads the session and environment at
 * call time). No GET export: an upload is a state change.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  if ((await getSellerSession()) === null) {
    return Response.json(
      {
        ok: false,
        code: 'SELLER_UNAUTHORIZED',
        message: 'برای بارگذاری تصویر ابتدا وارد پنل فروشنده شوید.',
      },
      { status: 401 },
    );
  }
  return handleMediaUploadRequest(request);
}
