/**
 * D-198 C1 — Iran's provinces and their cities, as a bounded registry.
 *
 * The checkout used to take ONE free-text address line, so «تهران» could arrive
 * as «تهران», «تهران 》» or not at all, and a courier area could not be derived
 * from what was stored. Province and city become explicit selectors; the street
 * line stays free text because a street really is free text.
 *
 * The city list is deliberately a CURATED set of the well-known cities of each
 * province, not an official gazetteer: it is enough to remove the ambiguity the
 * form had, it is small enough to check by hand, and it is data one reviewer can
 * extend without a migration. A city that is missing is a data change here — not
 * a reason to fall back to free text, which is what this decision removes.
 *
 * Storage is unchanged: `orders.shipping_address` keeps the composed line
 * (`province، city، street`), so every existing reader, packing slip and SMS
 * body keeps working and no migration is needed.
 */

export interface IranProvince {
  name: string;
  cities: string[];
}

export const IRAN_PROVINCES: IranProvince[] = [
  { name: 'تهران', cities: ['تهران', 'اسلامشهر', 'شهریار', 'ورامین', 'رباط‌کریم', 'پاکدشت', 'قرچک', 'پردیس'] },
  { name: 'البرز', cities: ['کرج', 'فردیس', 'کمال‌شهر', 'نظرآباد', 'هشتگرد', 'اشتهارد', 'طالقان'] },
  { name: 'اصفهان', cities: ['اصفهان', 'کاشان', 'خمینی‌شهر', 'نجف‌آباد', 'شهرضا', 'شاهین‌شهر', 'فولادشهر', 'نطنز'] },
  { name: 'خراسان رضوی', cities: ['مشهد', 'نیشابور', 'سبزوار', 'تربت حیدریه', 'قوچان', 'کاشمر', 'گناباد', 'چناران'] },
  { name: 'فارس', cities: ['شیراز', 'مرودشت', 'کازرون', 'جهرم', 'فسا', 'داراب', 'لار', 'آباده'] },
  { name: 'خوزستان', cities: ['اهواز', 'آبادان', 'خرمشهر', 'دزفول', 'بهبهان', 'شوشتر', 'مسجد سلیمان', 'ایذه'] },
  { name: 'آذربایجان شرقی', cities: ['تبریز', 'مراغه', 'مرند', 'میانه', 'اهر', 'بناب', 'شبستر', 'سراب'] },
  { name: 'آذربایجان غربی', cities: ['ارومیه', 'خوی', 'میاندوآب', 'مهاباد', 'بوکان', 'سلماس', 'نقده', 'پیرانشهر'] },
  { name: 'کرمان', cities: ['کرمان', 'رفسنجان', 'سیرجان', 'بم', 'جیرفت', 'کهنوج', 'بردسیر', 'زرند'] },
  { name: 'مازندران', cities: ['ساری', 'بابل', 'آمل', 'قائم‌شهر', 'نوشهر', 'چالوس', 'رامسر', 'تنکابن'] },
  { name: 'گیلان', cities: ['رشت', 'انزلی', 'لاهیجان', 'آستارا', 'تالش', 'رودسر', 'فومن', 'صومعه‌سرا'] },
  { name: 'کرمانشاه', cities: ['کرمانشاه', 'اسلام‌آباد غرب', 'هرسین', 'سنقر', 'پاوه', 'کنگاور', 'قصر شیرین'] },
  { name: 'گلستان', cities: ['گرگان', 'گنبد کاووس', 'علی‌آباد', 'بندر ترکمن', 'آق‌قلا', 'کردکوی', 'مینودشت'] },
  { name: 'همدان', cities: ['همدان', 'ملایر', 'نهاوند', 'تویسرکان', 'اسدآباد', 'بهار', 'کبودراهنگ'] },
  { name: 'لرستان', cities: ['خرم‌آباد', 'بروجرد', 'دورود', 'الیگودرز', 'کوهدشت', 'نورآباد', 'پلدختر'] },
  { name: 'سیستان و بلوچستان', cities: ['زاهدان', 'چابهار', 'ایرانشهر', 'زابل', 'سراوان', 'خاش', 'کنارک'] },
  { name: 'هرمزگان', cities: ['بندرعباس', 'قشم', 'میناب', 'بندر لنگه', 'کیش', 'بستک', 'رودان'] },
  { name: 'بوشهر', cities: ['بوشهر', 'برازجان', 'گناوه', 'کنگان', 'دیر', 'خورموج', 'اهرم'] },
  { name: 'قزوین', cities: ['قزوین', 'الوند', 'تاکستان', 'آبیک', 'بوئین‌زهرا', 'آوج'] },
  { name: 'مرکزی', cities: ['اراک', 'ساوه', 'خمین', 'محلات', 'دلیجان', 'شازند', 'تفرش'] },
  { name: 'یزد', cities: ['یزد', 'میبد', 'اردکان', 'بافق', 'مهریز', 'ابرکوه', 'تفت'] },
  { name: 'اردبیل', cities: ['اردبیل', 'پارس‌آباد', 'خلخال', 'مشکین‌شهر', 'گرمی', 'بیله‌سوار'] },
  { name: 'زنجان', cities: ['زنجان', 'ابهر', 'خرمدره', 'قیدار', 'هیدج', 'آب‌بر'] },
  { name: 'سمنان', cities: ['سمنان', 'شاهرود', 'گرمسار', 'دامغان', 'مهدی‌شهر', 'میامی'] },
  { name: 'کردستان', cities: ['سنندج', 'سقز', 'مریوان', 'بانه', 'قروه', 'بیجار', 'کامیاران'] },
  { name: 'چهارمحال و بختیاری', cities: ['شهرکرد', 'بروجن', 'فارسان', 'لردگان', 'سامان', 'فرخ‌شهر'] },
  { name: 'کهگیلویه و بویراحمد', cities: ['یاسوج', 'دوگنبدان', 'دهدشت', 'سی‌سخت', 'لیکک', 'چرام'] },
  { name: 'ایلام', cities: ['ایلام', 'دهلران', 'آبدانان', 'ایوان', 'مهران', 'دره‌شهر'] },
  { name: 'خراسان شمالی', cities: ['بجنورد', 'شیروان', 'اسفراین', 'آشخانه', 'گرمه', 'جاجرم'] },
  { name: 'خراسان جنوبی', cities: ['بیرجند', 'قائن', 'فردوس', 'نهبندان', 'بشرویه', 'خوسف'] },
  { name: 'قم', cities: ['قم', 'قنوات', 'جعفریه', 'دستجرد', 'کهک', 'سلفچگان'] },
];

