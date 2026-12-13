/**
 * B7 local mock publishing (D-195) — server-only bridge to the canonical tool.
 *
 * `local/scripts/social_publish_local.py` is the ONE handoff between the
 * Commerce preview and the approved Phase 5 publishers. It stages the exact
 * Instagram/Telegram text as a hash-pinned proposal, takes the human approval
 * through the M2 lifecycle, and then dispatches through
 * `FashionSocialBundler.hand_off_to_outbox` and the canonical
 * `InstagramOutboxPublisher` / `TelegramOutboxPublisher` with MOCK adapters.
 *
 * This module only starts that tool and checks its answer:
 *  - fixed absolute script path (no path comes from a request);
 *  - `shell:false` and argv only, so a request can never become a command;
 *  - a minimal child environment: no session secret, no DATABASE_URL, and no
 *    Telegram token unless the live flag is on and a token is set;
 *  - hard timeout and output caps with SIGKILL on breach;
 *  - the answer is shape-checked again here, per action.
 *
 * It holds no database client and no adapter, so it cannot write a product row
 * or reach a channel by itself.
 */

import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { dirname } from 'node:path';

const SOCIAL_PUBLISH_SCRIPT_NAME = 'social_publish_local.py';

export const SOCIAL_PUBLISH_DEFAULT_SCRIPT_PATH =
  `/Users/sh/Documents/AI-Online-Business-Engine/local/scripts/${SOCIAL_PUBLISH_SCRIPT_NAME}`;

/** Deployment configuration only; never a request value. */
export function resolveSocialPublishScriptPath(
  env: Record<string, string | undefined> = process.env,
): string {
  const configured = env.COMMERCE_SOCIAL_PUBLISH_SCRIPT?.trim() ?? '';
  if (configured === '' || !configured.startsWith('/')) {
    return SOCIAL_PUBLISH_DEFAULT_SCRIPT_PATH;
  }
  if (!configured.endsWith(`/${SOCIAL_PUBLISH_SCRIPT_NAME}`)) {
    return SOCIAL_PUBLISH_DEFAULT_SCRIPT_PATH;
  }
  return configured;
}

export const SOCIAL_PUBLISH_SCRIPT_PATH = resolveSocialPublishScriptPath();
export const SOCIAL_PUBLISH_SCRIPT_DIR = dirname(SOCIAL_PUBLISH_SCRIPT_PATH);
export const SOCIAL_PUBLISH_PYTHON = 'python3';
export const SOCIAL_PUBLISH_TIMEOUT_MS = 30_000;
export const SOCIAL_PUBLISH_MAX_STDOUT_BYTES = 512 * 1024;
export const SOCIAL_PUBLISH_MAX_STDERR_BYTES = 8 * 1024;

/** Closed set from D-069; a value outside it is refused before dispatch. */
export const SOCIAL_ASPECT_RATIOS = ['1:1', '4:5', '16:9'] as const;
export type SocialAspectRatio = (typeof SOCIAL_ASPECT_RATIOS)[number];

export function isSocialAspectRatio(value: unknown): value is SocialAspectRatio {
  return typeof value === 'string' && (SOCIAL_ASPECT_RATIOS as readonly string[]).includes(value);
}

export type SocialChannelName = 'instagram' | 'telegram';

export interface SocialSnapshotChannel {
  text: string;
  chars: number;
  scheduled_slot: string;
}

export interface SocialSnapshot {
  instagram: SocialSnapshotChannel & { media_hash: string; aspect_ratio: string };
  telegram: SocialSnapshotChannel & {
    chat_id: string;
    kind: string;
    media: string[];
    inline_keyboard?: Array<Array<{ text: string; url: string }>>;
  };
  hashtags: string[];
  seo: { meta_description_fa: string; seo_keywords: string[] };
  bundle_key: string;
}

export interface SocialStaged {
  bundle_id: string;
  bundle_key: string;
  state: string;
  hash_prefix: string;
  inputs_digest: string;
  snapshot: SocialSnapshot;
}

export interface SocialChannelOutcome {
  publish_key: string;
  status: string;
  receipt: string | number | null;
  attempts: number;
  last_outcome: string;
  errors: string[];
  outcome?: string;
}

export interface SocialDispatch {
  bundle_id: string;
  bundle_key: string;
  state: string;
  already_dispatched: boolean;
  channels: Record<SocialChannelName, SocialChannelOutcome>;
}

export interface SocialPublication {
  bundle_id: string;
  bundle_key: string;
  state: string;
  approved: boolean;
  dispatched: boolean;
  snapshot: SocialSnapshot;
  channels: Record<SocialChannelName, SocialChannelOutcome>;
}

