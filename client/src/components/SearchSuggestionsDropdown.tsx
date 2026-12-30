import { formatLanguageLabel } from '@shared/languages';
import {
  formatSearchCriteriaSummary,
  type SearchCriteria,
} from '@shared/saved-searches';
import {
  Bookmark,
  BookmarkCheck,
  Clock,
  Hash,
  Loader2,
  Pin,
  PinOff,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import type { SavedSearchItem } from '@/lib/api';
import type {
  UnifiedSearchTopicItem,
  UnifiedSearchUserItem,
} from '@/lib/searchApi';
import {
  filterSearchSuggestions,
  type RecentSearchItem,
} from '@/lib/searchHistoryStorage';
import { cn } from '@/lib/utils';

export interface SearchSuggestionsDropdownProps {
  open: boolean;
  listboxId?: string;
  searchInput: string;
  savedSearches: SavedSearchItem[];
  savedSearchesLoading?: boolean;
  savedSearchesError?: string | null;
  onRetrySavedSearches?: () => void;
  recentSearches: RecentSearchItem[];
  suggestedUsers?: UnifiedSearchUserItem[];
  suggestedTopics?: UnifiedSearchTopicItem[];
  entitySuggestionsLoading?: boolean;
  activeIndex: number;
  onActiveIndexChange?: (index: number) => void;
  onSelectSavedSearch: (item: SavedSearchItem) => void;
  onDeleteSavedSearch: (item: SavedSearchItem) => void;
  deletingSavedSearchId?: string | null;
  isSavedSearchPinnedToHome?: (id: string) => boolean;
  isSavedSearchPinPending?: (id: string) => boolean;
  onTogglePinSavedSearchToHome?: (item: SavedSearchItem) => void;
  onSelectRecentSearch: (item: RecentSearchItem) => void;
  onRemoveRecentSearch: (normalizedKey: string) => void;
  onClearRecentSearches: () => void;
  onSelectSuggestedUser?: (user: UnifiedSearchUserItem) => void;
  onSelectSuggestedTopic?: (tag: string) => void;
  canSaveCurrentSearch?: boolean;
  isCurrentSearchSaved?: boolean;
  saveCurrentSearchPending?: boolean;
  onToggleSaveCurrentSearch?: () => void;
  isAuthenticated?: boolean;
  className?: string;
  testId?: string;
}

const CONTENT_TYPE_BADGE_LABELS: Record<string, string> = {
  image: '含图',
  media: '含图',
  link: '含链接',
  poll: '含投票',
};

export function getSearchSuggestionOptionId(
  listboxId: string,
  flatIndex: number,
): string {
  return `${listboxId}-option-${flatIndex}`;
}

export function getSearchCriteriaBadges(item: SearchCriteria): string[] {
  const badges: string[] = [];
  if (item.has) {
    const seenHasLabels = new Set<string>();
    for (const rawToken of item.has.split(',')) {
      const token = rawToken.trim().toLowerCase();
      if (!token) continue;
      const label = CONTENT_TYPE_BADGE_LABELS[token] ?? `类型:${token}`;
      if (!seenHasLabels.has(label)) {
        seenHasLabels.add(label);
        badges.push(label);
      }
    }
  }
  if (item.author) {
    badges.push(
      item.author.toLowerCase() === 'me'
        ? '作者:我自己'
        : `作者:${item.author}`,
    );
  }
  if (item.exclude) {
    badges.push(`排除:${item.exclude}`);
  }
  if (item.mentions) {
    badges.push(
      item.mentions.toLowerCase() === 'me'
        ? '提及:我自己'
        : `提及:${item.mentions}`,
    );
  }
  if (item.domain) {
    badges.push(`域名:${item.domain}`);
  }
  if (item.since) {
    badges.push(`起始:${item.since}`);
  }
  if (item.until) {
    badges.push(`截止:${item.until}`);
  }
  if (item.lang) {
    const langLabel =
      item.lang.trim().toLowerCase() === 'all'
        ? '全部语言'
        : formatLanguageLabel(item.lang) || item.lang;
    badges.push(`语言:${langLabel}`);
  }
  return badges;
}

function renderCriteriaBadges(item: SearchCriteria) {
  const badges = getSearchCriteriaBadges(item);
  if (badges.length === 0) return null;

  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-1">
      {badges.map((badge) => (
        <span
          key={badge}
          className="inline-flex items-center rounded-full bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary"
        >
          {badge}
        </span>
      ))}
    </span>
  );
}

