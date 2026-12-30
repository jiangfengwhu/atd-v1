import { Quote, Repeat2 } from 'lucide-react';
import * as React from 'react';
import { LazyDialogBoundary } from '@/components/LazyBoundaries';
import { useMenuKeyboard } from '@/hooks/useMenuKeyboard';
import type { PostItem } from '@/lib/api';
import { useConfirmBeforeRepost } from '@/lib/displayPreferences';
import { getQuotePolicyOption } from '@/lib/quotePolicy';
import { cn } from '@/lib/utils';

const LazyConfirmDialog = React.lazy(() =>
  import('@/components/ConfirmDialog').then((m) => ({
    default: m.ConfirmDialog,
  })),
);

export function shouldConfirmRepost(
  reposted: boolean,
  isFollowersOnly: boolean,
  confirmBeforeRepost: boolean,
): boolean {
  return Boolean(!reposted && !isFollowersOnly && confirmBeforeRepost);
}

export interface RepostMenuProps {
  post: PostItem;
  placement?: 'down' | 'up';
  align?: 'left' | 'right';
  triggerVariant?: 'card' | 'detail';
  defaultOpen?: boolean;
  onToggleRepost?: (
    postId: string,
    currentlyReposted: boolean,
    e?: React.MouseEvent,
  ) => void;
  onQuotePost?: (post: PostItem) => void;
}

