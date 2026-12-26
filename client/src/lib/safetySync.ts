import * as React from 'react';
import type { UnreadByType } from '@/lib/api';

export type SafetyBulkImportCategory = 'blocks' | 'mutes' | 'muted_words';

export type SafetyAction =
  | 'block'
  | 'unblock'
  | 'mute'
  | 'unmute'
  | 'muted_word_add'
  | 'muted_word_update'
  | 'muted_word_delete'
  | 'thread_mute'
  | 'thread_unmute'
  | 'post_hide'
  | 'post_unhide'
  | 'moderation_list_subscribe'
  | 'moderation_list_update'
  | 'moderation_list_unsubscribe'
  | 'follow_hide_reposts'
  | 'follow_show_reposts'
  | 'safety_bulk_import';

export interface SafetySyncEvent {
  userId: string;
  action: SafetyAction;
  category?: SafetyBulkImportCategory;
  nickname?: string;
  muteNotifications?: boolean;
  expiresAt?: string | null;
  ruleId?: string;
  keyword?: string;
  rootPostId?: string;
  postId?: string;
  moderationListId?: string;
  actionMode?: 'mute' | 'block';
  unreadCount?: number;
  unreadByType?: UnreadByType;
  seq: number;
}

export function isMutedWordSafetyAction(action: SafetyAction): boolean {
  return (
    action === 'muted_word_add' ||
    action === 'muted_word_update' ||
    action === 'muted_word_delete'
  );
}

export function isThreadMuteSafetyAction(action: SafetyAction): boolean {
  return action === 'thread_mute' || action === 'thread_unmute';
}

export function isPostHideSafetyAction(action: SafetyAction): boolean {
  return action === 'post_hide' || action === 'post_unhide';
}

export function isModerationListSafetyAction(action: SafetyAction): boolean {
  return (
    action === 'moderation_list_subscribe' ||
    action === 'moderation_list_update' ||
    action === 'moderation_list_unsubscribe'
  );
}

export function isFollowRepostPreferenceAction(action: SafetyAction): boolean {
  return action === 'follow_hide_reposts' || action === 'follow_show_reposts';
}

export function isBulkSafetyImportAction(action: SafetyAction): boolean {
  return action === 'safety_bulk_import';
}

export function applyThreadMuteStateToPosts<
  T extends {
    id: string;
    threadRootId?: string | null;
    isThreadMuted?: boolean;
  },
>(posts: T[], rootPostId: string, isThreadMuted: boolean): T[] {
  let changed = false;
  const next = posts.map((post) => {
    const postRootId = post.threadRootId ?? post.id;
    if (
      postRootId !== rootPostId ||
      Boolean(post.isThreadMuted) === isThreadMuted
    ) {
      return post;
    }
    changed = true;
    return { ...post, isThreadMuted };
  });
  return changed ? next : posts;
}

export type SafetySyncPayload = Omit<SafetySyncEvent, 'seq'>;

export type SafetySyncListener = (event: SafetySyncEvent) => void;

export interface SafetyFilterablePost {
  author: {
    id: string;
  };
  repostedBy?: {
    userId: string;
  } | null;
}

let safetySyncSeq = 0;
const safetySyncListeners = new Set<SafetySyncListener>();

export function emitSafetySync(payload: SafetySyncPayload): SafetySyncEvent {
  safetySyncSeq += 1;
  const event: SafetySyncEvent = {
    ...payload,
    seq: safetySyncSeq,
  };
  for (const listener of Array.from(safetySyncListeners)) {
    listener(event);
  }
  return event;
}

export function subscribeSafetySync(listener: SafetySyncListener): () => void {
  safetySyncListeners.add(listener);
  return () => {
    safetySyncListeners.delete(listener);
  };
}

export function useSafetySync(handler: SafetySyncListener): void {
  const handlerRef = React.useRef<SafetySyncListener>(handler);
  handlerRef.current = handler;

  React.useEffect(() => {
    return subscribeSafetySync((event) => {
      handlerRef.current(event);
    });
  }, []);
}

export function shouldHidePostForSafetyUser(
  post: SafetyFilterablePost,
  targetUserId: string,
): boolean {
  return (
    post.author.id === targetUserId || post.repostedBy?.userId === targetUserId
  );
}

export function filterPostsExcludingSafetyUser<T extends SafetyFilterablePost>(
  posts: T[],
  targetUserId: string,
): T[] {
  return posts.filter(
    (post) => !shouldHidePostForSafetyUser(post, targetUserId),
  );
}

export function filterPostsExcludingRepostsByUser<
  T extends Pick<SafetyFilterablePost, 'repostedBy'>,
>(posts: T[], targetUserId: string): T[] {
  return posts.filter((post) => post.repostedBy?.userId !== targetUserId);
}
