import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  SPIN_FRAME_HEIGHT,
  SPIN_FRAME_WIDTH,
  SPIN_UPLOAD_MAX_FRAMES,
  SPIN_UPLOAD_MIN_FRAMES,
  orderSpinFiles,
  sanitizeSpinSlug,
  spinFrameFileName,
  spinFramePublicUrl,
  spinFrameStoragePath,
  validateSpinAspect,
  validateSpinFrameCount,
  validateSpinFrameReferences,
} from '@/lib/spin-upload';

describe('spin upload contract — count limits', () => {
  it('accepts 12 through 36 frames and refuses out-of-range counts', () => {
    assert.equal(SPIN_UPLOAD_MIN_FRAMES, 12);
    assert.equal(SPIN_UPLOAD_MAX_FRAMES, 36);
    assert.equal(validateSpinFrameCount(12).ok, true);
    assert.equal(validateSpinFrameCount(24).ok, true);
    assert.equal(validateSpinFrameCount(36).ok, true);

    for (const bad of [0, 1, 11, 37, 48, 12.5, Number.NaN]) {
      const result = validateSpinFrameCount(bad);
      assert.equal(result.ok, false, String(bad));
      if (!result.ok) {
        assert.match(result.message, /12/);
        assert.match(result.message, /36/);
      }
    }
  });
});

describe('spin upload contract — ordering', () => {
  it('orders by filename with numeric awareness regardless of upload order', () => {
    const files = [
      { name: 'frame-10.jpg' },
      { name: 'frame-2.jpg' },
      { name: 'frame-01.jpg' },
      { name: 'Frame-3.jpg' },
    ];
    assert.deepEqual(
      orderSpinFiles(files).map((file) => file.name),
      ['frame-01.jpg', 'frame-2.jpg', 'Frame-3.jpg', 'frame-10.jpg'],
    );
  });

  it('keeps duplicate names in upload order (stable)', () => {
    const files = [
      { name: 'scan.jpg', id: 'first' },
      { name: 'scan.jpg', id: 'second' },
    ];
    assert.deepEqual(
      orderSpinFiles(files).map((file) => file.id),
      ['first', 'second'],
    );
  });
});

describe('spin upload contract — 4:5 aspect ratio', () => {
  it('accepts exact and near-4:5 frames', () => {
    assert.equal(validateSpinAspect(1200, 1500).ok, true);
    assert.equal(validateSpinAspect(400, 500).ok, true);
    // 2% drift stays inside the tolerance.
    assert.equal(validateSpinAspect(1206, 1500).ok, true);
  });

  it('refuses non-4:5 frames with a bilingual, file-named message', () => {
    for (const [width, height] of [
      [1000, 1000],
      [1200, 1200],
      [1600, 1200],
      [900, 1500],
    ] as const) {
      const result = validateSpinAspect(width, height, 'frame-03.webp');
      assert.equal(result.ok, false, `${width}x${height}`);
      if (!result.ok) {
        assert.match(result.message, /frame-03\.webp/);
        assert.match(result.message, /4:5|۴:۵/);
        assert.match(result.message, /only 4:5 editorial frames/i);
      }
    }
  });

  it('refuses non-positive dimensions as invalid', () => {
    assert.equal(validateSpinAspect(0, 1500).ok, false);
    assert.equal(validateSpinAspect(1200, -1).ok, false);
  });
});

describe('spin upload contract — storage path and URL generation', () => {
  it('derives the fixed folder layout, padded frame names and public URLs', () => {
    assert.equal(spinFrameFileName(0), 'frame-01.webp');
    assert.equal(spinFrameFileName(11), 'frame-12.webp');
    assert.equal(spinFrameFileName(35), 'frame-36.webp');
    assert.equal(spinFrameStoragePath('manto-katan', 0), 'seed-media/spin/manto-katan/frame-01.webp');
    assert.equal(spinFramePublicUrl('manto-katan', 0), '/media/spin/manto-katan/frame-01.webp');
    assert.equal(SPIN_FRAME_WIDTH, 1200);
    assert.equal(SPIN_FRAME_HEIGHT, 1500);
  });

  it('rejects unsafe storage slugs', () => {
    assert.equal(sanitizeSpinSlug('manto-katan-2'), 'manto-katan-2');
    for (const bad of ['', '../etc', 'Manto', 'manto/kat', 'a b', '-x', 'x-']) {
      assert.equal(sanitizeSpinSlug(bad), null, bad);
    }
  });
});

describe('spin upload contract — create payload references', () => {
  const validFrames = Array.from({ length: 12 }, (_, index) =>
    spinFramePublicUrl('shomiz-test', index),
  );

  it('accepts absent/empty spin frames or a contiguous matching sequence', () => {
    assert.equal(validateSpinFrameReferences('shomiz-test', undefined).ok, true);
    assert.equal(validateSpinFrameReferences('shomiz-test', []).ok, true);
    assert.equal(validateSpinFrameReferences('shomiz-test', validFrames).ok, true);
  });

  it('refuses wrong slug, wrong folder, wrong order, extra URLs and short sequences', () => {
    assert.equal(validateSpinFrameReferences('other-slug', validFrames).ok, false);
    assert.equal(
      validateSpinFrameReferences('shomiz-test', [
        ...validFrames.slice(0, 11),
        '/media/spin/other/frame-12.webp',
      ]).ok,
      false,
    );
    assert.equal(
      validateSpinFrameReferences('shomiz-test', [validFrames[1]!, validFrames[0]!, ...validFrames.slice(2)]).ok,
      false,
    );
    assert.equal(
      validateSpinFrameReferences('shomiz-test', [
        ...validFrames.slice(0, 11),
        'https://evil.example/frame-12.webp',
      ]).ok,
      false,
    );
    assert.equal(validateSpinFrameReferences('shomiz-test', validFrames.slice(0, 11)).ok, false);
  });
});
