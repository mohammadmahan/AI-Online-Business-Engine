'use client';

import { useEffect, useRef, useState } from 'react';

import { focusFieldById } from '@/lib/form-focus';

import { Banner, Field, buttonClass, inputClass } from '@/components/ui/primitives';
import { sellerDevLoginAction, sellerLoginAction } from '@/server/actions/seller-auth';

/**
 * D-205 Phase 0 — the seller sign-in form (mobile first).
 *
 * The plan's mobile rules are applied literally: ONE column, the label above
 * the field, a full-width primary button at the bottom of the form, and every
 * control at least 48px high (`min-h-12 seller-target`; the shared `cp-target` floor is 44px,
 * and the seller panel's own floor is 48px). The phone field opens the numeric
 * keyboard (`type="tel"` / `inputMode="tel"`).
 *
 * The password is never kept in component state after the request: it is
 * cleared on failure so a shoulder-surfed screen cannot replay it. Success
 * navigates from the server action's own `redirect`, so this form has no
 * "next" logic of its own.
 *
 * D-205 Phase 1 adds the LOCAL DEVELOPMENT ONLY quick-login button below the
 * normal login button. `devLogin` is computed on the SERVER (all four gates:
 * NODE_ENV=development, SELLER_DEV_LOGIN_ENABLED=true, the exact local harness
 * DATABASE_URL and a configured SELLER_DEV_LOGIN_ID) — when false the button
 * is not rendered at all. The click calls a no-argument server action that
 * re-checks every gate and mints the normal signed seller cookie server-side;
 * this component never sets or reads a session itself and never sends a
 * seller id.
 */
export function SellerLoginForm({
  next,
  devLogin = false,
}: {
  next?: string;
  /** Server-computed: true only when every quick-login gate passes. */
  devLogin?: boolean;
}) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const focusTarget = useRef<string | null>(null);

  useEffect(() => {
    if (error !== null && !busy) {
      focusFieldById(focusTarget.current);
    }
  }, [error, busy]);

  async function devSubmit() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    focusTarget.current = phone.trim() === '' ? 'seller-phone' : 'seller-login-error';
    try {
      const result = await sellerDevLoginAction();
      if (!result.ok) {
        setError(result.message);
      }
    } catch {
      setError('ورود سریع انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    focusTarget.current =
      phone.trim() === ''
        ? 'seller-phone'
        : password === ''
          ? 'seller-password'
          : 'seller-login-error';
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
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => void submit(event)}
    >
      {error === null ? null : (
        <div id="seller-login-error" tabIndex={-1}>
          <Banner tone="danger" title="ورود انجام نشد">
            {error}
          </Banner>
        </div>
      )}

      <Field label="شمارهٔ موبایل" htmlFor="seller-phone" required>
        <input
          id="seller-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          className={`${inputClass} min-h-12 seller-target`}
          dir="ltr"
          autoComplete="tel"
          placeholder="09120000000"
          value={phone}
          aria-invalid={error !== null ? true : undefined}
          aria-describedby={error !== null ? 'seller-login-error' : undefined}
          onChange={(event) => setPhone(event.target.value)}
        />
      </Field>

      <Field label="گذرواژه" htmlFor="seller-password" required>
        <input
          id="seller-password"
          name="password"
          type="password"
          className={`${inputClass} min-h-12 seller-target`}
          dir="ltr"
          autoComplete="current-password"
          value={password}
          aria-invalid={error !== null ? true : undefined}
          aria-describedby={error !== null ? 'seller-login-error' : undefined}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>

      <button
        type="submit"
        className={`${buttonClass.primary} min-h-12 seller-target w-full`}
        disabled={busy}
      >
        {busy ? 'در حال بررسی…' : 'ورود'}
      </button>

      {devLogin ? (
        <button
          type="button"
          className={`${buttonClass.secondary} min-h-12 seller-target w-full border-dashed`}
          disabled={busy}
          onClick={() => void devSubmit()}
        >
          ورود سریع (فقط محیط توسعه)
        </button>
      ) : null}

      <p className="text-cp-caption leading-6 text-ink-muted">
        نشست فروشنده پس از ۷ روز منقضی می‌شود.
      </p>
    </form>
  );
}
