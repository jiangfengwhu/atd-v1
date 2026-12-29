import { DM_SEARCH_MAX_QUERY_LENGTH, parseDmSearchTerms } from '@shared/dm';
import {
  CheckCheck,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { DmConversationList } from '@/components/DmConversationList';
import {
  formatConversationPreview,
  HighlightedText,
} from '@/components/DmShared';
import { UserIdentityBadges } from '@/components/UserIdentityBadges';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import type {
  ConversationItem,
  DmConversationBox,
  DmSearchMessageItem,
} from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  buildSearchSnippet,
  mergeUniqueById,
  resolveSidebarPanelMode,
} from '@/lib/dm-state';
import { searchMessages } from '@/lib/dmApi';
import { getPerfHook } from '@/lib/perfHook';
import { cn, formatRelativeTime } from '@/lib/utils';

export interface DmSidebarPaneHandle {
  removeMessageById: (messageId: string) => void;
  removeConversationByPeerId: (peerId: string) => void;
}

export interface DmSidebarPaneProps {
  currentUserId: string;
  activeBox: DmConversationBox;
  requestCount: number;
  unreadOnly?: boolean;
  canMarkAllRead?: boolean;
  markingAllRead?: boolean;
  hasActivePeer: boolean;
  activePeerId: string | null;
  displayConversations: readonly ConversationItem[];
  loadingList: boolean;
  listError: string | null;
  hasMoreConversations: boolean;
  loadingMoreConversations: boolean;
  loadMoreError: string | null;
  onSwitchBox: (box: DmConversationBox) => void;
  onToggleUnreadOnly?: () => void;
  onClearUnreadFilter?: () => void;
  onMarkAllRead?: () => void;
  onSelectPeer: (peerId: string) => void;
  onLeaveConversation?: (conversation: ConversationItem) => void;
  onToggleConversationUnread?: (conversation: ConversationItem) => void;
  togglingUnreadPeerId?: string | null;
  onJumpToMessage: (
    peerId: string,
    messageId: string,
    terms: readonly string[],
  ) => void;
  onReloadList: () => void;
  onLoadMoreConversations: () => void;
  onOpenNewDm: () => void;
}

