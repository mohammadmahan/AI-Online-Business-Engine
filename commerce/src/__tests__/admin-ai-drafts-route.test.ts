import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { PANEL_SECTIONS } from '@/components/admin/admin-nav';
import {
  createAdminSessionToken,
  decideAdminAccess,
  hashAdminPassword,
  type AdminAuthConfig,
} from '@/server/auth/admin-auth';
import { isSellerPath } from '@/server/auth/seller-auth';

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const PAGE = source('src/app/admin/ai-drafts/page.tsx');
const PANEL = source('src/components/admin/ai-drafts-panel.tsx');
const PROXY = source('src/proxy.ts');

const SECRET = 'b'.repeat(48);
const CONFIG: AdminAuthConfig = {
  username: 'owner',
  passwordHash: hashAdminPassword('batch5b-ui-password', Buffer.from('00112233445566778899aabbccddeeff', 'hex')),
  sessionSecret: SECRET,
};

describe('admin AI drafts route — auth through the existing admin guard', () => {
  it('is under /admin/** and not a seller path', () => {
    assert.equal(isSellerPath('/admin/ai-drafts'), false);
    assert.match(PROXY, /'\/admin\/:path\*'/);
  });

  it('denies an unauthenticated visitor through decideAdminAccess', () => {
    const state = { configured: true as const, config: CONFIG };
    assert.deepEqual(
      decideAdminAccess({
        pathname: '/admin/ai-drafts',
        search: '?product=abc',
        sessionToken: undefined,
        state,
      }),
      { action: 'login', next: '/admin/ai-drafts?product=abc' },
    );
    assert.deepEqual(
      decideAdminAccess({ pathname: '/admin/ai-drafts', state: { configured: false, problem: 'ABSENT' } }),
      { action: 'misconfigured', problem: 'ABSENT' },
    );
  });

  it('allows a valid admin session and rejects a tampered one', () => {
    const state = { configured: true as const, config: CONFIG };
    const { token } = createAdminSessionToken(CONFIG, { now: 1_800_000_000_000 });
    assert.equal(
      decideAdminAccess({
        pathname: '/admin/ai-drafts',
        sessionToken: token,
        state,
        now: 1_800_000_000_001,
      }).action,
      'allow',
    );
    assert.equal(
      decideAdminAccess({
        pathname: '/admin/ai-drafts',
        sessionToken: `${token}x`,
        state,
        now: 1_800_000_000_001,
      }).action,
      'login',
    );
  });
});

describe('admin AI drafts route — UI wiring and scope', () => {
  it('is linked in the admin navigation and server-rendered', () => {
    const items = PANEL_SECTIONS.flatMap((section) => section.items);
    assert.equal(items.some((item) => item.href === '/admin/ai-drafts'), true);
    assert.match(PAGE, /export const dynamic = 'force-dynamic'/);
    assert.match(PAGE, /export const metadata/);
    assert.match(PAGE, /<PageHeader/);
    assert.match(PAGE, /<AiDraftProductPicker/);
    assert.match(PAGE, /<AiDraftsPanel/);
  });

  it('never imports a publication, scheduling, dispatch or channel path', () => {
    for (const text of [PAGE, PANEL]) {
      assert.doesNotMatch(text, /social-publish|social-schedule|dispatch|createSocialPublishJob|queueSocialPosts/);
      assert.doesNotMatch(text, /runSocialPublish|scheduleSocialDraft/);
    }
    assert.equal(/انتخاب کانال|کانال انتشار|زمان‌بندی|ارسال/.test(PANEL), false);
    assert.match(PANEL, /data-ai-draft-approve/);
    assert.match(PANEL, /data-ai-draft-reject/);
    assert.match(PANEL, /data-ai-draft-create/);
  });

  it('keeps narrow-width safety and accessible labels in source', () => {
    for (const text of [PAGE, PANEL]) {
      assert.match(text, /min-w-0/);
    }
    assert.match(PANEL, /break-words/);
    assert.match(PANEL, /whitespace-pre-wrap/);
    assert.match(PANEL, /<label|label=/);
    assert.match(PANEL, /aria-describedby=\{headingId\}/);
    assert.match(PANEL, /type="submit"/);
    assert.match(PANEL, /type="button"/);
  });
});
