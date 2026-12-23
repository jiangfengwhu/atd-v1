import { Wifi, WifiOff, X } from 'lucide-react';
import { useNetworkStatus } from '@/lib/networkStatus';
import { cn } from '@/lib/utils';

export function NetworkStatusBanner() {
  const { bannerState, dismiss } = useNetworkStatus();

  if (bannerState === 'hidden') {
    return null;
  }

  const isOffline = bannerState === 'offline';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="network-status-banner"
      data-network-state={bannerState}
      className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4"
    >
      <div
        className={cn(
          'pointer-events-auto flex max-w-md items-center gap-2.5 rounded-full border border-line-subtle bg-surface px-4 py-2 text-xs font-medium text-ink-primary shadow-lg backdrop-blur-md transition-all',
          isOffline
            ? 'border-warning-border/80 bg-surface'
            : 'border-success-border/80 bg-surface',
        )}
      >
        {isOffline ? (
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-warning-fg" />
        ) : (
          <Wifi className="h-3.5 w-3.5 shrink-0 text-success-fg" />
        )}
        <span>
          {isOffline
            ? '当前处于离线状态，部分操作暂不可用，恢复联网后将自动重连'
            : '网络已恢复连接，正在同步最新状态'}
        </span>
        <button
          type="button"
          onClick={dismiss}
          aria-label="关闭网络状态提示"
          className="ml-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-muted hover:text-ink-primary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
