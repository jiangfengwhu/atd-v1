import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { buildHasBlockBetweenStatement } from './safety';

export type ReplyPolicy = 'everyone' | 'following' | 'mentioned' | 'none';

export const REPLY_POLICIES: readonly ReplyPolicy[] = [
  'everyone',
  'following',
  'mentioned',
  'none',
] as const;

const REPLY_POLICY_SET = new Set<string>(REPLY_POLICIES);

export const MAX_REPLY_LIST_RULES = 5;

export type ReplyRule =
  | { type: 'followers' }
  | { type: 'following' }
  | { type: 'mentioned' }
  | { type: 'list'; listId: string };

export type HydratedReplyRule =
  | { type: 'followers' }
  | { type: 'following' }
  | { type: 'mentioned' }
  | {
      type: 'list';
      listId: string;
      listName?: string;
      listPrivate?: boolean;
    };

export interface ReplyRuleListRecord {
  id: string;
  owner_id: string;
  name: string;
  visibility?: string | null;
}

export function isValidReplyPolicy(value: unknown): value is ReplyPolicy {
  return typeof value === 'string' && REPLY_POLICY_SET.has(value);
}

export function normalizeReplyPolicy(value: unknown): ReplyPolicy {
  return isValidReplyPolicy(value) ? value : 'everyone';
}

export type ValidateReplyRulesResult =
  { ok: true; rules: ReplyRule[] | null } | { ok: false; error: string };

/**
 * Validates and normalizes composable reply rules input.
 * - `null` represents "everyone" (no reply restrictions).
 * - `[]` represents "none" (comments closed).
 * - Non-empty array represents union (OR) of allow rules (`followers`, `following`, `mentioned`, `list`).
 * - At most MAX_REPLY_LIST_RULES (5) unique `list` rules are allowed.
 */
export function validateReplyRulesInput(
  value: unknown,
): ValidateReplyRulesResult {
  if (value === null) {
    return { ok: true, rules: null };
  }
  if (!Array.isArray(value)) {
    return { ok: false, error: '评论规则参数格式无效' };
  }
  if (value.length > 20) {
    return { ok: false, error: '评论规则数量超出限制' };
  }

  const normalized: ReplyRule[] = [];
  const seenSimple = new Set<string>();
  const seenListIds = new Set<string>();

  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, error: '评论规则项格式无效' };
    }
    const item = raw as Record<string, unknown>;
    const type = item.type;
    if (type === 'followers' || type === 'following' || type === 'mentioned') {
      if (!seenSimple.has(type)) {
        seenSimple.add(type);
        normalized.push({ type });
      }
      continue;
    }
    if (type === 'list') {
      const listId = typeof item.listId === 'string' ? item.listId.trim() : '';
      if (!listId || listId.length > 128) {
        return { ok: false, error: '列表规则缺少有效的 listId' };
      }
      if (!seenListIds.has(listId)) {
        if (seenListIds.size >= MAX_REPLY_LIST_RULES) {
          return {
            ok: false,
            error: `最多只能绑定 ${MAX_REPLY_LIST_RULES} 个用户列表`,
          };
        }
        seenListIds.add(listId);
        normalized.push({ type: 'list', listId });
      }
      continue;
    }
    return { ok: false, error: '评论规则类型不受支持' };
  }

  return { ok: true, rules: normalized };
}

export function parseReplyRulesJson(
  rawJson: string | null | undefined,
): ReplyRule[] | null {
  if (rawJson === null || rawJson === undefined || rawJson === '') {
    return null;
  }
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    const validated = validateReplyRulesInput(parsed);
    return validated.ok ? validated.rules : null;
  } catch {
    return null;
  }
}

export function serializeReplyRulesJson(
  rules: ReplyRule[] | null | undefined,
): string | null {
  if (rules === null || rules === undefined) {
    return null;
  }
  return JSON.stringify(rules);
}

export function legacyPolicyToReplyRules(
  replyPolicy: ReplyPolicy,
): ReplyRule[] | null {
  if (replyPolicy === 'everyone') return null;
  if (replyPolicy === 'none') return [];
  if (replyPolicy === 'following') return [{ type: 'following' }];
  if (replyPolicy === 'mentioned') return [{ type: 'mentioned' }];
  return null;
}

