import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

/**
 * D-197 Phase 4 — the `/admin/social` workspace is the only normal approval
 * and publishing surface. The product edit page must not mount the older
 * immediate-publish panel that could stage and dispatch both channels outside
 * the draft/revision/bundle model.
 */
describe('product edit page — social publishing lives in the workspace', () => {
  const page = readFileSync(
    resolve(process.cwd(), 'src/app/admin/products/[id]/edit/page.tsx'),
    'utf8',
  );

  it('does not import or render the legacy SocialPublishPanel', () => {
    assert.doesNotMatch(
      page,
      /from ['"]@\/components\/admin\/social-publish-panel['"]/,
    );
    assert.doesNotMatch(page, /<SocialPublishPanel\b/);
    assert.doesNotMatch(page, /social-publish-panel/);
  });

  it('does not read the product gallery for a removed publish panel', () => {
    assert.doesNotMatch(page, /getProductImageEditor/);
    assert.doesNotMatch(page, /publishImages/);
  });

  it('keeps the product edit form and the copy-preview brief', () => {
    assert.match(page, /<ProductEditForm\b/);
    assert.match(page, /rememberCurrentCopyBrief/);
  });
});
