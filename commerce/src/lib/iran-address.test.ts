import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { checkoutCustomerErrors } from '@/lib/checkout-submit';
import {
  IRAN_PROVINCES,
  citiesOf,
  composeShippingAddress,
  isApprovedCity,
  isApprovedProvince,
} from '@/lib/iran-address';
import {
  validateCheckoutCustomer,
  validateCity,
  validatePostalCode,
  validateProvince,
} from '@/lib/validation';

/**
 * D-198 C1 — the structured address.
 *
 * What these tests protect:
 *  - a province is one of the 31 real provinces, not free text;
 *  - a city belongs to the CHOSEN province (Tehran is not a city of Fars);
 *  - a postal code is ten digits with a non-zero first digit, in Persian or
 *    Latin digits, with or without separators;
 *  - a submission that carries the keys is checked, and a legacy submission
 *    with no keys keeps the old free-text behaviour (compatibility).
 */

const VALID_CUSTOMER = {
  fullName: 'زهرا محمدی',
  phoneNumber: '09123456789',
  address: 'خیابان ولیعصر، پلاک ۱۲، واحد ۳',
  postalCode: '1999999999',
};

describe('D-198 C1 — province and city registry', () => {
  it('lists the 31 provinces with at least one city each', () => {
    assert.equal(IRAN_PROVINCES.length, 31);
    for (const province of IRAN_PROVINCES) {
      assert.ok(province.cities.length > 0, `${province.name} must list a city`);
      assert.equal(new Set(province.cities).size, province.cities.length, province.name);
    }
    assert.equal(new Set(IRAN_PROVINCES.map((row) => row.name)).size, 31);
  });

  it('accepts a real province and a city inside it', () => {
    assert.equal(isApprovedProvince('تهران'), true);
    assert.equal(isApprovedCity('تهران', 'تهران'), true);
    assert.equal(isApprovedCity('فارس', 'شیراز'), true);
    assert.deepEqual(validateProvince('  یزد  '), { ok: true });
    assert.deepEqual(validateCity('یزد', 'میبد'), { ok: true });
  });

  it('refuses a typo, a neighbourhood, and a city from another province', () => {
    for (const value of ['تهرانپارس', 'tehran', '', '  ']) {
      assert.equal(validateProvince(value).ok, false, `${value} must be refused`);
    }

    const wrongProvinceCity = validateCity('فارس', 'تهران');
    assert.equal(wrongProvinceCity.ok, false);
    if (!wrongProvinceCity.ok) {
      assert.equal(wrongProvinceCity.issues[0]?.field, 'city');
    }

    assert.equal(validateCity('استان ناموجود', 'شیراز').ok, true, 'province error is enough');
    assert.deepEqual(citiesOf('استان ناموجود'), []);
  });
});

describe('D-198 C1 — postal code verification', () => {
  it('accepts ten digits that start with 1–9, in Latin or Persian digits', () => {
    for (const value of ['1999999999', '1234567890', '۱۹۹۹۹۹۹۹۹۹', '1999 999 999', '1999999999 ']) {
      assert.deepEqual(validatePostalCode(value), { ok: true }, value);
    }
  });

  it('refuses short, long, leading-zero and non-numeric codes', () => {
    for (const value of ['123456789', '12345678901', '0123456789', '0000000000', 'abcdefghij', '', '12-34']) {
      const result = validatePostalCode(value);
      assert.equal(result.ok, false, `${value} must be refused`);
    }
    assert.equal(validatePostalCode(1234567890).ok, false, 'a number is not a string');
  });
});

describe('D-198 C1 — the checkout customer block', () => {
  it('accepts a structured address and refuses an empty or partial one', () => {
    const ok = validateCheckoutCustomer({
      ...VALID_CUSTOMER,
      province: 'تهران',
      city: 'تهران',
    });
    assert.deepEqual(ok, { ok: true });

    const noProvince = validateCheckoutCustomer({
      ...VALID_CUSTOMER,
      province: '',
      city: 'تهران',
    });
    assert.equal(noProvince.ok, false);
    if (!noProvince.ok) {
      assert.equal(noProvince.issues[0]?.field, 'province');
    }

    const noCity = validateCheckoutCustomer({ ...VALID_CUSTOMER, province: 'تهران', city: '' });
    assert.equal(noCity.ok, false);
    if (!noCity.ok) {
      assert.equal(noCity.issues[0]?.field, 'city');
    }
  });

  it('keeps the legacy free-text submission valid when no keys are sent', () => {
    assert.deepEqual(validateCheckoutCustomer(VALID_CUSTOMER), { ok: true });
  });

  it('reports province and city as field errors for the form', () => {
    const errors = checkoutCustomerErrors({
      ...VALID_CUSTOMER,
      province: '',
      city: 'تهران',
    });
    assert.equal(typeof errors.province, 'string');
    assert.equal(errors.city, undefined, 'an invalid province alone must not blame the city');

    const wrongCity = checkoutCustomerErrors({
      ...VALID_CUSTOMER,
      province: 'فارس',
      city: 'تهران',
    });
    assert.equal(typeof wrongCity.city, 'string');
    assert.equal(wrongCity.province, undefined);
  });

  it('composes one stored line and leaves a legacy address untouched', () => {
    assert.equal(
      composeShippingAddress({
        province: 'تهران',
        city: 'تهران',
        address: 'خیابان ولیعصر، پلاک ۱۲',
      }),
      'تهران، تهران، خیابان ولیعصر، پلاک ۱۲',
    );
    assert.equal(
      composeShippingAddress({ address: '  تهران، خیابان ولیعصر  ' }),
      'تهران، خیابان ولیعصر',
    );
    assert.equal(
      composeShippingAddress({ province: 'تهران', city: '', address: 'خیابان ولیعصر' }),
      'خیابان ولیعصر',
      'a half address is never composed into something that looks structured',
    );
  });
});