/**
 * Resolves effective composable reply rules from `reply_rules_json` with fallback to legacy `reply_policy`.
 * Returns `null` when everyone can reply, `[]` when comments are closed, or a non-empty allow-rule array.
 */
export function resolveEffectiveReplyRules(
  replyPolicy: unknown,
  replyRulesJson?: string | null,
): ReplyRule[] | null {
  if (
    replyRulesJson !== undefined &&
    replyRulesJson !== null &&
    replyRulesJson !== ''
  ) {
    try {
      const parsed = JSON.parse(replyRulesJson) as unknown;
      const validated = validateReplyRulesInput(parsed);
      if (validated.ok) {
        return validated.rules;
      }
    } catch {
      // fall back to legacy reply_policy on malformed JSON
    }
  }
  return legacyPolicyToReplyRules(normalizeReplyPolicy(replyPolicy));
}

/**
 * Derives a legacy `posts.reply_policy` value (satisfying the DB CHECK constraint)
 * from composable reply rules.
 */
export function deriveLegacyReplyPolicy(
  rules: ReplyRule[] | null | undefined,
): ReplyPolicy {
  if (rules === null || rules === undefined) {
    return 'everyone';
  }
  if (rules.length === 0) {
    return 'none';
  }
  if (rules.length === 1) {
    if (rules[0].type === 'following') return 'following';
    if (rules[0].type === 'mentioned') return 'mentioned';
  }
  // Custom combinations (followers, lists, or multiple rules) map to 'following'
  // in the legacy column so legacy non-everyone checks remain true while the
  // authoritative rules live in reply_rules_json.
  return 'following';
}

export function extractReplyRuleListIds(
  rules: readonly ReplyRule[] | null | undefined,
): string[] {
  if (!rules || rules.length === 0) return [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const rule of rules) {
    if (rule.type === 'list' && !seen.has(rule.listId)) {
      seen.add(rule.listId);
      ids.push(rule.listId);
    }
  }
  return ids;
}

export interface RemoveListFromReplyRulesResult {
  changed: boolean;
  rules: ReplyRule[] | null;
  replyRulesJson: string | null;
  replyPolicy: ReplyPolicy;
}

/**
 * Removes all `list` rules referencing `targetListId` from a composable rule set.
 * Security guardrail: when removing `targetListId` leaves zero remaining rules,
 * returns `[]` (serialized `'[]'`, derived legacy policy `'none'`) instead of
 * `null` (`'everyone'`), so restricted posts never accidentally widen to public replies.
 */
export function removeListFromReplyRules(
  rules: readonly ReplyRule[] | null | undefined,
  targetListId: string,
): RemoveListFromReplyRulesResult {
  const normalizedTarget = targetListId.trim();
  if (!rules || rules.length === 0 || !normalizedTarget) {
    const safeRules = rules ? [...rules] : null;
    return {
      changed: false,
      rules: safeRules,
      replyRulesJson: serializeReplyRulesJson(safeRules),
      replyPolicy: deriveLegacyReplyPolicy(safeRules),
    };
  }

  const nextRules: ReplyRule[] = [];
  let changed = false;
  for (const rule of rules) {
    if (rule.type === 'list' && rule.listId === normalizedTarget) {
      changed = true;
      continue;
    }
    nextRules.push(rule);
  }

  return {
    changed,
    rules: nextRules,
    replyRulesJson: serializeReplyRulesJson(nextRules),
    replyPolicy: deriveLegacyReplyPolicy(nextRules),
  };
}

/**
 * Parses `rawJson`, removes any `list` rule referencing `targetListId`, and
 * returns the updated serialized JSON and derived legacy `reply_policy`.
 */
export function removeListFromReplyRulesJson(
  rawJson: string | null | undefined,
  targetListId: string,
): RemoveListFromReplyRulesResult {
  const parsed = parseReplyRulesJson(rawJson);
  return removeListFromReplyRules(parsed, targetListId);
}

export type ValidateReplyRuleListOwnershipResult =
  | { ok: true; listsById: Map<string, ReplyRuleListRecord> }
  | { ok: false; status: 400; error: string };

/**
 * Validates that every `list` rule in `rules` references an existing `user_lists`
 * row owned by `authorId`, and that total list rules do not exceed MAX_REPLY_LIST_RULES.
 */
