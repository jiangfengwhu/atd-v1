import type { Bindings } from '../types';

export interface SharedPostAuthorSummary {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  isOfficial: boolean;
  officialBadge?: string;
}

export interface SharedPostSummary {
  id: string;
  unavailable: boolean;
  contentPreview: string;
  imageUrl: string;
  contentWarning?: string;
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
}

export type RealtimeServerEvent =
  | {
      type: 'notification:new';
      notification: unknown;
      unreadCount: number;
      unreadByType?: RealtimeUnreadByType;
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
        | 'new_post';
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
    }
  | { type: 'dm:read'; peerId: string; totalUnread: number }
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

/**
 * Push a real-time event to a specific user's Durable Object hub.
 * Swallows transport errors so REST mutations remain resilient.
 */
export async function pushUserEvent(
  env: Pick<Bindings, 'USER_REALTIME'>,
  userId: string,
  event: RealtimeServerEvent,
): Promise<void> {
  if (!env.USER_REALTIME || !userId) return;
  try {
    const id = env.USER_REALTIME.idFromName(userId);
    const stub = env.USER_REALTIME.get(id);
    await stub.fetch('https://realtime.internal/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
    });
  } catch (err) {
    console.error('Failed to push realtime event:', err);
  }
}
