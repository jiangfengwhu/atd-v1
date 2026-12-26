import type {
  D1Database,
  D1PreparedStatement,
  ExecutionContext,
} from '@cloudflare/workers-types';
import {
  DEFAULT_POST_CLEANUP_POLICY,
  isValidPostCleanupAgeSeconds,
  MAX_POST_CLEANUP_ENGAGEMENT_THRESHOLD,
  type PostCleanupPolicy,
  type PostCleanupPolicyInput,
  type PostCleanupPolicyRules,
  type PostCleanupPreviewResult,
} from '../../shared/post-cleanup';
import { invalidatePublicPostCountCache } from '../routes/posts';
import type { Bindings } from '../types';
import { type deletePostCascade, deletePostsCascadeBatch } from './posts';
import {
  createScheduledBatchRealtimeBudget,
  type RealtimePushBudget,
} from './realtime';

export const POST_CLEANUP_GLOBAL_BATCH_LIMIT = 60;
export const POST_CLEANUP_PER_ACCOUNT_LIMIT = 10;
export const POST_CLEANUP_POLICY_SCAN_LIMIT = 50;
const POST_CLEANUP_D1_STATEMENT_BATCH_SIZE = 50;

export interface PostCleanupPolicyRow {
  user_id: string;
  enabled: number;
  min_post_age_seconds: number;
  keep_pinned: number;
  keep_polls: number;
  keep_media: number;
  keep_self_liked: number;
  keep_self_bookmarked: number;
  min_likes: number | null;
  min_reposts: number | null;
  last_run_at: string | null;
  last_deleted_count: number;
  total_deleted_count: number;
  created_at: string;
  updated_at: string;
}

export interface EligibleCleanupPostsWhere {
  whereSql: string;
  params: unknown[];
  cutoffIso: string;
}

export interface PostCleanupBatchOptions {
  now?: Date;
  executionCtx?: ExecutionContext;
  globalLimit?: number;
  perAccountLimit?: number;
  maxUsers?: number;
  deletePost?: typeof deletePostCascade;
  deletePostsBatch?: typeof deletePostsCascadeBatch;
  realtimeBudget?: RealtimePushBudget;
  maxRealtimeSubrequests?: number;
  invalidateCache?: () => void;
}

export interface PostCleanupBatchResult {
  usersScanned: number;
  usersProcessed: number;
  deletedCount: number;
  failedCount: number;
  deletedPostIds: string[];
}

