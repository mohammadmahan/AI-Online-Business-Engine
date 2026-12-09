/**
 * B7 Step 2 — server-only bridge to the local copy-preview CLI.
 *
 * `local/scripts/fashion_copy_preview.py` runs the canonical fashion engine on
 * the deterministic MockAiProvider in dry-run mode: no network, no database, no
 * file writes, no auto-save. This module spawns it with `execFile`-style
 * arguments — NEVER a shell — through a fixed absolute path, feeds the brief on
 * stdin, and rejects anything that is slow, oversized or off-contract.
 *
 * Isolation rules stated in code:
 *  - fixed absolute script path (no path comes from the request);
 *  - `shell: false`, argv only, so a brief can never become a command;
 *  - a minimal child environment: no session secret, no DATABASE_URL, no token;
 *  - hard timeout and output caps, with SIGKILL on breach;
 *  - the answer is shape-checked again here (mode dry-run, provider mock,
 *    network sealed, exactly the three channels, each contract-valid);
 *  - no database/repository import exists in this file, so it cannot write.
 */

import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { dirname } from 'node:path';

/** The script's own file name — a relocated path must still end with it. */
const COPY_PREVIEW_SCRIPT_NAME = 'fashion_copy_preview.py';

/** Default location: this checkout's script, used when nothing is configured. */
export const COPY_PREVIEW_DEFAULT_SCRIPT_PATH =
  `/Users/sh/Documents/AI-Online-Business-Engine/local/scripts/${COPY_PREVIEW_SCRIPT_NAME}`;

/**
 * Resolves the script location.
 *
 * WHY AN OVERRIDE EXISTS: the container stack (`docker-compose.yml`) mounts the
 * repository's `local/` tree at a stable internal path, so the dev setup does not
 * have to know where the checkout lives. The default keeps a host-run dev server
 * working unchanged.
 *
 * Boundaries this does NOT move: the value is deployment configuration, never
 * anything from a request; it must be an ABSOLUTE path ending in the fixed script
 * name (anything else falls back to the default rather than being trusted); the
 * child is still spawned with argv, `shell: false`, a minimal secret-free
 * environment and the same timeout/output caps.
 */
export function resolveCopyPreviewScriptPath(
  env: Record<string, string | undefined> = process.env,
): string {
  const configured = env.COMMERCE_COPY_PREVIEW_SCRIPT?.trim() ?? '';
  if (configured === '' || !configured.startsWith('/')) {
    return COPY_PREVIEW_DEFAULT_SCRIPT_PATH;
  }
  if (!configured.endsWith(`/${COPY_PREVIEW_SCRIPT_NAME}`)) {
    return COPY_PREVIEW_DEFAULT_SCRIPT_PATH;
  }
  return configured;
}

export const COPY_PREVIEW_SCRIPT_PATH = resolveCopyPreviewScriptPath();
/** The spawn cwd follows the script, so a relocated script keeps its own root. */
export const COPY_PREVIEW_SCRIPT_DIR = dirname(COPY_PREVIEW_SCRIPT_PATH);
export const COPY_PREVIEW_PYTHON = 'python3';

/** Cold Python start plus three mock channels is well under a second locally. */
export const COPY_PREVIEW_TIMEOUT_MS = 20_000;
export const COPY_PREVIEW_MAX_STDOUT_BYTES = 256 * 1024;
export const COPY_PREVIEW_MAX_STDERR_BYTES = 8 * 1024;

export const COPY_PREVIEW_CHANNELS = [
  'instagram_caption',
  'telegram_announcement',
  'seo_copy',
] as const;

export type CopyPreviewChannelName = (typeof COPY_PREVIEW_CHANNELS)[number];

/**
 * Every tone the local renderer supports. The list is the bridge's allowlist: a
 * tone outside it is refused before the CLI runs, so the browser can never pass
 * an arbitrary string through to the subprocess.
 */
export const COPY_PREVIEW_TONES = ['luxury', 'casual', 'trendy', 'promo', 'minimal'] as const;
export type CopyPreviewTone = (typeof COPY_PREVIEW_TONES)[number];

export function isCopyPreviewTone(value: unknown): value is CopyPreviewTone {
  return typeof value === 'string' && (COPY_PREVIEW_TONES as readonly string[]).includes(value);
}

export interface CopyPreviewBrief {
  productId: string;
  title: string;
  fabricType: string;
  season: string;
  notes: string;
  tone: CopyPreviewTone;
}

export interface CopyPreviewChannel {
  taskType: string;
  schemaId: string;
  templateId: string;
  schemaValid: true;
  provider: string;
  model: string;
  draft: Record<string, unknown>;
  /** Telegram: exactly what the publisher would send, and the cap it must respect. */
  renderedText?: string;
  renderedChars?: number;
  channelCap?: number;
  /** SEO: meta-description length, checked against the contract bounds. */
  metaDescriptionChars?: number;
}

