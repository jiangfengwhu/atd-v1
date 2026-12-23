import type { D1Database } from '@cloudflare/workers-types';

export type DmPolicy = 'everyone' | 'following' | 'none';

export const DM_POLICIES: readonly DmPolicy[] = [
  'everyone',
  'following',
  'none',
] as const;

const DM_POLICY_SET = new Set<string>(DM_POLICIES);

export function isValidDmPolicy(value: unknown): value is DmPolicy {
  return typeof value === 'string' && DM_POLICY_SET.has(value);
}

export function normalizeDmPolicy(value: unknown): DmPolicy {
  return isValidDmPolicy(value) ? value : 'everyone';
}

export type DmPermissionCode =
  'allowed' | 'blocked' | 'policy_none' | 'policy_following';

export interface DmPermissionResult {
  canMessage: boolean;
  dmPolicy: DmPolicy;
  code: DmPermissionCode;
  reason: string | null;
}

export const DM_BLOCKED_REASON = '由于隐私或安全限制，暂时无法向该用户发送私信';
export const DM_POLICY_NONE_REASON = '对方已关闭私信接收，暂时无法发送私信';
export const DM_POLICY_FOLLOWING_REASON = '对方仅接收所关注用户的私信';

export function evaluateDmPermission(params: {
  dmPolicy: DmPolicy;
  recipientFollowsSender: boolean;
  isBlocked: boolean;
}): DmPermissionResult {
  const { dmPolicy, recipientFollowsSender, isBlocked } = params;
  if (isBlocked) {
    return {
      canMessage: false,
      dmPolicy,
      code: 'blocked',
      reason: DM_BLOCKED_REASON,
    };
  }
  if (dmPolicy === 'none') {
    return {
      canMessage: false,
      dmPolicy,
      code: 'policy_none',
      reason: DM_POLICY_NONE_REASON,
    };
  }
  if (dmPolicy === 'following' && !recipientFollowsSender) {
    return {
      canMessage: false,
      dmPolicy,
      code: 'policy_following',
      reason: DM_POLICY_FOLLOWING_REASON,
    };
  }
  return {
    canMessage: true,
    dmPolicy,
    code: 'allowed',
    reason: null,
  };
}

/**
 * Checks whether senderId is permitted to send a DM (or share a post via DM)
 * to recipientId, taking into account bidirectional blocks and recipient's dm_policy.
 */
export async function checkDmPermission(
  db: D1Database,
  senderId: string,
  recipientId: string,
): Promise<DmPermissionResult> {
  const [profileRes, followRes, blockRes] = await db.batch([
    db
      .prepare('SELECT dm_policy FROM user_profiles WHERE user_id = ? LIMIT 1')
      .bind(recipientId),
    db
      .prepare(
        'SELECT 1 AS ok FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1',
      )
      .bind(recipientId, senderId),
    db
      .prepare(
        `SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
         UNION ALL
         SELECT 1 AS ok FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?
         LIMIT 1`,
      )
      .bind(senderId, recipientId, recipientId, senderId),
  ]);

  const profileRow = profileRes.results?.[0] as
    | { dm_policy?: string | null }
    | undefined;
  const followRow = followRes.results?.[0] as { ok: number } | undefined;
  const blockRow = blockRes.results?.[0] as { ok: number } | undefined;

  return evaluateDmPermission({
    dmPolicy: normalizeDmPolicy(profileRow?.dm_policy),
    recipientFollowsSender: Boolean(followRow?.ok),
    isBlocked: Boolean(blockRow?.ok),
  });
}

/**
 * Batch-checks DM permission from senderId to multiple recipientIds in a single D1 batch.
 */
export async function checkDmPermissionsBatch(
  db: D1Database,
  senderId: string,
  recipientIds: string[],
): Promise<Map<string, DmPermissionResult>> {
  const result = new Map<string, DmPermissionResult>();
  if (recipientIds.length === 0) return result;

  const placeholders = recipientIds.map(() => '?').join(', ');

  const [profilesRes, followsRes, blocksRes] = await db.batch([
    db
      .prepare(
        `SELECT user_id, dm_policy FROM user_profiles WHERE user_id IN (${placeholders})`,
      )
      .bind(...recipientIds),
    db
      .prepare(
        `SELECT follower_id FROM user_follows WHERE following_id = ? AND follower_id IN (${placeholders})`,
      )
      .bind(senderId, ...recipientIds),
    db
      .prepare(
        `SELECT blocker_id, blocked_id FROM user_blocks
         WHERE (blocker_id = ? AND blocked_id IN (${placeholders}))
            OR (blocked_id = ? AND blocker_id IN (${placeholders}))`,
      )
      .bind(senderId, ...recipientIds, senderId, ...recipientIds),
  ]);

  const policyMap = new Map<string, DmPolicy>();
  for (const row of (profilesRes.results ?? []) as Array<{
    user_id: string;
    dm_policy?: string | null;
  }>) {
    policyMap.set(row.user_id, normalizeDmPolicy(row.dm_policy));
  }

  const followsSenderSet = new Set<string>();
  for (const row of (followsRes.results ?? []) as Array<{
    follower_id: string;
  }>) {
    followsSenderSet.add(row.follower_id);
  }

  const blockedSet = new Set<string>();
  for (const row of (blocksRes.results ?? []) as Array<{
    blocker_id: string;
    blocked_id: string;
  }>) {
    if (row.blocker_id === senderId) {
      blockedSet.add(row.blocked_id);
    } else if (row.blocked_id === senderId) {
      blockedSet.add(row.blocker_id);
    }
  }

  for (const recipientId of recipientIds) {
    result.set(
      recipientId,
      evaluateDmPermission({
        dmPolicy: policyMap.get(recipientId) ?? 'everyone',
        recipientFollowsSender: followsSenderSet.has(recipientId),
        isBlocked: blockedSet.has(recipientId),
      }),
    );
  }

  return result;
}
