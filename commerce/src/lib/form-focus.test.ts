import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CREATE_FIELD_IDS } from '@/components/admin/product-ingestion-form';
import { EDIT_FIELD_IDS } from '@/components/admin/product-edit-form';
import { firstInvalidFieldId, focusFieldById } from '@/lib/form-focus';

/**
 * D-198 Milestone 3 (E-05, E-07) — a refusal names CONTRACT fields, while focus
 * needs a DOM id. The table walk and the "nothing to restore" answers are the
 * part that can be pinned without a DOM; the browser check proves the rest.
 */

describe('form focus after a refusal', () => {
  it('focuses the first refused field the form actually renders', () => {
    const id = firstInvalidFieldId(
      [
        { field: 'variants', message: 'حداقل یک ترکیب لازم است.' },
        { field: 'basePrice', message: 'قیمت پایه الزامی است.' },
        { field: 'title', message: 'عنوان الزامی است.' },
      ],
      EDIT_FIELD_IDS,
    );
    assert.equal(id, 'edit-base-price');
  });

  it('ignores refusals with no input of their own', () => {
    assert.equal(
      firstInvalidFieldId([{ field: 'images', message: 'فقط یک تصویر اصلی.' }], EDIT_FIELD_IDS),
      null,
    );
    assert.equal(firstInvalidFieldId([], CREATE_FIELD_IDS), null);
  });

  it('maps every contract field the edit form validates', () => {
    for (const field of [
      'title',
      'slug',
      'categoryId',
      'status',
      'basePrice',
      'discountPrice',
      'fabricType',
      'season',
      'descriptionRaw',
      'metaDescription',
      'careInstructions',
    ]) {
      assert.ok(EDIT_FIELD_IDS[field], `${field} must map to an input id`);
    }
  });

  it('maps the create form fields, and leaves matrix/media to their own cards', () => {
    for (const field of [
      'title',
      'slug',
      'categoryId',
      'status',
      'basePrice',
      'discountPrice',
      'fabricType',
      'season',
      'descriptionRaw',
      'careInstructions',
    ]) {
      assert.ok(CREATE_FIELD_IDS[field], `${field} must map to an input id`);
    }
    assert.equal(CREATE_FIELD_IDS.variants, undefined);
    assert.equal(CREATE_FIELD_IDS.images, undefined);
  });

  it('does not claim to have focused anything without a DOM', () => {
    assert.equal(focusFieldById(null), false);
    assert.equal(focusFieldById('edit-title', { getElementById: () => null }), false);
  });
});
