#!/usr/bin/env node
/**
 * D-197 Phase 2 — the LOCAL social schedule runner.
 *
 * `POST /api/internal/social-jobs/dispatch` drains ONE bounded batch of due
 * jobs. Nothing calls it on a timer, so this script is the timer for a
 * development machine: it is not a production worker (D-045/D-139).
 *
 * Contract, the same fail-closed shape as the notification scheduler:
 *
 *  - NO TOKEN, NO REQUEST. `SOCIAL_JOBS_DISPATCH_TOKEN` unset/blank is a
 *    refusal (exit 2) before anything is claimed.
 *  - LOOPBACK ONLY. `SOCIAL_JOBS_DISPATCH_URL` must be an absolute http(s) URL
 *    on 127.0.0.1 / localhost / ::1 with no userinfo; there is no override.
 *  - AUTH REFUSAL IS FATAL (exit 3). Retrying a wrong token cannot help.
 *  - TRANSIENT FAILURES BACK OFF AND STOP (exit 4).
 *  - EMPTY BATCHES ARE NORMAL. `claimed=0` waits the full interval; a non-empty
 *    batch is drained again immediately (bounded per tick).
 *  - NOTHING SECRET IS LOGGED: counts, mode and error CODES only.
 *
 * D-198 B1 — the runner is now a deployable service, not only a laptop timer:
 *  - `SOCIAL_JOBS_RUNNER_HEALTH_PORT` opens a HEALTH endpoint on 127.0.0.1
 *    (`GET /healthz`) that reports whether the loop is alive, when it last ran
 *    and how many failures it has seen. `/healthz` answers 200 while the loop
 *    is working and 503 once it is stopping, so a container healthcheck and an
 *    operator read the same fact. The port is closed unless it is set.
 *  - SIGINT/SIGTERM stop the loop after the current step, close the health
 *    port and exit 0, which is the graceful-shutdown contract a supervisor
 *    needs; nothing is left claimed.
 *  - `docker-compose.worker.yml` runs this file as a restart-on-failure service
 *    with that healthcheck and a stop grace period.
 *
 * Usage:
 *   npm run scheduler:social-jobs            # interval loop (default 60s)
 *   npm run scheduler:social-jobs -- --once  # one pass, for cron
 *
 * Exit codes: 0 ok/stopped · 2 configuration refusal · 3 authentication or
 * endpoint-configuration refusal · 4 transient failures exhausted.
 */
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

const TOKEN_ENV = 'SOCIAL_JOBS_DISPATCH_TOKEN';
const URL_ENV = 'SOCIAL_JOBS_DISPATCH_URL';
const INTERVAL_ENV = 'SOCIAL_JOBS_DISPATCH_INTERVAL_MS';
const TIMEOUT_ENV = 'SOCIAL_JOBS_DISPATCH_HTTP_TIMEOUT_MS';
const HEALTH_ENV = 'SOCIAL_JOBS_RUNNER_HEALTH_PORT';
const HEALTH_HOST = '127.0.0.1';

/**
 * The commerce dev server's own port (see `next dev -p 13002` in the project's
 * start command). It used to default to 3000, which on this machine is the
 * CONTROL PLANE — its `POST` 404s, so a correctly configured runner still could
 * not drain a job. `SOCIAL_JOBS_DISPATCH_URL` still overrides this.
 */
const DEFAULT_URL = 'http://127.0.0.1:13002/api/internal/social-jobs/dispatch';
const DEFAULT_INTERVAL_MS = 60_000;
const MIN_INTERVAL_MS = 1_000;
const MAX_INTERVAL_MS = 3_600_000;
const DEFAULT_TIMEOUT_MS = 15_000;
const MIN_TIMEOUT_MS = 500;
const MAX_TIMEOUT_MS = 120_000;

const BACKOFF_BASE_MS = 250;
const BACKOFF_MAX_MS = 30_000;
const MAX_CONSECUTIVE_FAILURES = 5;
const MAX_BATCHES_PER_TICK = 5;

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

const EXIT_OK = 0;
const EXIT_CONFIG = 2;
const EXIT_REFUSED = 3;
const EXIT_UNAVAILABLE = 4;

