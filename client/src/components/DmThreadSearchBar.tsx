import { DM_SEARCH_MAX_QUERY_LENGTH, parseDmSearchTerms } from '@shared/dm';
import { ChevronDown, ChevronUp, Loader2, Search, X } from 'lucide-react';
import * as React from 'react';
import { EMPTY_HIGHLIGHT_TERMS, HighlightedText } from '@/components/DmShared';
import { Button } from '@/components/ui/button';
import type { DmSearchMessageItem } from '@/lib/api';
import { ApiError } from '@/lib/apiClient';
import {
  buildSearchSnippet,
  mergeUniqueById,
  resolveNextThreadSearchIndex,
} from '@/lib/dm-state';
import { searchMessages } from '@/lib/dmApi';
import { getPerfHook } from '@/lib/perfHook';
import { cn, formatRelativeTime } from '@/lib/utils';

export interface DmThreadSearchBarHandle {
  removeMessageById: (messageId: string) => void;
}

export interface DmThreadSearchBarProps {
  activePeerId: string;
  activePeerNickname: string;
  currentUserId: string;
  onHighlightTermsChange: (terms: readonly string[]) => void;
  onJumpToMessage: (
    peerId: string,
    messageId: string,
    terms: readonly string[],
  ) => void;
  onClose: () => void;
}

