import { Search, X } from 'lucide-react';
import * as React from 'react';
import {
  FeedFilterTrigger,
  type StructuredFilterValues,
} from '@/components/FeedFilterTrigger';
import { Input } from '@/components/ui/input';
import type { SavedSearchItem } from '@/lib/api';
import { isLatestActiveRequest } from '@/lib/requestSeqGuard';
import type {
  SavedSearchesSnapshot,
  SavedSearchesStore,
} from '@/lib/savedSearchesStore';
import {
  getSearchSuggestions,
  type UnifiedSearchTopicItem,
  type UnifiedSearchUserItem,
} from '@/lib/searchApi';
import type { SearchDraftStore } from '@/lib/searchDraftStore';
import {
  filterSearchSuggestions,
  type RecentSearchItem,
} from '@/lib/searchHistoryStorage';

const FeedFilterPanel = React.lazy(() =>
  import('@/components/FeedFilterPanel').then((m) => ({
    default: m.FeedFilterPanel,
  })),
);

const SearchSuggestionsDropdown = React.lazy(() =>
  import('@/components/SearchSuggestionsDropdown').then((m) => ({
    default: m.SearchSuggestionsDropdown,
  })),
);

export interface FeedSearchBoxProps {
  variant: 'desktop' | 'mobile' | 'modal';
  draftStore: SearchDraftStore;
  inputRef?: React.Ref<HTMLInputElement>;
  activeQuery: string;
  authorFilter: string;
  sinceFilter: string;
  untilFilter: string;
  langFilter: string;
  hasFilter?: string;
  excludeFilter?: string;
  mentionsFilter?: string;
  domainFilter?: string;
  isAuthenticated: boolean;
  savedSearchesStore?: SavedSearchesStore;
  savedSearches?: SavedSearchItem[];
  savedSearchesLoading?: boolean;
  savedSearchesError?: string | null;
  onOpenSuggestions?: () => void;
  onRetrySavedSearches?: () => void;
  recentSearches?: RecentSearchItem[];
  onSelectSavedSearch?: (item: SavedSearchItem) => void;
  onDeleteSavedSearch?: (item: SavedSearchItem) => void;
  deletingSavedSearchId?: string | null;
  isSavedSearchPinnedToHome?: (id: string) => boolean;
  isSavedSearchPinPending?: (id: string) => boolean;
  onTogglePinSavedSearchToHome?: (item: SavedSearchItem) => void;
  onSelectRecentSearch?: (item: RecentSearchItem) => void;
  onRemoveRecentSearch?: (normalizedKey: string) => void;
  onClearRecentSearches?: () => void;
  onSelectSuggestedUser?: (user: UnifiedSearchUserItem) => void;
  onSelectSuggestedTopic?: (tag: string) => void;
  canSaveCurrentSearch?: boolean;
  isCurrentSearchSaved?: boolean;
  saveCurrentSearchPending?: boolean;
  onToggleSaveCurrentSearch?: () => void;
  onSearchSubmit: (query: string) => void;
  onClearSearch: () => void;
  onClearActiveQueryOnEmpty: () => void;
  onApplyStructuredFilters: (values: StructuredFilterValues) => void;
  onInsertSyntax?: (snippet: string) => void;
  className?: string;
}

const NOOP_SAVED_SEARCHES_SNAPSHOT: SavedSearchesSnapshot = {
  items: [],
  loading: false,
  error: null,
};

const noopSubscribe = () => () => {};
const getNoopSavedSearchesSnapshot = () => NOOP_SAVED_SEARCHES_SNAPSHOT;

