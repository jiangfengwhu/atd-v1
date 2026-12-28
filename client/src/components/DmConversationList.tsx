import { BellOff, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { formatConversationPreview } from '@/components/DmShared';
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
}

export const DmConversationItem = React.memo(function DmConversationItem({
  conversation,
  currentUserId,
  selected,
  onSelectPeer,
  onLeaveConversation,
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

  return (
    <li className="group relative">
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          'flex w-full items-center gap-3 px-4 py-3.5 text-left transition',
          selected ? 'bg-accent-soft' : 'hover:bg-surface-subtle',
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
              <span className="truncate text-sm font-semibold text-ink-primary">
                {conversation.peer.nickname}
              </span>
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
                onLeaveConversation &&
                  'transition-opacity group-hover:opacity-0 group-focus-within:opacity-0',
              )}
            >
              {formatRelativeTime(conversation.lastMessage.createdAt)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <p className="truncate text-xs text-ink-secondary">
              {formatConversationPreview(
                conversation.lastMessage,
                currentUserId,
              )}
            </p>
            {conversation.unreadCount > 0 && (
              <span
                data-testid={`dm-conversation-unread-${conversation.peer.id}`}
                className={cn(
                  'inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold',
                  onLeaveConversation &&
                    'transition-opacity group-hover:opacity-0 group-focus-within:opacity-0',
                  conversation.muted || conversation.requestStatus === 'request'
                    ? 'bg-surface-muted text-ink-secondary'
                    : 'bg-danger text-danger-foreground',
                )}
              >
                {conversation.unreadCount}
              </span>
            )}
          </div>
        </div>
      </button>
      {onLeaveConversation && (
        <button
          type="button"
          data-testid={`dm-conversation-leave-${conversation.peer.id}`}
          aria-label={`删除与 ${conversation.peer.nickname} 的会话`}
          title="删除会话"
          onClick={handleLeaveClick}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-full border border-line-subtle bg-surface/95 text-ink-muted opacity-0 shadow-sm backdrop-blur-sm transition hover:border-danger/30 hover:bg-danger-bg hover:text-danger-fg focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-accent group-hover:opacity-100 group-focus-within:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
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