export const DmSidebarPane = React.memo(
  React.forwardRef<DmSidebarPaneHandle, DmSidebarPaneProps>(
    function DmSidebarPane(
      {
        currentUserId,
        activeBox,
        requestCount,
        unreadOnly = false,
        canMarkAllRead = false,
        markingAllRead = false,
        hasActivePeer,
        activePeerId,
        displayConversations,
        loadingList,
        listError,
        hasMoreConversations,
        loadingMoreConversations,
        loadMoreError,
        onSwitchBox,
        onToggleUnreadOnly,
        onClearUnreadFilter,
        onMarkAllRead,
        onSelectPeer,
        onLeaveConversation,
        onToggleConversationUnread,
        togglingUnreadPeerId,
        onJumpToMessage,
        onReloadList,
        onLoadMoreConversations,
        onOpenNewDm,
      },
      ref,
    ) {
      getPerfHook()?.onDmSidebarSearchRender?.();

      const [conversationSearch, setConversationSearch] = React.useState('');
      const [sidebarSearchLoading, setSidebarSearchLoading] =
        React.useState(false);
      const [sidebarSearchLoadingMore, setSidebarSearchLoadingMore] =
        React.useState(false);
      const [sidebarSearchError, setSidebarSearchError] = React.useState<
        string | null
      >(null);
      const [sidebarSearchTerms, setSidebarSearchTerms] = React.useState<
        string[]
      >([]);
      const [sidebarSearchConversations, setSidebarSearchConversations] =
        React.useState<ConversationItem[]>([]);
      const [sidebarSearchMessages, setSidebarSearchMessages] = React.useState<
        DmSearchMessageItem[]
      >([]);
      const [sidebarSearchHasMore, setSidebarSearchHasMore] =
        React.useState(false);
      const [sidebarSearchNextCursor, setSidebarSearchNextCursor] =
        React.useState<string | null>(null);
      const [sidebarSearchReloadTick, setSidebarSearchReloadTick] =
        React.useState(0);

      const isMountedRef = React.useRef(true);
      const sidebarSearchSeqRef = React.useRef(0);
      const activeBoxRef = React.useRef<DmConversationBox>(activeBox);
      activeBoxRef.current = activeBox;
      const prevUserIdRef = React.useRef(currentUserId);
      const prevBoxRef = React.useRef<DmConversationBox>(activeBox);

      React.useEffect(() => {
        isMountedRef.current = true;
        return () => {
          isMountedRef.current = false;
          sidebarSearchSeqRef.current += 1;
        };
      }, []);

      React.useImperativeHandle(
        ref,
        () => ({
          removeMessageById(messageId: string) {
            setSidebarSearchMessages((prev) => {
              if (!prev.some((m) => m.id === messageId)) return prev;
              return prev.filter((m) => m.id !== messageId);
            });
          },
          removeConversationByPeerId(peerId: string) {
            setSidebarSearchConversations((prev) => {
              if (!prev.some((c) => c.peer.id === peerId)) return prev;
              return prev.filter((c) => c.peer.id !== peerId);
            });
            setSidebarSearchMessages((prev) => {
              if (!prev.some((m) => m.peer.id === peerId)) return prev;
              return prev.filter((m) => m.peer.id !== peerId);
            });
          },
        }),
        [],
      );

      // Reset search state and bump sequence when account or inbox/requests box changes
      React.useEffect(() => {
        const userChanged = prevUserIdRef.current !== currentUserId;
        const boxChanged = prevBoxRef.current !== activeBox;
        if (!userChanged && !boxChanged) return;
        prevUserIdRef.current = currentUserId;
        prevBoxRef.current = activeBox;
        sidebarSearchSeqRef.current += 1;
        setConversationSearch('');
        setSidebarSearchLoading(false);
        setSidebarSearchLoadingMore(false);
        setSidebarSearchError(null);
        setSidebarSearchTerms([]);
        setSidebarSearchConversations([]);
        setSidebarSearchMessages([]);
        setSidebarSearchHasMore(false);
        setSidebarSearchNextCursor(null);
      }, [activeBox, currentUserId]);

      React.useEffect(() => {
        void sidebarSearchReloadTick;
        const trimmed = conversationSearch.trim();
        if (!trimmed) {
          sidebarSearchSeqRef.current += 1;
          setSidebarSearchLoading(false);
          setSidebarSearchLoadingMore(false);
          setSidebarSearchError(null);
          setSidebarSearchTerms([]);
          setSidebarSearchConversations([]);
          setSidebarSearchMessages([]);
          setSidebarSearchHasMore(false);
          setSidebarSearchNextCursor(null);
          return;
        }

        if (trimmed.length > DM_SEARCH_MAX_QUERY_LENGTH) {
          sidebarSearchSeqRef.current += 1;
          setSidebarSearchLoading(false);
          setSidebarSearchError(
            `搜索关键词不能超过 ${DM_SEARCH_MAX_QUERY_LENGTH} 个字符`,
          );
          setSidebarSearchConversations([]);
          setSidebarSearchMessages([]);
          setSidebarSearchHasMore(false);
          setSidebarSearchNextCursor(null);
          return;
        }

        const seq = ++sidebarSearchSeqRef.current;
        const targetBox = activeBox;
        setSidebarSearchLoading(true);
        setSidebarSearchError(null);

        const timerId = window.setTimeout(() => {
          void searchMessages({ q: trimmed, box: targetBox, limit: 20 })
            .then((res) => {
              if (
                !isMountedRef.current ||
                seq !== sidebarSearchSeqRef.current
              ) {
                return;
              }
              setSidebarSearchTerms(
                res.terms.length > 0 ? res.terms : parseDmSearchTerms(trimmed),
              );
              setSidebarSearchConversations(res.conversations);
              setSidebarSearchMessages(res.messages);
              setSidebarSearchHasMore(res.hasMore);
              setSidebarSearchNextCursor(res.nextCursor);
              setSidebarSearchError(null);
            })
            .catch((err) => {
              if (
                !isMountedRef.current ||
                seq !== sidebarSearchSeqRef.current
              ) {
                return;
              }
              setSidebarSearchError(
                err instanceof ApiError
                  ? err.message
                  : '搜索历史私信失败，请重试',
              );
            })
            .finally(() => {
              if (isMountedRef.current && seq === sidebarSearchSeqRef.current) {
                setSidebarSearchLoading(false);
              }
            });
        }, 220);

        return () => {
          window.clearTimeout(timerId);
        };
      }, [activeBox, conversationSearch, sidebarSearchReloadTick]);

      const handleLoadMoreSidebarSearch = React.useCallback(async () => {
        const trimmed = conversationSearch.trim();
        if (
          !trimmed ||
          !sidebarSearchNextCursor ||
          sidebarSearchLoading ||
          sidebarSearchLoadingMore
        ) {
          return;
        }
        const seq = sidebarSearchSeqRef.current;
        setSidebarSearchLoadingMore(true);
        setSidebarSearchError(null);
        try {
          const res = await searchMessages({
            q: trimmed,
            box: activeBoxRef.current,
            limit: 20,
            cursor: sidebarSearchNextCursor,
          });
          if (!isMountedRef.current || seq !== sidebarSearchSeqRef.current) {
            return;
          }
          setSidebarSearchMessages((prev) =>
            mergeUniqueById(prev, res.messages),
          );
          setSidebarSearchHasMore(res.hasMore);
          setSidebarSearchNextCursor(res.nextCursor);
        } catch (err) {
          if (!isMountedRef.current || seq !== sidebarSearchSeqRef.current) {
            return;
          }
          setSidebarSearchError(
            err instanceof ApiError ? err.message : '加载更多搜索结果失败',
          );
        } finally {
          if (isMountedRef.current && seq === sidebarSearchSeqRef.current) {
            setSidebarSearchLoadingMore(false);
          }
        }
      }, [
        conversationSearch,
        sidebarSearchLoading,
        sidebarSearchLoadingMore,
        sidebarSearchNextCursor,
      ]);

      const sidebarPanelMode = resolveSidebarPanelMode({
        loadingList,
        listError,
        conversationSearch,
        conversationCount: displayConversations.length,
        hasMoreConversations,
        loadingMoreConversations,
      });

      return (
        <div
          data-testid="messages-conversation-list"
          className={cn(
            'border-b border-line-subtle md:col-span-4 md:flex md:min-h-0 md:flex-col md:border-b-0 md:border-r',
            hasActivePeer && 'hidden',
          )}
        >
          <div className="shrink-0 space-y-2 border-b border-line-subtle px-4 py-3">
            <div
              role="tablist"
              aria-label="私信收件箱分类"
              className="grid grid-cols-2 gap-1 rounded-xl bg-surface-subtle p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeBox === 'inbox'}
                data-testid="messages-tab-inbox"
                onClick={() => onSwitchBox('inbox')}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
                  activeBox === 'inbox'
                    ? 'bg-surface text-ink-primary shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary',
                )}
              >
                <span>收件箱</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeBox === 'requests'}
                data-testid="messages-tab-requests"
                onClick={() => onSwitchBox('requests')}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
                  activeBox === 'requests'
                    ? 'bg-surface text-ink-primary shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary',
                )}
              >
                <span>消息请求</span>
                {requestCount > 0 && (
                  <span
                    data-testid="messages-requests-badge"
                    className={cn(
                      'inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold',
                      activeBox === 'requests'
                        ? 'bg-accent text-accent-foreground'
                        : 'bg-accent-soft text-accent-text',
                    )}
                  >
                    {requestCount > 99 ? '99+' : requestCount}
                  </span>
                )}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div
                data-testid="messages-conversation-count"
                className="truncate text-xs font-semibold text-ink-secondary"
              >
                {activeBox === 'requests'
                  ? '消息请求'
                  : unreadOnly
                    ? '未读会话'
                    : '会话列表'}{' '}
                ({displayConversations.length}
                {hasMoreConversations ? '+' : ''})
              </div>
              {activeBox === 'inbox' &&
                (onToggleUnreadOnly || onMarkAllRead) && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {onToggleUnreadOnly && (
                      <button
                        type="button"
                        aria-pressed={unreadOnly}
                        data-testid="messages-unread-filter-toggle"
                        onClick={onToggleUnreadOnly}
                        className={cn(
                          'inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition',
                          unreadOnly
                            ? 'border-accent/40 bg-accent-soft text-accent-text'
                            : 'border-line-subtle bg-surface-subtle text-ink-secondary hover:border-line hover:text-ink-primary',
                        )}
                      >
                        <span>仅看未读</span>
                      </button>
                    )}
                    {onMarkAllRead && (
                      <button
                        type="button"
                        disabled={!canMarkAllRead || markingAllRead}
                        data-testid="messages-mark-all-read-button"
                        onClick={onMarkAllRead}
                        title="将全部收件箱私信标为已读"
                        className="inline-flex h-6 items-center gap-1 rounded-full border border-line-subtle bg-surface-subtle px-2 text-[11px] font-medium text-ink-secondary transition hover:border-line hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {markingAllRead ? (
                          <Loader2
                            className="h-3 w-3 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <CheckCheck className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>全部已读</span>
                      </button>
                    )}
                  </div>
                )}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={conversationSearch}
                onChange={(e) => setConversationSearch(e.target.value)}
                placeholder="搜索联系人或历史私信..."
                aria-label="搜索私信会话与历史消息"
                data-testid="messages-conversation-search"
                className="h-8 w-full rounded-xl border border-line-subtle bg-surface-subtle pl-8 pr-7 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
              />
              {conversationSearch && (
                <button
                  type="button"
                  aria-label="清空会话搜索"
                  data-testid="messages-conversation-search-clear"
                  onClick={() => setConversationSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {sidebarPanelMode === 'loading' ? (
            <div className="flex h-60 flex-1 items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-accent" />
            </div>
          ) : sidebarPanelMode === 'error' ? (
            <div className="flex-1 p-4">
              <Banner
                variant="danger"
                data-testid="messages-list-error"
                className="flex flex-col items-center gap-2 px-4 py-4 text-center"
              >
                <p className="text-xs font-medium text-danger-fg">
                  {listError}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loadingList}
                  onClick={onReloadList}
                  data-testid="messages-list-retry"
                  className="h-7 px-3 text-xs"
                >
                  <RefreshCw className="h-3 w-3" />
                  重新加载
                </Button>
              </Banner>
            </div>
          ) : sidebarPanelMode === 'search' ? (
            sidebarSearchLoading ? (
              <div
                data-testid="messages-conversation-search-loading"
                className="flex flex-1 items-center justify-center gap-2 px-6 py-14 text-xs text-ink-muted"
              >
                <Loader2 className="h-4 w-4 animate-spin text-accent" />
                <span>正在搜索历史私信...</span>
              </div>
            ) : sidebarSearchError ? (
              <div className="flex-1 p-4">
                <Banner
                  variant="danger"
                  data-testid="messages-conversation-search-error"
                  className="flex flex-col items-center gap-2 px-4 py-4 text-center"
                >
                  <p className="text-xs font-medium text-danger-fg">
                    {sidebarSearchError}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSidebarSearchReloadTick((n) => n + 1)}
                    className="h-7 px-3 text-xs"
                  >
                    <RefreshCw className="h-3 w-3" />
                    重试
                  </Button>
                </Banner>
              </div>
            ) : sidebarSearchConversations.length === 0 &&
              sidebarSearchMessages.length === 0 ? (
              <div
                data-testid="messages-conversation-search-empty"
                className="flex flex-col items-center justify-center px-6 py-14 text-center"
              >
                <Search className="h-7 w-7 text-ink-muted/70" />
                <p className="mt-2.5 text-xs font-medium text-ink-secondary">
                  未找到匹配的联系人或历史私信
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConversationSearch('')}
                  className="mt-3 h-7 px-3 text-xs"
                >
                  清空搜索
                </Button>
              </div>
            ) : (
              <div
                data-testid="messages-search-results"
                className="min-h-0 flex-1 max-h-[calc(100dvh-17.5rem-var(--safe-area-bottom))] overflow-y-auto md:max-h-none"
              >
                {sidebarSearchConversations.length > 0 && (
                  <div data-testid="dm-search-group-conversations">
                    <div className="sticky top-0 z-10 border-b border-line-subtle bg-surface-subtle/95 px-4 py-1.5 text-[11px] font-semibold text-ink-secondary backdrop-blur-sm">
                      联系人会话 ({sidebarSearchConversations.length})
                    </div>
                    <ul className="divide-y divide-line-subtle">
                      {sidebarSearchConversations.map((conv) => {
                        const selected = conv.peer.id === activePeerId;
                        return (
                          <li key={conv.peer.id}>
                            <button
                              type="button"
                              data-testid={`dm-search-conv-${conv.peer.id}`}
                              onClick={() => onSelectPeer(conv.peer.id)}
                              className={cn(
                                'flex w-full items-center gap-3 px-4 py-3 text-left transition',
                                selected
                                  ? 'bg-accent-soft'
                                  : 'hover:bg-surface-subtle',
                              )}
                            >
                              <AvatarBadge
                                nickname={conv.peer.nickname}
                                seed={conv.peer.avatarSeed}
                                avatarUrl={conv.peer.avatarUrl}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex min-w-0 items-center gap-1.5">
                                    <span className="min-w-0 truncate text-xs font-semibold text-ink-primary">
                                      <HighlightedText
                                        text={conv.peer.nickname}
                                        terms={sidebarSearchTerms}
                                      />
                                    </span>
                                    <UserIdentityBadges
                                      isBot={conv.peer.isBot}
                                      size="sm"
                                    />
                                  </span>
                                  <span className="shrink-0 text-[10px] text-ink-muted">
                                    {formatRelativeTime(
                                      conv.lastMessage.createdAt,
                                    )}
                                  </span>
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                                  {formatConversationPreview(
                                    conv.lastMessage,
                                    currentUserId,
                                  )}
                                </p>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {sidebarSearchMessages.length > 0 && (
                  <div data-testid="dm-search-group-messages">
                    <div className="sticky top-0 z-10 border-b border-line-subtle bg-surface-subtle/95 px-4 py-1.5 text-[11px] font-semibold text-ink-secondary backdrop-blur-sm">
                      历史消息 ({sidebarSearchMessages.length}
                      {sidebarSearchHasMore ? '+' : ''})
                    </div>
                    <ul className="divide-y divide-line-subtle">
                      {sidebarSearchMessages.map((item) => {
                        const isMine = item.senderId === currentUserId;
                        const snippet = buildSearchSnippet(
                          item.content,
                          sidebarSearchTerms,
                          96,
                        );
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              data-testid={`dm-search-hit-${item.id}`}
                              onClick={() =>
                                onJumpToMessage(
                                  item.peer.id,
                                  item.id,
                                  sidebarSearchTerms,
                                )
                              }
                              className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-surface-subtle"
                            >
                              <AvatarBadge
                                nickname={item.peer.nickname}
                                seed={item.peer.avatarSeed}
                                avatarUrl={item.peer.avatarUrl}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex min-w-0 items-center gap-1.5">
                                    <span className="min-w-0 truncate text-xs font-semibold text-ink-primary">
                                      {item.peer.nickname}
                                    </span>
                                    <UserIdentityBadges
                                      isBot={item.peer.isBot}
                                      size="sm"
                                    />
                                  </span>
                                  <span className="shrink-0 text-[10px] text-ink-muted">
                                    {formatRelativeTime(item.createdAt)}
                                  </span>
                                </div>
                                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                                  {isMine && (
                                    <span className="mr-1 text-ink-muted">
                                      我:
                                    </span>
                                  )}
                                  <HighlightedText
                                    text={snippet}
                                    terms={sidebarSearchTerms}
                                  />
                                </p>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {sidebarSearchHasMore && (
                      <div className="px-4 py-3 text-center">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={sidebarSearchLoadingMore}
                          data-testid="dm-search-load-more"
                          onClick={() => void handleLoadMoreSidebarSearch()}
                          className="h-8 w-full gap-1.5 text-xs"
                        >
                          {sidebarSearchLoadingMore && (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          )}
                          {sidebarSearchLoadingMore
                            ? '加载中...'
                            : '加载更多历史消息'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          ) : sidebarPanelMode === 'empty' ? (
            <div
              data-testid={
                unreadOnly && activeBox === 'inbox'
                  ? 'messages-unread-empty-state'
                  : 'messages-empty-state'
              }
              className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center"
            >
              <MessageSquare className="h-8 w-8 text-ink-muted" />
              <p className="mt-3 text-sm font-medium text-ink-secondary">
                {activeBox === 'requests'
                  ? '暂无消息请求'
                  : unreadOnly
                    ? '暂无未读私信'
                    : '还没有私信会话'}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {activeBox === 'requests'
                  ? '来自未关注用户的私信请求会隔离显示在这里，接受前不会发送已读回执'
                  : unreadOnly
                    ? '当前收件箱中的未读会话都已处理完毕'
                    : '搜索社区成员昵称，直接发起第一条私信对话'}
              </p>
              {activeBox === 'inbox' && unreadOnly && onClearUnreadFilter ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="messages-unread-empty-show-all"
                  onClick={onClearUnreadFilter}
                  className="mt-4 h-8 gap-1.5 px-3.5 text-xs"
                >
                  查看全部会话
                </Button>
              ) : activeBox === 'inbox' ? (
                <Button
                  type="button"
                  variant="gradient"
                  size="sm"
                  data-testid="messages-empty-new-dm-button"
                  onClick={onOpenNewDm}
                  className="mt-4 h-8 gap-1.5 px-3.5 text-xs"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  发起私信
                </Button>
              ) : null}
            </div>
          ) : (
            <DmConversationList
              conversations={displayConversations}
              currentUserId={currentUserId}
              activePeerId={activePeerId}
              hasMoreConversations={hasMoreConversations}
              loadingMoreConversations={loadingMoreConversations}
              loadMoreError={loadMoreError}
              onSelectPeer={onSelectPeer}
              onLeaveConversation={onLeaveConversation}
              onToggleConversationUnread={onToggleConversationUnread}
              togglingUnreadPeerId={togglingUnreadPeerId}
              onLoadMoreConversations={onLoadMoreConversations}
            />
          )}
        </div>
      );
    },
  ),
);