const PROVINCES = new Map(IRAN_PROVINCES.map((province) => [province.name, province]));

export function isApprovedProvince(value: unknown): value is string {
  return typeof value === 'string' && PROVINCES.has(value.trim());
}

/** The cities of a province; an unknown province has none (never a guess). */
export function citiesOf(province: string): string[] {
  return PROVINCES.get(province.trim())?.cities ?? [];
}

/** True only for a city that this province lists. */
export function isApprovedCity(province: string, city: unknown): city is string {
  if (typeof city !== 'string') {
    return false;
  }
  return citiesOf(province).includes(city.trim());
}

export const PROVINCE_MESSAGE = 'استان را از فهرست انتخاب کنید.';
export const CITY_MESSAGE = 'شهر را از فهرست استان انتخاب‌شده انتخاب کنید.';

/**
 * The stored address line: `province، city، street`.
 *
 * Composed in ONE place so every writer produces the same shape, and so a
 * legacy caller that sends only a street line is still stored exactly as given
 * (compatibility, documented in `validateCheckoutCustomer`).
 */
export function composeShippingAddress(input: {
  province?: string | null;
  city?: string | null;
  address: string;
}): string {
  const street = input.address.trim();
  const province = (input.province ?? '').trim();
  const city = (input.city ?? '').trim();
  if (province === '' || city === '') {
    return street;
  }
  return `${province}، ${city}، ${street}`;
}
