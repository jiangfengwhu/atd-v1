import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import { MAX_HASHTAG_LENGTH } from '../../shared/hashtags';
import {
  normalizeLanguageCode,
  type PostLanguageCode,
} from '../../shared/languages';
import {
  normalizeExternalUrl,
  stripTrailingPunctuation,
} from '../../shared/urls';
import type { Bindings } from '../types';
import { sha256Hex } from './crypto';
import {
  computeWindowStartIso,
  evaluateSlidingWindowRateLimit,
  type SlidingWindowRateLimitResult,
} from './sliding-window-rate-limit';

export const DEFAULT_WORKERS_AI_TRANSLATION_MODEL = '@cf/meta/m2m100-1.2b';
export const DEFAULT_TRANSLATION_TIMEOUT_MS = 8000;
export const DEFAULT_TRANSLATION_RATE_LIMIT_WINDOW_SECONDS = 60;
export const DEFAULT_TRANSLATION_RATE_LIMIT_MAX_PER_WINDOW = 15;
export const DEFAULT_TRANSLATION_TARGET_LANGUAGE: PostLanguageCode = 'zh';

export const TRANSLATION_UNCONFIGURED_MESSAGE = '翻译服务暂未配置，请稍后再试';
export const TRANSLATION_UPSTREAM_UNAVAILABLE_MESSAGE =
  '翻译服务暂时不可用，请稍后重试';
export const TRANSLATION_RATE_LIMIT_MESSAGE = '翻译请求过于频繁，请稍后再试';