export async function validateReplyRuleListOwnership(
  db: D1Database,
  authorId: string,
  rules: readonly ReplyRule[] | null | undefined,
): Promise<ValidateReplyRuleListOwnershipResult> {
  const listIds = extractReplyRuleListIds(rules);
  if (listIds.length === 0) {
    return { ok: true, listsById: new Map() };
  }
  if (listIds.length > MAX_REPLY_LIST_RULES) {
    return {
      ok: false,
      status: 400,
      error: `最多只能绑定 ${MAX_REPLY_LIST_RULES} 个用户列表`,
    };
  }

  const placeholders = listIds.map(() => '?').join(', ');
  const rows = await db
    .prepare(
      `SELECT id, owner_id, name, visibility
       FROM user_lists
       WHERE owner_id = ? AND id IN (${placeholders})`,
    )
    .bind(authorId, ...listIds)
    .all<ReplyRuleListRecord>();

  const listsById = new Map<string, ReplyRuleListRecord>();
  for (const row of rows.results ?? []) {
    listsById.set(row.id, row);
  }

  if (listsById.size !== listIds.length) {
    return {
      ok: false,
      status: 400,
      error: '所选用户列表不存在或不属于当前账号',
    };
  }

  return { ok: true, listsById };
}

/**
 * Builds chunked D1 prepared statements to fetch `user_lists` metadata for a set
 * of list IDs so callers (e.g. `fetchPostEnrichments`) can merge them into an
 * existing `db.batch` round-trip.
 */
export function buildReplyRuleListsStatements(
  db: D1Database,
  listIds: readonly string[],
): D1PreparedStatement[] {
  const uniqueIds = Array.from(new Set(listIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return [];
  }

  const chunkSize = 50;
  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    const chunk = uniqueIds.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => '?').join(', ');
    statements.push(
      db
        .prepare(
          `SELECT id, owner_id, name, visibility
           FROM user_lists
           WHERE id IN (${placeholders})`,
        )
        .bind(...chunk),
    );
  }
  return statements;
}

/**
 * Batch-fetches `user_lists` metadata for a set of list IDs (used when hydrating posts).
 */
export async function fetchReplyRuleListsMap(
  db: D1Database,
  listIds: readonly string[],
): Promise<Map<string, ReplyRuleListRecord>> {
  const statements = buildReplyRuleListsStatements(db, listIds);
  const map = new Map<string, ReplyRuleListRecord>();
  if (statements.length === 0) {
    return map;
  }

  const results = await db.batch<ReplyRuleListRecord>(statements);
  for (const res of results) {
    for (const row of res?.results ?? []) {
      map.set(row.id, row);
    }
  }
  return map;
}

/**
 * Hydrates reply rules for API responses while protecting private list names from non-authors.
 * Deleted lists (missing from `listsById` when `listsById` is provided) are omitted so
 * posts whose referenced lists were all deleted gracefully degrade to `[]` (comments closed).
 */
export function hydrateReplyRulesForViewer(
  rules: readonly ReplyRule[] | null | undefined,
  options: {
    postAuthorId: string;
    viewerId?: string | null;
    listsById?: ReadonlyMap<string, ReplyRuleListRecord> | null;
  },
): HydratedReplyRule[] | null {
  if (rules === null || rules === undefined) {
    return null;
  }
  const isAuthor = Boolean(
    options.viewerId && options.viewerId === options.postAuthorId,
  );
  const hydrated: HydratedReplyRule[] = [];

  for (const rule of rules) {
    if (rule.type !== 'list') {
      hydrated.push({ type: rule.type });
      continue;
    }

    if (options.listsById) {
      const list = options.listsById.get(rule.listId);
      if (!list || list.owner_id !== options.postAuthorId) {
        // List was deleted or no longer owned by the author: drop expired list rule cleanly.
        continue;
      }
      const isPrivate = (list.visibility ?? 'private') !== 'public';
      if (isAuthor || !isPrivate) {
        hydrated.push({
          type: 'list',
          listId: rule.listId,
          listName: list.name,
          ...(isPrivate ? { listPrivate: true } : {}),
        });
      } else {
        // Non-author viewing a private/unlisted list rule: never expose list name.
        hydrated.push({
          type: 'list',
          listId: rule.listId,
          listPrivate: true,
        });
      }
    } else {
      hydrated.push({
        type: 'list',
        listId: rule.listId,
        ...(isAuthor ? {} : { listPrivate: true }),
      });
    }
  }

  return hydrated;
}

