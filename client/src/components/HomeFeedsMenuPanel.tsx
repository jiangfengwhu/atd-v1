import {
  getHomePinnedTabTargetKey,
  type HomePinnedTabType,
  MAX_HOME_PINNED_TABS,
} from '@shared/home-pinned-tabs';
import { formatSearchCriteriaSummary } from '@shared/saved-searches';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  Check,
  Hash,
  List,
  Loader2,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import * as React from 'react';
import type {
  FollowedTopicItem,
  HomePinnedTabItem,
  SavedSearchItem,
  UserListItem,
} from '@/lib/apiTypes';
import { isLocalFallbackHomePinnedTabId } from '@/lib/homePinnedTabs';
import { cn } from '@/lib/utils';

export interface HomeFeedsMenuPanelProps {
  panelRef: React.Ref<HTMLDivElement>;
  onKeyDown: React.KeyboardEventHandler<HTMLDivElement>;
  homePinnedTabs: HomePinnedTabItem[];
  homePinnedTabsLoading: boolean;
  homePinnedTabsError: string | null;
  homePinnedTabsFallback: boolean;
  reorderingHomeTabs: boolean;
  activeHomePinnedTabId: string | null;
  activeListId: string;
  activeTag: string;
  activeSavedSearchId: string | null;
  hasActiveCustomFeed: boolean;
  userLists: UserListItem[];
  subscribedLists: UserListItem[];
  userListsLoading: boolean;
  followedTopics: FollowedTopicItem[];
  savedSearches: SavedSearchItem[];
  pinningListId: string | null;
  pinningHomeTabKey: string | null;
  onRetryLoadHomePinnedTabs: () => void;
  onClearActiveCustomFeed: () => void;
  onSelectHomePinnedTab: (tab: HomePinnedTabItem) => void;
  onMoveHomePinnedTab: (tabId: string, delta: -1 | 1) => void;
  onUnpinHomePinnedTab: (tab: HomePinnedTabItem) => void;
  onSelectUserList: (listId: string) => void;
  onTogglePinList: (item: UserListItem) => void;
  onSelectTopic: (tag: string) => void;
  onTogglePinTopic: (tag: string) => void;
  onSelectSavedSearch: (item: SavedSearchItem) => void;
  onTogglePinSavedSearch: (item: SavedSearchItem) => void;
  onOpenListsManager: () => void;
}

const TAB_TYPE_LABELS: Record<HomePinnedTabType, string> = {
  list: '列表',
  topic: '话题',
  saved_search: '搜索',
};

function renderTabTypeIcon(targetType: HomePinnedTabType) {
  if (targetType === 'topic') {
    return <Hash className="h-3.5 w-3.5 shrink-0 text-accent-text" />;
  }
  if (targetType === 'saved_search') {
    return <Search className="h-3.5 w-3.5 shrink-0 text-accent-text" />;
  }
  return <List className="h-3.5 w-3.5 shrink-0 text-accent-text" />;
}

