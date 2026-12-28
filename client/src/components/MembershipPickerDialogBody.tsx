import { Check, Loader2, Lock, Plus, RefreshCw } from 'lucide-react';
import type * as React from 'react';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface MembershipPickerItem {
  id: string;
  name: string;
  isSelected: boolean;
}

export interface MembershipPickerDialogBodyTestIds {
  newNameInput: string;
  createButton: string;
  limitHint?: string;
  errorState: string;
  retryButton: string;
  emptyState: string;
  itemRow: (id: string) => string;
}

export interface MembershipPickerDialogFooter {
  loadErrorText: string;
  countText: (count: number, maxItems: number) => string;
  onClose?: () => void;
  closeLabel?: string;
}

export interface MembershipPickerDialogBodyProps<
  T extends MembershipPickerItem,
> {
  headerIcon: React.ReactNode;
  title: React.ReactNode;
  description: React.ReactNode;
  topSlot?: React.ReactNode;
  items: T[];
  loading: boolean;
  error: string | null;
  loadFailed?: boolean;
  togglingId: string | null;
  newItemName: string;
  creating: boolean;
  maxNameLength: number;
  maxItems: number;
  createPlaceholder: string;
  createButtonLabel?: string;
  limitReachedText?: React.ReactNode;
  loadErrorHint: string;
  retryButtonLabel?: string;
  emptyTitle: React.ReactNode;
  emptyDescription: React.ReactNode;
  testIds: MembershipPickerDialogBodyTestIds;
  onNewItemNameChange: (value: string) => void;
  onQuickCreate: (e: React.FormEvent) => void;
  onToggleItem: (item: T) => void;
  onRetryLoad: () => void;
  renderItemLeadingIcon?: (item: T) => React.ReactNode;
  renderItemHeaderMeta?: (item: T) => React.ReactNode;
  renderItemSubtext?: (item: T) => React.ReactNode;
  footer?: MembershipPickerDialogFooter;
  loadingContainerClassName?: string;
  loadingSpinnerClassName?: string;
  emptyContainerClassName?: string;
  emptyTitleClassName?: string;
  rowPaddingClassName?: string;
  selectedRowClassName?: string;
  unselectedRowClassName?: string;
}

export function MembershipPickerDialogBody<T extends MembershipPickerItem>({
  headerIcon,
  title,
  description,
  topSlot,
  items,
  loading,
  error,
  loadFailed,
  togglingId,
  newItemName,
  creating,
  maxNameLength,
  maxItems,
  createPlaceholder,
  createButtonLabel = '新建并加入',
  limitReachedText,
  loadErrorHint,
  retryButtonLabel = '重新加载',
  emptyTitle,
  emptyDescription,
  testIds,
  onNewItemNameChange,
  onQuickCreate,
  onToggleItem,
  onRetryLoad,
  renderItemLeadingIcon,
  renderItemHeaderMeta,
  renderItemSubtext,
  footer,
  loadingContainerClassName = 'flex items-center justify-center py-8',
  loadingSpinnerClassName = 'h-5 w-5 animate-spin text-accent',
  emptyContainerClassName = 'rounded-xl border border-dashed border-line-strong bg-surface-subtle/60 px-4 py-8 text-center',
  emptyTitleClassName = 'text-xs font-medium text-ink-secondary',
  rowPaddingClassName = 'px-3.5',
  selectedRowClassName = 'border-accent/50 bg-accent-soft/40',
  unselectedRowClassName = 'border-line-subtle bg-surface hover:bg-surface-subtle',
}: MembershipPickerDialogBodyProps<T>) {
  const isLoadErrorEmptyState =
    !loading && Boolean(error) && items.length === 0 && (loadFailed ?? true);
  const isAtItemLimit = !isLoadErrorEmptyState && items.length >= maxItems;

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 pr-6">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
          {headerIcon}
        </div>
        <DialogHeader className="min-w-0 flex-1 space-y-1">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
      </div>

      {topSlot}

      {error && !isLoadErrorEmptyState && (
        <Banner variant="danger">{error}</Banner>
      )}

      {/* Inline quick create form */}
      <form onSubmit={onQuickCreate} className="flex items-center gap-2">
        <Input
          value={newItemName}
          onChange={(e) => onNewItemNameChange(e.target.value)}
          maxLength={maxNameLength}
          placeholder={createPlaceholder}
          data-testid={testIds.newNameInput}
          disabled={creating || isLoadErrorEmptyState || isAtItemLimit}
          className="h-9 flex-1 text-xs"
        />
        <Button
          type="submit"
          variant="gradient"
          size="sm"
          data-testid={testIds.createButton}
          disabled={
            creating ||
            isLoadErrorEmptyState ||
            !newItemName.trim() ||
            isAtItemLimit
          }
          className="h-9 shrink-0 px-3"
        >
          {creating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          {createButtonLabel}
        </Button>
      </form>

      {isAtItemLimit && (
        <p
          role="status"
          data-testid={testIds.limitHint ?? 'membership-picker-limit-hint'}
          className="text-[11px] text-warning-fg"
        >
          {limitReachedText ??
            `已达上限（最多 ${maxItems} 个），暂无法继续新建。`}
        </p>
      )}

      {loading ? (
        <div className={loadingContainerClassName}>
          <Loader2 className={loadingSpinnerClassName} />
        </div>
      ) : isLoadErrorEmptyState ? (
        <div
          data-testid={testIds.errorState}
          className="rounded-xl border border-danger-border bg-danger-bg px-4 py-6 text-center"
        >
          <p className="text-xs font-medium text-danger-fg">{error}</p>
          <p className="mt-1 text-[11px] text-ink-muted">{loadErrorHint}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid={testIds.retryButton}
            onClick={onRetryLoad}
            className="mt-3 h-8 px-3 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {retryButtonLabel}
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div
          data-testid={testIds.emptyState}
          className={emptyContainerClassName}
        >
          <p className={emptyTitleClassName}>{emptyTitle}</p>
          <p className="mt-1 text-[11px] text-ink-muted">{emptyDescription}</p>
        </div>
      ) : (
        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {items.map((item) => {
            const isBusy = togglingId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={item.isSelected}
                data-testid={testIds.itemRow(item.id)}
                disabled={Boolean(togglingId) || creating}
                onClick={() => onToggleItem(item)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-xl border py-2.5 text-left transition',
                  rowPaddingClassName,
                  item.isSelected
                    ? selectedRowClassName
                    : unselectedRowClassName,
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {renderItemLeadingIcon ? (
                      renderItemLeadingIcon(item)
                    ) : (
                      <Lock className="h-3 w-3 shrink-0 text-ink-muted" />
                    )}
                    <span className="truncate text-sm font-semibold text-ink-primary">
                      {item.name}
                    </span>
                    {renderItemHeaderMeta?.(item)}
                  </div>
                  {renderItemSubtext?.(item)}
                </div>
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition',
                    item.isSelected
                      ? 'border-accent bg-accent text-accent-foreground'
                      : 'border-line-strong bg-surface',
                  )}
                >
                  {isBusy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : item.isSelected ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {footer && (
        <div className="flex items-center justify-between border-t border-line-subtle pt-3 text-[11px] text-ink-muted">
          <span>
            {isLoadErrorEmptyState
              ? footer.loadErrorText
              : footer.countText(items.length, maxItems)}
          </span>
          {footer.onClose && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={footer.onClose}
              className="h-8 px-3"
            >
              {footer.closeLabel ?? '完成'}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
