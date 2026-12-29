import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
} from '@cloudflare/workers-types';
import {
  type DmRequestStatus,
  normalizeDmRequestStatus,
} from '../../shared/dm';
import { type DmPolicy, normalizeDmPolicy } from './dm-privacy';

export interface DmConversationStateRecord {
  requestStatus: DmRequestStatus;
  muted: boolean;
  mutedAt: string | null;
  clearedAt: string | null;
  markedUnread: boolean;
  markedUnreadAt: string | null;
  exists: boolean;
}

export interface DmSendConversationStateOutcome {
  senderMuted: boolean;
  recipients: Map<
    string,
    {
      requestStatus: DmRequestStatus;
      isMuted: boolean;
    }
  >;
}

function buildConversationKeyLocal(userA: string, userB: string): string {
  return userA < userB ? `${userA}:${userB}` : `${userB}:${userA}`;
}

export function buildDmRequestCountStatement(
  db: D1Database,
  userId: string,
): D1PreparedStatement {
  return db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM dm_conversation_states dcs
       WHERE dcs.user_id = ?
         AND dcs.request_status = 'request'
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE ub.blocker_id = dcs.user_id AND ub.blocked_id = dcs.peer_id
         )
         AND EXISTS (
           SELECT 1 FROM direct_messages dm
           WHERE dm.receiver_id = dcs.user_id
             AND dm.sender_id = dcs.peer_id
             AND dm.deleted_by_receiver = 0
         )`,
    )
    .bind(userId);
}

export function buildDmRequestCountsBatchStatement(
  db: D1Database,
  userIds: readonly string[],
): D1PreparedStatement {
  const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueUserIds.length === 0) {
    return db.prepare("SELECT '' AS user_id, 0 AS cnt WHERE 0");
  }
  const placeholders = uniqueUserIds.map(() => '?').join(', ');
  return db
    .prepare(
      `SELECT dcs.user_id AS user_id, COUNT(*) AS cnt
       FROM dm_conversation_states dcs
       WHERE dcs.user_id IN (${placeholders})
         AND dcs.request_status = 'request'
         AND NOT EXISTS (
           SELECT 1 FROM user_blocks ub
           WHERE ub.blocker_id = dcs.user_id AND ub.blocked_id = dcs.peer_id
         )
         AND EXISTS (
           SELECT 1 FROM direct_messages dm
           WHERE dm.receiver_id = dcs.user_id
             AND dm.sender_id = dcs.peer_id
             AND dm.deleted_by_receiver = 0
         )
       GROUP BY dcs.user_id`,
    )
    .bind(...uniqueUserIds);
}

export function parseUserCountResultMap(
  result: D1Result | undefined,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of (result?.results ?? []) as Array<{
    user_id: string;
    cnt: number;
  }>) {
    map.set(row.user_id, Number(row.cnt ?? 0));
  }
  return map;
}

export async function getDmRequestCount(
  db: D1Database,
  userId: string,
): Promise<number> {
  const row = await buildDmRequestCountStatement(db, userId).first<{
    cnt: number;
  }>();
  return Number(row?.cnt ?? 0);
}

export async function getDmConversationState(
  db: D1Database,
  userId: string,
  peerId: string,
): Promise<DmConversationStateRecord> {
  const row = await db
    .prepare(
      `SELECT request_status, muted_at, cleared_at, marked_unread_at
       FROM dm_conversation_states
       WHERE user_id = ? AND peer_id = ?
       LIMIT 1`,
    )
    .bind(userId, peerId)
    .first<{
      request_status?: string | null;
      muted_at?: string | null;
      cleared_at?: string | null;
      marked_unread_at?: string | null;
    }>();

  if (!row) {
    return {
      requestStatus: 'accepted',
      muted: false,
      mutedAt: null,
      clearedAt: null,
      markedUnread: false,
      markedUnreadAt: null,
      exists: false,
    };
  }

  const mutedAt = row.muted_at ?? null;
  const clearedAt = row.cleared_at ?? null;
  const markedUnreadAt = row.marked_unread_at ?? null;
  return {
    requestStatus: normalizeDmRequestStatus(row.request_status),
    muted: Boolean(mutedAt),
    mutedAt,
    clearedAt,
    markedUnread: Boolean(markedUnreadAt),
    markedUnreadAt,
    exists: true,
  };
}

export interface DmConversationStatePreflightPlan {
  uniqueRecipientIds: string[];
  statements: D1PreparedStatement[];
  includeProfilesAndFollows: boolean;
}

/**
 * Builds the preflight read statements needed to compute `dm_conversation_states`
 * transitions prior to inserting new direct messages.
 *
 * Statement order:
 *   [0] existing recipient states in dm_conversation_states
 *   [1] existing sender states in dm_conversation_states
 *   [2] pre-existing conversation keys in direct_messages
 *   [3] (only when includeProfilesAndFollows=true) user_profiles.dm_policy
 *   [4] (only when includeProfilesAndFollows=true) user_follows (recipients following sender)
 *
 * When callers have already queried `user_profiles` and `user_follows` during DM permission
 * preflight, pass `includeProfilesAndFollows: false` and supply `policyMap` / `followsSenderSet`
 * to `prepareDmConversationStateWrites` to avoid duplicate queries.
 */
export function buildDmConversationStatePreflightStatements(
  db: D1Database,
  params: {
    senderId: string;
    recipientIds: readonly string[];
    excludeMessageIds?: readonly string[];
    includeProfilesAndFollows?: boolean;
  },
): DmConversationStatePreflightPlan {
  const {
    senderId,
    excludeMessageIds = [],
    includeProfilesAndFollows = false,
  } = params;
  const uniqueRecipientIds = Array.from(
    new Set(params.recipientIds.filter((id) => id && id !== senderId)),
  );
  if (uniqueRecipientIds.length === 0) {
    return {
      uniqueRecipientIds,
      statements: [],
      includeProfilesAndFollows,
    };
  }

  const placeholders = uniqueRecipientIds.map(() => '?').join(', ');
  const convKeys = uniqueRecipientIds.map((rid) =>
    buildConversationKeyLocal(senderId, rid),
  );
  const convKeyPlaceholders = convKeys.map(() => '?').join(', ');

  const excludeClause =
    excludeMessageIds.length > 0
      ? ` AND id NOT IN (${excludeMessageIds.map(() => '?').join(', ')})`
      : '';

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `SELECT user_id, request_status, muted_at
         FROM dm_conversation_states
         WHERE peer_id = ? AND user_id IN (${placeholders})`,
      )
      .bind(senderId, ...uniqueRecipientIds),
    db
      .prepare(
        `SELECT peer_id, muted_at
         FROM dm_conversation_states
         WHERE user_id = ? AND peer_id IN (${placeholders})`,
      )
      .bind(senderId, ...uniqueRecipientIds),
    db
      .prepare(
        `SELECT DISTINCT conversation_key
         FROM direct_messages
         WHERE conversation_key IN (${convKeyPlaceholders})${excludeClause}`,
      )
      .bind(...convKeys, ...excludeMessageIds),
  ];

  if (includeProfilesAndFollows) {
    statements.push(
      db
        .prepare(
          `SELECT user_id, dm_policy
           FROM user_profiles
           WHERE user_id IN (${placeholders})`,
        )
        .bind(...uniqueRecipientIds),
      db
        .prepare(
          `SELECT follower_id
           FROM user_follows
           WHERE following_id = ? AND follower_id IN (${placeholders})`,
        )
        .bind(senderId, ...uniqueRecipientIds),
    );
  }

  return {
    uniqueRecipientIds,
    statements,
    includeProfilesAndFollows,
  };
}

/**
 * Computes the next `dm_conversation_states` outcome and returns the D1 write statements
 * so callers can batch them atomically with message inserts.
 */
export function prepareDmConversationStateWrites(
  db: D1Database,
  params: {
    senderId: string;
    uniqueRecipientIds: readonly string[];
    nowIso: string;
    preflightResults: readonly D1Result[];
    policyMap?: ReadonlyMap<string, DmPolicy>;
    followsSenderSet?: ReadonlySet<string>;
  },
): {
  writeStatements: D1PreparedStatement[];
  outcome: DmSendConversationStateOutcome;
} {
  const { senderId, uniqueRecipientIds, nowIso, preflightResults } = params;
  const recipients = new Map<
    string,
    { requestStatus: DmRequestStatus; isMuted: boolean }
  >();
  if (uniqueRecipientIds.length === 0) {
    return {
      writeStatements: [],
      outcome: { senderMuted: false, recipients },
    };
  }

  const recipientStateMap = new Map<
    string,
    { requestStatus: DmRequestStatus; mutedAt: string | null }
  >();
  for (const row of (preflightResults[0]?.results ?? []) as Array<{
    user_id: string;
    request_status?: string | null;
    muted_at?: string | null;
  }>) {
    recipientStateMap.set(row.user_id, {
      requestStatus: normalizeDmRequestStatus(row.request_status),
      mutedAt: row.muted_at ?? null,
    });
  }

  const senderMutedMap = new Map<string, boolean>();
  for (const row of (preflightResults[1]?.results ?? []) as Array<{
    peer_id: string;
    muted_at?: string | null;
  }>) {
    senderMutedMap.set(row.peer_id, Boolean(row.muted_at));
  }

  const priorConvKeySet = new Set<string>();
  for (const row of (preflightResults[2]?.results ?? []) as Array<{
    conversation_key: string;
  }>) {
    priorConvKeySet.add(row.conversation_key);
  }

  let policyMap: ReadonlyMap<string, DmPolicy>;
  if (params.policyMap) {
    policyMap = params.policyMap;
  } else {
    const parsedPolicyMap = new Map<string, DmPolicy>();
    for (const row of (preflightResults[3]?.results ?? []) as Array<{
      user_id: string;
      dm_policy?: string | null;
    }>) {
      parsedPolicyMap.set(row.user_id, normalizeDmPolicy(row.dm_policy));
    }
    policyMap = parsedPolicyMap;
  }

  let followsSenderSet: ReadonlySet<string>;
  if (params.followsSenderSet) {
    followsSenderSet = params.followsSenderSet;
  } else {
    const parsedFollowsSet = new Set<string>();
    for (const row of (preflightResults[4]?.results ?? []) as Array<{
      follower_id: string;
    }>) {
      parsedFollowsSet.add(row.follower_id);
    }
    followsSenderSet = parsedFollowsSet;
  }

  const writeStatements: D1PreparedStatement[] = [];

  for (const recipientId of uniqueRecipientIds) {
    // Sender's own state always becomes 'accepted' (preserving sender's muted_at) and clears manual unread
    writeStatements.push(
      db
        .prepare(
          `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, marked_unread_at, updated_at)
           VALUES (?, ?, 'accepted', NULL, NULL, ?)
           ON CONFLICT(user_id, peer_id) DO UPDATE SET
             request_status = 'accepted',
             marked_unread_at = NULL,
             updated_at = excluded.updated_at`,
        )
        .bind(senderId, recipientId, nowIso),
    );

    const existing = recipientStateMap.get(recipientId);
    if (existing) {
      // Preserve existing accepted / request / declined status
      if (existing.requestStatus !== 'declined') {
        writeStatements.push(
          db
            .prepare(
              `UPDATE dm_conversation_states
               SET updated_at = ?
               WHERE user_id = ? AND peer_id = ?`,
            )
            .bind(nowIso, recipientId, senderId),
        );
      }
      recipients.set(recipientId, {
        requestStatus: existing.requestStatus,
        isMuted: Boolean(existing.mutedAt),
      });
    } else {
      const dmPolicy = policyMap.get(recipientId) ?? 'everyone';
      const recipientFollowsSender = followsSenderSet.has(recipientId);
      const convKey = buildConversationKeyLocal(senderId, recipientId);
      const hasPriorConversationHistory = priorConvKeySet.has(convKey);

      const nextStatus: DmRequestStatus =
        dmPolicy === 'everyone' &&
        !recipientFollowsSender &&
        !hasPriorConversationHistory
          ? 'request'
          : 'accepted';

      writeStatements.push(
        db
          .prepare(
            `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, updated_at)
             VALUES (?, ?, ?, NULL, ?)
             ON CONFLICT(user_id, peer_id) DO NOTHING`,
          )
          .bind(recipientId, senderId, nextStatus, nowIso),
      );
      recipients.set(recipientId, {
        requestStatus: nextStatus,
        isMuted: false,
      });
    }
  }

  const firstRecipientId = uniqueRecipientIds[0];
  return {
    writeStatements,
    outcome: {
      senderMuted: firstRecipientId
        ? Boolean(senderMutedMap.get(firstRecipientId))
        : false,
      recipients,
    },
  };
}