function FeedSearchBoxInner({
  variant,
  draftStore,
  inputRef,
  activeQuery,
  authorFilter,
  sinceFilter,
  untilFilter,
  langFilter,
  hasFilter = '',
  excludeFilter = '',
  mentionsFilter = '',
  domainFilter = '',
  isAuthenticated,
  savedSearchesStore,
  savedSearches = [],
  savedSearchesLoading = false,
  savedSearchesError = null,
  onOpenSuggestions,
  onRetrySavedSearches,
  recentSearches = [],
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
  onSearchSubmit,
  onClearSearch,
  onClearActiveQueryOnEmpty,
  onApplyStructuredFilters,
  onInsertSyntax,
  className,
}: FeedSearchBoxProps) {
  const searchInput = React.useSyncExternalStore(
    draftStore.subscribe,
    draftStore.getSnapshot,
    draftStore.getSnapshot,
  );
  const savedSearchesSnapshot = React.useSyncExternalStore(
    savedSearchesStore ? savedSearchesStore.subscribe : noopSubscribe,
    savedSearchesStore
      ? savedSearchesStore.getSnapshot
      : getNoopSavedSearchesSnapshot,
    savedSearchesStore
      ? savedSearchesStore.getSnapshot
      : getNoopSavedSearchesSnapshot,
  );
  const resolvedSavedSearches = savedSearchesStore
    ? savedSearchesSnapshot.items
    : savedSearches;
  const resolvedSavedSearchesLoading = savedSearchesStore
    ? savedSearchesSnapshot.loading
    : savedSearchesLoading;
  const resolvedSavedSearchesError = savedSearchesStore
    ? savedSearchesSnapshot.error
    : savedSearchesError;
  const isModal = variant === 'modal';
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = React.useState(isModal);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = React.useState(-1);
  const [suggestedUsers, setSuggestedUsers] = React.useState<
    UnifiedSearchUserItem[]
  >([]);
  const [suggestedTopics, setSuggestedTopics] = React.useState<
    UnifiedSearchTopicItem[]
  >([]);
  const [entitySuggestionsLoading, setEntitySuggestionsLoading] =
    React.useState(false);
  const searchContainerRef = React.useRef<HTMLDivElement | null>(null);
  const localInputRef = React.useRef<HTMLInputElement | null>(null);
  const suggestionReqSeqRef = React.useRef(0);
  const generatedId = React.useId();
  const listboxId = `${generatedId}-search-suggestions-listbox`;

  const setMergedInputRef = React.useCallback(
    (node: HTMLInputElement | null) => {
      localInputRef.current = node;
      if (typeof inputRef === 'function') {
        inputRef(node);
      } else if (inputRef && 'current' in inputRef) {
        (inputRef as React.MutableRefObject<HTMLInputElement | null>).current =
          node;
      }
    },
    [inputRef],
  );

  const handleInsertSyntax = React.useCallback(
    (snippet: string) => {
      if (onInsertSyntax) {
        onInsertSyntax(snippet);
        return;
      }
      const current = draftStore.getSnapshot();
      const trimmedEnd = current.trimEnd();
      const next = trimmedEnd ? `${trimmedEnd} ${snippet}` : snippet;
      draftStore.setDraft(next);
      localInputRef.current?.focus();
    },
    [draftStore, onInsertSyntax],
  );

  const activeHasCount = hasFilter
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean).length;
  const activeStructuredFilterCount =
    [
      authorFilter,
      sinceFilter,
      untilFilter,
      langFilter,
      excludeFilter,
      mentionsFilter,
      domainFilter,
    ].filter(Boolean).length + activeHasCount;

  const filteredSuggestions = React.useMemo(
    () =>
      filterSearchSuggestions(
        resolvedSavedSearches,
        recentSearches,
        searchInput,
      ),
    [resolvedSavedSearches, recentSearches, searchInput],
  );

  const savedCount = filteredSuggestions.saved.length;
  const recentCount = filteredSuggestions.recent.length;
  const usersCount = suggestedUsers.length;
  const topicsCount = suggestedTopics.length;
  const totalSuggestions = savedCount + recentCount + usersCount + topicsCount;

  const activeOptionId =
    suggestionsOpen &&
    activeSuggestionIndex >= 0 &&
    activeSuggestionIndex < totalSuggestions
      ? `${listboxId}-option-${activeSuggestionIndex}`
      : undefined;

  React.useEffect(() => {
    setActiveSuggestionIndex((prev) => {
      if (prev < 0) return prev;
      if (totalSuggestions <= 0) return -1;
      return prev >= totalSuggestions ? totalSuggestions - 1 : prev;
    });
  }, [totalSuggestions]);

  React.useEffect(() => {
    if (!suggestionsOpen || !activeOptionId) return;
    if (typeof document === 'undefined') return;
    const activeEl = document.getElementById(activeOptionId);
    activeEl?.scrollIntoView?.({ block: 'nearest' });
  }, [suggestionsOpen, activeOptionId]);

  React.useEffect(() => {
    if (!suggestionsOpen || !isAuthenticated) return;
    onOpenSuggestions?.();
  }, [suggestionsOpen, isAuthenticated, onOpenSuggestions]);

  React.useEffect(() => {
    const trimmed = searchInput.trim();
    if (!suggestionsOpen || !trimmed) {
      suggestionReqSeqRef.current += 1;
      setSuggestedUsers([]);
      setSuggestedTopics([]);
      setEntitySuggestionsLoading(false);
      return;
    }

    let isActive = true;
    const controller = new AbortController();
    const seq = ++suggestionReqSeqRef.current;
    setEntitySuggestionsLoading(true);

    const timerId = window.setTimeout(() => {
      void getSearchSuggestions(trimmed, 4, { signal: controller.signal })
        .then((res) => {
          if (
            !isLatestActiveRequest(suggestionReqSeqRef.current, seq, isActive)
          ) {
            return;
          }
          setSuggestedUsers(res.users ?? []);
          setSuggestedTopics(res.topics ?? []);
        })
        .catch(() => {
          if (
            !isLatestActiveRequest(suggestionReqSeqRef.current, seq, isActive)
          ) {
            return;
          }
          setSuggestedUsers([]);
          setSuggestedTopics([]);
        })
        .finally(() => {
          if (
            isLatestActiveRequest(suggestionReqSeqRef.current, seq, isActive)
          ) {
            setEntitySuggestionsLoading(false);
          }
        });
    }, 260);

    return () => {
      isActive = false;
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [suggestionsOpen, searchInput]);

  React.useEffect(() => {
    if (!suggestionsOpen || isModal) return;
    const container = searchContainerRef.current;
    const handleOutsidePointerDown = (event: MouseEvent) => {
      if (container && !container.contains(event.target as Node)) {
        setSuggestionsOpen(false);
        setActiveSuggestionIndex(-1);
      }
    };
    const handleFocusOut = (event: FocusEvent) => {
      const nextTarget = event.relatedTarget as Node | null;
      if (nextTarget && container?.contains(nextTarget)) {
        return;
      }
      setSuggestionsOpen(false);
      setActiveSuggestionIndex(-1);
    };
    document.addEventListener('mousedown', handleOutsidePointerDown);
    container?.addEventListener('focusout', handleFocusOut);
    return () => {
      document.removeEventListener('mousedown', handleOutsidePointerDown);
      container?.removeEventListener('focusout', handleFocusOut);
    };
  }, [suggestionsOpen, isModal]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
    onSearchSubmit(searchInput.trim());
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVal = e.target.value;
    draftStore.setDraft(nextVal);
    setSuggestionsOpen(true);
    setActiveSuggestionIndex(-1);
    if (!nextVal.trim() && activeQuery) {
      onClearActiveQueryOnEmpty();
    }
  };

  const handleClearClick = () => {
    draftStore.setDraft('');
    if (!isModal) {
      setSuggestionsOpen(false);
    }
    setActiveSuggestionIndex(-1);
    onClearSearch();
    if (isModal) {
      localInputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (suggestionsOpen && !isModal) {
        e.preventDefault();
        setSuggestionsOpen(false);
        setActiveSuggestionIndex(-1);
      }
      return;
    }

    const total = totalSuggestions;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!suggestionsOpen) {
        setSuggestionsOpen(true);
        setActiveSuggestionIndex(total > 0 ? 0 : -1);
      } else if (total > 0) {
        setActiveSuggestionIndex((prev) => (prev + 1) % total);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!suggestionsOpen) {
        setSuggestionsOpen(true);
        setActiveSuggestionIndex(total > 0 ? total - 1 : -1);
      } else if (total > 0) {
        setActiveSuggestionIndex((prev) => (prev <= 0 ? total - 1 : prev - 1));
      }
      return;
    }

    if (
      e.key === 'Enter' &&
      suggestionsOpen &&
      activeSuggestionIndex >= 0 &&
      activeSuggestionIndex < total
    ) {
      e.preventDefault();
      if (activeSuggestionIndex < savedCount) {
        const picked = filteredSuggestions.saved[activeSuggestionIndex];
        if (picked) {
          onSelectSavedSearch?.(picked);
        }
      } else if (activeSuggestionIndex < savedCount + recentCount) {
        const picked =
          filteredSuggestions.recent[activeSuggestionIndex - savedCount];
        if (picked) {
          onSelectRecentSearch?.(picked);
        }
      } else if (
        activeSuggestionIndex <
        savedCount + recentCount + usersCount
      ) {
        const picked =
          suggestedUsers[activeSuggestionIndex - savedCount - recentCount];
        if (picked) {
          onSelectSuggestedUser?.(picked);
        }
      } else {
        const picked =
          suggestedTopics[
            activeSuggestionIndex - savedCount - recentCount - usersCount
          ];
        if (picked) {
          onSelectSuggestedTopic?.(picked.tag);
        }
      }
      setSuggestionsOpen(false);
      setActiveSuggestionIndex(-1);
    }
  };

  const isDesktop = variant === 'desktop';
  const showInlineSuggestions = isModal && suggestionsOpen;
  const showOverlaySuggestions = !isModal && suggestionsOpen;

  const suggestionsDropdownElement = (
    <React.Suspense fallback={null}>
      <SearchSuggestionsDropdown
        open={suggestionsOpen}
        listboxId={listboxId}
        searchInput={searchInput}
        savedSearches={resolvedSavedSearches}
        savedSearchesLoading={resolvedSavedSearchesLoading}
        savedSearchesError={resolvedSavedSearchesError}
        onRetrySavedSearches={onRetrySavedSearches}
        recentSearches={recentSearches}
        suggestedUsers={suggestedUsers}
        suggestedTopics={suggestedTopics}
        entitySuggestionsLoading={entitySuggestionsLoading}
        activeIndex={activeSuggestionIndex}
        onActiveIndexChange={setActiveSuggestionIndex}
        onSelectSavedSearch={(item) => {
          onSelectSavedSearch?.(item);
          setSuggestionsOpen(false);
          setActiveSuggestionIndex(-1);
        }}
        onDeleteSavedSearch={(item) => onDeleteSavedSearch?.(item)}
        deletingSavedSearchId={deletingSavedSearchId}
        isSavedSearchPinnedToHome={isSavedSearchPinnedToHome}
        isSavedSearchPinPending={isSavedSearchPinPending}
        onTogglePinSavedSearchToHome={onTogglePinSavedSearchToHome}
        onSelectRecentSearch={(item) => {
          onSelectRecentSearch?.(item);
          setSuggestionsOpen(false);
          setActiveSuggestionIndex(-1);
        }}
        onRemoveRecentSearch={(key) => onRemoveRecentSearch?.(key)}
        onClearRecentSearches={() => onClearRecentSearches?.()}
        onSelectSuggestedUser={(user) => {
          onSelectSuggestedUser?.(user);
          setSuggestionsOpen(false);
          setActiveSuggestionIndex(-1);
        }}
        onSelectSuggestedTopic={(tag) => {
          onSelectSuggestedTopic?.(tag);
          setSuggestionsOpen(false);
          setActiveSuggestionIndex(-1);
        }}
        canSaveCurrentSearch={canSaveCurrentSearch}
        isCurrentSearchSaved={isCurrentSearchSaved}
        saveCurrentSearchPending={saveCurrentSearchPending}
        onToggleSaveCurrentSearch={onToggleSaveCurrentSearch}
        isAuthenticated={isAuthenticated}
        className={
          isModal ? 'static z-auto mt-0 max-h-[48dvh] shadow-none' : undefined
        }
        testId={
          isModal
            ? 'global-search-modal-suggestions'
            : isDesktop
              ? 'desktop-search-suggestions'
              : 'mobile-search-suggestions'
        }
      />
    </React.Suspense>
  );

  return (
    <div className={className ?? 'space-y-2.5'}>
      <div
        ref={searchContainerRef}
        className="relative flex items-center gap-2"
      >
        <form onSubmit={handleFormSubmit} className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <Input
            ref={setMergedInputRef}
            data-testid={isModal ? 'global-search-modal-input' : undefined}
            value={searchInput}
            onFocus={() => {
              setSuggestionsOpen(true);
              setActiveSuggestionIndex(-1);
            }}
            onClick={() => setSuggestionsOpen(true)}
            onKeyDown={handleKeyDown}
            onChange={handleInputChange}
            placeholder={
              isDesktop || isModal
                ? '搜索动态、用户、话题、公开列表或关注包...'
                : '搜索动态、用户、话题、列表或关注包...'
            }
            role="combobox"
            aria-label="全局搜索动态、用户、话题与列表"
            aria-autocomplete="list"
            aria-expanded={suggestionsOpen}
            aria-haspopup="listbox"
            aria-controls={suggestionsOpen ? listboxId : undefined}
            aria-activedescendant={activeOptionId}
            className={
              isModal
                ? 'h-11 rounded-full border-line-subtle bg-surface pl-10 pr-9 text-sm shadow-card focus:border-accent'
                : isDesktop
                  ? 'h-10 rounded-full border-line-subtle bg-surface pl-10 pr-8 text-xs shadow-card focus:border-accent'
                  : 'h-9 rounded-full border-line-subtle bg-surface pl-10 pr-8 text-xs shadow-card'
            }
          />
          {(searchInput || (!isModal && activeQuery)) && (
            <button
              type="button"
              onClick={handleClearClick}
              aria-label="清除搜索"
              className={
                isDesktop || isModal
                  ? 'absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary'
                  : 'absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary'
              }
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </form>
        <FeedFilterTrigger
          variant={variant}
          open={filterOpen}
          activeCount={activeStructuredFilterCount}
          onToggle={() => setFilterOpen((prev) => !prev)}
        />
        {showOverlaySuggestions && suggestionsDropdownElement}
      </div>

      {filterOpen && (
        <React.Suspense fallback={null}>
          <FeedFilterPanel
            variant={variant}
            open={filterOpen}
            isAuthenticated={isAuthenticated}
            authorFilter={authorFilter}
            sinceFilter={sinceFilter}
            untilFilter={untilFilter}
            langFilter={langFilter}
            hasFilter={hasFilter}
            excludeFilter={excludeFilter}
            mentionsFilter={mentionsFilter}
            domainFilter={domainFilter}
            onApply={onApplyStructuredFilters}
            onInsertSyntax={handleInsertSyntax}
            onClose={() => setFilterOpen(false)}
          />
        </React.Suspense>
      )}

      {showInlineSuggestions && suggestionsDropdownElement}
    </div>
  );
}

export const FeedSearchBox = React.memo(FeedSearchBoxInner);