export interface SocialStatusReport {
  product_id: string;
  publications: SocialPublication[];
}

export type SocialRequestAction = 'stage' | 'approve' | 'dispatch' | 'status';

export interface SocialRequest {
  action: SocialRequestAction;
  actor?: string;
  [key: string]: unknown;
}

export type SocialPublishResult =
  | { ok: true; document: Record<string, unknown> }
  | { ok: false; code: string; message: string };

interface RunnerOutcome {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  overflowed: boolean;
  spawnError?: string;
}

export type SocialPublishRunner = (request: SocialRequest) => Promise<RunnerOutcome>;

const LIVE_TRUE = new Set(['1', 'true', 'yes', 'on']);

/**
 * The live Telegram credential handover (D-196 Phase 2).
 *
 * Empty by default, so the child keeps using the mock adapter. A token is
 * passed ONLY when `TELEGRAM_LIVE_ENABLED` is true and the token is non-empty;
 * a true flag with no token stays out of the environment and the Python gate
 * refuses the run (no mock receipt is invented).
 */
/**
 * The live Instagram credential handover (D-196 Phase 3).
 *
 * Empty unless `INSTAGRAM_LIVE_ENABLED` is true and both the token and the
 * account id are set. `INSTAGRAM_ACCOUNT_ID` wins over the legacy
 * `INSTAGRAM_BUSINESS_ID`; the child still refuses if one is missing.
 */
export function liveInstagramEnv(
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const flag = (env.INSTAGRAM_LIVE_ENABLED ?? '').trim().toLowerCase();
  const token = (env.INSTAGRAM_ACCESS_TOKEN ?? '').trim();
  const account = (
    (env.INSTAGRAM_ACCOUNT_ID ?? '').trim() ||
    (env.INSTAGRAM_BUSINESS_ID ?? '').trim()
  );
  if (!LIVE_TRUE.has(flag) || token === '' || account === '') {
    return {};
  }
  return {
    INSTAGRAM_LIVE_ENABLED: 'true',
    INSTAGRAM_ACCESS_TOKEN: token,
    INSTAGRAM_ACCOUNT_ID: account,
  };
}

export function liveTelegramEnv(
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const flag = (env.TELEGRAM_LIVE_ENABLED ?? '').trim().toLowerCase();
  const token = (env.TELEGRAM_BOT_TOKEN ?? '').trim();
  if (!LIVE_TRUE.has(flag) || token === '') {
    return {};
  }
  const out: Record<string, string> = {
    TELEGRAM_LIVE_ENABLED: 'true',
    TELEGRAM_BOT_TOKEN: token,
  };
  const chat = (env.TELEGRAM_CHAT_ID ?? '').trim();
  if (chat !== '') {
    out.TELEGRAM_CHAT_ID = chat;
  }
  return out;
}

/** Fixed argv, minimal environment, `shell:false`. */
const defaultRunner: SocialPublishRunner = (request) =>
  new Promise<RunnerOutcome>((resolve) => {
    let settled = false;
    let stdoutBytes = 0;
    let stderrBytes = 0;
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];

    const finish = (outcome: RunnerOutcome): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(outcome);
    };

    let child: ChildProcessWithoutNullStreams;
    try {
      child = spawn(SOCIAL_PUBLISH_PYTHON, [SOCIAL_PUBLISH_SCRIPT_PATH], {
        shell: false,
        cwd: SOCIAL_PUBLISH_SCRIPT_DIR,
        env: {
          PATH: process.env.PATH ?? '/usr/bin:/bin',
          PYTHONIOENCODING: 'utf-8',
          PYTHONUTF8: '1',
          PYTHONDONTWRITEBYTECODE: '1',
          // The ledger location is deployment data, never request input.
          ...(process.env.SOCIAL_PUBLISH_STATE_DIR?.trim()
            ? { SOCIAL_PUBLISH_STATE_DIR: process.env.SOCIAL_PUBLISH_STATE_DIR.trim() }
            : {}),
          // Credentials only when the live gate is open; otherwise the child
          // stays on the deterministic mock adapters.
          ...liveTelegramEnv(),
          ...liveInstagramEnv(),
        } as unknown as NodeJS.ProcessEnv,
        stdio: 'pipe',
        windowsHide: true,
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : 'UnknownError';
      resolve({ code: null, stdout: '', stderr: '', timedOut: false, overflowed: false, spawnError: name });
      return;
    }

    const kill = (): void => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Already gone; the close handler reports either way.
      }
    };

    const timer = setTimeout(() => {
      kill();
      finish({ code: null, stdout: '', stderr: '', timedOut: true, overflowed: false });
    }, SOCIAL_PUBLISH_TIMEOUT_MS);

    child.on('error', (error: NodeJS.ErrnoException) => {
      finish({
        code: null,
        stdout: '',
        stderr: '',
        timedOut: false,
        overflowed: false,
        spawnError: error.code === 'ENOENT' ? 'ENOENT' : 'SPAWN_ERROR',
      });
    });

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes > SOCIAL_PUBLISH_MAX_STDOUT_BYTES) {
        kill();
        finish({ code: null, stdout: '', stderr: '', timedOut: false, overflowed: true });
        return;
      }
      stdout.push(chunk);
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderrBytes >= SOCIAL_PUBLISH_MAX_STDERR_BYTES) {
        return;
      }
      stderrBytes += chunk.length;
      stderr.push(chunk);
    });

    child.on('close', (code) => {
      finish({
        code,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
        timedOut: false,
        overflowed: false,
      });
    });

    child.stdin.on('error', () => {
      // A closed stdin is reported by the exit code.
    });
    child.stdin.end(JSON.stringify(request));
  });

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

