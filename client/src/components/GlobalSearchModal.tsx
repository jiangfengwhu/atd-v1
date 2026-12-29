import { Search } from 'lucide-react';
import * as React from 'react';
import {
  FeedSearchBox,
  type FeedSearchBoxProps,
} from '@/components/FeedSearchBox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface GlobalSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  searchBoxProps: Omit<
    FeedSearchBoxProps,
    'variant' | 'inputRef' | 'className'
  >;
  restoreFocusTarget?: HTMLElement | null;
}

export function GlobalSearchModal({
  open,
  onOpenChange,
  searchBoxProps,
  restoreFocusTarget = null,
}: GlobalSearchModalProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const closedByNavigationRef = React.useRef(false);

  React.useEffect(() => {
    if (open) {
      closedByNavigationRef.current = false;
    }
  }, [open]);

  const closeAfterNavigation = React.useCallback(() => {
    closedByNavigationRef.current = true;
    onOpenChange(false);
  }, [onOpenChange]);

  const {
    onSearchSubmit,
    onSelectSavedSearch,
    onSelectRecentSearch,
    onSelectSuggestedUser,
    onSelectSuggestedTopic,
    onApplyStructuredFilters,
    ...restSearchBoxProps
  } = searchBoxProps;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="global-search-modal"
        mobileLayout="top"
        className="sm:max-w-xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus();
          inputRef.current?.select();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (closedByNavigationRef.current) {
            return;
          }
          if (
            restoreFocusTarget?.isConnected &&
            restoreFocusTarget !== document.body
          ) {
            restoreFocusTarget.focus({ preventScroll: true });
          }
        }}
      >
        <DialogHeader className="pr-8">
          <DialogTitle className="flex items-center gap-2 text-base">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>全局搜索</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            搜索动态、用户、话题、公开列表或关注包，按 Esc 关闭并保留当前页面
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4">
          <FeedSearchBox
            {...restSearchBoxProps}
            variant="modal"
            inputRef={inputRef}
            className="space-y-3"
            onSearchSubmit={(query) => {
              closeAfterNavigation();
              onSearchSubmit(query);
            }}
            onSelectSavedSearch={
              onSelectSavedSearch
                ? (item) => {
                    closeAfterNavigation();
                    onSelectSavedSearch(item);
                  }
                : undefined
            }
            onSelectRecentSearch={
              onSelectRecentSearch
                ? (item) => {
                    closeAfterNavigation();
                    onSelectRecentSearch(item);
                  }
                : undefined
            }
            onSelectSuggestedUser={
              onSelectSuggestedUser
                ? (user) => {
                    closeAfterNavigation();
                    onSelectSuggestedUser(user);
                  }
                : undefined
            }
            onSelectSuggestedTopic={
              onSelectSuggestedTopic
                ? (tag) => {
                    closeAfterNavigation();
                    onSelectSuggestedTopic(tag);
                  }
                : undefined
            }
            onApplyStructuredFilters={(values) => {
              closeAfterNavigation();
              onApplyStructuredFilters(values);
            }}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5 text-[11px] text-ink-muted">
          <span className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-line-strong bg-surface-subtle px-1 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary">
                ↑↓
              </kbd>
              选择建议
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-line-strong bg-surface-subtle px-1 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary">
                Enter
              </kbd>
              搜索
            </span>
          </span>
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded border border-line-strong bg-surface-subtle px-1 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary">
              Esc
            </kbd>
            关闭浮层
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
