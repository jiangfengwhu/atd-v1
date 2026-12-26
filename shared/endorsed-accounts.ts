export const MAX_ENDORSED_ACCOUNTS = 10;

export interface EndorsedAccountItem {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
  handle?: string;
  isPrivate?: boolean;
  isFollowing?: boolean;
  hasRequestedFollow?: boolean;
  followRequestStatus?: 'none' | 'pending';
  position: number;
  createdAt: string;
}

export function isEndorsementQuotaFull(
  endorsedCount?: number,
  maxEndorsedAccounts: number = MAX_ENDORSED_ACCOUNTS,
): boolean {
  return (
    typeof endorsedCount === 'number' && endorsedCount >= maxEndorsedAccounts
  );
}

export function formatEndorsementQuotaFullMessage(
  maxEndorsedAccounts: number = MAX_ENDORSED_ACCOUNTS,
): string {
  return `最多只能推荐 ${maxEndorsedAccounts} 个账号，请先移除部分推荐后再试`;
}
