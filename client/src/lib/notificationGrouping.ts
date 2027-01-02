export type NotificationGroupType =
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

export interface NotificationActorLike {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl?: string;
  bio?: string;
  latestCreatedAt?: string;
}

export interface NotificationItemLike {
  id: string;
  groupKey?: string;
  type: NotificationGroupType;
  isRead: boolean;
  contentPreview: string;
  createdAt: string;
  latestCreatedAt?: string;
  filteredReason?: string | null;
  actor: NotificationActorLike;
  actors?: NotificationActorLike[];
  actorCount?: number;
  notificationCount?: number;
  notificationIds?: string[];
  hasMoreActors?: boolean;
  post: { id: string } | null;
  commentId?: string | null;
}

export const FOLLOW_REQUEST_APPROVED_PREVIEW = '通过了你的关注申请';
export const INLINE_ACTORS_LIMIT = 5;
const MAX_TRACKED_NOTIFICATION_IDS = 20;

export function computeClientNotificationGroupKey(
  item: Pick<
    NotificationItemLike,
    | 'id'
    | 'groupKey'
    | 'type'
    | 'post'
    | 'commentId'
    | 'contentPreview'
    | 'createdAt'
    | 'filteredReason'
  >,
): string {
  if (item.filteredReason) return `single:${item.id}`;
  if (item.groupKey) return item.groupKey;
  if (item.type === 'like' && item.post?.id && item.commentId) {
    return `comment_like:${item.post.id}:${item.commentId}`;
  }
  if (
    (item.type === 'like' || item.type === 'repost' || item.type === 'quote') &&
    item.post?.id
  ) {
    return `${item.type}:${item.post.id}`;
  }
  if (
    item.type === 'follow' &&
    item.contentPreview !== FOLLOW_REQUEST_APPROVED_PREVIEW
  ) {
    const day = item.createdAt.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      return `follow:${day}`;
    }
  }
  return `single:${item.id}`;
}

export function getNotificationItemKey(item: NotificationItemLike): string {
  return computeClientNotificationGroupKey(item);
}

export function isGroupableNotificationKey(groupKey: string): boolean {
  return !groupKey.startsWith('single:');
}

export function isGroupedNotificationCard(item: NotificationItemLike): boolean {
  return (item.actorCount ?? item.actors?.length ?? 1) > 1;
}

export function getNotificationInlineActors<T extends NotificationItemLike>(
  item: T,
): T['actor'][] {
  if (item.actors && item.actors.length > 0) {
    return item.actors as T['actor'][];
  }
  return [item.actor];
}

export function formatGroupedActorsHeadline(
  actors: ReadonlyArray<Pick<NotificationActorLike, 'nickname'>>,
  actorCount: number,
): string {
  const first = actors[0]?.nickname ?? '';
  const second = actors[1]?.nickname ?? '';
  if (actorCount <= 1 || actors.length <= 1) {
    return first;
  }
  if (actorCount === 2 && second) {
    return `${first}、${second}`;
  }
  if (second) {
    return `${first}、${second} 等 ${actorCount} 人`;
  }
  return `${first} 等 ${actorCount} 人`;
}

/**
 * Merges an incoming real-time `notification:new` item into the current list.
 * - If a matching groupable card already exists, merges in-place and moves it to the top.
 * - Otherwise prepends a normalized card.
 */
