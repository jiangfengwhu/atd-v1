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

function renderCriteriaBadges(item: SearchCriteria) {
  const badges: string[] = [];
  if (item.author) {
    badges.push(
      item.author.toLowerCase() === 'me'
        ? '作者:我自己'
        : `作者:${item.author}`,
    );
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
  const { saved: filteredSaved, recent: filteredRecent } = React.useMemo(
    () => filterSearchSuggestions(savedSearches, recentSearches, searchInput),
    [savedSearches, recentSearches, searchInput],
  );

  if (!open) return null;

  const hasSavedSection =
    filteredSaved.length > 0 ||
    savedSearchesLoading ||
    Boolean(savedSearchesError);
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
        data-testid={testId}
        role="listbox"
        aria-label="搜索建议与历史"
        onMouseDown={(e) => e.preventDefault()}
        className={cn(
          'absolute left-0 right-0 top-full z-40 mt-1.5 rounded-2xl border border-line-subtle bg-surface p-3 text-xs text-ink-muted shadow-lg',
          className,
        )}
      >
        {searchInput.trim()
          ? '没有匹配的已保存或最近搜索记录，按回车直接搜索'
          : isAuthenticated
            ? '暂无最近搜索或已保存搜索，支持 #话题、from:作者、lang:en 等语法'
            : '暂无最近搜索记录，登录后可跨设备保存常用搜索条件'}
      </div>
    );
  }

  return (
    <div
      data-testid={testId}
      role="listbox"
      aria-label="搜索建议与历史"
      onMouseDown={(e) => e.preventDefault()}
      className={cn(
        'absolute left-0 right-0 top-full z-40 mt-1.5 max-h-80 overflow-y-auto rounded-2xl border border-line-subtle bg-surface py-1.5 shadow-lg',
        className,
      )}
    >
      {canSaveCurrentSearch && onToggleSaveCurrentSearch && (
        <div className="border-b border-line-subtle px-2.5 pb-1.5 mb-1">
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

      {hasSavedSection && (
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

          {savedSearchesLoading && filteredSaved.length === 0 ? (
            <div className="flex items-center gap-1.5 px-2.5 py-2 text-xs text-ink-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              正在加载已保存搜索...
            </div>
          ) : savedSearchesError ? (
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
          ) : (
            <ul className="space-y-0.5">
              {filteredSaved.map((item, idx) => {
                const isActive = activeIndex === idx;
                const summary = formatSearchCriteriaSummary(item);
                const isDeleting = deletingSavedSearchId === item.id;

                return (
                  <li
                    key={item.id}
                    className={cn(
                      'group flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs transition-colors',
                      isActive
                        ? 'bg-surface-muted'
                        : 'hover:bg-surface-muted/80',
                    )}
                    onMouseEnter={() => onActiveIndexChange?.(idx)}
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => onSelectSavedSearch(item)}
                      className="flex min-w-0 flex-1 flex-col text-left"
                    >
                      <span className="truncate font-medium text-ink-primary">
                        {item.label || item.query || summary}
                      </span>
                      {renderCriteriaBadges(item)}
                    </button>
                    <button
                      type="button"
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

      {hasSavedSection && hasRecentSection && (
        <div className="my-1 border-t border-line-subtle" />
      )}

      {hasRecentSection && (
        <div className="px-1.5 py-1" data-testid={`${testId}-recent-section`}>
          <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3 w-3 text-ink-muted" />
              最近搜索
            </span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onClearRecentSearches();
              }}
              aria-label="清空最近搜索"
              className="text-[11px] font-medium text-ink-muted hover:text-accent-text"
            >
              清空
            </button>
          </div>

          <ul className="space-y-0.5">
            {filteredRecent.map((item, idx) => {
              const flatIndex = filteredSaved.length + idx;
              const isActive = activeIndex === flatIndex;
              const summary = formatSearchCriteriaSummary(item);

              return (
                <li
                  key={item.normalizedKey}
                  className={cn(
                    'group flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs transition-colors',
                    isActive ? 'bg-surface-muted' : 'hover:bg-surface-muted/80',
                  )}
                  onMouseEnter={() => onActiveIndexChange?.(flatIndex)}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={isActive}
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

      {(hasSavedSection || hasRecentSection) &&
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
          <ul className="space-y-0.5">
            {suggestedUsers.map((user, idx) => {
              const flatIndex = usersBaseIndex + idx;
              const isActive = activeIndex === flatIndex;
              return (
                <li
                  key={user.id}
                  className={cn(
                    'rounded-xl px-2 py-1.5 text-xs transition-colors',
                    isActive ? 'bg-surface-muted' : 'hover:bg-surface-muted/80',
                  )}
                  onMouseEnter={() => onActiveIndexChange?.(flatIndex)}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={isActive}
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
          <ul className="space-y-0.5">
            {suggestedTopics.map((topic, idx) => {
              const flatIndex = topicsBaseIndex + idx;
              const isActive = activeIndex === flatIndex;
              return (
                <li
                  key={topic.tag}
                  className={cn(
                    'rounded-xl px-2 py-1.5 text-xs transition-colors',
                    isActive ? 'bg-surface-muted' : 'hover:bg-surface-muted/80',
                  )}
                  onMouseEnter={() => onActiveIndexChange?.(flatIndex)}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={isActive}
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
  );
}
