import type { PostSelfLabel } from '../../shared/display-preferences';
import type {
  DmReadAllBox,
  DmReplyToSummary,
  DmRequestStatus,
} from '../../shared/dm';
import { PRESENCE_REGISTRY_DO_NAME } from '../realtime/presence';
import type { Bindings } from '../types';

export const DEFAULT_SINGLE_PUBLISH_REALTIME_PUSH_BUDGET = 40;
export const DEFAULT_SCHEDULED_BATCH_REALTIME_PUSH_BUDGET = 200;

export interface SharedPostAuthorSummary {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  isOfficial: boolean;
  officialBadge?: string;
  isBot?: boolean;
}

export interface SharedPostSummary {
  id: string;
  unavailable: boolean;
  contentPreview: string;
  imageUrl: string;
  contentWarning?: string;
  selfLabels?: PostSelfLabel[];
  isSensitive?: boolean;
  author: SharedPostAuthorSummary | null;
  createdAt: string | null;
}

export interface DmReactionItem {
  emoji: string;
  count: number;
  reactedByMe: boolean;
}

export interface RealtimeUnreadByType {
  comment: number;
  like: number;
  follow: number;
  follow_request: number;
  mention: number;
  repost: number;
  quote: number;
  new_post: number;
  poll: number;
  post_edit: number;
  report_resolved: number;
  security_new_device_login: number;
}

export type RealtimeServerEvent =
  | {
      type: 'notification:new';
      notification: unknown;
      unreadCount?: number;
      unreadByType?: RealtimeUnreadByType;
      unreadDelta?: number;
      syncUnread?: boolean;
    }
  | {
      type: 'notification:read';
      unreadCount: number;
      unreadByType?: RealtimeUnreadByType;
      ids?: string[];
      groupKey?: string;
      all?: boolean;
      category?:
        | 'comment'
        | 'like'
        | 'follow'
        | 'follow_request'
        | 'mention'
        | 'repost'
        | 'quote'
        | 'new_post'
        | 'poll'
        | 'post_edit'
        | 'report_resolved'
        | 'security_new_device_login';
    }
  | {
      type: 'notification:unread';
      unreadCount: number;
      unreadByType?: RealtimeUnreadByType;
      ids?: string[];
      groupKey?: string;
    }
  | {
      type: 'notification:deleted';
      unreadCount: number;
      unreadByType?: RealtimeUnreadByType;
      id?: string;
      groupKey?: string;
      all?: boolean;
      unreadOnly?: boolean;
      category?:
        | 'comment'
        | 'like'
        | 'follow'
        | 'follow_request'
        | 'mention'
        | 'repost'
        | 'quote'
        | 'new_post'
        | 'poll'
        | 'post_edit'
        | 'report_resolved'
        | 'security_new_device_login';
    }
  | {
      type: 'dm:new';
      message: {
        id: string;
        conversationKey: string;
        senderId: string;
        receiverId: string;
        content: string;
        images?: string[];
        sharedPost?: SharedPostSummary | null;
        replyToMessageId?: string | null;
        replyTo?: DmReplyToSummary | null;
        recalledAt?: string | null;
        reactions?: DmReactionItem[];
        isRead: boolean;
        createdAt: string;
      };
      sender: {
        id: string;
        nickname: string;
        avatarSeed: string;
        avatarUrl: string;
        bio: string;
      };
      receiverId: string;
      totalUnread: number;
      requestStatus?: DmRequestStatus;
      isMuted?: boolean;
      requestCount?: number;
    }
  | {
      type: 'dm:state_updated';
      peerId: string;
      requestStatus: DmRequestStatus;
      muted: boolean;
      left?: boolean;
      totalUnread: number;
      requestCount: number;
    }
  | { type: 'dm:read'; peerId: string; totalUnread: number }
  | {
      type: 'dm:unread';
      peerId: string;
      markedUnreadAt: string;
      totalUnread: number;
    }
  | {
      type: 'dm:read_all';
      box: DmReadAllBox;
      totalUnread: number;
    }
  | {
      type: 'dm:peer_read';
      peerId: string;
      readAt: string;
    }
  | {
      type: 'dm:reaction';
      peerId: string;
      messageId: string;
      reactions: DmReactionItem[];
    }
  | {
      type: 'dm:recalled';
      peerId: string;
      messageId: string;
      recalledAt: string;
      totalUnread: number;
    };

