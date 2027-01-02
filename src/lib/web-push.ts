import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import type { PostSelfLabel } from '../../shared/display-preferences';
import {
  DEFAULT_PUSH_ALERTS,
  notificationTypeToPushAlertKey,
  type PushAlertKey,
  type PushAlerts,
  type PushSubscriptionItem,
  parsePushAlertsJson,
} from '../../shared/web-push';
import type { Bindings } from '../types';
import { formatSelfLabelsNotice } from './content-protection';
import { isAllowedPublicHttpUrl } from './external-fetch';

export const DEFAULT_WEB_PUSH_TTL_SECONDS = 86_400;
export const DEFAULT_WEB_PUSH_TIMEOUT_MS = 8_000;
export const DEFAULT_WEB_PUSH_MAX_DEVICES_PER_USER = 10;
export const DEFAULT_WEB_PUSH_FANOUT_BUDGET = 25;
export const MAX_WEB_PUSH_FANOUT_BUDGET = 40;
export const DEFAULT_WEB_PUSH_CONCURRENCY = 6;
export const DEFAULT_WEB_PUSH_BATCH_QUERY_CHUNK_SIZE = 50;
export const MAX_PUSH_ENDPOINT_LENGTH = 2048;

const VAPID_JWT_LIFETIME_SECONDS = 12 * 3600;
export const VAPID_JWT_MIN_REMAINING_SECONDS = 300;
const MAX_CACHED_VAPID_CRYPTO_KEYS = 16;
const MAX_STATE_WRITE_BATCH_STATEMENTS = 50;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const TEXT_ENCODER = new TextEncoder();
const WEBPUSH_INFO_PREFIX = TEXT_ENCODER.encode('WebPush: info\0');
const AES128GCM_CEK_INFO = TEXT_ENCODER.encode('Content-Encoding: aes128gcm\0');
const AES128GCM_NONCE_INFO = TEXT_ENCODER.encode('Content-Encoding: nonce\0');
const RECORD_SIZE_BYTES = 4096;

export type WebPushEnv = Pick<
  Bindings,
  | 'DB'
  | 'VAPID_PUBLIC_KEY'
  | 'VAPID_PRIVATE_KEY'
  | 'VAPID_SUBJECT'
  | 'WEB_PUSH_FANOUT_BUDGET'
>;

export type VapidEnv = Pick<
  Bindings,
  'VAPID_PUBLIC_KEY' | 'VAPID_PRIVATE_KEY' | 'VAPID_SUBJECT'
>;

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  alerts_json: string;
  user_agent: string;
  last_success_at: string | null;
  last_error_at: string | null;
  last_error_status: number | null;
  created_at: string;
  updated_at: string;
}

export interface WebPushPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  url: string;
  type: PushAlertKey;
  notificationId?: string;
  messageId?: string;
}

export interface VapidAuthHeaderResult {
  authorization: string;
  jwt: string;
}

interface CachedVapidAuthEntry {
  issuedAtSeconds: number;
  expSeconds: number;
  promise: Promise<VapidAuthHeaderResult>;
}

/**
 * Per-batch / per-request cache of VAPID ES256 Authorization headers keyed by
 * `(vapid.publicKey, vapid.subject, endpointUrl.origin)` with expiry validation.
 */
export type VapidAuthCache = Map<string, CachedVapidAuthEntry>;

export function createVapidAuthCache(): VapidAuthCache {
  return new Map();
}

export type PendingSubscriptionStateChange =
  | { kind: 'success'; subscriptionId: string; nowIso: string }
  | { kind: 'expired'; subscriptionId: string }
  | {
      kind: 'error';
      subscriptionId: string;
      nowIso: string;
      status: number | null;
    };

export interface SendWebPushOptions {
  ttlSeconds?: number;
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
  timeoutMs?: number;
  nowMs?: number;
  fetchImpl?: typeof fetch;
  vapidAuthCache?: VapidAuthCache;
  deferStateWrite?: boolean;
}

export interface SendWebPushResult {
  ok: boolean;
  status?: number;
  expired?: boolean;
  skippedReason?: 'not_configured' | 'invalid_endpoint' | 'invalid_keys';
  error?: string;
  pendingStateChange?: PendingSubscriptionStateChange;
}

export interface DeliverOfflineWebPushResult {
  attempted: number;
  sent: number;
  expired: number;
  failed: number;
  skippedBudget: number;
}

export class WebPushFanoutBudget {
  private readonly maxSubrequests: number;
  private consumed = 0;
  private skippedBudget = 0;

  constructor(maxSubrequests: number) {
    this.maxSubrequests = Math.max(0, Math.floor(maxSubrequests));
  }

  remaining(): number {
    return Math.max(0, this.maxSubrequests - this.consumed);
  }

  tryConsume(count = 1): boolean {
    if (count <= 0) return true;
    if (this.consumed + count > this.maxSubrequests) {
      return false;
    }
    this.consumed += count;
    return true;
  }

