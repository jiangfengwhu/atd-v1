import type {
  D1Database,
  D1PreparedStatement,
} from '@cloudflare/workers-types';

export type ReplyPolicy = 'everyone' | 'following' | 'mentioned' | 'none';

export const REPLY_POLICIES: readonly ReplyPolicy[] = [
  'everyone',
  'following',
  'mentioned',
  'none',
] as const;

const REPLY_POLICY_SET = new Set<string>(REPLY_POLICIES);

export function isValidReplyPolicy(value: unknown): value is ReplyPolicy {
  return typeof value === 'string' && REPLY_POLICY_SET.has(value);
}

export function normalizeReplyPolicy(value: unknown): ReplyPolicy {
  return isValidReplyPolicy(value) ? value : 'everyone';
}

export type ReplyPermissionCode =
  | 'allowed'
  | 'blocked'
  | 'policy_none'
  | 'policy_following'
  | 'policy_mentioned';

export interface ReplyPermissionResult {
  canReply: boolean;
  replyPolicy: ReplyPolicy;
  code: ReplyPermissionCode;
  reason: string | null;
}

export const REPLY_BLOCKED_REASON = '由于隐私或安全限制，暂时无法评论该动态';
export const REPLY_POLICY_NONE_REASON = '作者已关闭评论';
export const REPLY_POLICY_FOLLOWING_REASON = '作者仅允许所关注的用户评论';
export const REPLY_POLICY_MENTIONED_REASON = '作者仅允许被提及的用户评论';

export function evaluateReplyPermission(params: {
  replyPolicy: ReplyPolicy;
  isAuthor: boolean;
  isOfficialExempt: boolean;
  isBlocked: boolean;
  authorFollowsViewer: boolean;
  viewerIsMentioned: boolean;
}): ReplyPermissionResult {
  const {
    replyPolicy,
    isAuthor,
    isOfficialExempt,
    isBlocked,
    authorFollowsViewer,
    viewerIsMentioned,
  } = params;

  if (isAuthor || isOfficialExempt) {
    return {
      canReply: true,
      replyPolicy,
      code: 'allowed',
      reason: null,
    };
  }

  // Bidirectional block check takes precedence over reply_policy to avoid leaking relationship details.
  if (isBlocked) {
    return {
      canReply: false,
      replyPolicy,
      code: 'blocked',
      reason: REPLY_BLOCKED_REASON,
    };
  }

  if (replyPolicy === 'none') {
    return {
      canReply: false,
      replyPolicy,
      code: 'policy_none',
      reason: REPLY_POLICY_NONE_REASON,
    };
  }

  if (replyPolicy === 'following' && !authorFollowsViewer) {
    return {
      canReply: false,
      replyPolicy,
      code: 'policy_following',
      reason: REPLY_POLICY_FOLLOWING_REASON,
    };
  }

  if (replyPolicy === 'mentioned' && !viewerIsMentioned) {
    return {
      canReply: false,
      replyPolicy,
      code: 'policy_mentioned',
      reason: REPLY_POLICY_MENTIONED_REASON,
    };
  }

  return {
    canReply: true,
    replyPolicy,
    code: 'allowed',
    reason: null,
  };
}

/**
 * Checks whether viewerId is permitted to comment on or reply within a post,
 * combining author/official exemptions, bidirectional blocks, follow relationship,
 * and persisted post_mentions in a single D1 db.batch round-trip.
 */
export async function checkReplyPermission(
  db: D1Database,
  params: {
    postId: string;
    postAuthorId: string;
    replyPolicy: ReplyPolicy;
    viewerId: string | null;
    isOfficialExempt?: boolean;
  },
): Promise<ReplyPermissionResult> {
  const { postId, postAuthorId, replyPolicy, viewerId } = params;
  const isOfficialExempt = Boolean(params.isOfficialExempt);

  if (isOfficialExempt) {
    return evaluateReplyPermission({
      replyPolicy,
      isAuthor: false,
      isOfficialExempt: true,
      isBlocked: false,
      authorFollowsViewer: false,
      viewerIsMentioned: false,
    });
  }

  if (!viewerId) {
    return evaluateReplyPermission({
      replyPolicy,
      isAuthor: false,
      isOfficialExempt: false,
      isBlocked: false,
      authorFollowsViewer: false,
      viewerIsMentioned: false,
    });
  }

  if (viewerId === postAuthorId) {
    return evaluateReplyPermission({
      replyPolicy,
      isAuthor: true,
      isOfficialExempt: false,
      isBlocked: false,
      authorFollowsViewer: false,
      viewerIsMentioned: false,
    });
  }

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
         UNION ALL
         SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
         LIMIT 1`,
      )
      .bind(viewerId, postAuthorId, postAuthorId, viewerId),
  ];

  const needFollow = replyPolicy === 'following';
  const needMention = replyPolicy === 'mentioned';

  if (needFollow) {
    statements.push(
      db
        .prepare(
          'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
        )
        .bind(postAuthorId, viewerId),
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

  const results = await db.batch(statements);
  let cursor = 0;
  const blockRow = results[cursor++]?.results?.[0] as
    | { ok: number }
    | undefined;
  const followRow = needFollow
    ? (results[cursor++]?.results?.[0] as { ok: number } | undefined)
    : undefined;
  const mentionRow = needMention
    ? (results[cursor++]?.results?.[0] as { ok: number } | undefined)
    : undefined;

  return evaluateReplyPermission({
    replyPolicy,
    isAuthor: false,
    isOfficialExempt: false,
    isBlocked: Boolean(blockRow?.ok),
    authorFollowsViewer: Boolean(followRow?.ok),
    viewerIsMentioned: Boolean(mentionRow?.ok),
  });
}
