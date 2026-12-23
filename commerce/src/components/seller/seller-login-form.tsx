'use client';

import { useState } from 'react';

import { Banner, Field, buttonClass, inputClass } from '@/components/ui/primitives';
import { sellerLoginAction } from '@/server/actions/seller-auth';

/**
 * D-205 Phase 0 — the seller sign-in form (mobile first).
 *
 * The plan's mobile rules are applied literally: ONE column, the label above
 * the field, a full-width primary button at the bottom of the form, and every
 * control at least 48px high (`min-h-12`; the shared `cp-target` floor is 44px,
 * and the seller panel's own floor is 48px). The phone field opens the numeric
 * keyboard (`type="tel"` / `inputMode="tel"`).
 *
 * The password is never kept in component state after the request: it is
 * cleared on failure so a shoulder-surfed screen cannot replay it. Success
 * navigates from the server action's own `redirect`, so this form has no
 * "next" logic of its own.
 */
export function SellerLoginForm({ next }: { next?: string }) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await sellerLoginAction({ phone, password, next });
      if (!result.ok) {
        setError(result.message);
        setPassword('');
      }
    } catch {
      // A server action that redirected throws a control-flow signal in some
      // runtimes; a real failure still has to be visible rather than silent.
      setError('ورود انجام نشد؛ دوباره تلاش کنید.');
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      method="post"
      className="flex flex-col gap-4"
      onSubmit={(event) => void submit(event)}
    >
      {error === null ? null : (
        <Banner tone="danger" title="ورود انجام نشد">
          {error}
        </Banner>
      )}

      <Field label="شمارهٔ موبایل" htmlFor="seller-phone" required>
        <input
          id="seller-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          className={`${inputClass} min-h-12`}
          dir="ltr"
          autoComplete="tel"
          placeholder="09120000000"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
      </Field>

      <Field label="گذرواژه" htmlFor="seller-password" required>
        <input
          id="seller-password"
          name="password"
          type="password"
          className={`${inputClass} min-h-12`}
          dir="ltr"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>

      <button
        type="submit"
        className={`${buttonClass.primary} min-h-12 w-full`}
        disabled={busy}
      >
        {busy ? 'در حال بررسی…' : 'ورود'}
      </button>

      <p className="text-cp-caption leading-5 text-ink-muted">
        نشست فروشنده پس از ۷ روز منقضی می‌شود.
      </p>
    </form>
  );
}