const FATAL_CODES = new Set(['SOCIAL_DISPATCH_NOT_CONFIGURED', 'DB_NOT_CONFIGURED']);

function fatal(code, message) {
  console.error(`[commerce] social schedule runner refused — ${message}`);
  process.exit(code);
}

const args = process.argv.slice(2);
const unknown = args.filter((arg) => arg !== '--once' && arg !== '--watch');
if (unknown.length > 0) {
  fatal(EXIT_CONFIG, `unknown argument(s): ${unknown.join(', ')} — use --once or --watch`);
}
const once = args.includes('--once');

const token = (process.env[TOKEN_ENV] ?? '').trim();
if (token === '') {
  fatal(
    EXIT_CONFIG,
    `${TOKEN_ENV} is not set — the operator endpoint is called with a bearer token or not at all; nothing was claimed`,
  );
}

let target;
try {
  target = new URL((process.env[URL_ENV] ?? DEFAULT_URL).trim());
} catch {
  fatal(EXIT_CONFIG, `${URL_ENV} is not a parseable absolute URL`);
}
if (target.protocol !== 'http:' && target.protocol !== 'https:') {
  fatal(EXIT_CONFIG, `${URL_ENV} must be http(s)`);
}
if (!LOOPBACK_HOSTS.has(target.hostname)) {
  fatal(
    EXIT_CONFIG,
    `endpoint host "${target.hostname}" is not loopback — this runner is local only (D-045/D-139)`,
  );
}
if (target.username !== '' || target.password !== '') {
  fatal(EXIT_CONFIG, `${URL_ENV} carries credentials in the URL — the bearer token is the only credential sent`);
}

function integerFromEnv(name, fallback, min, max) {
  const raw = process.env[name]?.trim();
  if (raw === undefined || raw === '') {
    return fallback;
  }
  if (!/^\d+$/.test(raw)) {
    fatal(EXIT_CONFIG, `${name} must be a whole number of milliseconds (got "${raw}")`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    fatal(EXIT_CONFIG, `${name} must be between ${min} and ${max} ms`);
  }
  return value;
}

const intervalMs = integerFromEnv(INTERVAL_ENV, DEFAULT_INTERVAL_MS, MIN_INTERVAL_MS, MAX_INTERVAL_MS);
const timeoutMs = integerFromEnv(TIMEOUT_ENV, DEFAULT_TIMEOUT_MS, MIN_TIMEOUT_MS, MAX_TIMEOUT_MS);
const healthPort = integerFromEnv(HEALTH_ENV, 0, 0, 65535);

const controller = new AbortController();
let stopping = false;

function stop(signal) {
  if (stopping) {
    return;
  }
  stopping = true;
  controller.abort();
  console.log(`[commerce] social schedule runner: ${signal} received — stopping after the current step`);
}

process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));

async function sleep(ms) {
  if (stopping) {
    return;
  }
  try {
    await delay(ms, undefined, { signal: controller.signal });
  } catch {
    /* aborted by a signal; the loop condition ends the run */
  }
}

function describe(report) {
  const value = report ?? {};
  return [
    `reclaimed=${value.reclaimed ?? 0}`,
    `claimed=${value.claimed ?? 0}`,
    `completed=${value.completed ?? 0}`,
    `skipped=${value.skipped ?? 0}`,
    `failed=${value.failed ?? 0}`,
    `retried=${value.retried ?? 0}`,
    `dead_letter=${value.deadLettered ?? 0}`,
    `chained=${value.chained ?? 0}`,
    `unknown=${value.unknown ?? 0}`,
  ].join(' ');
}

/**
 * D-198 B1 — the health snapshot.
 *
 * It reports facts the loop already knows: it never probes the database or the
 * endpoint, because a healthcheck that performs work turns a transient outage
 * into a restart loop.
 */
const health = {
  startedAt: new Date().toISOString(),
  lastRunAt: null,
  lastRunOk: false,
  lastReport: null,
  consecutiveFailures: 0,
};

