import { Loader2, Search, X } from 'lucide-react';
import * as React from 'react';
import { AvatarBadge } from '@/components/AvatarBadge';
import { OfficialBadge } from '@/components/OfficialBadge';
import { Input } from '@/components/ui/input';
import type { MentionCandidateItem } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface UserCandidateSearchPickerProps {
  query: string;
  onQueryChange: (query: string) => void;
  results: MentionCandidateItem[];
  searching: boolean;
  error?: string | null;
  placeholder: string;
  loadingText?: string;
  emptyText?: string;
  showBio?: boolean;
  showClearButton?: boolean;
  clearAriaLabel?: string;
  onClear?: () => void;
  excludeIds?: ReadonlySet<string>;
  inputAriaLabel?: string;
  inputTestId?: string;
  resultsTestId?: string;
  getRowTestId?: (candidate: MentionCandidateItem) => string;
  renderAction: (candidate: MentionCandidateItem) => React.ReactNode;
  onSelectCandidate?: (candidate: MentionCandidateItem) => void;
  className?: string;
  inputClassName?: string;
  searchIconClassName?: string;
  resultsContainerClassName?: string;
  listClassName?: string;
  rowClassName?: string;
  nicknameClassName?: string;
  bioClassName?: string;
  stateTextClassName?: string;
  showLoadingSpinner?: boolean;
}