export function serializePostCleanupPolicyRow(
  row: PostCleanupPolicyRow | null | undefined,
): PostCleanupPolicy {
  if (!row) {
    return { ...DEFAULT_POST_CLEANUP_POLICY };
  }
  return {
    enabled: Boolean(row.enabled),
    minPostAgeSeconds: Number(row.min_post_age_seconds),
    keepPinned: Boolean(row.keep_pinned),
    keepPolls: Boolean(row.keep_polls),
    keepMedia: Boolean(row.keep_media),
    keepSelfLiked: Boolean(row.keep_self_liked),
    keepSelfBookmarked: Boolean(row.keep_self_bookmarked),
    minLikes: row.min_likes === null ? null : Number(row.min_likes),
    minReposts: row.min_reposts === null ? null : Number(row.min_reposts),
    lastRunAt: row.last_run_at ?? null,
    lastDeletedCount: Number(row.last_deleted_count ?? 0),
    totalDeletedCount: Number(row.total_deleted_count ?? 0),
    createdAt: row.created_at ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

function parseOptionalNonNegativeInt(
  raw: unknown,
  fieldName: string,
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }
  if (
    typeof raw !== 'number' ||
    !Number.isInteger(raw) ||
    raw < 0 ||
    raw > MAX_POST_CLEANUP_ENGAGEMENT_THRESHOLD
  ) {
    return {
      ok: false,
      error: `${fieldName} 必须为非负整数或留空`,
    };
  }
  return { ok: true, value: raw };
}

export function validatePostCleanupPolicyPayload(
  body: unknown,
  options?: { requireEnabled?: boolean },
): { ok: true; value: PostCleanupPolicyInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: '请求格式错误' };
  }

  const record = body as Record<string, unknown>;
  const requireEnabled = options?.requireEnabled ?? true;

  let enabled = false;
  if (record.enabled === undefined) {
    if (requireEnabled) {
      return { ok: false, error: 'enabled 参数需为布尔值' };
    }
  } else if (typeof record.enabled !== 'boolean') {
    return { ok: false, error: 'enabled 参数需为布尔值' };
  } else {
    enabled = record.enabled;
  }

  if (!isValidPostCleanupAgeSeconds(record.minPostAgeSeconds)) {
    return {
      ok: false,
      error:
        'minPostAgeSeconds 必须为支持的保留周期档位（1 周、2 周、1/2/3/6 个月、1 年或 2 年）',
    };
  }

  const booleanFields: Array<[keyof PostCleanupPolicyRules, string]> = [
    ['keepPinned', 'keepPinned'],
    ['keepPolls', 'keepPolls'],
    ['keepMedia', 'keepMedia'],
    ['keepSelfLiked', 'keepSelfLiked'],
    ['keepSelfBookmarked', 'keepSelfBookmarked'],
  ];

  for (const [key, label] of booleanFields) {
    if (typeof record[key] !== 'boolean') {
      return { ok: false, error: `${label} 参数需为布尔值` };
    }
  }

  const minLikesRes = parseOptionalNonNegativeInt(record.minLikes, 'minLikes');
  if (!minLikesRes.ok) {
    return minLikesRes;
  }
  const minRepostsRes = parseOptionalNonNegativeInt(
    record.minReposts,
    'minReposts',
  );
  if (!minRepostsRes.ok) {
    return minRepostsRes;
  }

  return {
    ok: true,
    value: {
      enabled,
      minPostAgeSeconds: record.minPostAgeSeconds,
      keepPinned: record.keepPinned as boolean,
      keepPolls: record.keepPolls as boolean,
      keepMedia: record.keepMedia as boolean,
      keepSelfLiked: record.keepSelfLiked as boolean,
      keepSelfBookmarked: record.keepSelfBookmarked as boolean,
      minLikes: minLikesRes.value,
      minReposts: minRepostsRes.value,
    },
  };
}

/**
 * Shared SQL filter builder used by both the preview API and the background
 * cleanup cron batch so preview counts and actual deletion scope stay 100% aligned.
 */
export function buildEligibleCleanupPostsWhereClause(
  userId: string,
  rules: PostCleanupPolicyRules,
  nowMs = Date.now(),
): EligibleCleanupPostsWhere {
  const cutoffIso = new Date(
    nowMs - rules.minPostAgeSeconds * 1000,
  ).toISOString();

  const clauses: string[] = ['p.author_id = ?', 'p.created_at <= ?'];
  const params: unknown[] = [userId, cutoffIso];

  if (rules.keepPinned) {
    // Exclude all pinned posts in user_pinned_posts AND legacy user_profiles.pinned_post_id
    clauses.push(
      `NOT EXISTS (
        SELECT 1 FROM user_pinned_posts upp
        WHERE upp.user_id = ? AND upp.post_id = p.id
      )`,
    );
    params.push(userId);

    clauses.push(
      `NOT EXISTS (
        SELECT 1 FROM user_profiles up
        WHERE up.user_id = ? AND up.pinned_post_id = p.id
      )`,
    );
    params.push(userId);
  }

  if (rules.keepPolls) {
    clauses.push(
      `NOT EXISTS (
        SELECT 1 FROM post_polls pp
        WHERE pp.post_id = p.id
      )`,
    );
  }

  if (rules.keepMedia) {
    clauses.push(
      `TRIM(COALESCE(p.image_url, '')) = '' AND TRIM(COALESCE(p.images_json, '[]')) IN ('', '[]')`,
    );
  }

  if (rules.keepSelfLiked) {
    clauses.push(
      `NOT EXISTS (
        SELECT 1 FROM post_likes pl
        WHERE pl.post_id = p.id AND pl.user_id = ?
      )`,
    );
    params.push(userId);
  }

  if (rules.keepSelfBookmarked) {
    clauses.push(
      `NOT EXISTS (
        SELECT 1 FROM post_bookmarks pb
        WHERE pb.post_id = p.id AND pb.user_id = ?
      )`,
    );
    params.push(userId);
  }

  if (rules.minLikes !== null) {
    clauses.push('p.likes_count < ?');
    params.push(rules.minLikes);
  }

  if (rules.minReposts !== null) {
    clauses.push(
      'COALESCE((SELECT pm.reposts_count FROM post_metrics pm WHERE pm.post_id = p.id), 0) < ?',
    );
    params.push(rules.minReposts);
  }

  return {
    whereSql: clauses.join(' AND '),
    params,
    cutoffIso,
  };
}

