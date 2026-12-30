import type { DmReadAllBox } from '@shared/dm';
import { requestJson } from '@/lib/apiClient';
import type {
  ConversationItem,
  DirectMessageItem,
  DmConversationBox,
  DmPolicy,
  DmReactionItem,
  DmRequestStatus,
  DmSearchResponse,
  MessageBlockState,
  ShareRecipientItem,
} from '@/lib/apiTypes';

export const sharePostViaDm = (
  id: string,
  payload: { recipientIds: string[]; note?: string },
) =>
  requestJson<{
    ok: true;
    postId: string;
    sharesCount: number;
    sentCount: number;
    messages: (DirectMessageItem & { conversationKey: string })[];
  }>(`/api/posts/${encodeURIComponent(id)}/share-dm`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const getDmPrivacy = () =>
  requestJson<{ dmPolicy: DmPolicy; dmReadReceipts: boolean }>(
    '/api/messages/privacy',
  );

export const updateDmPrivacy = (
  payload: DmPolicy | { dmPolicy?: DmPolicy; dmReadReceipts?: boolean },
) => {
  const body = typeof payload === 'string' ? { dmPolicy: payload } : payload;
  return requestJson<{
    ok: true;
    dmPolicy: DmPolicy;
    dmReadReceipts: boolean;
  }>('/api/messages/privacy', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
};

export const listShareRecipients = (q = '', limit = 15) => {
  const sp = new URLSearchParams();
  if (q) sp.set('q', q);
  sp.set('limit', String(limit));
  return requestJson<{ recipients: ShareRecipientItem[] }>(
    `/api/messages/share-recipients?${sp.toString()}`,
  );
};

export const listConversations = (
  limit?: number,
  offset?: number,
  box: DmConversationBox = 'inbox',
  options?: { unreadOnly?: boolean },
) => {
  const sp = new URLSearchParams();
  if (limit !== undefined) sp.set('limit', String(limit));
  if (offset !== undefined) sp.set('offset', String(offset));
  if (box && box !== 'inbox') sp.set('box', box);
  if (options?.unreadOnly) sp.set('unreadOnly', '1');
  const qs = sp.toString();
  return requestJson<{
    conversations: ConversationItem[];
    totalUnread: number;
    requestCount?: number;
    hasMore: boolean;
    box?: DmConversationBox;
    unreadOnly?: boolean;
  }>(`/api/messages/conversations${qs ? `?${qs}` : ''}`);
};

export const searchMessages = (params: {
  q: string;
  peerId?: string;
  box?: DmConversationBox;
  limit?: number;
  cursor?: string;
}) => {
  const sp = new URLSearchParams();
  sp.set('q', params.q);
  if (params.peerId) sp.set('peerId', params.peerId);
  if (params.box) sp.set('box', params.box);
  if (params.limit !== undefined) sp.set('limit', String(params.limit));
  if (params.cursor) sp.set('cursor', params.cursor);
  return requestJson<DmSearchResponse>(`/api/messages/search?${sp.toString()}`);
};

export const getMessagesWith = (
  peerId: string,
  limit = 50,
  offset = 0,
  options?: {
    aroundMessageId?: string;
    beforeMessageId?: string;
    afterMessageId?: string;
  },
) => {
  const sp = new URLSearchParams();
  sp.set('limit', String(limit));
  sp.set('offset', String(offset));
  if (options?.aroundMessageId) {
    sp.set('aroundMessageId', options.aroundMessageId);
  } else if (options?.beforeMessageId) {
    sp.set('beforeMessageId', options.beforeMessageId);
  } else if (options?.afterMessageId) {
    sp.set('afterMessageId', options.afterMessageId);
  }
  return requestJson<{
    peer: {
      id: string;
      nickname: string;
      avatarSeed: string;
      avatarUrl: string;
      bio: string;
      isOfficial?: boolean;
      officialBadge?: string;
      isBot?: boolean;
    };
    blockState?: MessageBlockState;
    canMessage?: boolean;
    dmBlockedReason?: string | null;
    peerDmPolicy?: DmPolicy;
    readReceiptsEnabled?: boolean;
    requestStatus?: DmRequestStatus;
    muted?: boolean;
    messages: DirectMessageItem[];
    total: number;
    hasMore: boolean;
    hasOlder?: boolean;
    hasNewer?: boolean;
    anchorMessageId?: string | null;
  }>(`/api/messages/with/${encodeURIComponent(peerId)}?${sp.toString()}`);
};

export const acceptConversationRequest = (peerId: string) =>
  requestJson<{
    ok: true;
    peerId: string;
    requestStatus: DmRequestStatus;
    muted: boolean;
    totalUnread: number;
    requestCount: number;
  }>(`/api/messages/with/${encodeURIComponent(peerId)}/accept`, {
    method: 'POST',
  });

export const declineConversationRequest = (peerId: string) =>
  requestJson<{
    ok: true;
    peerId: string;
    requestStatus: DmRequestStatus;
    muted: boolean;
    totalUnread: number;
    requestCount: number;
  }>(`/api/messages/with/${encodeURIComponent(peerId)}/decline`, {
    method: 'POST',
  });

export const restoreConversationRequest = (peerId: string) =>
  requestJson<{
    ok: true;
    peerId: string;
    requestStatus: DmRequestStatus;
    muted: boolean;
    totalUnread: number;
    requestCount: number;
  }>(`/api/messages/with/${encodeURIComponent(peerId)}/restore-request`, {
    method: 'POST',
  });

export const muteConversation = (peerId: string) =>
  requestJson<{
    ok: true;
    peerId: string;
    requestStatus: DmRequestStatus;
    muted: boolean;
    mutedAt: string | null;
    totalUnread: number;
    requestCount: number;
  }>(`/api/messages/with/${encodeURIComponent(peerId)}/mute`, {
    method: 'PUT',
  });

export const unmuteConversation = (peerId: string) =>
  requestJson<{
    ok: true;
    peerId: string;
    requestStatus: DmRequestStatus;
    muted: boolean;
    mutedAt: string | null;
    totalUnread: number;
    requestCount: number;
  }>(`/api/messages/with/${encodeURIComponent(peerId)}/mute`, {
    method: 'DELETE',
  });

export const leaveConversation = (peerId: string) =>
  requestJson<{
    ok: true;
    peerId: string;
    requestStatus: DmRequestStatus;
    muted: boolean;
    clearedAt: string | null;
    left: true;
    totalUnread: number;
    requestCount: number;
  }>(`/api/messages/with/${encodeURIComponent(peerId)}`, {
    method: 'DELETE',
  });

export const sendMessage = (
  peerId: string,
  content: string,
  images?: string[],
  replyToMessageId?: string | null,
) =>
  requestJson<{
    ok: true;
    message: DirectMessageItem & { conversationKey: string };
  }>(`/api/messages/with/${encodeURIComponent(peerId)}`, {
    method: 'POST',
    body: JSON.stringify({
      content,
      ...(images && images.length > 0 ? { images } : {}),
      ...(replyToMessageId ? { replyToMessageId } : {}),
    }),
  });

export const addMessageReaction = (messageId: string, emoji: string) =>
  requestJson<{
    ok: true;
    messageId: string;
    reactions: DmReactionItem[];
  }>(`/api/messages/${encodeURIComponent(messageId)}/reactions`, {
    method: 'PUT',
    body: JSON.stringify({ emoji }),
  });

export const removeMessageReaction = (messageId: string, emoji: string) =>
  requestJson<{
    ok: true;
    messageId: string;
    reactions: DmReactionItem[];
  }>(`/api/messages/${encodeURIComponent(messageId)}/reactions`, {
    method: 'DELETE',
    body: JSON.stringify({ emoji }),
  });

export const recallMessage = (messageId: string) =>
  requestJson<{
    ok: true;
    messageId: string;
    recalledAt: string;
  }>(`/api/messages/${encodeURIComponent(messageId)}/recall`, {
    method: 'POST',
  });

export const deleteMessageForSelf = (messageId: string) =>
  requestJson<{
    ok: true;
    messageId: string;
    totalUnread: number;
  }>(`/api/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
  });

export const markConversationRead = (peerId: string) =>
  requestJson<{ ok: true; totalUnread: number }>(
    `/api/messages/with/${encodeURIComponent(peerId)}/read`,
    { method: 'POST' },
  );

export const markConversationUnread = (peerId: string) =>
  requestJson<{
    ok: true;
    peerId: string;
    markedUnread: boolean;
    markedUnreadAt: string;
    totalUnread: number;
  }>(`/api/messages/with/${encodeURIComponent(peerId)}/unread`, {
    method: 'POST',
  });

export const markAllConversationsRead = (box: DmReadAllBox = 'inbox') =>
  requestJson<{
    ok: true;
    box: DmReadAllBox;
    updatedCount: number;
    totalUnread: number;
  }>('/api/messages/read-all', {
    method: 'POST',
    body: JSON.stringify({ box }),
  });