  recordSkippedBudget(count = 1): void {
    if (count > 0) {
      this.skippedBudget += count;
    }
  }

  getStats() {
    return {
      maxSubrequests: this.maxSubrequests,
      consumed: this.consumed,
      remaining: this.remaining(),
      skippedBudget: this.skippedBudget,
    };
  }
}

export function createWebPushFanoutBudget(
  env: Pick<Bindings, 'WEB_PUSH_FANOUT_BUDGET'>,
): WebPushFanoutBudget {
  const raw = env.WEB_PUSH_FANOUT_BUDGET;
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  const limit =
    Number.isFinite(parsed) && parsed > 0
      ? Math.min(Math.floor(parsed), MAX_WEB_PUSH_FANOUT_BUDGET)
      : DEFAULT_WEB_PUSH_FANOUT_BUDGET;
  return new WebPushFanoutBudget(limit);
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function base64UrlDecode(input: string): Uint8Array | null {
  const trimmed = input.trim();
  if (!trimmed || !BASE64URL_PATTERN.test(trimmed)) {
    return null;
  }
  const padded =
    trimmed.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (trimmed.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const chunk of chunks) {
    total += chunk.length;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export function isValidP256PublicKeyBytes(bytes: Uint8Array | null): boolean {
  return Boolean(bytes && bytes.length === 65 && bytes[0] === 0x04);
}

export function isValidP256PrivateKeyBytes(bytes: Uint8Array | null): boolean {
  return Boolean(bytes && bytes.length === 32);
}

export function isValidAuthSecretBytes(bytes: Uint8Array | null): boolean {
  return Boolean(bytes && bytes.length === 16);
}

export function isValidVapidSubject(subject: string): boolean {
  const trimmed = subject.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('mailto:')) {
    return trimmed.length > 'mailto:'.length && trimmed.includes('@');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getVapidConfig(env: VapidEnv): VapidConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() ?? '';
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() ?? '';
  const subject = env.VAPID_SUBJECT?.trim() ?? '';
  if (!publicKey || !privateKey || !subject) {
    return null;
  }
  if (
    !isValidP256PublicKeyBytes(base64UrlDecode(publicKey)) ||
    !isValidP256PrivateKeyBytes(base64UrlDecode(privateKey)) ||
    !isValidVapidSubject(subject)
  ) {
    return null;
  }
  return { publicKey, privateKey, subject };
}

export function isWebPushConfigured(env: VapidEnv): boolean {
  return getVapidConfig(env) !== null;
}

export function validatePushEndpoint(
  endpoint: unknown,
): { ok: true; url: URL; normalized: string } | { ok: false; error: string } {
  if (typeof endpoint !== 'string') {
    return { ok: false, error: '推送订阅 endpoint 必须为字符串' };
  }
  const trimmed = endpoint.trim();
  if (!trimmed || trimmed.length > MAX_PUSH_ENDPOINT_LENGTH) {
    return { ok: false, error: '推送订阅 endpoint 长度无效' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: '推送订阅 endpoint URL 格式无效' };
  }
  if (!isAllowedPublicHttpUrl(parsed, { httpsOnly: true })) {
    return {
      ok: false,
      error: '推送订阅 endpoint 必须为可公开访问的 HTTPS 地址',
    };
  }
  return { ok: true, url: parsed, normalized: parsed.toString() };
}

export function validatePushKeys(
  p256dh: unknown,
  auth: unknown,
): { ok: true; p256dh: string; auth: string } | { ok: false; error: string } {
  if (typeof p256dh !== 'string' || typeof auth !== 'string') {
    return { ok: false, error: '推送加密密钥格式无效' };
  }
  const cleanP256dh = p256dh.trim();
  const cleanAuth = auth.trim();
  const pubBytes = base64UrlDecode(cleanP256dh);
  if (!isValidP256PublicKeyBytes(pubBytes)) {
    return { ok: false, error: 'p256dh 公钥格式无效' };
  }
  const authBytes = base64UrlDecode(cleanAuth);
  if (!isValidAuthSecretBytes(authBytes)) {
    return { ok: false, error: 'auth 鉴权密钥格式无效' };
  }
  return { ok: true, p256dh: cleanP256dh, auth: cleanAuth };
}

export function serializePushSubscriptionRow(
  row: Pick<
    PushSubscriptionRow,
    'id' | 'endpoint' | 'alerts_json' | 'created_at' | 'updated_at'
  >,
): PushSubscriptionItem {
  return {
    id: row.id,
    endpoint: row.endpoint,
    alerts: parsePushAlertsJson(row.alerts_json, DEFAULT_PUSH_ALERTS),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const vapidPrivateKeyCache = new Map<string, Promise<CryptoKey>>();

function buildVapidKeyCacheKey(vapid: VapidConfig): string {
  return `${vapid.publicKey}\0${vapid.privateKey}`;
}

async function importVapidPrivateKey(vapid: VapidConfig): Promise<CryptoKey> {
  const cacheKey = buildVapidKeyCacheKey(vapid);
  const cached = vapidPrivateKeyCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const pubBytes = base64UrlDecode(vapid.publicKey);
  const privBytes = base64UrlDecode(vapid.privateKey);
  if (!pubBytes || pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('Invalid VAPID public key');
  }
  if (!privBytes || privBytes.length !== 32) {
    throw new Error('Invalid VAPID private key');
  }
  const x = base64UrlEncode(pubBytes.subarray(1, 33));
  const y = base64UrlEncode(pubBytes.subarray(33, 65));
  const d = base64UrlEncode(privBytes);

  if (vapidPrivateKeyCache.size >= MAX_CACHED_VAPID_CRYPTO_KEYS) {
    const oldestKey = vapidPrivateKeyCache.keys().next().value;
    if (oldestKey !== undefined) {
      vapidPrivateKeyCache.delete(oldestKey);
    }
  }

  const importPromise = crypto.subtle
    .importKey(
      'jwk',
      {
        kty: 'EC',
        crv: 'P-256',
        x,
        y,
        d,
        ext: false,
      },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign'],
    )
    .catch((err) => {
      if (vapidPrivateKeyCache.get(cacheKey) === importPromise) {
        vapidPrivateKeyCache.delete(cacheKey);
      }
      throw err;
    });

  vapidPrivateKeyCache.set(cacheKey, importPromise);
  return importPromise;
}

/**
 * Generates an RFC 8292 VAPID ES256 Authorization header value:
 * `vapid t=<jwt>, k=<base64url public key>`
 */
export async function createVapidAuthHeader(
  endpointUrl: URL,
  vapid: VapidConfig,
  nowMs = Date.now(),
  authCache?: VapidAuthCache,
): Promise<VapidAuthHeaderResult> {
  const nowSeconds = Math.floor(nowMs / 1000);
  const cacheKey = `${vapid.publicKey}\0${vapid.subject}\0${endpointUrl.origin}`;

  if (authCache) {
    const cached = authCache.get(cacheKey);
    if (
      cached &&
      nowSeconds >= cached.issuedAtSeconds - 60 &&
      cached.expSeconds - nowSeconds >= VAPID_JWT_MIN_REMAINING_SECONDS
    ) {
      return cached.promise;
    }
  }

  const exp = nowSeconds + VAPID_JWT_LIFETIME_SECONDS;
  const signPromise = (async (): Promise<VapidAuthHeaderResult> => {
    const headerJson = JSON.stringify({ typ: 'JWT', alg: 'ES256' });
    const payloadJson = JSON.stringify({
      aud: endpointUrl.origin,
      exp,
      sub: vapid.subject,
    });

    const encodedHeader = base64UrlEncode(TEXT_ENCODER.encode(headerJson));
    const encodedPayload = base64UrlEncode(TEXT_ENCODER.encode(payloadJson));
    const signingInput = `${encodedHeader}.${encodedPayload}`;

    const privateKey = await importVapidPrivateKey(vapid);
    const signatureBuffer = await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      privateKey,
      TEXT_ENCODER.encode(signingInput),
    );
    const encodedSignature = base64UrlEncode(new Uint8Array(signatureBuffer));
    const jwt = `${signingInput}.${encodedSignature}`;
    return {
      authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
      jwt,
    };
  })().catch((err) => {
    if (authCache?.get(cacheKey)?.promise === signPromise) {
      authCache.delete(cacheKey);
    }
    throw err;
  });

  if (authCache) {
    authCache.set(cacheKey, {
      issuedAtSeconds: nowSeconds,
      expSeconds: exp,
      promise: signPromise,
    });
  }

  return signPromise;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function hmacSha256(
  keyBytes: Uint8Array,
  data: Uint8Array,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(keyBytes),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, toArrayBuffer(data));
  return new Uint8Array(sig);
}

/**
 * Single-block HKDF-Expand (length <= 32 bytes for SHA-256):
 * T(1) = HMAC-SHA256(PRK, info || 0x01)
 */
async function hkdfExpandSingleBlock(
  prk: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array> {
  if (length <= 0 || length > 32) {
    throw new Error(`Invalid HKDF output length: ${length}`);
  }
  const input = concatBytes(info, new Uint8Array([0x01]));
  const full = await hmacSha256(prk, input);
  return full.subarray(0, length);
}

/**
 * Encrypts a UTF-8 payload using RFC 8291 + RFC 8188 (`aes128gcm`) with pure Web Crypto API.
 */
export async function encryptWebPushPayload(params: {
  p256dh: string;
  auth: string;
  plaintext: string | Uint8Array;
  salt?: Uint8Array;
}): Promise<Uint8Array> {
  const uaPublicBytes = base64UrlDecode(params.p256dh);
  if (!uaPublicBytes || !isValidP256PublicKeyBytes(uaPublicBytes)) {
    throw new Error('Invalid subscriber p256dh public key');
  }
  const authSecret = base64UrlDecode(params.auth);
  if (!authSecret || !isValidAuthSecretBytes(authSecret)) {
    throw new Error('Invalid subscriber auth secret');
  }

  const plaintextBytes =
    typeof params.plaintext === 'string'
      ? TEXT_ENCODER.encode(params.plaintext)
      : params.plaintext;

  const uaPublicKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(uaPublicBytes),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );

  const asKeyPair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  )) as CryptoKeyPair;

  const asPublicRaw = new Uint8Array(
    (await crypto.subtle.exportKey('raw', asKeyPair.publicKey)) as ArrayBuffer,
  );
  const ecdhParams = {
    name: 'ECDH',
    public: uaPublicKey,
  } as unknown as Parameters<typeof crypto.subtle.deriveBits>[0];
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(ecdhParams, asKeyPair.privateKey, 256),
  );

  // RFC 8291 Section 3.3: Combine ECDH shared secret with auth secret
  const prkKey = await hmacSha256(authSecret, ecdhSecret);
  const keyInfo = concatBytes(WEBPUSH_INFO_PREFIX, uaPublicBytes, asPublicRaw);
  const ikm = await hkdfExpandSingleBlock(prkKey, keyInfo, 32);

  // RFC 8291 Section 3.4 / RFC 8188: Derive CEK (16 bytes) and Nonce (12 bytes)
  const salt = params.salt
    ? new Uint8Array(params.salt)
    : crypto.getRandomValues(new Uint8Array(16));
  if (salt.length !== 16) {
    throw new Error('Web Push salt must be 16 bytes');
  }

  const prk = await hmacSha256(salt, ikm);
  const cek = await hkdfExpandSingleBlock(prk, AES128GCM_CEK_INFO, 16);
  const nonce = await hkdfExpandSingleBlock(prk, AES128GCM_NONCE_INFO, 12);

  // RFC 8188 record delimiter 0x02 marks the final record
  const paddedPlaintext = concatBytes(plaintextBytes, new Uint8Array([0x02]));

  const aesKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(cek),
    { name: 'AES-GCM' },
    false,
    ['encrypt'],
  );
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(nonce), tagLength: 128 },
      aesKey,
      toArrayBuffer(paddedPlaintext),
    ),
  );

  // RFC 8188 Content Coding Header: salt(16) || rs(4 BE) || idlen(1) || keyid(65)
  const header = new Uint8Array(16 + 4 + 1 + asPublicRaw.length);
  header.set(salt, 0);
  const headerView = new DataView(header.buffer);
  headerView.setUint32(16, RECORD_SIZE_BYTES, false);
  header[20] = asPublicRaw.length;
  header.set(asPublicRaw, 21);

  return concatBytes(header, ciphertext);
}