export interface RealtimePushBudgetStats {
  scope: string;
  maxSubrequests: number;
  usedSubrequests: number;
  remainingSubrequests: number;
  presenceLookupSubrequests: number;
  pushAttempted: number;
  pushSucceeded: number;
  pushFailed: number;
  skippedOffline: number;
  skippedBudgetExhausted: number;
}

export type PresenceSnapshotState = Set<string> | 'truncated' | null;

function parseBudgetLimit(
  raw: string | number | undefined,
  fallback: number,
): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return Math.floor(raw);
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const parsed = Number(raw.trim());
    if (Number.isFinite(parsed) && parsed >= 0) {
      return Math.floor(parsed);
    }
  }
  return fallback;
}

/**
 * Shared subrequest budget tracker for real-time Durable Object operations
 * within a single Worker invocation (normal publish or 5-minute scheduled Cron batch).
 * Also caches a single online-presence snapshot across concurrent tasks in the same batch.
 */
export class RealtimePushBudget {
  readonly scope: string;
  readonly maxSubrequests: number;
  private usedSubrequests = 0;
  private presenceLookupSubrequests = 0;
  private pushAttempted = 0;
  private pushSucceeded = 0;
  private pushFailed = 0;
  private skippedOffline = 0;
  private skippedBudgetExhausted = 0;
  private presenceSnapshotLoaded = false;
  private presenceSnapshot: PresenceSnapshotState = null;
  private presenceSnapshotInFlight: Promise<PresenceSnapshotState> | null =
    null;

  constructor(options: { scope: string; maxSubrequests: number }) {
    this.scope = options.scope;
    this.maxSubrequests = Math.max(0, Math.floor(options.maxSubrequests));
  }

  remaining(): number {
    return Math.max(0, this.maxSubrequests - this.usedSubrequests);
  }

  tryConsume(count = 1): boolean {
    const needed = Math.max(1, Math.floor(count));
    if (this.usedSubrequests + needed > this.maxSubrequests) {
      return false;
    }
    this.usedSubrequests += needed;
    return true;
  }

  recordPresenceLookup(): void {
    this.presenceLookupSubrequests += 1;
  }

  recordPushAttempt(): void {
    this.pushAttempted += 1;
  }

  recordPushSuccess(): void {
    this.pushSucceeded += 1;
  }

  recordPushFailure(): void {
    this.pushFailed += 1;
  }

  recordSkippedOffline(count = 1): void {
    if (count > 0) {
      this.skippedOffline += count;
    }
  }

  recordSkippedBudget(count = 1): void {
    if (count > 0) {
      this.skippedBudgetExhausted += count;
    }
  }

  async getOrLoadPresenceSnapshot(
    loader: () => Promise<PresenceSnapshotState>,
  ): Promise<PresenceSnapshotState> {
    if (this.presenceSnapshotLoaded) {
      return this.presenceSnapshot;
    }
    if (!this.presenceSnapshotInFlight) {
      this.presenceSnapshotInFlight = loader()
        .then((snapshot) => {
          this.presenceSnapshot = snapshot;
          this.presenceSnapshotLoaded = true;
          return snapshot;
        })
        .catch(() => {
          this.presenceSnapshot = null;
          this.presenceSnapshotLoaded = true;
          return null;
        })
        .finally(() => {
          this.presenceSnapshotInFlight = null;
        });
    }
    return this.presenceSnapshotInFlight;
  }

  getStats(): RealtimePushBudgetStats {
    return {
      scope: this.scope,
      maxSubrequests: this.maxSubrequests,
      usedSubrequests: this.usedSubrequests,
      remainingSubrequests: this.remaining(),
      presenceLookupSubrequests: this.presenceLookupSubrequests,
      pushAttempted: this.pushAttempted,
      pushSucceeded: this.pushSucceeded,
      pushFailed: this.pushFailed,
      skippedOffline: this.skippedOffline,
      skippedBudgetExhausted: this.skippedBudgetExhausted,
    };
  }
}

export function createSinglePublishRealtimeBudget(
  env?: Pick<Bindings, 'REALTIME_PUSH_BUDGET_SINGLE'>,
  scope = 'post-publish',
): RealtimePushBudget {
  return new RealtimePushBudget({
    scope,
    maxSubrequests: parseBudgetLimit(
      env?.REALTIME_PUSH_BUDGET_SINGLE,
      DEFAULT_SINGLE_PUBLISH_REALTIME_PUSH_BUDGET,
    ),
  });
}

