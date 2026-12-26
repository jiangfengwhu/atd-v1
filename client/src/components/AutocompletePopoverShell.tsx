import { Loader2 } from 'lucide-react';
import * as React from 'react';
import type { AutocompletePopoverPlacement } from '@/hooks/useAutocompletePopoverPlacement';
import { cn } from '@/lib/utils';

export interface AutocompletePopoverShellProps<T> {
  open: boolean;
  popoverRef: React.Ref<HTMLDivElement>;
  listboxId: string;
  placement: AutocompletePopoverPlacement;
  ariaLabel: string;
  testId: string;
  optionTestIdPrefix: string;
  candidates: T[];
  loading: boolean;
  loadingText: string;
  emptyText: string;
  activeIndex: number;
  getCandidateKey: (candidate: T) => string;
  getOptionId: (key: string) => string;
  onActiveIndexChange: (index: number) => void;
  onSelect: (candidate: T) => void;
  renderOption: (candidate: T, isActive: boolean) => React.ReactNode;
  getOptionClassName?: (candidate: T, isActive: boolean) => string;
  footerIcon: React.ReactNode;
  footerHint?: string;
  className?: string;
}

export function AutocompletePopoverShell<T>({
  open,
  popoverRef,
  listboxId,
  placement,
  ariaLabel,
  testId,
  optionTestIdPrefix,
  candidates,
  loading,
  loadingText,
  emptyText,
  activeIndex,
  getCandidateKey,
  getOptionId,
  onActiveIndexChange,
  onSelect,
  renderOption,
  getOptionClassName,
  footerIcon,
  footerHint = '↑↓ 选择 · Enter 插入',
  className,
}: AutocompletePopoverShellProps<T>) {
  const optionRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  React.useEffect(() => {
    optionRefs.current.length = candidates.length;
    if (!open || candidates.length === 0) return;
    const activeOption = optionRefs.current[activeIndex];
    if (activeOption && typeof activeOption.scrollIntoView === 'function') {
      activeOption.scrollIntoView({ block: 'nearest' });
    }
  }, [open, activeIndex, candidates.length]);

  if (!open) return null;

  return (
    <div
      ref={popoverRef}
      id={listboxId}
      role="listbox"
      aria-label={ariaLabel}
      data-testid={testId}
      data-placement={placement}
      className={cn(
        'absolute left-0 z-30 w-full max-w-[300px] overflow-hidden rounded-2xl border border-line-subtle bg-surface-elevated shadow-xl',
        placement === 'top'
          ? cn(className, 'bottom-full top-auto mb-2 mt-0')
          : cn('top-full mt-2', className),
      )}
    >
      <div className="max-h-56 overflow-y-auto p-1.5">
        {loading && candidates.length === 0 ? (
          <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-ink-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
            <span>{loadingText}</span>
          </div>
        ) : candidates.length === 0 ? (
          <div className="px-3 py-2.5 text-xs text-ink-muted">{emptyText}</div>
        ) : (
          <div className="space-y-0.5">
            {candidates.map((candidate, idx) => {
              const key = getCandidateKey(candidate);
              const isActive = idx === activeIndex;
              return (
                <button
                  key={key}
                  ref={(node) => {
                    optionRefs.current[idx] = node;
                  }}
                  id={getOptionId(key)}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  data-testid={`${optionTestIdPrefix}-${key}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => onActiveIndexChange(idx)}
                  onClick={() => onSelect(candidate)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                    getOptionClassName
                      ? getOptionClassName(candidate, isActive)
                      : isActive
                        ? 'bg-accent-soft text-ink-primary'
                        : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary',
                  )}
                >
                  {renderOption(candidate, isActive)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-line-subtle bg-surface-subtle px-3 py-1.5 text-[11px] text-ink-muted">
        <span className="inline-flex items-center gap-1">
          {footerIcon}
          {footerHint}
        </span>
        <span>ESC 关闭</span>
      </div>
    </div>
  );
}