export async function getUserPostCleanupPolicy(
  db: D1Database,
  userId: string,
): Promise<PostCleanupPolicy> {
  const row = await db
    .prepare(
      `SELECT user_id, enabled, min_post_age_seconds,
              keep_pinned, keep_polls, keep_media,
              keep_self_liked, keep_self_bookmarked,
              min_likes, min_reposts,
              last_run_at, last_deleted_count, total_deleted_count,
              created_at, updated_at
       FROM user_post_cleanup_policies
       WHERE user_id = ?
       LIMIT 1`,
    )
    .bind(userId)
    .first<PostCleanupPolicyRow>();

  return serializePostCleanupPolicyRow(row);
}

export async function upsertUserPostCleanupPolicy(
  db: D1Database,
  userId: string,
  input: PostCleanupPolicyInput,
  nowIso = new Date().toISOString(),
): Promise<PostCleanupPolicy> {
  await db
    .prepare(
      `INSERT INTO user_post_cleanup_policies (
         user_id, enabled, min_post_age_seconds,
         keep_pinned, keep_polls, keep_media,
         keep_self_liked, keep_self_bookmarked,
         min_likes, min_reposts,
         created_at, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         enabled = excluded.enabled,
         min_post_age_seconds = excluded.min_post_age_seconds,
         keep_pinned = excluded.keep_pinned,
         keep_polls = excluded.keep_polls,
         keep_media = excluded.keep_media,
         keep_self_liked = excluded.keep_self_liked,
         keep_self_bookmarked = excluded.keep_self_bookmarked,
         min_likes = excluded.min_likes,
         min_reposts = excluded.min_reposts,
         updated_at = excluded.updated_at`,
    )
    .bind(
      userId,
      input.enabled ? 1 : 0,
      input.minPostAgeSeconds,
      input.keepPinned ? 1 : 0,
      input.keepPolls ? 1 : 0,
      input.keepMedia ? 1 : 0,
      input.keepSelfLiked ? 1 : 0,
      input.keepSelfBookmarked ? 1 : 0,
      input.minLikes,
      input.minReposts,
      nowIso,
      nowIso,
    )
    .run();

  return getUserPostCleanupPolicy(db, userId);
}

export async function previewPostCleanup(
  db: D1Database,
  userId: string,
  rules: PostCleanupPolicyRules,
  nowMs = Date.now(),
): Promise<PostCleanupPreviewResult> {
  const { whereSql, params, cutoffIso } = buildEligibleCleanupPostsWhereClause(
    userId,
    rules,
    nowMs,
  );

  const row = await db
    .prepare(
      `SELECT COUNT(*) AS matched_count,
              MIN(p.created_at) AS oldest_matched_at
       FROM posts p
       WHERE ${whereSql}`,
    )
    .bind(...params)
    .first<{ matched_count: number; oldest_matched_at: string | null }>();

  return {
    matchedCount: Number(row?.matched_count ?? 0),
    oldestMatchedAt: row?.oldest_matched_at ?? null,
    cutoffIso,
  };
}