export type ReplyPermissionCode =
  | 'allowed'
  | 'blocked'
  | 'policy_none'
  | 'policy_following'
  | 'policy_followers'
  | 'policy_mentioned'
  | 'policy_list'
  | 'policy_restricted';

export interface ReplyPermissionResult {
  canReply: boolean;
  replyPolicy: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
  code: ReplyPermissionCode;
  reason: string | null;
}

export const REPLY_BLOCKED_REASON = '由于隐私或安全限制，暂时无法评论该动态';
export const REPLY_POLICY_NONE_REASON = '作者已关闭评论';
export const REPLY_POLICY_FOLLOWING_REASON = '作者仅允许所关注的用户评论';
export const REPLY_POLICY_FOLLOWERS_REASON = '作者仅允许关注自己的粉丝评论';
export const REPLY_POLICY_MENTIONED_REASON = '作者仅允许被提及的用户评论';
export const REPLY_POLICY_LIST_REASON = '作者仅允许指定列表成员评论';

export function formatReplyRulesDisabledReason(rules: readonly ReplyRule[]): {
  code: ReplyPermissionCode;
  reason: string;
} {
  if (rules.length === 0) {
    return { code: 'policy_none', reason: REPLY_POLICY_NONE_REASON };
  }

  const hasFollowers = rules.some((r) => r.type === 'followers');
  const hasFollowing = rules.some((r) => r.type === 'following');
  const hasMentioned = rules.some((r) => r.type === 'mentioned');
  const hasList = rules.some((r) => r.type === 'list');

  const activeKinds = [
    hasFollowers,
    hasFollowing,
    hasMentioned,
    hasList,
  ].filter(Boolean).length;

  if (activeKinds === 1) {
    if (hasFollowing) {
      return {
        code: 'policy_following',
        reason: REPLY_POLICY_FOLLOWING_REASON,
      };
    }
    if (hasFollowers) {
      return {
        code: 'policy_followers',
        reason: REPLY_POLICY_FOLLOWERS_REASON,
      };
    }
    if (hasMentioned) {
      return {
        code: 'policy_mentioned',
        reason: REPLY_POLICY_MENTIONED_REASON,
      };
    }
    return { code: 'policy_list', reason: REPLY_POLICY_LIST_REASON };
  }

  const parts: string[] = [];
  if (hasFollowers) parts.push('关注自己的粉丝');
  if (hasFollowing) parts.push('所关注的用户');
  if (hasMentioned) parts.push('被提及的用户');
  if (hasList) parts.push('指定列表成员');

  return {
    code: 'policy_restricted',
    reason: `作者仅允许${parts.join('、')}评论`,
  };
}

export function evaluateReplyPermission(params: {
  replyPolicy: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
  isAuthor: boolean;
  isOfficialExempt: boolean;
  isBlocked: boolean;
  authorFollowsViewer: boolean;
  viewerFollowsAuthor?: boolean;
  viewerIsMentioned: boolean;
  viewerInAllowedList?: boolean;
}): ReplyPermissionResult {
  const {
    replyPolicy,
    isAuthor,
    isOfficialExempt,
    isBlocked,
    authorFollowsViewer,
    viewerFollowsAuthor = false,
    viewerIsMentioned,
    viewerInAllowedList = false,
  } = params;

  const effectiveRules =
    params.replyRules !== undefined
      ? params.replyRules
      : legacyPolicyToReplyRules(replyPolicy);

  if (isAuthor || isOfficialExempt) {
    return {
      canReply: true,
      replyPolicy,
      replyRules: effectiveRules,
      code: 'allowed',
      reason: null,
    };
  }

  // Bidirectional block check takes precedence over all reply allow rules to avoid leaking relationship details.
  if (isBlocked) {
    return {
      canReply: false,
      replyPolicy,
      replyRules: effectiveRules,
      code: 'blocked',
      reason: REPLY_BLOCKED_REASON,
    };
  }

  if (effectiveRules === null) {
    return {
      canReply: true,
      replyPolicy,
      replyRules: null,
      code: 'allowed',
      reason: null,
    };
  }

  if (effectiveRules.length === 0) {
    return {
      canReply: false,
      replyPolicy,
      replyRules: effectiveRules,
      code: 'policy_none',
      reason: REPLY_POLICY_NONE_REASON,
    };
  }

  const hasFollowers = effectiveRules.some((r) => r.type === 'followers');
  const hasFollowing = effectiveRules.some((r) => r.type === 'following');
  const hasMentioned = effectiveRules.some((r) => r.type === 'mentioned');
  const hasList = effectiveRules.some((r) => r.type === 'list');

  const allowedByAnyRule =
    (hasFollowing && authorFollowsViewer) ||
    (hasFollowers && viewerFollowsAuthor) ||
    (hasMentioned && viewerIsMentioned) ||
    (hasList && viewerInAllowedList);

  if (allowedByAnyRule) {
    return {
      canReply: true,
      replyPolicy,
      replyRules: effectiveRules,
      code: 'allowed',
      reason: null,
    };
  }

  const denied = formatReplyRulesDisabledReason(effectiveRules);
  return {
    canReply: false,
    replyPolicy,
    replyRules: effectiveRules,
    code: denied.code,
    reason: denied.reason,
  };
}

