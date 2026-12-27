import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';

export type PostVisibility = 'public' | 'unlisted' | 'followers';

export const POST_VISIBILITIES: readonly PostVisibility[] = [
  'public',
  'unlisted',
  'followers',
] as const;

const POST_VISIBILITY_SET = new Set<string>(POST_VISIBILITIES);

export const POST_REPOST_FORBIDDEN_FOLLOWERS_ERROR =
  '仅关注者可见的动态不支持转发';
export const POST_QUOTE_VISIBILITY_ERROR =
  '仅关注者可见的动态只能以“仅关注者”可见范围进行引用';

export function isValidPostVisibility(value: unknown): value is PostVisibility {
  return typeof value === 'string' && POST_VISIBILITY_SET.has(value);
}

export function normalizePostVisibility(value: unknown): PostVisibility {
  return isValidPostVisibility(value) ? value : 'public';
}

export function canViewPostVisibility(params: {
  visibility: PostVisibility;
  postAuthorId: string;
  viewerId: string | null;
  viewerFollowsAuthor: boolean;
  viewerIsMentioned: boolean;
}): boolean {
  const {
    visibility,
    postAuthorId,
    viewerId,
    viewerFollowsAuthor,
    viewerIsMentioned,
  } = params;

  if (visibility !== 'followers') {
    return true;
  }

  if (!viewerId) {
    return false;
  }

  if (viewerId === postAuthorId) {
    return true;
  }

  return viewerFollowsAuthor || viewerIsMentioned;
}

export interface PostViewAccessParams {
  postId: string;
  postAuthorId: string;
  visibility: PostVisibility;
  viewerId: string | null;
  knownViewerIsMentioned?: boolean;
}

export interface PostViewAccessStatementsPlan {
  statements: D1PreparedStatement[];
  immediateResult: boolean | null;
  visibility: PostVisibility;
  postAuthorId: string;
  viewerId: string | null;
  needMention: boolean;
  hasKnownMention: boolean;
  knownViewerIsMentioned: boolean;
}

export interface PostViewAccessResolution {
  canView: boolean;
  viewerIsMentioned: boolean | undefined;
}

/**
 * Builds the minimal set of D1 prepared statements needed to evaluate post
 * visibility access so callers can merge them into an existing db.batch round-trip.
 */
export function buildPostViewAccessStatements(
  db: D1Database,
  params: PostViewAccessParams,
): PostViewAccessStatementsPlan {
  const { postId, postAuthorId, visibility, viewerId, knownViewerIsMentioned } =
    params;
  const hasKnownMention = knownViewerIsMentioned !== undefined;

  if (visibility !== 'followers') {
    return {
      statements: [],
      immediateResult: true,
      visibility,
      postAuthorId,
      viewerId,
      needMention: false,
      hasKnownMention,
      knownViewerIsMentioned: Boolean(knownViewerIsMentioned),
    };
  }
  if (!viewerId) {
    return {
      statements: [],
      immediateResult: false,
      visibility,
      postAuthorId,
      viewerId,
      needMention: false,
      hasKnownMention,
      knownViewerIsMentioned: Boolean(knownViewerIsMentioned),
    };
  }
  if (viewerId === postAuthorId) {
    return {
      statements: [],
      immediateResult: true,
      visibility,
      postAuthorId,
      viewerId,
      needMention: false,
      hasKnownMention,
      knownViewerIsMentioned: Boolean(knownViewerIsMentioned),
    };
  }
  if (knownViewerIsMentioned === true) {
    return {
      statements: [],
      immediateResult: true,
      visibility,
      postAuthorId,
      viewerId,
      needMention: false,
      hasKnownMention: true,
      knownViewerIsMentioned: true,
    };
  }

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
      )
      .bind(viewerId, postAuthorId),
  ];

  const needMention = !hasKnownMention;
  if (needMention) {
    statements.push(
      db
        .prepare(
          'SELECT 1 AS ok FROM post_mentions WHERE post_id = ? AND mentioned_user_id = ? LIMIT 1',
        )
        .bind(postId, viewerId),
    );
  }

  return {
    statements,
    immediateResult: null,
    visibility,
    postAuthorId,
    viewerId,
    needMention,
    hasKnownMention,
    knownViewerIsMentioned: Boolean(knownViewerIsMentioned),
  };
}

/**
 * Resolves the D1 batch results corresponding to a PostViewAccessStatementsPlan,
 * returning both the visibility decision and the resolved viewerIsMentioned flag
 * so callers can reuse it without duplicating post_mentions queries.
 */
