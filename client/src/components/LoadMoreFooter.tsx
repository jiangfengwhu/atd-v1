import { Loader2, RefreshCw } from 'lucide-react';
import { Banner } from '@/components/ui/banner';
import { Button, buttonVariants } from '@/components/ui/button';
import { handleClientNavigation } from '@/lib/routes';
import { cn } from '@/lib/utils';

interface LoadMoreFooterProps {
  loadedCount: number;
  total: number;
  baseOffset?: number;
  hasMore: boolean;
  loadingMore: boolean;
  error?: string | null;
  onLoadMore: () => void;
  nextPageHref?: string | null;
  compact?: boolean;
  showWhenEmpty?: boolean;
  className?: string;
}

export function LoadMoreFooter({
  loadedCount,
  total,
  baseOffset = 0,
  hasMore,
  loadingMore,
  error,
  onLoadMore,
  nextPageHref,
  compact = false,
  showWhenEmpty = false,
  className,
}: LoadMoreFooterProps) {
  if (loadedCount === 0 && !showWhenEmpty) return null;
  if (loadedCount === 0 && !hasMore && !error) return null;

  const loadedThrough = baseOffset + loadedCount;
  const displayTotal = Math.max(total, loadedThrough);

  if (error) {
    return (
      <Banner
        variant="danger"
        className={cn(
          'flex flex-col items-center justify-center gap-2 rounded-2xl text-center',
          compact ? 'mt-3 px-3 py-3' : 'mt-4 px-4 py-4',
          className,
        )}
      >
        <p className="text-xs font-medium text-danger-fg">{error}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loadingMore}
          onClick={onLoadMore}
          className="h-8 text-xs"
        >
          {loadingMore ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              加载中...
            </>
          ) : (
            <>
              <RefreshCw className="h-3.5 w-3.5" />
              重新加载
            </>
          )}
        </Button>
      </Banner>
    );
  }

  if (hasMore) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-2',
          compact ? 'mt-3 pt-1' : 'mt-4 py-2',
          className,
        )}
      >
        {loadedThrough > 0 ? (
          <p className="text-xs tabular-nums text-ink-muted">
            已加载 {loadedThrough} / {displayTotal}
          </p>
        ) : (
          <p className="text-xs text-ink-muted">还有更多内容可加载</p>
        )}
        {nextPageHref ? (
          <a
            href={nextPageHref}
            rel="next"
            aria-disabled={loadingMore || undefined}
            onClick={(e) => {
              if (loadingMore) {
                e.preventDefault();
                return;
              }
              handleClientNavigation(e, onLoadMore);
            }}
            className={cn(
              buttonVariants({ variant: 'outline', size: 'sm' }),
              'rounded-full font-semibold',
              compact ? 'h-8 px-4 text-xs' : 'h-9 px-6 text-xs',
              loadingMore && 'pointer-events-none opacity-50',
            )}
          >
            {loadingMore ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                加载中...
              </>
            ) : (
              '加载更多'
            )}
          </a>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loadingMore}
            onClick={onLoadMore}
            className={cn(
              'rounded-full font-semibold',
              compact ? 'h-8 px-4 text-xs' : 'h-9 px-6 text-xs',
            )}
          >
            {loadingMore ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                加载中...
              </>
            ) : (
              '加载更多'
            )}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex items-center justify-center text-center text-xs text-ink-muted',
        compact ? 'mt-3 py-1.5' : 'mt-4 py-3',
        className,
      )}
    >
      已显示全部内容
    </div>
  );
}