export function SearchSuggestionsDropdown({
  open,
  listboxId,
  searchInput,
  savedSearches,
  savedSearchesLoading = false,
  savedSearchesError = null,
  onRetrySavedSearches,
  recentSearches,
  suggestedUsers = [],
  suggestedTopics = [],
  entitySuggestionsLoading = false,
  activeIndex,
  onActiveIndexChange,
  onSelectSavedSearch,
  onDeleteSavedSearch,
  deletingSavedSearchId = null,
  isSavedSearchPinnedToHome,
  isSavedSearchPinPending,
  onTogglePinSavedSearchToHome,
  onSelectRecentSearch,
  onRemoveRecentSearch,
  onClearRecentSearches,
  onSelectSuggestedUser,
  onSelectSuggestedTopic,
  canSaveCurrentSearch = false,
  isCurrentSearchSaved = false,
  saveCurrentSearchPending = false,
  onToggleSaveCurrentSearch,
  isAuthenticated = false,
  className,
  testId = 'search-suggestions-dropdown',
}: SearchSuggestionsDropdownProps) {
  const generatedId = React.useId();
  const resolvedListboxId = listboxId ?? `${generatedId}-search-listbox`;
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const container = containerRef.current;
    if (!container) return;
    const preventInputBlur = (e: MouseEvent) => {
      e.preventDefault();
    };
    container.addEventListener('mousedown', preventInputBlur);
    return () => {
      container.removeEventListener('mousedown', preventInputBlur);
    };
  }, [open]);

  const { saved: filteredSaved, recent: filteredRecent } = React.useMemo(
    () => filterSearchSuggestions(savedSearches, recentSearches, searchInput),
    [savedSearches, recentSearches, searchInput],
  );

  const totalOptions =
    filteredSaved.length +
    filteredRecent.length +
    suggestedUsers.length +
    suggestedTopics.length;

  React.useEffect(() => {
    if (!open || activeIndex < 0 || activeIndex >= totalOptions) return;
    if (typeof document === 'undefined') return;
    const activeEl = document.getElementById(
      getSearchSuggestionOptionId(resolvedListboxId, activeIndex),
    );
    activeEl?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeIndex, totalOptions, resolvedListboxId]);

  if (!open) return null;

  const hasSavedItems = filteredSaved.length > 0;
  const hasSavedLoading = savedSearchesLoading && !hasSavedItems;
  const hasSavedError = Boolean(savedSearchesError) && !hasSavedItems;
  const hasSavedSection = hasSavedItems || hasSavedLoading || hasSavedError;
  const hasRecentSection = filteredRecent.length > 0;
  const hasUsersSection = suggestedUsers.length > 0;
  const hasTopicsSection = suggestedTopics.length > 0;
  const hasEntityLoading =
    entitySuggestionsLoading &&
    !hasUsersSection &&
    !hasTopicsSection &&
    searchInput.trim().length > 0;
  const hasAnyContent =
    hasSavedSection ||
    hasRecentSection ||
    hasUsersSection ||
    hasTopicsSection ||
    hasEntityLoading ||
    canSaveCurrentSearch;

  const usersBaseIndex = filteredSaved.length + filteredRecent.length;
  const topicsBaseIndex = usersBaseIndex + suggestedUsers.length;

  if (!hasAnyContent) {
    return (
      <div
        ref={containerRef}
        data-testid={testId}
        className={cn(
          'absolute left-0 right-0 top-full z-40 mt-1.5 rounded-2xl border border-line-subtle bg-surface p-3 text-xs text-ink-muted shadow-lg',
          className,
        )}
      >
        <div id={resolvedListboxId} role="listbox" aria-label="搜索建议与历史">
          {searchInput.trim()
            ? '没有匹配的已保存或最近搜索记录，按回车直接搜索'
            : isAuthenticated
              ? '暂无最近搜索或已保存搜索，可搜索动态、用户、话题、公开列表与关注包'
              : '暂无最近搜索记录，登录后可跨设备保存常用搜索条件'}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid={testId}
      className={cn(
        'absolute left-0 right-0 top-full z-40 mt-1.5 flex max-h-80 flex-col overflow-hidden rounded-2xl border border-line-subtle bg-surface shadow-lg',
        className,
      )}
    >
      {canSaveCurrentSearch && onToggleSaveCurrentSearch && (
        <div className="shrink-0 border-b border-line-subtle px-2.5 py-1.5">
          <button
            type="button"
            disabled={saveCurrentSearchPending}
            onClick={onToggleSaveCurrentSearch}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold transition-colors',
              isCurrentSearchSaved
                ? 'bg-accent/10 text-accent-text hover:bg-accent/15'
                : 'text-ink-primary hover:bg-surface-muted',
            )}
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              {saveCurrentSearchPending ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : isCurrentSearchSaved ? (
                <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Bookmark className="h-3.5 w-3.5 shrink-0" />
              )}
              {isCurrentSearchSaved
                ? '已保存当前搜索（点击取消）'
                : '保存当前搜索'}
            </span>
            {!isAuthenticated && (
              <span className="shrink-0 text-[10px] font-normal text-ink-muted">
                需登录
              </span>
            )}
          </button>
        </div>
      )}

      {hasSavedError && (
        <div
          className="shrink-0 border-b border-line-subtle px-2.5 py-2"
          data-testid={`${testId}-saved-section`}
        >
          <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary">
            <Bookmark className="h-3 w-3 text-accent-text" />
            已保存搜索
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-muted/70 px-2.5 py-2 text-xs text-ink-secondary">
            <span className="truncate">{savedSearchesError}</span>
            {onRetrySavedSearches && (
              <button
                type="button"
                onClick={onRetrySavedSearches}
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-accent-text hover:underline"
              >
                <RefreshCw className="h-3 w-3" />
                重试
              </button>
            )}
          </div>
        </div>
      )}

      <div
        id={resolvedListboxId}
        role="listbox"
        tabIndex={-1}
        aria-label="搜索建议与历史"
        className="min-h-0 flex-1 overflow-y-auto py-1.5"
      >
        {(hasSavedItems || hasSavedLoading) && (
          <div className="px-1.5 py-1" data-testid={`${testId}-saved-section`}>
            <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Bookmark className="h-3 w-3 text-accent-text" />
                已保存搜索
              </span>
              {filteredSaved.length > 0 && (
                <span className="text-[10px] font-normal text-ink-muted">
                  {filteredSaved.length}
                </span>
              )}
            </div>

            {hasSavedLoading ? (
              <div className="flex items-center gap-1.5 px-2.5 py-2 text-xs text-ink-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                正在加载已保存搜索...
              </div>
            ) : (
              <ul className="space-y-0.5" role="presentation">
                {filteredSaved.map((item, idx) => {
                  const isActive = activeIndex === idx;
                  const summary = formatSearchCriteriaSummary(item);
                  const isDeleting = deletingSavedSearchId === item.id;

                  return (
                    <li
                      key={item.id}
                      role="presentation"
                      className={cn(
                        'group flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs transition-colors',
                        isActive
                          ? 'bg-surface-muted'
                          : 'hover:bg-surface-muted/80',
                      )}
                    >
                      <button
                        id={getSearchSuggestionOptionId(resolvedListboxId, idx)}
                        type="button"
                        role="option"
                        tabIndex={-1}
                        aria-selected={isActive}
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => onActiveIndexChange?.(idx)}
                        onClick={() => onSelectSavedSearch(item)}
                        className="flex min-w-0 flex-1 flex-col text-left"
                      >
                        <span className="truncate font-medium text-ink-primary">
                          {item.label || item.query || summary}
                        </span>
                        {renderCriteriaBadges(item)}
                      </button>
                      {isAuthenticated && onTogglePinSavedSearchToHome && (
                        <button
                          type="button"
                          tabIndex={-1}
                          data-testid={`saved-search-pin-home-btn-${item.id}`}
                          disabled={isSavedSearchPinPending?.(item.id) ?? false}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePinSavedSearchToHome(item);
                          }}
                          aria-label={
                            isSavedSearchPinnedToHome?.(item.id)
                              ? `取消固定搜索 ${summary}`
                              : `固定搜索 ${summary} 到首页`
                          }
                          title={
                            isSavedSearchPinnedToHome?.(item.id)
                              ? '取消固定到首页'
                              : '固定到首页'
                          }
                          className={cn(
                            'shrink-0 rounded-full p-1 transition-colors disabled:opacity-50',
                            isSavedSearchPinnedToHome?.(item.id)
                              ? 'text-accent-text hover:bg-accent-soft'
                              : 'text-ink-muted hover:bg-surface hover:text-ink-primary',
                          )}
                        >
                          {isSavedSearchPinPending?.(item.id) ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : isSavedSearchPinnedToHome?.(item.id) ? (
                            <PinOff className="h-3 w-3" />
                          ) : (
                            <Pin className="h-3 w-3" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        tabIndex={-1}
                        disabled={isDeleting}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSavedSearch(item);
                        }}
                        aria-label={`取消保存搜索 ${summary}`}
                        title="取消保存"
                        className="shrink-0 rounded-full p-1 text-ink-muted hover:bg-surface hover:text-ink-primary disabled:opacity-50"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {(hasSavedItems || hasSavedLoading) && hasRecentSection && (
          <div className="my-1 border-t border-line-subtle" />
        )}

        {hasRecentSection && (
          <div className="px-1.5 py-1" data-testid={`${testId}-recent-section`}>
            <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3 w-3 text-ink-muted" />
                最近搜索
              </span>
              <span className="text-[10px] font-normal text-ink-muted">
                {filteredRecent.length}
              </span>
            </div>

            <ul className="space-y-0.5" role="presentation">
              {filteredRecent.map((item, idx) => {
                const flatIndex = filteredSaved.length + idx;
                const isActive = activeIndex === flatIndex;
                const summary = formatSearchCriteriaSummary(item);

                return (
                  <li
                    key={item.normalizedKey}
                    role="presentation"
                    className={cn(
                      'group flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs transition-colors',
                      isActive
                        ? 'bg-surface-muted'
                        : 'hover:bg-surface-muted/80',
                    )}
                  >
                    <button
                      id={getSearchSuggestionOptionId(
                        resolvedListboxId,
                        flatIndex,
                      )}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={isActive}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => onActiveIndexChange?.(flatIndex)}
                      onClick={() => onSelectRecentSearch(item)}
                      className="flex min-w-0 flex-1 flex-col text-left"
                    >
                      <span className="truncate font-medium text-ink-primary">
                        {item.query || summary}
                      </span>
                      {renderCriteriaBadges(item)}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveRecentSearch(item.normalizedKey);
                      }}
                      aria-label={`删除最近搜索 ${summary}`}
                      title="删除记录"
                      className="shrink-0 rounded-full p-1 text-ink-muted hover:bg-surface hover:text-ink-primary"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {(hasSavedItems || hasSavedLoading || hasRecentSection) &&
          (hasUsersSection || hasTopicsSection || hasEntityLoading) && (
            <div className="my-1 border-t border-line-subtle" />
          )}

        {hasEntityLoading && (
          <div
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs text-ink-muted"
            data-testid={`${testId}-entities-loading`}
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            正在查找匹配的用户与话题...
          </div>
        )}

        {hasUsersSection && (
          <div className="px-1.5 py-1" data-testid={`${testId}-users-section`}>
            <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3 w-3 text-accent-text" />
                匹配用户
              </span>
              <span className="text-[10px] font-normal text-ink-muted">
                直达主页
              </span>
            </div>
            <ul className="space-y-0.5" role="presentation">
              {suggestedUsers.map((user, idx) => {
                const flatIndex = usersBaseIndex + idx;
                const isActive = activeIndex === flatIndex;
                return (
                  <li
                    key={user.id}
                    role="presentation"
                    className={cn(
                      'rounded-xl px-2 py-1.5 text-xs transition-colors',
                      isActive
                        ? 'bg-surface-muted'
                        : 'hover:bg-surface-muted/80',
                    )}
                  >
                    <button
                      id={getSearchSuggestionOptionId(
                        resolvedListboxId,
                        flatIndex,
                      )}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={isActive}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => onActiveIndexChange?.(flatIndex)}
                      onClick={() => onSelectSuggestedUser?.(user)}
                      className="flex w-full min-w-0 items-center gap-2 text-left"
                    >
                      <AvatarBadge
                        nickname={user.nickname}
                        seed={user.avatarSeed}
                        avatarUrl={user.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="truncate font-semibold text-ink-primary">
                            {user.nickname}
                          </span>
                          {user.isOfficial && (
                            <OfficialBadge label={user.officialBadge} />
                          )}
                        </div>
                        {user.bio ? (
                          <p className="truncate text-[11px] text-ink-muted">
                            {user.bio}
                          </p>
                        ) : (
                          <p className="truncate text-[11px] text-ink-muted">
                            {user.followersCount} 粉丝
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {hasUsersSection && hasTopicsSection && (
          <div className="my-1 border-t border-line-subtle" />
        )}

        {hasTopicsSection && (
          <div className="px-1.5 py-1" data-testid={`${testId}-topics-section`}>
            <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Hash className="h-3 w-3 text-accent-text" />
                匹配话题
              </span>
              <span className="text-[10px] font-normal text-ink-muted">
                进入话题
              </span>
            </div>
            <ul className="space-y-0.5" role="presentation">
              {suggestedTopics.map((topic, idx) => {
                const flatIndex = topicsBaseIndex + idx;
                const isActive = activeIndex === flatIndex;
                return (
                  <li
                    key={topic.tag}
                    role="presentation"
                    className={cn(
                      'rounded-xl px-2 py-1.5 text-xs transition-colors',
                      isActive
                        ? 'bg-surface-muted'
                        : 'hover:bg-surface-muted/80',
                    )}
                  >
                    <button
                      id={getSearchSuggestionOptionId(
                        resolvedListboxId,
                        flatIndex,
                      )}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={isActive}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => onActiveIndexChange?.(flatIndex)}
                      onClick={() => onSelectSuggestedTopic?.(topic.tag)}
                      className="flex w-full min-w-0 items-center justify-between gap-2 text-left"
                    >
                      <span className="truncate font-semibold text-ink-primary">
                        #{topic.tag}
                      </span>
                      <span className="shrink-0 text-[11px] text-ink-muted">
                        {topic.postsCount} 条动态
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {hasRecentSection && (
        <div className="flex shrink-0 items-center justify-between border-t border-line-subtle bg-surface-subtle/50 px-3 py-1.5 text-[11px] text-ink-muted">
          <span>↑↓ 浏览 · Enter 选择 · Esc 关闭</span>
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onClearRecentSearches();
            }}
            aria-label="清空最近搜索"
            className="font-medium text-ink-muted hover:text-accent-text"
          >
            清空最近搜索
          </button>
        </div>
      )}
    </div>
  );
}