export function resolvePostViewAccessResultDetails(
  plan: PostViewAccessStatementsPlan,
  results: D1Result[],
): PostViewAccessResolution {
  if (plan.immediateResult !== null) {
    return {
      canView: plan.immediateResult,
      viewerIsMentioned: plan.hasKnownMention
        ? plan.knownViewerIsMentioned
        : undefined,
    };
  }

  const followRow = results[0]?.results?.[0] as { ok: number } | undefined;
  const mentionRow = plan.needMention
    ? (results[1]?.results?.[0] as { ok: number } | undefined)
    : undefined;
  const viewerIsMentioned = plan.needMention
    ? Boolean(mentionRow?.ok)
    : plan.knownViewerIsMentioned;

  return {
    canView: canViewPostVisibility({
      visibility: plan.visibility,
      postAuthorId: plan.postAuthorId,
      viewerId: plan.viewerId,
      viewerFollowsAuthor: Boolean(followRow?.ok),
      viewerIsMentioned,
    }),
    viewerIsMentioned,
  };
}

/**
 * Resolves the D1 batch results corresponding to a PostViewAccessStatementsPlan
 * into a boolean via canViewPostVisibility.
 */
export function resolvePostViewAccessResults(
  plan: PostViewAccessStatementsPlan,
  results: D1Result[],
): boolean {
  return resolvePostViewAccessResultDetails(plan, results).canView;
}

export async function checkPostViewAccess(
  db: D1Database,
  params: PostViewAccessParams,
): Promise<boolean> {
  const plan = buildPostViewAccessStatements(db, params);
  if (plan.immediateResult !== null) {
    return plan.immediateResult;
  }

  const results = await db.batch(plan.statements);
  return resolvePostViewAccessResults(plan, results);
}

const ACCESS_CHUNK_SIZE = 50;

/**
 * Given a list of follower-only posts (e.g. quoted posts), returns the Set of
 * post IDs that viewerId is allowed to view (author, follower, or mentioned).
 */
export async function resolveVisibleFollowerPostIds(
  db: D1Database,
  posts: Array<{ id: string; author_id: string }>,
  viewerId: string | null | undefined,
): Promise<Set<string>> {
  const allowed = new Set<string>();
  if (!viewerId || posts.length === 0) {
    return allowed;
  }

  const pending: Array<{ id: string; author_id: string }> = [];
  for (const post of posts) {
    if (post.author_id === viewerId) {
      allowed.add(post.id);
    } else {
      pending.push(post);
    }
  }

  if (pending.length === 0) {
    return allowed;
  }

  const uniqueAuthorIds = Array.from(new Set(pending.map((p) => p.author_id)));
  const uniquePostIds = Array.from(new Set(pending.map((p) => p.id)));

  const followStmts: D1PreparedStatement[] = [];
  for (let i = 0; i < uniqueAuthorIds.length; i += ACCESS_CHUNK_SIZE) {
    const chunk = uniqueAuthorIds.slice(i, i + ACCESS_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');
    followStmts.push(
      db
        .prepare(
          `SELECT following_id FROM user_follows
           WHERE follower_id = ? AND following_id IN (${placeholders})`,
        )
        .bind(viewerId, ...chunk),
    );
  }

  const mentionStmts: D1PreparedStatement[] = [];
  for (let i = 0; i < uniquePostIds.length; i += ACCESS_CHUNK_SIZE) {
    const chunk = uniquePostIds.slice(i, i + ACCESS_CHUNK_SIZE);
    const placeholders = chunk.map(() => '?').join(', ');
    mentionStmts.push(
      db
        .prepare(
          `SELECT post_id FROM post_mentions
           WHERE mentioned_user_id = ? AND post_id IN (${placeholders})`,
        )
        .bind(viewerId, ...chunk),
    );
  }

  const batchResults = await db.batch([...followStmts, ...mentionStmts]);
  const followedAuthors = new Set<string>();
  let cursor = 0;
  for (let i = 0; i < followStmts.length; i += 1, cursor += 1) {
    const rows = (batchResults[cursor]?.results ?? []) as Array<{
      following_id: string;
    }>;
    for (const row of rows) {
      followedAuthors.add(row.following_id);
    }
  }

  const mentionedPosts = new Set<string>();
  for (let i = 0; i < mentionStmts.length; i += 1, cursor += 1) {
    const rows = (batchResults[cursor]?.results ?? []) as Array<{
      post_id: string;
    }>;
    for (const row of rows) {
      mentionedPosts.add(row.post_id);
    }
  }

  for (const post of pending) {
    if (followedAuthors.has(post.author_id) || mentionedPosts.has(post.id)) {
      allowed.add(post.id);
    }
  }

  return allowed;
}
