import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { MediaEnvironment } from '@/server/media';
import {
  isSellerProfileComplete,
  validateSellerProfile,
} from '@/lib/seller-profile';

/**
 * D-205 Phase 1 — the seller profile validation, offline.
 *
 * The rules pinned here: shop name is required (2–255 chars), address and
 * description are optional with a bounded length and empty → null, and the
 * image is either absent or an EXACT stored media reference the configured
 * provider publishes (`<prefix>/products/sha256/<2>/<64>.<ext>`); a half
 * reference, a foreign URL or an unconfigured media store is refused. The
 * write carries ONLY the four profile fields — no slug, phone, status or
 * commission.
 */

const STORAGE_PATH = `products/sha256/ab/ab${'c'.repeat(62)}.jpg`;
const MEDIA_ENV = {
  NODE_ENV: 'development',
  MEDIA_PROVIDER: 'local',
  MEDIA_LOCAL_DIR: '/tmp/seller-profile-test-media',
} as MediaEnvironment;
const PUBLIC_URL = `/media/${STORAGE_PATH}`;

describe('D-205 Phase 1 — seller profile validation', () => {
  it('accepts a minimal profile and normalises empty optional fields to null', () => {
    const result = validateSellerProfile(
      {
        shopName: '  فروشگاه من  ',
        address: '   ',
        description: '',
        imagePath: '',
        imageUrl: '',
      },
      MEDIA_ENV,
    );
    assert.ok(result.ok);
    assert.deepEqual(result.value, {
      shopName: 'فروشگاه من',
      address: null,
      description: null,
      imagePath: null,
      imageUrl: null,
    });
  });

  it('requires a shop name of 2–255 characters', () => {
    for (const shopName of ['', '   ', 'x', null, undefined, 42]) {
      const result = validateSellerProfile(
        { shopName, address: '', description: '', imagePath: '', imageUrl: '' },
        MEDIA_ENV,
      );
      assert.ok(!result.ok, String(shopName));
      assert.equal(result.issues[0]?.field, 'shopName');
    }
    const tooLong = validateSellerProfile(
      {
        shopName: 'x'.repeat(256),
        address: '',
        description: '',
        imagePath: '',
        imageUrl: '',
      },
      MEDIA_ENV,
    );
    assert.ok(!tooLong.ok);
    assert.equal(tooLong.issues[0]?.field, 'shopName');
  });

  it('bounds the optional address and description and trims them', () => {
    const ok = validateSellerProfile(
      {
        shopName: 'فروشگاه الف',
        address: '  تهران، خیابان ولیعصر  ',
        description: '  مانتو و پوشاک زنانه  ',
        imagePath: '',
        imageUrl: '',
      },
      MEDIA_ENV,
    );
    assert.ok(ok.ok);
    assert.equal(ok.value.address, 'تهران، خیابان ولیعصر');
    assert.equal(ok.value.description, 'مانتو و پوشاک زنانه');

    const tooLongAddress = validateSellerProfile(
      {
        shopName: 'فروشگاه الف',
        address: 'x'.repeat(2001),
        description: '',
        imagePath: '',
        imageUrl: '',
      },
      MEDIA_ENV,
    );
    assert.ok(!tooLongAddress.ok);
    assert.equal(tooLongAddress.issues[0]?.field, 'address');

    const tooLongDescription = validateSellerProfile(
      {
        shopName: 'فروشگاه الف',
        address: '',
        description: 'x'.repeat(2001),
        imagePath: '',
        imageUrl: '',
      },
      MEDIA_ENV,
    );
    assert.ok(!tooLongDescription.ok);
    assert.equal(tooLongDescription.issues[0]?.field, 'description');
  });

  it('accepts an exact stored image reference for the configured provider', () => {
    const result = validateSellerProfile(
      {
        shopName: 'فروشگاه الف',
        address: '',
        description: '',
        imagePath: STORAGE_PATH,
        imageUrl: PUBLIC_URL,
      },
      MEDIA_ENV,
    );
    assert.ok(result.ok);
    assert.equal(result.value.imagePath, STORAGE_PATH);
    assert.equal(result.value.imageUrl, PUBLIC_URL);
  });

  it('refuses a half reference, a foreign URL and a forged path', () => {
    const cases: Array<[string, string, string]> = [
      [STORAGE_PATH, '', 'imageUrl'],
      ['', PUBLIC_URL, 'imageUrl'],
      [STORAGE_PATH, 'https://evil.test/x.jpg', 'imageUrl'],
      [STORAGE_PATH, `https://evil.test/media/${STORAGE_PATH}`, 'imageUrl'],
      [STORAGE_PATH, `${PUBLIC_URL}?v=2`, 'imageUrl'],
      [`products/sha256/cd/${'ab'.repeat(32)}.jpg`, `/media/products/sha256/cd/${'ab'.repeat(32)}.jpg`, 'imageUrl'],
      ['other/path.jpg', '/media/other/path.jpg', 'imageUrl'],
    ];
    for (const [imagePath, imageUrl, field] of cases) {
      const result = validateSellerProfile(
        { shopName: 'فروشگاه الف', address: '', description: '', imagePath, imageUrl },
        MEDIA_ENV,
      );
      assert.ok(!result.ok, `${imagePath} / ${imageUrl}`);
      assert.equal(result.issues[0]?.field, field, `${imagePath} / ${imageUrl}`);
    }
  });

  it('refuses an image when the media store is not configured (fail closed)', () => {
    const result = validateSellerProfile(
      {
        shopName: 'فروشگاه الف',
        address: '',
        description: '',
        imagePath: STORAGE_PATH,
        imageUrl: PUBLIC_URL,
      },
      { ...MEDIA_ENV, NODE_ENV: 'production' },
    );
    assert.ok(!result.ok);
    assert.equal(result.issues[0]?.field, 'imageUrl');
  });

  it('tells whether the optional profile fields are complete', () => {
    assert.equal(
      isSellerProfileComplete({ address: 'x', description: 'y', imageUrl: '/media/x' }),
      true,
    );
    assert.equal(
      isSellerProfileComplete({ address: null, description: 'y', imageUrl: '/media/x' }),
      false,
    );
    assert.equal(
      isSellerProfileComplete({ address: 'x', description: null, imageUrl: '/media/x' }),
      false,
    );
    assert.equal(
      isSellerProfileComplete({ address: 'x', description: 'y', imageUrl: null }),
      false,
    );
  });
});