export function RepostMenu({
  post,
  placement = 'down',
  align = 'left',
  triggerVariant = 'card',
  defaultOpen = false,
  onToggleRepost,
  onQuotePost,
}: RepostMenuProps) {
  const confirmBeforeRepost = useConfirmBeforeRepost();
  const [open, setOpen] = React.useState(defaultOpen);
  const [confirmRepostOpen, setConfirmRepostOpen] = React.useState(false);
  const confirmSubmittingRef = React.useRef(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);

  const reposted = Boolean(post.repostedByMe);
  const isFollowersOnly = post.visibility === 'followers';

  React.useEffect(() => {
    if ((reposted || isFollowersOnly) && confirmRepostOpen) {
      setConfirmRepostOpen(false);
    }
  }, [reposted, isFollowersOnly, confirmRepostOpen]);
  const isQuoteDisabled = post.canQuote === false;
  const quoteDisabledReason = isQuoteDisabled
    ? post.quoteDisabledReason ||
      getQuotePolicyOption(post.quotePolicy).disabledReason ||
      '暂时无法引用该动态'
    : null;
  const totalCount = (post.repostsCount ?? 0) + (post.quotesCount ?? 0);

  const closeMenu = React.useCallback(() => {
    setOpen(false);
  }, []);

  const { handleMenuKeyDown } = useMenuKeyboard({
    open,
    onClose: closeMenu,
    containerRef,
    menuRef,
    triggerRef,
  });

  const handleRepostOption = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isFollowersOnly) {
      return;
    }
    setOpen(false);
    if (shouldConfirmRepost(reposted, isFollowersOnly, confirmBeforeRepost)) {
      confirmSubmittingRef.current = false;
      setConfirmRepostOpen(true);
      return;
    }
    onToggleRepost?.(post.id, reposted, e);
  };

  const handleConfirmRepost = () => {
    if (confirmSubmittingRef.current || isFollowersOnly || reposted) {
      return;
    }
    confirmSubmittingRef.current = true;
    setConfirmRepostOpen(false);
    try {
      onToggleRepost?.(post.id, false);
    } finally {
      confirmSubmittingRef.current = false;
    }
  };

  const handleQuoteOption = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isQuoteDisabled) {
      return;
    }
    setOpen(false);
    onQuotePost?.(post);
  };

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        aria-label={
          isFollowersOnly
            ? '仅关注者动态（不可转发，仅限仅关注者引用）'
            : reposted
              ? '已转发，打开转发菜单'
              : '转发'
        }
        aria-haspopup="menu"
        aria-expanded={open}
        title={
          isFollowersOnly
            ? '仅关注者动态不支持转发，且不可公开引用'
            : (quoteDisabledReason ?? undefined)
        }
        data-testid={`repost-trigger-${post.id}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={cn(
          triggerVariant === 'detail'
            ? 'inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary'
            : 'relative z-[1] inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors',
          isFollowersOnly
            ? 'text-ink-muted hover:bg-surface-subtle hover:text-ink-secondary'
            : reposted
              ? triggerVariant === 'detail'
                ? 'border-success-border bg-success-bg font-semibold text-success-fg hover:bg-success-bg/80'
                : 'bg-success-bg font-semibold text-success-fg'
              : triggerVariant === 'detail'
                ? ''
                : 'hover:bg-success-bg hover:text-success-fg',
        )}
      >
        <Repeat2
          className={triggerVariant === 'detail' ? 'h-3.5 w-3.5' : 'h-4 w-4'}
        />
        <span className="tabular-nums">{totalCount}</span>
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="转发选项"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={handleMenuKeyDown}
          className={cn(
            'absolute z-40 max-w-[calc(100vw-2.5rem)] rounded-2xl border border-line-strong bg-surface p-1.5 shadow-xl',
            isFollowersOnly || isQuoteDisabled ? 'w-56' : 'w-44',
            placement === 'up' ? 'bottom-full mb-2' : 'top-full mt-1.5',
            align === 'left' ? 'left-0' : 'right-0',
          )}
        >
          <button
            type="button"
            role="menuitem"
            disabled={isFollowersOnly}
            aria-disabled={isFollowersOnly}
            data-testid={`repost-action-${post.id}`}
            onClick={handleRepostOption}
            className={cn(
              'flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition',
              isFollowersOnly
                ? 'cursor-not-allowed text-ink-muted opacity-60'
                : reposted
                  ? 'text-success-fg hover:bg-surface-muted'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
            )}
          >
            <Repeat2
              className={cn(
                'mt-0.5 h-3.5 w-3.5 shrink-0',
                isFollowersOnly ? 'text-ink-muted' : 'text-success-fg',
              )}
            />
            <span className="min-w-0 flex-1">
              <span className="block">
                {reposted ? '取消转发' : '一键转发'}
              </span>
              {isFollowersOnly && (
                <span className="mt-0.5 block text-[11px] font-normal text-ink-muted">
                  仅关注者动态不支持转发
                </span>
              )}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={isQuoteDisabled}
            aria-disabled={isQuoteDisabled}
            title={quoteDisabledReason ?? undefined}
            data-testid={`quote-action-${post.id}`}
            onClick={handleQuoteOption}
            className={cn(
              'flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition',
              isQuoteDisabled
                ? 'cursor-not-allowed text-ink-muted opacity-60'
                : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary',
            )}
          >
            <Quote
              className={cn(
                'mt-0.5 h-3.5 w-3.5 shrink-0',
                isQuoteDisabled ? 'text-ink-muted' : 'text-accent-text',
              )}
            />
            <span className="min-w-0 flex-1">
              <span className="block">引用转发</span>
              {isQuoteDisabled ? (
                <span
                  data-testid={`quote-disabled-reason-${post.id}`}
                  className="mt-0.5 block text-[11px] font-normal text-ink-muted"
                >
                  {quoteDisabledReason}
                </span>
              ) : (
                isFollowersOnly && (
                  <span className="mt-0.5 block text-[11px] font-normal text-ink-muted">
                    仅限“仅关注者”范围引用（不可公开引用）
                  </span>
                )
              )}
            </span>
          </button>
        </div>
      )}

      {confirmRepostOpen && (
        <LazyDialogBoundary
          resetKeys={[post.id]}
          onClose={() => setConfirmRepostOpen(false)}
        >
          <LazyConfirmDialog
            open={confirmRepostOpen}
            onOpenChange={(nextOpen) => setConfirmRepostOpen(nextOpen)}
            title="确认转发这条动态？"
            description="确认后将把这条动态转发到你的个人主页与关注者信息流中。"
            confirmLabel="确认转发"
            cancelLabel="取消"
            variant="default"
            onConfirm={handleConfirmRepost}
            testId={`confirm-repost-dialog-${post.id}`}
          />
        </LazyDialogBoundary>
      )}
    </div>
  );
}
