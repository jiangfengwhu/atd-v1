import {
  AlertCircle,
  ChevronLeft,
  ExternalLink,
  Flag,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { OfficialBadge } from '@/components/OfficialBadge';
import { ReportDialog, type ReportTarget } from '@/components/ReportDialog';
import { SafetyActionMenu } from '@/components/SafetyActionMenu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ApiError,
  api,
  type ConversationItem,
  type DirectMessageItem,
  type MessageBlockState,
  type UserProfile,
} from '@/lib/api';
import { type RealtimeConnectionStatus, realtimeClient } from '@/lib/realtime';
import { cn, formatRelativeTime } from '@/lib/utils';

interface PeerSummary {
  id: string;
  nickname: string;
  avatarSeed: string;
  avatarUrl: string;
  bio: string;
  isOfficial?: boolean;
  officialBadge?: string;
}

interface MessagesViewProps {
  currentUser: UserProfile;
  initialPeerId?: string | null;
  onOpenPost: (postId: string) => void;
  onOpenUserProfile: (userId: string) => void;
  onUnreadUpdated: (totalUnread: number) => void;
}

function formatConversationPreview(
  lastMessage: ConversationItem['lastMessage'],
): string {
  if (lastMessage.sharedPostId) {
    const trimmed = lastMessage.content.trim();
    return trimmed ? `[分享了动态] ${trimmed}` : '[分享了动态]';
  }
  return lastMessage.content;
}

