import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import { hasBlockBetween } from './safety';

export type QuotePolicy = 'everyone' | 'followers' | 'nobody';

export const QUOTE_POLICIES: readonly QuotePolicy[] = [
  'everyone',
  'followers',
  'nobody',
] as const;

const QUOTE_POLICY_SET = new Set<string>(QUOTE_POLICIES);
const QUERY_CHUNK_SIZE = 50;

export function isValidQuotePolicy(value: unknown): value is QuotePolicy {
  return typeof value === 'string' && QUOTE_POLICY_SET.has(value);
}

export function normalizeQuotePolicy(value: unknown): QuotePolicy {
  return isValidQuotePolicy(value) ? value : 'everyone';
}

export type QuotePermissionCode =
  'allowed' | 'blocked' | 'policy_nobody' | 'policy_followers';

export interface QuotePermissionResult {
  canQuote: boolean;
  quotePolicy: QuotePolicy;
  code: QuotePermissionCode;
  reason: string | null;
}

export const QUOTE_BLOCKED_REASON = '由于隐私或安全限制，暂时无法引用该动态';
export const QUOTE_POLICY_NOBODY_REASON = '作者已禁止他人引用该动态';
export const QUOTE_POLICY_FOLLOWERS_REASON = '作者仅允许关注者引用该动态';

export function evaluateQuotePermission(params: {
  quotePolicy: QuotePolicy;
  isAuthor: boolean;
  isBlocked: boolean;
  viewerFollowsAuthor: boolean;
}): QuotePermissionResult {
  const { quotePolicy, isAuthor, isBlocked, viewerFollowsAuthor } = params;

  // Author can always quote their own posts regardless of quote_policy.
  if (isAuthor) {
    return {
      canQuote: true,
      quotePolicy,
      code: 'allowed',
      reason: null,
    };
  }

  // Bidirectional block check takes precedence over quote_policy to avoid leaking relationship details.
  if (isBlocked) {
    return {
      canQuote: false,
      quotePolicy,
      code: 'blocked',
      reason: QUOTE_BLOCKED_REASON,
    };
  }

  if (quotePolicy === 'nobody') {
    return {
      canQuote: false,
      quotePolicy,
      code: 'policy_nobody',
      reason: QUOTE_POLICY_NOBODY_REASON,
    };
  }

  if (quotePolicy === 'followers' && !viewerFollowsAuthor) {
    return {
      canQuote: false,
      quotePolicy,
      code: 'policy_followers',
      reason: QUOTE_POLICY_FOLLOWERS_REASON,
    };
  }

  return {
    canQuote: true,
    quotePolicy,
    code: 'allowed',
    reason: null,
  };
}

export interface QuotePermissionCheckParams {
  postAuthorId: string;
  quotePolicy: QuotePolicy;
  viewerId: string | null;
  /**
   * When true, omits the bidirectional user_blocks statement from the plan
   * because the caller already queries it in the same batch and will supply
   * the resolved flag to resolveQuotePermissionResults via options.isBlocked.
   */
  skipBlockQuery?: boolean;
  /**
   * When true, omits the user_follows statement from the plan because the
   * caller already queries it in the same batch and will supply the resolved
   * flag to resolveQuotePermissionResults via options.viewerFollowsAuthor.
   */
  skipFollowQuery?: boolean;
}

/**
 * Checks whether viewerId is permitted to quote a post by postAuthorId.
 * Reuses hasBlockBetween so bidirectional blocks always take precedence over quote_policy.
 */
export async function checkQuotePermission(
  db: D1Database,
  params: QuotePermissionCheckParams,
): Promise<QuotePermissionResult> {
  const { postAuthorId, quotePolicy, viewerId } = params;

  if (!viewerId) {
    return evaluateQuotePermission({
      quotePolicy,
      isAuthor: false,
      isBlocked: false,
      viewerFollowsAuthor: false,
    });
  }

  if (viewerId === postAuthorId) {
    return evaluateQuotePermission({
      quotePolicy,
      isAuthor: true,
      isBlocked: false,
      viewerFollowsAuthor: false,
    });
  }

  const isBlocked = await hasBlockBetween(db, viewerId, postAuthorId);
  if (isBlocked) {
    return evaluateQuotePermission({
      quotePolicy,
      isAuthor: false,
      isBlocked: true,
      viewerFollowsAuthor: false,
    });
  }

  let viewerFollowsAuthor = false;
  if (quotePolicy === 'followers') {
    const followRow = await db
      .prepare(
        'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
      )
      .bind(viewerId, postAuthorId)
      .first<{ ok: number }>();
    viewerFollowsAuthor = Boolean(followRow?.ok);
  }

  return evaluateQuotePermission({
    quotePolicy,
    isAuthor: false,
    isBlocked: false,
    viewerFollowsAuthor,
  });
}

export interface QuotePermissionStatementsPlan {
  statements: D1PreparedStatement[];
  immediateResult: QuotePermissionResult | null;
  quotePolicy: QuotePolicy;
  needBlock: boolean;
  needFollow: boolean;
}

/**
 * Builds the minimal set of D1 prepared statements needed to evaluate quote
 * permission so callers (e.g. GET /api/posts/:id) can merge them into an existing db.batch.
 */
