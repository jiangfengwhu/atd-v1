import { ArrowDown, ArrowUp, BookmarkCheck, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface ReadingMarkerDividerProps {
  label?: string;
  fallbackByTimestamp?: boolean;
  newerCount?: number;
  testId?: string;
  className?: string;
}

export function ReadingMarkerDivider({
  label = '上次读到这里',
  fallbackByTimestamp = false,
  newerCount,
  testId = 'reading-marker-divider',
  className,
}: ReadingMarkerDividerProps) {
  const detailText = fallbackByTimestamp
    ? `${label}（原内容已删除，已定位至最接近时间点）`
    : typeof newerCount === 'number' && newerCount > 0
      ? `以上有 ${newerCount} 条更新 · ${label}`
      : label;

  return (
    <div
      data-testid={testId}
      data-reading-marker-divider="true"
      className={cn(
        'my-2 flex items-center gap-3 px-1 py-1.5 select-none',
        className,
      )}
    >
      <hr className="h-px flex-1 border-0 bg-accent/35" />
      <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent-soft/80 px-3 py-1 text-xs font-medium text-accent-text shadow-xs">
        <BookmarkCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{detailText}</span>
      </span>
      <hr className="h-px flex-1 border-0 bg-accent/35" />
    </div>
  );
}

export interface ReadingMarkerJumpBannerProps {
  loading?: boolean;
  loadingNewer?: boolean;
  inAnchorContext?: boolean;
  hasNewerInContext?: boolean;
  newerCount?: number;
  label?: string;
  loadNewerLabel?: string;
  returnTopLabel?: string;
  startFromLatestLabel?: string;
  testId?: string;
  onJump: () => void;
  onLoadNewer?: () => void;
  onReturnToLatest?: () => void;
  onStartFromLatest?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export function ReadingMarkerJumpBanner({
  loading = false,
  loadingNewer = false,
  inAnchorContext = false,
  hasNewerInContext = false,
  newerCount,
  label = '跳转到上次读到这里',
  loadNewerLabel = '加载上方更新',
  returnTopLabel = '返回最新内容',
  startFromLatestLabel = '从最新内容开始',
  testId = 'reading-marker-jump-banner',
  onJump,
  onLoadNewer,
  onReturnToLatest,
  onStartFromLatest,
  onDismiss,
  className,
}: ReadingMarkerJumpBannerProps) {
  const hasRemainingNewerCount =
    typeof newerCount === 'number' && newerCount > 0;

  return (
    <div
      data-testid={testId}
      className={cn(
        'mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/25 bg-accent-soft/60 px-3.5 py-2 text-xs text-ink-primary shadow-xs',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <BookmarkCheck
          className="h-4 w-4 shrink-0 text-accent-text"
          aria-hidden="true"
        />
        <span className="truncate font-medium text-ink-primary">
          {inAnchorContext
            ? hasNewerInContext && hasRemainingNewerCount
              ? `已定位至上次阅读位置（上方还有 ${newerCount} 条更新）`
              : hasNewerInContext
                ? '已定位至上次阅读位置（上方还有更多更新）'
                : '已定位至上次阅读位置'
            : hasRemainingNewerCount
              ? `上次阅读位置下方还有历史内容，上方新增 ${newerCount} 条`
              : '已同步跨设备阅读进度'}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {inAnchorContext ? (
          <>
            {hasNewerInContext && onLoadNewer && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingNewer}
                data-testid={`${testId}-load-newer`}
                onClick={onLoadNewer}
                className="h-7 rounded-full border-accent/35 bg-surface px-3 text-xs font-semibold text-accent-text hover:bg-accent-soft"
              >
                {loadingNewer ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {loadingNewer
                  ? '加载中...'
                  : hasRemainingNewerCount
                    ? `${loadNewerLabel}（${newerCount}）`
                    : loadNewerLabel}
              </Button>
            )}
            {onReturnToLatest && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid={`${testId}-return-latest`}
                onClick={onReturnToLatest}
                className="h-7 rounded-full px-3 text-xs font-semibold"
              >
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                {returnTopLabel}
              </Button>
            )}
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              data-testid={`${testId}-action`}
              onClick={onJump}
              className="h-7 rounded-full border-accent/35 bg-surface px-3 text-xs font-semibold text-accent-text hover:bg-accent-soft"
            >
              {loading ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {loading ? '定位中...' : label}
            </Button>
            {onStartFromLatest && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid={`${testId}-start-latest`}
                onClick={onStartFromLatest}
                className="h-7 rounded-full px-3 text-xs font-semibold"
              >
                {startFromLatestLabel}
              </Button>
            )}
          </>
        )}
        {onDismiss && (
          <button
            type="button"
            aria-label="关闭阅读进度提示"
            data-testid={`${testId}-dismiss`}
            onClick={onDismiss}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface hover:text-ink-primary"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