export function MessagesView({
  currentUser,
  initialPeerId,
  onOpenPost,
  onOpenUserProfile,
  onUnreadUpdated,
}: MessagesViewProps) {
  const [conversations, setConversations] = React.useState<ConversationItem[]>(
    [],
  );
  const [loadingList, setLoadingList] = React.useState(true);
  const [listError, setListError] = React.useState<string | null>(null);

  const [activePeerId, setActivePeerId] = React.useState<string | null>(
    initialPeerId ?? null,
  );
  const [activePeer, setActivePeer] = React.useState<PeerSummary | null>(null);
  const [messages, setMessages] = React.useState<DirectMessageItem[]>([]);
  const [totalMessages, setTotalMessages] = React.useState(0);
  const [hasMoreMessages, setHasMoreMessages] = React.useState(false);
  const [loadingThread, setLoadingThread] = React.useState(false);
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [threadError, setThreadError] = React.useState<string | null>(null);
  const [loadOlderError, setLoadOlderError] = React.useState<string | null>(
    null,
  );

  const [draftsByPeer, setDraftsByPeer] = React.useState<
    Record<string, string>
  >({});
  const [sending, setSending] = React.useState(false);
  const [connectionStatus, setConnectionStatus] =
    React.useState<RealtimeConnectionStatus>(() => realtimeClient.getStatus());
  const [blockState, setBlockState] = React.useState<MessageBlockState>({
    isBlockedByMe: false,
    hasBlockedMe: false,
  });
  const [confirmBlockOpen, setConfirmBlockOpen] = React.useState(false);
  const [blocking, setBlocking] = React.useState(false);
  const [blockError, setBlockError] = React.useState<string | null>(null);
  const [reportTarget, setReportTarget] = React.useState<ReportTarget | null>(
    null,
  );
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const messagesRef = React.useRef<DirectMessageItem[]>([]);
  messagesRef.current = messages;
  const activePeerIdRef = React.useRef<string | null>(activePeerId);
  activePeerIdRef.current = activePeerId;
  const activePeerRef = React.useRef<PeerSummary | null>(activePeer);
  activePeerRef.current = activePeer;
  const conversationsSeqRef = React.useRef(0);
  const threadSeqRef = React.useRef(0);
  const loadingOlderRef = React.useRef(false);
  const scrollActionRef = React.useRef<
    'bottom-instant' | 'bottom-smooth' | 'preserve' | 'none'
  >('none');
  const prevScrollHeightRef = React.useRef(0);
  const prevScrollTopRef = React.useRef(0);

  const draft = activePeerId ? (draftsByPeer[activePeerId] ?? '') : '';

  const setPeerDraft = React.useCallback((peerId: string, value: string) => {
    setDraftsByPeer((prev) => {
      if (!value) {
        if (!(peerId in prev)) return prev;
        const { [peerId]: _, ...rest } = prev;
        return rest;
      }
      if (prev[peerId] === value) return prev;
      return { ...prev, [peerId]: value };
    });
  }, []);

  React.useEffect(() => {
    void currentUser.id;
    setDraftsByPeer({});
  }, [currentUser.id]);

  React.useEffect(() => {
    return realtimeClient.subscribeStatus(setConnectionStatus);
  }, []);

  React.useEffect(() => {
    if (initialPeerId) {
      setActivePeerId(initialPeerId);
    }
  }, [initialPeerId]);

  const loadConversations = React.useCallback(
    async (silent = false) => {
      const seq = ++conversationsSeqRef.current;
      if (!silent) {
        setLoadingList(true);
        setListError(null);
      }
      try {
        const res = await api.listConversations();
        if (seq !== conversationsSeqRef.current) return;
        setConversations(res.conversations);
        setListError(null);
        onUnreadUpdated(res.totalUnread);
      } catch (err) {
        if (seq !== conversationsSeqRef.current) return;
        if (!silent) {
          setListError(
            err instanceof ApiError ? err.message : '加载私信列表失败',
          );
        }
      } finally {
        if (!silent && seq === conversationsSeqRef.current) {
          setLoadingList(false);
        }
      }
    },
    [onUnreadUpdated],
  );

  const loadThread = React.useCallback(
    async (peerId: string, silent = false) => {
      const seq = ++threadSeqRef.current;
      if (!silent) {
        loadingOlderRef.current = false;
        setLoadingOlder(false);
        setLoadOlderError(null);
        setLoadingThread(true);
        setThreadError(null);
        setHasMoreMessages(false);
        setTotalMessages(0);
      }
      try {
        const res = await api.getMessagesWith(peerId, 50, 0);
        if (seq !== threadSeqRef.current) return;
        setActivePeer(res.peer);
        setBlockState(
          res.blockState ?? { isBlockedByMe: false, hasBlockedMe: false },
        );
        if (silent) {
          const prevMessages = messagesRef.current;
          const prevIds = new Set(prevMessages.map((m) => m.id));
          const hasNewIncoming = res.messages.some((m) => !prevIds.has(m.id));
          if (hasNewIncoming) {
            const container = scrollContainerRef.current;
            const nearBottom =
              !container ||
              container.scrollHeight -
                container.scrollTop -
                container.clientHeight <
                120;
            scrollActionRef.current = nearBottom ? 'bottom-smooth' : 'none';
          }
          setMessages((prev) => {
            if (prev.length === 0) {
              messagesRef.current = res.messages;
              return res.messages;
            }
            const freshIds = new Set(res.messages.map((m) => m.id));
            const preserved = prev.filter((m) => !freshIds.has(m.id));
            const firstFreshTime = res.messages[0]?.createdAt ?? '';
            const olderOnly = preserved.filter(
              (m) => !firstFreshTime || m.createdAt <= firstFreshTime,
            );
            const newerOnly = preserved.filter(
              (m) => Boolean(firstFreshTime) && m.createdAt > firstFreshTime,
            );
            const next = [...olderOnly, ...res.messages, ...newerOnly];
            messagesRef.current = next;
            return next;
          });
          setThreadError(null);
        } else {
          scrollActionRef.current = 'bottom-instant';
          messagesRef.current = res.messages;
          setMessages(res.messages);
        }
        setTotalMessages(res.total);
        setHasMoreMessages(
          Boolean(
            res.hasMore &&
              res.messages.length > 0 &&
              messagesRef.current.length < res.total,
          ),
        );
        // Clear unread badge for this conversation and refresh global unread count
        setConversations((prev) =>
          prev.map((conv) =>
            conv.peer.id === peerId ? { ...conv, unreadCount: 0 } : conv,
          ),
        );
        const refreshed = await api.listConversations().catch(() => null);
        if (refreshed && seq === threadSeqRef.current) {
          setConversations(refreshed.conversations);
          onUnreadUpdated(refreshed.totalUnread);
        }
      } catch (err) {
        if (seq !== threadSeqRef.current) return;
        if (!silent) {
          setThreadError(
            err instanceof ApiError ? err.message : '加载聊天记录失败',
          );
        }
      } finally {
        if (!silent && seq === threadSeqRef.current) setLoadingThread(false);
      }
    },
    [onUnreadUpdated],
  );

  const handleLoadOlder = React.useCallback(async () => {
    if (
      !activePeerId ||
      loadingThread ||
      loadingOlderRef.current ||
      !hasMoreMessages
    ) {
      return;
    }

    const seq = threadSeqRef.current;
    const offset = messagesRef.current.length;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    setLoadOlderError(null);

    try {
      const res = await api.getMessagesWith(activePeerId, 50, offset);
      if (seq !== threadSeqRef.current) return;

      const existingIds = new Set(messagesRef.current.map((m) => m.id));
      const uniqueOlder = res.messages.filter((m) => !existingIds.has(m.id));

      if (uniqueOlder.length > 0) {
        const container = scrollContainerRef.current;
        if (container) {
          prevScrollHeightRef.current = container.scrollHeight;
          prevScrollTopRef.current = container.scrollTop;
          scrollActionRef.current = 'preserve';
        }

        setMessages((prev) => {
          const prevIds = new Set(prev.map((m) => m.id));
          const toPrepend = uniqueOlder.filter((m) => !prevIds.has(m.id));
          if (toPrepend.length === 0) return prev;
          const next = [...toPrepend, ...prev];
          messagesRef.current = next;
          return next;
        });
      }
      setTotalMessages(res.total);
      setHasMoreMessages(Boolean(res.hasMore && res.messages.length > 0));
    } catch (err) {
      if (seq !== threadSeqRef.current) return;
      setLoadOlderError(
        err instanceof ApiError ? err.message : '加载更早消息失败，请稍后重试',
      );
    } finally {
      if (seq === threadSeqRef.current) {
        loadingOlderRef.current = false;
        setLoadingOlder(false);
      }
    }
  }, [activePeerId, hasMoreMessages, loadingThread]);

  React.useEffect(() => {
    loadConversations(false);
  }, [loadConversations]);

  React.useEffect(() => {
    threadSeqRef.current += 1;
    loadingOlderRef.current = false;
    messagesRef.current = [];
    setActivePeer(null);
    setMessages([]);
    setTotalMessages(0);
    setHasMoreMessages(false);
    setLoadingOlder(false);
    setLoadOlderError(null);
    setThreadError(null);
    setBlockState({ isBlockedByMe: false, hasBlockedMe: false });
    setConfirmBlockOpen(false);
    setBlockError(null);
    setReportTarget(null);

    if (!activePeerId) {
      setLoadingThread(false);
      return;
    }
    loadThread(activePeerId, false);
  }, [activePeerId, loadThread]);

  React.useEffect(() => {
    return realtimeClient.subscribe((event) => {
      if (event.type === 'connected') {
        if (event.reconnected) {
          void loadConversations(true);
          if (activePeerId) {
            void loadThread(activePeerId, true);
          }
        }
      } else if (event.type === 'dm:new') {
        const msg = event.message;
        const peerId =
          msg.senderId === currentUser.id ? event.receiverId : msg.senderId;
        const isIncoming = msg.senderId === peerId;
        const isViewingThread = activePeerId === peerId;
        const isLoadedThread =
          isViewingThread && activePeerRef.current?.id === peerId;

        if (isLoadedThread) {
          const alreadyExists = messagesRef.current.some(
            (m) => m.id === msg.id,
          );
          if (!alreadyExists) {
            scrollActionRef.current = 'bottom-smooth';
            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              const next = [...prev, msg];
              messagesRef.current = next;
              return next;
            });
            setTotalMessages((t) => t + 1);
          }
          if (isIncoming) {
            api.markConversationRead(peerId).catch(() => {});
          }
        }

        let foundPeer = false;
        setConversations((prev) => {
          const idx = prev.findIndex((c) => c.peer.id === peerId);
          if (idx === -1) {
            if (isIncoming && event.sender) {
              foundPeer = true;
              return [
                {
                  peer: event.sender,
                  lastMessage: {
                    id: msg.id,
                    senderId: msg.senderId,
                    content: msg.content,
                    sharedPostId: msg.sharedPost?.id ?? null,
                    createdAt: msg.createdAt,
                  },
                  unreadCount: isLoadedThread ? 0 : 1,
                },
                ...prev,
              ];
            }
            return prev;
          }
          foundPeer = true;
          const existing = prev[idx];
          const updatedItem: ConversationItem = {
            ...existing,
            lastMessage: {
              id: msg.id,
              senderId: msg.senderId,
              content: msg.content,
              sharedPostId: msg.sharedPost?.id ?? null,
              createdAt: msg.createdAt,
            },
            unreadCount:
              isIncoming && !isLoadedThread
                ? existing.unreadCount + 1
                : isLoadedThread
                  ? 0
                  : existing.unreadCount,
          };
          const rest = prev.filter((c) => c.peer.id !== peerId);
          return [updatedItem, ...rest];
        });

        if (!foundPeer && !isIncoming) {
          loadConversations(true);
        }

        if (!(isIncoming && isLoadedThread)) {
          onUnreadUpdated(event.totalUnread);
        }
      } else if (event.type === 'dm:read') {
        setConversations((prev) =>
          prev.map((conv) =>
            conv.peer.id === event.peerId ? { ...conv, unreadCount: 0 } : conv,
          ),
        );
        onUnreadUpdated(event.totalUnread);
      }
    });
  }, [
    activePeerId,
    currentUser.id,
    loadConversations,
    loadThread,
    onUnreadUpdated,
  ]);

  React.useLayoutEffect(() => {
    void messages;
    const container = scrollContainerRef.current;
    const action = scrollActionRef.current;
    if (!container || action === 'none') return;
    scrollActionRef.current = 'none';

    if (action === 'preserve') {
      const delta = container.scrollHeight - prevScrollHeightRef.current;
      container.scrollTop = prevScrollTopRef.current + delta;
    } else if (action === 'bottom-instant') {
      container.scrollTop = container.scrollHeight;
    } else if (action === 'bottom-smooth') {
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      } else {
        container.scrollTop = container.scrollHeight;
      }
    }
  }, [messages]);

  const isThreadReady = Boolean(
    activePeerId &&
      activePeer &&
      activePeer.id === activePeerId &&
      !loadingThread,
  );
  const isComposerDisabled =
    !isThreadReady ||
    sending ||
    blockState.isBlockedByMe ||
    blockState.hasBlockedMe;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isThreadReady || !activePeerId) return;
    const targetPeerId = activePeerId;
    const text = (draftsByPeer[targetPeerId] ?? '').trim();
    if (!text) return;

    setSending(true);
    setThreadError(null);
    try {
      const res = await api.sendMessage(targetPeerId, text);
      if (activePeerIdRef.current === targetPeerId) {
        const alreadyExists = messagesRef.current.some(
          (m) => m.id === res.message.id,
        );
        if (!alreadyExists) {
          scrollActionRef.current = 'bottom-smooth';
          setMessages((prev) => {
            if (prev.some((m) => m.id === res.message.id)) return prev;
            const next = [...prev, res.message];
            messagesRef.current = next;
            return next;
          });
          setTotalMessages((t) => t + 1);
        }
      }
      setPeerDraft(targetPeerId, '');
      loadConversations(true);
    } catch (err) {
      if (activePeerIdRef.current === targetPeerId) {
        setThreadError(err instanceof ApiError ? err.message : '发送失败');
      }
    } finally {
      setSending(false);
    }
  };

  // Ensure a newly initiated peer conversation is shown in the sidebar list even before first message
  const displayConversations = React.useMemo(() => {
    if (activePeer && !conversations.some((c) => c.peer.id === activePeer.id)) {
      const synthetic: ConversationItem = {
        peer: activePeer,
        lastMessage: {
          id: 'new',
          senderId: currentUser.id,
          content: '开始新的私信对话...',
          createdAt: new Date().toISOString(),
        },
        unreadCount: 0,
      };
      return [synthetic, ...conversations];
    }
    return conversations;
  }, [activePeer, conversations, currentUser.id]);

  const hasActivePeer = Boolean(activePeerId);

  return (
    <div className={cn('space-y-4', hasActivePeer && 'space-y-0 md:space-y-4')}>
      <div
        className={cn(
          'flex items-center justify-between',
          hasActivePeer && 'hidden md:flex',
        )}
      >
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-ink-primary sm:text-2xl">
            站内私信
          </h1>
          <p className="text-xs text-ink-secondary">
            与社区创作者一对一交流灵感与故事
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => loadConversations(false)}
          className="h-8 text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          刷新
        </Button>
      </div>

      {connectionStatus === 'reconnecting' && (
        <div
          role="status"
          aria-live="polite"
          data-testid="messages-reconnecting-banner"
          className="flex items-center gap-2 rounded-xl border border-warning-border bg-warning-bg px-3.5 py-2 text-xs font-medium text-warning-fg"
        >
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          <span>实时连接已断开，正在尝试重新连接...</span>
        </div>
      )}

      <div
        className={cn(
          'grid grid-cols-1 overflow-hidden rounded-2xl border border-line-subtle bg-surface shadow-card md:min-h-[540px] md:grid-cols-12 md:rounded-3xl',
          hasActivePeer
            ? 'h-[calc(100dvh-8.75rem)] md:h-auto'
            : 'min-h-[420px]',
        )}
      >
        {/* Conversation list pane */}
        <div
          data-testid="messages-conversation-list"
          className={cn(
            'border-b border-line-subtle md:col-span-4 md:block md:border-b-0 md:border-r',
            hasActivePeer && 'hidden',
          )}
        >
          <div className="border-b border-line-subtle px-4 py-3 text-xs font-semibold text-ink-secondary">
            会话列表 ({displayConversations.length})
          </div>

          {loadingList ? (
            <div className="flex h-60 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : listError ? (
            <div className="p-4">
              <div
                data-testid="messages-list-error"
                className="flex flex-col items-center gap-2 rounded-xl border border-danger-border bg-danger-bg px-4 py-4 text-center"
              >
                <p className="text-xs font-medium text-danger-fg">
                  {listError}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loadingList}
                  onClick={() => loadConversations(false)}
                  data-testid="messages-list-retry"
                  className="h-7 px-3 text-xs"
                >
                  <RefreshCw className="h-3 w-3" />
                  重新加载
                </Button>
              </div>
            </div>
          ) : displayConversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <MessageSquare className="h-8 w-8 text-ink-muted" />
              <p className="mt-3 text-sm font-medium text-ink-secondary">
                还没有私信会话
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                去动态流点击感兴趣的用户头像进入主页，即可发起私信
              </p>
            </div>
          ) : (
            <ul className="max-h-[calc(100dvh-14.5rem)] divide-y divide-line-subtle overflow-y-auto md:max-h-[490px]">
              {displayConversations.map((conv) => {
                const selected = conv.peer.id === activePeerId;
                return (
                  <li key={conv.peer.id}>
                    <button
                      type="button"
                      onClick={() => setActivePeerId(conv.peer.id)}
                      className={cn(
                        'flex w-full items-center gap-3 px-4 py-3.5 text-left transition',
                        selected ? 'bg-accent-soft' : 'hover:bg-surface-subtle',
                      )}
                    >
                      <AvatarBadge
                        nickname={conv.peer.nickname}
                        seed={conv.peer.avatarSeed}
                        avatarUrl={conv.peer.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-ink-primary">
                            {conv.peer.nickname}
                          </span>
                          <span className="shrink-0 text-[10px] text-ink-muted">
                            {formatRelativeTime(conv.lastMessage.createdAt)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p className="truncate text-xs text-ink-secondary">
                            {formatConversationPreview(conv.lastMessage)}
                          </p>
                          {conv.unreadCount > 0 && (
                            <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-danger px-1.5 text-[10px] font-bold text-white">
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Chat thread pane */}
        <div
          data-testid="messages-chat-pane"
          className={cn(
            'min-h-0 flex-col md:col-span-8 md:flex',
            hasActivePeer ? 'flex h-full' : 'hidden',
          )}
        >
          {!activePeerId ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-ink-muted">
              <MessageSquare className="h-10 w-10 text-ink-muted/50" />
              <p className="mt-3 text-sm font-medium text-ink-secondary">
                选择一个会话开始聊天
              </p>
            </div>
          ) : loadingThread && !activePeer ? (
            <div className="flex flex-1 flex-col">
              <div className="flex items-center border-b border-line-subtle px-3.5 py-3 md:hidden">
                <button
                  type="button"
                  onClick={() => setActivePeerId(null)}
                  aria-label="返回会话列表"
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>返回</span>
                </button>
              </div>
              <div className="flex flex-1 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-accent" />
              </div>
            </div>
          ) : (
            <>
              <div className="flex shrink-0 items-center gap-2 border-b border-line-subtle px-3.5 py-3 md:px-5 md:py-3.5">
                <button
                  type="button"
                  data-testid="messages-back-button"
                  onClick={() => setActivePeerId(null)}
                  aria-label="返回会话列表"
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-1.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary md:hidden"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>返回</span>
                </button>
                {activePeer && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile(activePeer.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition-opacity hover:opacity-80 md:gap-3"
                    >
                      <AvatarBadge
                        nickname={activePeer.nickname}
                        seed={activePeer.avatarSeed}
                        avatarUrl={activePeer.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink-primary">
                          {activePeer.nickname}
                        </p>
                        <p className="truncate text-[11px] text-ink-muted md:max-w-[260px]">
                          {activePeer.bio || '点击查看个人主页'}
                        </p>
                      </div>
                    </button>
                    <SafetyActionMenu
                      ariaLabel="会话安全操作"
                      triggerTestId="dm-safety-menu"
                      isBlocked={blockState.isBlockedByMe}
                      hideBlock={Boolean(activePeer.isOfficial)}
                      reportLabel="举报用户"
                      onBlock={() => {
                        setBlockError(null);
                        setConfirmBlockOpen(true);
                      }}
                      onUnblock={async () => {
                        if (blocking) return;
                        setBlocking(true);
                        try {
                          await api.unblockUser(activePeer.id);
                          setBlockState((prev) => ({
                            ...prev,
                            isBlockedByMe: false,
                          }));
                          await loadConversations(true);
                        } catch (err) {
                          setThreadError(
                            err instanceof ApiError
                              ? err.message
                              : '解除拉黑失败',
                          );
                        } finally {
                          setBlocking(false);
                        }
                      }}
                      onReport={() => {
                        setReportTarget({
                          targetType: 'user',
                          targetId: activePeer.id,
                          targetAuthorId: activePeer.id,
                          targetAuthorNickname: activePeer.nickname,
                          targetAuthorIsOfficial: activePeer.isOfficial,
                          previewText: activePeer.bio || activePeer.nickname,
                        });
                      }}
                    />
                  </>
                )}
              </div>

              <div
                ref={scrollContainerRef}
                data-testid="messages-scroll-container"
                className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-surface-subtle p-4 sm:p-5 md:max-h-[400px]"
              >
                {!activePeer && threadError ? (
                  <div className="flex h-full min-h-[220px] flex-col items-center justify-center px-4 py-10">
                    <div
                      data-testid="messages-thread-error"
                      className="flex max-w-xs flex-col items-center gap-2 rounded-xl border border-danger-border bg-danger-bg px-5 py-4 text-center"
                    >
                      <AlertCircle className="h-5 w-5 text-danger-fg" />
                      <p className="text-xs font-medium text-danger-fg">
                        {threadError}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={loadingThread}
                        onClick={() => loadThread(activePeerId, false)}
                        data-testid="messages-thread-retry"
                        className="h-7 px-3 text-xs"
                      >
                        <RefreshCw className="h-3 w-3" />
                        重新加载
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.length > 0 && (
                      <div className="flex flex-col items-center justify-center pb-1">
                        {loadOlderError ? (
                          <div className="flex flex-col items-center gap-1.5 rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-center">
                            <p className="text-xs font-medium text-danger-fg">
                              {loadOlderError}
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={loadingOlder}
                              onClick={handleLoadOlder}
                              className="h-7 px-3 text-xs"
                            >
                              {loadingOlder ? (
                                <>
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                  加载中...
                                </>
                              ) : (
                                <>
                                  <RefreshCw className="h-3 w-3" />
                                  重新加载
                                </>
                              )}
                            </Button>
                          </div>
                        ) : hasMoreMessages ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={loadingOlder}
                            onClick={handleLoadOlder}
                            className="h-8 rounded-full px-4 text-xs font-semibold"
                          >
                            {loadingOlder ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                加载中...
                              </>
                            ) : (
                              '加载更早消息'
                            )}
                          </Button>
                        ) : (
                          <span className="text-[11px] text-ink-muted">
                            已显示全部内容
                          </span>
                        )}
                        {totalMessages > 0 && hasMoreMessages && (
                          <span className="mt-1 text-[11px] text-ink-muted tabular-nums">
                            已加载 {messages.length} /{' '}
                            {Math.max(totalMessages, messages.length)}
                          </span>
                        )}
                      </div>
                    )}
                    {messages.length === 0 ? (
                      <p className="py-12 text-center text-xs text-ink-muted">
                        还没有消息记录，发送第一句问候吧 👋
                      </p>
                    ) : (
                      messages.map((msg) => {
                        const isMine = msg.senderId === currentUser.id;
                        const hasText = Boolean(
                          msg.content && msg.content.trim().length > 0,
                        );
                        return (
                          <div
                            key={msg.id}
                            className={cn(
                              'flex flex-col gap-1.5',
                              isMine ? 'items-end' : 'items-start',
                            )}
                          >
                            {hasText && (
                              <div
                                className={cn(
                                  'max-w-[78%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap shadow-sm',
                                  isMine
                                    ? 'bg-accent text-accent-foreground'
                                    : 'border border-line-subtle bg-surface-elevated text-ink-primary',
                                )}
                              >
                                {msg.content}
                              </div>
                            )}

                            {msg.sharedPost &&
                              (msg.sharedPost.unavailable ? (
                                <div className="flex max-w-[320px] items-center gap-2 rounded-2xl border border-dashed border-line-strong bg-surface-muted/80 px-3.5 py-2.5 text-xs text-ink-secondary">
                                  <AlertCircle className="h-4 w-4 shrink-0 text-ink-muted" />
                                  <span>该动态已被删除或不可查看</span>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onOpenPost(msg.sharedPost!.id)}
                                  className="group w-full max-w-[300px] sm:max-w-[340px] rounded-2xl border border-line-subtle bg-surface-elevated p-3 text-left shadow-sm transition hover:border-accent/50 hover:shadow-md"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex min-w-0 items-center gap-2">
                                      {msg.sharedPost.author && (
                                        <AvatarBadge
                                          nickname={
                                            msg.sharedPost.author.nickname
                                          }
                                          seed={
                                            msg.sharedPost.author.avatarSeed
                                          }
                                          avatarUrl={
                                            msg.sharedPost.author.avatarUrl
                                          }
                                          size="sm"
                                        />
                                      )}
                                      <span className="truncate text-xs font-bold text-ink-primary">
                                        {msg.sharedPost.author?.nickname ||
                                          '社区用户'}
                                      </span>
                                      {msg.sharedPost.author?.isOfficial && (
                                        <OfficialBadge
                                          label={
                                            msg.sharedPost.author.officialBadge
                                          }
                                        />
                                      )}
                                    </div>
                                    <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-accent-text opacity-80 group-hover:opacity-100">
                                      查看动态
                                      <ExternalLink className="h-3 w-3" />
                                    </span>
                                  </div>
                                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">
                                    {msg.sharedPost.contentPreview}
                                  </p>
                                  {msg.sharedPost.imageUrl && (
                                    <div className="mt-2 overflow-hidden rounded-xl border border-line-subtle bg-surface-muted">
                                      <img
                                        src={msg.sharedPost.imageUrl}
                                        alt="分享动态配图"
                                        loading="lazy"
                                        className="max-h-36 w-full object-cover"
                                      />
                                    </div>
                                  )}
                                </button>
                              ))}

                            <div className="flex items-center gap-2 px-1">
                              <span className="text-[10px] text-ink-muted">
                                {formatRelativeTime(msg.createdAt)}
                              </span>
                              {!isMine && activePeer && (
                                <button
                                  type="button"
                                  data-testid={`dm-report-msg-${msg.id}`}
                                  onClick={() =>
                                    setReportTarget({
                                      targetType: 'message',
                                      targetId: msg.id,
                                      targetAuthorId: activePeer.id,
                                      targetAuthorNickname: activePeer.nickname,
                                      targetAuthorIsOfficial:
                                        activePeer.isOfficial,
                                      previewText:
                                        msg.content ||
                                        msg.sharedPost?.contentPreview ||
                                        '私信消息',
                                    })
                                  }
                                  className="inline-flex items-center gap-0.5 text-[10px] font-medium text-ink-muted transition-colors hover:text-danger-fg"
                                  aria-label="举报该私信"
                                >
                                  <Flag className="h-2.5 w-2.5" />
                                  <span>举报</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </>
                )}
              </div>

              {threadError && activePeer && (
                <div className="border-t border-danger-border bg-danger-bg px-4 py-2 text-xs text-danger-fg">
                  {threadError}
                </div>
              )}

              {blockState.isBlockedByMe && activePeer && (
                <div
                  data-testid="dm-blocked-by-me-banner"
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-danger-border bg-danger-bg px-4 py-2.5 text-xs text-danger-fg"
                >
                  <span>你已拉黑对方，解除拉黑后可继续发送私信。</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={blocking}
                    onClick={async () => {
                      setBlocking(true);
                      try {
                        await api.unblockUser(activePeer.id);
                        setBlockState((prev) => ({
                          ...prev,
                          isBlockedByMe: false,
                        }));
                        await loadConversations(true);
                      } catch (err) {
                        setThreadError(
                          err instanceof ApiError
                            ? err.message
                            : '解除拉黑失败',
                        );
                      } finally {
                        setBlocking(false);
                      }
                    }}
                    className="h-7 px-2.5 text-xs"
                  >
                    解除拉黑
                  </Button>
                </div>
              )}

              {!blockState.isBlockedByMe && blockState.hasBlockedMe && (
                <div
                  data-testid="dm-blocked-me-banner"
                  className="border-t border-warning-border bg-warning-bg px-4 py-2.5 text-xs text-warning-fg"
                >
                  由于隐私或安全限制，暂时无法向该用户发送私信。
                </div>
              )}

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-line-subtle bg-surface p-3.5"
              >
                <Input
                  value={draft}
                  onChange={(e) => {
                    if (!activePeerId) return;
                    setPeerDraft(activePeerId, e.target.value);
                  }}
                  placeholder={
                    !isThreadReady
                      ? threadError
                        ? '会话加载失败，请重试后再发送'
                        : '会话加载中...'
                      : blockState.isBlockedByMe
                        ? '已拉黑对方，无法发送私信'
                        : blockState.hasBlockedMe
                          ? '暂时无法向该用户发送私信'
                          : '输入私信内容，按回车发送...'
                  }
                  maxLength={2000}
                  disabled={isComposerDisabled}
                />
                <Button
                  type="submit"
                  variant="gradient"
                  disabled={isComposerDisabled || !draft.trim()}
                  className="shrink-0 rounded-xl px-4"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  发送
                </Button>
              </form>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmBlockOpen}
        onOpenChange={(open) => {
          setConfirmBlockOpen(open);
          if (!open) setBlockError(null);
        }}
        title={`确认拉黑 ${activePeer?.nickname || '该用户'}？`}
        description="拉黑后将解除双方关注关系，阻断后续私信与互动，并从私信列表中隐藏对方。"
        confirmLabel="确认拉黑"
        loading={blocking}
        error={blockError}
        testId="dm-block-confirm-dialog"
        onConfirm={async () => {
          if (!activePeer || blocking) return;
          setBlocking(true);
          setBlockError(null);
          try {
            await api.blockUser(activePeer.id);
            setBlockState((prev) => ({ ...prev, isBlockedByMe: true }));
            setConversations((prev) =>
              prev.filter((c) => c.peer.id !== activePeer.id),
            );
            setConfirmBlockOpen(false);
            await loadConversations(true);
          } catch (err) {
            setBlockError(err instanceof ApiError ? err.message : '拉黑失败');
          } finally {
            setBlocking(false);
          }
        }}
      />

      <ReportDialog
        open={Boolean(reportTarget)}
        target={reportTarget}
        onOpenChange={(open) => {
          if (!open) setReportTarget(null);
        }}
        onQuickBlocked={() => {
          if (activePeer) {
            setBlockState((prev) => ({ ...prev, isBlockedByMe: true }));
            setConversations((prev) =>
              prev.filter((c) => c.peer.id !== activePeer.id),
            );
            void loadConversations(true);
          }
        }}
      />
    </div>
  );
}