export function HomeFeedsMenuPanel({
  panelRef,
  onKeyDown,
  homePinnedTabs,
  homePinnedTabsLoading,
  homePinnedTabsError,
  homePinnedTabsFallback,
  reorderingHomeTabs,
  activeHomePinnedTabId,
  activeListId,
  activeTag,
  activeSavedSearchId,
  hasActiveCustomFeed,
  userLists,
  subscribedLists,
  userListsLoading,
  followedTopics,
  savedSearches,
  pinningListId,
  pinningHomeTabKey,
  onRetryLoadHomePinnedTabs,
  onClearActiveCustomFeed,
  onSelectHomePinnedTab,
  onMoveHomePinnedTab,
  onUnpinHomePinnedTab,
  onSelectUserList,
  onTogglePinList,
  onSelectTopic,
  onTogglePinTopic,
  onSelectSavedSearch,
  onTogglePinSavedSearch,
  onOpenListsManager,
}: HomeFeedsMenuPanelProps) {
  const pinnedTargetKeys = React.useMemo(() => {
    const set = new Set<string>();
    for (const tab of homePinnedTabs) {
      set.add(getHomePinnedTabTargetKey(tab.targetType, tab.targetId));
    }
    return set;
  }, [homePinnedTabs]);

  return (
    <div
      ref={panelRef}
      role="menu"
      aria-label="自定义信息流与置顶标签管理"
      data-testid="feed-list-switcher-menu"
      onKeyDown={onKeyDown}
      className="absolute right-0 top-[calc(100%+6px)] z-30 w-80 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-line-strong bg-surface-elevated p-2 shadow-xl"
    >
      <div className="flex items-center justify-between px-2 py-1.5 text-[11px] font-semibold text-ink-muted">
        <span className="inline-flex items-center gap-1.5 text-ink-primary">
          <Pin className="h-3.5 w-3.5 text-accent-text" />
          自定义信息流
        </span>
        <span
          data-testid="home-pinned-tabs-quota"
          className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold tabular-nums text-ink-secondary"
        >
          已固定 {homePinnedTabs.length}/{MAX_HOME_PINNED_TABS}
        </span>
      </div>

      {hasActiveCustomFeed && (
        <button
          type="button"
          role="menuitem"
          data-testid="feed-list-clear-btn"
          onClick={onClearActiveCustomFeed}
          className="mb-1.5 flex w-full items-center justify-between rounded-xl bg-accent-soft/30 px-2.5 py-2 text-xs font-semibold text-accent-text transition hover:bg-accent-soft/60"
        >
          <span>返回全部动态</span>
          <X className="h-3.5 w-3.5" />
        </button>
      )}

      <div className="max-h-[min(68dvh,420px)] space-y-2 overflow-y-auto pr-0.5">
        {/* Section 1: Unified Pinned Tabs with Cross-Type Reordering */}
        <div data-testid="home-pinned-tabs-section">
          <div className="flex items-center justify-between px-2 pb-1 text-[11px] font-semibold text-ink-muted">
            <span>首页顶栏顺序（跨类型混排）</span>
            {reorderingHomeTabs && (
              <Loader2 className="h-3 w-3 animate-spin text-accent-text" />
            )}
          </div>

          {homePinnedTabsError && (
            <div
              role="alert"
              data-testid="home-pinned-tabs-error-banner"
              className="mb-1.5 flex items-start justify-between gap-2 rounded-xl border border-warning-border bg-warning-bg px-2.5 py-2 text-[11px] text-warning-fg"
            >
              <div className="flex min-w-0 items-start gap-1.5">
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0 leading-relaxed">
                  <p className="font-semibold">置顶标签同步失败</p>
                  <p className="text-[10px] opacity-90">
                    {homePinnedTabsFallback
                      ? '当前仅展示本地只读列表，暂不支持排序或取消固定。'
                      : homePinnedTabsError}
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="home-pinned-tabs-retry-btn"
                disabled={homePinnedTabsLoading}
                onClick={(e) => {
                  e.stopPropagation();
                  onRetryLoadHomePinnedTabs();
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-warning-border bg-surface/80 px-2 py-1 text-[11px] font-semibold text-warning-fg transition hover:bg-surface disabled:opacity-50"
              >
                <RefreshCw
                  className={cn(
                    'h-3 w-3',
                    homePinnedTabsLoading && 'animate-spin',
                  )}
                  aria-hidden="true"
                />
                <span>重试</span>
              </button>
            </div>
          )}

          {homePinnedTabsLoading && homePinnedTabs.length === 0 ? (
            <div className="px-2.5 py-3 text-center text-xs text-ink-muted">
              正在加载置顶标签...
            </div>
          ) : homePinnedTabs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line-subtle px-3 py-2.5 text-center text-[11px] leading-relaxed text-ink-muted">
              暂无固定标签，可在下方将列表、关注话题或已保存搜索固定到首页顶栏
            </div>
          ) : (
            <div className="space-y-0.5">
              {homePinnedTabs.map((tab, idx) => {
                const isSelected = activeHomePinnedTabId === tab.id;
                const tabKey = getHomePinnedTabTargetKey(
                  tab.targetType,
                  tab.targetId,
                );
                const isFallbackTab =
                  homePinnedTabsFallback ||
                  isLocalFallbackHomePinnedTabId(tab.id);
                const fallbackReadonlyReason =
                  '置顶标签尚未同步，当前为只读降级态，请先点击重试恢复同步';
                const isBusy =
                  reorderingHomeTabs || pinningHomeTabKey === tabKey;
                return (
                  <div
                    key={tab.id}
                    data-testid={`home-pinned-manage-item-${tab.id}`}
                    className={cn(
                      'flex items-center gap-1 rounded-xl px-1.5 py-1 transition',
                      isSelected
                        ? 'bg-accent-soft/60 text-ink-primary'
                        : 'text-ink-primary hover:bg-surface-subtle',
                    )}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => onSelectHomePinnedTab(tab)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 px-1 py-1 text-left text-xs"
                    >
                      {renderTabTypeIcon(tab.targetType)}
                      <span className="truncate font-semibold">
                        {tab.targetType === 'topic'
                          ? tab.label.replace(/^#+/, '')
                          : tab.label}
                      </span>
                      <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                        {TAB_TYPE_LABELS[tab.targetType]}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        data-testid={`home-pinned-move-up-${tab.id}`}
                        aria-label={`上移 ${tab.label}`}
                        title={isFallbackTab ? fallbackReadonlyReason : '上移'}
                        disabled={idx === 0 || isBusy || isFallbackTab}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isFallbackTab) return;
                          onMoveHomePinnedTab(tab.id, -1);
                        }}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        data-testid={`home-pinned-move-down-${tab.id}`}
                        aria-label={`下移 ${tab.label}`}
                        title={isFallbackTab ? fallbackReadonlyReason : '下移'}
                        disabled={
                          idx === homePinnedTabs.length - 1 ||
                          isBusy ||
                          isFallbackTab
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isFallbackTab) return;
                          onMoveHomePinnedTab(tab.id, 1);
                        }}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        data-testid={`home-pinned-unpin-${tab.id}`}
                        aria-label={`取消固定 ${tab.label}`}
                        title={
                          isFallbackTab ? fallbackReadonlyReason : '取消固定'
                        }
                        disabled={isBusy || isFallbackTab}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isFallbackTab) return;
                          onUnpinHomePinnedTab(tab);
                        }}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-accent-text transition hover:bg-accent-soft disabled:opacity-40"
                      >
                        <PinOff className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Section 2: Owned & Subscribed Lists */}
        <div className="border-t border-line-subtle pt-2">
          <div className="flex items-center justify-between px-2 pb-1 text-[11px] font-semibold text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <List className="h-3 w-3" />
              我的列表
            </span>
            <span>{userLists.length}/20</span>
          </div>

          {userListsLoading && userLists.length === 0 ? (
            <div className="px-3 py-2 text-center text-xs text-ink-muted">
              加载中...
            </div>
          ) : userLists.length === 0 && subscribedLists.length === 0 ? (
            <div className="px-3 py-2 text-center text-[11px] text-ink-muted">
              还没有创建或订阅任何列表
            </div>
          ) : (
            <div className="space-y-0.5">
              {userLists.map((item) => {
                const isSelected = item.id === activeListId;
                const isPinned =
                  item.isPinned ||
                  pinnedTargetKeys.has(
                    getHomePinnedTabTargetKey('list', item.id),
                  );
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex items-center gap-1 rounded-xl transition',
                      isSelected
                        ? 'bg-accent-soft/60 text-ink-primary'
                        : 'text-ink-primary hover:bg-surface-subtle',
                    )}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      data-testid={`feed-list-option-${item.id}`}
                      onClick={() => onSelectUserList(item.id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          {isPinned && (
                            <Pin className="h-3 w-3 shrink-0 text-accent-text" />
                          )}
                          <span className="truncate font-semibold">
                            {item.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-ink-muted">
                          {item.membersCount} 位成员
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                      )}
                    </button>
                    <button
                      type="button"
                      data-testid={`feed-list-pin-toggle-${item.id}`}
                      aria-label={
                        isPinned
                          ? `取消固定 ${item.name}`
                          : `固定 ${item.name} 到首页`
                      }
                      title={isPinned ? '取消固定' : '固定到首页'}
                      disabled={pinningListId === item.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePinList(item);
                      }}
                      className={cn(
                        'mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition',
                        isPinned
                          ? 'text-accent-text hover:bg-accent-soft'
                          : 'text-ink-muted hover:bg-surface-muted hover:text-ink-primary',
                      )}
                    >
                      {isPinned ? (
                        <PinOff className="h-3.5 w-3.5" />
                      ) : (
                        <Pin className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                );
              })}

              {subscribedLists.length > 0 && (
                <>
                  <div className="mt-1.5 flex items-center justify-between border-t border-line-subtle px-2 pb-1 pt-2 text-[11px] font-semibold text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <BookmarkCheck className="h-3 w-3" />
                      已订阅列表
                    </span>
                    <span>{subscribedLists.length}</span>
                  </div>
                  {subscribedLists.map((item) => {
                    const isSelected = item.id === activeListId;
                    const isItemPinned =
                      Boolean(item.subscription?.isPinned ?? item.isPinned) ||
                      pinnedTargetKeys.has(
                        getHomePinnedTabTargetKey('list', item.id),
                      );
                    return (
                      <div
                        key={`sub-${item.id}`}
                        className={cn(
                          'flex items-center gap-1 rounded-xl transition',
                          isSelected
                            ? 'bg-accent-soft/60 text-ink-primary'
                            : 'text-ink-primary hover:bg-surface-subtle',
                        )}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          data-testid={`feed-subscribed-list-option-${item.id}`}
                          onClick={() => onSelectUserList(item.id)}
                          className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              {isItemPinned && (
                                <Pin className="h-3 w-3 shrink-0 text-accent-text" />
                              )}
                              <span className="truncate font-semibold">
                                {item.name}
                              </span>
                            </div>
                            <div className="truncate text-[11px] text-ink-muted">
                              {item.owner?.nickname
                                ? `@${item.owner.nickname} · `
                                : ''}
                              {item.membersCount} 位成员
                            </div>
                          </div>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                          )}
                        </button>
                        <button
                          type="button"
                          data-testid={`feed-list-pin-toggle-${item.id}`}
                          aria-label={
                            isItemPinned
                              ? `取消固定 ${item.name}`
                              : `固定 ${item.name} 到首页`
                          }
                          title={isItemPinned ? '取消固定' : '固定到首页'}
                          disabled={pinningListId === item.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePinList(item);
                          }}
                          className={cn(
                            'mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition',
                            isItemPinned
                              ? 'text-accent-text hover:bg-accent-soft'
                              : 'text-ink-muted hover:bg-surface-muted hover:text-ink-primary',
                          )}
                        >
                          {isItemPinned ? (
                            <PinOff className="h-3.5 w-3.5" />
                          ) : (
                            <Pin className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          )}
        </div>

        {/* Section 3: Followed Topics */}
        {followedTopics.length > 0 && (
          <div className="border-t border-line-subtle pt-2">
            <div className="flex items-center justify-between px-2 pb-1 text-[11px] font-semibold text-ink-muted">
              <span className="inline-flex items-center gap-1">
                <Hash className="h-3 w-3" />
                已关注话题
              </span>
              <span>{followedTopics.length}</span>
            </div>
            <div className="space-y-0.5">
              {followedTopics.map((topic) => {
                const topicKey = getHomePinnedTabTargetKey('topic', topic.tag);
                const isPinned = pinnedTargetKeys.has(topicKey);
                const isSelected =
                  !activeListId &&
                  activeTag.toLowerCase() === topic.tag.toLowerCase();
                return (
                  <div
                    key={topic.tag}
                    className={cn(
                      'flex items-center gap-1 rounded-xl transition',
                      isSelected
                        ? 'bg-accent-soft/60 text-ink-primary'
                        : 'text-ink-primary hover:bg-surface-subtle',
                    )}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      data-testid={`feed-topic-option-${topic.tag}`}
                      onClick={() => onSelectTopic(topic.tag)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs"
                    >
                      <span className="truncate font-semibold">
                        #{topic.tag}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                      )}
                    </button>
                    <button
                      type="button"
                      data-testid={`feed-topic-pin-toggle-${topic.tag}`}
                      aria-label={
                        isPinned
                          ? `取消固定话题 #${topic.tag}`
                          : `固定话题 #${topic.tag} 到首页`
                      }
                      title={isPinned ? '取消固定' : '固定到首页'}
                      disabled={pinningHomeTabKey === topicKey}
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePinTopic(topic.tag);
                      }}
                      className={cn(
                        'mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition',
                        isPinned
                          ? 'text-accent-text hover:bg-accent-soft'
                          : 'text-ink-muted hover:bg-surface-muted hover:text-ink-primary',
                      )}
                    >
                      {isPinned ? (
                        <PinOff className="h-3.5 w-3.5" />
                      ) : (
                        <Pin className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Section 4: Saved Searches */}
        {savedSearches.length > 0 && (
          <div className="border-t border-line-subtle pt-2">
            <div className="flex items-center justify-between px-2 pb-1 text-[11px] font-semibold text-ink-muted">
              <span className="inline-flex items-center gap-1">
                <Bookmark className="h-3 w-3" />
                已保存搜索
              </span>
              <span>{savedSearches.length}</span>
            </div>
            <div className="space-y-0.5">
              {savedSearches.map((item) => {
                const searchKey = getHomePinnedTabTargetKey(
                  'saved_search',
                  item.id,
                );
                const isPinned = pinnedTargetKeys.has(searchKey);
                const isSelected = Boolean(
                  activeSavedSearchId && activeSavedSearchId === item.id,
                );
                const displayLabel =
                  item.label || item.query || formatSearchCriteriaSummary(item);
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex items-center gap-1 rounded-xl transition',
                      isSelected
                        ? 'bg-accent-soft text-accent-text'
                        : 'text-ink-primary hover:bg-surface-subtle',
                    )}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      data-testid={`feed-saved-search-option-${item.id}`}
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={() => onSelectSavedSearch(item)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Search
                          className={cn(
                            'h-3 w-3 shrink-0',
                            isSelected ? 'text-accent-text' : 'text-ink-muted',
                          )}
                        />
                        <span className="truncate font-semibold">
                          {displayLabel}
                        </span>
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                      )}
                    </button>
                    <button
                      type="button"
                      data-testid={`feed-saved-search-pin-toggle-${item.id}`}
                      aria-label={
                        isPinned
                          ? `取消固定搜索 ${displayLabel}`
                          : `固定搜索 ${displayLabel} 到首页`
                      }
                      title={isPinned ? '取消固定' : '固定到首页'}
                      disabled={pinningHomeTabKey === searchKey}
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePinSavedSearch(item);
                      }}
                      className={cn(
                        'mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition',
                        isPinned
                          ? 'text-accent-text hover:bg-accent-soft'
                          : 'text-ink-muted hover:bg-surface-muted hover:text-ink-primary',
                      )}
                    >
                      {isPinned ? (
                        <PinOff className="h-3.5 w-3.5" />
                      ) : (
                        <Pin className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="mt-1.5 border-t border-line-subtle pt-1.5">
        <button
          type="button"
          role="menuitem"
          data-testid="feed-list-manage-btn"
          onClick={onOpenListsManager}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-ink-secondary transition hover:bg-surface-subtle hover:text-ink-primary"
        >
          <Settings className="h-3.5 w-3.5" />
          <span>管理 / 新建列表</span>
        </button>
      </div>
    </div>
  );
}
