#!/usr/bin/env node
/**
 * D-205 Phase 0 — seller account creation helper (NO self-signup).
 *
 * The plan says seller accounts are created/approved by the owner and there is
 * no open self-signup in Phase 0. The smallest safe creation path is this
 * documented helper: it writes the `commerce.users` row (role = SELLER, phone,
 * scrypt hash) and the `commerce.sellers` row (status PENDING by default, or
 * ACTIVE/SUSPENDED when asked) in ONE transaction on the local disposable
 * harness. `/admin/sellers` (the owner's admin page) arrives with a later
 * phase; this script does not touch the admin panel.
 *
 * WHY A SCRIPT AND NOT A PAGE: the admin panel stays functionally untouched in
 * Phase 0. This helper is the only creation path and it is fail-closed: it
 * refuses any target that is not loopback on port 55431 (the harness), just
 * like `db:seed` and `db:reset`. It never guesses a target and never writes
 * to the canonical instance, staging, production or the demo database (55433).
 *
 * Usage (from `commerce/`):
 *
 *   npm run seller:create -- \
 *     --phone 09120000001 \
 *     --password 'a test password' \
 *     --shop-name 'فروشگاه نمونه' \
 *     --slug sample-shop \
 *     [--status pending|active|suspended] \
 *     [--commission 15]
 *
 * `--commission` is optional: omitted = no individual override (NULL), so the
 * global default commission (10%) applies; a supplied value is a whole percent
 * 0..100 stored as that seller's override.
 *
 *   # or omit --password to read one line from stdin (not echoed):
 *   npm run seller:create -- --phone 09120000001 --shop-name '…' --slug … --status active
 *
 * Password: passing it as an argument leaves it in your shell history. For a
 * value you care about, use the stdin form. The password is NEVER written to
 * disk by this script; only its scrypt hash is stored. The hash format is
 * `scrypt:16384:8:1:saltHex:keyHex` — the same format `verifySellerPassword`
 * (and `scripts/hash-admin-password.mjs`) produces and the login verifier
 * accepts, colon-delimited so neither Docker Compose nor Next.js expands it.
 *
 * A duplicate phone or shop slug is refused (exit 1) and NOTHING is written:
 * the transaction rolls back and the message says which field collided. The
 * script prints the new seller id / user id / status — never a secret.
 */
import { randomBytes, scryptSync } from 'node:crypto';
import { createInterface } from 'node:readline';
import { Client } from 'pg';

// Kept in sync with src/server/auth/admin-auth.ts (the one scrypt format).
const N = 16_384;
const R = 8;
const P = 1;
const KEY_LENGTH = 32;

const HARNESS_PORT = (process.env.COMMERCE_DB_PORT || '55431').trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const STATUSES = { pending: 'PENDING', active: 'ACTIVE', suspended: 'SUSPENDED' };

/** Driver errors are reported by name/code/message; never the connection string. */
function describe(error) {
  if (!(error instanceof Error)) return 'unknown error';
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String(error.code)
      : 'n/a';
  return `${error.name} (${code}): ${error.message}`;
}

function hash(password) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, KEY_LENGTH, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('hex'), key.toString('hex')].join(':');
}

/** Persian (۰–۹) and Arabic-Indic (٠–٩) digits → ASCII, then normalise `09…`. */
function normalizePhone(raw) {
  let text = String(raw ?? '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\s\-()]/g, '');
  if (text.startsWith('+98')) {
    text = `0${text.slice(3)}`;
  } else if (text.startsWith('0098')) {
    text = `0${text.slice(4)}`;
  } else if (text.startsWith('98') && text.length === 12) {
    text = `0${text.slice(2)}`;
  } else if (text.length === 10 && text.startsWith('9')) {
    text = `0${text}`;
  }
  return /^09\d{9}$/.test(text) ? text : null;
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) {
      continue;
    }
    const eq = token.indexOf('=');
    if (eq !== -1) {
      out[token.slice(2, eq)] = token.slice(eq + 1);
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      out[key] = next;
      i += 1;
    } else {
      out[key] = true;
    }
  }
  return out;
}

async function readStdinLine() {
  if (process.stdin.isTTY) {
    process.stderr.write('seller password (input is shown): ');
  }
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const line = await new Promise((resolve) => rl.once('line', resolve));
  rl.close();
  return line;
}

function refuse(message) {
  console.error(`seller:create refused — ${message}`);
  process.exit(1);
}

const raw = process.env.COMMERCE_DATABASE_URL?.trim();
if (!raw) {
  refuse(
    'COMMERCE_DATABASE_URL is not set. This helper never guesses a target database (e.g. COMMERCE_DATABASE_URL=postgresql://commerce_smoke:commerce_smoke_local_only@127.0.0.1:55431/commerce_smoke).',
  );
}