export interface ReplyPermissionCheckParams {
  postId: string;
  postAuthorId: string;
  replyPolicy: ReplyPolicy;
  replyRules?: ReplyRule[] | null;
  replyRulesJson?: string | null;
  viewerId: string | null;
  isOfficialExempt?: boolean;
  /**
   * Optional precomputed mention state for viewerId (e.g. reused from post detail's
   * mentionsMap). When provided for rules containing 'mentioned', skips the duplicate
   * post_mentions lookup while still running the bidirectional user_blocks check.
   */
  knownViewerIsMentioned?: boolean;
  /**
   * Optional precomputed follower state (viewer follows post author).
   */
  knownViewerFollowsAuthor?: boolean;
}

export interface ReplyPermissionStatementsPlan {
  statements: D1PreparedStatement[];
  immediateResult: ReplyPermissionResult | null;
  replyPolicy: ReplyPolicy;
  replyRules: ReplyRule[] | null;
  needFollow: boolean;
  needFollowers: boolean;
  needMention: boolean;
  needList: boolean;
  knownViewerIsMentioned: boolean;
  knownViewerFollowsAuthor: boolean;
}

/**
 * Builds the minimal set of D1 prepared statements needed to evaluate reply
 * permission so callers can merge them into an existing db.batch round-trip.
 */