export const DmThreadSearchBar = React.memo(
  React.forwardRef<DmThreadSearchBarHandle, DmThreadSearchBarProps>(
    function DmThreadSearchBar(
      {
        activePeerId,
        activePeerNickname,
        currentUserId,
        onHighlightTermsChange,
        onJumpToMessage,
        onClose,
      },
      ref,
    ) {
      getPerfHook()?.onDmThreadSearchRender?.();

      const [query, setQuery] = React.useState('');
      const [loading, setLoading] = React.useState(false);
      const [loadingMore, setLoadingMore] = React.useState(false);
      const [error, setError] = React.useState<string | null>(null);
      const [terms, setTerms] = React.useState<string[]>([]);
      const [results, setResults] = React.useState<DmSearchMessageItem[]>([]);
      const [hasMore, setHasMore] = React.useState(false);
      const [nextCursor, setNextCursor] = React.useState<string | null>(null);
      const [activeIndex, setActiveIndex] = React.useState(-1);
      const [reloadTick, setReloadTick] = React.useState(0);

      const inputRef = React.useRef<HTMLInputElement | null>(null);
      const isMountedRef = React.useRef(true);
      const seqRef = React.useRef(0);
      const prevScopeRef = React.useRef({
        peerId: activePeerId,
        userId: currentUserId,
      });

      React.useEffect(() => {
        isMountedRef.current = true;
        inputRef.current?.focus();
        return () => {
          isMountedRef.current = false;
          seqRef.current += 1;
        };
      }, []);

      React.useImperativeHandle(
        ref,
        () => ({
          removeMessageById(messageId: string) {
            setResults((prev) => {
              if (!prev.some((m) => m.id === messageId)) return prev;
              return prev.filter((m) => m.id !== messageId);
            });
          },
        }),
        [],
      );

      // Reset local search state & debounce sequence when activePeerId or currentUserId changes
      React.useEffect(() => {
        if (
          prevScopeRef.current.peerId === activePeerId &&
          prevScopeRef.current.userId === currentUserId
        ) {
          return;
        }
        prevScopeRef.current = { peerId: activePeerId, userId: currentUserId };
        seqRef.current += 1;
        setQuery('');
        setLoading(false);
        setLoadingMore(false);
        setError(null);
        setTerms([]);
        setResults([]);
        setHasMore(false);
        setNextCursor(null);
        setActiveIndex(-1);
        onHighlightTermsChange(EMPTY_HIGHLIGHT_TERMS);
      }, [activePeerId, currentUserId, onHighlightTermsChange]);

      React.useEffect(() => {
        void reloadTick;
        if (!activePeerId) {
          seqRef.current += 1;
          setLoading(false);
          setLoadingMore(false);
          setError(null);
          return;
        }

        const trimmed = query.trim();
        if (!trimmed) {
          seqRef.current += 1;
          setLoading(false);
          setLoadingMore(false);
          setError(null);
          setTerms([]);
          setResults([]);
          setHasMore(false);
          setNextCursor(null);
          setActiveIndex(-1);
          onHighlightTermsChange(EMPTY_HIGHLIGHT_TERMS);
          return;
        }

        if (trimmed.length > DM_SEARCH_MAX_QUERY_LENGTH) {
          seqRef.current += 1;
          setLoading(false);
          setError(`搜索关键词不能超过 ${DM_SEARCH_MAX_QUERY_LENGTH} 个字符`);
          setResults([]);
          setHasMore(false);
          setNextCursor(null);
          setActiveIndex(-1);
          return;
        }

        const seq = ++seqRef.current;
        const peerId = activePeerId;
        setLoading(true);
        setError(null);

        const timerId = window.setTimeout(() => {
          void searchMessages({ q: trimmed, peerId, limit: 20 })
            .then((res) => {
              if (!isMountedRef.current || seq !== seqRef.current) {
                return;
              }
              const nextTerms =
                res.terms.length > 0 ? res.terms : parseDmSearchTerms(trimmed);
              setTerms(nextTerms);
              onHighlightTermsChange(nextTerms);
              setResults(res.messages);
              setHasMore(res.hasMore);
              setNextCursor(res.nextCursor);
              setActiveIndex(-1);
              setError(null);
            })
            .catch((err) => {
              if (!isMountedRef.current || seq !== seqRef.current) {
                return;
              }
              setError(
                err instanceof ApiError
                  ? err.message
                  : '搜索当前会话失败，请重试',
              );
            })
            .finally(() => {
              if (isMountedRef.current && seq === seqRef.current) {
                setLoading(false);
              }
            });
        }, 220);

        return () => {
          window.clearTimeout(timerId);
        };
      }, [activePeerId, onHighlightTermsChange, query, reloadTick]);

      const handleLoadMore = React.useCallback(async () => {
        const trimmed = query.trim();
        if (
          !activePeerId ||
          !trimmed ||
          !nextCursor ||
          loading ||
          loadingMore
        ) {
          return;
        }
        const seq = seqRef.current;
        setLoadingMore(true);
        setError(null);
        try {
          const res = await searchMessages({
            q: trimmed,
            peerId: activePeerId,
            limit: 20,
            cursor: nextCursor,
          });
          if (!isMountedRef.current || seq !== seqRef.current) return;
          setResults((prev) => mergeUniqueById(prev, res.messages));
          setHasMore(res.hasMore);
          setNextCursor(res.nextCursor);
        } catch (err) {
          if (!isMountedRef.current || seq !== seqRef.current) return;
          setError(
            err instanceof ApiError ? err.message : '加载更多命中消息失败',
          );
        } finally {
          if (isMountedRef.current && seq === seqRef.current) {
            setLoadingMore(false);
          }
        }
      }, [activePeerId, loading, loadingMore, nextCursor, query]);

      const handleNavigate = React.useCallback(
        (direction: 'prev' | 'next') => {
          if (!activePeerId || results.length === 0) return;
          const nextIndex = resolveNextThreadSearchIndex({
            currentIndex: activeIndex,
            total: results.length,
            direction,
          });
          if (nextIndex < 0) return;
          setActiveIndex(nextIndex);
          const target = results[nextIndex];
          if (target) {
            onJumpToMessage(activePeerId, target.id, terms);
          }
        },
        [activeIndex, activePeerId, onJumpToMessage, results, terms],
      );

      const handleKeyDown = React.useCallback(
        (e: React.KeyboardEvent<HTMLInputElement>) => {
          if (e.key === 'Enter' && results.length > 0) {
            e.preventDefault();
            handleNavigate(e.shiftKey ? 'prev' : 'next');
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          }
        },
        [handleNavigate, onClose, results.length],
      );

      return (
        <div
          data-testid="dm-thread-search-bar"
          className="shrink-0 border-b border-line-subtle bg-surface-subtle/80 px-3.5 py-2.5 md:px-5"
        >
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="搜索当前会话历史消息..."
                aria-label="搜索当前会话历史消息"
                data-testid="dm-thread-search-input"
                className="h-8 w-full rounded-xl border border-line-subtle bg-surface pl-8 pr-7 text-xs text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label="清空会话内搜索"
                  data-testid="dm-thread-search-clear"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {results.length > 0 && (
              <div className="flex shrink-0 items-center gap-1">
                <span
                  data-testid="dm-thread-search-count"
                  className="px-1.5 text-[11px] font-medium text-ink-secondary tabular-nums"
                >
                  {activeIndex >= 0
                    ? `${activeIndex + 1} / ${results.length}${hasMore ? '+' : ''}`
                    : `${results.length}${hasMore ? '+' : ''} 条`}
                </span>
                <button
                  type="button"
                  aria-label="上一条匹配消息"
                  data-testid="dm-thread-search-prev"
                  onClick={() => handleNavigate('prev')}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line-subtle bg-surface text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="下一条匹配消息"
                  data-testid="dm-thread-search-next"
                  onClick={() => handleNavigate('next')}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-line-subtle bg-surface text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              aria-label="关闭会话内搜索"
              data-testid="dm-thread-search-close"
              onClick={onClose}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {query.trim().length > 0 && (
            <div className="mt-2">
              {loading ? (
                <div className="flex items-center gap-1.5 py-1 text-[11px] text-ink-muted">
                  <Loader2 className="h-3 w-3 animate-spin text-accent" />
                  <span>搜索中...</span>
                </div>
              ) : error ? (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-danger-bg px-2.5 py-1.5 text-[11px] text-danger-fg">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => setReloadTick((n) => n + 1)}
                    className="font-semibold underline"
                  >
                    重试
                  </button>
                </div>
              ) : results.length === 0 ? (
                <p
                  data-testid="dm-thread-search-empty"
                  className="py-1 text-[11px] text-ink-muted"
                >
                  当前会话中未找到匹配的历史消息
                </p>
              ) : (
                <div
                  data-testid="dm-thread-search-results"
                  className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-line-subtle bg-surface p-1.5"
                >
                  {results.map((hit, idx) => {
                    const isSelected = idx === activeIndex;
                    const isMine = hit.senderId === currentUserId;
                    const snippet = buildSearchSnippet(hit.content, terms, 90);
                    return (
                      <button
                        key={hit.id}
                        type="button"
                        data-testid={`dm-thread-search-hit-${hit.id}`}
                        onClick={() => {
                          setActiveIndex(idx);
                          onJumpToMessage(activePeerId, hit.id, terms);
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition',
                          isSelected
                            ? 'bg-accent-soft text-ink-primary'
                            : 'hover:bg-surface-subtle text-ink-secondary',
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate">
                          <span className="mr-1 text-[11px] text-ink-muted">
                            {isMine ? '我:' : `${activePeerNickname}:`}
                          </span>
                          <HighlightedText text={snippet} terms={terms} />
                        </span>
                        <span className="shrink-0 text-[10px] text-ink-muted">
                          {formatRelativeTime(hit.createdAt)}
                        </span>
                      </button>
                    );
                  })}
                  {hasMore && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={loadingMore}
                      data-testid="dm-thread-search-load-more"
                      onClick={() => void handleLoadMore()}
                      className="h-7 w-full gap-1 text-[11px]"
                    >
                      {loadingMore && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      {loadingMore ? '加载中...' : '加载更多命中消息'}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      );
    },
  ),
);