let target;
try {
  target = new URL(raw);
} catch {
  refuse('COMMERCE_DATABASE_URL is not a parseable URL.');
}

const host = target.hostname;
const port = target.port || '5432';
if (!LOOPBACK_HOSTS.has(host) || port !== HARNESS_PORT) {
  refuse(
    [
      'refusing a non-harness target:',
      `  host=${host} port=${port}`,
      `  the helper only acts on loopback:${HARNESS_PORT} (the disposable harness),`,
      '  never on the canonical instance, staging, production or the demo DB (55433).',
    ].join('\n'),
  );
}

const args = parseArgs(process.argv.slice(2));
const phone = normalizePhone(args.phone);
if (phone === null) {
  refuse('--phone must be an Iranian mobile number (11 digits, starts with 09, e.g. 09120000001).');
}
const shopName = typeof args['shop-name'] === 'string' ? args['shop-name'].trim() : '';
if (shopName.length === 0 || shopName.length > 255) {
  refuse('--shop-name is required (1–255 characters).');
}
const slug = typeof args.slug === 'string' ? args.slug.trim() : '';
if (!SLUG_RE.test(slug) || slug.length > 255) {
  refuse('--slug is required and must be latin lowercase letters, digits and hyphens (e.g. sample-shop).');
}
const statusKey = typeof args.status === 'string' ? args.status.trim().toLowerCase() : 'pending';
const status = STATUSES[statusKey];
if (status === undefined) {
  refuse('--status must be one of: pending (default), active, suspended.');
}
let commission = null;
if (args.commission !== undefined) {
  const parsed = Number(args.commission);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100) {
    refuse('--commission must be a whole number between 0 and 100.');
  }
  commission = parsed;
}

const password =
  typeof args.password === 'string' ? args.password : await readStdinLine();
if (typeof password !== 'string' || password.length === 0) {
  refuse('a non-empty password is required (--password or one line on stdin).');
}

const passwordHash = hash(password);

const client = new Client({ connectionString: raw });
try {
  await client.connect();
} catch (error) {
  console.error(
    `seller:create could not connect to ${host}:${port} — is the harness running (\`npm run db:up\`)?`,
  );
  console.error(`  ${describe(error)}`);
  process.exit(1);
}

try {
  // Fail closed with an actionable message instead of a raw 42P01: the helper
  // assumes the committed migrations are applied, it never creates the schema.
  const schema = await client.query(
    `select to_regclass('commerce.sellers') as sellers, to_regclass('commerce.users') as users`,
  );
  if (schema.rows[0]?.sellers === null || schema.rows[0]?.users === null) {
    refuse(
      'schema "commerce" has no sellers/users tables; apply the D-205 Phase 0 migration first (`npm run db:migrate`).',
    );
  }

  await client.query('begin');
  try {
    const existing = await client.query(
      `select id, user_id, slug, phone, status from commerce.sellers
        where phone = $1 or slug = $2 limit 1`,
      [phone, slug],
    );
    if (existing.rows.length > 0) {
      const row = existing.rows[0];
      await client.query('rollback');
      const field = row.phone === phone ? 'phone' : 'slug';
      console.error(
        `seller:create refused — a seller already holds that ${field} (seller ${row.id}, status ${row.status}); nothing written.`,
      );
      process.exitCode = 1;
    } else {
      const user = await client.query(
        `insert into commerce.users (role, phone, password_hash)
         values ('SELLER', $1, $2)
         returning id`,
        [phone, passwordHash],
      );
      const userId = user.rows[0]?.id;
      if (!userId) {
        throw new Error('user insert returned no row');
      }
      const seller = await client.query(
        `insert into commerce.sellers
           (user_id, shop_name, slug, phone, status, commission_percent)
         values ($1, $2, $3, $4, $5, $6)
         returning id, status, commission_percent, created_at`,
        [userId, shopName, slug, phone, status, commission],
      );
      const row = seller.rows[0];
      if (!row) {
        throw new Error('seller insert returned no row');
      }
      await client.query('commit');
      console.log(`seller:create target = ${host}:${port} (loopback harness)`);
      console.log(`seller:create seller = ${row.id}`);
      console.log(`seller:create user   = ${userId} (role SELLER)`);
      console.log(`seller:create shop   = ${slug} — ${shopName}`);
      console.log(
        `seller:create status = ${row.status}, commission ${
          row.commission_percent === null
            ? 'no individual override (global default applies)'
            : `${row.commission_percent}%`
        }`,
      );
    }
  } catch (error) {
    await client.query('rollback').catch(() => {});
    console.error('seller:create failed — the transaction was rolled back; no row written.');
    console.error(`  ${describe(error)}`);
    process.exitCode = 1;
  }
} finally {
  await client.end();
}