export function buildReplyPermissionStatements(
  db: D1Database,
  params: ReplyPermissionCheckParams,
): ReplyPermissionStatementsPlan {
  const { postId, postAuthorId, replyPolicy, viewerId } = params;
  const isOfficialExempt = Boolean(params.isOfficialExempt);
  const effectiveRules =
    params.replyRules !== undefined
      ? params.replyRules
      : resolveEffectiveReplyRules(replyPolicy, params.replyRulesJson);

  if (isOfficialExempt) {
    return {
      statements: [],
      immediateResult: evaluateReplyPermission({
        replyPolicy,
        replyRules: effectiveRules,
        isAuthor: false,
        isOfficialExempt: true,
        isBlocked: false,
        authorFollowsViewer: false,
        viewerFollowsAuthor: false,
        viewerIsMentioned: false,
        viewerInAllowedList: false,
      }),
      replyPolicy,
      replyRules: effectiveRules,
      needFollow: false,
      needFollowers: false,
      needMention: false,
      needList: false,
      knownViewerIsMentioned: false,
      knownViewerFollowsAuthor: false,
    };
  }

  if (!viewerId) {
    return {
      statements: [],
      immediateResult: evaluateReplyPermission({
        replyPolicy,
        replyRules: effectiveRules,
        isAuthor: false,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: false,
        viewerFollowsAuthor: false,
        viewerIsMentioned: false,
        viewerInAllowedList: false,
      }),
      replyPolicy,
      replyRules: effectiveRules,
      needFollow: false,
      needFollowers: false,
      needMention: false,
      needList: false,
      knownViewerIsMentioned: false,
      knownViewerFollowsAuthor: false,
    };
  }

  if (viewerId === postAuthorId) {
    return {
      statements: [],
      immediateResult: evaluateReplyPermission({
        replyPolicy,
        replyRules: effectiveRules,
        isAuthor: true,
        isOfficialExempt: false,
        isBlocked: false,
        authorFollowsViewer: false,
        viewerFollowsAuthor: false,
        viewerIsMentioned: false,
        viewerInAllowedList: false,
      }),
      replyPolicy,
      replyRules: effectiveRules,
      needFollow: false,
      needFollowers: false,
      needMention: false,
      needList: false,
      knownViewerIsMentioned: false,
      knownViewerFollowsAuthor: false,
    };
  }

  const statements: D1PreparedStatement[] = [
    buildHasBlockBetweenStatement(db, viewerId, postAuthorId),
  ];

  const rulesList = effectiveRules ?? [];
  const needFollow = rulesList.some((r) => r.type === 'following');
  const hasKnownFollowers = params.knownViewerFollowsAuthor !== undefined;
  const needFollowers =
    rulesList.some((r) => r.type === 'followers') && !hasKnownFollowers;
  const hasKnownMention = params.knownViewerIsMentioned !== undefined;
  const needMention =
    rulesList.some((r) => r.type === 'mentioned') && !hasKnownMention;
  const listIds = extractReplyRuleListIds(rulesList);
  const needList = listIds.length > 0;

  if (needFollow) {
    statements.push(
      db
        .prepare(
          'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
        )
        .bind(postAuthorId, viewerId),
    );
  }

  if (needFollowers) {
    statements.push(
      db
        .prepare(
          'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
        )
        .bind(viewerId, postAuthorId),
    );
  }

  if (needMention) {
    statements.push(
      db
        .prepare(
          'SELECT 1 AS ok FROM post_mentions WHERE post_id = ? AND mentioned_user_id = ? LIMIT 1',
        )
        .bind(postId, viewerId),
    );
  }

  if (needList) {
    const placeholders = listIds.map(() => '?').join(', ');
    statements.push(
      db
        .prepare(
          `SELECT 1 AS ok
           FROM user_list_members ulm
           JOIN user_lists ul ON ul.id = ulm.list_id
           WHERE ulm.list_id IN (${placeholders})
             AND ul.owner_id = ?
             AND ulm.member_user_id = ?
           LIMIT 1`,
        )
        .bind(...listIds, postAuthorId, viewerId),
    );
  }

  return {
    statements,
    immediateResult: null,
    replyPolicy,
    replyRules: effectiveRules,
    needFollow,
    needFollowers,
    needMention,
    needList,
    knownViewerIsMentioned: Boolean(params.knownViewerIsMentioned),
    knownViewerFollowsAuthor: Boolean(params.knownViewerFollowsAuthor),
  };
}

/**
 * Resolves the D1 batch results corresponding to a ReplyPermissionStatementsPlan
 * into a ReplyPermissionResult via evaluateReplyPermission.
 */
export function resolveReplyPermissionResults(
  plan: ReplyPermissionStatementsPlan,
  results: D1Result[],
): ReplyPermissionResult {
  if (plan.immediateResult) {
    return plan.immediateResult;
  }

  let cursor = 0;
  const blockRow = results[cursor++]?.results?.[0] as
    | { ok: number }
    | undefined;
  const followRow = plan.needFollow
    ? (results[cursor++]?.results?.[0] as { ok: number } | undefined)
    : undefined;
  const followerRow = plan.needFollowers
    ? (results[cursor++]?.results?.[0] as { ok: number } | undefined)
    : undefined;
  const mentionRow = plan.needMention
    ? (results[cursor++]?.results?.[0] as { ok: number } | undefined)
    : undefined;
  const listRow = plan.needList
    ? (results[cursor++]?.results?.[0] as { ok: number } | undefined)
    : undefined;

  return evaluateReplyPermission({
    replyPolicy: plan.replyPolicy,
    replyRules: plan.replyRules,
    isAuthor: false,
    isOfficialExempt: false,
    isBlocked: Boolean(blockRow?.ok),
    authorFollowsViewer: Boolean(followRow?.ok),
    viewerFollowsAuthor: plan.needFollowers
      ? Boolean(followerRow?.ok)
      : plan.knownViewerFollowsAuthor,
    viewerIsMentioned: plan.needMention
      ? Boolean(mentionRow?.ok)
      : plan.knownViewerIsMentioned,
    viewerInAllowedList: Boolean(listRow?.ok),
  });
}