export function createScheduledBatchRealtimeBudget(
  env?: Pick<Bindings, 'REALTIME_PUSH_BUDGET_SCHEDULED'>,
  options?: { scope?: string; maxSubrequests?: number },
): RealtimePushBudget {
  const maxSubrequests =
    typeof options?.maxSubrequests === 'number' &&
    Number.isFinite(options.maxSubrequests) &&
    options.maxSubrequests >= 0
      ? Math.floor(options.maxSubrequests)
      : parseBudgetLimit(
          env?.REALTIME_PUSH_BUDGET_SCHEDULED,
          DEFAULT_SCHEDULED_BATCH_REALTIME_PUSH_BUDGET,
        );
  return new RealtimePushBudget({
    scope: options?.scope ?? 'scheduled-posts-batch',
    maxSubrequests,
  });
}

export interface ResolveOnlineUserIdsOptions {
  budget?: RealtimePushBudget;
  nowMs?: number;
  source?: string;
}

export interface ResolveOnlineUserIdsResult {
  onlineUserIds: Set<string>;
  budgetExhausted: boolean;
}

/**
 * Resolves which user IDs in `candidateUserIds` currently hold an active
 * WebSocket session in `UserRealtimeHub`'s presence registry.
 * - Uses a shared presence snapshot cached on `budget` when available so
 *   all batches/posts in a single invocation pay at most 1 DO lookup.
 * - Falls back to batch `POST /presence/query` when the snapshot is truncated.
 * - Returns an empty set without calling Durable Objects when budget is exhausted.
 */
export async function resolveOnlineUserIds(
  env: Pick<Bindings, 'USER_REALTIME'>,
  candidateUserIds: readonly string[],
  options?: ResolveOnlineUserIdsOptions,
): Promise<ResolveOnlineUserIdsResult> {
  const realtimeNamespace = env.USER_REALTIME;
  const onlineUserIds = new Set<string>();
  if (!realtimeNamespace || candidateUserIds.length === 0) {
    return { onlineUserIds, budgetExhausted: false };
  }

  const budget = options?.budget;
  const nowMs = options?.nowMs ?? Date.now();
  const source = options?.source ?? 'realtime-presence';

  const loadSnapshot = async (): Promise<PresenceSnapshotState> => {
    if (budget && !budget.tryConsume(1)) {
      return null;
    }
    budget?.recordPresenceLookup();
    try {
      const registryId = realtimeNamespace.idFromName(
        PRESENCE_REGISTRY_DO_NAME,
      );
      const stub = realtimeNamespace.get(registryId);
      const res = await stub.fetch(
        `https://realtime.internal/presence/snapshot?nowMs=${encodeURIComponent(String(nowMs))}`,
        { method: 'GET' },
      );
      if (!res.ok) {
        console.warn(
          JSON.stringify({
            event: 'realtime_presence_snapshot_failed',
            source,
            status: res.status,
          }),
        );
        return null;
      }
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        truncated?: boolean;
        onlineUserIds?: unknown;
      } | null;
      if (!data?.ok) {
        return null;
      }
      if (data.truncated) {
        return 'truncated';
      }
      if (!Array.isArray(data.onlineUserIds)) {
        return null;
      }
      return new Set(
        data.onlineUserIds.filter((id): id is string => typeof id === 'string'),
      );
    } catch (err) {
      console.warn(
        JSON.stringify({
          event: 'realtime_presence_snapshot_error',
          source,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      return null;
    }
  };

  if (budget) {
    const snapshot = await budget.getOrLoadPresenceSnapshot(loadSnapshot);
    if (snapshot instanceof Set) {
      for (const uid of candidateUserIds) {
        if (snapshot.has(uid)) {
          onlineUserIds.add(uid);
        }
      }
      return { onlineUserIds, budgetExhausted: false };
    }
    if (snapshot === null) {
      return {
        onlineUserIds,
        budgetExhausted: budget.remaining() <= 0,
      };
    }
    // snapshot === 'truncated' -> fall through to batch /presence/query
  } else {
    const snapshot = await loadSnapshot();
    if (snapshot instanceof Set) {
      for (const uid of candidateUserIds) {
        if (snapshot.has(uid)) {
          onlineUserIds.add(uid);
        }
      }
      return { onlineUserIds, budgetExhausted: false };
    }
    if (snapshot === null) {
      return { onlineUserIds, budgetExhausted: false };
    }
  }

  if (budget && !budget.tryConsume(1)) {
    return { onlineUserIds, budgetExhausted: true };
  }
  budget?.recordPresenceLookup();

  try {
    const registryId = realtimeNamespace.idFromName(PRESENCE_REGISTRY_DO_NAME);
    const stub = realtimeNamespace.get(registryId);
    const res = await stub.fetch('https://realtime.internal/presence/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userIds: candidateUserIds,
        nowMs,
      }),
    });
    if (!res.ok) {
      console.warn(
        JSON.stringify({
          event: 'realtime_presence_query_failed',
          source,
          status: res.status,
          candidateCount: candidateUserIds.length,
        }),
      );
      return { onlineUserIds, budgetExhausted: false };
    }
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      onlineUserIds?: unknown;
    } | null;
    if (data?.ok && Array.isArray(data.onlineUserIds)) {
      for (const uid of data.onlineUserIds) {
        if (typeof uid === 'string') {
          onlineUserIds.add(uid);
        }
      }
    }
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: 'realtime_presence_query_error',
        source,
        candidateCount: candidateUserIds.length,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }

  return { onlineUserIds, budgetExhausted: false };
}

