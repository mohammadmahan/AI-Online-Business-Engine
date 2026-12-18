#!/usr/bin/env node
/**
 * LOCAL DEMO CATALOG (rich) — Persian fashion dataset for end-to-end UI audits.
 *
 * What this does:
 *   - builds the 4-category hierarchy (مانتو و پالتو، شومیز و بلوز، شلوار، اکسسوری)
 *     with subcategories and keeps the 3 legacy demo categories/products;
 *   - upserts 14 products (12 PUBLISHED, 1 DRAFT, 1 ARCHIVED), ~100 variants
 *     across S/M/L/XL (or تکسایز for accessories), colours and stock levels;
 *   - processes the curated editorial photos in `seed-media/rich/` with sharp
 *     into 4:5 1200x1500 JPEG main and detail crops, writes them into the local
 *     media store (content-addressed, same layout as `src/server/media/local.ts`)
 *     and points product_images at `/media/...`;
 *   - builds 10-frame 4:5 spin sequences for the hero products
 *     (`palto-kashmir-blend`, `manto-katan-jelo-baste`) and a real 24-frame
 *     apparel spin for `shomiz-abrishami-yaghe-gard` (the public 24-frame
 *     tshirt-aqua sample from demo.sirv.com, stored under seed-media/spin/)
 *     into `products.spin_frames`;
 *   - upserts active/exhausted/expired coupons (percent + fixed);
 *   - inserts 14 orders across PENDING, PAID, PROCESSING, SHIPPED, DELIVERED,
 *     CANCELLED, RETURNED and REFUNDED with items, status history, customers,
 *     carrier snapshots, tracking codes and consistent totals (inserted once,
 *     keyed by a deterministic idempotency key).
 *
 * Guard: refuses any target that is not loopback with a `*_local` database.
 * Nothing outside the `commerce` schema is touched. No migration is applied.
 *
 * Usage: npm run db:seed:rich
 */
