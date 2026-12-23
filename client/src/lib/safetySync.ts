import * as React from 'react';

export type SafetyAction =
  | 'block'
  | 'unblock'
  | 'mute'
  | 'unmute'
  | 'muted_word_add'
  | 'muted_word_update'
  | 'muted_word_delete';

export interface SafetySyncEvent {
  userId: string;
  action: SafetyAction;
  nickname?: string;
  muteNotifications?: boolean;
  expiresAt?: string | null;
  ruleId?: string;
  keyword?: string;
  seq: number;
}

export function isMutedWordSafetyAction(action: SafetyAction): boolean {
  return (
    action === 'muted_word_add' ||
    action === 'muted_word_update' ||
    action === 'muted_word_delete'
  );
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