function truncatePreview(text: string, maxLen = 120): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

export function buildNotificationWebPushPayload(notification: {
  id: string;
  type:
    | 'like'
    | 'comment'
    | 'mention'
    | 'repost'
    | 'quote'
    | 'follow'
    | 'follow_request'
    | 'new_post'
    | 'poll'
    | 'post_edit'
    | 'report_resolved'
    | 'security_new_device_login';
  postId?: string | null;
  commentId?: string | null;
  contentPreview: string;
  actor: {
    id: string;
    nickname: string;
    avatarUrl?: string;
  };
  post?: {
    id?: string;
    content?: string;
    contentPreview?: string;
    contentWarning?: string;
    selfLabels?: readonly PostSelfLabel[] | null;
  } | null;
}): WebPushPayload {
  const actorName = notification.actor.nickname || '有人';
  const resolvedPostId = notification.postId ?? notification.post?.id ?? null;
  const resolvedCommentId = notification.commentId ?? null;
  const trimmedContentWarning = (
    notification.post?.contentWarning ?? ''
  ).trim();
  const selfLabelsNotice = formatSelfLabelsNotice(
    notification.post?.selfLabels,
  );
  const previewText = truncatePreview(
    trimmedContentWarning
      ? `内容预警：${trimmedContentWarning}`
      : selfLabelsNotice ||
          notification.contentPreview ||
          notification.post?.contentPreview ||
          notification.post?.content ||
          '',
  );
  const alertKey = notificationTypeToPushAlertKey(notification.type);

  let title = `${actorName} 发来新通知`;
  let body = previewText;
  let url = '/notifications';

  switch (notification.type) {
    case 'mention':
      title = `${actorName} @提及了你`;
      body = previewText || '点击查看相关动态或评论';
      break;
    case 'comment':
      title = `${actorName} 评论了你`;
      body = previewText || '点击查看评论详情';
      break;
    case 'new_post':
      title = `${actorName} 发布了新动态`;
      body = previewText || '点击查看最新动态';
      break;
    case 'poll':
      title = '投票已结束';
      body = previewText || '点击查看最终投票结果';
      break;
    case 'post_edit':
      title = `${actorName} 编辑了动态`;
      body = previewText || '点击查看你转发或收藏动态的最新内容';
      break;
    case 'report_resolved':
      title = '举报处理结果通知';
      body = previewText || '点击前往安全中心查看举报处理结果';
      url = '/notifications';
      break;
    case 'security_new_device_login':
      title = '新设备登录安全提醒';
      body =
        previewText || '检测到新设备登录你的账号，点击前往账号与安全中心核查';
      url = '/settings/security?focus=sessions';
      break;
    case 'follow':
      title = `${actorName} 关注了你`;
      body = '点击查看对方主页';
      url = `/users/${encodeURIComponent(notification.actor.id)}`;
      break;
    case 'follow_request':
      title = `${actorName} 请求关注你`;
      body = '点击前往通知中心处理关注申请';
      url = '/notifications';
      break;
    case 'like':
      title = notification.commentId
        ? `${actorName} 赞了你的评论`
        : `${actorName} 赞了你的动态`;
      body =
        previewText ||
        (notification.commentId ? '点击查看评论' : '点击查看动态');
      break;
    case 'repost':
      title = `${actorName} 转发了你的动态`;
      body = previewText || '点击查看动态';
      break;
    case 'quote':
      title = `${actorName} 引用了你的动态`;
      body = previewText || '点击查看引用内容';
      break;
  }

  if (
    resolvedPostId &&
    notification.type !== 'follow' &&
    notification.type !== 'follow_request' &&
    notification.type !== 'report_resolved' &&
    notification.type !== 'security_new_device_login'
  ) {
    const encodedPostId = encodeURIComponent(resolvedPostId);
    if (notification.type === 'post_edit') {
      const params = new URLSearchParams();
      if (resolvedCommentId) {
        params.set('commentId', resolvedCommentId);
      }
      params.set('history', '1');
      url = `/posts/${encodedPostId}?${params.toString()}`;
    } else {
      url = resolvedCommentId
        ? `/posts/${encodedPostId}?commentId=${encodeURIComponent(resolvedCommentId)}`
        : `/posts/${encodedPostId}`;
    }
  }

  return {
    title,
    body,
    icon: notification.actor.avatarUrl || '/og-default.png',
    tag: `notif:${notification.type}:${resolvedPostId ?? notification.actor.id}`,
    url,
    type: alertKey,
    notificationId: notification.id,
  };
}

