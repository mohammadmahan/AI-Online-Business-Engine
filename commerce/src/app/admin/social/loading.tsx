import { Card } from '@/components/ui/primitives';

/**
 * D-197 Phase 3 — the social workspace's loading frame.
 *
 * Both routes read the drafts, the products and a page of jobs before they can
 * render, so a cold navigation used to be a blank wait with no shape to it. This
 * is a skeleton of the page the merchant is about to get — the delivery banner,
 * the create card and the list — not a spinner, so the layout does not jump.
 */
export default function SocialWorkspaceLoading() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-live="polite" data-social-loading>
      <p className="text-cp-caption text-ink-muted">در حال بارگذاری کارگاه انتشار…</p>

      <div className="rounded-cp border border-edge bg-surface-muted p-3">
        <span className="block h-4 w-2/3 rounded bg-canvas" />
      </div>

      <Card>
        <div className="grid gap-3">
          <span className="block h-5 w-40 rounded bg-surface-muted" />
          <div className="flex flex-wrap gap-2">
            <span className="block h-10 w-56 rounded-lg bg-surface-muted" />
            <span className="block h-10 w-32 rounded-lg bg-surface-muted" />
            <span className="block h-10 w-32 rounded-lg bg-surface-muted" />
          </div>
        </div>
      </Card>

      <Card>
        <div className="grid gap-2">
          <span className="block h-5 w-32 rounded bg-surface-muted" />
          {[0, 1].map((row) => (
            <div
              key={row}
              className="grid gap-2 rounded-cp border border-edge bg-surface-muted p-3"
            >
              <span className="block h-4 w-1/2 rounded bg-canvas" />
              <span className="block h-3 w-2/3 rounded bg-canvas" />
              <span className="block h-3 w-1/3 rounded bg-canvas" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
