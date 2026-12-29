import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';
import type { Bindings } from '../types';
import { OFFICIAL_FEEDBACK_USER_ID, OFFICIAL_TRENDS_USER_ID } from './official';

export type ReportTargetType =
  'post' | 'comment' | 'user' | 'message' | 'moderation_list';
export type ReportStatus = 'pending' | 'resolved' | 'dismissed';
export type ReportReasonCategory =
  | 'spam'
  | 'harassment'
  | 'hate_speech'
  | 'misinformation'
  | 'inappropriate'
  | 'impersonation'
  | 'other';

export const REPORT_TARGET_TYPES = new Set<ReportTargetType>([
  'post',
  'comment',
  'user',
  'message',
  'moderation_list',
]);

export const REPORT_STATUSES = new Set<ReportStatus>([
  'pending',
  'resolved',
  'dismissed',
]);

export const REPORT_REASON_CATEGORIES = new Set<ReportReasonCategory>([
  'spam',
  'harassment',
  'hate_speech',
  'misinformation',
  'inappropriate',
  'impersonation',
  'other',
]);

export const REPORT_REASON_LABELS: Record<ReportReasonCategory, string> = {
  spam: '垃圾广告或刷屏',
  harassment: '骚扰、辱骂或人身攻击',
  hate_speech: '仇恨言论或歧视内容',
  misinformation: '虚假信息或误导内容',
  inappropriate: '色情低俗或违规内容',
  impersonation: '冒充他人或异常账号',
  other: '其他违规问题',
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  pending: '待处理',
  resolved: '已处理',
  dismissed: '已驳回',
};

export const REPORT_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
export const REPORT_RATE_LIMIT_MAX_PER_HOUR = 15;

export function isValidReportTargetType(
  value: string,
): value is ReportTargetType {
  return REPORT_TARGET_TYPES.has(value as ReportTargetType);
}

export function isValidReportStatus(value: string): value is ReportStatus {
  return REPORT_STATUSES.has(value as ReportStatus);
}

export function isValidReportReasonCategory(
  value: string,
): value is ReportReasonCategory {
  return REPORT_REASON_CATEGORIES.has(value as ReportReasonCategory);
}

export interface BlockState {
  isBlockedByMe: boolean;
  hasBlockedMe: boolean;
}

export type MutedWordTarget = 'content' | 'tag' | 'both';
export type MutedWordActorScope = 'all' | 'exclude_following';
export type MutedWordAction = 'hide' | 'warn';
export type MutedWordContext =
  'home' | 'discover' | 'profile' | 'notifications';

export const MUTED_WORD_TARGETS = new Set<MutedWordTarget>([
  'content',
  'tag',
  'both',
]);

export const MUTED_WORD_ACTOR_SCOPES = new Set<MutedWordActorScope>([
  'all',
  'exclude_following',
]);

export const MUTED_WORD_ACTIONS = new Set<MutedWordAction>(['hide', 'warn']);

export const MUTED_WORD_CONTEXTS = [
  'home',
  'discover',
  'profile',
  'notifications',
] as const satisfies readonly MutedWordContext[];

export const MUTED_WORD_CONTEXT_SET = new Set<MutedWordContext>(
  MUTED_WORD_CONTEXTS,
);

export const DEFAULT_MUTED_WORD_ACTION: MutedWordAction = 'hide';
export const DEFAULT_MUTED_WORD_CONTEXTS: MutedWordContext[] = [
  ...MUTED_WORD_CONTEXTS,
];

export const MAX_MUTED_WORDS_PER_USER = 50;
export const MAX_MUTED_WORD_LENGTH = 64;

export interface MutedWordRule {
  id: string;
  keyword: string;
  target: MutedWordTarget;
  actorScope: MutedWordActorScope;
  action: MutedWordAction;
  contexts: MutedWordContext[];
  muteNotifications: boolean;
  wholeWord: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export interface PostFilterMatch {
  ruleId: string;
  keyword: string;
  action: MutedWordAction;
}

export interface MutedWordRow {
  id: string;
  keyword: string;
  target: MutedWordTarget;
  actor_scope: MutedWordActorScope;
  action?: string | null;
  contexts?: string | null;
  mute_notifications: number;
  whole_word?: number | null;
  expires_at: string | null;
  created_at: string;
}

export function isValidMutedWordTarget(
  value: string,
): value is MutedWordTarget {
  return MUTED_WORD_TARGETS.has(value as MutedWordTarget);
}

export function isValidMutedWordActorScope(
  value: string,
): value is MutedWordActorScope {
  return MUTED_WORD_ACTOR_SCOPES.has(value as MutedWordActorScope);
}

export function isValidMutedWordAction(
  value: string,
): value is MutedWordAction {
  return MUTED_WORD_ACTIONS.has(value as MutedWordAction);
}

export function isValidMutedWordContext(
  value: string,
): value is MutedWordContext {
  return MUTED_WORD_CONTEXT_SET.has(value as MutedWordContext);
}

export function normalizeMutedWordAction(raw: unknown): MutedWordAction {
  return raw === 'warn' ? 'warn' : DEFAULT_MUTED_WORD_ACTION;
}

export function canonicalizeMutedWordContexts(
  contexts: readonly MutedWordContext[],
): MutedWordContext[] {
  const unique = new Set<MutedWordContext>(contexts);
  return MUTED_WORD_CONTEXTS.filter((ctx) => unique.has(ctx));
}

export function parseMutedWordContexts(raw: unknown): MutedWordContext[] {
  if (Array.isArray(raw)) {
    const valid = raw.filter(
      (item): item is MutedWordContext =>
        typeof item === 'string' && isValidMutedWordContext(item),
    );
    return valid.length > 0
      ? canonicalizeMutedWordContexts(valid)
      : [...DEFAULT_MUTED_WORD_CONTEXTS];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [...DEFAULT_MUTED_WORD_CONTEXTS];
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (item): item is MutedWordContext =>
            typeof item === 'string' && isValidMutedWordContext(item),
        );
        if (valid.length > 0) {
          return canonicalizeMutedWordContexts(valid);
        }
      }
    } catch {
      // Fallback to default contexts on malformed JSON
    }
  }
  return [...DEFAULT_MUTED_WORD_CONTEXTS];
}

export function serializeMutedWordContexts(
  contexts: readonly MutedWordContext[],
): string {
  const canonical = canonicalizeMutedWordContexts(contexts);
  return JSON.stringify(
    canonical.length > 0 ? canonical : DEFAULT_MUTED_WORD_CONTEXTS,
  );
}

