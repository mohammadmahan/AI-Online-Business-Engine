import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

/**
 * D-197 Phase 3/4 — the draft page's queue must receive the stored delivery
 * mode. Dropping it here made a completed mock look like an old row with an
 * unrecorded mode («نامشخص») even though the index history and the queue
 * component both knew how to label it «ثبت آزمایشی».
 */
describe('social draft page — queue delivery mode wiring', () => {
  const page = readFileSync(
    resolve(process.cwd(), 'src/app/admin/social/[id]/page.tsx'),
    'utf8',
  );

  it('forwards deliveryMode from the stored job to the queue row', () => {
    assert.match(page, /deliveryMode:\s*job\.deliveryMode/);
  });
});