export function mergeIncomingNotification<T extends NotificationItemLike>(
  existingList: T[],
  incoming: T,
): { items: T[]; mergedIntoExisting: boolean; groupKey: string } {
  const groupKey = computeClientNotificationGroupKey(incoming);
  const incomingActors = getNotificationInlineActors(incoming);
  const incomingPrimaryActor = incoming.actor;
  const incomingTimestamp = incoming.latestCreatedAt ?? incoming.createdAt;
  const incomingIds =
    incoming.notificationIds && incoming.notificationIds.length > 0
      ? incoming.notificationIds
      : [incoming.id];

  const existingIndex = existingList.findIndex(
    (item) => getNotificationItemKey(item) === groupKey,
  );

  if (existingIndex === -1) {
    const normalized: T = {
      ...incoming,
      groupKey,
      latestCreatedAt: incomingTimestamp,
      actors: incomingActors.slice(0, INLINE_ACTORS_LIMIT),
      actorCount: Math.max(incoming.actorCount ?? 1, incomingActors.length),
      notificationCount: Math.max(
        incoming.notificationCount ?? 1,
        incomingIds.length,
      ),
      notificationIds: incomingIds.slice(0, MAX_TRACKED_NOTIFICATION_IDS),
      hasMoreActors:
        incoming.hasMoreActors ??
        Math.max(incoming.actorCount ?? 1, incomingActors.length) >
          Math.min(incomingActors.length, INLINE_ACTORS_LIMIT),
    };
    return {
      items: [normalized, ...existingList],
      mergedIntoExisting: false,
      groupKey,
    };
  }

  const existing = existingList[existingIndex];
  const rest = existingList.filter((_, idx) => idx !== existingIndex);

  if (!isGroupableNotificationKey(groupKey)) {
    const updatedSingle: T = {
      ...existing,
      ...incoming,
      groupKey,
      latestCreatedAt: incomingTimestamp,
    };
    return {
      items: [updatedSingle, ...rest],
      mergedIntoExisting: true,
      groupKey,
    };
  }

  const prevActors = getNotificationInlineActors(existing);
  const actorAlreadyVisible = prevActors.some(
    (a) => a.id === incomingPrimaryActor.id,
  );
  const dedupedActors = [
    incomingPrimaryActor,
    ...prevActors.filter((a) => a.id !== incomingPrimaryActor.id),
  ].slice(0, INLINE_ACTORS_LIMIT);

  const prevActorCount = Math.max(existing.actorCount ?? 1, prevActors.length);
  const nextActorCount = actorAlreadyVisible
    ? prevActorCount
    : prevActorCount + 1;

  const prevIds =
    existing.notificationIds && existing.notificationIds.length > 0
      ? existing.notificationIds
      : [existing.id];
  const idAlreadyTracked = prevIds.includes(incoming.id);
  const mergedIds = Array.from(new Set([...incomingIds, ...prevIds])).slice(
    0,
    MAX_TRACKED_NOTIFICATION_IDS,
  );
  const prevNotifCount = Math.max(
    existing.notificationCount ?? prevActorCount,
    prevIds.length,
  );
  const nextNotifCount = idAlreadyTracked ? prevNotifCount : prevNotifCount + 1;

  const merged: T = {
    ...existing,
    id: incoming.id,
    groupKey,
    isRead: false,
    createdAt: incomingTimestamp,
    latestCreatedAt: incomingTimestamp,
    contentPreview: incoming.contentPreview || existing.contentPreview,
    actor: incomingPrimaryActor,
    actors: dedupedActors,
    actorCount: nextActorCount,
    notificationCount: nextNotifCount,
    notificationIds: mergedIds,
    hasMoreActors: nextActorCount > dedupedActors.length,
    post: incoming.post ?? existing.post,
  };

  return {
    items: [merged, ...rest],
    mergedIntoExisting: true,
    groupKey,
  };
}

export function applyNotificationReadEvent<T extends NotificationItemLike>(
  items: T[],
  event: {
    all?: boolean;
    category?: NotificationGroupType;
    groupKey?: string;
    ids?: string[];
  },
): T[] {
  if (event.all) {
    return items.map((item) =>
      item.isRead ? item : { ...item, isRead: true },
    );
  }
  if (event.category) {
    return items.map((item) =>
      item.type === event.category && !item.isRead
        ? { ...item, isRead: true }
        : item,
    );
  }
  if (event.groupKey) {
    return items.map((item) =>
      getNotificationItemKey(item) === event.groupKey && !item.isRead
        ? { ...item, isRead: true }
        : item,
    );
  }
  if (event.ids && event.ids.length > 0) {
    const idSet = new Set(event.ids);
    return items.map((item) => {
      if (item.isRead) return item;
      if (idSet.has(item.id)) {
        return { ...item, isRead: true };
      }
      if (
        item.notificationIds &&
        item.notificationIds.length > 0 &&
        (item.notificationCount ?? item.notificationIds.length) <=
          item.notificationIds.length &&
        item.notificationIds.every((nid) => idSet.has(nid))
      ) {
        return { ...item, isRead: true };
      }
      return item;
    });
  }
  return items;
}

export function applyNotificationUnreadEvent<T extends NotificationItemLike>(
  items: T[],
  event: {
    groupKey?: string;
    ids?: string[];
  },
): T[] {
  if (event.groupKey) {
    return items.map((item) =>
      getNotificationItemKey(item) === event.groupKey && item.isRead
        ? { ...item, isRead: false }
        : item,
    );
  }
  if (event.ids && event.ids.length > 0) {
    const idSet = new Set(event.ids);
    return items.map((item) => {
      if (!item.isRead) return item;
      if (idSet.has(item.id)) {
        return { ...item, isRead: false };
      }
      if (item.notificationIds?.some((nid) => idSet.has(nid))) {
        return { ...item, isRead: false };
      }
      return item;
    });
  }
  return items;
}

export function applyNotificationDeletedEvent<T extends NotificationItemLike>(
  items: T[],
  event: {
    all?: boolean;
    unreadOnly?: boolean;
    category?: NotificationGroupType;
    groupKey?: string;
    id?: string;
  },
): T[] {
  if (event.all) {
    return event.unreadOnly ? items.filter((item) => item.isRead) : [];
  }
  if (event.category) {
    return items.filter((item) => {
      if (item.type !== event.category) return true;
      return Boolean(event.unreadOnly && item.isRead);
    });
  }
  if (event.groupKey) {
    return items.filter(
      (item) => getNotificationItemKey(item) !== event.groupKey,
    );
  }
  if (event.id) {
    return items.filter((item) => item.id !== event.id);
  }
  return items;
}
