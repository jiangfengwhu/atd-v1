import type { EndorsedAccountItem, FollowUserItem } from '@/lib/api';

export const ENDORSED_ACCOUNTS_UPDATED_EVENT = 'atd:endorsed-accounts-updated';
export const ENDORSED_GUIDE_DISMISSED_KEY_PREFIX =
  'atd:dismissed-endorsed-guide:';

export interface EndorsedAccountsUpdatedEventDetail {
  userId?: string;
  endorsedAccounts: EndorsedAccountItem[];
}

export function emitEndorsedAccountsUpdated(
  endorsedAccounts: EndorsedAccountItem[],
  userId?: string,
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<EndorsedAccountsUpdatedEventDetail>(
      ENDORSED_ACCOUNTS_UPDATED_EVENT,
      {
        detail: { userId, endorsedAccounts },
      },
    ),
  );
}

export function getEndorsedGuideDismissedStorageKey(userId: string): string {
  return `${ENDORSED_GUIDE_DISMISSED_KEY_PREFIX}${userId}`;
}

export function isEndorsedGuideDismissed(userId?: string | null): boolean {
  if (!userId || typeof window === 'undefined') return false;
  try {
    return (
      window.localStorage.getItem(
        getEndorsedGuideDismissedStorageKey(userId),
      ) === '1'
    );
  } catch {
    return false;
  }
}

export function dismissEndorsedGuide(userId?: string | null): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getEndorsedGuideDismissedStorageKey(userId),
      '1',
    );
  } catch {
    // Ignore storage errors (e.g. private browsing or restricted storage);
    // caller state keeps the guide dismissed for the current session.
  }
}

export function filterEndorseCandidates(
  candidates: readonly FollowUserItem[],
  endorsedAccounts: readonly Pick<EndorsedAccountItem, 'id'>[],
  selfUserId?: string,
): FollowUserItem[] {
  const endorsedIds = new Set(endorsedAccounts.map((item) => item.id));
  return candidates.filter(
    (candidate) =>
      !endorsedIds.has(candidate.id) &&
      (!selfUserId || candidate.id !== selfUserId),
  );
}

export function formatUnfollowEndorsedRemovalMessage(nickname: string): string {
  return `已取消关注 ${nickname}，并已同步移出主页精选推荐`;
}
