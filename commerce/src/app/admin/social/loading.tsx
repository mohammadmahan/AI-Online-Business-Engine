import { AdminLoading } from '@/components/admin/admin-loading';

/**
 * D-197 Phase 3 — the social workspace's loading frame, now the shared admin
 * skeleton. `data-social-loading` stays as the wiring hook.
 */
export default function SocialWorkspaceLoading() {
  return (
    <div data-social-loading aria-busy="true">
      <AdminLoading label="در حال بارگذاری کارگاه انتشار…" variant="list" />
    </div>
  );
}