export async function runPostCleanupBatch(
  env: Pick<Bindings, 'DB' | 'USER_REALTIME'> &
    Partial<Pick<Bindings, 'REALTIME_PUSH_BUDGET_SCHEDULED'>>,
  options?: PostCleanupBatchOptions,
): Promise<PostCleanupBatchResult> {
  const now = options?.now ?? new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const globalLimit = Math.max(
    1,
    options?.globalLimit ?? POST_CLEANUP_GLOBAL_BATCH_LIMIT,
  );
  const perAccountLimit = Math.max(
    1,
    options?.perAccountLimit ?? POST_CLEANUP_PER_ACCOUNT_LIMIT,
  );
  const maxUsers = Math.max(
    1,
    options?.maxUsers ?? POST_CLEANUP_POLICY_SCAN_LIMIT,
  );
  const customDeletePost = options?.deletePost;
  const deletePostsBatch = options?.deletePostsBatch ?? deletePostsCascadeBatch;
  const invalidateCache =
    options?.invalidateCache ?? invalidatePublicPostCountCache;
  const backgroundCtx = options?.executionCtx
    ? { executionCtx: options.executionCtx }
    : undefined;

  // SQLite ASC ordering naturally places NULLs first, so ORDER BY last_run_at ASC, user_id ASC
  // preserves "never-run first, then oldest-run" semantics while directly scanning
  // idx_user_post_cleanup_policies_enabled_run without a temp B-Tree sort.
  const policiesRes = await env.DB.prepare(
    `SELECT user_id, enabled, min_post_age_seconds,
            keep_pinned, keep_polls, keep_media,
            keep_self_liked, keep_self_bookmarked,
            min_likes, min_reposts,
            last_run_at, last_deleted_count, total_deleted_count,
            created_at, updated_at
     FROM user_post_cleanup_policies
     WHERE enabled = 1
     ORDER BY last_run_at ASC,
              user_id ASC
     LIMIT ?`,
  )
    .bind(maxUsers)
    .all<PostCleanupPolicyRow>();

  const policies = policiesRes.results ?? [];
  if (policies.length === 0) {
    return {
      usersScanned: 0,
      usersProcessed: 0,
      deletedCount: 0,
      failedCount: 0,
      deletedPostIds: [],
    };
  }

  let failedCount = 0;

  // Step 1: Batch-query candidate post IDs across all scanned policies
  const candidateQueries = policies.map((row) => {
    const rules = serializePostCleanupPolicyRow(row);
    const { whereSql, params } = buildEligibleCleanupPostsWhereClause(
      row.user_id,
      rules,
      nowMs,
    );
    return {
      row,
      stmt: env.DB.prepare(
        `SELECT p.id
         FROM posts p
         WHERE ${whereSql}
         ORDER BY p.created_at ASC, p.id ASC
         LIMIT ?`,
      ).bind(...params, perAccountLimit),
    };
  });

  const candidateIdsByUser = new Map<string, string[]>();
  const failedCandidateUsers = new Set<string>();

  for (
    let offset = 0;
    offset < candidateQueries.length;
    offset += POST_CLEANUP_D1_STATEMENT_BATCH_SIZE
  ) {
    const chunk = candidateQueries.slice(
      offset,
      offset + POST_CLEANUP_D1_STATEMENT_BATCH_SIZE,
    );
    try {
      const batchResults = await env.DB.batch(chunk.map((item) => item.stmt));
      for (let i = 0; i < chunk.length; i += 1) {
        const rows = (batchResults[i]?.results ?? []) as Array<{ id: string }>;
        candidateIdsByUser.set(
          chunk[i].row.user_id,
          rows.map((r) => r.id),
        );
      }
    } catch (batchErr) {
      console.error(
        'Post cleanup candidate batch query failed; falling back to per-user queries:',
        batchErr,
      );
      for (const item of chunk) {
        try {
          const res = await item.stmt.all<{ id: string }>();
          candidateIdsByUser.set(
            item.row.user_id,
            (res.results ?? []).map((r) => r.id),
          );
        } catch (err) {
          console.error(
            `Post cleanup candidate query failed for user ${item.row.user_id}:`,
            err,
          );
          failedCount += 1;
          failedCandidateUsers.add(item.row.user_id);
        }
      }
    }
  }

  // Step 2: Apply per-account and global deletion budgets in policy order
  const processedUserIds: string[] = [];
  const selectedPostIds: string[] = [];
  const postOwnerById = new Map<string, string>();
  const deletedCountByUser = new Map<string, number>();
  let plannedGlobalCount = 0;

  for (const row of policies) {
    if (plannedGlobalCount >= globalLimit) {
      break;
    }
    if (failedCandidateUsers.has(row.user_id)) {
      continue;
    }

    const accountBudget = Math.min(
      perAccountLimit,
      globalLimit - plannedGlobalCount,
    );
    const candidates = candidateIdsByUser.get(row.user_id) ?? [];
    const selected = candidates.slice(0, accountBudget);

    processedUserIds.push(row.user_id);
    deletedCountByUser.set(row.user_id, 0);
    for (const postId of selected) {
      selectedPostIds.push(postId);
      postOwnerById.set(postId, row.user_id);
    }
    plannedGlobalCount += selected.length;
  }

  // Step 3: Execute deletions (batched cascade by default, or custom deletePost hook)
  const deletedPostIds: string[] = [];
  if (selectedPostIds.length > 0) {
    if (customDeletePost) {
      for (const postId of selectedPostIds) {
        const ownerId = postOwnerById.get(postId) ?? '';
        try {
          await customDeletePost(env, postId, backgroundCtx);
          deletedPostIds.push(postId);
          deletedCountByUser.set(
            ownerId,
            (deletedCountByUser.get(ownerId) ?? 0) + 1,
          );
        } catch (err) {
          console.error(
            `Post cleanup cascade delete failed for user ${ownerId}, post ${postId}:`,
            err,
          );
          failedCount += 1;
        }
      }
    } else {
      const sharedRealtimeBudget =
        options?.realtimeBudget ??
        createScheduledBatchRealtimeBudget(env, {
          scope: 'post-cleanup-batch',
          maxSubrequests: options?.maxRealtimeSubrequests,
        });
      const batchDeleteRes = await deletePostsBatch(env, selectedPostIds, {
        backgroundCtx,
        realtimeBudget: sharedRealtimeBudget,
        fallbackToSingleOnError: true,
      });
      for (const postId of batchDeleteRes.deletedPostIds) {
        const ownerId = postOwnerById.get(postId) ?? '';
        deletedPostIds.push(postId);
        deletedCountByUser.set(
          ownerId,
          (deletedCountByUser.get(ownerId) ?? 0) + 1,
        );
      }
      failedCount += batchDeleteRes.failedPostIds.length;
    }
  }

  // Step 4: Batch-update policy run metadata for all processed users
  if (processedUserIds.length > 0) {
    const updateItems: Array<{ userId: string; stmt: D1PreparedStatement }> =
      processedUserIds.map((userId) => {
        const accountDeleted = deletedCountByUser.get(userId) ?? 0;
        return {
          userId,
          stmt: env.DB.prepare(
            `UPDATE user_post_cleanup_policies
             SET last_run_at = ?,
                 last_deleted_count = ?,
                 total_deleted_count = total_deleted_count + ?,
                 updated_at = ?
             WHERE user_id = ?`,
          ).bind(nowIso, accountDeleted, accountDeleted, nowIso, userId),
        };
      });

    for (
      let offset = 0;
      offset < updateItems.length;
      offset += POST_CLEANUP_D1_STATEMENT_BATCH_SIZE
    ) {
      const chunk = updateItems.slice(
        offset,
        offset + POST_CLEANUP_D1_STATEMENT_BATCH_SIZE,
      );
      try {
        await env.DB.batch(chunk.map((item) => item.stmt));
      } catch (batchErr) {
        console.error(
          'Post cleanup policy status batch update failed; falling back to per-user updates:',
          batchErr,
        );
        for (const item of chunk) {
          try {
            await item.stmt.run();
          } catch (err) {
            console.error(
              `Post cleanup failed to update last_run_at for user ${item.userId}:`,
              err,
            );
            failedCount += 1;
          }
        }
      }
    }
  }

  const globalDeleted = deletedPostIds.length;
  if (globalDeleted > 0) {
    invalidateCache();
  }

  return {
    usersScanned: policies.length,
    usersProcessed: processedUserIds.length,
    deletedCount: globalDeleted,
    failedCount,
    deletedPostIds,
  };
}
