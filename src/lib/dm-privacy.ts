import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';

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

export function isValidDmReadReceipts(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

export function normalizeDmReadReceipts(value: unknown): boolean {
  if (value === false || value === 0 || value === '0') {
    return false;
  }
  return true;
}

export function canShowDmReadReceipts(params: {
  viewerReadReceipts: boolean;
  peerReadReceipts: boolean;
}): boolean {
  return params.viewerReadReceipts && params.peerReadReceipts;
}

export function shouldEmitDmPeerReadReceipt(params: {
  readerReadReceipts: boolean;
  peerReadReceipts: boolean;
}): boolean {
  return params.readerReadReceipts && params.peerReadReceipts;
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

export interface DmPermissionPreflightResult {
  permission: DmPermissionResult;
  dmPolicy: DmPolicy;
  recipientFollowsSender: boolean;
  isBlocked: boolean;
}

export interface DmPermissionsBatchPreflightResult {
  permissions: Map<string, DmPermissionResult>;
  policyMap: Map<string, DmPolicy>;
  followsSenderSet: Set<string>;
  blockedSet: Set<string>;
}

/**
 * Builds the 3 D1 statements required to check DM permission from senderId to recipientId:
 * [0] recipient user_profiles.dm_policy
 * [1] recipient follows sender in user_follows
 * [2] bidirectional block in user_blocks
 */
export function buildDmPermissionStatements(
  db: D1Database,
  senderId: string,
  recipientId: string,
): [D1PreparedStatement, D1PreparedStatement, D1PreparedStatement] {
  return [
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
  ];
}

/**
 * Parses the 3 D1Result entries produced by `buildDmPermissionStatements`,
 * returning both the evaluated permission and the underlying dmPolicy / follow / block state.
 */
export function parseDmPermissionResults(
  results: readonly D1Result[],
): DmPermissionPreflightResult {
  const profileRow = results[0]?.results?.[0] as
    | { dm_policy?: string | null }
    | undefined;
  const followRow = results[1]?.results?.[0] as { ok: number } | undefined;
  const blockRow = results[2]?.results?.[0] as { ok: number } | undefined;

  const dmPolicy = normalizeDmPolicy(profileRow?.dm_policy);
  const recipientFollowsSender = Boolean(followRow?.ok);
  const isBlocked = Boolean(blockRow?.ok);

  return {
    permission: evaluateDmPermission({
      dmPolicy,
      recipientFollowsSender,
      isBlocked,
    }),
    dmPolicy,
    recipientFollowsSender,
    isBlocked,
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
  const results = await db.batch(
    buildDmPermissionStatements(db, senderId, recipientId),
  );
  return parseDmPermissionResults(results).permission;
}

/**
 * Builds the 3 D1 statements required to batch-check DM permissions from senderId
 * to multiple recipientIds:
 * [0] recipients user_profiles.dm_policy
 * [1] recipients following sender in user_follows
 * [2] bidirectional blocks between sender and recipients in user_blocks
 */
export function buildDmPermissionsBatchStatements(
  db: D1Database,
  senderId: string,
  recipientIds: readonly string[],
): D1PreparedStatement[] {
  if (recipientIds.length === 0) return [];
  const placeholders = recipientIds.map(() => '?').join(', ');
  return [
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
  ];
}

/**
 * Parses the 3 D1Result entries produced by `buildDmPermissionsBatchStatements`,
 * returning evaluated permissions plus the reusable policyMap and followsSenderSet.
 */
export function parseDmPermissionsBatchResults(
  senderId: string,
  recipientIds: readonly string[],
  results: readonly D1Result[],
): DmPermissionsBatchPreflightResult {
  const permissions = new Map<string, DmPermissionResult>();
  const policyMap = new Map<string, DmPolicy>();
  const followsSenderSet = new Set<string>();
  const blockedSet = new Set<string>();

  if (recipientIds.length === 0) {
    return { permissions, policyMap, followsSenderSet, blockedSet };
  }

  for (const row of (results[0]?.results ?? []) as Array<{
    user_id: string;
    dm_policy?: string | null;
  }>) {
    policyMap.set(row.user_id, normalizeDmPolicy(row.dm_policy));
  }

  for (const row of (results[1]?.results ?? []) as Array<{
    follower_id: string;
  }>) {
    followsSenderSet.add(row.follower_id);
  }

  for (const row of (results[2]?.results ?? []) as Array<{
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
    permissions.set(
      recipientId,
      evaluateDmPermission({
        dmPolicy: policyMap.get(recipientId) ?? 'everyone',
        recipientFollowsSender: followsSenderSet.has(recipientId),
        isBlocked: blockedSet.has(recipientId),
      }),
    );
  }

  return { permissions, policyMap, followsSenderSet, blockedSet };
}