let healthServer = null;
if (healthPort > 0) {
  healthServer = createServer((request, response) => {
    if (request.url !== '/healthz') {
      response.writeHead(404, { 'content-type': 'text/plain' });
      response.end('not found');
      return;
    }
    const body = JSON.stringify({
      status: stopping ? 'stopping' : health.lastRunOk ? 'ok' : 'starting',
      pid: process.pid,
      startedAt: health.startedAt,
      lastRunAt: health.lastRunAt,
      lastRunOk: health.lastRunOk,
      consecutiveFailures: health.consecutiveFailures,
      lastReport: health.lastReport,
    });
    response.writeHead(stopping ? 503 : 200, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
    response.end(body);
  });
  healthServer.on('error', (error) => {
    console.error(
      `[commerce] social schedule runner: health endpoint failed (${error.code ?? error.name})`,
    );
    process.exit(EXIT_CONFIG);
  });
  healthServer.listen(healthPort, HEALTH_HOST, () => {
    console.log(`[commerce] social schedule runner: health on http://${HEALTH_HOST}:${healthPort}/healthz`);
  });
}

const endpoint = target.toString();
console.log(
  `[commerce] social schedule runner: target=${target.origin}${target.pathname} mode=${once ? 'once' : `watch/${intervalMs}ms`}`,
);

let consecutiveFailures = 0;

while (!stopping) {
  let batches = 0;
  let claimedThisTick = 0;
  let lastAttemptSucceeded = false;

  while (!stopping && batches < MAX_BATCHES_PER_TICK) {
    batches += 1;

    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : 'Error';
      consecutiveFailures += 1;
      health.consecutiveFailures = consecutiveFailures;
      health.lastRunOk = false;
      console.error(
        `[commerce] social schedule runner: request failed (${name}) — attempt ${consecutiveFailures}/${MAX_CONSECUTIVE_FAILURES}`,
      );
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        fatal(EXIT_UNAVAILABLE, `endpoint unreachable after ${consecutiveFailures} attempts`);
      }
      await sleep(Math.min(BACKOFF_BASE_MS * 2 ** (consecutiveFailures - 1), BACKOFF_MAX_MS));
      break;
    }

    let body = {};
    try {
      body = await response.json();
    } catch {
      body = {};
    }

    if (response.ok && body.ok === true) {
      consecutiveFailures = 0;
      lastAttemptSucceeded = true;
      const report = body.report ?? {};
      claimedThisTick += Number(report.claimed ?? 0);
      health.consecutiveFailures = 0;
      health.lastRunOk = true;
      health.lastRunAt = new Date().toISOString();
      health.lastReport = report;
      console.log(`[commerce] social schedule runner: run ok ${describe(report)}`);
      if (once) {
        console.log('[commerce] social schedule runner: --once complete');
        process.exit(EXIT_OK);
      }
      if (claimedThisTick === 0) {
        break;
      }
      continue;
    }

    const code = typeof body.code === 'string' ? body.code : null;
    if (response.status === 401 || response.status === 403) {
      fatal(
        EXIT_REFUSED,
        `the endpoint refused the bearer token (HTTP ${response.status}) — fix ${TOKEN_ENV}; retrying cannot help`,
      );
    }
    if (code !== null && FATAL_CODES.has(code)) {
      fatal(
        EXIT_REFUSED,
        `the endpoint reports "${code}" (HTTP ${response.status}) — configuration is incomplete and nothing was claimed`,
      );
    }

    consecutiveFailures += 1;
    health.consecutiveFailures = consecutiveFailures;
    health.lastRunOk = false;
    console.error(
      `[commerce] social schedule runner: endpoint error (HTTP ${response.status}${code === null ? '' : `, ${code}`}) ` +
        `— attempt ${consecutiveFailures}/${MAX_CONSECUTIVE_FAILURES}`,
    );
    if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      fatal(EXIT_UNAVAILABLE, `endpoint still failing after ${consecutiveFailures} attempts`);
    }
    await sleep(Math.min(BACKOFF_BASE_MS * 2 ** (consecutiveFailures - 1), BACKOFF_MAX_MS));
    break;
  }

  if (once && lastAttemptSucceeded === false) {
    continue;
  }
  if (consecutiveFailures === 0 && claimedThisTick > 0) {
    continue;
  }
  await sleep(intervalMs);
}

if (healthServer !== null) {
  healthServer.close();
}
console.log('[commerce] social schedule runner: stopped');
process.exit(EXIT_OK);