export function normalizeMutedWordKeyword(raw: string): string {
  return raw.trim().replace(/^#+/, '').trim().toLowerCase();
}

export function serializeMutedWordRow(row: MutedWordRow): MutedWordRule {
  return {
    id: row.id,
    keyword: row.keyword,
    target: row.target,
    actorScope: row.actor_scope,
    action: normalizeMutedWordAction(row.action),
    contexts: parseMutedWordContexts(row.contexts),
    muteNotifications: Boolean(row.mute_notifications),
    wholeWord: Boolean(row.whole_word),
    expiresAt: row.expires_at ?? null,
    createdAt: row.created_at,
  };
}

const ASCII_WORD_CHAR_RE = /^[a-z0-9_]$/i;
const UNICODE_WORD_CHAR_RE = /^[\p{L}\p{N}_]$/u;

export const MUTED_WORD_CACHE_MAX_ENTRIES = 512;
const MUTED_WORD_CACHE_MAX_KEYWORD_LENGTH = MAX_MUTED_WORD_LENGTH * 2;

interface CompiledMutedWordEntry {
  needsUnicodeBoundary: boolean;
  firstChar: string;
  lastChar: string;
  wholeWordRegex: RegExp | null;
}

const mutedWordCache = new Map<string, CompiledMutedWordEntry>();

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function createCompiledMutedWordEntry(
  lowerKeyword: string,
): CompiledMutedWordEntry {
  const chars = Array.from(lowerKeyword);
  const firstChar = chars[0] ?? '';
  const lastChar = chars[chars.length - 1] ?? '';
  const firstNeedsUnicode =
    UNICODE_WORD_CHAR_RE.test(firstChar) && !ASCII_WORD_CHAR_RE.test(firstChar);
  const lastNeedsUnicode =
    UNICODE_WORD_CHAR_RE.test(lastChar) && !ASCII_WORD_CHAR_RE.test(lastChar);
  return {
    needsUnicodeBoundary: firstNeedsUnicode || lastNeedsUnicode,
    firstChar,
    lastChar,
    wholeWordRegex: null,
  };
}

function getCompiledMutedWordEntry(
  lowerKeyword: string,
): CompiledMutedWordEntry {
  if (lowerKeyword.length > MUTED_WORD_CACHE_MAX_KEYWORD_LENGTH) {
    return createCompiledMutedWordEntry(lowerKeyword);
  }
  const cached = mutedWordCache.get(lowerKeyword);
  if (cached) {
    mutedWordCache.delete(lowerKeyword);
    mutedWordCache.set(lowerKeyword, cached);
    return cached;
  }
  const entry = createCompiledMutedWordEntry(lowerKeyword);
  if (mutedWordCache.size >= MUTED_WORD_CACHE_MAX_ENTRIES) {
    const oldestKey = mutedWordCache.keys().next().value;
    if (oldestKey !== undefined) {
      mutedWordCache.delete(oldestKey);
    }
  }
  mutedWordCache.set(lowerKeyword, entry);
  return entry;
}

function getWholeWordRegex(
  lowerKeyword: string,
  entry: CompiledMutedWordEntry,
): RegExp {
  if (entry.wholeWordRegex) {
    return entry.wholeWordRegex;
  }
  const leftBoundary = ASCII_WORD_CHAR_RE.test(entry.firstChar)
    ? '(?<![a-z0-9_])'
    : UNICODE_WORD_CHAR_RE.test(entry.firstChar)
      ? '(?<![\\p{L}\\p{N}_])'
      : '';
  const rightBoundary = ASCII_WORD_CHAR_RE.test(entry.lastChar)
    ? '(?![a-z0-9_])'
    : UNICODE_WORD_CHAR_RE.test(entry.lastChar)
      ? '(?![\\p{L}\\p{N}_])'
      : '';

  // Stateless regex: only 'u' flag (never 'g' or 'y') so it is safe to reuse across calls.
  const regex = new RegExp(
    `${leftBoundary}${escapeRegExp(lowerKeyword)}${rightBoundary}`,
    'u',
  );
  entry.wholeWordRegex = regex;
  return regex;
}

export function getMutedWordCacheStats(): {
  size: number;
  maxEntries: number;
  compiledRegexCount: number;
} {
  let compiledRegexCount = 0;
  for (const entry of mutedWordCache.values()) {
    if (entry.wholeWordRegex !== null) {
      compiledRegexCount += 1;
    }
  }
  return {
    size: mutedWordCache.size,
    maxEntries: MUTED_WORD_CACHE_MAX_ENTRIES,
    compiledRegexCount,
  };
}

export function clearMutedWordCache(): void {
  mutedWordCache.clear();
}

/**
 * Returns true if the keyword starts or ends with a non-ASCII Unicode word character,
 * which requires JS-side Unicode boundary verification beyond SQLite ASCII GLOB.
 */
export function needsUnicodeWordBoundaryCheck(keyword: string): boolean {
  if (!keyword) return false;
  const lowerKeyword = keyword.toLowerCase();
  if (!lowerKeyword) return false;
  return getCompiledMutedWordEntry(lowerKeyword).needsUnicodeBoundary;
}

/**
 * Internal helper that matches a muted word against already-lowercased text.
 * Uses the bounded module-level regex cache when wholeWord is true.
 */
export function matchMutedWordLower(
  lowerText: string,
  keyword: string,
  wholeWord: boolean,
): boolean {
  if (!keyword) return false;
  const lowerKeyword = keyword.toLowerCase();
  if (!lowerKeyword) return false;
  if (!lowerText.includes(lowerKeyword)) return false;
  if (!wholeWord) return true;

  const entry = getCompiledMutedWordEntry(lowerKeyword);
  return getWholeWordRegex(lowerKeyword, entry).test(lowerText);
}

/**
 * Matches a muted word against text.
 * - When wholeWord is false, performs case-insensitive substring matching.
 * - When wholeWord is true, escapes regex metacharacters and applies word-boundary checks
 *   on each edge that begins/ends with a word character:
 *   - ASCII word characters ([a-z0-9_]) check against ASCII word neighbors so CJK+Latin
 *     mixed text (e.g. "聊聊ai") matches "ai" while "聊聊air" and "concatenate" do not.
 *   - Non-ASCII Unicode word characters ([\p{L}\p{N}_]) check against Unicode word neighbors.
 *   - Non-word symbols (e.g. "+", "]", "#") impose no boundary constraint on that side.
 */
export function matchMutedWord(
  text: string,
  keyword: string,
  wholeWord: boolean,
): boolean {
  if (!keyword) return false;
  return matchMutedWordLower(text.toLowerCase(), keyword, wholeWord);
}

/**
 * Builds a prepared statement for active (non-expired) muted word rules of a user.
 */
export function buildActiveMutedWordsStatement(
  db: D1Database,
  userId: string,
  options?: {
    nowIso?: string;
    onlyMuteNotifications?: boolean;
    action?: MutedWordAction;
    context?: MutedWordContext;
  },
): D1PreparedStatement {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const extraClauses: string[] = [];
  const params: (string | number)[] = [userId];

  if (options?.onlyMuteNotifications) {
    extraClauses.push('AND mute_notifications = 1');
  }
  if (options?.action) {
    extraClauses.push('AND action = ?');
    params.push(options.action);
  }
  if (options?.context) {
    extraClauses.push('AND INSTR(contexts, ?) > 0');
    params.push(`"${options.context}"`);
  }

  params.push(nowIso, MAX_MUTED_WORDS_PER_USER);

  return db
    .prepare(
      `SELECT id, keyword, target, actor_scope, action, contexts, mute_notifications, whole_word, expires_at, created_at
       FROM user_muted_words
       WHERE user_id = ?
         ${extraClauses.join('\n         ')}
         AND (expires_at IS NULL OR expires_at > ?)
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .bind(...params);
}

/**
 * Returns active (non-expired) muted word rules for a user.
 */
export async function getActiveMutedWords(
  db: D1Database,
  userId: string,
  options?: {
    nowIso?: string;
    onlyMuteNotifications?: boolean;
    action?: MutedWordAction;
    context?: MutedWordContext;
  },
): Promise<MutedWordRule[]> {
  if (!userId) return [];
  const rows = await buildActiveMutedWordsStatement(
    db,
    userId,
    options,
  ).all<MutedWordRow>();
  return (rows.results ?? []).map(serializeMutedWordRow);
}

/**
 * Matches a post in memory against active muted word rules (e.g. action = 'warn').
 * - Self-authored posts are always exempt.
 * - Rules with actorScope = 'exclude_following' skip authors in followedAuthorIds.
 */
export function matchPostMutedWordRules(params: {
  rules: readonly MutedWordRule[];
  viewerId: string;
  authorId: string;
  content: string;
  tags: readonly string[];
  followedAuthorIds: ReadonlySet<string>;
  context?: MutedWordContext;
  action?: MutedWordAction;
}): PostFilterMatch[] {
  const {
    rules,
    viewerId,
    authorId,
    content,
    tags,
    followedAuthorIds,
    context,
    action,
  } = params;
  if (!viewerId || !authorId || viewerId === authorId || rules.length === 0) {
    return [];
  }

  const lowerTags =
    tags.length > 0 ? new Set(tags.map((tag) => tag.toLowerCase())) : null;
  let lowerContent: string | null = null;
  const matches: PostFilterMatch[] = [];

  for (const rule of rules) {
    if (action && rule.action !== action) continue;
    if (context && !rule.contexts.includes(context)) continue;
    if (
      rule.actorScope === 'exclude_following' &&
      followedAuthorIds.has(authorId)
    ) {
      continue;
    }

    let contentMatched = false;
    if (rule.target === 'content' || rule.target === 'both') {
      if (lowerContent === null) {
        lowerContent = content.toLowerCase();
      }
      contentMatched = matchMutedWordLower(
        lowerContent,
        rule.keyword,
        rule.wholeWord,
      );
    }
    const tagMatched =
      !contentMatched &&
      (rule.target === 'tag' || rule.target === 'both') &&
      Boolean(lowerTags?.has(rule.keyword));

    if (contentMatched || tagMatched) {
      matches.push({
        ruleId: rule.id,
        keyword: rule.keyword,
        action: rule.action,
      });
    }
  }

  return matches;
}

/**
 * Builds an index-backed statement checking whether a user has at least one active muted word rule.
 */
export function buildHasActiveMutedWordsStatement(
  db: D1Database,
  userId: string,
  options?: { nowIso?: string; onlyMuteNotifications?: boolean },
): D1PreparedStatement {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const notifClause = options?.onlyMuteNotifications
    ? 'AND mute_notifications = 1'
    : '';
  return db
    .prepare(
      `SELECT 1 AS ok
       FROM user_muted_words
       WHERE user_id = ?
         ${notifClause}
         AND (expires_at IS NULL OR expires_at > ?)
       LIMIT 1`,
    )
    .bind(userId, nowIso);
}

/**
 * Fast index-backed check for whether a user has at least one active muted word rule.
 * Allows feed and notification queries to skip extra SQL clauses when no rules exist.
 */
export async function hasActiveMutedWords(
  db: D1Database,
  userId: string,
  options?: { nowIso?: string; onlyMuteNotifications?: boolean },
): Promise<boolean> {
  if (!userId) return false;
  const row = await buildHasActiveMutedWordsStatement(
    db,
    userId,
    options,
  ).first<{ ok: number }>();
  return Boolean(row?.ok);
}

function buildMutedWordActorScopeSql(followingIdExpr: string): string {
  return `(
            mw.actor_scope = 'all'
            OR NOT EXISTS (
              SELECT 1
              FROM user_follows uf_mw
              WHERE uf_mw.follower_id = ?
                AND uf_mw.following_id = ${followingIdExpr}
            )
          )`;
}

function buildPostTagMutedWordMatchSql(postIdExpr: string): string {
  return `EXISTS (
                SELECT 1
                FROM post_tags pt_mw
                WHERE pt_mw.post_id = ${postIdExpr}
                  AND LOWER(pt_mw.tag) = mw.keyword
              )`;
}

function buildMutedWordTargetMatchSql(
  contentMatchSql: string,
  tagMatchSql: string,
): string {
  return `(
            (
              mw.target IN ('content', 'both')
              AND ${contentMatchSql}
            )
            OR (
              mw.target IN ('tag', 'both')
              AND ${tagMatchSql}
            )
          )`;
}

/**
 * Builds a shared SQL predicate matching a content expression against `mw.keyword`.
 * - Always runs `INSTR(LOWER(COALESCE(..., '')), mw.keyword) > 0` first as a fast pre-filter.
 * - When `mw.whole_word = 1`, escapes SQLite GLOB wildcards (`[`, `*`, `?`) in `mw.keyword`
 *   and applies dynamic `[^a-z0-9_]` boundaries on edges that start/end with ASCII word chars.
 *
 * NOTE: `contentExpr` must be a SQL column/alias expression (not a bare `?` bind placeholder),
 * because it is referenced in both INSTR and GLOB.
 */
export function buildMutedWordContentMatchSql(contentExpr: string): string {
  const lowerExpr = `LOWER(COALESCE(${contentExpr}, ''))`;
  const escapedKeyword =
    "REPLACE(REPLACE(REPLACE(mw.keyword, '[', '[[]'), '*', '[*]'), '?', '[?]')";
  const leftBoundary =
    "CASE WHEN SUBSTR(mw.keyword, 1, 1) GLOB '[a-z0-9_]' THEN '[^a-z0-9_]' ELSE '' END";
  const rightBoundary =
    "CASE WHEN SUBSTR(mw.keyword, LENGTH(mw.keyword), 1) GLOB '[a-z0-9_]' THEN '[^a-z0-9_]' ELSE '' END";
  return `(
                INSTR(${lowerExpr}, mw.keyword) > 0
                AND (
                  COALESCE(mw.whole_word, 0) = 0
                  OR (' ' || ${lowerExpr} || ' ') GLOB ('*' || (${leftBoundary}) || ${escapedKeyword} || (${rightBoundary}) || '*')
                )
              )`;
}

function buildPostMutedWordTargetMatchSql(postAlias: string): string {
  return buildMutedWordTargetMatchSql(
    buildMutedWordContentMatchSql(`${postAlias}.content`),
    buildPostTagMutedWordMatchSql(`${postAlias}.id`),
  );
}

function buildNotificationMutedWordTargetMatchSql(
  previewExpr: string,
  postContentExpr: string,
  postIdExpr: string,
): string {
  return buildMutedWordTargetMatchSql(
    `(
                ${buildMutedWordContentMatchSql(previewExpr)}
                OR ${buildMutedWordContentMatchSql(postContentExpr)}
              )`,
    `${postIdExpr} IS NOT NULL
              AND ${buildPostTagMutedWordMatchSql(postIdExpr)}`,
  );
}

function buildContentMutedWordsFilter(
  entityAlias: string,
  viewerId: string,
  nowIso: string,
  tagMatchSql: string,
  context?: MutedWordContext,
): { clauses: string[]; params: string[] } {
  const contextClause = context
    ? '\n          AND INSTR(mw.contexts, ?) > 0'
    : '';
  const params = context
    ? [viewerId, viewerId, `"${context}"`, nowIso, viewerId]
    : [viewerId, viewerId, nowIso, viewerId];
  const targetMatchSql = buildMutedWordTargetMatchSql(
    buildMutedWordContentMatchSql(`${entityAlias}.content`),
    tagMatchSql,
  );
  return {
    clauses: [
      `(${entityAlias}.author_id = ? OR NOT EXISTS (
        SELECT 1
        FROM user_muted_words mw
        WHERE mw.user_id = ?
          AND mw.action = 'hide'${contextClause}
          AND (mw.expires_at IS NULL OR mw.expires_at > ?)
          AND ${buildMutedWordActorScopeSql(`${entityAlias}.author_id`)}
          AND ${targetMatchSql}
      ))`,
    ],
    params,
  };
}

/**
 * Builds a constant-parameter SQL clause hiding posts matching any active 'hide' muted word rule
 * for the given browsing context.
 * - Only rules with action = 'hide' (and matching context when provided) are excluded at SQL level.
 * - Self-authored posts are always preserved.
 * - Rules with actor_scope = 'exclude_following' skip authors followed by viewerId.
 * - Uses INSTR(LOWER(...), mw.keyword) > 0 for literal case-insensitive substring matching
 *   (safe against LIKE wildcards %, _, \) and post_tags for normalized tag matching.
 */
export function buildPostMutedWordsFilter(
  postAlias: string,
  viewerId: string,
  nowIso: string = new Date().toISOString(),
  context?: MutedWordContext,
): { clauses: string[]; params: string[] } {
  return buildContentMutedWordsFilter(
    postAlias,
    viewerId,
    nowIso,
    buildPostTagMutedWordMatchSql(`${postAlias}.id`),
    context,
  );
}

/**
 * Row shape returned by buildPostWarnMutedWordMatchesStatements.
 */
export interface PostWarnMutedWordMatchRow {
  post_id: string;
  rule_id: string;
  keyword: string;
  action: MutedWordAction;
  whole_word?: number;
  tag_matched?: number;
}

const DEFAULT_WARN_MUTED_WORDS_CHUNK_SIZE = 50;

/**
 * Builds chunked SQL statements that match target posts against a viewer's active 'warn'
 * muted word rules directly inside D1, avoiding full posts.content / tags_json re-fetches.
 *
 * Semantics strictly mirror buildPostMutedWordsFilter:
 * - Self-authored posts (p.author_id = viewerId) are always exempt.
 * - Rules with actor_scope = 'exclude_following' skip authors followed by viewerId.
 * - Uses INSTR(LOWER(COALESCE(p.content, '')), mw.keyword) > 0 for literal case-insensitive
 *   substring matching (safe against LIKE wildcards %, _, \) and post_tags
 *   (idx_post_tags_post_lower_tag) for normalized tag matching.
 * - Returns only (post_id, rule_id, keyword, action), ordered by mw.created_at DESC.
 */
export function buildPostWarnMutedWordMatchesStatements(
  db: D1Database,
  postIds: readonly string[],
  viewerId: string,
  options?: {
    nowIso?: string;
    context?: MutedWordContext;
    chunkSize?: number;
  },
): D1PreparedStatement[] {
  const normalizedViewerId = viewerId.trim();
  if (!normalizedViewerId) return [];

  const uniquePostIds = Array.from(
    new Set(
      postIds
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter((id) => id.length > 0),
    ),
  );
  if (uniquePostIds.length === 0) return [];

  const nowIso = options?.nowIso ?? new Date().toISOString();
  const context = options?.context;
  const chunkSize = Math.max(
    1,
    options?.chunkSize ?? DEFAULT_WARN_MUTED_WORDS_CHUNK_SIZE,
  );
  const contextClause = context
    ? '\n         AND INSTR(mw.contexts, ?) > 0'
    : '';
  const actorScopeSql = buildMutedWordActorScopeSql('p.author_id');
  const targetMatchSql = buildPostMutedWordTargetMatchSql('p');

  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < uniquePostIds.length; i += chunkSize) {
    const chunk = uniquePostIds.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => '?').join(', ');
    const params: string[] = [
      ...chunk,
      normalizedViewerId,
      ...(context ? [`"${context}"`] : []),
      nowIso,
      normalizedViewerId,
      normalizedViewerId,
    ];
    statements.push(
      db
        .prepare(
          `SELECT p.id AS post_id,
                  mw.id AS rule_id,
                  mw.keyword,
                  mw.action,
                  COALESCE(mw.whole_word, 0) AS whole_word,
                  CASE
                    WHEN mw.target IN ('tag', 'both')
                      AND ${buildPostTagMutedWordMatchSql('p.id')}
                    THEN 1
                    ELSE 0
                  END AS tag_matched
           FROM user_muted_words mw
           JOIN posts p ON p.id IN (${placeholders})
           WHERE mw.user_id = ?
             AND mw.action = 'warn'${contextClause}
             AND (mw.expires_at IS NULL OR mw.expires_at > ?)
             AND p.author_id != ?
             AND ${actorScopeSql}
             AND ${targetMatchSql}
           ORDER BY mw.created_at DESC`,
        )
        .bind(...params),
    );
  }

  return statements;
}

/**
 * Builds a constant-parameter SQL clause hiding comments or replies matching any active 'hide' muted word rule.
 * - Self-authored comments/replies are always preserved.
 * - Rules with actor_scope = 'exclude_following' skip authors followed by viewerId.
 * - Uses INSTR(LOWER(...), mw.keyword) > 0 for content/both rules and '#' || mw.keyword for tag rules.
 */
export function buildCommentMutedWordsFilter(
  commentAlias: string,
  viewerId: string,
  nowIso: string = new Date().toISOString(),
  context?: MutedWordContext,
): { clauses: string[]; params: string[] } {
  return buildContentMutedWordsFilter(
    commentAlias,
    viewerId,
    nowIso,
    `INSTR(LOWER(COALESCE(${commentAlias}.content, '')), '#' || mw.keyword) > 0`,
    context,
  );
}

/**
 * Returns true if a notification should be suppressed from real-time push because
 * its preview, associated post content, or associated post tags match any active
 * muted word rule of recipientId with mute_notifications = 1.
 * Performs a fast index check via hasActiveMutedWords first for zero overhead when no rules exist.
 */
export async function shouldSuppressNotificationByMutedWords(
  db: D1Database,
  params: {
    recipientId: string;
    actorId: string;
    recipientFollowsActor?: boolean;
    postId?: string | null;
    contentPreview?: string;
    nowIso?: string;
    hasMutedWordRules?: boolean;
  },
): Promise<boolean> {
  const { recipientId, actorId } = params;
  if (!recipientId || !actorId || recipientId === actorId) return false;

  const nowIso = params.nowIso ?? new Date().toISOString();
  const hasRules =
    typeof params.hasMutedWordRules === 'boolean'
      ? params.hasMutedWordRules
      : await hasActiveMutedWords(db, recipientId, {
          nowIso,
          onlyMuteNotifications: true,
        });
  if (!hasRules) return false;

  const postId = params.postId ?? null;
  const contentPreview = params.contentPreview ?? '';

  const actorScopeClause =
    typeof params.recipientFollowsActor === 'boolean'
      ? `(? = 0 OR mw.actor_scope = 'all')`
      : buildMutedWordActorScopeSql('?');

  const actorScopeParams: (string | number)[] =
    typeof params.recipientFollowsActor === 'boolean'
      ? [params.recipientFollowsActor ? 1 : 0]
      : [recipientId, actorId];

  const targetMatchSql = buildNotificationMutedWordTargetMatchSql(
    'np.content_preview',
    'p.content',
    '?',
  );

  const res = await db
    .prepare(
      `SELECT mw.keyword,
              COALESCE(mw.whole_word, 0) AS whole_word,
              p.content AS post_content,
              CASE
                WHEN mw.target IN ('tag', 'both')
                  AND ? IS NOT NULL
                  AND ${buildPostTagMutedWordMatchSql('?')}
                THEN 1
                ELSE 0
              END AS tag_matched
       FROM user_muted_words mw
       JOIN (SELECT ? AS content_preview) np
       LEFT JOIN posts p ON p.id = ?
       WHERE mw.user_id = ?
         AND mw.mute_notifications = 1
         AND INSTR(mw.contexts, '"notifications"') > 0
         AND (mw.expires_at IS NULL OR mw.expires_at > ?)
         AND ${actorScopeClause}
         AND ${targetMatchSql}`,
    )
    .bind(
      postId,
      postId,
      contentPreview,
      postId,
      recipientId,
      nowIso,
      ...actorScopeParams,
      postId,
      postId,
    )
    .all<{
      keyword: string;
      whole_word: number;
      post_content: string | null;
      tag_matched: number;
    }>();

  let lowerContentPreview: string | null = null;
  let cachedPostContent: string | null = null;
  let lowerPostContent = '';

  for (const row of res.results ?? []) {
    if (row.tag_matched || !row.whole_word) {
      return true;
    }
    if (lowerContentPreview === null) {
      lowerContentPreview = contentPreview.toLowerCase();
    }
    if (matchMutedWordLower(lowerContentPreview, row.keyword, true)) {
      return true;
    }
    const postContent = row.post_content ?? '';
    if (postContent) {
      if (cachedPostContent !== postContent) {
        cachedPostContent = postContent;
        lowerPostContent = postContent.toLowerCase();
      }
      if (matchMutedWordLower(lowerPostContent, row.keyword, true)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Builds a constant-parameter SQL clause hiding notifications whose preview or associated post
 * matches any active muted word rule with mute_notifications = 1 and matching context.
 * Expects postAlias to be LEFT JOINed on notifications.post_id.
 */
export function buildNotificationMutedWordsFilter(
  notifAlias: string,
  postAlias: string,
  recipientId: string,
  nowIso: string = new Date().toISOString(),
  context: MutedWordContext = 'notifications',
): { clauses: string[]; params: string[] } {
  const actorScopeSql = buildMutedWordActorScopeSql(`${notifAlias}.actor_id`);
  const targetMatchSql = buildNotificationMutedWordTargetMatchSql(
    `COALESCE(${notifAlias}.content_preview, '')`,
    `${postAlias}.content`,
    `${notifAlias}.post_id`,
  );
  return {
    clauses: [
      `(${notifAlias}.type = 'report_resolved' OR NOT EXISTS (
        SELECT 1
        FROM user_muted_words mw
        WHERE mw.user_id = ?
          AND mw.mute_notifications = 1
          AND INSTR(mw.contexts, ?) > 0
          AND (mw.expires_at IS NULL OR mw.expires_at > ?)
          AND ${actorScopeSql}
          AND ${targetMatchSql}
      ))`,
    ],
    params: [recipientId, `"${context}"`, nowIso, recipientId],
  };
}

/**
 * SQL predicate ensuring a user column is NOT an official system account.
 * Used to guarantee block-mode moderation lists never block official accounts.
 */
export function buildNotOfficialUserSql(userIdExpr: string): string {
  return `(${userIdExpr} NOT IN ('${OFFICIAL_FEEDBACK_USER_ID}', '${OFFICIAL_TRENDS_USER_ID}') AND NOT EXISTS (SELECT 1 FROM official_accounts oa WHERE oa.user_id = ${userIdExpr}))`;
}

const USER_BLOCK_SELECT_OK_SQL =
  'SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?';

function buildModerationListMatchSelectSql(options?: {
  includeMuteMode?: boolean;
  excludeSelfParam?: boolean;
}): string {
  const notOfficialMember = buildNotOfficialUserSql('mlm.member_user_id');
  const excludeSelfClause = options?.excludeSelfParam
    ? '\n         AND mlm.member_user_id != ?'
    : '';
  if (options?.includeMuteMode) {
    return `SELECT 1 AS ok
       FROM moderation_list_subscriptions mls
       JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
       WHERE mls.subscriber_id = ?
         AND mlm.member_user_id = ?${excludeSelfClause}
         AND (
           mls.action_mode = 'mute'
           OR (mls.action_mode = 'block' AND ${notOfficialMember})
         )`;
  }
  return `SELECT 1 AS ok
       FROM moderation_list_subscriptions mls
       JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id
       WHERE mls.subscriber_id = ?
         AND mls.action_mode = 'block'
         AND mlm.member_user_id = ?${excludeSelfClause}
         AND ${notOfficialMember}`;
}

function buildDirectionalBlockCheckStatement(
  db: D1Database,
  blockerId: string,
  blockedId: string,
): D1PreparedStatement {
  const modListBlockSql = buildModerationListMatchSelectSql();
  return db
    .prepare(
      `${USER_BLOCK_SELECT_OK_SQL}
       UNION ALL
       ${modListBlockSql}
       LIMIT 1`,
    )
    .bind(blockerId, blockedId, blockerId, blockedId);
}

/**
 * Builds a single D1PreparedStatement checking whether either userA has blocked userB
 * or userB has blocked userA via personal user_blocks or an active 'block'-mode
 * moderation list subscription (exempting official accounts).
 */
export function buildHasBlockBetweenStatement(
  db: D1Database,
  userA: string,
  userB: string,
): D1PreparedStatement {
  const modListBlockSql = buildModerationListMatchSelectSql();
  return db
    .prepare(
      `${USER_BLOCK_SELECT_OK_SQL}
       UNION ALL
       ${USER_BLOCK_SELECT_OK_SQL}
       UNION ALL
       ${modListBlockSql}
       UNION ALL
       ${modListBlockSql}
       LIMIT 1`,
    )
    .bind(userA, userB, userB, userA, userA, userB, userB, userA);
}

/**
 * Returns true if either userA has blocked userB or userB has blocked userA,
 * either via personal user_blocks or via an active 'block'-mode moderation list subscription.
 * Always exempts self and never applies moderation-list blocks to official accounts.
 */
export async function hasBlockBetween(
  db: D1Database,
  userA: string,
  userB: string,
): Promise<boolean> {
  if (!userA || !userB || userA === userB) return false;
  const row = await buildHasBlockBetweenStatement(db, userA, userB).first<{
    ok: number;
  }>();
  return Boolean(row?.ok);
}

/**
 * Returns directional block flags between viewerId and targetId,
 * incorporating both personal user_blocks and active 'block'-mode moderation list subscriptions.
 * Always exempts self and never applies moderation-list blocks to official accounts.
 */
export async function getBlockStateBetween(
  db: D1Database,
  viewerId: string,
  targetId: string,
): Promise<BlockState> {
  if (!viewerId || !targetId || viewerId === targetId) {
    return { isBlockedByMe: false, hasBlockedMe: false };
  }
  const [byMeRes, blockedMeRes] = await db.batch([
    buildDirectionalBlockCheckStatement(db, viewerId, targetId),
    buildDirectionalBlockCheckStatement(db, targetId, viewerId),
  ]);
  const byMe = byMeRes.results?.[0] as { ok: number } | undefined;
  const blockedMe = blockedMeRes.results?.[0] as { ok: number } | undefined;
  return {
    isBlockedByMe: Boolean(byMe?.ok),
    hasBlockedMe: Boolean(blockedMe?.ok),
  };
}

/**
 * Builds a statement checking whether a notification from actorId to recipientId
 * must be suppressed due to bidirectional block, active mute with mute_notifications = 1,
 * or active moderation list subscription (mute or block mode).
 * Always exempts self; block-mode moderation lists never apply to official accounts.
 */
export function buildNotificationSuppressionStatement(
  db: D1Database,
  recipientId: string,
  actorId: string,
  nowIso: string = new Date().toISOString(),
): D1PreparedStatement {
  const recipientModListSql = buildModerationListMatchSelectSql({
    includeMuteMode: true,
    excludeSelfParam: true,
  });
  const actorModListBlockSql = buildModerationListMatchSelectSql({
    excludeSelfParam: true,
  });
  return db
    .prepare(
      `${USER_BLOCK_SELECT_OK_SQL}
       UNION ALL
       ${USER_BLOCK_SELECT_OK_SQL}
       UNION ALL
       SELECT 1 AS ok FROM user_mutes
       WHERE muter_id = ? AND muted_id = ? AND mute_notifications = 1
         AND (expires_at IS NULL OR expires_at > ?)
       UNION ALL
       ${recipientModListSql}
       UNION ALL
       ${actorModListBlockSql}
       LIMIT 1`,
    )
    .bind(
      recipientId,
      actorId,
      actorId,
      recipientId,
      recipientId,
      actorId,
      nowIso,
      recipientId,
      actorId,
      recipientId,
      actorId,
      recipientId,
      actorId,
    );
}

export interface ModerationListSafetyGate {
  /** Whether the anchor user subscribes to any moderation list (mute or block). Defaults to true when omitted. */
  hasModerationListSubscriptions?: boolean;
  /** Whether the anchor user subscribes to any 'block'-mode moderation list. Falls back to hasModerationListSubscriptions (default true) when omitted. */
  hasBlockModerationListSubscriptions?: boolean;
  /** Whether the anchor user appears as a member in any moderation list. Defaults to true when omitted. */
  isModerationListMember?: boolean;
  /** Whether the anchor user is an official account (exempt from inbound 'block'-mode moderation lists). Defaults to false when omitted. */
  isOfficialAccount?: boolean;
}

export interface ModerationListGateRow {
  has_moderation_list_subscriptions?: number | null;
  has_block_moderation_list_subscriptions?: number | null;
  is_moderation_list_member?: number | null;
  is_official_account?: number | null;
}

export const DEFAULT_CONSERVATIVE_MODERATION_LIST_GATE: Readonly<
  Required<ModerationListSafetyGate>
> = Object.freeze({
  hasModerationListSubscriptions: true,
  hasBlockModerationListSubscriptions: true,
  isModerationListMember: true,
  isOfficialAccount: false,
});

export const DISABLED_MODERATION_LIST_GATE: Readonly<
  Required<ModerationListSafetyGate>
> = Object.freeze({
  hasModerationListSubscriptions: false,
  hasBlockModerationListSubscriptions: false,
  isModerationListMember: false,
  isOfficialAccount: false,
});

/**
 * Returns covering-index EXISTS projections for piggybacking moderation-list
 * existence flags onto an existing query that already selects a user row.
 * Uses idx_moderation_list_subscriptions_sub_mode_list,
 * idx_moderation_list_members_member_list, and official_accounts PK.
 */
export function buildModerationListGateSelectColumns(
  userIdExpr: string = 'u.id',
): string {
  return `EXISTS (
    SELECT 1
    FROM moderation_list_subscriptions mls
    WHERE mls.subscriber_id = ${userIdExpr}
  ) AS has_moderation_list_subscriptions,
  EXISTS (
    SELECT 1
    FROM moderation_list_subscriptions mls
    WHERE mls.subscriber_id = ${userIdExpr}
      AND mls.action_mode = 'block'
  ) AS has_block_moderation_list_subscriptions,
  EXISTS (
    SELECT 1
    FROM moderation_list_members mlm
    WHERE mlm.member_user_id = ${userIdExpr}
  ) AS is_moderation_list_member,
  EXISTS (
    SELECT 1
    FROM official_accounts oa
    WHERE oa.user_id = ${userIdExpr}
  ) AS is_official_account`;
}

/**
 * Maps a database row containing ModerationListGateRow columns into a
 * ModerationListSafetyGate. Missing/null columns default conservatively to true
 * (and isOfficialAccount to false) so safety checks are never accidentally skipped.
 */
export function mapModerationListGateRow(
  row?: ModerationListGateRow | null,
): Required<ModerationListSafetyGate> {
  if (!row) {
    return { ...DEFAULT_CONSERVATIVE_MODERATION_LIST_GATE };
  }
  const hasModerationListSubscriptions =
    row.has_moderation_list_subscriptions === undefined ||
    row.has_moderation_list_subscriptions === null
      ? true
      : Boolean(row.has_moderation_list_subscriptions);
  const hasBlockModerationListSubscriptions =
    row.has_block_moderation_list_subscriptions === undefined ||
    row.has_block_moderation_list_subscriptions === null
      ? hasModerationListSubscriptions
      : Boolean(row.has_block_moderation_list_subscriptions);
  const isModerationListMember =
    row.is_moderation_list_member === undefined ||
    row.is_moderation_list_member === null
      ? true
      : Boolean(row.is_moderation_list_member);
  const isOfficialAccount = Boolean(row.is_official_account);
  return {
    hasModerationListSubscriptions,
    hasBlockModerationListSubscriptions,
    isModerationListMember,
    isOfficialAccount,
  };
}

/**
 * Builds a lightweight covering-index precheck statement for non-session paths
 * to probe moderation-list subscription and membership existence for a user.
 */
export function buildModerationListGateStatement(
  db: D1Database,
  userId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT
         EXISTS (
           SELECT 1
           FROM moderation_list_subscriptions mls
           WHERE mls.subscriber_id = ?
         ) AS has_moderation_list_subscriptions,
         EXISTS (
           SELECT 1
           FROM moderation_list_subscriptions mls
           WHERE mls.subscriber_id = ?
             AND mls.action_mode = 'block'
         ) AS has_block_moderation_list_subscriptions,
         EXISTS (
           SELECT 1
           FROM moderation_list_members mlm
           WHERE mlm.member_user_id = ?
         ) AS is_moderation_list_member,
         EXISTS (
           SELECT 1
           FROM official_accounts oa
           WHERE oa.user_id = ?
         ) AS is_official_account`,
    )
    .bind(userId, userId, userId, userId);
}

function resolveModerationListGate(gate?: ModerationListSafetyGate): {
  checkAnyOutbound: boolean;
  checkBlockOutbound: boolean;
  checkMemberAnyMode: boolean;
  checkMemberBlockOnly: boolean;
} {
  const checkAnyOutbound = gate?.hasModerationListSubscriptions ?? true;
  const checkBlockOutbound =
    gate?.hasBlockModerationListSubscriptions ??
    gate?.hasModerationListSubscriptions ??
    true;
  const checkMemberAnyMode = gate?.isModerationListMember ?? true;
  const checkMemberBlockOnly =
    checkMemberAnyMode && !(gate?.isOfficialAccount ?? false);
  return {
    checkAnyOutbound,
    checkBlockOutbound,
    checkMemberAnyMode,
    checkMemberBlockOnly,
  };
}

function buildModerationListNotExistsClause(
  subscriberExpr: string,
  memberExpr: string,
  columnExpr: string,
  includeMuteMode: boolean,
  notOfficialMember: string,
): string {
  if (includeMuteMode) {
    return `NOT EXISTS (SELECT 1 FROM moderation_list_subscriptions mls JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id WHERE mls.subscriber_id = ${subscriberExpr} AND mlm.member_user_id = ${memberExpr} AND ${columnExpr} != ? AND (mls.action_mode = 'mute' OR (mls.action_mode = 'block' AND ${notOfficialMember})))`;
  }
  return `NOT EXISTS (SELECT 1 FROM moderation_list_subscriptions mls JOIN moderation_list_members mlm ON mlm.list_id = mls.list_id WHERE mls.subscriber_id = ${subscriberExpr} AND mls.action_mode = 'block' AND mlm.member_user_id = ${memberExpr} AND ${columnExpr} != ? AND ${notOfficialMember})`;
}

function buildUserSafetyVisibilityFilter(options: {
  column: string;
  anchorUserId: string;
  anchorRole: 'viewer' | 'actor';
  includeMutes: boolean;
  muteNotificationsOnly?: boolean;
  nowIso?: string;
  moderationListGate?: ModerationListSafetyGate;
}): { clauses: string[]; params: string[] } {
  const {
    column,
    anchorUserId,
    anchorRole,
    includeMutes,
    muteNotificationsOnly = false,
    nowIso = new Date().toISOString(),
    moderationListGate,
  } = options;
  const gate = resolveModerationListGate(moderationListGate);
  const viewerExpr = anchorRole === 'viewer' ? '?' : column;
  const targetExpr = anchorRole === 'viewer' ? column : '?';

  const clauses = [
    `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ${viewerExpr} AND ub.blocked_id = ${targetExpr})`,
    `NOT EXISTS (SELECT 1 FROM user_blocks ub WHERE ub.blocker_id = ${targetExpr} AND ub.blocked_id = ${viewerExpr})`,
  ];
  const params = [anchorUserId, anchorUserId];

  if (includeMutes) {
    const muteNotifClause = muteNotificationsOnly
      ? ' AND um.mute_notifications = 1'
      : '';
    clauses.push(
      `NOT EXISTS (SELECT 1 FROM user_mutes um WHERE um.muter_id = ${viewerExpr} AND um.muted_id = ${targetExpr}${muteNotifClause} AND (um.expires_at IS NULL OR um.expires_at > ?))`,
    );
    params.push(anchorUserId, nowIso);
  }

  const checkViewerModerationList =
    anchorRole === 'viewer'
      ? includeMutes
        ? gate.checkAnyOutbound
        : gate.checkBlockOutbound
      : gate.checkMemberAnyMode;
  const checkTargetBlockModerationList =
    anchorRole === 'viewer'
      ? gate.checkMemberBlockOnly
      : gate.checkBlockOutbound;

  if (checkViewerModerationList || checkTargetBlockModerationList) {
    const notOfficialMember = buildNotOfficialUserSql('mlm.member_user_id');
    if (checkViewerModerationList) {
      clauses.push(
        buildModerationListNotExistsClause(
          viewerExpr,
          targetExpr,
          column,
          includeMutes,
          notOfficialMember,
        ),
      );
      params.push(anchorUserId, anchorUserId);
    }
    if (checkTargetBlockModerationList) {
      clauses.push(
        buildModerationListNotExistsClause(
          targetExpr,
          viewerExpr,
          column,
          false,
          notOfficialMember,
        ),
      );
      params.push(anchorUserId, anchorUserId);
    }
  }

  return { clauses, params };
}

/**
 * Builds index-backed NOT EXISTS clauses to hide content authored by
 * bidirectionally blocked users, actively muted users, or active moderation list members.
 * Always exempts viewerId themselves; block-mode moderation lists never apply to official accounts.
 */
export function buildAuthorVisibilityFilter(
  authorColumn: string,
  viewerId: string,
  nowIso: string = new Date().toISOString(),
  moderationListGate?: ModerationListSafetyGate,
): { clauses: string[]; params: string[] } {
  return buildUserSafetyVisibilityFilter({
    column: authorColumn,
    anchorUserId: viewerId,
    anchorRole: 'viewer',
    includeMutes: true,
    nowIso,
    moderationListGate,
  });
}

/**
 * Builds an index-backed NOT EXISTS clause to exclude posts explicitly hidden
 * by viewerId via user_hidden_posts (hits PRIMARY KEY (user_id, post_id)).
 */
export function buildHiddenPostFilter(
  postIdColumn: string,
  viewerId: string,
): { clauses: string[]; params: string[] } {
  return {
    clauses: [
      `NOT EXISTS (SELECT 1 FROM user_hidden_posts uhp WHERE uhp.user_id = ? AND uhp.post_id = ${postIdColumn})`,
    ],
    params: [viewerId],
  };
}

/**
 * Builds index-backed NOT EXISTS clauses to exclude users in a bidirectional block
 * relationship with viewerId (both personal user_blocks and active 'block'-mode
 * moderation list subscriptions).
 * Always exempts viewerId themselves; block-mode moderation lists never apply to official accounts.
 */
export function buildBidirectionalBlockFilter(
  targetUserColumn: string,
  viewerId: string,
  moderationListGate?: ModerationListSafetyGate,
): { clauses: string[]; params: string[] } {
  return buildUserSafetyVisibilityFilter({
    column: targetUserColumn,
    anchorUserId: viewerId,
    anchorRole: 'viewer',
    includeMutes: false,
    moderationListGate,
  });
}

/**
 * Builds index-backed NOT EXISTS clauses to exclude recipients who must not receive
 * notifications from actorId due to bidirectional block, active mute with
 * mute_notifications = 1, or active moderation list subscriptions (recipient mute/block
 * or actor block).
 * Mirrors buildNotificationSuppressionStatement and buildNotificationVisibilityFilter
 * for fan-out queries where the actor is a bound parameter and the recipient is a column.
 * Always exempts actorId themselves; block-mode moderation lists never apply to official accounts.
 */
export function buildNotificationRecipientSafetyFilter(
  recipientColumn: string,
  actorId: string,
  nowIso: string = new Date().toISOString(),
  moderationListGate?: ModerationListSafetyGate,
): { clauses: string[]; params: string[] } {
  return buildUserSafetyVisibilityFilter({
    column: recipientColumn,
    anchorUserId: actorId,
    anchorRole: 'actor',
    includeMutes: true,
    muteNotificationsOnly: true,
    nowIso,
    moderationListGate,
  });
}

/**
 * Builds index-backed NOT EXISTS clauses to exclude notifications from
 * bidirectionally blocked actors, actors muted with mute_notifications = 1,
 * or actors in active moderation list subscriptions.
 * Always exempts recipientId themselves; block-mode moderation lists never apply to official accounts.
 */
export function buildNotificationVisibilityFilter(
  actorColumn: string,
  recipientId: string,
  nowIso: string = new Date().toISOString(),
  moderationListGate?: ModerationListSafetyGate,
): { clauses: string[]; params: string[] } {
  return buildUserSafetyVisibilityFilter({
    column: actorColumn,
    anchorUserId: recipientId,
    anchorRole: 'viewer',
    includeMutes: true,
    muteNotificationsOnly: true,
    nowIso,
    moderationListGate,
  });
}

/**
 * Builds an index-backed statement checking whether a user has at least one muted thread.
 */
export function buildHasMutedThreadsStatement(
  db: D1Database,
  userId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT 1 AS ok
       FROM user_muted_threads
       WHERE user_id = ?
       LIMIT 1`,
    )
    .bind(userId);
}

/**
 * Builds a statement checking whether the thread containing postId (normalized via COALESCE(thread_root_id, id))
 * is muted by userId. For 'quote' notifications, also checks the quoted post's thread root.
 */
export function buildIsThreadMutedStatement(
  db: D1Database,
  userId: string,
  postId: string,
  options?: { type?: string },
): D1PreparedStatement {
  if (options?.type === 'quote') {
    return db
      .prepare(
        `SELECT 1 AS ok
         FROM posts p
         LEFT JOIN posts qp ON qp.id = p.quoted_post_id
         WHERE p.id = ?
           AND (
             EXISTS (
               SELECT 1
               FROM user_muted_threads umt
               WHERE umt.user_id = ?
                 AND umt.root_post_id = COALESCE(p.thread_root_id, p.id)
             )
             OR (
               qp.id IS NOT NULL
               AND EXISTS (
                 SELECT 1
                 FROM user_muted_threads umt
                 WHERE umt.user_id = ?
                   AND umt.root_post_id = COALESCE(qp.thread_root_id, qp.id)
               )
             )
           )
         LIMIT 1`,
      )
      .bind(postId, userId, userId);
  }

  return db
    .prepare(
      `SELECT 1 AS ok
       FROM posts p
       WHERE p.id = ?
         AND EXISTS (
           SELECT 1
           FROM user_muted_threads umt
           WHERE umt.user_id = ?
             AND umt.root_post_id = COALESCE(p.thread_root_id, p.id)
         )
       LIMIT 1`,
    )
    .bind(postId, userId);
}

/**
 * Builds a constant-parameter SQL clause excluding notifications belonging to
 * threads muted by recipientId. Leaves post-less notifications (e.g. follow) untouched.
 * Expects postAlias to be LEFT JOINed on notifications.post_id.
 */
export function buildNotificationThreadMuteFilter(
  notifAlias: string,
  postAlias: string,
  recipientId: string,
): { clauses: string[]; params: string[] } {
  return {
    clauses: [
      `(${notifAlias}.post_id IS NULL OR NOT EXISTS (
        SELECT 1
        FROM user_muted_threads umt
        WHERE umt.user_id = ?
          AND umt.root_post_id = COALESCE(${postAlias}.thread_root_id, ${postAlias}.id, ${notifAlias}.post_id)
      ))`,
      `(${notifAlias}.post_id IS NULL OR ${notifAlias}.type != 'quote' OR ${postAlias}.quoted_post_id IS NULL OR NOT EXISTS (
        SELECT 1
        FROM user_muted_threads umt_q
        WHERE umt_q.user_id = ?
          AND umt_q.root_post_id = (
            SELECT COALESCE(qp.thread_root_id, qp.id)
            FROM posts qp
            WHERE qp.id = ${postAlias}.quoted_post_id
            LIMIT 1
          )
      ))`,
    ],
    params: [recipientId, recipientId],
  };
}

/**
 * Deletes a comment (or comment reply) and updates post comment counters.
 * Leaves content_reports intact so moderation audit snapshots remain preserved.
 */
export async function deleteCommentOrReplyCascade(
  env: Pick<Bindings, 'DB'>,
  targetId: string,
): Promise<boolean> {
  const commentRow = await env.DB.prepare(
    'SELECT id, post_id FROM comments WHERE id = ? LIMIT 1',
  )
    .bind(targetId)
    .first<{ id: string; post_id: string }>();

  if (commentRow) {
    const repliesCountRow = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM comment_replies WHERE comment_id = ?',
    )
      .bind(targetId)
      .first<{ cnt: number }>();
    const totalRemoved = 1 + Number(repliesCountRow?.cnt ?? 0);

    await env.DB.batch([
      env.DB.prepare('DELETE FROM notifications WHERE comment_id = ?').bind(
        targetId,
      ),
      env.DB.prepare(
        "DELETE FROM comment_mentions WHERE target_type = 'comment' AND target_id = ?",
      ).bind(targetId),
      env.DB.prepare(
        `DELETE FROM comment_mentions
         WHERE target_type = 'reply'
           AND target_id IN (SELECT id FROM comment_replies WHERE comment_id = ?)`,
      ).bind(targetId),
      env.DB.prepare(
        'DELETE FROM comment_ticket_events WHERE comment_id = ?',
      ).bind(targetId),
      env.DB.prepare('DELETE FROM comment_replies WHERE comment_id = ?').bind(
        targetId,
      ),
      env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(targetId),
      env.DB.prepare(
        'UPDATE posts SET comments_count = MAX(0, comments_count - ?) WHERE id = ?',
      ).bind(totalRemoved, commentRow.post_id),
    ]);
    return true;
  }

  const replyRow = await env.DB.prepare(
    'SELECT id, post_id FROM comment_replies WHERE id = ? LIMIT 1',
  )
    .bind(targetId)
    .first<{ id: string; post_id: string }>();

  if (replyRow) {
    await env.DB.batch([
      env.DB.prepare(
        "DELETE FROM comment_mentions WHERE target_type = 'reply' AND target_id = ?",
      ).bind(targetId),
      env.DB.prepare('DELETE FROM comment_replies WHERE id = ?').bind(targetId),
      env.DB.prepare(
        'UPDATE posts SET comments_count = MAX(0, comments_count - 1) WHERE id = ?',
      ).bind(replyRow.post_id),
    ]);
    return true;
  }

  return false;
}
