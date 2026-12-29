import {
  BellOff,
  Loader2,
  Mail,
  MailOpen,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { formatConversationPreview } from '@/components/DmShared';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import { Button } from '@/components/ui/button';
import type { ConversationItem } from '@/lib/api';
import { getPerfHook } from '@/lib/perfHook';
import { cn, formatRelativeTime } from '@/lib/utils';

export interface DmConversationItemProps {
  conversation: ConversationItem;
  currentUserId: string;
  selected: boolean;
  onSelectPeer: (peerId: string) => void;
  onLeaveConversation?: (conversation: ConversationItem) => void;
  onToggleConversationUnread?: (conversation: ConversationItem) => void;
  togglingUnread?: boolean;
}

export const DmConversationItem = React.memo(function DmConversationItem({
  conversation,
  currentUserId,
  selected,
  onSelectPeer,
  onLeaveConversation,
  onToggleConversationUnread,
  togglingUnread = false,
}: DmConversationItemProps) {
  getPerfHook()?.onConversationItemRender?.(conversation.peer.id);

  const handleClick = React.useCallback(() => {
    onSelectPeer(conversation.peer.id);
  }, [conversation.peer.id, onSelectPeer]);

  const handleLeaveClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onLeaveConversation?.(conversation);
    },
    [conversation, onLeaveConversation],
  );

  const handleToggleUnreadClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onToggleConversationUnread?.(conversation);
    },
    [conversation, onToggleConversationUnread],
  );

  const isAccepted = (conversation.requestStatus ?? 'accepted') === 'accepted';
  const isUnread =
    conversation.unreadCount > 0 || Boolean(conversation.markedUnread);
  const canToggleUnread = Boolean(onToggleConversationUnread && isAccepted);
  const hasQuickActions = Boolean(onLeaveConversation || canToggleUnread);

  return (
    <li
      className={cn(
        'group relative flex items-center transition',
        selected ? 'bg-accent-soft' : 'hover:bg-surface-subtle',
      )}
    >
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-4 text-left',
          hasQuickActions ? 'dm-conv-main-btn pr-2 md:pr-4' : 'pr-4',
        )}
      >
        <AvatarBadge
          nickname={conversation.peer.nickname}
          seed={conversation.peer.avatarSeed}
          avatarUrl={conversation.peer.avatarUrl}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="min-w-0 truncate text-sm font-semibold text-ink-primary">
                {conversation.peer.nickname}
              </span>
              <UserIdentityBadges isBot={conversation.peer.isBot} size="sm" />
              {conversation.muted && (
                <BellOff
                  data-testid={`dm-conversation-muted-icon-${conversation.peer.id}`}
                  aria-label="已开启免打扰"
                  className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                />
              )}
            </span>
            <span
              className={cn(
                'shrink-0 text-[10px] text-ink-muted',
                hasQuickActions &&
                  'dm-conv-meta-fade transition-opacity md:group-hover:opacity-0 md:group-focus-within:opacity-0',
              )}
            >
              {formatRelativeTime(conversation.lastMessage.createdAt)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <p
              className={cn(
                'truncate text-xs',
                isUnread
                  ? 'font-medium text-ink-primary'
                  : 'text-ink-secondary',
              )}
            >
              {formatConversationPreview(
                conversation.lastMessage,
                currentUserId,
              )}
            </p>
            {conversation.unreadCount > 0 ? (
              <span
                data-testid={`dm-conversation-unread-${conversation.peer.id}`}
                className={cn(
                  'inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold',
                  hasQuickActions &&
                    'dm-conv-meta-fade transition-opacity md:group-hover:opacity-0 md:group-focus-within:opacity-0',
                  conversation.muted || conversation.requestStatus === 'request'
                    ? 'bg-surface-muted text-ink-secondary'
                    : 'bg-danger text-danger-foreground',
                )}
              >
                {conversation.unreadCount}
              </span>
            ) : conversation.markedUnread ? (
              <span
                data-testid={`dm-conversation-marked-unread-${conversation.peer.id}`}
                role="img"
                aria-label="已标为未读"
                title="已标为未读"
                className={cn(
                  'inline-block h-2.5 w-2.5 shrink-0 rounded-full',
                  hasQuickActions &&
                    'dm-conv-meta-fade transition-opacity md:group-hover:opacity-0 md:group-focus-within:opacity-0',
                  conversation.muted || conversation.requestStatus === 'request'
                    ? 'bg-ink-muted'
                    : 'bg-danger',
                )}
              />
            ) : null}
          </div>
        </div>
      </button>
      {hasQuickActions && (
        <div className="dm-conv-quick-actions pointer-events-auto flex shrink-0 items-center gap-1 pr-3 opacity-100 transition md:pointer-events-none md:absolute md:right-2.5 md:top-1/2 md:-translate-y-1/2 md:pr-0 md:opacity-0 md:group-hover:pointer-events-auto md:group-hover:opacity-100 md:group-focus-within:pointer-events-auto md:group-focus-within:opacity-100">
          {canToggleUnread && (
            <button
              type="button"
              disabled={togglingUnread}
              data-testid={`dm-conversation-toggle-unread-${conversation.peer.id}`}
              aria-label={
                isUnread
                  ? `将与 ${conversation.peer.nickname} 的会话标为已读`
                  : `将与 ${conversation.peer.nickname} 的会话标为未读`
              }
              title={isUnread ? '标为已读' : '标为未读'}
              onClick={handleToggleUnreadClick}
              className="pointer-events-auto inline-flex h-7 w-7 items-center justify-center rounded-full border border-line-subtle bg-surface/95 text-ink-muted shadow-sm backdrop-blur-sm transition hover:border-accent/40 hover:bg-accent-soft hover:text-accent-text focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50"
            >
              {togglingUnread ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : isUnread ? (
                <MailOpen className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          {onLeaveConversation && (
            <button
              type="button"
              data-testid={`dm-conversation-leave-${conversation.peer.id}`}
              aria-label={`删除与 ${conversation.peer.nickname} 的会话`}
              title="删除会话"
              onClick={handleLeaveClick}
              className="pointer-events-auto inline-flex h-7 w-7 items-center justify-center rounded-full border border-line-subtle bg-surface/95 text-ink-muted shadow-sm backdrop-blur-sm transition hover:border-danger/30 hover:bg-danger-bg hover:text-danger-fg focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </li>
  );
});

export interface DmConversationListProps {
  conversations: readonly ConversationItem[];
  currentUserId: string;
  activePeerId: string | null;
  hasMoreConversations: boolean;
  loadingMoreConversations: boolean;
  loadMoreError: string | null;
  onSelectPeer: (peerId: string) => void;
  onLeaveConversation?: (conversation: ConversationItem) => void;
  onToggleConversationUnread?: (conversation: ConversationItem) => void;
  togglingUnreadPeerId?: string | null;
  onLoadMoreConversations: () => void;
}

export const DmConversationList = React.memo(function DmConversationList({
  conversations,
  currentUserId,
  activePeerId,
  hasMoreConversations,
  loadingMoreConversations,
  loadMoreError,
  onSelectPeer,
  onLeaveConversation,
  onToggleConversationUnread,
  togglingUnreadPeerId,
  onLoadMoreConversations,
}: DmConversationListProps) {
  getPerfHook()?.onConversationListRender?.();

  return (
    <ul className="min-h-0 flex-1 max-h-[calc(100dvh-17.5rem-var(--safe-area-bottom))] divide-y divide-line-subtle overflow-y-auto md:max-h-none">
      {conversations.map((conv) => (
        <DmConversationItem
          key={conv.peer.id}
          conversation={conv}
          currentUserId={currentUserId}
          selected={conv.peer.id === activePeerId}
          onSelectPeer={onSelectPeer}
          onLeaveConversation={onLeaveConversation}
          onToggleConversationUnread={onToggleConversationUnread}
          togglingUnread={togglingUnreadPeerId === conv.peer.id}
        />
      ))}
      {hasMoreConversations && (
        <li className="px-4 py-3 text-center">
          {loadMoreError ? (
            <div
              data-testid="messages-load-more-conversations-error"
              className="flex flex-col items-center gap-2"
            >
              <p
                role="alert"
                className="text-[11px] font-medium text-danger-fg"
              >
                {loadMoreError}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingMoreConversations}
                data-testid="messages-load-more-conversations-retry"
                onClick={onLoadMoreConversations}
                className="h-7 gap-1 px-3 text-xs"
              >
                {loadingMoreConversations ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                {loadingMoreConversations ? '加载中...' : '重试加载更多'}
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loadingMoreConversations}
              data-testid="messages-load-more-conversations"
              onClick={onLoadMoreConversations}
              className="h-8 w-full gap-1.5 text-xs"
            >
              {loadingMoreConversations && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {loadingMoreConversations ? '加载中...' : '加载更多会话'}
            </Button>
          )}
        </li>
      )}
    </ul>
  );
});