export type CopyPreviewFailureCode =
  | 'UNAUTHORIZED'
  | 'NO_BRIEF'
  | 'PREVIEW_UNAVAILABLE'
  | 'PREVIEW_TIMEOUT'
  | 'PREVIEW_TOO_LARGE'
  | 'PREVIEW_FAILED'
  | 'PREVIEW_INVALID_OUTPUT'
  | 'INVALID_TONE';

export type CopyPreviewResult =
  | {
      ok: true;
      mode: 'dry-run';
      persisted: false;
      brief: CopyPreviewBrief;
      verification: {
        provider: 'mock';
        model: string;
        routingPolicy: 'mock-only';
        network: 'sealed';
        database: 'not-connected';
        writes: 'none';
      };
      channels: Record<CopyPreviewChannelName, CopyPreviewChannel>;
    }
  | { ok: false; code: CopyPreviewFailureCode; message: string };

interface RunnerOutcome {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  overflowed: boolean;
  spawnError?: string;
}

export type CopyPreviewRunner = (brief: CopyPreviewBrief) => Promise<RunnerOutcome>;

function fail(
  code: CopyPreviewFailureCode,
  message: string,
): Extract<CopyPreviewResult, { ok: false }> {
  return { ok: false, code, message };
}

/* --------------------------------------------------------------- execution */

function payloadFor(brief: CopyPreviewBrief): Record<string, string> {
  return {
    title: brief.title,
    fabric_type: brief.fabricType,
    season: brief.season,
    notes: brief.notes,
    tone: brief.tone,
    product_id: brief.productId,
  };
}

/**
 * Fixed argv, fixed cwd, minimal env, `shell: false`.
 *
 * The child gets no session secret, no DATABASE_URL and no bridge token: the CLI
 * needs none of them, and an environment it cannot read is one it cannot leak.
 */
const defaultRunner: CopyPreviewRunner = (brief) =>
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
      child = spawn(COPY_PREVIEW_PYTHON, [COPY_PREVIEW_SCRIPT_PATH], {
        shell: false,
        cwd: COPY_PREVIEW_SCRIPT_DIR,
        // Minimal, secret-free environment: nothing from the admin session,
        // DATABASE_URL or the AI bridge token is exposed to the child.
        env: {
          PATH: process.env.PATH ?? '/usr/bin:/bin',
          PYTHONIOENCODING: 'utf-8',
          PYTHONUTF8: '1',
          PYTHONDONTWRITEBYTECODE: '1',
        } as unknown as NodeJS.ProcessEnv,
        stdio: 'pipe',
        windowsHide: true,
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : 'UnknownError';
      resolve({
        code: null,
        stdout: '',
        stderr: '',
        timedOut: false,
        overflowed: false,
        spawnError: name,
      });
      return;
    }

    const kill = (): void => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Already gone: the outcome is reported by the close handler either way.
      }
    };

    const timer = setTimeout(() => {
      kill();
      finish({
        code: null,
        stdout: '',
        stderr: '',
        timedOut: true,
        overflowed: false,
      });
    }, COPY_PREVIEW_TIMEOUT_MS);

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
      if (stdoutBytes > COPY_PREVIEW_MAX_STDOUT_BYTES) {
        kill();
        finish({
          code: null,
          stdout: '',
          stderr: '',
          timedOut: false,
          overflowed: true,
        });
        return;
      }
      stdout.push(chunk);
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderrBytes >= COPY_PREVIEW_MAX_STDERR_BYTES) {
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
      // A closed stdin is reported by the exit code, not by an unhandled throw.
    });
    child.stdin.end(JSON.stringify(payloadFor(brief)));
  });

