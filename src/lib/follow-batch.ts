import type { D1PreparedStatement } from '@cloudflare/workers-types';
import type { Context } from 'hono';
import type { AppEnv } from '../types';
import { runInBackground } from './background';
import { createOrUpdateNotificationsBatch } from './notifications';
import { createWebPushFanoutBudget, isWebPushConfigured } from './web-push';

export interface BatchFollowResult {
  ok: true;
  followedCount: number;
  followedUserIds: string[];
  requestedCount: number;
  requestedUserIds: string[];
  alreadyFollowingCount: number;
  alreadyFollowingUserIds: string[];
  skippedCount: number;
  skippedUserIds: string[];
  followingCount: number;
}

/**
 * Shared batch-follow execution semantics used by both POST /api/users/follow-batch
 * and POST /api/starter-packs/:id/follow-all:
 * - Skips self, inactive/nonexistent users, and users with a bidirectional block
 * - Preserves already-following users
 * - Follows public accounts and increments followers_count
 * - Sends follow requests for private accounts
 * - Dispatches background notifications via fixed-chunk batch fan-out
 */
export async function executeBatchFollow(
  c: Context<AppEnv>,
  sessionUserId: string,
  rawUserIds: readonly unknown[],
  notificationLabel = 'user-follow-batch-notifications',
): Promise<BatchFollowResult> {
  const seen = new Set<string>();
  const candidateIds: string[] = [];
  const skippedIds: string[] = [];

  for (const rawId of rawUserIds) {
    if (typeof rawId !== 'string') continue;
    const trimmed = rawId.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    if (trimmed === sessionUserId) {
      skippedIds.push(trimmed);
      continue;
    }
    candidateIds.push(trimmed);
  }

  if (candidateIds.length === 0) {
    const myFollowingRow = await c.env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
    )
      .bind(sessionUserId)
      .first<{ cnt: number }>();

    return {
      ok: true,
      followedCount: 0,
      followedUserIds: [],
      requestedCount: 0,
      requestedUserIds: [],
      alreadyFollowingCount: 0,
      alreadyFollowingUserIds: [],
      skippedCount: skippedIds.length,
      skippedUserIds: skippedIds,
      followingCount: Number(myFollowingRow?.cnt ?? 0),
    };
  }

  const placeholders = candidateIds.map(() => '?').join(', ');
  const [validUsersRes, existingFollowsRes, initialFollowingRes] =
    await c.env.DB.batch([
      c.env.DB.prepare(
        `SELECT u.id, COALESCE(u.is_private, 0) AS is_private
         FROM users u
         WHERE u.id IN (${placeholders})
           AND u.status = 'active'
           AND NOT EXISTS (
             SELECT 1 FROM user_blocks ub
             WHERE (ub.blocker_id = ? AND ub.blocked_id = u.id)
                OR (ub.blocker_id = u.id AND ub.blocked_id = ?)
           )`,
      ).bind(...candidateIds, sessionUserId, sessionUserId),
      c.env.DB.prepare(
        `SELECT following_id
         FROM user_follows
         WHERE follower_id = ? AND following_id IN (${placeholders})`,
      ).bind(sessionUserId, ...candidateIds),
      c.env.DB.prepare(
        'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
      ).bind(sessionUserId),
    ]);

  const validUserMap = new Map<string, boolean>();
  for (const r of (validUsersRes.results ?? []) as Array<{
    id: string;
    is_private: number;
  }>) {
    validUserMap.set(r.id, Boolean(r.is_private));
  }
  const existingFollowSet = new Set(
    ((existingFollowsRes.results ?? []) as Array<{ following_id: string }>).map(
      (r) => r.following_id,
    ),
  );

  const publicTargetIds: string[] = [];
  const privateTargetIds: string[] = [];
  const alreadyFollowingIds: string[] = [];
  for (const id of candidateIds) {
    if (!validUserMap.has(id)) {
      skippedIds.push(id);
      continue;
    }
    if (existingFollowSet.has(id)) {
      alreadyFollowingIds.push(id);
      continue;
    }
    if (validUserMap.get(id)) {
      privateTargetIds.push(id);
    } else {
      publicTargetIds.push(id);
    }
  }

  const newlyFollowedIds: string[] = [];
  const requestedUserIds: string[] = [];
  const newlyRequestedIds: string[] = [];
  let followingCount = Number(
    (initialFollowingRes.results?.[0] as { cnt?: number } | undefined)?.cnt ??
      0,
  );

  if (publicTargetIds.length > 0 || privateTargetIds.length > 0) {
    const nowIso = new Date().toISOString();
    const writeStatements: D1PreparedStatement[] = [
      ...publicTargetIds.map((targetId) =>
        c.env.DB.prepare(
          'INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)',
        ).bind(sessionUserId, targetId, nowIso),
      ),
      ...privateTargetIds.map((targetId) =>
        c.env.DB.prepare(
          'INSERT OR IGNORE INTO follow_requests (requester_id, target_id, created_at) VALUES (?, ?, ?)',
        ).bind(sessionUserId, targetId, nowIso),
      ),
      c.env.DB.prepare(
        'SELECT COUNT(*) AS cnt FROM user_follows WHERE follower_id = ?',
      ).bind(sessionUserId),
    ];

    const writeResults = await c.env.DB.batch(writeStatements);

    for (let i = 0; i < publicTargetIds.length; i += 1) {
      const changes = writeResults[i]?.meta?.changes ?? 0;
      if (changes > 0) {
        newlyFollowedIds.push(publicTargetIds[i]);
      } else {
        alreadyFollowingIds.push(publicTargetIds[i]);
      }
    }

    const privateOffset = publicTargetIds.length;
    for (let i = 0; i < privateTargetIds.length; i += 1) {
      requestedUserIds.push(privateTargetIds[i]);
      if ((writeResults[privateOffset + i]?.meta?.changes ?? 0) > 0) {
        newlyRequestedIds.push(privateTargetIds[i]);
      }
    }

    const countResult = writeResults[writeResults.length - 1];
    followingCount = Number(
      (countResult?.results?.[0] as { cnt?: number } | undefined)?.cnt ??
        followingCount,
    );

    if (newlyFollowedIds.length > 0) {
      const updatePlaceholders = newlyFollowedIds.map(() => '?').join(', ');
      await c.env.DB.prepare(
        `UPDATE users
         SET followers_count = followers_count + 1
         WHERE id IN (${updatePlaceholders})`,
      )
        .bind(...newlyFollowedIds)
        .run();
    }
  }

  if (newlyFollowedIds.length > 0 || newlyRequestedIds.length > 0) {
    const notifyFollowedIds = [...newlyFollowedIds];
    const notifyRequestedIds = [...newlyRequestedIds];
    runInBackground(
      c,
      async () => {
        const sharedWebPushBudget = isWebPushConfigured(c.env)
          ? createWebPushFanoutBudget(c.env)
          : undefined;
        if (notifyFollowedIds.length > 0) {
          try {
            await createOrUpdateNotificationsBatch(c.env, {
              recipientIds: notifyFollowedIds,
              actorId: sessionUserId,
              type: 'follow',
              contentPreview: '关注了你',
              webPushBudget: sharedWebPushBudget,
            });
          } catch (err) {
            console.error(
              `[background:${notificationLabel}] follow batch notification failed:`,
              err,
            );
          }
        }
        if (notifyRequestedIds.length > 0) {
          try {
            await createOrUpdateNotificationsBatch(c.env, {
              recipientIds: notifyRequestedIds,
              actorId: sessionUserId,
              type: 'follow_request',
              contentPreview: '申请关注你',
              webPushBudget: sharedWebPushBudget,
            });
          } catch (err) {
            console.error(
              `[background:${notificationLabel}] follow_request batch notification failed:`,
              err,
            );
          }
        }
      },
      notificationLabel,
    );
  }

  return {
    ok: true,
    followedCount: newlyFollowedIds.length,
    followedUserIds: newlyFollowedIds,
    requestedCount: requestedUserIds.length,
    requestedUserIds,
    alreadyFollowingCount: alreadyFollowingIds.length,
    alreadyFollowingUserIds: alreadyFollowingIds,
    skippedCount: skippedIds.length,
    skippedUserIds: skippedIds,
    followingCount,
  };
}
