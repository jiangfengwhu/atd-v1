export function InlineComposerSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="正在加载发帖框"
      data-testid="inline-composer-skeleton"
      className="rounded-2xl border border-line-subtle bg-surface p-3.5 shadow-card sm:p-4"
    >
      <div className="flex gap-3">
        <div className="mt-0.5 h-10 w-10 shrink-0 animate-pulse rounded-full bg-surface-muted" />
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="min-h-[84px] w-full animate-pulse rounded-xl bg-surface-subtle" />
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 animate-pulse rounded-full bg-surface-muted" />
              <div className="h-7 w-7 animate-pulse rounded-full bg-surface-muted" />
              <div className="h-7 w-14 animate-pulse rounded-full bg-surface-muted" />
            </div>
            <div className="h-8 w-20 animate-pulse rounded-full bg-surface-muted" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function DialogLoadingFallback() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="正在加载弹窗"
      data-testid="dialog-loading-fallback"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
    >
      <div className="flex items-center gap-3 rounded-2xl border border-line-subtle bg-surface px-5 py-4 text-xs font-medium text-ink-primary shadow-xl">
        <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-ink-primary" />
        <span>正在加载内容...</span>
      </div>
    </div>
  );
}

export function ViewFallback() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="正在加载视图"
      data-testid="view-loading-skeleton"
      className="space-y-3 rounded-2xl border border-line-subtle bg-surface p-5 shadow-card"
    >
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-surface-muted" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-36 animate-pulse rounded-md bg-surface-muted" />
          <div className="h-3 w-52 animate-pulse rounded-md bg-surface-subtle" />
        </div>
      </div>
      <div className="space-y-2 pt-2">
        <div className="h-4 w-full animate-pulse rounded-md bg-surface-subtle" />
        <div className="h-4 w-5/6 animate-pulse rounded-md bg-surface-subtle" />
        <div className="h-4 w-2/3 animate-pulse rounded-md bg-surface-subtle" />
      </div>
      <div className="flex items-center gap-2 pt-2">
        <div className="h-7 w-16 animate-pulse rounded-full bg-surface-muted" />
        <div className="h-7 w-16 animate-pulse rounded-full bg-surface-muted" />
      </div>
    </div>
  );
}