/* ---------------------------------------------------------------- response */

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function string(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

/**
 * Second, independent check of the CLI's document: the bridge trusts the
 * contract, not the subprocess. A missing channel, a falsified validation flag,
 * a non-mock provider or a persisted run is a refusal.
 */
export function parseCopyPreviewOutput(
  raw: string,
  expected: CopyPreviewBrief,
): CopyPreviewResult {
  let document: unknown;
  try {
    document = JSON.parse(raw);
  } catch {
    return fail('PREVIEW_INVALID_OUTPUT', 'خروجی پل کپی JSON معتبر نیست.');
  }
  const body = record(document);
  if (body === null) {
    return fail('PREVIEW_INVALID_OUTPUT', 'خروجی پل کپی شکل معتبر ندارد.');
  }
  if (
    body.tool !== 'fashion_copy_preview' ||
    body.mode !== 'dry-run' ||
    body.persisted !== false
  ) {
    return fail('PREVIEW_INVALID_OUTPUT', 'خروجی پل با حالت فقط‌خواندنی هم‌خوان نیست.');
  }

  const isolation = record(body.isolation);
  if (
    isolation === null ||
    isolation.provider !== 'mock' ||
    isolation.network !== 'sealed' ||
    isolation.routing_policy !== 'mock-only' ||
    isolation.database !== 'not-connected'
  ) {
    return fail('PREVIEW_INVALID_OUTPUT', 'ایزوله‌بودن پل کپی تأیید نشد.');
  }

  const briefs = body.briefs;
  if (!Array.isArray(briefs) || briefs.length !== 1) {
    return fail('PREVIEW_INVALID_OUTPUT', 'پل کپی باید دقیقاً یک بریف را پاسخ دهد.');
  }
  const briefEntry = record(briefs[0]);
  if (briefEntry === null || briefEntry.ok !== true) {
    return fail('PREVIEW_INVALID_OUTPUT', 'پل کپی بریف را ناموفق اعلام کرد.');
  }
  if (briefEntry.entity_key !== undefined && typeof briefEntry.entity_key !== 'string') {
    return fail('PREVIEW_INVALID_OUTPUT', 'شناسهٔ بریف در خروجی معتبر نیست.');
  }

  const channelRecords = record(briefEntry.channels);
  if (channelRecords === null) {
    return fail('PREVIEW_INVALID_OUTPUT', 'خروجی پل کانال‌های کپی را ندارد.');
  }
  const names = Object.keys(channelRecords).sort();
  if (
    names.length !== COPY_PREVIEW_CHANNELS.length ||
    names.join('|') !== [...COPY_PREVIEW_CHANNELS].sort().join('|')
  ) {
    return fail('PREVIEW_INVALID_OUTPUT', 'کانال‌های خروجی با سه کانال مصوب هم‌خوان نیستند.');
  }

  const channels = {} as Record<CopyPreviewChannelName, CopyPreviewChannel>;
  for (const name of COPY_PREVIEW_CHANNELS) {
    const channel = record(channelRecords[name]);
    const draft = channel === null ? null : record(channel.draft);
    if (channel === null || draft === null || channel.schema_valid !== true) {
      return fail('PREVIEW_INVALID_OUTPUT', `کانال ${name} قرارداد خود را پاس نکرد.`);
    }
    const entry: CopyPreviewChannel = {
      taskType: string(channel.task_type, 80),
      schemaId: string(channel.schema_id, 80),
      templateId: string(channel.template_id, 80),
      schemaValid: true,
      provider: string(channel.provider, 40),
      model: string(channel.model, 80),
      draft,
    };
    if (entry.provider !== 'mock') {
      return fail('PREVIEW_INVALID_OUTPUT', 'ارائه‌دهندهٔ کپی mock محلی نیست.');
    }
    if (name === 'telegram_announcement') {
      entry.renderedText = string(channel.rendered_text, 8_192);
      entry.renderedChars =
        typeof channel.rendered_chars === 'number' ? channel.rendered_chars : 0;
      entry.channelCap = typeof channel.channel_cap === 'number' ? channel.channel_cap : 0;
      if (entry.channelCap === 0 || entry.renderedChars > entry.channelCap) {
        return fail('PREVIEW_INVALID_OUTPUT', 'اطلاعیهٔ تلگرام از سقف کانال عبور کرده است.');
      }
    }
    if (name === 'seo_copy') {
      entry.metaDescriptionChars =
        typeof channel.meta_description_chars === 'number'
          ? channel.meta_description_chars
          : 0;
    }
    channels[name] = entry;
  }

  return {
    ok: true,
    mode: 'dry-run',
    persisted: false,
    brief: { ...expected },
    verification: {
      provider: 'mock',
      model: 'mock-1',
      routingPolicy: 'mock-only',
      network: 'sealed',
      database: 'not-connected',
      writes: 'none',
    },
    channels,
  };
}

/* ------------------------------------------------------------------ bridge */

export interface CopyPreviewDeps {
  /** Re-checked here; a Server Action id is its own entry point. */
  authorized: boolean;
  runner?: CopyPreviewRunner;
}

export async function runCopyPreview(
  brief: CopyPreviewBrief | null,
  deps: CopyPreviewDeps,
): Promise<CopyPreviewResult> {
  if (!deps.authorized) {
    return fail('UNAUTHORIZED', 'دسترسی به پیش‌نمایش کپی مجاز نیست.');
  }
  if (brief === null) {
    return fail('NO_BRIEF', 'بریف محصول در نشست پیدا نشد؛ صفحهٔ ویرایش محصول را دوباره باز کنید.');
  }

  const outcome = await (deps.runner ?? defaultRunner)(brief);

  if (outcome.spawnError !== undefined) {
    return fail('PREVIEW_UNAVAILABLE', 'اجرای پل محلی کپی ممکن نشد (مفسر یا اسکریپت در دسترس نیست).');
  }
  if (outcome.timedOut) {
    return fail('PREVIEW_TIMEOUT', 'پل محلی کپی در زمان مجاز پاسخ نداد و متوقف شد.');
  }
  if (outcome.overflowed) {
    return fail('PREVIEW_TOO_LARGE', 'خروجی پل کپی از سقف مجاز بزرگ‌تر بود و متوقف شد.');
  }
  if (outcome.code !== 0) {
    const detail = outcome.stderr.replace(/\s+/g, ' ').trim().slice(0, 400);
    return fail(
      'PREVIEW_FAILED',
      detail === ''
        ? 'پل محلی کپی بدون کد خطا متوقف شد.'
        : `پل محلی کپی رد کرد: ${detail}`,
    );
  }
  return parseCopyPreviewOutput(outcome.stdout, brief);
}
