import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

/**
 * D-198 Milestone 3 (E-05, E-08) — the JSX contracts this repo cannot exercise
 * under `node --test` (no DOM, no React renderer).
 *
 * These are STRUCTURAL assertions on the two components, in the same spirit as
 * `__tests__/storefront-theme.test.ts`: the behaviour itself is proven by the
 * browser check, but a refactor that drops the form element, the field
 * association or the confirmation's Escape handling must fail here first.
 */

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

const INGESTION = source('src/components/admin/product-ingestion-form.tsx');
const COPY_PREVIEW = source('src/components/admin/copy-preview-panel.tsx');

describe('E-05 — the create form is a form', () => {
  it('wraps its fields in a real form that refuses natively', () => {
    assert.match(INGESTION, /<form[\s\S]*noValidate[\s\S]*onSubmit=/);
    assert.match(INGESTION, /<\/form>/);
  });

  it('submits with a submit button, so Enter in a field works', () => {
    assert.match(INGESTION, /<button type="submit" className=\{buttonClass\.primary\}/);
    assert.doesNotMatch(INGESTION, /onClick=\{\(\) => void submit\(\)\}/);
  });

  it('marks each refused field where it is, with a linked message', () => {
    for (const field of ['title', 'slug', 'basePrice', 'descriptionRaw']) {
      assert.match(INGESTION, new RegExp(`\\.\\.\\.a11yFor\\('${field}'\\)\\.inputProps`));
      assert.match(INGESTION, new RegExp(`errorId="${field}-error"`));
    }
  });

  it('announces the refusals that own no input in their own card', () => {
    for (const field of ['variants', 'images', 'spinFrames']) {
      assert.match(INGESTION, new RegExp(`id="${field}-error"`));
    }
  });
});

describe('E-08 — the unsaved-edit confirmation is operable', () => {
  it('states that it is not modal instead of leaving aria-modal absent', () => {
    assert.match(COPY_PREVIEW, /role="alertdialog"[\s\S]{0,80}aria-modal="false"/);
  });

  it('moves focus into the confirmation and dismisses on Escape', () => {
    assert.match(COPY_PREVIEW, /data-apply-confirm-cancel\]'\)\?\.focus\(\)/);
    assert.match(COPY_PREVIEW, /event\.key !== 'Escape'/);
  });

  it('returns focus to the apply button it replaced', () => {
    assert.match(COPY_PREVIEW, /ref=\{applyButtonRef\}/);
    assert.match(COPY_PREVIEW, /opener\.isConnected[\s\S]{0,40}opener\.focus\(\)/);
  });
});