export function UserCandidateSearchPicker({
  query,
  onQueryChange,
  results,
  searching,
  error = null,
  placeholder,
  loadingText = '正在搜索...',
  emptyText = '未找到匹配用户',
  showBio = false,
  showClearButton = false,
  clearAriaLabel = '清除搜索',
  onClear,
  excludeIds,
  inputAriaLabel,
  inputTestId,
  resultsTestId,
  getRowTestId,
  renderAction,
  onSelectCandidate,
  className,
  inputClassName,
  searchIconClassName,
  resultsContainerClassName,
  listClassName,
  rowClassName,
  nicknameClassName,
  bioClassName,
  stateTextClassName,
  showLoadingSpinner = false,
}: UserCandidateSearchPickerProps) {
  const baseId = React.useId();
  const listboxId = `${baseId}-listbox`;
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [dismissed, setDismissed] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const optionRefs = React.useRef<Array<HTMLDivElement | null>>([]);

  const visibleCandidates = React.useMemo(
    () =>
      excludeIds
        ? results.filter((candidate) => !excludeIds.has(candidate.id))
        : results,
    [results, excludeIds],
  );

  const trimmedQuery = query.trim();
  const hasQuery = Boolean(trimmedQuery);
  const isPanelOpen = hasQuery && !dismissed;
  const isListboxOpen =
    isPanelOpen && !searching && !error && visibleCandidates.length > 0;
  const getOptionId = (index: number) => `${baseId}-option-${index}`;
  const activeOptionId =
    isListboxOpen && activeIndex >= 0 && activeIndex < visibleCandidates.length
      ? getOptionId(activeIndex)
      : undefined;

  React.useEffect(() => {
    if (!hasQuery) {
      setDismissed(false);
      setActiveIndex(-1);
      return;
    }
    setActiveIndex((prev) => (prev >= visibleCandidates.length ? -1 : prev));
  }, [hasQuery, visibleCandidates.length]);

  React.useEffect(() => {
    if (!isPanelOpen) {
      return;
    }
    const handleWindowEscape = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      if (event.key !== 'Escape') {
        return;
      }
      if (inputRef.current && event.target === inputRef.current) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        setDismissed(true);
        setActiveIndex(-1);
      }
    };
    window.addEventListener('keydown', handleWindowEscape, true);
    return () => {
      window.removeEventListener('keydown', handleWindowEscape, true);
    };
  }, [isPanelOpen]);

  React.useEffect(() => {
    if (!isListboxOpen || activeIndex < 0) {
      return;
    }
    optionRefs.current[activeIndex]?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, isListboxOpen]);

  const handleClear = () => {
    setDismissed(false);
    setActiveIndex(-1);
    if (onClear) {
      onClear();
    } else {
      onQueryChange('');
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDismissed(false);
    setActiveIndex(-1);
    onQueryChange(e.target.value);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      return;
    }

    if (e.key === 'Escape') {
      if (isPanelOpen) {
        e.preventDefault();
        e.stopPropagation();
        e.nativeEvent.stopPropagation();
        setDismissed(true);
        setActiveIndex(-1);
      }
      return;
    }

    if (!hasQuery || searching || error || visibleCandidates.length === 0) {
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (dismissed) {
        setDismissed(false);
        setActiveIndex(0);
      } else {
        setActiveIndex((prev) =>
          prev < 0 || prev >= visibleCandidates.length - 1 ? 0 : prev + 1,
        );
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (dismissed) {
        setDismissed(false);
        setActiveIndex(visibleCandidates.length - 1);
      } else {
        setActiveIndex((prev) =>
          prev <= 0 ? visibleCandidates.length - 1 : prev - 1,
        );
      }
      return;
    }

    if (dismissed) {
      return;
    }

    if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }

    if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(visibleCandidates.length - 1);
      return;
    }

    if (
      e.key === 'Enter' &&
      activeIndex >= 0 &&
      activeIndex < visibleCandidates.length
    ) {
      e.preventDefault();
      const candidate = visibleCandidates[activeIndex];
      if (onSelectCandidate) {
        onSelectCandidate(candidate);
      } else {
        const rowEl = optionRefs.current[activeIndex];
        const actionButton = rowEl?.querySelector<HTMLButtonElement>(
          'button:not(:disabled)',
        );
        actionButton?.click();
      }
    }
  };

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="relative">
        <Search
          className={cn(
            'pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted',
            searchIconClassName,
          )}
        />
        <Input
          ref={inputRef}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isListboxOpen}
          aria-controls={isListboxOpen ? listboxId : undefined}
          aria-activedescendant={activeOptionId}
          value={query}
          onChange={handleInputChange}
          onKeyDown={handleInputKeyDown}
          placeholder={placeholder}
          aria-label={inputAriaLabel}
          data-testid={inputTestId}
          className={cn(
            'h-8 pl-8 text-xs',
            showClearButton && 'pr-7',
            inputClassName,
          )}
        />
        {showClearButton && query && (
          <button
            type="button"
            aria-label={clearAriaLabel}
            onClick={handleClear}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {isPanelOpen && (
        <div
          data-testid={resultsTestId}
          className={cn('space-y-1', resultsContainerClassName)}
        >
          {searching ? (
            showLoadingSpinner ? (
              <div
                className={cn(
                  'flex items-center justify-center gap-1.5 py-3 text-xs text-ink-muted',
                  stateTextClassName,
                )}
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                <span>{loadingText}</span>
              </div>
            ) : (
              <p
                className={cn(
                  'py-2 text-center text-xs text-ink-muted',
                  stateTextClassName,
                )}
              >
                {loadingText}
              </p>
            )
          ) : error ? (
            <p
              role="alert"
              className={cn(
                'px-2 py-2 text-center text-xs text-danger-fg',
                stateTextClassName,
              )}
            >
              {error}
            </p>
          ) : visibleCandidates.length === 0 ? (
            <p
              className={cn(
                'py-2 text-center text-xs text-ink-muted',
                stateTextClassName,
              )}
            >
              {emptyText}
            </p>
          ) : (
            <div
              id={listboxId}
              role="listbox"
              aria-label={inputAriaLabel ?? placeholder}
              className={cn('space-y-1', listClassName)}
            >
              {visibleCandidates.map((candidate, index) => {
                const isActive = index === activeIndex;
                return (
                  <div
                    key={candidate.id}
                    ref={(el) => {
                      optionRefs.current[index] = el;
                    }}
                    id={getOptionId(index)}
                    role="option"
                    tabIndex={-1}
                    aria-selected={isActive}
                    data-active={isActive ? 'true' : undefined}
                    data-testid={getRowTestId?.(candidate)}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg border border-line-subtle bg-surface-subtle px-2.5 py-1.5',
                      rowClassName,
                      isActive &&
                        'border-accent/60 bg-accent-soft/40 ring-1 ring-accent/40',
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <AvatarBadge
                        nickname={candidate.nickname}
                        seed={candidate.avatarSeed}
                        avatarUrl={candidate.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span
                            className={cn(
                              'truncate text-xs font-medium text-ink-primary',
                              nicknameClassName,
                            )}
                          >
                            {candidate.nickname}
                          </span>
                          {candidate.isOfficial && (
                            <OfficialBadge
                              label={candidate.officialBadge}
                              size="sm"
                            />
                          )}
                        </div>
                        {showBio && candidate.bio && (
                          <p
                            className={cn(
                              'truncate text-[11px] text-ink-muted',
                              bioClassName,
                            )}
                          >
                            {candidate.bio}
                          </p>
                        )}
                      </div>
                    </div>
                    {renderAction(candidate)}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
