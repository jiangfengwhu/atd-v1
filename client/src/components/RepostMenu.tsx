import { Quote, Repeat2 } from 'lucide-react';
import * as React from 'react';
import type { PostItem } from '@/lib/api';
import { cn } from '@/lib/utils';

interface RepostMenuProps {
  post: PostItem;
  placement?: 'down' | 'up';
  align?: 'left' | 'right';
  triggerVariant?: 'card' | 'detail';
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
  onToggleRepost,
  onQuotePost,
}: RepostMenuProps) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  const reposted = Boolean(post.repostedByMe);
  const totalCount = (post.repostsCount ?? 0) + (post.quotesCount ?? 0);

  React.useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const handleRepostOption = (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    onToggleRepost?.(post.id, reposted, e);
  };

  const handleQuoteOption = (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpen(false);
    onQuotePost?.(post);
  };

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={reposted ? '已转发，打开转发菜单' : '转发'}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={`repost-trigger-${post.id}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={cn(
          triggerVariant === 'detail'
            ? 'inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary'
            : 'relative z-[1] inline-flex items-center gap-1.5 rounded-full px-2 py-1 transition-colors',
          reposted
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
          role="menu"
          aria-label="转发选项"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className={cn(
            'absolute z-40 w-44 max-w-[calc(100vw-2.5rem)] rounded-2xl border border-line-strong bg-surface p-1.5 shadow-xl',
            placement === 'up' ? 'bottom-full mb-2' : 'top-full mt-1.5',
            align === 'left' ? 'left-0' : 'right-0',
          )}
        >
          <button
            type="button"
            role="menuitem"
            onClick={handleRepostOption}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition hover:bg-surface-muted',
              reposted
                ? 'text-success-fg'
                : 'text-ink-secondary hover:text-ink-primary',
            )}
          >
            <Repeat2 className="h-3.5 w-3.5 shrink-0 text-success-fg" />
            <span>{reposted ? '取消转发' : '一键转发'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={handleQuoteOption}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink-primary"
          >
            <Quote className="h-3.5 w-3.5 shrink-0 text-accent-text" />
            <span>引用转发</span>
          </button>
        </div>
      )}
    </div>
  );
}