const SOCIAL_FAILURE_MESSAGES: Record<string, string> = {
  INVALID_INPUT: 'دادهٔ ارسالی برای این انتشار معتبر نیست.',
  INVALID_MEDIA: 'تصویر انتخاب‌شده برای انتشار معتبر نیست (هش محتوا یا اندازهٔ فایل).',
  INVALID_CHANNEL_PAYLOAD: 'متن تأییدشده با قرارداد کانال هم‌خوان نیست.',
  NOT_CONFIGURED: 'شناسهٔ کانال تلگرام تنظیم نشده است (SOCIAL_TELEGRAM_CHAT_ID).',
  NOT_STAGED: 'این انتشار هنوز آماده‌سازی نشده است.',
  STALE_APPROVAL: 'تأیید این انتشار معتبر نیست؛ دوباره تأیید کنید.',
  SNAPSHOT_DRIFT: 'محصول پس از تأیید تغییر کرده است؛ دوباره تأیید کنید.',
  SLOT_PASSED: 'زمان تأییدشده گذشته است؛ دوباره تأیید کنید.',
  LIVE_NOT_ALLOWED: 'این مسیر فقط حالت آزمایشی محلی است.',
  LEDGER_UNAVAILABLE: 'دفتر انتشار محلی در دسترس نیست.',
};

export function failureMessage(code: string, fallback: string): string {
  return SOCIAL_FAILURE_MESSAGES[code] ?? fallback;
}

/** Second, independent check of the tool's document. */
export function parseSocialPublishOutput(raw: string): SocialPublishResult {
  let document: unknown;
  try {
    document = JSON.parse(raw);
  } catch {
    return { ok: false, code: 'INVALID_OUTPUT', message: 'پاسخ ابزار انتشار JSON معتبر نیست.' };
  }
  const body = record(document);
  if (body === null) {
    return { ok: false, code: 'INVALID_OUTPUT', message: 'پاسخ ابزار انتشار شکل معتبر ندارد.' };
  }
  if (body.ok === false) {
    const code = text(body.code, 40) || 'REFUSED';
    return { ok: false, code, message: failureMessage(code, text(body.message, 400)) };
  }
  if (body.ok !== true) {
    return { ok: false, code: 'INVALID_OUTPUT', message: 'پاسخ ابزار انتشار وضعیت روشن ندارد.' };
  }
  return { ok: true, document: body };
}

export interface SocialPublishDeps {
  authorized: boolean;
  runner?: SocialPublishRunner;
}

export async function runSocialPublish(
  request: SocialRequest,
  deps: SocialPublishDeps,
): Promise<SocialPublishResult> {
  if (!deps.authorized) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'برای انتشار ابتدا وارد شوید.' };
  }

  const outcome = await (deps.runner ?? defaultRunner)(request);

  if (outcome.spawnError !== undefined) {
    return { ok: false, code: 'UNAVAILABLE', message: 'اجرای پل محلی انتشار ممکن نشد.' };
  }
  if (outcome.timedOut) {
    return { ok: false, code: 'TIMEOUT', message: 'پل محلی انتشار در زمان مجاز پاسخ نداد.' };
  }
  if (outcome.overflowed) {
    return { ok: false, code: 'TOO_LARGE', message: 'پاسخ پل انتشار از سقف مجاز بزرگ‌تر بود.' };
  }
  if (outcome.code !== 0) {
    const detail = outcome.stderr.replace(/\s+/g, ' ').trim().slice(0, 300);
    return {
      ok: false,
      code: 'FAILED',
      message: detail === '' ? 'پل محلی انتشار متوقف شد.' : `پل محلی انتشار رد کرد: ${detail}`,
    };
  }
  return parseSocialPublishOutput(outcome.stdout);
}
