import type {
  D1Database,
  D1PreparedStatement,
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
      `SELECT request_status, muted_at
       FROM dm_conversation_states
       WHERE user_id = ? AND peer_id = ?
       LIMIT 1`,
    )
    .bind(userId, peerId)
    .first<{ request_status?: string | null; muted_at?: string | null }>();

  if (!row) {
    return {
      requestStatus: 'accepted',
      muted: false,
      mutedAt: null,
      exists: false,
    };
  }

  const mutedAt = row.muted_at ?? null;
  return {
    requestStatus: normalizeDmRequestStatus(row.request_status),
    muted: Boolean(mutedAt),
    mutedAt,
    exists: true,
  };
}

/**
 * Resolves and persists `dm_conversation_states` for sender and recipients when
 * sending direct messages or sharing posts via DM.
 *
 * Must be called BEFORE inserting the new message(s) (or passed `excludeMessageIds`)
 * so that pre-existing legacy conversations (which have prior messages in
 * `direct_messages` but no row in `dm_conversation_states`) are preserved as `accepted`.
 */
export async function syncDmConversationStatesOnSend(
  db: D1Database,
  params: {
    senderId: string;
    recipientIds: readonly string[];
    nowIso: string;
    excludeMessageIds?: readonly string[];
  },
): Promise<DmSendConversationStateOutcome> {
  const { senderId, nowIso, excludeMessageIds = [] } = params;
  const uniqueRecipientIds = Array.from(
    new Set(params.recipientIds.filter((id) => id && id !== senderId)),
  );
  const recipients = new Map<
    string,
    { requestStatus: DmRequestStatus; isMuted: boolean }
  >();
  if (uniqueRecipientIds.length === 0) {
    return { senderMuted: false, recipients };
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

  const [
    existingRecipientStatesRes,
    existingSenderStatesRes,
    profilesRes,
    followsRes,
    priorMessagesRes,
  ] = await db.batch([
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
    db
      .prepare(
        `SELECT DISTINCT conversation_key
         FROM direct_messages
         WHERE conversation_key IN (${convKeyPlaceholders})${excludeClause}`,
      )
      .bind(...convKeys, ...excludeMessageIds),
  ]);

  const recipientStateMap = new Map<
    string,
    { requestStatus: DmRequestStatus; mutedAt: string | null }
  >();
  for (const row of (existingRecipientStatesRes.results ?? []) as Array<{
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
  for (const row of (existingSenderStatesRes.results ?? []) as Array<{
    peer_id: string;
    muted_at?: string | null;
  }>) {
    senderMutedMap.set(row.peer_id, Boolean(row.muted_at));
  }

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

  const priorConvKeySet = new Set<string>();
  for (const row of (priorMessagesRes.results ?? []) as Array<{
    conversation_key: string;
  }>) {
    priorConvKeySet.add(row.conversation_key);
  }

  const writeStatements: D1PreparedStatement[] = [];

  for (const recipientId of uniqueRecipientIds) {
    // Sender's own state always becomes 'accepted' (preserving sender's muted_at)
    writeStatements.push(
      db
        .prepare(
          `INSERT INTO dm_conversation_states (user_id, peer_id, request_status, muted_at, updated_at)
           VALUES (?, ?, 'accepted', NULL, ?)
           ON CONFLICT(user_id, peer_id) DO UPDATE SET
             request_status = 'accepted',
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

  if (writeStatements.length > 0) {
    await db.batch(writeStatements);
  }

  const firstRecipientId = uniqueRecipientIds[0];
  return {
    senderMuted: firstRecipientId
      ? Boolean(senderMutedMap.get(firstRecipientId))
      : false,
    recipients,
  };
}