export interface PushUserEventOptions {
  budget?: RealtimePushBudget;
  budgetAlreadyConsumed?: boolean;
  source?: string;
}

export interface PushUserEventResult {
  ok: boolean;
  delivered?: number;
  skippedReason?: 'no_binding' | 'budget_exhausted';
  error?: string;
}

/**
 * Push a real-time event to a specific user's Durable Object hub and return
 * a structured outcome (including budget-exhaustion skip and transport errors).
 */
export async function pushUserEventWithResult(
  env: Pick<Bindings, 'USER_REALTIME'>,
  userId: string,
  event: RealtimeServerEvent,
  options?: PushUserEventOptions,
): Promise<PushUserEventResult> {
  if (!env.USER_REALTIME || !userId) {
    return { ok: false, skippedReason: 'no_binding' };
  }

  const budget = options?.budget;
  if (budget && !options?.budgetAlreadyConsumed) {
    if (!budget.tryConsume(1)) {
      budget.recordSkippedBudget(1);
      return { ok: false, skippedReason: 'budget_exhausted' };
    }
  }

  budget?.recordPushAttempt();

  try {
    const id = env.USER_REALTIME.idFromName(userId);
    const stub = env.USER_REALTIME.get(id);
    const res = await stub.fetch(
      `https://realtime.internal/push?userId=${encodeURIComponent(userId)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event),
      },
    );
    if (!res.ok) {
      budget?.recordPushFailure();
      const errMsg = `HTTP ${res.status}`;
      console.warn(
        JSON.stringify({
          event: 'realtime_push_failed',
          source: options?.source ?? 'push-user-event',
          userId,
          eventType: event.type,
          status: res.status,
        }),
      );
      return { ok: false, error: errMsg };
    }
    const data = (await res.json().catch(() => null)) as {
      delivered?: unknown;
    } | null;
    const delivered =
      typeof data?.delivered === 'number' && Number.isFinite(data.delivered)
        ? data.delivered
        : undefined;
    budget?.recordPushSuccess();
    return { ok: true, delivered };
  } catch (err) {
    budget?.recordPushFailure();
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(
      JSON.stringify({
        event: 'realtime_push_error',
        source: options?.source ?? 'push-user-event',
        userId,
        eventType: event.type,
        error: errorMessage,
      }),
    );
    return { ok: false, error: errorMessage };
  }
}

/**
 * Push a real-time event to a specific user's Durable Object hub.
 * Respects optional shared `RealtimePushBudget` and swallows transport errors
 * (after structured logging) so REST/Cron mutations remain resilient.
 */
export async function pushUserEvent(
  env: Pick<Bindings, 'USER_REALTIME'>,
  userId: string,
  event: RealtimeServerEvent,
  options?: PushUserEventOptions,
): Promise<void> {
  await pushUserEventWithResult(env, userId, event, options);
}