const COMBINED_INLINE_ENTITY_PATTERN =
  /(https?:\/\/[^\s<>"'`\u3000-\u303f\u4e00-\u9fa5\uff00-\uffef]+)|(?:^|(?<![a-zA-Z0-9_/[]))#((?=[\u4e00-\u9fa5a-zA-Z0-9_-]*[\u4e00-\u9fa5a-zA-Z])[\u4e00-\u9fa5a-zA-Z0-9_-]+)|(?:^|(?<![a-zA-Z0-9._%+-/@]))@([\u4e00-\u9fa5a-zA-Z0-9_-]{1,30})(?!\.[a-zA-Z0-9])/gi;

const RESTORE_PLACEHOLDER_PATTERN = /\[\[\s*ATD_ENT_(\d+)\s*\]\]/gi;

export interface ProtectedTextResult {
  protectedText: string;
  placeholders: string[];
  hasTranslatableText: boolean;
}

export function protectInlineEntities(content: string): ProtectedTextResult {
  if (!content) {
    return {
      protectedText: '',
      placeholders: [],
      hasTranslatableText: false,
    };
  }

  const placeholders: string[] = [];
  const regex = new RegExp(
    COMBINED_INLINE_ENTITY_PATTERN.source,
    COMBINED_INLINE_ENTITY_PATTERN.flags,
  );
  let cursor = 0;
  let output = '';
  let plainBuffer = '';

  const appendProtectedToken = (matchIndex: number, token: string): void => {
    if (matchIndex > cursor) {
      const segment = content.slice(cursor, matchIndex);
      output += segment;
      plainBuffer += segment;
    }

    const tokenIndex = placeholders.length;
    placeholders.push(token);
    output += `[[ATD_ENT_${tokenIndex}]]`;
    cursor = matchIndex + token.length;
  };

  while (true) {
    const match = regex.exec(content);
    if (!match) break;

    const matchIndex = match.index;
    const rawUrl = match[1];
    const rawTag = match[2];
    const rawMention = match[3];

    if (rawUrl !== undefined) {
      const cleaned = stripTrailingPunctuation(rawUrl);
      const validUrl = normalizeExternalUrl(cleaned);
      if (!validUrl) {
        regex.lastIndex = matchIndex + 1;
        continue;
      }

      appendProtectedToken(matchIndex, cleaned);
      regex.lastIndex = cursor;
      continue;
    }

    if (rawTag !== undefined) {
      const tagClean = rawTag.trim().slice(0, MAX_HASHTAG_LENGTH);
      if (!tagClean) continue;

      appendProtectedToken(matchIndex, match[0]);
      continue;
    }

    if (rawMention !== undefined) {
      const token = rawMention.trim();
      if (!token) continue;

      appendProtectedToken(matchIndex, match[0]);
    }
  }

  if (cursor < content.length) {
    const segment = content.slice(cursor);
    output += segment;
    plainBuffer += segment;
  }

  return {
    protectedText: output,
    placeholders,
    hasTranslatableText: plainBuffer.trim().length > 0,
  };
}

export function restoreInlineEntities(
  translatedText: string,
  placeholders: readonly string[],
): string {
  if (!translatedText || placeholders.length === 0) {
    return translatedText;
  }

  return translatedText.replace(
    RESTORE_PLACEHOLDER_PATTERN,
    (fullMatch, indexRaw: string) => {
      const idx = Number.parseInt(indexRaw, 10);
      if (!Number.isInteger(idx) || idx < 0 || idx >= placeholders.length) {
        return fullMatch;
      }
      return placeholders[idx];
    },
  );
}

export function parseAcceptLanguageHeader(
  headerValue: string | null | undefined,
): PostLanguageCode | null {
  if (!headerValue || !headerValue.trim()) {
    return null;
  }

  const candidates = headerValue
    .split(',')
    .map((part, index) => {
      const [rawTag, ...params] = part.trim().split(';');
      let q = 1;
      for (const param of params) {
        const [key, val] = param.trim().split('=');
        if (key?.toLowerCase() === 'q' && val !== undefined) {
          const parsed = Number.parseFloat(val);
          if (Number.isFinite(parsed)) {
            q = Math.max(0, Math.min(1, parsed));
          }
        }
      }
      return {
        tag: rawTag?.trim() ?? '',
        q,
        index,
      };
    })
    .filter((entry) => entry.tag.length > 0 && entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  for (const candidate of candidates) {
    const normalized = normalizeLanguageCode(candidate.tag);
    if (normalized) {
      return normalized;
    }
  }

  return null;
}

export function resolveTargetLanguage(params: {
  requestedTargetLang?: unknown;
  userPreferredLanguages?: readonly PostLanguageCode[] | null;
  acceptLanguageHeader?: string | null;
}): { ok: true; targetLang: PostLanguageCode } | { ok: false; error: string } {
  const { requestedTargetLang, userPreferredLanguages, acceptLanguageHeader } =
    params;

  if (requestedTargetLang !== undefined && requestedTargetLang !== null) {
    if (typeof requestedTargetLang !== 'string') {
      return {
        ok: false,
        error: '目标语言参数格式无效，请提供受支持的语言代码',
      };
    }
    const trimmed = requestedTargetLang.trim();
    if (trimmed.length > 0) {
      const normalized = normalizeLanguageCode(trimmed);
      if (!normalized) {
        return {
          ok: false,
          error: `不支持的目标语言代码「${trimmed}」，请使用受支持的语言代码（如 zh、en、ja、ko）`,
        };
      }
      return { ok: true, targetLang: normalized };
    }
  }

  if (userPreferredLanguages && userPreferredLanguages.length > 0) {
    for (const lang of userPreferredLanguages) {
      const normalized = normalizeLanguageCode(lang);
      if (normalized) {
        return { ok: true, targetLang: normalized };
      }
    }
  }

  const fromHeader = parseAcceptLanguageHeader(acceptLanguageHeader);
  if (fromHeader) {
    return { ok: true, targetLang: fromHeader };
  }

  return { ok: true, targetLang: DEFAULT_TRANSLATION_TARGET_LANGUAGE };
}

export function formatTranslationProviderLabel(provider: string): string {
  const cleaned = provider.trim();
  const lowered = cleaned.toLowerCase();
  if (!cleaned || lowered === 'passthrough') {
    return '原文直出';
  }
  if (lowered === 'workers-ai' || lowered === 'cloudflare-workers-ai') {
    return 'Cloudflare Workers AI';
  }
  if (lowered === 'custom-http' || lowered === 'http') {
    return '在线翻译服务';
  }
  if (lowered === 'libretranslate') {
    return 'LibreTranslate';
  }
  if (lowered === 'deepl') {
    return 'DeepL';
  }
  return cleaned;
}

export class TranslationServiceError extends Error {
  readonly status: 503;
  readonly code: 'UNCONFIGURED' | 'UPSTREAM_ERROR' | 'UPSTREAM_TIMEOUT';

  constructor(
    message: string,
    code: 'UNCONFIGURED' | 'UPSTREAM_ERROR' | 'UPSTREAM_TIMEOUT',
  ) {
    super(message);
    this.name = 'TranslationServiceError';
    this.status = 503;
    this.code = code;
  }
}

export interface TranslationAdapterResult {
  translatedText: string;
  provider: string;
  detectedSourceLang?: PostLanguageCode | null;
}

function parsePositiveInt(
  raw: string | number | undefined,
  fallback: number,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
): number {
  const parsed =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim() !== ''
        ? Number.parseInt(raw.trim(), 10)
        : Number.NaN;
  if (!Number.isFinite(parsed) || parsed < min) {
    return fallback;
  }
  return Math.min(Math.floor(parsed), max);
}

function extractTranslatedTextFromPayload(payload: unknown): {
  text: string | null;
  detectedSourceLang: PostLanguageCode | null;
} {
  if (typeof payload === 'string') {
    return { text: payload, detectedSourceLang: null };
  }
  if (!payload || typeof payload !== 'object') {
    return { text: null, detectedSourceLang: null };
  }

  const record = payload as Record<string, unknown>;
  const nestedData =
    record.data && typeof record.data === 'object'
      ? (record.data as Record<string, unknown>)
      : null;

  const textCandidates = [
    record.translated_text,
    record.translatedText,
    record.translated_content,
    record.translatedContent,
    record.translation,
    record.text,
    record.response,
    nestedData?.translated_text,
    nestedData?.translatedText,
    nestedData?.translation,
    nestedData?.text,
  ];

  let text: string | null = null;
  for (const candidate of textCandidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      text = candidate;
      break;
    }
  }

  const detectedObj =
    record.detectedLanguage && typeof record.detectedLanguage === 'object'
      ? (record.detectedLanguage as Record<string, unknown>)
      : null;

  const langCandidates = [
    record.detected_source_lang,
    record.detectedSourceLang,
    record.source_lang,
    record.sourceLang,
    detectedObj?.language,
    nestedData?.sourceLang,
  ];

  let detectedSourceLang: PostLanguageCode | null = null;
  for (const candidate of langCandidates) {
    const normalized = normalizeLanguageCode(candidate);
    if (normalized) {
      detectedSourceLang = normalized;
      break;
    }
  }

  return { text, detectedSourceLang };
}

async function runWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  onTimeout?: () => void,
): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timerId = setTimeout(() => {
          onTimeout?.();
          reject(
            new TranslationServiceError(
              TRANSLATION_UPSTREAM_UNAVAILABLE_MESSAGE,
              'UPSTREAM_TIMEOUT',
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

async function runTranslationUpstreamWithTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs: number,
  onTimeout?: () => void,
): Promise<T> {
  try {
    return await runWithTimeout(operation(), timeoutMs, onTimeout);
  } catch (err) {
    if (err instanceof TranslationServiceError) {
      throw err;
    }
    throw new TranslationServiceError(
      TRANSLATION_UPSTREAM_UNAVAILABLE_MESSAGE,
      'UPSTREAM_ERROR',
    );
  }
}

function buildTranslationAdapterResult(
  payload: unknown,
  provider: string,
): TranslationAdapterResult {
  const extracted = extractTranslatedTextFromPayload(payload);
  if (!extracted.text) {
    throw new TranslationServiceError(
      TRANSLATION_UPSTREAM_UNAVAILABLE_MESSAGE,
      'UPSTREAM_ERROR',
    );
  }

  return {
    translatedText: extracted.text,
    provider,
    detectedSourceLang: extracted.detectedSourceLang,
  };
}

async function callHttpTranslationAdapter(params: {
  apiUrl: string;
  apiKey?: string;
  providerName?: string;
  text: string;
  sourceLang: PostLanguageCode | null;
  targetLang: PostLanguageCode;
  timeoutMs: number;
  fetchImpl: typeof fetch;
}): Promise<TranslationAdapterResult> {
  const controller = new AbortController();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const trimmedKey = params.apiKey?.trim();
  if (trimmedKey) {
    headers.Authorization = `Bearer ${trimmedKey}`;
  }

  const body = JSON.stringify({
    text: params.text,
    q: params.text,
    source: params.sourceLang ?? 'auto',
    sourceLang: params.sourceLang ?? 'auto',
    target: params.targetLang,
    targetLang: params.targetLang,
    format: 'text',
  });

  const response = await runTranslationUpstreamWithTimeout(
    () =>
      params.fetchImpl(params.apiUrl, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal,
      }),
    params.timeoutMs,
    () => controller.abort(),
  );

  if (!response.ok) {
    throw new TranslationServiceError(
      TRANSLATION_UPSTREAM_UNAVAILABLE_MESSAGE,
      'UPSTREAM_ERROR',
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new TranslationServiceError(
      TRANSLATION_UPSTREAM_UNAVAILABLE_MESSAGE,
      'UPSTREAM_ERROR',
    );
  }

  return buildTranslationAdapterResult(
    payload,
    params.providerName?.trim() || 'custom-http',
  );
}

async function callWorkersAiTranslationAdapter(params: {
  ai: NonNullable<Bindings['AI']>;
  model: string;
  text: string;
  sourceLang: PostLanguageCode | null;
  targetLang: PostLanguageCode;
  timeoutMs: number;
}): Promise<TranslationAdapterResult> {
  const inputs: Record<string, unknown> = {
    text: params.text,
    target_lang: params.targetLang,
  };
  if (params.sourceLang) {
    inputs.source_lang = params.sourceLang;
  }

  const payload = await runTranslationUpstreamWithTimeout(
    () => params.ai.run(params.model, inputs),
    params.timeoutMs,
  );

  return buildTranslationAdapterResult(payload, 'workers-ai');
}

export async function translateWithConfiguredProvider(params: {
  env: Bindings;
  text: string;
  sourceLang: PostLanguageCode | null;
  targetLang: PostLanguageCode;
  fetchImpl?: typeof fetch;
}): Promise<TranslationAdapterResult> {
  const { env, text, sourceLang, targetLang } = params;
  const fetchImpl = params.fetchImpl ?? fetch;
  const timeoutMs = parsePositiveInt(
    env.TRANSLATION_TIMEOUT_MS,
    DEFAULT_TRANSLATION_TIMEOUT_MS,
    500,
    30_000,
  );
  const preferredProvider =
    env.TRANSLATION_PROVIDER?.trim().toLowerCase() ?? '';
  const apiUrl = env.TRANSLATION_API_URL?.trim() ?? '';
  const hasHttp = apiUrl.length > 0;
  const ai = env.AI;
  const hasWorkersAi = Boolean(ai && typeof ai.run === 'function');
  const workersAiModel =
    env.TRANSLATION_WORKERS_AI_MODEL?.trim() ||
    DEFAULT_WORKERS_AI_TRANSLATION_MODEL;

  const preferWorkersAi =
    preferredProvider === 'workers-ai' ||
    preferredProvider === 'cloudflare-workers-ai';

  const invokeWorkersAi =
    hasWorkersAi && ai
      ? () =>
          callWorkersAiTranslationAdapter({
            ai,
            model: workersAiModel,
            text,
            sourceLang,
            targetLang,
            timeoutMs,
          })
      : null;

  const invokeHttp = hasHttp
    ? () =>
        callHttpTranslationAdapter({
          apiUrl,
          apiKey: env.TRANSLATION_API_KEY,
          providerName: env.TRANSLATION_PROVIDER,
          text,
          sourceLang,
          targetLang,
          timeoutMs,
          fetchImpl,
        })
    : null;

  const candidates = preferWorkersAi
    ? [invokeWorkersAi, invokeHttp]
    : [invokeHttp, invokeWorkersAi];

  for (const invoke of candidates) {
    if (invoke) {
      return invoke();
    }
  }

  throw new TranslationServiceError(
    TRANSLATION_UNCONFIGURED_MESSAGE,
    'UNCONFIGURED',
  );
}

export async function checkTranslationRateLimit(
  db: D1Database,
  actorKey: string,
  options?: {
    windowSeconds?: number;
    maxPerWindow?: number;
    nowMs?: number;
  },
): Promise<SlidingWindowRateLimitResult> {
  const windowSeconds =
    options?.windowSeconds ?? DEFAULT_TRANSLATION_RATE_LIMIT_WINDOW_SECONDS;
  const maxPerWindow =
    options?.maxPerWindow ?? DEFAULT_TRANSLATION_RATE_LIMIT_MAX_PER_WINDOW;
  const nowMs = options?.nowMs ?? Date.now();
  const windowStartIso = computeWindowStartIso(nowMs, windowSeconds);

  const recent = await db
    .prepare(
      `SELECT created_at
       FROM post_translation_rate_limits
       WHERE actor_key = ?
         AND created_at >= ?
       ORDER BY created_at ASC`,
    )
    .bind(actorKey, windowStartIso)
    .all<{ created_at: string }>();

  const timestamps = (recent.results ?? []).map((row) => row.created_at);
  return evaluateSlidingWindowRateLimit(
    timestamps,
    windowSeconds,
    maxPerWindow,
    nowMs,
  );
}

function buildTranslationRateLimitInsertStatement(
  db: D1Database,
  actorKey: string,
  nowIso: string,
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO post_translation_rate_limits (id, actor_key, created_at)
       VALUES (?, ?, ?)`,
    )
    .bind(`tr_rl_${crypto.randomUUID()}`, actorKey, nowIso);
}

export async function buildTranslationRateLimitActorKey(params: {
  viewerId: string | null;
  clientIp?: string | null;
}): Promise<string> {
  if (params.viewerId) {
    return `user:${params.viewerId}`;
  }
  const normalizedIp = params.clientIp?.trim() || 'anonymous';
  const ipHash = await sha256Hex(`post-translate-ip:${normalizedIp}`);
  return `ip:${ipHash.slice(0, 32)}`;
}

export interface PreloadedCachedTranslationRow {
  content_hash: string;
  source_lang: string | null;
  target_lang: string;
  translated_content: string;
  provider: string;
  updated_at: string;
}

export interface TranslatePostRecordParams {
  env: Bindings;
  postId: string;
  content: string;
  sourceLang: PostLanguageCode | null;
  targetLang: PostLanguageCode;
  actorKey: string;
  nowMs?: number;
  fetchImpl?: typeof fetch;
  /**
   * Optional preloaded latest translation row for (postId, targetLang):
   * - `undefined`: caller did not preload; query D1 as usual.
   * - `null`: caller confirmed no translation row exists for (postId, targetLang); skip D1 cache lookup.
   * - object: caller preloaded latest row; use directly when `content_hash` matches, otherwise fall back to exact D1 lookup.
   */
  preloadedCache?: PreloadedCachedTranslationRow | null;
}

export type TranslatePostRecordResult =
  | {
      ok: true;
      data: {
        postId: string;
        sourceLang: PostLanguageCode | null;
        targetLang: PostLanguageCode;
        translatedContent: string;
        provider: string;
        providerLabel: string;
        cached: boolean;
        updatedAt: string;
      };
    }
  | {
      ok: false;
      status: 429;
      error: string;
      retryAfterSeconds: number;
      nextAvailableAt: string | null;
    }
  | {
      ok: false;
      status: 503;
      error: string;
      code: 'UNCONFIGURED' | 'UPSTREAM_ERROR' | 'UPSTREAM_TIMEOUT';
    };

interface CachedTranslationRow {
  source_lang: string | null;
  target_lang: string;
  translated_content: string;
  provider: string;
  updated_at: string;
}

function buildTranslationSuccessResult(params: {
  postId: string;
  sourceLang: PostLanguageCode | null;
  targetLang: PostLanguageCode;
  translatedContent: string;
  provider: string;
  cached: boolean;
  updatedAt: string;
}): Extract<TranslatePostRecordResult, { ok: true }> {
  return {
    ok: true,
    data: {
      postId: params.postId,
      sourceLang: params.sourceLang,
      targetLang: params.targetLang,
      translatedContent: params.translatedContent,
      provider: params.provider,
      providerLabel: formatTranslationProviderLabel(params.provider),
      cached: params.cached,
      updatedAt: params.updatedAt,
    },
  };
}

function buildPassthroughTranslationResult(params: {
  postId: string;
  sourceLang: PostLanguageCode | null;
  targetLang: PostLanguageCode;
  content: string;
  updatedAt: string;
}): Extract<TranslatePostRecordResult, { ok: true }> {
  return buildTranslationSuccessResult({
    postId: params.postId,
    sourceLang: params.sourceLang,
    targetLang: params.targetLang,
    translatedContent: params.content,
    provider: 'passthrough',
    cached: true,
    updatedAt: params.updatedAt,
  });
}

export async function translatePostRecord(
  params: TranslatePostRecordParams,
): Promise<TranslatePostRecordResult> {
  const { env, postId, content, sourceLang, targetLang, actorKey, fetchImpl } =
    params;
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (sourceLang && sourceLang === targetLang) {
    return buildPassthroughTranslationResult({
      postId,
      sourceLang,
      targetLang,
      content,
      updatedAt: nowIso,
    });
  }

  const contentHash = await sha256Hex(content);

  let cachedRow: CachedTranslationRow | null = null;
  if (params.preloadedCache !== undefined) {
    if (
      params.preloadedCache !== null &&
      params.preloadedCache.content_hash === contentHash &&
      params.preloadedCache.target_lang === targetLang
    ) {
      cachedRow = params.preloadedCache;
    } else if (params.preloadedCache !== null) {
      // Post may have been edited or reverted while multiple historical cache rows exist;
      // fall back to exact (post_id, content_hash, target_lang) lookup.
      cachedRow = await env.DB.prepare(
        `SELECT source_lang, target_lang, translated_content, provider, updated_at
         FROM post_translations
         WHERE post_id = ? AND content_hash = ? AND target_lang = ?
         LIMIT 1`,
      )
        .bind(postId, contentHash, targetLang)
        .first<CachedTranslationRow>();
    }
  } else {
    cachedRow = await env.DB.prepare(
      `SELECT source_lang, target_lang, translated_content, provider, updated_at
       FROM post_translations
       WHERE post_id = ? AND content_hash = ? AND target_lang = ?
       LIMIT 1`,
    )
      .bind(postId, contentHash, targetLang)
      .first<CachedTranslationRow>();
  }

  if (cachedRow) {
    const resolvedSource =
      normalizeLanguageCode(cachedRow.source_lang) ?? sourceLang;
    return buildTranslationSuccessResult({
      postId,
      sourceLang: resolvedSource,
      targetLang,
      translatedContent: cachedRow.translated_content,
      provider: cachedRow.provider,
      cached: true,
      updatedAt: cachedRow.updated_at,
    });
  }

  const protectedEntityResult = protectInlineEntities(content);
  if (!protectedEntityResult.hasTranslatableText) {
    return buildPassthroughTranslationResult({
      postId,
      sourceLang,
      targetLang,
      content,
      updatedAt: nowIso,
    });
  }

  const windowSeconds = parsePositiveInt(
    env.TRANSLATION_RATE_LIMIT_WINDOW_SECONDS,
    DEFAULT_TRANSLATION_RATE_LIMIT_WINDOW_SECONDS,
    1,
    86_400,
  );
  const maxPerWindow = parsePositiveInt(
    env.TRANSLATION_RATE_LIMIT_MAX_PER_WINDOW,
    DEFAULT_TRANSLATION_RATE_LIMIT_MAX_PER_WINDOW,
    1,
    10_000,
  );

  const rateLimit = await checkTranslationRateLimit(env.DB, actorKey, {
    windowSeconds,
    maxPerWindow,
    nowMs,
  });

  if (!rateLimit.allowed) {
    return {
      ok: false,
      status: 429,
      error: TRANSLATION_RATE_LIMIT_MESSAGE,
      retryAfterSeconds: rateLimit.retryAfterSeconds,
      nextAvailableAt: rateLimit.nextAvailableAt,
    };
  }

  let adapterResult: TranslationAdapterResult;
  try {
    adapterResult = await translateWithConfiguredProvider({
      env,
      text: protectedEntityResult.protectedText,
      sourceLang,
      targetLang,
      fetchImpl,
    });
  } catch (err) {
    if (err instanceof TranslationServiceError) {
      return {
        ok: false,
        status: 503,
        error: err.message,
        code: err.code,
      };
    }
    return {
      ok: false,
      status: 503,
      error: TRANSLATION_UPSTREAM_UNAVAILABLE_MESSAGE,
      code: 'UPSTREAM_ERROR',
    };
  }

  const restoredContent = restoreInlineEntities(
    adapterResult.translatedText,
    protectedEntityResult.placeholders,
  );
  const resolvedSource = sourceLang ?? adapterResult.detectedSourceLang ?? null;

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO post_translations (
         id, post_id, content_hash, source_lang, target_lang,
         translated_content, provider, created_at, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(post_id, content_hash, target_lang) DO UPDATE SET
         source_lang = excluded.source_lang,
         translated_content = excluded.translated_content,
         provider = excluded.provider,
         updated_at = excluded.updated_at`,
    ).bind(
      `ptr_${crypto.randomUUID()}`,
      postId,
      contentHash,
      resolvedSource,
      targetLang,
      restoredContent,
      adapterResult.provider,
      nowIso,
      nowIso,
    ),
    buildTranslationRateLimitInsertStatement(env.DB, actorKey, nowIso),
  ]);

  return buildTranslationSuccessResult({
    postId,
    sourceLang: resolvedSource,
    targetLang,
    translatedContent: restoredContent,
    provider: adapterResult.provider,
    cached: false,
    updatedAt: nowIso,
  });
}
