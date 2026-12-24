'use client';

/**
 * D-197 Phase 2 — "start a draft" form for the social workspace.
 *
 * Two choices only: the product and the channel. Everything else (the text, the
 * hashtags, the SEO block) is seeded from the deterministic mock renderer and
 * then edited in the draft itself, so the form cannot become a second, hidden
 * place where social copy is written.
 *
 * The list is server-rendered data passed down, so this component holds no
 * database client and can be rendered in a test.
 */

import { useState } from 'react';

import Link from 'next/link';

import {
  SOCIAL_DRAFT_CHANNELS,
  SOCIAL_DRAFT_CHANNEL_LABELS,
  type SocialDraftChannel,
} from '@/lib/social-draft';
import { buttonClass, compactInputClass } from '@/components/ui/primitives';
import { createSocialDraftAction } from '@/server/actions/social-drafts';
import { cn } from '@/lib/utils';

export interface SocialDraftProductOption {
  id: string;
  title: string;
  slug: string;
}

type FormState = { kind: 'idle' } | { kind: 'busy' } | { kind: 'error'; message: string };

export const DRAFT_CREATE_LABEL = 'ساخت پیش‌نویس';

/**
 * The channel-specific state of one product, from the drafts that already exist.
 *
 * `takenChannels[productId]` is the set of channels this product already has a
 * draft on. The rule is one draft per (product, channel), so the selector marks
 * the pair rather than the whole product: a product with a Telegram draft must
 * still be startable on Instagram.
 */
export function draftOptionState(
  productId: string,
  channel: SocialDraftChannel,
  takenChannels: Record<string, readonly string[]>,
): { taken: boolean; takenChannels: readonly string[] } {
  const taken = takenChannels[productId] ?? [];
  return { taken: taken.includes(channel), takenChannels: taken };
}

/** The first product that is still free for this channel, or the first one. */
export function firstAvailableProduct(
  products: readonly SocialDraftProductOption[],
  channel: SocialDraftChannel,
  takenChannels: Record<string, readonly string[]>,
): string {
  const free = products.find(
    (product) => !draftOptionState(product.id, channel, takenChannels).taken,
  );
  return (free ?? products[0])?.id ?? '';
}

export function SocialDraftCreateForm({
  products,
  takenChannels = {},
}: {
  products: SocialDraftProductOption[];
  takenChannels?: Record<string, readonly string[]>;
}) {
  const [productId, setProductId] = useState(() =>
    firstAvailableProduct(products, 'TELEGRAM', takenChannels),
  );
  const [channel, setChannel] = useState<SocialDraftChannel>('TELEGRAM');
  const [state, setState] = useState<FormState>({ kind: 'idle' });
  /**
   * Where to go after a successful create.
   *
   * Rendered as a link rather than pushed from the handler: `useRouter` needs a
   * mounted app router, which made this component impossible to render in the
   * unit suite. The operator gets an explicit "open the draft" step instead of a
   * surprise navigation.
   */
  const [createdId, setCreatedId] = useState<string | null>(null);

  const current = draftOptionState(productId, channel, takenChannels);

  async function submit() {
    setState({ kind: 'busy' });
    try {
      const result = await createSocialDraftAction({ productId, channel });
      if (!result.ok) {
        setState({ kind: 'error', message: result.message });
        return;
      }
      setState({ kind: 'idle' });
      setCreatedId(result.data.id);
    } catch {
      setState({ kind: 'error', message: 'ارتباط با سرور برقرار نشد.' });
    }
  }

  if (products.length === 0) {
    return (
      <p className="text-cp-caption leading-relaxed text-ink-muted" data-draft-create-empty>
        هنوز محصولی برای ساخت پیش‌نویس نیست؛ ابتدا یک محصول بسازید.
      </p>
    );
  }

  return (
    <div className="grid gap-3" data-testid="social-draft-create">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid min-w-0 flex-1 gap-1.5 text-cp-label font-semibold text-ink sm:min-w-56 sm:flex-none">
          محصول
          <select
            className={cn(compactInputClass, 'cp-code max-sm:h-12')}
            value={productId}
            onChange={(event) => setProductId(event.target.value)}
            data-draft-create-product
          >
            {products.map((product) => {
              const option = draftOptionState(product.id, channel, takenChannels);
              return (
                <option
                  key={product.id}
                  value={product.id}
                  disabled={option.taken}
                  data-draft-option-taken={option.taken ? 'true' : 'false'}
                >
                  {product.title}
                  {option.taken
                    ? ` — پیش‌نویس ${SOCIAL_DRAFT_CHANNEL_LABELS[channel]} دارد`
                    : ''}
                </option>
              );
            })}
          </select>
        </label>
        <label className="grid min-w-0 flex-1 gap-1.5 text-cp-label font-semibold text-ink sm:flex-none">
          کانال
          <select
            className={cn(compactInputClass, 'cp-code max-sm:h-12')}
            value={channel}
            onChange={(event) => {
              const next = event.target.value as SocialDraftChannel;
              setChannel(next);
              setState({ kind: 'idle' });
              // Move to a product that is still free for the new channel, so the
              // form cannot sit on a blocked pair while the button looks ready.
              if (draftOptionState(productId, next, takenChannels).taken) {
                setProductId(firstAvailableProduct(products, next, takenChannels));
              }
            }}
            data-draft-create-channel
          >
            {SOCIAL_DRAFT_CHANNELS.map((value) => (
              <option key={value} value={value}>
                {SOCIAL_DRAFT_CHANNEL_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={cn(buttonClass.primary, 'max-sm:w-full')}
          onClick={() => void submit()}
          disabled={state.kind === 'busy' || productId === '' || current.taken}
          data-draft-create-submit
        >
          {state.kind === 'busy' ? 'در حال ساخت…' : DRAFT_CREATE_LABEL}
        </button>
      </div>
      {createdId !== null ? (
        <p className="flex flex-wrap items-center gap-1 text-cp-caption text-success-ink" role="status" data-draft-create-created>
          پیش‌نویس ساخته شد.{' '}
          <Link
            className="inline-flex min-h-12 items-center px-1 font-semibold text-ink underline underline-offset-4"
            href={`/admin/social/${createdId}`}
          >
            بازکردن پیش‌نویس
          </Link>
        </p>
      ) : null}
      {current.taken ? (
        <p className="text-cp-caption text-warning-ink" data-draft-create-taken>
          برای این محصول در {SOCIAL_DRAFT_CHANNEL_LABELS[channel]} از قبل پیش‌نویس دارید؛
          همان را از فهرست پایین باز کنید یا کانال دیگری انتخاب کنید.
        </p>
      ) : null}
      {state.kind === 'error' ? (
        <p className="text-cp-caption text-danger-ink" role="status" data-draft-create-error>
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
