import type { PublicUserProfile } from '@/lib/api';

export const NEAR_BOTTOM_THRESHOLD_PX = 120;
export const DEFAULT_DM_BLOCKED_REASON = '对方暂不接收私信';

export interface ScrollMetrics {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
}

export function isScrollNearBottom(
  metrics: ScrollMetrics | null,
  threshold = NEAR_BOTTOM_THRESHOLD_PX,
): boolean {
  if (!metrics) return true;
  return (
    metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight < threshold
  );
}

export function resolveIncomingMessagesScrollState(params: {
  hasOwnNewMessage: boolean;
  incomingCount: number;
  metrics: ScrollMetrics | null;
  currentPendingCount: number;
  threshold?: number;
}): {
  scrollAction: 'bottom-smooth' | 'none';
  pendingNewMessagesCount: number;
} {
  const {
    hasOwnNewMessage,
    incomingCount,
    metrics,
    currentPendingCount,
    threshold = NEAR_BOTTOM_THRESHOLD_PX,
  } = params;

  if (hasOwnNewMessage || isScrollNearBottom(metrics, threshold)) {
    return {
      scrollAction: 'bottom-smooth',
      pendingNewMessagesCount: 0,
    };
  }

  return {
    scrollAction: 'none',
    pendingNewMessagesCount:
      incomingCount > 0
        ? currentPendingCount + incomingCount
        : currentPendingCount,
  };
}

export function shouldInsertSyntheticConversation(params: {
  hasActivePeer: boolean;
  existsInConversations: boolean;
  messagesCount: number;
  canMessagePeer: boolean;
}): boolean {
  return (
    params.hasActivePeer &&
    !params.existsInConversations &&
    (params.messagesCount > 0 || params.canMessagePeer)
  );
}

export function getProfileDmActionState(
  profile: Pick<
    PublicUserProfile,
    | 'isSelf'
    | 'isBlockedByMe'
    | 'hasBlockedMe'
    | 'canMessage'
    | 'dmBlockedReason'
  >,
): {
  disabled: boolean;
  showPolicyReason: boolean;
  policyReasonText: string;
} {
  const isBlocked =
    Boolean(profile.isBlockedByMe) || Boolean(profile.hasBlockedMe);
  const isPolicyBlocked =
    !profile.isSelf && !isBlocked && profile.canMessage === false;
  return {
    disabled: isBlocked || profile.canMessage === false,
    showPolicyReason: isPolicyBlocked,
    policyReasonText: profile.dmBlockedReason || DEFAULT_DM_BLOCKED_REASON,
  };
}

export async function executeUnblockAndRefreshThread(params: {
  peerId: string;
  unblockUser: (peerId: string) => Promise<unknown>;
  isStillViewingPeer: (peerId: string) => boolean;
  loadThread: (peerId: string, silent: boolean) => Promise<void>;
  loadConversations: (silent: boolean) => Promise<void>;
}): Promise<void> {
  await params.unblockUser(params.peerId);
  if (params.isStillViewingPeer(params.peerId)) {
    await Promise.all([
      params.loadThread(params.peerId, true),
      params.loadConversations(true),
    ]);
  } else {
    await params.loadConversations(true);
  }
}

export async function executeUnblockAndRefreshProfile(params: {
  userId: string;
  unblockUser: (userId: string) => Promise<unknown>;
  fetchUserProfile: (userId: string) => Promise<{ user: PublicUserProfile }>;
  isStillViewingUser: (userId: string) => boolean;
  onProfileRefreshed: (user: PublicUserProfile) => void;
}): Promise<void> {
  await params.unblockUser(params.userId);
  const refreshed = await params.fetchUserProfile(params.userId);
  if (params.isStillViewingUser(params.userId)) {
    params.onProfileRefreshed(refreshed.user);
  }
}