export function buildQuotePermissionStatements(
  db: D1Database,
  params: QuotePermissionCheckParams,
): QuotePermissionStatementsPlan {
  const { postAuthorId, quotePolicy, viewerId } = params;

  if (!viewerId) {
    return {
      statements: [],
      immediateResult: evaluateQuotePermission({
        quotePolicy,
        isAuthor: false,
        isBlocked: false,
        viewerFollowsAuthor: false,
      }),
      quotePolicy,
      needBlock: false,
      needFollow: false,
    };
  }

  if (viewerId === postAuthorId) {
    return {
      statements: [],
      immediateResult: evaluateQuotePermission({
        quotePolicy,
        isAuthor: true,
        isBlocked: false,
        viewerFollowsAuthor: false,
      }),
      quotePolicy,
      needBlock: false,
      needFollow: false,
    };
  }

  const statements: D1PreparedStatement[] = [];
  const needBlock = !params.skipBlockQuery;
  if (needBlock) {
    statements.push(
      db
        .prepare(
          `SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
           UNION ALL
           SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
           LIMIT 1`,
        )
        .bind(viewerId, postAuthorId, postAuthorId, viewerId),
    );
  }

  const needFollow = quotePolicy === 'followers' && !params.skipFollowQuery;
  if (needFollow) {
    statements.push(
      db
        .prepare(
          'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
        )
        .bind(viewerId, postAuthorId),
    );
  }

  return {
    statements,
    immediateResult: null,
    quotePolicy,
    needBlock,
    needFollow,
  };
}

export function resolveQuotePermissionResults(
  plan: QuotePermissionStatementsPlan,
  results: D1Result[],
  options?: { isBlocked?: boolean; viewerFollowsAuthor?: boolean },
): QuotePermissionResult {
  if (plan.immediateResult) {
    return plan.immediateResult;
  }

  let cursor = 0;
  const isBlocked = plan.needBlock
    ? Boolean(
        (results[cursor++]?.results?.[0] as { ok: number } | undefined)?.ok,
      )
    : Boolean(options?.isBlocked);
  const viewerFollowsAuthor = plan.needFollow
    ? Boolean(
        (results[cursor++]?.results?.[0] as { ok: number } | undefined)?.ok,
      )
    : Boolean(options?.viewerFollowsAuthor);

  return evaluateQuotePermission({
    quotePolicy: plan.quotePolicy,
    isAuthor: false,
    isBlocked,
    viewerFollowsAuthor,
  });
}

export interface DetachedQuoteRow {
  quoted_post_id: string;
  quoting_post_id: string;
}

export function makeDetachedQuoteKey(
  quotedPostId: string,
  quotingPostId: string,
): string {
  return `${quotedPostId}:${quotingPostId}`;
}

export function buildDetachedQuotesStatementsForQuotingPostIds(
  db: D1Database,
  quotingPostIds: string[],
): D1PreparedStatement[] {
  const uniqueIds = Array.from(
    new Set(quotingPostIds.filter((id) => typeof id === 'string' && id.trim())),
  );
  if (uniqueIds.length === 0) return [];

  const statements: D1PreparedStatement[] = [];
  for (let i = 0; i < uniqueIds.length; i += QUERY_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + QUERY_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');
    statements.push(
      db
        .prepare(
          `SELECT quoted_post_id, quoting_post_id
           FROM detached_quotes
           WHERE quoting_post_id IN (${placeholders})`,
        )
        .bind(...chunk),
    );
  }
  return statements;
}

export function buildBatchQuotePermissionStatements(
  db: D1Database,
  posts: Array<{ id: string; author_id: string; quote_policy?: string | null }>,
  viewerId: string | null | undefined,
): {
  blockByViewerStmts: D1PreparedStatement[];
  blockOfViewerStmts: D1PreparedStatement[];
  followStmts: D1PreparedStatement[];
} {
  if (!viewerId || posts.length === 0) {
    return {
      blockByViewerStmts: [],
      blockOfViewerStmts: [],
      followStmts: [],
    };
  }

  const followerPolicyAuthorIds = Array.from(
    new Set(
      posts
        .filter(
          (p) =>
            p.author_id &&
            p.author_id !== viewerId &&
            normalizeQuotePolicy(p.quote_policy) === 'followers',
        )
        .map((p) => p.author_id),
    ),
  );

  const blockByViewerStmts: D1PreparedStatement[] = [];
  const blockOfViewerStmts: D1PreparedStatement[] = [];
  const followStmts: D1PreparedStatement[] = [];
  for (let i = 0; i < followerPolicyAuthorIds.length; i += QUERY_CHUNK_SIZE) {
    const chunk = followerPolicyAuthorIds.slice(i, i + QUERY_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');
    blockByViewerStmts.push(
      db
        .prepare(
          `SELECT blocked_id AS author_id FROM user_blocks
           WHERE blocker_id = ? AND blocked_id IN (${placeholders})`,
        )
        .bind(viewerId, ...chunk),
    );
    blockOfViewerStmts.push(
      db
        .prepare(
          `SELECT blocker_id AS author_id FROM user_blocks
           WHERE blocked_id = ? AND blocker_id IN (${placeholders})`,
        )
        .bind(viewerId, ...chunk),
    );
    followStmts.push(
      db
        .prepare(
          `SELECT following_id AS author_id FROM user_follows
           WHERE follower_id = ? AND following_id IN (${placeholders})`,
        )
        .bind(viewerId, ...chunk),
    );
  }

  return {
    blockByViewerStmts,
    blockOfViewerStmts,
    followStmts,
  };
}
