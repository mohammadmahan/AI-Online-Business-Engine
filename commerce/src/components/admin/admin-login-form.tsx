'use client';

import { useEffect, useRef, useState } from 'react';

import { focusFieldById } from '@/lib/form-focus';

import { buttonClass, inputClass, Field, Banner } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import { loginAction, quickLoginAction } from '@/server/actions/admin-auth';

/**
 * D-172 Phase 4 — the sign-in form.
 *
 * The password is never kept in component state after the request: it is cleared
 * on failure so a shoulder-surfed screen or a retained render cannot replay it.
 * Success navigates from the server action's `redirect`, so this component has
 * no "next" logic of its own.
 */
export function AdminLoginForm({
  next,
  quickLogin = false,
}: {
  next?: string;
  /** Local development only; the page decides (see `isQuickLoginAvailable`). */
  quickLogin?: boolean;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const focusTarget = useRef<string | null>(null);

  useEffect(() => {
    if (error !== null && !busy) {
      focusFieldById(focusTarget.current);
    }
  }, [error, busy]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    focusTarget.current =
      username.trim() === ''
        ? 'admin-username'
        : password === ''
          ? 'admin-password'
          : 'admin-login-error';
    try {
      const result = await loginAction({ username, password, next });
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

  async function quickLoginSubmit() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    focusTarget.current = username.trim() === '' ? 'admin-username' : 'admin-login-error';
    try {
      const result = await quickLoginAction();
      if (!result.ok) {
        setError(result.message);
      }
    } catch {
      setError('ورود انجام نشد؛ دوباره تلاش کنید.');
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
        <div id="admin-login-error" tabIndex={-1}>
          <Banner tone="danger" title="ورود انجام نشد">
            {error}
          </Banner>
        </div>
      )}

      <Field label="نام کاربری" htmlFor="admin-username" required>
        <input
          id="admin-username"
          name="username"
          className={inputClass}
          dir="ltr"
          autoComplete="username"
          value={username}
          aria-invalid={error !== null ? true : undefined}
          aria-describedby={error !== null ? 'admin-login-error' : undefined}
          onChange={(event) => setUsername(event.target.value)}
        />
      </Field>

      <Field label="گذرواژه" htmlFor="admin-password" required>
        <input
          id="admin-password"
          name="password"
          type="password"
          className={inputClass}
          dir="ltr"
          autoComplete="current-password"
          value={password}
          aria-invalid={error !== null ? true : undefined}
          aria-describedby={error !== null ? 'admin-login-error' : undefined}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>

      <div className="flex flex-col gap-2 border-t border-edge pt-4 sm:flex-row sm:items-center sm:gap-3">
        <button type="submit" className={cn(buttonClass.primary, 'max-sm:w-full')} disabled={busy}>
          {busy ? 'در حال بررسی…' : 'ورود'}
        </button>
        <span className="text-cp-caption leading-relaxed text-ink-muted">
          نشست پس از ۸ ساعت منقضی می‌شود.
        </span>
      </div>

      {quickLogin ? (
        <button
          type="button"
          className={`${buttonClass.neutral} w-full justify-center border-dashed`}
          disabled={busy}
          onClick={() => void quickLoginSubmit()}
        >
          ورود سریع به عنوان مدیر (توسعه)
        </button>
      ) : null}
    </form>
  );
}
