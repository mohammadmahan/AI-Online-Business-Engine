import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { quickLoginAction } from '@/server/actions/admin-auth';

const DISABLED_MESSAGE = 'ورود سریع فقط در محیط توسعه فعال است.';

/**
 * The original development-only quick-login action (commit 10f7507) must refuse
 * before touching the cookie jar whenever NODE_ENV is not exactly development.
 * This complements the existing predicate and login-form rendering tests.
 */
describe('quick login action — local development boundary', () => {
  it('refuses production, test and unset NODE_ENV without creating a session', async () => {
    const previous = process.env.NODE_ENV;
    try {
      for (const value of ['production', 'test', '']) {
        Reflect.set(process.env, 'NODE_ENV', value);
        assert.deepEqual(await quickLoginAction(), {
          ok: false,
          message: DISABLED_MESSAGE,
        });
      }
      Reflect.deleteProperty(process.env, 'NODE_ENV');
      assert.deepEqual(await quickLoginAction(), {
        ok: false,
        message: DISABLED_MESSAGE,
      });
    } finally {
      if (previous === undefined) {
        Reflect.deleteProperty(process.env, 'NODE_ENV');
      } else {
        Reflect.set(process.env, 'NODE_ENV', previous);
      }
    }
  });
});