export function buildDmWebPushPayload(params: {
  sender: {
    id: string;
    nickname: string;
    avatarUrl?: string;
  };
  message: {
    id: string;
    conversationKey: string;
    content: string;
    images?: string[];
    sharedPost?: unknown;
  };
}): WebPushPayload {
  const senderName = params.sender.nickname || '新私信';
  let body = truncatePreview(params.message.content || '');
  if (!body) {
    if (params.message.sharedPost) {
      body = '分享了一条动态';
    } else if (params.message.images && params.message.images.length > 0) {
      body = '[图片消息]';
    } else {
      body = '发来一条新私信';
    }
  }

  return {
    title: `${senderName} 发来私信`,
    body,
    icon: params.sender.avatarUrl || '/og-default.png',
    tag: `dm:${params.message.conversationKey}`,
    url: '/messages',
    type: 'dm',
    messageId: params.message.id,
  };
}

function buildSubscriptionStateStatement(
  db: D1Database,
  change: PendingSubscriptionStateChange,
): D1PreparedStatement {
  if (change.kind === 'expired') {
    return db
      .prepare('DELETE FROM push_subscriptions WHERE id = ?')
      .bind(change.subscriptionId);
  }
  if (change.kind === 'success') {
    return db
      .prepare(
        `UPDATE push_subscriptions
            SET last_success_at = ?, last_error_at = NULL, last_error_status = NULL
          WHERE id = ?`,
      )
      .bind(change.nowIso, change.subscriptionId);
  }
  return db
    .prepare(
      `UPDATE push_subscriptions
          SET last_error_at = ?, last_error_status = ?
        WHERE id = ?`,
    )
    .bind(change.nowIso, change.status, change.subscriptionId);
}

