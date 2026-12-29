import { EyeOff, Flag, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import * as React from 'react';
import { useMenuKeyboard } from '@/hooks/useMenuKeyboard';
import { cn } from '@/lib/utils';

export interface CommentActionMenuProps {
  targetKind: 'comment' | 'reply';
  targetId: string;
  defaultOpen?: boolean;
  isTogglingHidden?: boolean;
  onEdit?: () => void;
  onReport?: () => void;
  onHide?: () => void;
  onDelete?: () => void;
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect;

export const CommentActionMenu = React.memo(function CommentActionMenu({
  targetKind,
  targetId,
  defaultOpen = false,
  isTogglingHidden = false,
  onEdit,
  onReport,
  onHide,
  onDelete,
}: CommentActionMenuProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const [horizontalOffset, setHorizontalOffset] = React.useState(0);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);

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

  useIsomorphicLayoutEffect(() => {
    if (!open) {
      setHorizontalOffset(0);
      return;
    }
    const menuEl = menuRef.current;
    if (!menuEl || typeof window === 'undefined') return;
    const rect = menuEl.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const margin = 8;
    let delta = 0;
    if (rect.right > viewportWidth - margin) {
      delta = viewportWidth - margin - rect.right;
    } else if (rect.left < margin) {
      delta = margin - rect.left;
    }
    setHorizontalOffset(delta);
  }, [open]);

  const hasEditAction = Boolean(onEdit);
  const hasModerationAction = Boolean(onReport || onHide || onDelete);

  if (!hasEditAction && !hasModerationAction) {
    return null;
  }

  const isComment = targetKind === 'comment';
  const menuAriaLabel = isComment ? '更多评论操作' : '更多回复操作';
  const reportAriaLabel = isComment ? '举报评论' : '举报回复';
  const hideAriaLabel = isComment ? '隐藏评论' : '隐藏回复';

  return (
    <div ref={containerRef} className="relative inline-flex shrink-0">
      <button
        ref={triggerRef}
        type="button"
        data-testid={`${targetKind}-actions-menu-trigger-${targetId}`}
        aria-label={menuAriaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="inline-flex h-8 w-8 min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          data-testid={`${targetKind}-actions-menu-${targetId}`}
          aria-label={menuAriaLabel}
          style={
            horizontalOffset !== 0
              ? { transform: `translateX(${horizontalOffset}px)` }
              : undefined
          }
          onClick={(e) => e.stopPropagation()}
          onKeyDown={handleMenuKeyDown}
          className={cn(
            'absolute right-0 top-full z-40 mt-1 min-w-[9.5rem] w-max max-w-[calc(100vw-1.5rem)] rounded-2xl border border-line-strong bg-surface p-1.5 shadow-xl',
          )}
        >
          {onEdit && (
            <button
              type="button"
              role="menuitem"
              data-testid={`edit-${targetKind}-btn-${targetId}`}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onEdit();
              }}
              className="flex min-h-[36px] w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>编辑</span>
            </button>
          )}

          {hasEditAction && hasModerationAction && (
            <hr className="my-1 border-0 border-t border-line-subtle" />
          )}

          {onReport && (
            <button
              type="button"
              role="menuitem"
              data-testid={`report-${targetKind}-btn-${targetId}`}
              aria-label={reportAriaLabel}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onReport();
              }}
              className="flex min-h-[36px] w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-xs font-semibold text-danger-fg transition hover:bg-danger-bg"
            >
              <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>举报</span>
            </button>
          )}

          {onHide && (
            <button
              type="button"
              role="menuitem"
              data-testid={`hide-${targetKind}-btn-${targetId}`}
              aria-label={hideAriaLabel}
              disabled={isTogglingHidden}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onHide();
              }}
              className="flex min-h-[36px] w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary disabled:opacity-50"
            >
              <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>隐藏</span>
            </button>
          )}

          {onDelete && (
            <button
              type="button"
              role="menuitem"
              data-testid={`delete-${targetKind}-btn-${targetId}`}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                onDelete();
              }}
              className="flex min-h-[36px] w-full items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-xs font-semibold text-danger-fg transition hover:bg-danger-bg"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>删除</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
});