import { createHash } from 'node:crypto';
import { access, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Client } from 'pg';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function loadDotEnv() {
  let text = '';
  try {
    text = await readFile(path.join(ROOT, '.env'), 'utf8');
  } catch {
    return;
  }
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

await loadDotEnv();

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const rawUrl = process.env.DATABASE_URL?.trim();
if (!rawUrl) {
  console.error('db:seed:rich refused — DATABASE_URL is not set (env or commerce/.env).');
  process.exit(1);
}
let target;
try {
  target = new URL(rawUrl);
} catch {
  console.error('db:seed:rich refused — DATABASE_URL is not a parseable URL.');
  process.exit(1);
}
const dbName = target.pathname.replace(/^\//, '');
if (!LOOPBACK.has(target.hostname) || !/^[a-z0-9_]+_local$/.test(dbName)) {
  console.error(
    `db:seed:rich refused — only loopback databases named *_local are allowed (got ${target.hostname}/${dbName}).`,
  );
  process.exit(1);
}

const MEDIA_DIR = path.resolve(ROOT, process.env.MEDIA_LOCAL_DIR?.trim() || '.media-data');

// ---------------------------------------------------------------------------
// Catalog definition
// ---------------------------------------------------------------------------
const CATEGORIES = [
  { slug: 'manto-palto', name: 'مانتو و پالتو', parent: null, description: 'مانتو، پالتو و رویه‌های بلند پاییز و زمستان' },
  { slug: 'shomiz-bluz', name: 'شومیز و بلوز', parent: null, description: 'شومیز، بلوز و تاپ‌های زنانه' },
  { slug: 'shalvar', name: 'شلوار', parent: null, description: 'شلوارهای پارچه‌ای و جین' },
  { slug: 'accessory', name: 'اکسسوری', parent: null, description: 'شال، کیف و کمربند' },
  { slug: 'manto', name: 'مانتو', parent: 'manto-palto', description: 'مانتوهای روزمره و مجلسی' },
  { slug: 'palto', name: 'پالتو', parent: 'manto-palto', description: 'پالتوهای بلند و نیم‌فصل' },
  { slug: 'shomiz', name: 'شومیز', parent: 'shomiz-bluz', description: 'شومیزهای ابریشمی، ساتن و کتان' },
  { slug: 'bluz', name: 'بلوز', parent: 'shomiz-bluz', description: 'بلوزهای کشباف و بافت' },
  { slug: 'shalvar-parchei', name: 'شلوار پارچه‌ای', parent: 'shalvar', description: 'شلوارهای دمپا گشاد و راسته' },
  { slug: 'shalvar-jean', name: 'شلوار جین', parent: 'shalvar', description: 'شلوار جین‌های مام‌فیت و راسته' },
  { slug: 'shal-rusari', name: 'شال و روسری', parent: 'accessory', description: 'شال‌های کشمیر و روسری‌های طرح‌دار' },
  { slug: 'kif', name: 'کیف', parent: 'accessory', description: 'کیف‌های چرم طبیعی دست‌دوز' },
  { slug: 'kamar-band', name: 'کمربند', parent: 'accessory', description: 'کمربندهای چرم کلاسیک' },
];

const SINGLE_SIZE = 'تکسایز';

function html(paragraphs) {
  return paragraphs.map((p) => `<p>${p}</p>`).join('');
}

const PRODUCTS = [
  {
    slug: 'manto-katan-jelo-baste',
    title: 'مانتو کتان جلو بسته',
    category: 'manto',
    prefix: 'MNT-KTN',
    basePrice: 1850000,
    discountPrice: 1690000,
    fabricType: 'کتان',
    season: 'بهار و تابستان',
    care: 'شستشوی ملایم با آب سرد؛ خشک‌کردن در سایه.',
    status: 'PUBLISHED',
    metaDescription: 'مانتو کتان جلو بسته با یقهٔ گرد، آستین بلند و برش راحت؛ مناسب استفادهٔ روزمره.',
    shape: 'coat',
    paragraphs: [
      'مانتو کتان با یقه گرد و دکمه‌های مخفی جلو. برش راحت و آستین بلند، مناسب استفادهٔ روزمره.',
      'پارچهٔ کتان خنک با دوخت تقویت‌شده در درزها؛ قد آن تا زیر زانو است و با شلوار راسته یا دامن میدی هماهنگ می‌شود.',
    ],
    colors: [
      { name: 'مشکی', latin: 'BLACK', hex: '#111111', code: 'BLK', stock: { S: 4, M: 7, L: 2, XL: 3 } },
      { name: 'کرم', latin: 'CREAM', hex: '#E8DCC8', code: 'CRM', stock: { S: 3, M: 5, L: 0, XL: 0 } },
    ],
  },
  {
    slug: 'shomiz-abrishami-yaghe-gard',
    title: 'شومیز ابریشمی یقه گرد',
    category: 'shomiz',
    prefix: 'SHM-ABR',
    basePrice: 1240000,
    discountPrice: null,
    fabricType: 'ابریشم',
    season: 'چهارفصل',
    care: 'شستشوی دستی یا خشک‌شویی؛ اتوی ملایم از پشت پارچه.',
    status: 'PUBLISHED',
    metaDescription: 'شومیز ابریشمی یقه گرد با برش آزاد و درخشش ملایم؛ مناسب مهمانی و محیط کار.',
    shape: 'blouse',
    paragraphs: [
      'شومیز ابریشمی با یقهٔ گرد و برش آزاد. پارچهٔ سبک با درخشش ملایم، مناسب مهمانی و محیط کار.',
      'آستین‌های بلند با مچ ساده و دکمهٔ مرواریدی؛ قد شومیز از باسن می‌گذرد و با شلوار پارچه‌ای یا جین مام‌فیت ست می‌شود.',
    ],
    colors: [
      { name: 'سفید', latin: 'WHITE', hex: '#FAFAFA', code: 'WHT', stock: { S: 6, M: 4, L: 1, XL: 3 } },
      { name: 'آبی', latin: 'BLUE', hex: '#2F4F6F', code: 'BLU', stock: { M: 3, L: 2, XL: 0 } },
    ],
  },
  {
    slug: 'daman-plisse-midi',
    title: 'دامن پلیسه میدی',
    category: 'daman',
    prefix: 'DMN-PLS',
    basePrice: 980000,
    discountPrice: 890000,
    fabricType: 'پلی‌استر',
    season: 'پاییز و زمستان',
    care: 'شستشوی ماشینی در برنامهٔ ملایم؛ نیاز به اتو ندارد.',
    status: 'PUBLISHED',
    metaDescription: 'دامن پلیسه میدی با کمر کشی و پلیسهٔ ریز و ایستا؛ مناسب پوشش روزمره و مجلسی.',
    shape: 'skirt',
    paragraphs: [
      'دامن پلیسهٔ میدی با کمر کشی. پلیسهٔ ریز و ایستا که پس از شستشو باز نمی‌شود.',
      'قد میدی تا ساق پا و کمر کشی با بند تنظیم؛ با بلوز کشباف یا شومیز ساتن ست می‌شود.',
    ],
    colors: [
      { name: 'زیتونی', latin: 'OLIVE', hex: '#6B705C', code: 'OLV', stock: { S: 7, M: 8, L: 5, XL: 3 } },
      { name: 'مشکی', latin: 'BLACK', hex: '#111111', code: 'BLK', stock: { S: 4, M: 9, L: 6, XL: 1 } },
    ],
  },
  {
    slug: 'palto-kashmir-blend',
    title: 'پالتو بلند کشمیر',
    category: 'palto',
    prefix: 'PLT-KSH',
    basePrice: 4850000,
    discountPrice: 4290000,
    fabricType: 'کشمیر',
    season: 'پاییز و زمستان',
    care: 'خشک‌شویی حرفه‌ای؛ نگهداری روی چوب‌لباسی پهن در جای خشک.',
    status: 'PUBLISHED',
    metaDescription: 'پالتو بلند کشمیر با یقه انگلیسی، کمربند پارچه‌ای و دو جیب لبه‌دار؛ انتخابی گرم برای زمستان.',
    shape: 'coat',
    paragraphs: [
      'پالتو بلند کشمیر با یقهٔ انگلیسی و کمربند پارچه‌ای. بافت نرم و گرم با دو جیب لبه‌دار و آستر ساتن.',
      'قد پالتو تا زیر زانو و برش آن کمی گشاد است تا روی مانتو یا بلوز ضخیم هم بنشیند. دکمه‌های صدفی و درزهای تقویت‌شده، دوام آن را بالا می‌برند.',
      'این پالتو در سه رنگ شتری، مشکی و زیتونی عرضه می‌شود؛ سایز XL آن با قیمت متفاوت دوخته می‌شود.',
    ],
    colors: [
      { name: 'شتری', latin: 'CAMEL', hex: '#B9936C', code: 'CML', stock: { S: 5, M: 8, L: 4, XL: 2 }, override: { XL: 5150000 } },
      { name: 'مشکی', latin: 'BLACK', hex: '#141414', code: 'BLK', stock: { S: 6, M: 9, L: 3, XL: 0 } },
      { name: 'زیتونی', latin: 'OLIVE', hex: '#55604A', code: 'OLV', stock: { S: 2, M: 1, L: 3, XL: 1 } },
    ],
  },
  {
    slug: 'manto-katan-linen-long',
    title: 'مانتو بلند کتان لینن',
    category: 'manto',
    prefix: 'MNT-LNN',
    basePrice: 2450000,
    discountPrice: null,
    fabricType: 'کتان لینن',
    season: 'بهار و تابستان',
    care: 'شستشوی دستی با آب سرد؛ خشک‌کردن در سایه و اتوی ملایم.',
    status: 'PUBLISHED',
    metaDescription: 'مانتو بلند کتان لینن با برش A شکل و یقهٔ باز؛ سبک و خنک برای روزهای گرم.',
    shape: 'coat',
    paragraphs: [
      'مانتو بلند کتان لینن با برش A شکل و یقهٔ باز. ترکیب کتان و لینن، نفسی و خنک است و چین‌های طبیعی دارد.',
      'دکمه‌های چوبی و دو جیب روبه‌رو، این مانتو را برای سفر و پیاده‌روی روزانه مناسب می‌کند. قد آن تا مچ پا است.',
    ],
    colors: [
      { name: 'کرم', latin: 'CREAM', hex: '#E6DAC6', code: 'CRM', stock: { S: 7, M: 10, L: 6, XL: 3 } },
      { name: 'آبی دودی', latin: 'SMOKE', hex: '#5B6E7F', code: 'DMG', stock: { S: 4, M: 6, L: 2, XL: 0 } },
    ],
  },
  {
    slug: 'shomiz-satin-yaghe-haft',
    title: 'شومیز ساتن یقه هفت',
    category: 'shomiz',
    prefix: 'SHM-STN',
    basePrice: 1390000,
    discountPrice: 1190000,
    fabricType: 'ساتن',
    season: 'چهارفصل',
    care: 'شستشوی دستی با آب سرد؛ اتو از پشت پارچه با حرارت کم.',
    status: 'PUBLISHED',
    metaDescription: 'شومیز ساتن یقه هفت با درخشش ملایم و آستین بلند؛ مناسب مهمانی‌های شب.',
    shape: 'blouse',
    paragraphs: [
      'شومیز ساتن یقهٔ هفت با درخشش ملایم و آستین بلند. برش آزاد و رها در ناحیهٔ کمر، مناسب مهمانی‌های شب.',
      'پارچهٔ ساتن سنگین با زیرآستری نرم؛ درزهای فرانسوی و دکمه‌های پوشیده، ظاهری تمیز به آن داده است.',
    ],
    colors: [
      { name: 'شکلاتی', latin: 'BROWN', hex: '#5A3A2E', code: 'BRN', stock: { S: 8, M: 12, L: 5, XL: 2 } },
      { name: 'زمردی', latin: 'EMERALD', hex: '#1F5C4A', code: 'EMR', stock: { S: 3, M: 5, L: 1, XL: 0 } },
    ],
  },
  {
    slug: 'bluz-keshbaf-astin-boland',
    title: 'بلوز کشباف آستین بلند',
    category: 'bluz',
    prefix: 'BLZ-KSH',
    basePrice: 890000,
    discountPrice: null,
    fabricType: 'کشباف',
    season: 'پاییز و زمستان',
    care: 'شستشوی دستی با آب سرد؛ خشک‌کردن افقی روی سطح صاف.',
    status: 'PUBLISHED',
    metaDescription: 'بلوز کشباف آستین بلند با یقهٔ گرد و بافت ریز؛ نرم و گرم برای پاییز و زمستان.',
    shape: 'blouse',
    paragraphs: [
      'بلوز کشباف آستین بلند با یقهٔ گرد و بافت ریز. نرم، سبک و گرم؛ به‌راحتی با شلوار پارچه‌ای یا جین ست می‌شود.',
      'مچ‌های کشباف و دم کشی‌باف، فرم بدن را حفظ می‌کنند. رنگ سبز یشمی این مدل فعلاً ناموجود است.',
    ],
    colors: [
      { name: 'مشکی', latin: 'BLACK', hex: '#171717', code: 'BLK', stock: { S: 10, M: 14, L: 8, XL: 4 } },
      { name: 'صورتی چرک', latin: 'BLUSH', hex: '#D9B8B0', code: 'PNK', stock: { S: 6, M: 9, L: 5, XL: 1 } },
      { name: 'سبز یشمی', latin: 'JADE', hex: '#2F6B57', code: 'JAD', stock: { S: 0, M: 0, L: 0, XL: 0 } },
    ],
  },
  {
    slug: 'shalvar-parchei-dampa-goshad',
    title: 'شلوار پارچه‌ای دمپا گشاد',
    category: 'shalvar-parchei',
    prefix: 'SLV-CRP',
    basePrice: 1180000,
    discountPrice: 990000,
    fabricType: 'کرپ',
    season: 'چهارفصل',
    care: 'شستشوی ماشینی با آب سرد؛ اتوی ملایم با بخار.',
    status: 'PUBLISHED',
    metaDescription: 'شلوار پارچه‌ای دمپا گشاد با کمر کشی و جیب مخفی؛ راحت و شیک برای روزهای کاری.',
    shape: 'trousers',
    paragraphs: [
      'شلوار پارچه‌ای دمپا گشاد با کمر کشی و بند تنظیم. پارچهٔ کرپ سنگین که چین نمی‌خورد و روی بدن نمی‌چسبد.',
      'دو جیب کناری و درزهای اتوخورده، قد شلوار را بلندتر نشان می‌دهند. با شومیز ساتن یا بلوز کشباف ست می‌شود.',
    ],
    colors: [
      { name: 'مشکی', latin: 'BLACK', hex: '#151515', code: 'BLK', stock: { S: 9, M: 12, L: 7, XL: 3 } },
      { name: 'سرمه‌ای', latin: 'NAVY', hex: '#1E2A4A', code: 'NVY', stock: { S: 2, M: 4, L: 1, XL: 0 } },
    ],
  },
  {
    slug: 'shalvar-jean-raste-momfit',
    title: 'شلوار جین راسته مام‌فیت',
    category: 'shalvar-jean',
    prefix: 'SLV-JEN',
    basePrice: 1290000,
    discountPrice: null,
    fabricType: 'جین',
    season: 'چهارفصل',
    care: 'شستشو از پشت با آب سرد؛ پرهیز از خشک‌کن.',
    status: 'PUBLISHED',
    metaDescription: 'شلوار جین راسته مام‌فیت با قد بلند و دکمهٔ فلزی؛ جینی که با هر سایز فرم خود را حفظ می‌کند.',
    shape: 'trousers',
    paragraphs: [
      'شلوار جین راسته با برش مام‌فیت؛ کمر بلند و دوخت پنج‌جیب کلاسیک. جنس جین کشی با ۲٪ الاستان که فرم خود را حفظ می‌کند.',
      'قد بلند و دمپای راسته، برای ست کردن با بلوز کشباف و کفش لوفر مناسب است. سایز XL رنگ آبی روشن فعلاً غیرفعال است.',
    ],
    colors: [
      { name: 'آبی تیره', latin: 'DARK INDIGO', hex: '#1F3550', code: 'DRK', stock: { S: 6, M: 8, L: 4, XL: 2 }, override: { XL: 1390000 } },
      { name: 'آبی روشن', latin: 'LIGHT BLUE', hex: '#6E93B5', code: 'LBL', stock: { S: 3, M: 5, L: 2, XL: 2 }, inactive: ['XL'] },
    ],
  },
  {
    slug: 'shal-kashmir-tarhdar',
    title: 'شال کشمیر طرح‌دار',
    category: 'shal-rusari',
    prefix: 'SHL-KSH',
    basePrice: 690000,
    discountPrice: 590000,
    fabricType: 'کشمیر',
    season: 'پاییز و زمستان',
    care: 'شستشوی دستی با شامپوی ملایم؛ خشک‌کردن افقی در سایه.',
    status: 'PUBLISHED',
    metaDescription: 'شال کشمیر طرح‌دار با حاشیهٔ ریشه‌دار و بافت نرم؛ گرم و سبک برای پاییز و زمستان.',
    shape: 'scarf',
    paragraphs: [
      'شال بزرگ کشمیر با طرح سنتی و حاشیهٔ ریشه‌دار. بافت نرم و سبک که گرما را نگه می‌دارد و حجم کمی دارد.',
      'ابعاد ۱۸۰ در ۷۰ سانتی‌متر؛ به‌صورت شال گردن، روسری یا روی شانه قابل استفاده است.',
    ],
    colors: [
      { name: 'زغالی', latin: 'CHARCOAL', hex: '#2B2B2B', code: 'CHR', stock: { OS: 14 } },
      { name: 'زرشکی', latin: 'BURGUNDY', hex: '#7A2230', code: 'BRG', stock: { OS: 9 } },
      { name: 'کرم', latin: 'CREAM', hex: '#E3D5BF', code: 'CRM', stock: { OS: 6 } },
    ],
    singleSize: true,
  },
  {
    slug: 'kif-charm-dastdooz',
    title: 'کیف دوشی چرم دست‌دوز',
    category: 'kif',
    prefix: 'KIF-CHR',
    basePrice: 2150000,
    discountPrice: null,
    fabricType: 'چرم طبیعی',
    season: 'چهارفصل',
    care: 'تمیزکردن با دستمال نرم و مرطوب؛ نگهداری در کیف پارچه‌ای.',
    status: 'PUBLISHED',
    metaDescription: 'کیف دوشی چرم طبیعی دست‌دوز با بند قابل تنظیم و سه جیب داخلی؛ مناسب استفادهٔ روزمره.',
    shape: 'bag',
    paragraphs: [
      'کیف دوشی چرم طبیعی، دست‌دوز با نخ موم‌اندود. بند قابل تنظیم و سه جیب داخلی برای موبایل، کارت و کلید.',
      'چرم گیاه‌دباغی با گذر زمان رنگ و براقیت طبیعی می‌گیرد. ابعاد ۲۸ در ۲۰ در ۱۰ سانتی‌متر.',
    ],
    colors: [
      { name: 'عسلی', latin: 'HONEY', hex: '#A86B32', code: 'HNY', stock: { OS: 5 } },
      { name: 'مشکی', latin: 'BLACK', hex: '#161616', code: 'BLK', stock: { OS: 8 } },
    ],
    singleSize: true,
  },
  {
    slug: 'kamar-band-charm-kelassik',
    title: 'کمربند چرم کلاسیک',
    category: 'kamar-band',
    prefix: 'KMB-CHR',
    basePrice: 480000,
    discountPrice: null,
    fabricType: 'چرم طبیعی',
    season: 'چهارفصل',
    care: 'تمیزکردن با دستمال خشک؛ پرهیز از تماس با آب.',
    status: 'PUBLISHED',
    metaDescription: 'کمربند چرم طبیعی کلاسیک با سگک فلزی طلایی‌رنگ و عرض ۳ سانتی‌متر؛ مناسب شلوار و دامن.',
    shape: 'belt',
    paragraphs: [
      'کمربند چرم طبیعی با سگک فلزی طلایی‌رنگ و عرض ۳ سانتی‌متر. لبه‌های رنگ‌شدهٔ دستی و سوراخ‌های تنظیم دقیق.',
      'با مانتو، شلوار پارچه‌ای و دامن پلیسه ست می‌شود و به استایل نظم می‌دهد.',
    ],
    colors: [
      { name: 'مشکی', latin: 'BLACK', hex: '#1A1A1A', code: 'BLK', stock: { S: 12, M: 9, L: 4 } },
      { name: 'قهوه‌ای', latin: 'BROWN', hex: '#5B3A22', code: 'BRW', stock: { S: 6, M: 7, L: 2 } },
    ],
  },
  {
    slug: 'shomiz-katan-goldoozi',
    title: 'شومیز کتان گلدوزی',
    category: 'shomiz',
    prefix: 'SHM-GLZ',
    basePrice: 1250000,
    discountPrice: null,
    fabricType: 'کتان',
    season: 'بهار و تابستان',
    care: 'شستشوی دستی؛ اتو از پشت پارچه.',
    status: 'DRAFT',
    metaDescription: 'شومیز کتان با گلدوزی دست‌دوز روی یقه — پیش‌نویس، هنوز منتشر نشده است.',
    shape: 'blouse',
    paragraphs: [
      'شومیز کتان با گلدوزی دست‌دوز روی یقه و سرآستین. نسخهٔ پیش‌نویس برای عکاسی و بازبینی نهایی.',
    ],
    colors: [
      { name: 'سفید', latin: 'WHITE', hex: '#FAFAF7', code: 'WHT', stock: { S: 5, M: 6, L: 4, XL: 2 } },
    ],
  },
  {
    slug: 'manto-zemestani-mooz',
    title: 'مانتو زمستانی فاستونی',
    category: 'manto',
    prefix: 'MNT-FST',
    basePrice: 2150000,
    discountPrice: 1890000,
    fabricType: 'فاستونی',
    season: 'پاییز و زمستان',
    care: 'خشک‌شویی حرفه‌ای.',
    status: 'ARCHIVED',
    metaDescription: 'مانتو فاستونی زمستانی — آرشیوشده و از ویترین خارج شده است.',
    shape: 'coat',
    paragraphs: [
      'مانتو فاستونی با آستر گرم و قد میدی. این مدل آرشیو شده و دیگر عرضه نمی‌شود.',
    ],
    colors: [
      { name: 'خردلی', latin: 'MUSTARD', hex: '#B08A2E', code: 'MTR', stock: { M: 4, L: 2 } },
    ],
  },
];

/** Editorial copy, fabric composition and per-product size guidance. */
const PRODUCT_DETAILS = {
  'manto-katan-jelo-baste': {
    composition: '۷۰٪ کتان، ۳۰٪ ویسکوز',
    sizeGuide: 'برش کمی گشاد و استاندارد؛ اگر بین دو سایز هستید سایز کوچک‌تر را انتخاب کنید.',
  },
  'shomiz-abrishami-yaghe-gard': {
    composition: '۱۰۰٪ ابریشم توت با آستر ویسکوز',
    sizeGuide: 'برش آزاد؛ برای جلوهٔ راحت، سایز معمول خود را سفارش دهید.',
  },
  'daman-plisse-midi': {
    composition: '۹۶٪ پلی‌استر، ۴٪ الاستان',
    sizeGuide: 'کمر کشی با بند تنظیم؛ قد میدی از کمر تا مچ پا حدود ۸۵ سانتی‌متر است.',
  },
  'palto-kashmir-blend': {
    composition: '۷۰٪ کشمیر، ۳۰٪ پشم مرینوس با آستر ساتن',
    sizeGuide: 'برش کمی گشاد برای پوشیدن روی لباس ضخیم؛ قد بلند زیر زانو.',
  },
  'manto-katan-linen-long': {
    composition: '۵۵٪ کتان، ۴۵٪ لینن',
    sizeGuide: 'برش A شکل و قد مچ پا؛ برای انتخاب مطمئن‌تر دور سینه و قد مانتو را بسنجید.',
  },
  'shomiz-satin-yaghe-haft': {
    composition: '۱۰۰٪ ساتن پلی‌استر با زیرآستری نرم',
    sizeGuide: 'برش آزاد در ناحیهٔ کمر؛ سایز معمول بدن را سفارش دهید.',
  },
  'bluz-keshbaf-astin-boland': {
    composition: '۵۰٪ ویسکوز، ۳۰٪ پلی‌استر، ۲۰٪ نایلون',
    sizeGuide: 'بافت کشی با فرم بدن؛ در صورت تردید یک سایز بزرگ‌تر بگیرید.',
  },
  'shalvar-parchei-dampa-goshad': {
    composition: '۹۵٪ پلی‌استر، ۵٪ الاستان',
    sizeGuide: 'کمر کشی و دمپای گشاد؛ قد شلوار حدود ۱۰۲ سانتی‌متر است.',
  },
  'shalvar-jean-raste-momfit': {
    composition: '۹۸٪ پنبه، ۲٪ الاستان',
    sizeGuide: 'برش مام‌فیت با کمر بلند؛ اگر دور باسن شما بین دو سایز است سایز بزرگ‌تر را انتخاب کنید.',
  },
  'shal-kashmir-tarhdar': {
    composition: '۹۰٪ کشمیر، ۱۰٪ پشم',
    sizeGuide: 'تکسایز؛ ابعاد ۱۸۰ در ۷۰ سانتی‌متر.',
  },
  'kif-charm-dastdooz': {
    composition: 'چرم طبیعی گیاه‌دباغی با یراق برنجی',
    sizeGuide: 'تکسایز؛ ابعاد ۲۸ در ۲۰ در ۱۰ سانتی‌متر با بند قابل تنظیم.',
  },
  'kamar-band-charm-kelassik': {
    composition: 'چرم طبیعی با سگک فلزی طلایی‌رنگ',
    sizeGuide: 'عرض ۳ سانتی‌متر؛ سایز S تا کمر ۶۸–۷۴، M تا ۷۴–۸۲ و L تا ۸۲–۹۲ سانتی‌متر.',
  },
  'shomiz-katan-goldoozi': {
    composition: '۱۰۰٪ کتان با گلدوزی دست‌دوز',
    sizeGuide: 'برش استاندارد؛ سایز معمول بدن را انتخاب کنید.',
  },
  'manto-zemestani-mooz': {
    composition: '۶۵٪ پشم، ۳۵٪ پلی‌استر با آستر گرم',
    sizeGuide: 'برش راسته و قد میدی؛ سایز معمول خود را سفارش دهید.',
  },
};

function variantsOf(product) {
  const list = [];
  for (const color of product.colors) {
    for (const [size, stock] of Object.entries(color.stock)) {
      const sku = `${product.prefix}-${color.code}-${size}`;
      list.push({
        sku,
        productSlug: product.slug,
        colorName: color.name,
        colorHex: color.hex,
        latin: color.latin,
        size: size === 'OS' ? SINGLE_SIZE : size,
        sizeKey: size,
        stock,
        priceOverride: color.override?.[size] ?? null,
        isActive: !(color.inactive ?? []).includes(size),
      });
    }
  }
  return list;
}

// ---------------------------------------------------------------------------
// Curated editorial photography (local JPEG sources -> 1200x1500 4:5 assets)
// ---------------------------------------------------------------------------
const PHOTO_SOURCE_DIR = path.resolve(ROOT, 'seed-media', 'rich');
const SPIN_SAMPLE_DIR = path.resolve(ROOT, 'seed-media', 'spin');
const SPIN_FRAME_COUNT = 10;
const SPIN_REAL_FRAME_COUNT = 24;
const SPIN_PRODUCTS = new Set(['palto-kashmir-blend', 'manto-katan-jelo-baste']);
/** Products whose 360° set is a real 24-frame garment sample (folder name). */
const SPIN_REAL_SAMPLES = new Map([['shomiz-abrishami-yaghe-gard', 'tshirt-aqua']]);

function assetSlug(latin) {
  return latin.toLowerCase().replace(/\s+/g, '-');
}

let sourceFiles;
async function resolvePhotoSource(product, color) {
  if (!sourceFiles) {
    sourceFiles = new Set(await readdir(PHOTO_SOURCE_DIR));
  }
  const candidates = [
    `${product.slug}-${assetSlug(color.latin)}.jpg`,
    `${product.slug}-${assetSlug(product.colors[0].latin)}.jpg`,
  ];
  const found = candidates.find((file) => sourceFiles.has(file));
  if (!found) {
    throw new Error(`no curated photo for ${product.slug} (${color.latin}) in ${PHOTO_SOURCE_DIR}`);
  }
  return path.join(PHOTO_SOURCE_DIR, found);
}

const renderedPhotos = new Map();

async function renderPhoto(sourcePath, view) {
  const key = `${sourcePath}:${view}`;
  const cached = renderedPhotos.get(key);
  if (cached) return cached;

  const image = sharp(sourcePath);
  const meta = await image.metadata();
  const width = meta.width ?? 880;
  const height = meta.height ?? 1184;

  let crop;
  if (view === 'main') {
    // 4:5 crop of the 3:4 editorial source, framed around the full garment.
    const cropHeight = Math.min(height, Math.round((width * 5) / 4));
    crop = image.extract({
      left: 0,
      top: Math.round((height - cropHeight) * 0.35),
      width,
      height: cropHeight,
    });
  } else {
    // Detail crop: fabric, stitching and finishing in the 4:5 frame.
    const cropWidth = Math.round(width * 0.68);
    const cropHeight = Math.min(height, Math.round((cropWidth * 5) / 4));
    crop = image.extract({
      left: Math.round((width - cropWidth) / 2),
      top: Math.round((height - cropHeight) * 0.42),
      width: cropWidth,
      height: cropHeight,
    });
  }

  const bytes = await crop
    .resize(1200, 1500, { fit: 'cover' })
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();
  const stored = await storeJpegBytes(bytes);
  renderedPhotos.set(key, stored);
  return stored;
}

const renderedSpinFrames = new Map();

async function renderSpinFrames(sourcePath) {
  const cached = renderedSpinFrames.get(sourcePath);
  if (cached) return cached;

  const image = sharp(sourcePath);
  const meta = await image.metadata();
  const width = meta.width ?? 880;
  const height = meta.height ?? 1184;
  const cropHeight = Math.min(height, Math.round((width * 5) / 4));
  const base = await image
    .extract({
      left: 0,
      top: Math.round((height - cropHeight) * 0.35),
      width,
      height: cropHeight,
    })
    .resize(1200, 1500, { fit: 'cover' })
    .jpeg({ quality: 90 })
    .toBuffer();
  const backdrop = await sharp(base).blur(26).modulate({ brightness: 0.95 }).toBuffer();

  const urls = [];
  for (let frame = 0; frame < SPIN_FRAME_COUNT; frame += 1) {
    // A smooth left-right turntable turn around the garment's own studio shot.
    // Width follows cosine and position follows sine, so all 10 frames differ.
    const phase = (frame / SPIN_FRAME_COUNT) * Math.PI * 2;
    const scaleX = 0.86 + 0.14 * (0.5 + 0.5 * Math.cos(phase));
    const targetWidth = Math.round(1200 * scaleX);
    const shift = Math.round(Math.sin(phase) * 20);
    const left = Math.round((1200 - targetWidth) / 2 + shift);
    const turned = await sharp(base).resize(targetWidth, 1500, { fit: 'fill' }).toBuffer();
    const bytes = await sharp(backdrop)
      .composite([{ input: turned, left, top: 0 }])
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer();
    const stored = await storeJpegBytes(bytes);
    urls.push(stored.publicUrl);
  }
  renderedSpinFrames.set(sourcePath, urls);
  return urls;
}

const renderedRealSpinFrames = new Map();

async function renderRealSpinFrames(sampleName) {
  const cached = renderedRealSpinFrames.get(sampleName);
  if (cached) return cached;

  const dir = path.join(SPIN_SAMPLE_DIR, sampleName);
  const names = (await readdir(dir)).filter((name) => name.endsWith('.webp')).sort();
  if (names.length !== SPIN_REAL_FRAME_COUNT) {
    throw new Error(`spin sample ${sampleName} must contain ${SPIN_REAL_FRAME_COUNT} frames (found ${names.length})`);
  }
  const urls = [];
  for (const name of names) {
    // Each real frame is cropped to the editorial 4:5 ratio (1200x1500).
    const bytes = await sharp(path.join(dir, name))
      .resize(1200, 1500, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    const stored = await storeJpegBytes(bytes);
    urls.push(stored.publicUrl);
  }
  renderedRealSpinFrames.set(sampleName, urls);
  return urls;
}

async function ensureMediaDir() {
  await mkdir(path.join(MEDIA_DIR, 'products', 'sha256'), { recursive: true });
}

async function storeJpegBytes(bytes) {
  const hash = createHash('sha256').update(bytes).digest('hex');
  const storagePath = `products/sha256/${hash.slice(0, 2)}/${hash}.jpg`;
  const absolute = path.join(MEDIA_DIR, storagePath);
  try {
    await access(absolute);
  } catch {
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, bytes, { flag: 'wx' }).catch((error) => {
      if (error?.code !== 'EEXIST') throw error;
    });
  }
  return { storagePath, publicUrl: `/media/${storagePath}` };
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------
const CARRIERS = {
  POST_PISHTAZ: { id: 'POST_PISHTAZ', name: 'پست ایران (پیشتاز)', shipping: 45000 },
  TIPAX_PAY_ON_DELIVERY: { id: 'TIPAX_PAY_ON_DELIVERY', name: 'تیپاکس', shipping: 0 },
};

const CUSTOMERS = {
  sara: { fullName: 'سارا محمدی', phone: '09121234567', postalCode: '1968734512', address: 'تهران، تهران، خیابان ولیعصر، کوچهٔ یاس، پلاک ۱۲، واحد ۳' },
  negar: { fullName: 'نگار کریمی', phone: '09351112233', postalCode: '8146912357', address: 'اصفهان، اصفهان، خیابان چهارباغ بالا، کوچهٔ گلستان، پلاک ۲۴، واحد ۵' },
  maryam: { fullName: 'مریم رضایی', phone: '09171234567', postalCode: '7134589021', address: 'شیراز، شیراز، بلوار زند، کوچهٔ ارغوان، پلاک ۸، واحد ۲' },
  zahra: { fullName: 'زهرا حسینی', phone: '09151112233', postalCode: '9187654321', address: 'مشهد، مشهد، احمدآباد، خیابان عارف، پلاک ۳۱، واحد ۷' },
  fatemeh: { fullName: 'فاطمه احمدی', phone: '09361234567', postalCode: '5163748290', address: 'تبریز، تبریز، خیابان ولیعصر، کوچهٔ شکوفه، پلاک ۵، واحد ۱' },
  elham: { fullName: 'الهام موسوی', phone: '09131112233', postalCode: '4173658291', address: 'رشت، گیلان، خیابان معلم، کوچهٔ سرو، پلاک ۱۷، واحد ۴' },
  narges: { fullName: 'نرگس عبدی', phone: '09391234567', postalCode: '3154876219', address: 'کرج، البرز، عظیمیه، بلوار کاج، پلاک ۹، واحد ۶' },
  shiva: { fullName: 'شیوا تهرانی', phone: '09191112233', postalCode: '8913647251', address: 'یزد، یزد، خیابان کاشانی، کوچهٔ باغ ملی، پلاک ۲۲' },
  mina: { fullName: 'مینا صادقی', phone: '09331112233', postalCode: '6158743920', address: 'اهواز، خوزستان، کیانپارس، خیابان اصلی، پلاک ۴۰، واحد ۹' },
};

/** from -> to steps after creation (sources chosen per transition). */
const PATHS = {
  PENDING: [],
  PAID: [['PENDING', 'PAID', 'PAYMENT_CALLBACK']],
  PROCESSING: [['PENDING', 'PAID', 'PAYMENT_CALLBACK'], ['PAID', 'PROCESSING', 'MERCHANT_PANEL']],
  SHIPPED: [['PENDING', 'PAID', 'PAYMENT_CALLBACK'], ['PAID', 'PROCESSING', 'MERCHANT_PANEL'], ['PROCESSING', 'SHIPPED', 'MERCHANT_PANEL']],
  DELIVERED: [['PENDING', 'PAID', 'PAYMENT_CALLBACK'], ['PAID', 'PROCESSING', 'MERCHANT_PANEL'], ['PROCESSING', 'SHIPPED', 'MERCHANT_PANEL'], ['SHIPPED', 'DELIVERED', 'MERCHANT_PANEL']],
  CANCELLED: [['PENDING', 'CANCELLED', 'SYSTEM']],
  'CANCELLED_PAID': [['PENDING', 'PAID', 'PAYMENT_CALLBACK'], ['PAID', 'CANCELLED', 'MERCHANT_PANEL']],
  RETURNED: [['PENDING', 'PAID', 'PAYMENT_CALLBACK'], ['PAID', 'PROCESSING', 'MERCHANT_PANEL'], ['PROCESSING', 'SHIPPED', 'MERCHANT_PANEL'], ['SHIPPED', 'DELIVERED', 'MERCHANT_PANEL'], ['DELIVERED', 'RETURNED', 'MERCHANT_PANEL']],
  REFUNDED: [['PENDING', 'PAID', 'PAYMENT_CALLBACK'], ['PAID', 'PROCESSING', 'MERCHANT_PANEL'], ['PROCESSING', 'SHIPPED', 'MERCHANT_PANEL'], ['SHIPPED', 'DELIVERED', 'MERCHANT_PANEL'], ['DELIVERED', 'RETURNED', 'MERCHANT_PANEL'], ['RETURNED', 'REFUNDED', 'MERCHANT_PANEL']],
};

const ORDERS = [
  { key: 'ord-01', customer: 'sara', status: 'PENDING', path: 'PENDING', paymentMethod: 'ONLINE', carrier: 'POST_PISHTAZ', discount: 0, daysAgo: 0.2, items: [['MNT-KTN-BLK-M', 1]], paymentRefId: null, tracking: null },
  { key: 'ord-02', customer: 'negar', status: 'PENDING', path: 'PENDING', paymentMethod: 'CASH_ON_DELIVERY', carrier: 'TIPAX_PAY_ON_DELIVERY', discount: 0, daysAgo: 1, items: [['BLZ-KSH-BLK-M', 2]], paymentRefId: null, tracking: null },
  { key: 'ord-03', customer: 'maryam', status: 'PAID', path: 'PAID', paymentMethod: 'ONLINE', carrier: 'POST_PISHTAZ', discount: 200000, daysAgo: 3, items: [['SHM-STN-BRN-M', 1], ['KMB-CHR-BLK-M', 1]], paymentRefId: 'ZP-SEED-1003', tracking: null },
  { key: 'ord-04', customer: 'zahra', status: 'PAID', path: 'PAID', paymentMethod: 'CASH_ON_DELIVERY', carrier: 'TIPAX_PAY_ON_DELIVERY', discount: 0, daysAgo: 4, items: [['PLT-KSH-CML-L', 1]], paymentRefId: null, tracking: null },
  { key: 'ord-05', customer: 'fatemeh', status: 'PROCESSING', path: 'PROCESSING', paymentMethod: 'ONLINE', carrier: 'POST_PISHTAZ', discount: 0, daysAgo: 6, items: [['SLV-JEN-DRK-M', 1], ['SHL-KSH-CHR-OS', 1]], paymentRefId: 'ZP-SEED-1005', tracking: null },
  { key: 'ord-06', customer: 'sara', status: 'PROCESSING', path: 'PROCESSING', paymentMethod: 'CASH_ON_DELIVERY', carrier: 'TIPAX_PAY_ON_DELIVERY', discount: 0, daysAgo: 7, items: [['KIF-CHR-HNY-OS', 1]], paymentRefId: null, tracking: null },
  { key: 'ord-07', customer: 'elham', status: 'SHIPPED', path: 'SHIPPED', paymentMethod: 'ONLINE', carrier: 'POST_PISHTAZ', discount: 100000, daysAgo: 9, items: [['MNT-LNN-CRM-M', 1], ['SHM-ABR-WHT-M', 1]], paymentRefId: 'ZP-SEED-1007', tracking: '24IR1029384756' },
  { key: 'ord-08', customer: 'narges', status: 'SHIPPED', path: 'SHIPPED', paymentMethod: 'CASH_ON_DELIVERY', carrier: 'TIPAX_PAY_ON_DELIVERY', discount: 0, daysAgo: 10, items: [['DMN-PLS-BLK-L', 1]], paymentRefId: null, tracking: 'TPX884120937561' },
  { key: 'ord-09', customer: 'shiva', status: 'DELIVERED', path: 'DELIVERED', paymentMethod: 'ONLINE', carrier: 'POST_PISHTAZ', discount: 0, daysAgo: 15, items: [['SHM-STN-EMR-L', 1], ['KMB-CHR-BRW-M', 1]], paymentRefId: 'ZP-SEED-1009', tracking: '24IR556712349801' },
  { key: 'ord-10', customer: 'mina', status: 'DELIVERED', path: 'DELIVERED', paymentMethod: 'CASH_ON_DELIVERY', carrier: 'TIPAX_PAY_ON_DELIVERY', discount: 0, daysAgo: 20, items: [['PLT-KSH-BLK-M', 1]], paymentRefId: null, tracking: 'TPX771209384512' },
  { key: 'ord-11', customer: 'negar', status: 'CANCELLED', path: 'CANCELLED', paymentMethod: 'ONLINE', carrier: 'POST_PISHTAZ', discount: 0, daysAgo: 5, items: [['MNT-KTN-CRM-M', 1]], paymentRefId: null, tracking: null },
  { key: 'ord-12', customer: 'maryam', status: 'CANCELLED', path: 'CANCELLED_PAID', paymentMethod: 'ONLINE', carrier: 'POST_PISHTAZ', discount: 0, daysAgo: 12, items: [['SHL-KSH-BRG-OS', 1]], paymentRefId: 'ZP-SEED-1012', tracking: null },
  { key: 'ord-13', customer: 'zahra', status: 'RETURNED', path: 'RETURNED', paymentMethod: 'ONLINE', carrier: 'POST_PISHTAZ', discount: 0, daysAgo: 25, items: [['BLZ-KSH-PNK-M', 1]], paymentRefId: 'ZP-SEED-1013', tracking: '24IR9988776655' },
  { key: 'ord-14', customer: 'fatemeh', status: 'REFUNDED', path: 'REFUNDED', paymentMethod: 'ONLINE', carrier: 'POST_PISHTAZ', discount: 150000, daysAgo: 32, items: [['SLV-JEN-DRK-L', 1], ['SLV-CRP-NVY-M', 1]], paymentRefId: 'ZP-SEED-1014', tracking: '24IR1122334455' },
];

function stableUuid(label) {
  const hex = createHash('sha256').update(`rich-seed:${label}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function hoursAgo(daysAgo) {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const client = new Client({ connectionString: rawUrl });
await client.connect();

try {
  await client.query('begin');

  // 1. Categories (parents first, then subcategories; legacy manto/shomiz are re-parented)
  const categoryIds = new Map();
  for (const category of CATEGORIES) {
    const parentId = category.parent ? categoryIds.get(category.parent) : null;
    if (category.parent && !parentId) throw new Error(`missing parent ${category.parent}`);
    const res = await client.query(
      `insert into commerce.categories (name, slug, parent_id, description, updated_at)
       values ($1, $2, $3, $4, now())
       on conflict (slug) do update
         set name = excluded.name, parent_id = excluded.parent_id,
             description = excluded.description, updated_at = now()
       returning id`,
      [category.name, category.slug, parentId, category.description],
    );
    categoryIds.set(category.slug, res.rows[0].id);
  }
  // legacy daman category stays top-level; make sure its id is known
  const damanRes = await client.query(`select id from commerce.categories where slug = 'daman'`);
  if (damanRes.rows[0]) {
    categoryIds.set('daman', damanRes.rows[0].id);
  } else {
    const created = await client.query(
      `insert into commerce.categories (name, slug, description) values ('دامن', 'daman', 'دامن‌های میدی و بلند') returning id`,
    );
    categoryIds.set('daman', created.rows[0].id);
  }

  // 2. Products
  const productIds = new Map();
  for (const product of PRODUCTS) {
    const categoryId = categoryIds.get(product.category);
    if (!categoryId) throw new Error(`unknown category ${product.category}`);
    const detail = PRODUCT_DETAILS[product.slug];
    if (!detail) throw new Error(`missing product details for ${product.slug}`);
    const paragraphs = [
      ...product.paragraphs,
      `ترکیب پارچه: ${detail.composition}`,
      `راهنمای اندازه: ${detail.sizeGuide}`,
    ];
    const descriptionHtml = html(paragraphs);
    let spinFrames = null;
    const realSample = SPIN_REAL_SAMPLES.get(product.slug);
    if (realSample) {
      spinFrames = JSON.stringify(await renderRealSpinFrames(realSample));
    } else if (SPIN_PRODUCTS.has(product.slug)) {
      const sourcePath = await resolvePhotoSource(product, product.colors[0]);
      spinFrames = JSON.stringify(await renderSpinFrames(sourcePath));
    }
    const res = await client.query(
      `insert into commerce.products
         (category_id, title, slug, base_price, discount_price, description_raw, description_html,
          fabric_type, season, care_instructions, status, meta_description, spin_frames, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::commerce.product_status, $12, $13::jsonb, now())
       on conflict (slug) do update
         set category_id = excluded.category_id, title = excluded.title,
             base_price = excluded.base_price, discount_price = excluded.discount_price,
             description_raw = excluded.description_raw, description_html = excluded.description_html,
             fabric_type = excluded.fabric_type, season = excluded.season,
             care_instructions = excluded.care_instructions, status = excluded.status,
             meta_description = excluded.meta_description, spin_frames = excluded.spin_frames,
             updated_at = now()
       returning id`,
      [
        categoryId, product.title, product.slug, product.basePrice, product.discountPrice,
        paragraphs.join('\n\n'), descriptionHtml, product.fabricType, product.season,
        product.care, product.status, product.metaDescription, spinFrames,
      ],
    );
    productIds.set(product.slug, res.rows[0].id);
  }

  // 3. Variants
  let variantCount = 0;
  for (const product of PRODUCTS) {
    const productId = productIds.get(product.slug);
    for (const variant of variantsOf(product)) {
      await client.query(
        `insert into commerce.product_variants
           (product_id, sku, color_name, color_hex, size, stock_quantity, price_override, is_active)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict (sku) do update
           set product_id = excluded.product_id, color_name = excluded.color_name,
               color_hex = excluded.color_hex, size = excluded.size,
               stock_quantity = excluded.stock_quantity,
               price_override = excluded.price_override, is_active = excluded.is_active`,
        [productId, variant.sku, variant.colorName, variant.colorHex, variant.size, variant.stock, variant.priceOverride, variant.isActive],
      );
      variantCount += 1;
    }
  }

  // Variant + product lookup for orders
  const variantRows = await client.query(
    `select v.id, v.sku, v.product_id, v.price_override, v.color_name, v.size,
            p.base_price, p.discount_price, p.slug as product_slug
       from commerce.product_variants v
       join commerce.products p on p.id = v.product_id
      where p.slug = any($1::text[])`,
    [PRODUCTS.map((p) => p.slug)],
  );
  const variantsBySku = new Map(variantRows.rows.map((row) => [row.sku, row]));

  // 4. Images (delete + re-insert for the seeded products; files are content-addressed)
  await ensureMediaDir();
  const seededProductIds = [...productIds.values()];
  await client.query(`delete from commerce.product_images where product_id = any($1::uuid[])`, [seededProductIds]);
  let imageCount = 0;
  for (const product of PRODUCTS) {
    const productId = productIds.get(product.slug);
    let displayOrder = 0;
    for (const color of product.colors) {
      const firstOfColor = variantsOf(product).find((v) => v.colorName === color.name);
      const variantRow = variantsBySku.get(firstOfColor.sku);
      if (!variantRow) throw new Error(`variant not found after upsert: ${firstOfColor.sku}`);
      const sourcePath = await resolvePhotoSource(product, color);
      for (const view of ['main', 'detail']) {
        const stored = await renderPhoto(sourcePath, view);
        await client.query(
          `insert into commerce.product_images
             (product_id, variant_id, storage_path, public_url, display_order, is_primary)
           values ($1, $2, $3, $4, $5, $6)`,
          [productId, variantRow.id, stored.storagePath, stored.publicUrl, displayOrder, displayOrder === 0],
        );
        displayOrder += 1;
        imageCount += 1;
      }
    }
  }

  // 5. Coupons (valid active codes + exhausted / expired edge cases)
  const now = new Date();
  const inDays = (days) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  const coupons = [
    { code: 'NOWRUZ30', type: 'PERCENT', value: 30, minSpend: 2500000, usageLimit: 100, usedCount: 4, active: true, expiresAt: inDays(96), description: 'جشنوارهٔ نوروزی — ۳۰٪ تخفیف روی سبدهای بالای ۲٬۵۰۰٬۰۰۰ تومان' },
    { code: 'WELCOME15', type: 'PERCENT', value: 15, minSpend: 1000000, usageLimit: 500, usedCount: 18, active: true, expiresAt: inDays(290), description: 'کد خوش‌آمد مشتریان تازه — ۱۵٪ تخفیف' },
    { code: 'YALDA20', type: 'PERCENT', value: 20, minSpend: 1200000, usageLimit: 80, usedCount: 3, active: true, expiresAt: inDays(20), description: 'شب یلدا — ۲۰٪ تخفیف روی سبدهای بالای ۱٬۲۰۰٬۰۰۰ تومان' },
    { code: 'SPRING200', type: 'FIXED', value: 200000, minSpend: 1500000, usageLimit: 50, usedCount: 7, active: true, expiresAt: inDays(122), description: '۲۰۰٬۰۰۰ تومان تخفیف نقدی روی خرید بالای ۱٬۵۰۰٬۰۰۰ تومان' },
    { code: 'ATELIER100', type: 'FIXED', value: 100000, minSpend: 700000, usageLimit: 20, usedCount: 20, active: true, expiresAt: inDays(60), description: '۱۰۰٬۰۰۰ تومان تخفیف — سقف استفاده تکمیل شده (آزمون رد کد)' },
    { code: 'VINTAGE10', type: 'PERCENT', value: 10, minSpend: 0, usageLimit: 30, usedCount: 2, active: true, expiresAt: inDays(-14), description: 'کد منقضی‌شده برای آزمون رد تخفیف' },
    { code: 'INTERNAL50', type: 'PERCENT', value: 50, minSpend: 0, usageLimit: 10, usedCount: 0, active: false, expiresAt: inDays(30), description: 'کد غیرفعال برای آزمون رد تخفیف' },
  ];
  for (const coupon of coupons) {
    await client.query(
      `insert into commerce.coupons
         (code, discount_type, discount_value, min_spend, usage_limit, used_count, is_active, expires_at, description, updated_at)
       values ($1, $2::commerce.discount_type, $3, $4, $5, $6, $7, $8, $9, now())
       on conflict (code) do update
         set discount_type = excluded.discount_type, discount_value = excluded.discount_value,
             min_spend = excluded.min_spend, usage_limit = excluded.usage_limit,
             used_count = excluded.used_count, is_active = excluded.is_active,
             expires_at = excluded.expires_at, description = excluded.description, updated_at = now()`,
      [coupon.code, coupon.type, coupon.value, coupon.minSpend, coupon.usageLimit, coupon.usedCount, coupon.active, coupon.expiresAt, coupon.description],
    );
  }

  // 6. Customers
  const customerIds = new Map();
  for (const [key, customer] of Object.entries(CUSTOMERS)) {
    const res = await client.query(
      `insert into commerce.customers (full_name, phone_number, address, postal_code, updated_at)
       values ($1, $2, $3, $4, now())
       on conflict (phone_number) do update
         set full_name = excluded.full_name, address = excluded.address,
             postal_code = excluded.postal_code, updated_at = now()
       returning id`,
      [customer.fullName, customer.phone, customer.address, customer.postalCode],
    );
    customerIds.set(key, res.rows[0].id);
  }

  // 7. Orders (insert-once via deterministic idempotency key)
  let insertedOrders = 0;
  for (const order of ORDERS) {
    const idempotencyKey = stableUuid(order.key);
    const existing = await client.query(
      `select id from commerce.orders where idempotency_key = $1`,
      [idempotencyKey],
    );
    if (existing.rows.length > 0) continue;

    const carrier = CARRIERS[order.carrier];
    let subtotal = 0;
    const lineItems = [];
    for (const [sku, quantity] of order.items) {
      const variant = variantsBySku.get(sku);
      if (!variant) throw new Error(`order ${order.key}: variant ${sku} not found`);
      const unitPrice = Number(variant.price_override ?? variant.discount_price ?? variant.base_price);
      subtotal += unitPrice * quantity;
      lineItems.push({ variantId: variant.id, quantity, unitPrice });
    }
    const shippingAmount = order.paymentMethod === 'CASH_ON_DELIVERY' ? 0 : carrier.shipping;
    const totalAmount = subtotal - order.discount + shippingAmount;
    if (totalAmount < 0) throw new Error(`order ${order.key}: negative total`);

    const createdAt = hoursAgo(order.daysAgo);
    const steps = PATHS[order.path];
    let lastAt = createdAt;
    const history = [{ from: null, to: 'PENDING', source: 'STOREFRONT', at: createdAt }];
    let cursor = createdAt.getTime();
    for (const [from, to, source] of steps) {
      cursor += (to === 'PAID' ? 12 : to === 'PROCESSING' ? 6 : 18) * 60 * 60 * 1000;
      const at = new Date(cursor);
      history.push({ from, to, source, at });
      lastAt = at;
    }
    if (lastAt.getTime() > Date.now()) lastAt = createdAt;

    const customer = CUSTOMERS[order.customer];
    const inserted = await client.query(
      `insert into commerce.orders
         (customer_id, total_amount, discount_amount, shipping_amount, status, payment_ref_id,
          shipping_address, tracking_code, created_at, updated_at, carrier_id, carrier_name,
          payment_method, idempotency_key)
       values ($1, $2, $3, $4, $5::commerce.order_status, $6, $7, $8, $9, $10, $11, $12,
               $13::commerce.order_payment_method, $14)
       returning id`,
      [
        customerIds.get(order.customer), totalAmount, order.discount, shippingAmount,
        order.status, order.paymentRefId, customer.address, order.tracking,
        createdAt, lastAt, carrier.id, carrier.name, order.paymentMethod, idempotencyKey,
      ],
    );
    const orderId = inserted.rows[0].id;
    for (const item of lineItems) {
      await client.query(
        `insert into commerce.order_items (order_id, variant_id, quantity, unit_price)
         values ($1, $2, $3, $4)`,
        [orderId, item.variantId, item.quantity, item.unitPrice],
      );
    }
    for (const step of history) {
      await client.query(
        `insert into commerce.order_status_history (order_id, from_status, to_status, source, created_at)
         values ($1, $2::commerce.order_status, $3::commerce.order_status, $4::commerce.order_status_source, $5)`,
        [orderId, step.from, step.to, step.source, step.at],
      );
    }
    insertedOrders += 1;
  }

  await client.query('commit');
  console.log(`db:seed:rich committed`);
  console.log(`  target     = ${target.hostname}:${target.port || '5432'}/${dbName}`);
  console.log(`  media dir  = ${MEDIA_DIR}`);
  console.log(`  categories=${CATEGORIES.length} (+ legacy daman)  products=${PRODUCTS.length}  variants=${variantCount}`);
  console.log(`  images=${imageCount}  coupons=${coupons.length}  customers=${Object.keys(CUSTOMERS).length}  newOrders=${insertedOrders}/${ORDERS.length}`);
} catch (error) {
  await client.query('rollback').catch(() => {});
  console.error('db:seed:rich failed — rolled back:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end();
}