async function commitSubscriptionStateChanges(
  db: D1Database,
  changes: readonly PendingSubscriptionStateChange[],
): Promise<void> {
  if (changes.length === 0) return;

  for (
    let offset = 0;
    offset < changes.length;
    offset += MAX_STATE_WRITE_BATCH_STATEMENTS
  ) {
    const slice = changes.slice(
      offset,
      offset + MAX_STATE_WRITE_BATCH_STATEMENTS,
    );
    try {
      await db.batch(
        slice.map((change) => buildSubscriptionStateStatement(db, change)),
      );
    } catch (err) {
      console.warn(
        JSON.stringify({
          event: 'web_push_batch_state_write_failed',
          count: slice.length,
          offset,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }
}

async function deleteExpiredSubscription(
  db: D1Database,
  subscriptionId: string,
): Promise<void> {
  try {
    await db
      .prepare('DELETE FROM push_subscriptions WHERE id = ?')
      .bind(subscriptionId)
      .run();
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: 'web_push_delete_expired_failed',
        subscriptionId,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }
}

async function updateSubscriptionDeliveryState(
  db: D1Database,
  subscriptionId: string,
  state:
    | { ok: true; nowIso: string }
    | { ok: false; nowIso: string; status: number | null },
): Promise<void> {
  try {
    if (state.ok) {
      await db
        .prepare(
          `UPDATE push_subscriptions
              SET last_success_at = ?, last_error_at = NULL, last_error_status = NULL
            WHERE id = ?`,
        )
        .bind(state.nowIso, subscriptionId)
        .run();
    } else {
      await db
        .prepare(
          `UPDATE push_subscriptions
              SET last_error_at = ?, last_error_status = ?
            WHERE id = ?`,
        )
        .bind(state.nowIso, state.status, subscriptionId)
        .run();
    }
  } catch {
    // Non-critical telemetry update; ignore failures
  }
}

export async function sendWebPushToSubscription(
  env: WebPushEnv,
  subscription: Pick<
    PushSubscriptionRow,
    'id' | 'endpoint' | 'p256dh' | 'auth'
  >,
  payload: WebPushPayload,
  options?: SendWebPushOptions,
): Promise<SendWebPushResult> {
  const vapid = getVapidConfig(env);
  if (!vapid) {
    return { ok: false, skippedReason: 'not_configured' };
  }

  const endpointCheck = validatePushEndpoint(subscription.endpoint);
  if (!endpointCheck.ok) {
    return {
      ok: false,
      skippedReason: 'invalid_endpoint',
      error: endpointCheck.error,
    };
  }

  const keysCheck = validatePushKeys(subscription.p256dh, subscription.auth);
  if (!keysCheck.ok) {
    return {
      ok: false,
      skippedReason: 'invalid_keys',
      error: keysCheck.error,
    };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlSeconds = Math.max(
    0,
    Math.floor(options?.ttlSeconds ?? DEFAULT_WEB_PUSH_TTL_SECONDS),
  );
  const urgency =
    options?.urgency ??
    (payload.type === 'dm' || payload.type === 'mention' ? 'high' : 'normal');
  const fetchImpl = options?.fetchImpl ?? fetch;
  const deferStateWrite = Boolean(options?.deferStateWrite);

  try {
    const [{ authorization }, encryptedBody] = await Promise.all([
      createVapidAuthHeader(
        endpointCheck.url,
        vapid,
        nowMs,
        options?.vapidAuthCache,
      ),
      encryptWebPushPayload({
        p256dh: keysCheck.p256dh,
        auth: keysCheck.auth,
        plaintext: JSON.stringify(payload),
      }),
    ]);

    const controller = new AbortController();
    const timeoutMs = options?.timeoutMs ?? DEFAULT_WEB_PUSH_TIMEOUT_MS;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetchImpl(endpointCheck.normalized, {
        method: 'POST',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Authorization: authorization,
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: String(ttlSeconds),
          Urgency: urgency,
        },
        body: toArrayBuffer(encryptedBody),
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 200 && res.status < 300) {
      const pendingStateChange: PendingSubscriptionStateChange = {
        kind: 'success',
        subscriptionId: subscription.id,
        nowIso,
      };
      if (!deferStateWrite) {
        await updateSubscriptionDeliveryState(env.DB, subscription.id, {
          ok: true,
          nowIso,
        });
      }
      return {
        ok: true,
        status: res.status,
        pendingStateChange: deferStateWrite ? pendingStateChange : undefined,
      };
    }

    if (res.status === 404 || res.status === 410) {
      const pendingStateChange: PendingSubscriptionStateChange = {
        kind: 'expired',
        subscriptionId: subscription.id,
      };
      if (!deferStateWrite) {
        await deleteExpiredSubscription(env.DB, subscription.id);
      }
      return {
        ok: false,
        status: res.status,
        expired: true,
        error: `Push subscription expired (${res.status})`,
        pendingStateChange: deferStateWrite ? pendingStateChange : undefined,
      };
    }

    const pendingStateChange: PendingSubscriptionStateChange = {
      kind: 'error',
      subscriptionId: subscription.id,
      nowIso,
      status: res.status,
    };
    if (!deferStateWrite) {
      await updateSubscriptionDeliveryState(env.DB, subscription.id, {
        ok: false,
        nowIso,
        status: res.status,
      });
    }
    console.warn(
      JSON.stringify({
        event: 'web_push_delivery_failed',
        subscriptionId: subscription.id,
        status: res.status,
        type: payload.type,
      }),
    );
    return {
      ok: false,
      status: res.status,
      error: `HTTP ${res.status}`,
      pendingStateChange: deferStateWrite ? pendingStateChange : undefined,
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    const pendingStateChange: PendingSubscriptionStateChange = {
      kind: 'error',
      subscriptionId: subscription.id,
      nowIso,
      status: null,
    };
    if (!deferStateWrite) {
      await updateSubscriptionDeliveryState(env.DB, subscription.id, {
        ok: false,
        nowIso,
        status: null,
      });
    }
    console.warn(
      JSON.stringify({
        event: 'web_push_delivery_error',
        subscriptionId: subscription.id,
        type: payload.type,
        error: errorMessage,
      }),
    );
    return {
      ok: false,
      error: errorMessage,
      pendingStateChange: deferStateWrite ? pendingStateChange : undefined,
    };
  }
}

function isAlertEnabledForRow(
  row: Pick<PushSubscriptionRow, 'alerts_json'>,
  alertKey: PushAlertKey,
): boolean {
  const alerts: PushAlerts = parsePushAlertsJson(
    row.alerts_json,
    DEFAULT_PUSH_ALERTS,
  );
  return Boolean(alerts[alertKey]);
}

async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  const limit = Math.max(1, Math.min(concurrency, items.length));
  let cursor = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (cursor < items.length) {
        const idx = cursor;
        cursor += 1;
        await worker(items[idx]);
      }
    }),
  );
}

export async function deliverOfflineWebPushForUser(
  env: WebPushEnv,
  params: {
    userId: string;
    alertKey: PushAlertKey;
    payload: WebPushPayload;
    budget?: WebPushFanoutBudget;
    fetchImpl?: typeof fetch;
    nowMs?: number;
  },
): Promise<DeliverOfflineWebPushResult> {
  const result: DeliverOfflineWebPushResult = {
    attempted: 0,
    sent: 0,
    expired: 0,
    failed: 0,
    skippedBudget: 0,
  };

  if (!params.userId || !isWebPushConfigured(env)) {
    return result;
  }

  if (params.budget && params.budget.remaining() <= 0) {
    params.budget.recordSkippedBudget(1);
    result.skippedBudget += 1;
    return result;
  }

  let rows: PushSubscriptionRow[] = [];
  try {
    const queryRes = await env.DB.prepare(
      `SELECT id, user_id, endpoint, p256dh, auth, alerts_json, user_agent,
              last_success_at, last_error_at, last_error_status, created_at, updated_at
         FROM push_subscriptions
        WHERE user_id = ?
        ORDER BY updated_at DESC
        LIMIT ?`,
    )
      .bind(params.userId, DEFAULT_WEB_PUSH_MAX_DEVICES_PER_USER)
      .all<PushSubscriptionRow>();
    rows = queryRes.results ?? [];
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: 'web_push_query_subscriptions_failed',
        userId: params.userId,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return result;
  }

  const eligible = rows.filter((row) =>
    isAlertEnabledForRow(row, params.alertKey),
  );
  if (eligible.length === 0) {
    return result;
  }

  const toSend: PushSubscriptionRow[] = [];
  for (const row of eligible) {
    if (params.budget && !params.budget.tryConsume(1)) {
      params.budget.recordSkippedBudget(1);
      result.skippedBudget += 1;
      continue;
    }
    toSend.push(row);
  }

  if (toSend.length === 0) {
    return result;
  }

  const batchNowMs = params.nowMs ?? Date.now();
  const vapidAuthCache = createVapidAuthCache();
  const pendingStateChanges: PendingSubscriptionStateChange[] = [];

  await runWithConcurrency(
    toSend,
    DEFAULT_WEB_PUSH_CONCURRENCY,
    async (sub) => {
      result.attempted += 1;
      const sendRes = await sendWebPushToSubscription(
        env,
        sub,
        params.payload,
        {
          fetchImpl: params.fetchImpl,
          nowMs: batchNowMs,
          vapidAuthCache,
          deferStateWrite: true,
        },
      );
      if (sendRes.pendingStateChange) {
        pendingStateChanges.push(sendRes.pendingStateChange);
      }
      if (sendRes.ok) {
        result.sent += 1;
      } else if (sendRes.expired) {
        result.expired += 1;
      } else {
        result.failed += 1;
      }
    },
  );

  await commitSubscriptionStateChanges(env.DB, pendingStateChanges);

  return result;
}

export async function deliverOfflineWebPushBatch(
  env: WebPushEnv,
  params: {
    userIds: readonly string[];
    alertKey: PushAlertKey;
    payload: WebPushPayload | ((userId: string) => WebPushPayload | undefined);
    budget: WebPushFanoutBudget;
    concurrency?: number;
    queryChunkSize?: number;
    fetchImpl?: typeof fetch;
    nowMs?: number;
  },
): Promise<DeliverOfflineWebPushResult> {
  const result: DeliverOfflineWebPushResult = {
    attempted: 0,
    sent: 0,
    expired: 0,
    failed: 0,
    skippedBudget: 0,
  };

  if (params.userIds.length === 0 || !isWebPushConfigured(env)) {
    return result;
  }

  const uniqueUserIds = Array.from(new Set(params.userIds.filter(Boolean)));
  if (uniqueUserIds.length === 0) {
    return result;
  }

  if (params.budget.remaining() <= 0) {
    params.budget.recordSkippedBudget(uniqueUserIds.length);
    result.skippedBudget += uniqueUserIds.length;
    return result;
  }

  const queryChunkSize = Math.max(
    1,
    Math.min(
      DEFAULT_WEB_PUSH_BATCH_QUERY_CHUNK_SIZE,
      Math.floor(
        params.queryChunkSize ?? DEFAULT_WEB_PUSH_BATCH_QUERY_CHUNK_SIZE,
      ),
    ),
  );
  const resolvePayload =
    typeof params.payload === 'function'
      ? params.payload
      : () => params.payload as WebPushPayload;

  const toSend: Array<{ sub: PushSubscriptionRow; payload: WebPushPayload }> =
    [];

  for (
    let offset = 0;
    offset < uniqueUserIds.length;
    offset += queryChunkSize
  ) {
    if (params.budget.remaining() <= 0) {
      const remainingUsers = uniqueUserIds.length - offset;
      params.budget.recordSkippedBudget(remainingUsers);
      result.skippedBudget += remainingUsers;
      break;
    }

    const chunkUserIds = uniqueUserIds.slice(offset, offset + queryChunkSize);
    const placeholders = chunkUserIds.map(() => '?').join(', ');
    let chunkRows: PushSubscriptionRow[] = [];
    try {
      const queryRes = await env.DB.prepare(
        `SELECT id, user_id, endpoint, p256dh, auth, alerts_json, user_agent,
                last_success_at, last_error_at, last_error_status, created_at, updated_at
           FROM push_subscriptions
          WHERE user_id IN (${placeholders})
          ORDER BY updated_at DESC`,
      )
        .bind(...chunkUserIds)
        .all<PushSubscriptionRow>();
      chunkRows = queryRes.results ?? [];
    } catch (err) {
      console.warn(
        JSON.stringify({
          event: 'web_push_batch_query_failed',
          userCount: chunkUserIds.length,
          chunkOffset: offset,
          totalUsers: uniqueUserIds.length,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      continue;
    }

    const devicesSeenByUser = new Map<string, number>();
    for (const row of chunkRows) {
      const seenCount = devicesSeenByUser.get(row.user_id) ?? 0;
      if (seenCount >= DEFAULT_WEB_PUSH_MAX_DEVICES_PER_USER) {
        continue;
      }
      devicesSeenByUser.set(row.user_id, seenCount + 1);

      if (!isAlertEnabledForRow(row, params.alertKey)) {
        continue;
      }

      const resolvedPayload = resolvePayload(row.user_id);
      if (!resolvedPayload) {
        continue;
      }

      if (!params.budget.tryConsume(1)) {
        params.budget.recordSkippedBudget(1);
        result.skippedBudget += 1;
        continue;
      }
      toSend.push({ sub: row, payload: resolvedPayload });
    }

    if (params.budget.remaining() <= 0) {
      const remainingUsers =
        uniqueUserIds.length - (offset + chunkUserIds.length);
      if (remainingUsers > 0) {
        params.budget.recordSkippedBudget(remainingUsers);
        result.skippedBudget += remainingUsers;
      }
      break;
    }
  }

  if (toSend.length === 0) {
    return result;
  }

  const batchNowMs = params.nowMs ?? Date.now();
  const vapidAuthCache = createVapidAuthCache();
  const pendingStateChanges: PendingSubscriptionStateChange[] = [];

  await runWithConcurrency(
    toSend,
    params.concurrency ?? DEFAULT_WEB_PUSH_CONCURRENCY,
    async ({ sub, payload }) => {
      result.attempted += 1;
      const sendRes = await sendWebPushToSubscription(env, sub, payload, {
        fetchImpl: params.fetchImpl,
        nowMs: batchNowMs,
        vapidAuthCache,
        deferStateWrite: true,
      });
      if (sendRes.pendingStateChange) {
        pendingStateChanges.push(sendRes.pendingStateChange);
      }
      if (sendRes.ok) {
        result.sent += 1;
      } else if (sendRes.expired) {
        result.expired += 1;
      } else {
        result.failed += 1;
      }
    },
  );

  await commitSubscriptionStateChanges(env.DB, pendingStateChanges);

  return result;
}
