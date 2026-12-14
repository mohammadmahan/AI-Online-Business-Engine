/**
 * D-198 A6 — the sandbox executor for Bale and Eitaa.
 *
 * `@/lib/social-channel-api` builds the request; this module is the ONLY place
 * that would hand it to a provider, and it never opens a socket. It answers
 * with a deterministic mock receipt that both bot APIs would return
 * (`{ok:true, result:{message_id}}`), so the queue sees the same success shape
 * as a live send and a retried job receives the SAME receipt instead of a new
 * post.
 *
 * The live gate fails CLOSED: `liveEnabled` true returns `FAILED` with
 * `LIVE_SEND_NOT_ENABLED`, because a live Bale/Eitaa call needs an owner-
 * approved credential and a deploy step that this phase does not add. A token
 * being present is therefore never enough to reach the internet.
 */

import { createHash } from 'node:crypto';

import {
  mapBotApiResponse,
  type BotApiChannel,
  type SocialChannelRequest,
} from '@/lib/social-channel-api';

export const LIVE_SEND_NOT_ENABLED = 'live send is not enabled for this channel';

export interface SandboxSendResult {
  status: 'PUBLISHED' | 'FAILED';
  receipt: string | null;
  error?: string;
}

/** The body a bot API returns for a delivered message. */
export function mockBotApiResponse(receipt: string): unknown {
  return { ok: true, result: { message_id: receipt } };
}

/**
 * A stable receipt for one request: same channel and same text → same id.
 * It is NOT a provider message id; the `mock-` prefix says so.
 */
export function sandboxReceipt(request: SocialChannelRequest): string {
  const body = request.fields.caption ?? request.fields.text ?? '';
  const digest = createHash('sha256')
    .update(`${request.channel}\n${request.method}\n${body}`, 'utf8')
    .digest('hex')
    .slice(0, 16);
  return `mock-${request.channel.toLowerCase()}-${digest}`;
}

export interface SandboxSendOptions {
  /** Live flags from the environment; the sandbox refuses a live send. */
  liveEnabled?: boolean;
}

/** Send through the sandbox: a deterministic mock, never a network call. */
export function sendSandboxChannel(
  request: SocialChannelRequest,
  options: SandboxSendOptions = {},
): SandboxSendResult {
  if (options.liveEnabled === true) {
    return { status: 'FAILED', receipt: null, error: LIVE_SEND_NOT_ENABLED };
  }
  const receipt = sandboxReceipt(request);
  const mapped = mapBotApiResponse(200, mockBotApiResponse(receipt));
  if (!mapped.ok) {
    return { status: 'FAILED', receipt: null, error: mapped.reason };
  }
  return { status: 'PUBLISHED', receipt: mapped.messageId };
}

/** True when the deployment asked for a live send for this channel. */
export function liveFlagFor(
  channel: BotApiChannel,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const key = `${channel}_LIVE_ENABLED`;
  const value = (env[key] ?? '').trim().toLowerCase();
  return value === '1' || value === 'true' || value === 'yes' || value === 'on';
}
